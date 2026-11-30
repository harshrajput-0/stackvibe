import mongoose from "mongoose";
import { after } from "next/server";
import Project from "@/models/project.model.js";
import { slugify } from "@/lib/utils/slugify.js";
import { getOwnerHandle } from "@/lib/utils/ownerHandle.js";
import { projectDetailsSchema } from "@/lib/validators/project.js";
import { hashContent } from "@/lib/utils/hashContent.js";
import { HttpError } from "@/lib/httpErrors.js";
import {
  generateProject,
  generateRemainingFiles,
  generateSingleFile,
  isRateLimitError,
  reviseProject,
} from "@/lib/generation/ai.js";
import { applyOperations } from "@/lib/generation/diff.js";

function requireUser(userId) {
  if (!userId) {
    throw new HttpError(401, "Unauthorized");
  }
}

function createProjectName(prompt) {
  const words = prompt
    .trim()
    .split(/\s+/)
    .slice(0, 4);

  const name = words.join(" ");

  return name || "Untitled Project";
}

// Is this slug already used by another of the owner's projects?
async function isSlugTaken(owner, slug, excludeId) {
  const filter = { owner, slug };
  if (excludeId) filter._id = { $ne: excludeId };
  return Boolean(await Project.exists(filter));
}

// Assign a public prefix (ownerHandle) to all of this owner's existing projects.
//
// Older projects were published at /<slug> or /<publicSlug>.
// Preserve their old URLs in `publicSlug` before adding the prefix,
// allowing existing links to redirect to the new prefixed URLs.
async function ensureOwnerHandle(owner) {
  await Project.updateMany(
    { owner, ownerHandle: null, published: true, publicSlug: null },
    [{ $set: { publicSlug: "$slug" } }],
    { updatePipeline: true },
  );

  await Project.updateMany(
    { owner, ownerHandle: null },
    { $set: { ownerHandle: getOwnerHandle(owner) } },
  );
}

// Slug for a new project: "coffee-shop", then "coffee-shop-2", "-3", …
async function createUniqueSlug(owner, name) {
  const base = slugify(name);
  let slug = base;
  for (let attempt = 2; await isSlugTaken(owner, slug); attempt++) {
    slug = `${base}-${attempt}`;
  }
  return slug;
}

function filesToObject(files) {
  const filesObj = {};
  for (const [path, entry] of Object.entries(files || {})) {
    filesObj[path] = entry.content;
  }
  return filesObj;
}

// Create a new project from a prompt
export async function createProject(userId, prompt) {
  requireUser(userId);

  if (!prompt || !prompt.trim()) {
    throw new HttpError(400, "Prompt is required!");
  }

  // Generating slug from prompt
  const name = createProjectName(prompt);
  const slug = await createUniqueSlug(userId, name);

  // Create the project in DB immediately with "pending" status
const project = await Project.create({
  name,
  slug,
  ownerHandle: getOwnerHandle(userId),
  description: prompt,
  files: {},
  messages: [
    { role: "user", content: prompt },
    { role: "assistant", content: "Planning the project..." },
  ],
  version: 0,
  owner: userId,
  status: "pending",
  filesPlanned: [],
  filesGenerated: [],
  currentFile: null,
  error: null,
});

  // Kick off generation in the background.
  //
  // after() runs the job once the response has been sent, and on Vercel it keeps
  // this function alive until the job is finished. Without it the job can be
  // stopped the moment the response goes out. The longest it may run is set by
  // `maxDuration` in the API route file (300 seconds).
  const projectId = project._id.toString();
  after(() =>
    runBackgroundGeneration(projectId, prompt).catch((err) => {
      console.error(`[Assistant] Unable to generate the project ${projectId}:`, err);
    }),
  );

  return {
    _id: project._id,
    name: project.name,
    slug: project.slug,
    description: project.description,
    files: project.files,
    messages: project.messages,
    version: project.version,
    status: project.status,
    filesPlanned: project.filesPlanned,
    filesGenerated: project.filesGenerated,
  };
}

// Shared progress callbacks for fresh builds and resumes to track the plan,
// current file, and generated file content.
function makeGenerationCallbacks(projectId) {
  return {
    onPlan: async (plan) => {
      console.log(`[Assistant] Plan created for the project ${projectId}.
          Planned ${plan.files.length} files`);

      const fileList = plan.files.map((f) => `- \`${f.path}\`: ${f.description}`).join("\n");

      await Project.findByIdAndUpdate(projectId, {
        name: plan.projectName || "Generated Project",
        status: "generating",
        filesPlanned: plan.files,
        $push: {
          messages: {
            role: "assistant",
            content: `Planned website structure:\n${fileList}`,
            timestamp: new Date(),
          }
        }
      })
    },

    onFileStart: async (path) => {
      console.log(`[Assistant] Starting file ${path} for project ${projectId}`);

      await Project.findByIdAndUpdate(projectId, {
        currentFile: path,
      })
    },

    // FIXED: The condition was inverted, so successful generations weren't saved
// and missing projects caused an error when accessing `project.files`.
    onFileComplete: async (path, code) => {
      console.log(`[Assistant] Finished file ${path} for project ${projectId}`);

// Files are generated concurrently (MAX_CONCURRENCY), so multiple
// onFileComplete calls can run simultaneously. Read-mutate-save could
// cause race conditions, overwriting earlier updates and splitting
// consecutive "Created file" messages into separate bubbles.
//
// Use an atomic update per file to prevent concurrent writes from
// clobbering each other.
//
// Note: File paths contain dots (e.g. "/components/Footer.js"), so
// regular $set would interpret them as nested fields. $setField treats
// the path as a literal key (MongoDB 5+).
//
// Mongoose 9 requires `updatePipeline: true` for array-based updates.
// See: https://mongoosejs.com/docs/migrating_to_9.html#update-pipelines-disallowed-by-default
      await Project.findByIdAndUpdate(
        projectId,
        [
          {
            $set: {
              files: {
                $setField: {
                  field: path,
                  input: { $ifNull: ["$files", {}] },
                  value: { content: code, hash: hashContent(code) },
                },
              },
              filesGenerated: {
                $concatArrays: [{ $ifNull: ["$filesGenerated", []] }, [path]],
              },
              messages: {
                $concatArrays: [
                  "$messages",
                  [
                    {
                      role: "assistant",
                      content: `Created file "${path}"`,
                      timestamp: new Date(),
                    },
                  ],
                ],
              },
              currentFile: null,
            },
          },
        ],
        { updatePipeline: true },
      );
    }
  };
}

// Save the rate-limited state while keeping completed files untouched,
// so Resume can continue from where generation stopped.
async function markGenerationLimited(projectId, remainingCount) {
  await Project.findByIdAndUpdate(projectId, {
    status: "limit",
    currentFile: null,
    $push: {
      messages: {
        role: "assistant",
        content:
          remainingCount > 0
            ? `AI limit reached. ${remainingCount} file${remainingCount === 1 ? "" : "s"} still need${remainingCount === 1 ? "s" : ""} to be written — resume building once the limit clears.`
            : "AI limit reached while planning the project. Resume building once the limit clears.",
        timestamp: new Date(),
      },
    },
  });
}

// Save the completed generation and track files that fell back to
// placeholders so the builder can show incomplete files with retry actions.
async function markGenerationComplete(projectId, result) {
  const project = await Project.findById(projectId);
  if (!project) return;

  const total = project.filesPlanned?.length || 0;
  const failedFiles = result.failedFiles || [];

  project.status = "completed";
  project.version = project.version || 1;
  project.filesFailed = failedFiles;
  if (result.description) {
    project.name = result.description;
  }

  project.messages.push({
    role: "assistant",
    content:
      failedFiles.length > 0
        ? `Built ${total - failedFiles.length} of ${total} files. ${failedFiles.length} couldn't be generated and use a placeholder for now — you can retry them individually.`
        : "Website generated successfully! You can view and edit files now",
    timestamp: new Date(),
  });
  await project.save();
}

// Persist a hard failure (not a rate limit, not a per-file fallback — the
// whole run threw, e.g. no App.js could be produced at all).
async function markGenerationFailed(projectId, error) {
  console.error(`[Assistant] Cannot generate files for project ${projectId}:`, error);

  await Project.findByIdAndUpdate(projectId, {
    status: "failed",
    error: error.message,
    $push: {
      messages: {
        role: "assistant",
        content: `Generation failed: ${error.message}`,
        timestamp: new Date(),
      }
    }
  })
}

// How long a project may say "building" without ANY saved progress before we
// decide the server stopped working on it (for example, it was shut down).
// Every file that starts or finishes refreshes `updatedAt`, and the API routes
// may run for at most 300 seconds (`maxDuration`), so 6 minutes of silence
// means the run is dead.
const STALE_RUN_MS = 6 * 60 * 1000;
const STALE_RUN_MESSAGE =
  "The build was interrupted before it finished. Resume to continue from the files that were already saved.";

// If a build died halfway, mark it as "failed" so the builder shows a Resume
// button instead of waiting forever. Returns the up-to-date project.
async function failIfRunIsStale(project) {
  const isBuilding =
    project.status === "pending" || project.status === "generating";
  const quietForMs = Date.now() - new Date(project.updatedAt).getTime();

  if (!isBuilding || !(quietForMs >= STALE_RUN_MS)) {
    return project;
  }

  // The filter is part of the update, so this only changes the project if it is
  // STILL building and STILL silent. A run that is alive can never be overwritten.
  const stopped = await Project.findOneAndUpdate(
    {
      _id: project._id,
      status: { $in: ["pending", "generating"] },
      updatedAt: { $lt: new Date(Date.now() - STALE_RUN_MS) },
    },
    {
      status: "failed",
      currentFile: null,
      error: STALE_RUN_MESSAGE,
      $push: {
        messages: {
          role: "assistant",
          content: STALE_RUN_MESSAGE,
          timestamp: new Date(),
        },
      },
    },
    { returnDocument: "after" },
  );

  // null means progress was saved in the meantime (or another request already
  // handled it), so read the latest version instead.
  return stopped || (await Project.findById(project._id)) || project;
}

// Background AI generation job
export async function runBackgroundGeneration(projectId, prompt) {
  try {
    console.log(`[Assistant]: Start Generation for project ${projectId}`);

    const result = await generateProject(prompt, makeGenerationCallbacks(projectId));

    if (result.limited) {
      await markGenerationLimited(projectId, result.pendingFiles?.length || 0);
      return;
    }

    console.log(`[Assistant] Successfully generated project ${projectId}`);
    await markGenerationComplete(projectId, result);
  } catch (error) {
    if (error.isRateLimit || isRateLimitError(error)) {
      await markGenerationLimited(projectId, 0);
      return;
    }
    await markGenerationFailed(projectId, error);
  }
}

// Continue a rate-limited generation in the background by generating only
// missing files, or restarting the plan if no plan was created yet.
export async function runBackgroundResume(projectId, prompt) {
  try {
    const project = await Project.findById(projectId);
    if (!project) return;

    const hasPlan = (project.filesPlanned || []).length > 0;

    let result;
    if (!hasPlan) {
      result = await generateProject(prompt, makeGenerationCallbacks(projectId));
    } else {
      const alreadyGenerated = {};
      for (const [path, entry] of Object.entries(project.files || {})) {
        alreadyGenerated[path] = entry.content;
      }
      const generatedSet = new Set(project.filesGenerated || []);
      const pending = project.filesPlanned.filter((f) => !generatedSet.has(f.path));

      result = await generateRemainingFiles(
        prompt,
        project.filesPlanned,
        alreadyGenerated,
        pending,
        makeGenerationCallbacks(projectId),
      );
    }

    if (result.limited) {
      await markGenerationLimited(projectId, result.pendingFiles?.length || 0);
      return;
    }

    console.log(`[Assistant] Resumed generation complete for project ${projectId}`);
    await markGenerationComplete(projectId, result);
  } catch (error) {
    if (error.isRateLimit || isRateLimitError(error)) {
      await markGenerationLimited(projectId, 0);
      return;
    }
    await markGenerationFailed(projectId, error);
  }
}

// Resume generation after an AI limit by restarting the project and
// continuing the remaining files in the background.
export async function resumeGenerationBySlug(slug, userId) {
  requireUser(userId);

  let project = await Project.findOne({ slug, owner: userId });
  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  // A build that silently died still says "generating". Treat it as failed so it can be resumed.
  project = await failIfRunIsStale(project);

  // "limit" = rate-limited partway through, resumes the remaining files.
  // "failed" = the run threw outright (often the same underlying cause,
  // just not always classified as a rate limit) — runBackgroundResume
  // already restarts cleanly from scratch when there's no saved plan, so
  // it's safe to retry from here too.
  const nextStatus =
    (project.filesPlanned || []).length > 0 ? "generating" : "pending";

  // Change the status ONLY if it is still "limit" or "failed". This is a single
  // database step, so if two requests arrive together (a double-click, or two
  // tabs) only one of them wins and starts the job.
  const resumed = await Project.findOneAndUpdate(
    { _id: project._id, status: { $in: ["limit", "failed"] } },
    { status: nextStatus },
    { returnDocument: "after" },
  );
  if (!resumed) {
    throw new HttpError(
      400,
      "This project isn't waiting on the AI limit or a failed build.",
    );
  }

  const projectId = resumed._id.toString();
  const prompt = resumed.description;
  after(() =>
    runBackgroundResume(projectId, prompt).catch((err) => {
      console.error(`[Assistant] Unable to resume generation for project ${projectId}:`, err);
    }),
  );

  return serializeProject(resumed);
}

// Regenerate a single placeholder file and return the updated project immediately.
export async function retryFileBySlug(slug, userId, path) {
  requireUser(userId);

  if (!path || typeof path !== "string") {
    throw new HttpError(400, "File path is required");
  }

  const project = await Project.findOne({ slug, owner: userId });
  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  const plannedFile = (project.filesPlanned || []).find((f) => f.path === path);
  if (!plannedFile) {
    throw new HttpError(404, "That file isn't part of this project's plan");
  }

  const alreadyGenerated = {};
  for (const [p, entry] of Object.entries(project.files || {})) {
    if (p !== path) alreadyGenerated[p] = entry.content;
  }

  try {
    const singleResult = await generateSingleFile(
      plannedFile,
      project.filesPlanned,
      project.description,
      alreadyGenerated,
    );

    project.files = project.files || {};
    project.files[path] = {
      content: singleResult.code,
      hash: hashContent(singleResult.code),
    };
    project.filesFailed = (project.filesFailed || []).filter((p) => p !== path);
    if (!(project.filesGenerated || []).includes(path)) {
      project.filesGenerated = [...(project.filesGenerated || []), path];
    }
    project.messages.push({
      role: "assistant",
      content: `Retried "${path}" — generated successfully.`,
      timestamp: new Date(),
    });
    project.markModified("files");
    await project.save();

    return serializeProject(project);
  } catch (error) {
    if (isRateLimitError(error)) {
      throw new HttpError(429, "AI limit reached. Try retrying this file again shortly.");
    }
    console.error(`[Assistant] Retry failed for ${path} on project ${project._id}:`, error);
    throw new HttpError(500, error.message || "Failed to regenerate the file");
  }
}

// List all projects owned by the user
export async function listProjects(userId) {
  requireUser(userId);

  await ensureOwnerHandle(userId);

  return Project.find(
    { owner: userId },
    {
      name: 1,
      slug: 1,
      ownerHandle: 1,
      description: 1,
      thumbnail: 1,
      published: 1,
      version: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  ).sort({ updatedAt: -1 });
}

function serializeProject(project) {
  return {
    _id: project._id,
    name: project.name,
    slug: project.slug,
    ownerHandle: project.ownerHandle,
    description: project.description,
    files: filesToObject(project.files),
    messages: project.messages,
    version: project.version,
    status: project.status,
    filesPlanned: project.filesPlanned,
    filesGenerated: project.filesGenerated,
    filesFailed: project.filesFailed,
    currentFile: project.currentFile,
    error: project.error,
    createdAt: project.createdAt,
    published: project.published,
    thumbnail: project.thumbnail,
  };
};

// Get project details
export async function getProjectById(id, userId) {
  requireUser(userId);

  let project = await Project.findOne({ _id: id, owner: userId });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  if (!project.ownerHandle) {
    await ensureOwnerHandle(userId);
    project = await Project.findById(project._id);
  }

  return serializeProject(project);
}

//
//
export async function getProjectBySlug(slug, userId) {
  requireUser(userId);

  let project = await Project.findOne({ slug, owner: userId });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  // If a build died halfway, mark it as failed so the builder offers "Resume".
  project = await failIfRunIsStale(project);

  // Older projects don't have a public prefix yet — add it once.
  if (!project.ownerHandle) {
    await ensureOwnerHandle(userId);
    project = await Project.findById(project._id);
  }

  return serializeProject(project);
}

// Delete a project
export async function deleteProject(id, userId) {
  requireUser(userId);

  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(404, "Project not found");
  }

  const result = await Project.findOneAndDelete({ _id: id, owner: userId });

  if (!result) {
    throw new HttpError(404, "Project not found");
  }

  return { _id: id };
}

// Overwrite ALL of a project's files with the ones given.
// NOTE: the builder no longer uses this. It replaces every file, so a stale
// browser copy could undo newer changes. Use saveProjectFileEdits() below instead.
export async function updateProjectFiles(id, userId, files) {
  requireUser(userId);

  if (!files || typeof files !== "object") {
    throw new HttpError(400, "Files object is required");
  }

  const project = await Project.findOne({ _id: id, owner: userId });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  // Rebuild the project's files map with content + hashes
  const newFiles = {};
  for (const [path, content] of Object.entries(files)) {
    if (typeof content === "string") {
      newFiles[path] = { content, hash: hashContent(content) };
    }
  }

  project.files = newFiles;
  await project.save();

  return {
    _id: project._id,
    name: project.name,
    description: project.description,
    files: filesToObject(project.files),
    messages: project.messages,
    version: project.version,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

// Limits for one save request
const MAX_FILES_PER_SAVE = 100;
const MAX_FILE_CHARS = 500_000;

// Save edits to SOME of a project's files. Only the files you send are changed.
// Every other file, including anything the AI or another tab changed in the
// meantime, is left exactly as it is. Saving a file also takes it off the
// "failed files" list, because you have fixed it by hand.
export async function saveProjectFileEdits(id, userId, files) {
  requireUser(userId);

  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(404, "Project not found");
  }
  if (!files || typeof files !== "object" || Array.isArray(files)) {
    throw new HttpError(400, "Files object is required");
  }

  const entries = Object.entries(files);
  if (entries.length === 0) {
    throw new HttpError(400, "There are no changed files to save");
  }
  if (entries.length > MAX_FILES_PER_SAVE) {
    throw new HttpError(400, `You can save at most ${MAX_FILES_PER_SAVE} files at once`);
  }
  for (const [path, content] of entries) {
    if (typeof content !== "string") {
      throw new HttpError(400, `The content of ${path} must be text`);
    }
    if (content.length > MAX_FILE_CHARS) {
      throw new HttpError(400, `${path} is too large to save`);
    }
  }

  // The editor can only change files that already exist, so refuse unknown paths.
  const existing = await Project.findOne({ _id: id, owner: userId }, { files: 1 }).lean();
  if (!existing) {
    throw new HttpError(404, "Project not found");
  }
  const knownPaths = new Set(Object.keys(existing.files || {}));
  const missing = entries
    .map(([path]) => path)
    .filter((path) => path.startsWith("$") || !knownPaths.has(path));
  if (missing.length > 0) {
    throw new HttpError(
      409,
      `These files no longer exist in the project: ${missing.join(", ")}. Reload the page and try again.`,
    );
  }

  // Add each edited file to the files map, one $setField per file. File paths
  // contain dots, so a normal $set would treat them as nested fields.
  // $literal makes sure text that starts with "$" is saved as plain text.
  let filesExpression = { $ifNull: ["$files", {}] };
  for (const [path, content] of entries) {
    filesExpression = {
      $setField: {
        field: path,
        input: filesExpression,
        value: { content: { $literal: content }, hash: hashContent(content) },
      },
    };
  }

  const paths = entries.map(([path]) => path);

  const updated = await Project.findOneAndUpdate(
    { _id: id, owner: userId },
    [
      {
        $set: {
          files: filesExpression,
          // Take the saved files off the "failed files" list
          filesFailed: {
            $filter: {
              input: { $ifNull: ["$filesFailed", []] },
              cond: { $not: [{ $in: ["$$this", paths] }] },
            },
          },
        },
      },
    ],
    { updatePipeline: true, returnDocument: "after" },
  );

  if (!updated) {
    throw new HttpError(404, "Project not found");
  }

  return {
    _id: updated._id,
    version: updated.version,
    updatedAt: updated.updatedAt,
    saved: paths,
  };
}

// Publish a project so anyone can access it at:
// stackvibe.vercel.app/<ownerHandle>/<slug>
//
// The public URL uses the current slug, so renaming the slug
// automatically changes the live link without storing another URL.
export async function publishProject(id, userId) {
  requireUser(userId);

  // An id that isn't a valid Mongo id can never match a project.
  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(404, "Project not found");
  }

  await ensureOwnerHandle(userId);

  const project = await Project.findOneAndUpdate(
    { _id: id, owner: userId },
    { published: true },
    { returnDocument: "after" },
  );

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return {
    _id: project._id,
    name: project.name,
    slug: project.slug,
    ownerHandle: project.ownerHandle,
    description: project.description,
    version: project.version,
    published: project.published,
  };
}

// Get a publicly published project (no auth required)
export async function getPublicProject(id) {
  const project = await Project.findById(id);

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  if (!project.published) {
    throw new HttpError(403, "Project is not published");
  }

  return {
    _id: project._id,
    name: project.name,
    description: project.description,
    files: filesToObject(project.files),
    version: project.version,
  };
}


// Public site lookup: /<ownerHandle>/<slug>. The slug only has to be unique
// inside one user's account, so two users can both have "coffee-shop".
export async function getPublicProjectByHandle(ownerHandle, slug) {
  const project = await Project.findOne({
    published: true,
    ownerHandle,
    slug,
  });

  if (!project) {
    throw new HttpError(404, "Site not found");
  }

  // Only send what the public page needs. Never send the owner's id,
  // the chat history, etc.
  return {
    name: project.name,
    description: project.description,
    files: filesToObject(project.files),
  };
}

// OLD links: /<slug> from before prefixes existed. Used only so those links
// keep working — the page redirects them to the new /<ownerHandle>/<slug>.
export async function getLegacyPublicProject(slug) {
  const project = await Project.findOne({
    published: true,
    publicSlug: slug,
  });

  if (!project) {
    throw new HttpError(404, "Site not found");
  }

  return {
    ownerHandle: project.ownerHandle,
    slug: project.slug,
    name: project.name,
    description: project.description,
    files: filesToObject(project.files),
  };
}

// Build a compact manifest (path + hash + size) instead of sending full
// file contents — used to give the AI a cheap overview of the project.
export function buildManifest(files) {
  const manifest = [];

  for (const [path, entry] of Object.entries(files || {})) {
    manifest.push({ path, hash: entry.hash, size: entry.content.length });
  }
  return manifest;
}

// Send a revision prompt and apply the AI's resulting operations
export async function chatOnProject(id, userId, prompt) {
  requireUser(userId);

  if (!prompt || typeof prompt !== "string") {
    throw new HttpError(400, "Prompt is required");
  }

  const project = await Project.findOne({ _id: id, owner: userId });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return reviseAndSave(project, prompt);
}

async function reviseAndSave(project, prompt) {  
  // Set status to revising and save the user's prompt immediately
  project.status = "revising";
  project.messages.push({
    role: "user",
    content: prompt,
    timestamp: new Date(),
  });
  await project.save();

  try {
    // Build compact manifest (path + hash + size) instead of sending all code
    const manifest = buildManifest(project.files);

    // Only send full content for files the prompt actually mentions by name
    // (or, if nothing matches, a small fallback set) — sending every file's
    // full content on every revision bloats the request and makes the AI
    // gateway far more likely to time out mid-response, which is what
    // produces the "Invalid JSON response" error (a truncated/non-JSON
    // HTTP body, not a bad AI answer).
    const allPaths = Object.keys(project.files || {});
    const mentioned = allPaths.filter((path) => {
      const base = path.split("/").pop();
      return prompt.includes(path) || (base && prompt.includes(base));
    });
    const MAX_RELEVANT_FILES = 8;
    const pathsToSend = (mentioned.length > 0 ? mentioned : allPaths).slice(
      0,
      MAX_RELEVANT_FILES,
    );

    const relevantFiles = {};
    for (const path of pathsToSend) {
      relevantFiles[path] = project.files[path].content;
    }

    // Recent messages for context
    const recentMessages = project.messages.slice(-4).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    console.log(
      `Revising project ${project._id}: "${prompt.slice(0, 80)}..." (${manifest.length} files)`,
    );

    // Call AI with manifest + relevant files
    const result = await reviseProject(
      prompt,
      manifest,
      relevantFiles,
      recentMessages,
    );

    console.log(
      `[Assistant] got ${result.operations.length} operations: ${result.description}`,
    );

    // Apply operations on file map
    const { files: updatedFiles, applied, errors } = applyOperations(
      project.files,
      result.operations,
    );

    if (errors.length > 0) {
      console.log(`[Diff] Error applying operations:`, errors);
    }

    // What the person reads in the chat. If something could not be applied, say
    // so. Otherwise the AI's cheerful description would hide the problem.
    let reply = result.description;
    if (errors.length > 0) {
      reply =
        applied.length > 0
          ? `${result.description}\n\nSome changes couldn't be applied: ${errors.join("; ")}`
          : `I couldn't apply that change, so nothing was saved: ${errors.join("; ")}`;
    }

    // Update project in DB
    project.files = updatedFiles;
    project.markModified("files");
    project.version += 1;
    project.status = "completed";
    project.messages.push({
      role: "assistant",
      content: reply,
      timestamp: new Date(),
    });

    await project.save();

    // Return the updated project
    const filesObj = {};
    for (const [path, entry] of Object.entries(project.files)) {
      filesObj[path] = entry.content;
    }

    return {
      _id: project._id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      files: filesObj,
      messages: project.messages,
      version: project.version,
      status: project.status,
      applied,
      errors,
      aiDescription: reply,
    };
  } catch (error) {
    console.error(`[AI Revision Error] ${error.message}`);

    await Project.findByIdAndUpdate(project._id, {
      status: "failed",
      error: error.message,
    });

    throw new HttpError(500, error.message || "Failed to process revision request");
  }
}



// Same as chatOnProject, but looks the project up by slug — this is what
// the builder page (slug-routed) actually calls.
export async function chatOnProjectBySlug(slug, userId, prompt) {
  requireUser(userId);

  if (!prompt || typeof prompt !== "string") {
    throw new HttpError(400, "Prompt is required");
  }

  const project = await Project.findOne({ slug, owner: userId });

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return reviseAndSave(project, prompt);
}



// Update a project's name, description, URL slug and/or thumbnail.
// Only the fields present in `details` are validated and changed.
export async function updateProjectDetails(id, userId, details) {
  requireUser(userId);

  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(404, "Project not found");
  }

  // Same schema the edit dialog uses. Unknown fields are dropped.
  const parsed = projectDetailsSchema.safeParse(details ?? {});
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0].message);
  }

  const updates = parsed.data;

  if (Object.keys(updates).length === 0) {
    throw new HttpError(400, "Nothing to update");
  }

  // The slug only has to be unique inside THIS user's account.
  if (updates.slug && (await isSlugTaken(userId, updates.slug, id))) {
    throw new HttpError(409, "You already have a project with that URL");
  }

  let project;
  try {
    project = await Project.findOneAndUpdate(
      { _id: id, owner: userId },
      { $set: updates },
      { returnDocument: "after" },
    );
  } catch (err) {
    // Two requests grabbed the same slug at the same time — the unique
    // index (owner + slug) stopped the second one.
    if (err?.code === 11000) {
      throw new HttpError(409, "You already have a project with that URL");
    }
    throw err;
  }

  if (!project) {
    throw new HttpError(404, "Project not found");
  }

  return {
    _id: project._id,
    name: project.name,
    slug: project.slug,
    ownerHandle: project.ownerHandle,
    published: project.published,
    description: project.description,
    thumbnail: project.thumbnail,
    version: project.version,
    updatedAt: project.updatedAt,
  };
}