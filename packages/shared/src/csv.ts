import type { Gradebook } from "./types";

/** Quotes a value and neutralises spreadsheet formulas (CSV injection): titles and names are user input. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** UTF-8 with a BOM so that Excel shows Persian correctly. */
export function gradebookCsv(book: Gradebook): string {
  const head = ["دانش‌آموز", "پیشرفت ٪", ...book.columns.map((c) => `${c.title} (از ${c.max})`)];
  const rows = book.rows.map((row) => [
    row.student,
    row.progress,
    ...row.cells.map((c) => (!c ? "" : c.status === "revision" ? "نیازمند اصلاح" : c.score ?? "منتظر تصحیح")),
  ]);
  return "\uFEFF" + [head, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n");
}
