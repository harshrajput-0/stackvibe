// Fix double-escaped newlines/quotes from AI JSON string output.
//
// Sometimes a model "double escapes" its answer. The code then arrives as ONE
// long line, with the two characters \ and n where the real line breaks should be.
//
// Option assumeEscaped: only set this to true when you ALREADY know the text did
// not match as written (see diff.js). Then even a short one-line snippet is cleaned.
export function normalizeContent(content, { assumeEscaped = false } = {}) {
  if (!content) return "";

  // Remove BOM if present
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }

  // Normalize \r\n to \n
  content = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const realNewlines = (content.match(/\n/g) || []).length;
  const literalBackslashN = (content.match(/\\n/g) || []).length;

  // Double-escaped code has (almost) NO real line breaks but lots of "\n".
  // Normal code that only contains "\n" inside a string, like text.split("\n"),
  // still has many real line breaks, so we must leave it alone.
  const looksDoubleEscaped =
    literalBackslashN >= 2 && literalBackslashN > realNewlines * 5;
  const knownToBeEscaped = assumeEscaped && literalBackslashN > 0;

  if (looksDoubleEscaped || knownToBeEscaped) {
    // Triple-escaped first: \\\\n → \\n (leave as literal), then \\n → \n
    content = content
      .replace(/\\\\n/g, "%%PRESERVED_ESCAPED_N%%")
      .replace(/\\n/g, "\n")
      .replace(/%%PRESERVED_ESCAPED_N%%/g, "\\n")
      .replace(/\\t/g, "\t")
      .replace(/\\r/g, "")
      .replace(/\\\\/g, "\\");
  }

  // Always clean up backslash-escaped quotes (e.g. className=\"relative\") in code.
  // This is safe because "contains escaped quotes" is always invalid syntax in JSX/React.
  content = content.replace(/(\w+)=\\"([^"]*?)\\"/g, '$1="$2"');

  return content;
}
