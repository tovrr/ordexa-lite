/**
 * Minimal CSV writer (RFC 4180) and browser download, no dependency.
 *
 * Everything happens in the browser, so it also works in the static export.
 */

export type CsvCell = string | number | null | undefined;

// A spreadsheet runs a cell that starts with one of these as a formula
// (full-width variants included, tab / CR / LF can hide one).
const FORMULA_START = /^(\s*[=+\-@＝＋－＠]|[\t\r\n])/;
// "+20.1%" or "-0.4%" is only a signed number: nothing to run, keep it as is.
const SIGNED_NUMBER = /^[+-]\d+(\.\d+)?%?$/;

function escapeCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return "";
  let text = String(cell);
  // Numbers are data, never formulas; only text can be injected.
  if (
    typeof cell === "string" &&
    FORMULA_START.test(text) &&
    !SIGNED_NUMBER.test(text)
  ) {
    text = `'${text}`;
  }
  // ";" and tab are quoted too: some spreadsheet locales split on them.
  return /[",;\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Serialize rows to CSV text with CRLF line endings. */
export function toCsv(rows: CsvCell[][]): string {
  return rows.map((row) => row.map(escapeCell).join(",") + "\r\n").join("");
}

/** Save `csv` as a UTF-8 file. The BOM makes Excel read accents correctly. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
