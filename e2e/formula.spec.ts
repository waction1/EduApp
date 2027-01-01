/** Visual formula editor → question bank → exam paper → student. Needs the seeded stack. */
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/results/${name}.png`, fullPage: true });

async function login(browser: Browser, username: string) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await tid(page, "username").fill(username);
  await tid(page, "password").fill(process.env.SEED_PASSWORD!);
  await tid(page, "submit").click();
  await expect(page).not.toHaveURL(/login/);
  return { page, errors };
}

async function openTopic(page: Page) {
  await page.getByText("علوم و ریاضی نمونه").last().click();
  await tid(page, "topic-حرکت پرتابی").click();
  await expect(tid(page, "lab")).toBeVisible();
}

test("teacher writes formulas visually, reuses them from the bank, student sees them", async ({ browser }) => {
  const teacher = await login(browser, "teacher_demo");
  const t = teacher.page;
  await openTopic(t);
  const topicUrl = t.url();
  await tid(t, "edit-topic").click();
  await tid(t, "tab-tasks").click();

  await tid(t, "quiz-title").fill(`فرمول ${stamp}`);
  await tid(t, "add-choice").click();
  await tid(t, "q-text-0").fill("حاصل عبارت زیر چیست؟");
  // visual editor: build 1/2 with palette keys only
  await tid(t, "q-text-0-formula").click();
  await expect(tid(t, "mathfield")).toBeVisible();
  await tid(t, "palette-tab-basic").click();
  await tid(t, "key-کسر").click();
  await tid(t, "palette-tab-numbers").click();
  await tid(t, "key-رقم 1").click();
  await t.getByRole("button", { name: "خانه‌ی خالی بعدی" }).click();
  await tid(t, "key-رقم 2").click();
  await expect(tid(t, "formula-preview").locator(".katex").first()).toBeVisible();
  await shot(t, "formula-editor");
  await tid(t, "formula-save").click();
  await expect(tid(t, "q-text-0")).toHaveValue(/\$\\frac(\{1\}|1)(\{2\}|2)\$/);
  // edit the same formula through its source
  await tid(t, "q-text-0-edit-0").click();
  await tid(t, "formula-source").click();
  await tid(t, "formula-latex").fill("\\frac{1}{2}+\\sqrt{4}");
  await tid(t, "formula-save").click();
  await expect(tid(t, "q-text-0")).toHaveValue("حاصل عبارت زیر چیست؟ $\\frac{1}{2}+\\sqrt{4}$");

  await tid(t, "q-option-0-0").fill("$\\frac{5}{2}$");
  await tid(t, "q-option-0-1").fill("<img src=x onerror=alert(1)> $x^2$");
  await tid(t, "q-correct-0-0").click();
  await tid(t, "bank-open-save").click();
  await tid(t, "bank-tag").fill(stamp);
  await tid(t, "bank-save-hard").click();
  await expect(t.getByText("در بانک ذخیره شد")).toBeVisible();

  await tid(t, "bank-toggle").click();
  await tid(t, "bank-search").fill(stamp);
  await expect(t.getByTestId("bank-item").filter({ visible: true })).toHaveCount(1);
  await tid(t, "bank-add").click();
  await expect(t.getByTestId("question-card").filter({ visible: true })).toHaveCount(2);
  await tid(t, "bank-toggle").click();
  await shot(t, "quiz-builder");
  await tid(t, "quiz-paper").click();
  await expect(tid(t, "paper").locator(".katex").first()).toBeVisible();
  await shot(t, "quiz-paper");
  await tid(t, "quiz-publish").click();
  await expect(tid(t, `quiz-فرمول ${stamp}`)).toBeVisible();

  const student = await login(browser, "student_demo");
  const s = student.page;
  await s.goto(topicUrl);
  await tid(s, `quiz-فرمول ${stamp}`).click();
  await tid(s, "start-quiz").click();
  await expect(tid(s, "timer")).toBeVisible();
  await expect(tid(s, "question-choice").locator(".katex").first()).toBeVisible();
  await expect(s.locator("img[src=x]")).toHaveCount(0);
  await tid(s, "view-mode").click();
  await expect(s.getByTestId("question-choice").filter({ visible: true })).toHaveCount(1);
  await tid(s, "option-$\\frac{5}{2}$").click();
  await expect(tid(s, "sync")).toHaveText("ذخیره شد");
  await s.setViewportSize({ width: 390, height: 844 });
  await shot(s, "student-quiz-mobile");
  await tid(s, "nav-2").click();
  await tid(s, "option-$\\frac{5}{2}$").click();
  await tid(s, "finish-quiz").click();
  await expect(tid(s, "score")).toContainText("۲ از ۲");

  expect([...teacher.errors, ...student.errors]).toEqual([]);
});
