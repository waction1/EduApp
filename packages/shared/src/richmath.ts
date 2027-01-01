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

export interface PaletteKey {
  /** Shown on the key (rendered as math). */
  show: string;
  /** Inserted in the visual editor; `#?` marks an empty box, `#@` the current selection. */
  insert: string;
  /** Spoken name for screen readers. */
  name: string;
}
export interface PaletteTab {
  id: string;
  title: string;
  keys: PaletteKey[];
}

const key = (show: string, insert: string, name: string): PaletteKey => ({ show, insert, name });
const symbol = (latex: string, name: string) => key(latex, latex, name);

export const PALETTE: PaletteTab[] = [
  {
    id: "numbers",
    title: "عدد و متغیر",
    keys: [
      ..."1234567890".split("").map((d) => key(d, d, `رقم ${d}`)),
      ...["x", "y", "z", "a", "b", "n"].map((v) => key(v, v, `متغیر ${v}`)),
      key("+", "+", "جمع"),
      key("-", "-", "منها"),
      key("=", "=", "مساوی"),
      key("<", "<", "کوچک‌تر"),
      key(">", ">", "بزرگ‌تر"),
      key(".", ".", "ممیز"),
    ],
  },
  {
    id: "basic",
    title: "پایه",
    keys: [
      key("\\frac{a}{b}", "\\frac{#@}{#?}", "کسر"),
      key("\\sqrt{x}", "\\sqrt{#@}", "رادیکال"),
      key("\\sqrt[n]{x}", "\\sqrt[#?]{#@}", "ریشه‌ی n اُم"),
      key("x^{n}", "#@^{#?}", "توان"),
      key("x_{n}", "#@_{#?}", "اندیس"),
      key("(x)", "\\left(#@\\right)", "پرانتز"),
      key("|x|", "\\left|#@\\right|", "قدر مطلق"),
      symbol("\\times", "ضرب"),
      symbol("\\div", "تقسیم"),
      symbol("\\pm", "مثبت منفی"),
      symbol("\\ne", "نامساوی"),
      symbol("\\le", "کوچک‌تر یا مساوی"),
      symbol("\\ge", "بزرگ‌تر یا مساوی"),
      symbol("\\approx", "تقریباً برابر"),
      symbol("\\infty", "بی‌نهایت"),
    ],
  },
  {
    id: "algebra",
    title: "جبر و مجموعه",
    keys: [
      key("\\begin{cases}a\\\\b\\end{cases}", "\\begin{cases}#?\\\\#?\\end{cases}", "دستگاه معادلات"),
      key("\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}", "\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}", "ماتریس دو در دو"),
      key("\\log_{a}x", "\\log_{#?}#?", "لگاریتم"),
      symbol("\\in", "عضو است"),
      symbol("\\notin", "عضو نیست"),
      symbol("\\subset", "زیرمجموعه"),
      symbol("\\cup", "اجتماع"),
      symbol("\\cap", "اشتراک"),
      symbol("\\emptyset", "تهی"),
      symbol("\\mathbb{R}", "اعداد حقیقی"),
      symbol("\\mathbb{Z}", "اعداد صحیح"),
      symbol("\\mathbb{N}", "اعداد طبیعی"),
      symbol("\\Rightarrow", "نتیجه می‌دهد"),
      symbol("\\Leftrightarrow", "اگر و تنها اگر"),
    ],
  },
  {
    id: "calculus",
    title: "حسابان",
    keys: [
      key("\\lim_{x\\to a}", "\\lim_{#?\\to #?}", "حد"),
      key("\\int_a^b", "\\int_{#?}^{#?}#?\\,dx", "انتگرال معین"),
      key("\\int", "\\int #?\\,dx", "انتگرال"),
      key("\\sum_{i}^{n}", "\\sum_{#?}^{#?}", "سیگما"),
      key("\\frac{d}{dx}", "\\frac{d}{dx}#@", "مشتق"),
      key("f'(x)", "f'(#?)", "مشتق تابع"),
      key("\\sin x", "\\sin #?", "سینوس"),
      key("\\cos x", "\\cos #?", "کسینوس"),
      key("\\tan x", "\\tan #?", "تانژانت"),
      symbol("\\to", "میل می‌کند به"),
    ],
  },
  {
    id: "geometry",
    title: "هندسه",
    keys: [
      key("\\widehat{ABC}", "\\widehat{#@}", "زاویه"),
      key("\\overline{AB}", "\\overline{#@}", "پاره‌خط"),
      key("\\vec{v}", "\\vec{#@}", "بردار"),
      key("90^{\\circ}", "#@^{\\circ}", "درجه"),
      symbol("\\triangle", "مثلث"),
      symbol("\\parallel", "موازی"),
      symbol("\\perp", "عمود"),
      symbol("\\cong", "همنهشت"),
      symbol("\\sim", "متشابه"),
    ],
  },
  {
    id: "greek",
    title: "حروف یونانی",
    keys: [
      ["alpha", "آلفا"], ["beta", "بتا"], ["gamma", "گاما"], ["delta", "دلتا"], ["Delta", "دلتای بزرگ"], ["theta", "تتا"],
      ["lambda", "لاندا"], ["mu", "مو"], ["pi", "پی"], ["rho", "رو"], ["sigma", "سیگمای کوچک"], ["varphi", "فی"],
      ["omega", "امگا"], ["Omega", "امگای بزرگ"],
    ].map(([latex, name]) => symbol(`\\${latex}`, name!)),
  },
  {
    id: "science",
    title: "فیزیک و شیمی",
    keys: [
      key("\\ce{H2O}", "\\ce{#?}", "فرمول شیمیایی"),
      key("\\ce{->}", "\\ce{->}", "پیکان واکنش"),
      key("\\ce{<=>}", "\\ce{<=>}", "واکنش تعادلی"),
      key("\\mathrm{m/s}", "\\,\\mathrm{m/s}", "متر بر ثانیه"),
      key("\\mathrm{m/s^2}", "\\,\\mathrm{m/s^2}", "متر بر مجذور ثانیه"),
      key("\\mathrm{kg}", "\\,\\mathrm{kg}", "کیلوگرم"),
      key("\\mathrm{N}", "\\,\\mathrm{N}", "نیوتون"),
      key("\\mathrm{J}", "\\,\\mathrm{J}", "ژول"),
      key("\\times 10^{n}", "\\times 10^{#?}", "نماد علمی"),
      key("\\vec{F}=m\\vec{a}", "\\vec{F}=m\\vec{a}", "قانون دوم نیوتون"),
    ],
  },
];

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
export const KATEX_OPTIONS = { throwOnError: false, trust: false, strict: "ignore", maxSize: 20, maxExpand: 200, output: "htmlAndMathml" } as const;

export const RICH_MATH_CSS =
  ".math-inline{display:inline-block;direction:ltr;unicode-bidi:isolate;max-width:100%;overflow-x:auto;overflow-y:hidden;vertical-align:middle}" +
  ".math-display{display:block;direction:ltr;text-align:center;max-width:100%;overflow-x:auto;overflow-y:hidden;padding:4px 0}" +
  ".math-display .katex-display{margin:0}" +
  "math-field::part(menu-toggle),math-field::part(virtual-keyboard-toggle){display:none}math-field:focus-within{outline:none}";
