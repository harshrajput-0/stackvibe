import { hashContent } from "@/lib/utils/hashContent";
import { normalizeContent } from "./contentNormalizer.js";
import { findSyntaxError } from "./syntaxCheck.js";

// Apply AI file operations (create, update, delete) to project files.
//
// Returns { files, applied, errors }.
//
// Safety rule: if the changes would leave a file with a syntax error, NOTHING is
// applied (the files come back unchanged). That way a bad AI edit can never
// break a site that was working.
export function applyOperations(currentFiles, operations) {
  const files = { ...currentFiles };
  const applied = [];
  const errors = [];
  const changedPaths = []; // files that were created or updated

  for (const op of operations) {
    try {
      switch (op.op) {
        case "create": {
          if (!op.content) {
            errors.push(`create ${op.path}: missing content`);
            break;
          }
          files[op.path] = {
            content: op.content,
            hash: hashContent(op.content),
          };
          changedPaths.push(op.path);
          applied.push(`created ${op.path}`);
          break;
        }

        case "update": {
          const existing = files[op.path];
          if (!existing) {
            errors.push(`update ${op.path}: file not found`);
            break;
          }
          if (!op.search || op.replace == null) {
            errors.push(`update ${op.path}: missing search/replace`);
            break;
          }

          const result = replaceInFile(existing.content, op.search, op.replace);

          if (result.status === "not_found") {
            errors.push(`update ${op.path}: search string not found`);
            break;
          }
          if (result.status === "ambiguous") {
            errors.push(
              `update ${op.path}: the text to change appears ${result.count} times, so I couldn't tell which one to edit`,
            );
            break;
          }

          files[op.path] = {
            content: result.content,
            hash: hashContent(result.content),
          };
          changedPaths.push(op.path);
          applied.push(`updated ${op.path}`);
          break;
        }

        case "delete": {
          if (files[op.path]) {
            delete files[op.path];
            applied.push(`deleted ${op.path}`);
          } else {
            errors.push(`delete ${op.path}: file not found`);
          }
          break;
        }

        default:
          errors.push(`unknown op: ${op.op}`);
      }
    } catch (err) {
      errors.push(`${op.op} ${op.path}: ${err.message}`);
    }
  }

  // Safety net: don't save changes that would break the site.
  const syntaxProblems = findBrokenFiles(currentFiles, files, changedPaths);
  if (syntaxProblems.length > 0) {
    return {
      files: { ...currentFiles },
      applied: [],
      errors: [...errors, ...syntaxProblems],
    };
  }

  return { files, applied, errors };
}

// Look at every file the AI created or updated. Report a file when:
//  - it is brand new and has a syntax error, or
//  - it worked before and now has a syntax error.
// (If a file was ALREADY broken before, we let the change through, because the
//  AI may be fixing it step by step.)
function findBrokenFiles(oldFiles, newFiles, changedPaths) {
  const problems = [];

  for (const path of new Set(changedPaths)) {
    const newError = findSyntaxError(newFiles[path]?.content, path);
    if (!newError) continue;

    const oldCode = oldFiles[path]?.content;
    const isNewFile = oldCode === undefined;
    const wasWorking = !isNewFile && findSyntaxError(oldCode, path) === null;

    if (isNewFile || wasWorking) {
      problems.push(`the new code for ${path} has a syntax error (${newError})`);
    }
  }

  return problems;
}

// Replace `search` with `replace` inside a file's content.
// First try the AI's text exactly as written. Only if it isn't found, try again
// after cleaning up double-escaped text (see normalizeContent).
function replaceInFile(content, search, replace) {
  const asWritten = searchReplace(content, search, replace);
  if (asWritten.status !== "not_found") {
    return asWritten;
  }

  const cleanSearch = normalizeContent(search, { assumeEscaped: true });
  if (cleanSearch === search) {
    return asWritten; // cleaning changed nothing, so trying again is pointless
  }
  const cleanReplace = normalizeContent(replace, { assumeEscaped: true });
  return searchReplace(content, cleanSearch, cleanReplace);
}

// Count how many times `search` appears in `text`.
function countMatches(text, search) {
  if (search === "") return 0;
  return text.split(search).length - 1;
}

// Search and replace code, with a fallback that ignores spacing differences.
// The search text must match in exactly ONE place.
//
// Returns one of:
//   { status: "ok", content }          -> replaced
//   { status: "not_found" }            -> the text isn't in the file
//   { status: "ambiguous", count }     -> the text is in several places
function searchReplace(content, search, replace) {
  // 1. Try an exact match
  const count = countMatches(content, search);
  if (count === 1) {
    return { status: "ok", content: content.replace(search, () => replace) };
  }
  if (count > 1) {
    return { status: "ambiguous", count };
  }

  // 2. Try again ignoring spacing (collapse multiple spaces/tabs, trim lines)
  const normalizeWs = (s) =>
    s
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .join("\n")
      .trim();

  const searchLines = normalizeWs(search).split("\n");
  if (searchLines.join("") === "") {
    return { status: "not_found" }; // the search text was only whitespace
  }

  const contentLines = content.split("\n");
  const matchingStarts = [];

  for (let i = 0; i <= contentLines.length - searchLines.length; i++) {
    const isMatch = searchLines.every(
      (line, j) => normalizeWs(contentLines[i + j]) === line,
    );
    if (isMatch) matchingStarts.push(i);
  }

  if (matchingStarts.length === 0) {
    return { status: "not_found" };
  }
  if (matchingStarts.length > 1) {
    return { status: "ambiguous", count: matchingStarts.length };
  }

  const start = matchingStarts[0];
  const before = contentLines.slice(0, start);
  const after = contentLines.slice(start + searchLines.length);
  return {
    status: "ok",
    content: [...before, replace, ...after].join("\n"),
  };
}
