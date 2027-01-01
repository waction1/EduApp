import { CHEM_KEYS, MATH_TABS } from "../../../apps/mobile/src/math/core/palette";
import katex from "katex";
import "katex/contrib/mhchem";
import { describe, expect, it } from "vitest";
import {
  insertFormula, KATEX_OPTIONS, listFormulas, parseMathText, replaceFormula, richMathHtml, TEMPLATES, wrapFormula,
} from "../src/richmath";

const render = (latex: string, display: boolean) => katex.renderToString(latex, { ...KATEX_OPTIONS, displayMode: display });

it("draws unfilled editor boxes as squares instead of raw LaTeX", () => {
  const html = katex.renderToString("\\frac{1}{\\placeholder{}}", { ...KATEX_OPTIONS });
  expect(html).toContain("□");
  expect(html).not.toContain("color:#cc0000");
});

describe("rich math text", () => {
  it("splits inline and display formulas", () => {
    expect(parseMathText("اگر $x^2$ آنگاه\n$$y=1$$").map((s) => [s.type, s.value])).toEqual([
      ["text", "اگر "], ["inline", "x^2"], ["text", " آنگاه\n"], ["display", "y=1"],
    ]);
  });
  it("keeps unbalanced, escaped, empty and multi-line dollars as text", () => {
    for (const source of ["قیمت ۵$ است", "\\$x\\$", "$$", "$a\nb$"]) expect(listFormulas(source)).toEqual([]);
    expect(parseMathText("\\$5")[0]!.value).toBe("$5");
  });
  it("edits and removes one formula without touching the others", () => {
    expect(replaceFormula("الف $a$ ب $b$", 1, "c^2", false)).toBe("الف $a$ ب $c^2$");
    expect(replaceFormula("الف $a$ ب $b$", 0, "", false)).toBe("الف  ب $b$");
    expect(replaceFormula("$a$", 5, "z", false)).toBe("$a$");
  });
  it("inserts at the caret and never splits a formula", () => {
    expect(insertFormula("حاصل چیست؟", 4, "x", false).text).toBe("حاصل $x$ چیست؟");
    expect(insertFormula("$abc$", 2, "y", false).text).toBe("$abc$ $y$");
    expect(insertFormula("a", 99, "  ", false).text).toBe("a");
    expect(wrapFormula("5$", true)).toBe("$$5\\$$$");
    expect(listFormulas(wrapFormula("5$", false))).toHaveLength(1);
  });
  it("escapes user text and never emits active content", () => {
    const html = richMathHtml('<img src=x onerror=alert(1)> $\\href{javascript:alert(1)}{x}$ $\\htmlData{a=b}{x}$ $\\text{</span><script>}$', render);
    expect(html).not.toMatch(/<img|<script|href="javascript|data-a=/i);
    expect(html).toContain("&lt;img");
  });
  it("can render every palette key and template", () => {
    const strict = (latex: string) => katex.renderToString(latex, { ...KATEX_OPTIONS, throwOnError: true });
    for (const k of [...MATH_TABS.flatMap((t) => t.keys), ...CHEM_KEYS]) if (k.show) expect(() => strict(k.show)).not.toThrow();
    for (const t of TEMPLATES) expect(() => strict(t.latex)).not.toThrow();
  });
});
