const DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function faDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DIGITS[Number(d)]!);
}

/** Persian/Arabic digits to ASCII, for numeric and code inputs. */
export function latinDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/٫/g, ".");
}

export function faNumber(value: number, decimals = 2): string {
  const rounded = Number(value.toFixed(decimals));
  return faDigits(String(Object.is(rounded, -0) ? 0 : rounded)).replace(".", "٫").replace("-", "−");
}

/** Gregorian → Jalali (Solar Hijri). Pure arithmetic, so it works without ICU on Hermes. */
export function toJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const offsets = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) + gd + offsets[gm - 1]!;
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

/** "1405/10/20 23:59" (Persian or Latin digits, local time) → ISO string, or null if invalid. */
export function parseJalali(input: string): string | null {
  const match = latinDigits(input.trim()).match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (!match) return null;
  const [jy, jm, jd, hour, minute] = [1, 2, 3, 4, 5].map((i) => Number(match[i] ?? (i === 4 ? 23 : 59)));
  if (hour! > 23 || minute! > 59) return null;
  const date = new Date(jy! + 621, 1, 25, 12);
  for (let i = 0; i < 420; i++, date.setDate(date.getDate() + 1)) {
    const [y, m, d] = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
    if (y === jy && m === jm && d === jd) {
      date.setHours(hour!, minute!, 0, 0);
      return date.toISOString();
    }
  }
  return null;
}

/** ISO → the text parseJalali accepts, used to pre-fill edit forms. */
export function toJalaliInput(iso: string): string {
  const date = new Date(iso);
  const [y, m, d] = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const two = (n: number) => String(n).padStart(2, "0");
  return faDigits(`${y}/${two(m)}/${two(d)} ${two(date.getHours())}:${two(date.getMinutes())}`);
}

const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

export function faDate(iso: string, withTime = false): string {
  const date = new Date(iso);
  const [y, m, d] = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const time = withTime
    ? `، ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
    : "";
  return faDigits(`${d} ${MONTHS[m - 1]} ${y}${time}`);
}

/** Splits lesson text into paragraphs and $...$ formula segments (formulas stay LTR). */
export function splitFormulas(body: string): { formula: boolean; text: string }[][] {
  return body
    .split("\n")
    .map((line) => line.split("$").map((text, i) => ({ formula: i % 2 === 1, text })).filter((part) => part.text));
}

const SUPER: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", n: "ⁿ", "-": "⁻", "+": "⁺" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", theta: "θ", lambda: "λ", mu: "μ", pi: "π", omega: "ω", Delta: "Δ",
  times: "×", cdot: "·", pm: "±", le: "≤", ge: "≥", ne: "≠", approx: "≈", infty: "∞", to: "→", sum: "Σ", int: "∫",
};

/** A small, safe LaTeX-like subset rendered as Unicode text (used identically on web and native). */
export function prettyFormula(source: string): string {
  return source
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
    .replace(/\\([A-Za-z]+)/g, (all, name) => (Object.hasOwn(SYMBOLS, name) ? SYMBOLS[name]! : all))
    .replace(/\^\{?([0-9n+-]+)\}?/g, (_, g: string) => [...g].map((c) => SUPER[c]).join(""))
    .replace(/_\{?([0-9]+)\}?/g, (_, g: string) => [...g].map((c) => SUB[c]).join(""));
}
