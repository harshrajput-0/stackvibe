import { parse } from "@babel/parser";

// Quick safety check: "is this JavaScript/JSX valid code?"
//
// We run it on AI-written code BEFORE saving it. A file with a syntax error
// would break the whole preview, so it is better to catch it here and ask the
// AI to try again.
//
// Returns:
//   null            -> the code is fine (or the file is not JavaScript)
//   "message here"  -> a short description of the problem, e.g. "Unexpected token (12:30)"
export function findSyntaxError(code, filePath) {
  // Only check JavaScript files. CSS and other files are skipped.
  if (typeof code !== "string" || !/\.(js|jsx)$/i.test(filePath)) {
    return null;
  }

  try {
    parse(code, {
      sourceType: "module", // allows import / export
      plugins: ["jsx"], // allows <div> tags inside JavaScript
    });
    return null;
  } catch (error) {
    // Babel syntax errors always include a position ("loc"). If this error has
    // none, the checker itself had a problem, so don't block the file for it.
    if (error && error.loc) {
      return error.message;
    }
    return null;
  }
}
