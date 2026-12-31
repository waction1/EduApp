import { describe, expect, it } from "vitest";
import { csvCell, gradebookCsv } from "../src/csv";

describe("gradebook CSV", () => {
  it("neutralises formulas typed as names or titles", () => {
    for (const attack of ["=1+1", "+cmd", "-2", "@SUM(A1)", "  =HYPERLINK(1)", "\t=1"]) expect(csvCell(attack).startsWith(`"'`)).toBe(true);
  });
  it("keeps numbers numeric and escapes quotes", () => {
    expect(csvCell(-1)).toBe('"-1"');
    expect(csvCell('a"b,c')).toBe('"a""b,c"');
  });
  it("lays out rows with a BOM for Excel", () => {
    const text = gradebookCsv({
      course: "ریاضی",
      columns: [{ id: "a", kind: "assignment", title: "تمرین", max: 20 }, { id: "q", kind: "quiz", title: "آزمون", max: 2 }],
      rows: [{ id: "1", student: "سارا", progress: 50, cells: [{ status: "graded", score: 18 }, null] }],
    });
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.split("\r\n")[1]).toBe('"سارا","50","18",""');
  });
});
