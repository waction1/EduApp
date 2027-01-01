/**
 * Persian fonts a teacher can choose for lessons, assignments and quizzes.
 * Every family is a "Farsi Digits" build, so numbers are always shown with Persian digits.
 */
export const FONT_CHOICES = [
  { id: "vazirmatn", title: "وزیرمتن", family: "Vazirmatn", bold: "VazirmatnBold" },
  { id: "sahel", title: "ساحل", family: "Sahel", bold: "SahelBold" },
  { id: "samim", title: "صمیم", family: "Samim", bold: "SamimBold" },
  { id: "shabnam", title: "شبنم", family: "Shabnam", bold: "ShabnamBold" },
  { id: "naskh", title: "نسخ", family: "NotoNaskh", bold: "NotoNaskhBold" },
] as const;

export type FontId = (typeof FONT_CHOICES)[number]["id"];

export const fontOf = (id: string | null | undefined) => FONT_CHOICES.find((f) => f.id === id) ?? FONT_CHOICES[0];
