/** Keys of the formula editor: mathematics, physics, chemistry and units. `#?` = empty box, `#@` = selection. */
export interface EditorKey {
  /** LaTeX shown on the key; empty shows the name instead. */
  show: string;
  insert: string;
  name: string;
}
export interface EditorTab {
  id: string;
  title: string;
  keys: EditorKey[];
}

const k = (show: string, insert: string, name: string): EditorKey => ({ show, insert, name });
/** A symbol shown exactly as it is inserted. */
const s = (latex: string, name: string) => k(latex, latex, name);
const unit = (latex: string, name: string) => k(`\\mathrm{${latex}}`, `\\,\\mathrm{${latex}}`, name);

export const MATH_TABS: EditorTab[] = [
  {
    id: "basic", title: "پایه",
    keys: [
      ..."1234567890".split("").map((d) => s(d, `رقم ${d}`)),
      s("x", "متغیر x"), s("y", "متغیر y"), s("z", "متغیر z"), s("a", "متغیر a"), s("b", "متغیر b"), s("n", "متغیر n"),
      s("+", "جمع"), s("-", "منها"), s("=", "مساوی"), s("<", "کوچک‌تر"), s(">", "بزرگ‌تر"), s(".", "ممیز"),
      k("\\frac{a}{b}", "\\frac{#@}{#?}", "کسر"),
      k("\\sqrt{x}", "\\sqrt{#@}", "رادیکال"),
      k("\\sqrt[n]{x}", "\\sqrt[#?]{#@}", "ریشه‌ی n اُم"),
      k("x^{n}", "#@^{#?}", "توان"),
      k("x_{n}", "#@_{#?}", "اندیس"),
      k("(x)", "\\left(#@\\right)", "پرانتز"),
      k("[x]", "\\left[#@\\right]", "کروشه"),
      k("|x|", "\\left|#@\\right|", "قدر مطلق"),
      s("\\times", "ضرب"), s("\\cdot", "ضرب نقطه‌ای"), s("\\div", "تقسیم"), s("\\pm", "مثبت منفی"),
      s("\\ne", "نامساوی"), s("\\le", "کوچک‌تر یا مساوی"), s("\\ge", "بزرگ‌تر یا مساوی"), s("\\approx", "تقریباً برابر"),
      s("\\propto", "متناسب"), s("\\infty", "بی‌نهایت"), s("\\%", "درصد"),
    ],
  },
  {
    id: "algebra", title: "جبر و مجموعه",
    keys: [
      k("\\begin{cases}a\\\\b\\end{cases}", "\\begin{cases}#?\\\\#?\\end{cases}", "دستگاه معادلات"),
      k("\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}", "\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}", "ماتریس دو در دو"),
      k("\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}", "\\begin{vmatrix}#?&#?\\\\#?&#?\\end{vmatrix}", "دترمینان"),
      k("\\log_{a}x", "\\log_{#?}#?", "لگاریتم"), k("\\ln x", "\\ln #?", "لگاریتم طبیعی"),
      k("n!", "#@!", "فاکتوریل"), k("\\binom{n}{k}", "\\binom{#?}{#?}", "ترکیب"),
      s("\\in", "عضو است"), s("\\notin", "عضو نیست"), s("\\subset", "زیرمجموعه"), s("\\subseteq", "زیرمجموعه یا برابر"),
      s("\\cup", "اجتماع"), s("\\cap", "اشتراک"), s("\\setminus", "تفاضل"), s("\\emptyset", "تهی"),
      s("\\mathbb{R}", "اعداد حقیقی"), s("\\mathbb{Z}", "اعداد صحیح"), s("\\mathbb{N}", "اعداد طبیعی"), s("\\mathbb{Q}", "اعداد گویا"),
      s("\\forall", "به ازای هر"), s("\\exists", "وجود دارد"), s("\\Rightarrow", "نتیجه می‌دهد"), s("\\Leftrightarrow", "اگر و تنها اگر"),
    ],
  },
  {
    id: "calculus", title: "حسابان",
    keys: [
      k("\\lim_{x\\to a}", "\\lim_{#?\\to #?}", "حد"),
      k("\\int_a^b", "\\int_{#?}^{#?}#?\\,dx", "انتگرال معین"),
      k("\\int", "\\int #?\\,dx", "انتگرال"),
      k("\\oint", "\\oint #?", "انتگرال بسته"),
      k("\\sum_{i}^{n}", "\\sum_{#?}^{#?}", "سیگما"),
      k("\\prod_{i}^{n}", "\\prod_{#?}^{#?}", "حاصل‌ضرب"),
      k("\\frac{d}{dx}", "\\frac{d}{dx}#@", "مشتق"),
      k("\\frac{\\partial f}{\\partial x}", "\\frac{\\partial #?}{\\partial #?}", "مشتق جزئی"),
      k("f'(x)", "f'(#?)", "مشتق تابع"),
      k("\\sin x", "\\sin #?", "سینوس"), k("\\cos x", "\\cos #?", "کسینوس"), k("\\tan x", "\\tan #?", "تانژانت"),
      k("\\cot x", "\\cot #?", "کتانژانت"), s("\\to", "میل می‌کند به"), s("\\nabla", "نابلا"), s("\\partial", "جزئی"),
    ],
  },
  {
    id: "geometry", title: "هندسه",
    keys: [
      k("\\widehat{ABC}", "\\widehat{#@}", "زاویه"), k("\\overline{AB}", "\\overline{#@}", "پاره‌خط"),
      k("\\overrightarrow{AB}", "\\overrightarrow{#@}", "نیم‌خط"), k("90^{\\circ}", "#@^{\\circ}", "درجه"),
      s("\\angle", "گوشه"), s("\\triangle", "مثلث"), s("\\square", "مربع"), s("\\odot", "دایره با مرکز"),
      s("\\parallel", "موازی"), s("\\perp", "عمود"), s("\\cong", "همنهشت"), s("\\sim", "متشابه"), s("\\pi", "عدد پی"),
    ],
  },
  {
    id: "physics", title: "فیزیک",
    keys: [
      k("\\vec{v}", "\\vec{#@}", "بردار"), k("\\hat{i}", "\\hat{#@}", "بردار یکه"), k("\\bar{x}", "\\bar{#@}", "میانگین"),
      k("\\dot{x}", "\\dot{#@}", "مشتق زمانی"), k("\\ddot{x}", "\\ddot{#@}", "مشتق دوم زمانی"),
      k("\\Delta x", "\\Delta #?", "تغییر"), k("\\times 10^{n}", "\\times 10^{#?}", "نماد علمی"),
      s("\\hbar", "ثابت پلانک کاهیده"), s("\\varepsilon_0", "گذردهی خلأ"), s("\\mu_0", "تراوایی خلأ"), s("k_B", "ثابت بولتزمان"),
      s("\\lambda", "طول موج"), s("\\nu", "بسامد"), s("\\omega", "سرعت زاویه‌ای"), s("\\tau", "گشتاور"),
      s("\\Phi", "شار"), s("\\rho", "چگالی"), s("\\otimes", "میدان درون‌سو"), s("\\odot", "میدان برون‌سو"),
      k("\\vec{F}=m\\vec{a}", "\\vec{F}=m\\vec{a}", "قانون دوم نیوتون"),
      k("K=\\frac{1}{2}mv^2", "K=\\frac{1}{2}mv^{2}", "انرژی جنبشی"),
      k("E=mc^2", "E=mc^{2}", "هم‌ارزی جرم و انرژی"),
      k("V=IR", "V=IR", "قانون اُهم"),
      k("T=2\\pi\\sqrt{\\frac{L}{g}}", "T=2\\pi\\sqrt{\\frac{L}{g}}", "دوره‌ی آونگ"),
    ],
  },
  {
    id: "units", title: "یکاها",
    keys: [
      unit("m", "متر"), unit("s", "ثانیه"), unit("kg", "کیلوگرم"), unit("m/s", "متر بر ثانیه"), unit("m/s^2", "متر بر مجذور ثانیه"),
      unit("N", "نیوتون"), unit("J", "ژول"), unit("W", "وات"), unit("Pa", "پاسکال"), unit("atm", "اتمسفر"), unit("Hz", "هرتز"),
      unit("A", "آمپر"), unit("V", "ولت"), unit("C", "کولن"), unit("F", "فاراد"), unit("T", "تسلا"), unit("Wb", "وبر"), unit("H", "هانری"),
      unit("K", "کلوین"), unit("mol", "مول"), unit("L", "لیتر"), unit("mol/L", "مول بر لیتر"), unit("g/mol", "گرم بر مول"), unit("eV", "الکترون‌ولت"),
      k("\\Omega", "\\,\\Omega", "اُهم"), k("^{\\circ}\\mathrm{C}", "\\,^{\\circ}\\mathrm{C}", "درجه‌ی سلسیوس"), k("\\mu\\mathrm{m}", "\\,\\mu\\mathrm{m}", "میکرومتر"),
    ],
  },
  {
    id: "greek", title: "یونانی",
    keys: ([
      ["alpha", "آلفا"], ["beta", "بتا"], ["gamma", "گاما"], ["delta", "دلتا"], ["epsilon", "اپسیلون"], ["eta", "اتا"],
      ["theta", "تتا"], ["kappa", "کاپا"], ["lambda", "لاندا"], ["mu", "مو"], ["nu", "نو"], ["xi", "کسی"], ["pi", "پی"],
      ["rho", "رو"], ["sigma", "سیگما"], ["tau", "تاو"], ["phi", "فی"], ["varphi", "فی شکسته"], ["chi", "خی"], ["psi", "پسی"],
      ["omega", "امگا"], ["Gamma", "گامای بزرگ"], ["Delta", "دلتای بزرگ"], ["Theta", "تتای بزرگ"], ["Lambda", "لاندای بزرگ"],
      ["Sigma", "سیگمای بزرگ"], ["Phi", "فی بزرگ"], ["Psi", "پسی بزرگ"], ["Omega", "امگای بزرگ"],
    ] as const).map(([latex, name]) => s(`\\${latex}`, name)),
  },
  {
    id: "chemsym", title: "نماد شیمی",
    keys: [
      k("^{14}_{6}\\mathrm{C}", "{}^{#?}_{#?}\\mathrm{#?}", "ایزوتوپ"),
      k("\\Delta H", "\\Delta H", "تغییر آنتالپی"), k("\\Delta G", "\\Delta G", "انرژی آزاد"), k("\\Delta S", "\\Delta S", "تغییر آنتروپی"),
      k("\\mathrm{pH}", "\\mathrm{pH}", "پی‌اچ"), k("K_c", "K_{c}", "ثابت تعادل"), k("K_a", "K_{a}", "ثابت اسیدی"),
      k("[X]", "\\left[\\mathrm{#?}\\right]", "غلظت"), k("N_A", "N_{A}", "عدد آووگادرو"),
      k("e^{-}", "e^{-}", "الکترون"), k("E^{\\circ}", "E^{\\circ}", "پتانسیل استاندارد"),
      k("PV=nRT", "PV=nRT", "گاز آرمانی"), k("n=\\frac{m}{M}", "n=\\frac{m}{M}", "تعداد مول"),
    ],
  },
];

/** Keys of the reaction writer; `insert` is mhchem syntax, never shown to the user as code. */
export const CHEM_KEYS: EditorKey[] = [
  k("\\ce{->}", " -> ", "پیکان واکنش"), k("\\ce{<-}", " <- ", "پیکان برگشت"), k("\\ce{<=>}", " <=> ", "تعادل"),
  k("\\ce{->[\\Delta]}", " ->[\\Delta] ", "گرما"), k("\\ce{->[Pt]}", " ->[Pt] ", "کاتالیزگر"), k("+", " + ", "جمع"),
  k("\\ce{(s)}", "(s)", "جامد"), k("\\ce{(l)}", "(l)", "مایع"), k("\\ce{(g)}", "(g)", "گاز"), k("\\ce{(aq)}", "(aq)", "محلول"),
  k("\\ce{^+}", "^+", "بار مثبت"), k("\\ce{^-}", "^-", "بار منفی"), k("\\ce{^{2+}}", "^{2+}", "دو بار مثبت"), k("\\ce{^{2-}}", "^{2-}", "دو بار منفی"),
  k("\\uparrow", " ^ ", "خروج گاز"), k("\\downarrow", " v ", "رسوب"), k("\\cdot", "*", "آب تبلور"),
  k("-", "-", "پیوند یگانه"), k("=", "=", "پیوند دوگانه"), k("\\equiv", "#", "پیوند سه‌گانه"),
  k("\\ce{H2O}", "H2O", "آب"), k("\\ce{CO2}", "CO2", "کربن دی‌اکسید"), k("\\ce{e-}", "e-", "الکترون"),
];
