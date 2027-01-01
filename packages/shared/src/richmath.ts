/**
 * Rich math text: plain Persian text with `$inline$` and `$$display$$` LaTeX formulas.
 * The stored value is still a plain string, so older content keeps working.
 */
export interface MathSegment {
  type: "text" | "inline" | "display";
  /** Text, or the LaTeX source without the dollar signs. */
  value: string;
  /** Position of the segment (including delimiters) in the source string. */
  start: number;
  end: number;
}

/** A `$` preceded by an odd number of backslashes is a literal dollar sign. */
const escaped = (source: string, at: number) => {
  let slashes = 0;
  while (at - slashes - 1 >= 0 && source[at - slashes - 1] === "\\") slashes++;
  return slashes % 2 === 1;
};

function closing(source: string, from: number, delimiter: "$" | "$$"): number {
  for (let i = from; i < source.length; i++) {
    if (delimiter === "$" && source[i] === "\n") return -1; // inline formulas never span lines
    if (source.startsWith(delimiter, i) && !escaped(source, i)) return i;
  }
  return -1;
}

export function parseMathText(source: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let textStart = 0;
  let i = 0;
  const flush = (end: number) => {
    if (end > textStart) {
      segments.push({ type: "text", value: source.slice(textStart, end).replace(/\\\$/g, "$"), start: textStart, end });
    }
  };
  while (i < source.length) {
    if (source[i] !== "$" || escaped(source, i)) {
      i++;
      continue;
    }
    const delimiter = source[i + 1] === "$" ? "$$" : "$";
    const close = closing(source, i + delimiter.length, delimiter);
    const latex = close < 0 ? "" : source.slice(i + delimiter.length, close).trim();
    if (!latex) {
      i += delimiter.length; // unbalanced or empty: keep it as ordinary text
      continue;
    }
    flush(i);
    const end = close + delimiter.length;
    segments.push({ type: delimiter === "$$" ? "display" : "inline", value: latex, start: i, end });
    i = textStart = end;
  }
  flush(source.length);
  return segments;
}

export const hasMath = (source: string) => parseMathText(source).some((s) => s.type !== "text");

export const listFormulas = (source: string) => parseMathText(source).filter((s) => s.type !== "text");

export function wrapFormula(latex: string, display: boolean): string {
  // A raw "$" or a line break inside the formula would end it early.
  const clean = latex.replace(/(?<!\\)\$/g, "\\$").replace(/\s*\n\s*/g, " ").trim();
  return clean ? (display ? `$$${clean}$$` : `$${clean}$`) : "";
}

/** Replaces (or, with an empty string, removes) the n-th formula of the text. */
export function replaceFormula(source: string, index: number, latex: string, display: boolean): string {
  const target = listFormulas(source)[index];
  if (!target) return source;
  return source.slice(0, target.start) + wrapFormula(latex, display) + source.slice(target.end);
}

/** Inserts a formula at the caret, keeping it separated from neighbouring words. */
export function insertFormula(source: string, at: number, latex: string, display: boolean): { text: string; caret: number } {
  const formula = wrapFormula(latex, display);
  let position = Math.max(0, Math.min(source.length, at));
  if (!formula) return { text: source, caret: position };
  // Never split an existing formula: move the caret behind it.
  const inside = listFormulas(source).find((f) => position > f.start && position < f.end);
  if (inside) position = inside.end;
  const head = source.slice(0, position);
  const tail = source.slice(position);
  const before = head && !/\s$/.test(head) ? " " : "";
  const after = tail && !/^[\s.،؛:؟!)]/.test(tail) ? " " : "";
  return { text: head + before + formula + after + tail, caret: head.length + before.length + formula.length };
}

export const TEMPLATES: { name: string; latex: string }[] = [
  { name: "ریشه‌های معادله‌ی درجه دو", latex: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}" },
  { name: "اتحاد مربع", latex: "(a+b)^2=a^2+2ab+b^2" },
  { name: "فیثاغورس", latex: "a^2+b^2=c^2" },
  { name: "تعریف مشتق", latex: "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}" },
  { name: "برد پرتابه", latex: "R=\\frac{v_0^2\\sin 2\\theta}{g}" },
  { name: "دوره‌ی آونگ", latex: "T=2\\pi\\sqrt{\\frac{L}{g}}" },
  { name: "سوختن متان", latex: "\\ce{CH4 + 2O2 -> CO2 + 2H2O}" },
];

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * HTML for a rich math text. All user text is escaped; `render` must be a safe
 * LaTeX renderer (KaTeX with `trust: false`).
 */
export function richMathHtml(source: string, render: (latex: string, display: boolean) => string): string {
  return parseMathText(source)
    .map((s) => {
      if (s.type === "text") return escapeHtml(s.value).replace(/\n/g, "<br>");
      const display = s.type === "display";
      return `<${display ? "div" : "span"} class="${display ? "math-display" : "math-inline"}" dir="ltr">${render(s.value, display)}</${display ? "div" : "span"}>`;
    })
    .join("");
}

/** Options shared by every KaTeX call: no raw HTML/URLs and bounded macro expansion. */
export const KATEX_OPTIONS = {
  throwOnError: false, trust: false, strict: "ignore", maxSize: 20, maxExpand: 200, output: "htmlAndMathml",
  // A box left empty in the formula editor is shown as a square. A getter, so no render can leak macros into another.
  get macros(): Record<string, string> {
    return { "\\placeholder": "{#1\\square}" };
  },
} as const;

export const RICH_MATH_CSS =
  ".math-inline{display:inline-block;direction:ltr;unicode-bidi:isolate;max-width:100%;overflow-x:auto;overflow-y:hidden;vertical-align:middle;margin:0 3px}" +
  ".math-display{display:block;direction:ltr;text-align:center;max-width:100%;overflow-x:auto;overflow-y:hidden;padding:4px 0}" +
  ".math-display .katex-display{margin:0}" +
  "math-field::part(menu-toggle),math-field::part(virtual-keyboard-toggle){display:none}math-field:focus-within{outline:none}";
