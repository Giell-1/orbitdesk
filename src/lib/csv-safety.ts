/**
 * Escapes one CSV cell and neutralises values that spreadsheet applications
 * would otherwise evaluate as formulas.
 */
export function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);

  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
