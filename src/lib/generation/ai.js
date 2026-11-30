import { createOpenAI } from "@ai-sdk/openai";
import { generateObject, APICallError } from "ai";
import pMap from "p-map";
import {
  FileCodeSchema,
  FilePlanSchema,
  RevisionResultSchema,
} from "@/lib/validators/aiSchema.js";
import { buildFileCodeSystem, FILE_PLAN_SYSTEM, REVISE_SYSTEM } from "./prompt.js";
import { normalizeContent } from "./contentNormalizer.js";
import { validateAndFixCode, validateRevisionContent, findUnresolvedImports } from "./codeValidator.js";
import { findSyntaxError } from "./syntaxCheck.js";

// ----------------------- OpenRouter Model Client Setup --------
const MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";
const MAX_CONCURRENCY = parseInt(process.env.AI_MAX_CONCURRENCY || "6", 10);

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_KEY,
});

const model = openrouter(MODEL);

// ----------------------- Rate limit detection -----------------------
// Stop on rate limits instead of wasting retries or creating placeholders.
// The builder shows "AI limit reached" so generation can be resumed later.
export function isRateLimitError(error) {
  if (!error) return false;

  const status =
    error.statusCode ?? error.status ?? error?.cause?.statusCode ?? error?.cause?.status;
  if (status === 429) return true;

  const message = String(error.message || error?.cause?.message || "").toLowerCase();
  return (
    message.includes("rate limit") ||
    message.includes("rate-limit") ||
    message.includes("too many requests") ||
    message.includes("429")
  );
}

// Tag an error as a rate limit so callers up the stack (the controller) can
// branch on it without re-parsing messages.
function markRateLimit(error, fallbackMessage) {
  const tagged =
    error instanceof Error ? error : new Error(fallbackMessage);
  tagged.isRateLimit = true;
  if (!tagged.message) tagged.message = fallbackMessage;
  return tagged;
}

// "Invalid JSON response" is NOT the model returning bad JSON — it's thrown
// by the AI SDK's HTTP layer when the API call itself didn't come back as
// JSON at all (an upstream gateway timeout/502 page, a truncated stream, an
// invalid model id, etc). Treat it as a transient transport failure: log
// the real diagnostics once (status code + body are usually hidden) and
// retry a couple of times with backoff instead of failing the revision
// outright on the first hiccup.
// APICallError's top-level `.message` is often a generic one-liner from
// OpenRouter itself — e.g. "Provider returned error" — because the actual
// reason (the backing provider rejected the request, is overloaded, doesn't
// support a feature we asked for, etc.) lives in `.responseBody`, which
// generateObject never surfaces. Log the real body once and fold a trimmed
// version into the error's own message, so "Last error: ..." in the builder
// UI — and the message saved to project.error — is actually actionable
// instead of just "Provider returned error" with no further detail.
function enrichApiCallError(error, label) {
  if (!APICallError.isInstance?.(error)) return error;

  const status = error.statusCode;
  let body = error.responseBody;
  if (typeof body === "string" && body.length > 400) body = body.slice(0, 400) + "…";

  console.error(`[${label}] AI provider call failed.`, {
    statusCode: status,
    url: error.url,
    responseBody: body,
  });

  if (body && !error.message?.includes(String(body))) {
    const bodyText = typeof body === "string" ? body : JSON.stringify(body);
    error.message = `${error.message} — provider said (status ${status ?? "?"}): ${bodyText}`;
  }

  return error;
}

function isTransportJsonError(error) {
  if (APICallError.isInstance?.(error)) {
    return (
      error.message === "Invalid JSON response" ||
      /invalid json response/i.test(error.message || "")
    );
  }
  return /invalid json response/i.test(String(error?.message || ""));
}

async function generateObjectWithRetry(options, { retries = 2, label = "generateObject" } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await generateObject(options);
    } catch (error) {
      lastError = error;

      if (isTransportJsonError(error)) {
        console.error(
          `[${label}] Non-JSON response from the AI gateway (attempt ${attempt + 1}/${retries + 1}).`,
          {
            statusCode: error.statusCode,
            url: error.url,
            // responseBody is often the giveaway: an HTML error page from
            // the gateway, an empty body, or a truncated chunk.
            responseBody:
              typeof error.responseBody === "string"
                ? error.responseBody.slice(0, 500)
                : error.responseBody,
          },
        );

        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }

        // Surface a message that actually points at the cause instead of
        // the opaque "Invalid JSON response" that bubbles to the UI.
        const tagged = new Error(
          "The AI provider returned an invalid (non-JSON) response — this is usually a gateway timeout, an invalid OPENROUTER_MODEL, or the prompt being too large. Check OPENROUTER_MODEL/OPENROUTER_KEY and try a smaller revision.",
        );
        tagged.cause = error;
        throw tagged;
      }

      if (isRateLimitError(error)) throw error; // let the caller's rate-limit handling run
      throw enrichApiCallError(error, label);
    }
  }
  throw lastError;
}

// If the AI's code has a syntax error we ask once more, telling it what was wrong.
const MAX_SYNTAX_ATTEMPTS = 2;

export async function generateSingleFile(
  file,
  allFiles,
  prompt,
  alreadyGeneratedFiles,
) {
  // Create the system instructions for generating this file
  const system = buildFileCodeSystem(allFiles, alreadyGeneratedFiles);

  const userMessage = `
    Project: ${prompt}

Write the complete code for: ${file.path}
Purpose: ${file.description}
`;

  console.log(`[AI] Creating file: ${file.path}...`);

  let syntaxProblem = null;

  for (let attempt = 1; attempt <= MAX_SYNTAX_ATTEMPTS; attempt++) {
    // On a second attempt, tell the AI exactly what was wrong with its last answer
    const message = syntaxProblem
      ? `${userMessage}
Your previous answer for this file had a syntax error: ${syntaxProblem}
Write the complete file again and make sure the syntax is valid.
`
      : userMessage;

    // Ask AI to generate structured data
    let object;
    try {
      ({ object } = await generateObject({
        model,
        schema: FileCodeSchema,
        system,
        prompt: message,
        maxRetries: 2,
      }));
    } catch (error) {
      throw enrichApiCallError(error, `AI:${file.path}`);
    }

    // Extract and normalize the generated code
    let code = normalizeContent(object.code);

    if (code.trim().length === 0) {
      throw new Error("Generated code is empty after normalization");
    }

    // VALIDATE CODE POST GENERATION
    const validation = validateAndFixCode(code, file.path, {
      allPlannedFiles: allFiles,
    });

    // Use validator's final version of code
    code = validation.code;

    // Log any adjustments the validator made
    if (validation.warnings.length > 0) {
      console.log(
        `[Validator] Code adjustments for ${file.path}:\n  - ${validation.warnings.join(
          "\n  - ",
        )}`,
      );
    }

    // SAFETY CHECK: is the code valid JavaScript? (CSS files are skipped)
    syntaxProblem = findSyntaxError(code, file.path);

    if (!syntaxProblem) {
      console.log(`[Assistant] Created file: ${file.path} (${code.length} chars)`);

      // Return generated file
      return {
        path: file.path,
        code,
      };
    }

    console.warn(
      `[Syntax] ${file.path} has a syntax error (attempt ${attempt}/${MAX_SYNTAX_ATTEMPTS}): ${syntaxProblem}`,
    );
  }

  // Still broken after the retry. Throwing here lets the normal "retry failed
  // files" flow handle it, instead of saving code that would break the preview.
  throw new Error(
    `The generated code for ${file.path} has a syntax error (${syntaxProblem})`,
  );
}
// Generate pending files with retries, shared by fresh builds and resumes.
// Stops immediately on rate limits so remaining files can be resumed later.
async function runGenerationRounds({
  pendingFiles,
  allFiles,
  prompt,
  files,
  callbacks,
  maxRetryRounds = 2,
}) {
  pendingFiles = pendingFiles.map((f) => ({ ...f }));

  for (let round = 0; round <= maxRetryRounds; round++) {
    if (pendingFiles.length === 0) break;

    if (round > 0) {
      console.log(
        `[Assistant]: Retrying ${round}/${maxRetryRounds} for ${pendingFiles.length} failed files: ${pendingFiles.map((f) => f.path).join(", ")}`,
      );
    }

    const results = await pMap(
      pendingFiles,
      async (file) => {
        try {
          if (callbacks?.onFileStart) {
            await callbacks.onFileStart(file.path);
          }

          const singleResult = await generateSingleFile(
            file,
            allFiles,
            prompt,
            files,
          );

          if (callbacks?.onFileComplete) {
            await callbacks.onFileComplete(file.path, singleResult.code);
          }

          return { success: true, file, result: singleResult };
        } catch (error) {
          return { success: false, file, error };
        }
      },
      { concurrency: MAX_CONCURRENCY },
    );

    const stillPending = [];
    let rateLimitHit = false;

    for (const entry of results) {
      if (entry.success) {
        const { path, code } = entry.result;
        files[path.startsWith("/") ? path : "/" + path] = code;
      } else {
        if (isRateLimitError(entry.error)) rateLimitHit = true;

        console.warn(
          `[Assistant]: File ${entry.file.path} failed in round ${round}: ${
            entry.error?.message || entry.error
          }`,
        );
        stillPending.push(entry.file);
      }
    }

    pendingFiles = stillPending;

    // Stop the whole run the moment we see a rate limit — retrying into a
    // limit just burns more of it, and the remaining files (this round's
    // stragglers plus anything not yet attempted) need to wait, not fail.
    if (rateLimitHit) {
      return { files, failedFiles: [], limited: true, pendingFiles };
    }
  }

  // Anything still pending after every round is a genuine failure (not a
  // rate limit) — placeholder it so the site still loads, and report it so
  // the builder can offer a per-file retry.
  const failedFiles = [];
  if (pendingFiles.length > 0) {
    const failedPath = pendingFiles.map((f) => f.path).join(", ");
    console.error(
      `[Assistant]: Failed to generate ${pendingFiles.length} files after all retry rounds: ${failedPath}`,
    );

    for (const file of pendingFiles) {
      const extension = file.path.split(".").pop()?.toLowerCase();

      if (extension === "css") {
        files[file.path] =
          `/* ${file.description} — Generation failed, please retry */\n`;
      } else {
        files[file.path] =
          "import React from 'react';\n\n" +
          `// ⚠️ This file could not be generated. Please retry.\n` +
          `// Purpose: ${file.description}\n\n` +
          "export default function Placeholder() {\n" +
          "  return (\n" +
          "    <div className='p-8 text-center text-zinc-400'>\n" +
          "      <p>⚠️ Component failed to generate. Please try again.</p>\n" +
          "    </div>\n" +
          "  );\n" +
          "}\n";
      }

      failedFiles.push(file.path);
    }
  }

  return { files, failedFiles, limited: false, pendingFiles: [] };
}

// Stub any imports that still don't resolve (a component the model
// referenced but never planned/generated) so the preview loads with a
// visible gap instead of a hard crash.
function stubUnresolvedImports(files) {
  const unresolvedImports = findUnresolvedImports(files);
  if (unresolvedImports.length === 0) return;

  console.warn(
    `[Assistant]: Stubbing ${unresolvedImports.length} unresolved import(s): ${unresolvedImports
      .map((u) => `'${u.importTarget}' from ${u.fromFile}`)
      .join(", ")}`,
  );

  for (const { resolvedPath, isCss } of unresolvedImports) {
    const alreadyStubbed =
      files[resolvedPath] ||
      files[`${resolvedPath}.jsx`] ||
      files[`${resolvedPath}.css`];
    if (alreadyStubbed) continue; // two files importing the same missing module

    if (isCss) {
      files[`${resolvedPath}.css`] =
        "/* Referenced by an import but never generated. */\n";
    } else {
      const rawName = resolvedPath.split("/").pop() || "Missing";
      const name = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(rawName)
        ? rawName
        : "MissingComponent";

      files[`${resolvedPath}.jsx`] =
        "import React from 'react';\n\n" +
        `// ⚠️ Referenced by an import but never generated.\n\n` +
        `export default function ${name}() {\n` +
        "  return (\n" +
        "    <div className='p-8 text-center text-zinc-400'>\n" +
        `      <p>⚠️ "${name}" was referenced but never generated. Try regenerating.</p>\n` +
        "    </div>\n" +
        "  );\n" +
        "}\n";
    }
  }
}

// Generate Project Files: plan -> build with fallback retries
export async function generateProject(prompt, callbacks) {
  // Planning
  console.log(
    `Phase 1: Planning file structure for: "${prompt.slice(0, 80)}..."`,
  );

  // PHASE 1: PLANNING FILE STRUCTURE
  let plan;
  try {
    const { object } = await generateObject({
      model,
      schema: FilePlanSchema,
      system: FILE_PLAN_SYSTEM,
      prompt: `Plan for: ${prompt}`,
      maxRetries: 2,
    });
    plan = object;
  } catch (error) {
    if (isRateLimitError(error)) {
      throw markRateLimit(
        error,
        "AI limit reached while planning the project.",
      );
    }
    throw enrichApiCallError(error, "AI:planning");
  }

  // ENSURE REQUIRED FILES EXIST
  if (!plan.files.find((f) => f.path === "/App.js")) {
    // Add missing App.js
    plan.files.unshift({
      path: "/App.js",
      description: "Main entry point",
      exports: "default App",
      imports: ["./styles.css"],
    });
  }

  if (!plan.files.find((f) => f.path === "/styles.css")) {
    // Add missing stylesheet
    plan.files.push({
      path: "/styles.css",
      description: "Global CSS",
      exports: "none",
      imports: [],
    });
  }

  // Notify if plan is ready
  if (callbacks?.onPlan) {
    await callbacks.onPlan(plan);
  }

  // PHASE 2: GENERATION OF FILES
  console.log(
    `Phase 2: Generating ${plan.files.length} files in parallel (concurrency=${MAX_CONCURRENCY}): ${plan.files.map((f) => f.path).join(", ")}`,
  );

  const files = {};

  const { failedFiles, limited, pendingFiles } = await runGenerationRounds({
    pendingFiles: plan.files,
    allFiles: plan.files,
    prompt,
    files,
    callbacks,
  });

  // Hit the AI's rate limit partway through — stop here with whatever was
  // written so far. The caller persists this as a "limit" state; nothing is
  // placeholdered, so a resume just picks up the remaining files.
  if (limited) {
    return {
      limited: true,
      files,
      pendingFiles,
      plan,
    };
  }

  // SAFETY NET: some imports still won't resolve even after fixImportPaths —
  // that happens when the model references a component it never actually
  // planned/generated (not just planned-but-misplaced). Left alone, this is
  // what crashes the Sandpack preview with "Could not find module in path".
  stubUnresolvedImports(files);

  // FINAL VALIDATION
  // Checking if App.js exists
  if (!files["/App.js"]) {
    throw new Error("Assistant didn't generate App.js");
  }

  // Return the generated project
  return {
    files,
    description: plan.projectDescription,
    failedFiles,
  };
}

// Resume a generation that previously stopped on an AI limit: continues
// writing only the files that are still missing, reusing the plan and the
// files that already made it through. Goes through the exact same
// rate-limit-aware round logic as the initial build.
export async function generateRemainingFiles(
  prompt,
  plannedFiles,
  alreadyGeneratedFiles,
  pendingFiles,
  callbacks,
) {
  console.log(
    `[Assistant]: Resuming generation for ${pendingFiles.length} remaining file(s): ${pendingFiles.map((f) => f.path).join(", ")}`,
  );

  const files = { ...alreadyGeneratedFiles };

  const {
    failedFiles,
    limited,
    pendingFiles: stillPending,
  } = await runGenerationRounds({
    pendingFiles,
    allFiles: plannedFiles,
    prompt,
    files,
    callbacks,
  });

  if (limited) {
    return { limited: true, files, pendingFiles: stillPending };
  }

  stubUnresolvedImports(files);

  return { files, failedFiles };
}

// ==========================================================
// REVISE PROJECT
// ==========================================================
export async function reviseProject(
  prompt,
  manifest,
  relevantFiles,
  recentMessages,
) {
  // Holds all context for AI
  const contextParts = [];

  contextParts.push("## Current Project Files (manifest)");

  // Add markdown code block
  contextParts.push("```");

  for (const f of manifest) {
    contextParts.push(`${f.path} (${f.hash}, ${f.size}B)`);
  }

  // Close markdown code block
  contextParts.push("```");

  // ADDING RELEVANT CONTENT
  if (Object.keys(relevantFiles).length > 0) {
    contextParts.push("\n## File Content (for reference)");

    // Loop through every file and its content
    for (const [path, content] of Object.entries(relevantFiles)) {
      contextParts.push(`\n### ${path}\n\`\`\`\n${content}\n\`\`\``);
    }
  }

  // ADDING RECENT CONVERSATION HISTORY
  if (recentMessages.length > 0) {
    contextParts.push("\n## Recent Conversation");

    // Keep only last 3 messages
    for (const msg of recentMessages.slice(-3)) {
      // Adding message along with the role
      contextParts.push(`${msg.role}: ${msg.content}`);
    }
  }

  // Adding current revision request
  contextParts.push(`\n## Revision Request\n${prompt}`);
  console.log(`[Assistant]: Revising the project...`);

  // ASK AI FOR STRUCTURED REVISION OPERATIONS
  const { object: rawParsed } = await generateObjectWithRetry(
    {
      model,
      schema: RevisionResultSchema,
      system: REVISE_SYSTEM,
      prompt: contextParts.join("\n"),
      maxRetries: 2,
      // Revisions return full file contents for "create" ops and can run
      // long; an unset limit lets the provider default (sometimes too low)
      // cut the JSON off mid-object, which also looks like a parse failure.
      maxOutputTokens: 8000,
      // If the model wraps the JSON in markdown fences or adds trailing
      // prose, strip it instead of failing the whole revision.
      repairText: async ({ text }) => {
        const match = text.match(/\{[\s\S]*\}/);
        return match ? match[0] : null;
      },
    },
    { label: "reviseProject" },
  );

  // Check AI returned an operations array
  if (rawParsed && Array.isArray(rawParsed.operations)) {
    // Process every operation returned by AI
    rawParsed.operations = rawParsed.operations.map((op) => {
      if (!op || typeof op !== "object") {
        return op;
      }

      // Convert operation name to trimmed lowercase string
      let opStr = String(op.op || "")
        .trim()
        .toLowerCase();

      // Converting operation names to standard names
      if (["create", "add", "new"].includes(opStr)) {
        op.op = "create";
      } else if (["update", "edit", "modify", "patch"].includes(opStr)) {
        op.op = "update";
      } else if (["delete", "remove", "del", "rm"].includes(opStr)) {
        op.op = "delete";
      }

      // Normalizing file path
      if (op.path && typeof op.path === "string" && !op.path.startsWith("/")) {
        op.path = "/" + op.path;
      }

      // Normalize content of newly created file
      if (op.content) {
        op.content = normalizeContent(op.content);
      }

      // NOTE: the "search" and "replace" text of an update is NOT cleaned up here.
      // A short snippet can legitimately contain "\n" (for example text.split("\n")),
      // and cleaning it by mistake would stop it from matching the file.
      // diff.js uses the text as written first, and only cleans it up if needed.

      // VALIDATE CREATE OPERATION
      if (op.op === "create" && op.content) {
        const validation = validateRevisionContent(
          op.content,
          op.path,
          "create",
        );

        // Replace original content with validated content
        op.content = validation.content;

        if (validation.warnings.length > 0) {
          console.log(
            `[Validator] Revision create adjustment for ${op.path}:\n - ${validation.warnings.join("\n - ")}`,
          );
        }
      } else if (op.op === "update" && op.replace) {
        // Validate replacement code
        // "update" tells validator that this is intended to replace part of an existing file
        const validation = validateRevisionContent(
          op.replace,
          op.path,
          "update",
        );

        // Store the corrected replacement content
        op.replace = validation.content;

        if (validation.warnings.length > 0) {
          console.log(
            `[Validator] Revision update adjustment for ${op.path}:\n - ${validation.warnings.join("\n - ")}`,
          );
        }
      }

      // Return normalized operation
      // The map() function uses this returned value to create
      // the new operations array.
      return op;
    });
  }
  // Return the final parsed revision result.
  return rawParsed;
}