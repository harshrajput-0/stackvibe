// Post-generation code validator and auto-fixer
// Repairs common AI code generation errors before saving to DB using regex checks

// Void HTML elements that must be self-closed in JSX
const VOID_ELEMENTS = [
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
];

// Self-close void elements like <input> and <img> that are missing the "/".
//
// We walk through each tag character by character instead of using a regex.
// A regex like /<input[^>]*>/ stops at the FIRST ">" it finds, and that can be
// the ">" inside an arrow function: onChange={event => ...}. Adding " /" there
// breaks the code. Here we ignore any ">" that is inside {braces} or quotes.
function selfCloseVoidElements(code) {
  // No "i" flag on purpose: only lowercase <input>/<img>/<link> are HTML tags.
  // A custom component like <Link>...</Link> or <Input> must be left alone.
  const tagStart = new RegExp(`<(${VOID_ELEMENTS.join("|")})(?=[\\s/>])`, "g");
  const fixedTags = new Set();
  let output = "";
  let copiedUpTo = 0;
  let match;

  while ((match = tagStart.exec(code)) !== null) {
    let braceDepth = 0;
    let quote = null;
    let i = match.index + match[0].length;

    for (; i < code.length; i++) {
      const ch = code[i];

      if (quote) {
        if (ch === quote) quote = null; // string ended
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch; // string started
      } else if (ch === "{") {
        braceDepth++;
      } else if (ch === "}") {
        braceDepth--;
      } else if (ch === ">" && braceDepth === 0) {
        break; // this ">" really ends the tag
      }
    }

    if (i >= code.length) {
      // This tag never closed. Skip just this one and keep checking the rest.
      tagStart.lastIndex = match.index + match[0].length;
      continue;
    }

    if (code[i - 1] !== "/") {
      // Not self-closed yet: add " />" in place of ">"
      output += code.slice(copiedUpTo, i).trimEnd() + " />";
      copiedUpTo = i + 1;
      fixedTags.add(match[1].toLowerCase());
    }
    tagStart.lastIndex = i + 1;
  }

  output += code.slice(copiedUpTo);
  return { code: output, fixedTags: [...fixedTags] };
}

// Remove a ```language ... ``` wrapper that some models put around code.
// Works with any language label (```jsx, ```typescript, ...) and with blank
// lines before the opening fence or after the closing one.
function stripCodeFences(code) {
  const trimmed = code.trim();
  const opening = /^```[\w+-]*[ \t]*\r?\n/; // ``` or ```jsx at the very start
  const closing = /\r?\n[ \t]*```$/; // ``` on the last line

  const hadFence = opening.test(trimmed) || closing.test(trimmed);
  if (!hadFence) {
    return { code, stripped: false };
  }
  return { code: trimmed.replace(opening, "").replace(closing, ""), stripped: true };
}

// Validate and auto-fix common AI-generated code issues
export function validateAndFixCode(code, filePath, context) {
  const warnings = [];
  const isCSS = filePath.endsWith(".css");
  const isJS = filePath.endsWith(".js") || filePath.endsWith(".jsx");

  // 1. Strip markdown code fences that some models wrap around code
  const fenceResult = stripCodeFences(code);
  if (fenceResult.stripped) {
    code = fenceResult.code;
    warnings.push(`${filePath}: Stripped markdown code fences`);
  }

  if (isCSS) {
    // CSS-specific fixes — minimal, just trim and return
    return { code: code.trim() + "\n", warnings };
  }

  if (!isJS) {
    return { code, warnings };
  }

  // --- JS/JSX-specific fixes ---

  // 2. Fix `class=` → `className=` in JSX (but not inside strings or comments)
  // Match class= that appears inside JSX tags (after < and before >)
  const classFixRegex = /(<[a-zA-Z][^>]*?)\bclass=/g;
  if (classFixRegex.test(code)) {
    code = code.replace(/(<[a-zA-Z][^>]*?)\bclass=/g, "$1className=");
    warnings.push(`${filePath}: Fixed 'class=' → 'className='`);
  }

  // 3. Fix `for=` → `htmlFor=` in JSX labels
  const forFixRegex = /(<label[^>]*?)\bfor=/gi;
  if (forFixRegex.test(code)) {
    code = code.replace(/(<label[^>]*?)\bfor=/gi, "$1htmlFor=");
    warnings.push(`${filePath}: Fixed 'for=' → 'htmlFor='`);
  }

  // 4. Self-close void elements that aren't self-closed
  const voidResult = selfCloseVoidElements(code);
  code = voidResult.code;
  for (const tag of voidResult.fixedTags) {
    warnings.push(`${filePath}: Self-closed <${tag}> elements`);
  }

  // 5. Ensure exactly one default export exists
  // A default export can be written two ways:
  //   export default App;        or        export { App as default };
  const hasDefaultExport =
    /export\s+default\s+/.test(code) ||
    /export\s*\{[^}]*\bas\s+default\b[^}]*\}/.test(code);
  if (!hasDefaultExport && !filePath.endsWith(".css")) {
    // Try to find the main function/component and add default export
    const funcMatch = code.match(/^function\s+([A-Z]\w*)\s*\(/m);
    const constMatch = code.match(/^const\s+([A-Z]\w*)\s*=\s*(?:\(|function)/m);
    const componentName = funcMatch?.[1] || constMatch?.[1];

    if (componentName) {
      // Check if there's already a named export
      const namedExportRegex = new RegExp(
        `export\\s+(function|const)\\s+${componentName}`,
      );
      if (namedExportRegex.test(code)) {
        // Convert `export function X` → `export default function X`
        code = code.replace(
          new RegExp(`export\\s+(function|const)\\s+${componentName}`),
          `export default $1 ${componentName}`,
        );
      } else {
        // Add default export at the end
        code = code.trimEnd() + `\n\nexport default ${componentName};\n`;
      }
      warnings.push(
        `${filePath}: Added missing default export for '${componentName}'`,
      );
    }
  }

  // 6. Remove stray HTML comments inside JSX return blocks
  // Pattern: <!-- comment --> which is invalid in JSX
  const htmlCommentRegex = /<!--[\s\S]*?-->/g;
  if (htmlCommentRegex.test(code)) {
    code = code.replace(htmlCommentRegex, "");
    warnings.push(`${filePath}: Removed HTML comments (invalid in JSX)`);
  }

  // 7. Fix common TypeScript syntax that slips in
  // Remove `: React.FC` or `: FC` type annotations from function declarations
  code = code.replace(/:\s*React\.FC(?:<[^>]*>)?\s*=/g, (match) => {
    warnings.push(`${filePath}: Removed TypeScript React.FC annotation`);
    return " =";
  });

  // Remove simple type annotations from a function's parameter list, like
  //   function Header(props: any) {      or      (a: number, b: number) =>
  // We only touch parentheses that contain NOTHING except "name: type" pairs AND
  // are followed by "{" or "=>". That way normal code (like the ternary
  // `isNew ? 'new' : number`) and page text like "(default: any)" never change.
  const typedParams =
    /\(\s*((?:[A-Za-z_$][\w$]*\s*:\s*(?:string|number|boolean|any|object|void)\b\s*(?:,\s*)?)+)\)(?=\s*(?:\{|=>))/g;
  code = code.replace(typedParams, (match, params) => {
    const names = params
      .split(",")
      .map((part) => part.split(":")[0].trim())
      .filter(Boolean);
    warnings.push(`${filePath}: Removed TypeScript type annotation`);
    return `(${names.join(", ")})`;
  });

  // 8. Ensure React import exists if JSX is used
  const hasJSX = /<[A-Za-z]/.test(code);
  // React can be imported two ways:
  //   import React from 'react';        or        import * as React from 'react';
  const hasReactImport =
    /import\s+React\b/.test(code) || /import\s+\*\s+as\s+React\b/.test(code);
  if (hasJSX && !hasReactImport) {
    code = `import React from 'react';\n${code}`;
    warnings.push(`${filePath}: Added missing React import`);
  }

  // 9. Fix import paths that point to incorrect folders/paths compared to what was planned
  if (context?.allPlannedFiles) {
    const fixResult = fixImportPaths(code, filePath, context.allPlannedFiles);
    code = fixResult.code;
    warnings.push(...fixResult.warnings);
  }

  return { code: code.trim() + "\n", warnings };
}

// Validate and fix code specifically for revision operations
export function validateRevisionContent(content, filePath, op) {
  if (op === "delete") return { content, warnings: [] };

  if (op === "create") {
    const result = validateAndFixCode(content, filePath);
    return { content: result.code, warnings: result.warnings };
  }

  // For update ops (search/replace content), only apply safe fixes
  // that won't break the partial context
  const warnings = [];

  // Fix class → className
  const classFixRegex = /(<[a-zA-Z][^>]*?)\bclass=/g;
  if (classFixRegex.test(content)) {
    content = content.replace(/(<[a-zA-Z][^>]*?)\bclass=/g, "$1className=");
    warnings.push(`${filePath}: Fixed 'class=' → 'className=' in replacement`);
  }

  // Fix for → htmlFor
  const forFixRegex = /(<label[^>]*?)\bfor=/gi;
  if (forFixRegex.test(content)) {
    content = content.replace(/(<label[^>]*?)\bfor=/gi, "$1htmlFor=");
    warnings.push(`${filePath}: Fixed 'for=' → 'htmlFor=' in replacement`);
  }

  // Self-close void elements
  const voidResult = selfCloseVoidElements(content);
  content = voidResult.code;
  for (const tag of voidResult.fixedTags) {
    warnings.push(`${filePath}: Self-closed <${tag}> in replacement`);
  }

  return { content, warnings };
}

// --- Import Path Resolution Helpers ---

function getDir(p) {
  const parts = p.split("/");
  parts.pop();
  return parts.join("/") || "/";
}

function resolvePath(baseDir, relativePath) {
  const baseParts = baseDir.split("/").filter(Boolean);
  const relParts = relativePath.split("/").filter(Boolean);

  for (const part of relParts) {
    if (part === ".") {
      continue;
    } else if (part === "..") {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return "/" + baseParts.join("/");
}

function getRelativePath(fromDir, toPath) {
  const fromParts = fromDir.split("/").filter(Boolean);
  const toParts = toPath.split("/").filter(Boolean);

  let commonLength = 0;
  while (
    commonLength < fromParts.length &&
    commonLength < toParts.length &&
    fromParts[commonLength] === toParts[commonLength]
  ) {
    commonLength++;
  }

  const upCount = fromParts.length - commonLength;
  const remainingTo = toParts.slice(commonLength);

  const relParts = [];
  for (let i = 0; i < upCount; i++) {
    relParts.push("..");
  }
  if (relParts.length === 0) {
    relParts.push(".");
  }
  relParts.push(...remainingTo);
  return relParts.join("/");
}

function cleanExtension(p) {
  return p.replace(/\.(js|jsx|css|ts|tsx)$/, "");
}

function fixImportPaths(code, filePath, allPlannedFiles) {
  const warnings = [];
  if (!allPlannedFiles || allPlannedFiles.length === 0) {
    return { code, warnings };
  }

  const currentDir = getDir(filePath);
  const plannedPaths = allPlannedFiles.map((f) =>
    f.path.startsWith("/") ? f.path : "/" + f.path,
  );

  // Matches lines like: import Header from './components/Header';
  // or import '../styles.css'; or require('./components/Header')
  const importRegex = /(from\s+['"]|import\s+['"])([^'"]+)(['"])/g;

  const newCode = code.replace(
    importRegex,
    (match, prefix, importTarget, suffix) => {
      // Skip absolute imports (non-relative packages like 'react')
      if (!importTarget.startsWith(".")) {
        return match;
      }

      // 1. Resolve relative import target path
      const resolvedTarget = resolvePath(currentDir, importTarget);
      const resolvedClean = cleanExtension(resolvedTarget);

      // Check if it already matches a planned file path exactly (with or without extension)
      const exactExists = plannedPaths.some(
        (p) => cleanExtension(p) === resolvedClean,
      );
      if (exactExists) {
        return match;
      }

      // 2. Mismatch! Try to find a planned file with the same filename
      const importFilename = resolvedClean.split("/").pop();
      if (!importFilename) {
        return match;
      }

      const foundPlannedPath = plannedPaths.find((p) => {
        const plannedClean = cleanExtension(p);
        const plannedFilename = plannedClean.split("/").pop();
        return plannedFilename === importFilename;
      });

      if (foundPlannedPath) {
        // Calculate relative path from current directory to actual planned file path
        const newRelative = getRelativePath(currentDir, foundPlannedPath);
        // Prefix relative prefix if missing
        const finalRelative = newRelative.startsWith(".")
          ? newRelative
          : "./" + newRelative;

        // Retain file extension if the original import target had it
        const hasExt = /\.(js|jsx|css|ts|tsx)$/.test(importTarget);
        const ext = hasExt ? "." + importTarget.split(".").pop() : "";

        const rewrittenTarget = cleanExtension(finalRelative) + ext;
        if (rewrittenTarget !== importTarget) {
          warnings.push(
            `${filePath}: Corrected import '${importTarget}' to '${rewrittenTarget}' (file planned at '${foundPlannedPath}')`,
          );
          return `${prefix}${rewrittenTarget}${suffix}`;
        }
      }

      return match;
    },
  );

  return { code: newCode, warnings };
}

// Last-resort safety net, run once ALL files are done generating.
//
// fixImportPaths() above only repairs an import that points at the *wrong*
// location for a file that genuinely exists somewhere in the plan. It can't
// help when the model writes e.g. `import Features from './components/Features'`
// in App.js but no "Features" file was ever planned or generated — that's
// exactly what crashes the Sandpack preview with
// "Could not find module in path: './components/Features'".
//
// This scans every generated file's relative imports and reports any that
// don't resolve to an actual generated file, so the caller can stub them out
// instead of shipping a project that fails to even load.
export function findUnresolvedImports(files) {
  const cleanPaths = new Set(Object.keys(files).map(cleanExtension));
  const unresolved = [];
  const importRegex = /(from\s+['"]|import\s+['"])([^'"]+)(['"])/g;

  for (const [filePath, code] of Object.entries(files)) {
    if (typeof code !== "string") continue;

    const currentDir = getDir(filePath);
    let match;
    while ((match = importRegex.exec(code)) !== null) {
      const importTarget = match[2];
      if (!importTarget.startsWith(".")) continue; // skip packages like 'react'

      const resolvedPath = cleanExtension(resolvePath(currentDir, importTarget));
      if (!cleanPaths.has(resolvedPath)) {
        unresolved.push({
          fromFile: filePath,
          importTarget,
          resolvedPath,
          isCss: /\.css$/.test(importTarget),
        });
      }
    }
  }

  return unresolved;
}