/** WYSIWYG formulas inside the text box: build, edit by clicking, continue typing. Needs the seeded stack. */
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/results/${name}.png`, fullPage: true });

async function login(browser: Browser, username: string) {
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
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

test("teacher writes formulas in place, student sees them with Persian digits and the chosen font", async ({ browser }) => {
  const teacher = await login(browser, "teacher_demo");
  const t = teacher.page;
  await t.getByText("علوم و ریاضی نمونه").last().click();
  await tid(t, "topic-حرکت پرتابی").click();
  await expect(t).toHaveURL(/studio/);
  const topicUrl = t.url().replace("/studio/", "/topic/");

  await tid(t, "add-quiz").click();
  await tid(t, "quiz-title").fill(`فرمول ${stamp}`);
  await tid(t, "font-sahel").click();
  await tid(t, "add-choice").click();
  const box = tid(t, "q-text-0");
  await box.click();
  await t.keyboard.type("حاصل ");
  await tid(t, "q-text-0-formula").click();
  await tid(t, "mathfield").waitFor();
  await tid(t, "formula-editor").getByRole("button", { name: "کسر" }).click();
  await t.keyboard.type("1");
  await t.keyboard.press("Tab");
  await t.keyboard.type("۲"); // a Persian keyboard inside the formula
  await tid(t, "formula-done").click();
  await t.keyboard.type(" چیست؟");

  // rendered in the box itself: no dollar signs or LaTeX, no separate preview
  await expect(box.locator(".rm-chip .katex")).toHaveCount(1);
  await expect(box).not.toContainText("$");
  await expect(box).toContainText("چیست؟");
  await expect(box.locator(".rm-chip")).toHaveAttribute("data-latex", /^\\frac\{?1\}?\{?2\}?$/);

  // clicking the formula opens the editor again; closing it returns to Persian typing
  await box.locator(".rm-chip").click();
  await expect(tid(t, "mathfield")).toBeVisible();
  await tid(t, "formula-done").click();
  await expect(t.getByTestId("mathfield")).toHaveCount(0);

  await tid(t, "q-option-0-0").click();
  await tid(t, "q-option-0-0-formula").click();
  await tid(t, "mode-chem").click();
  await tid(t, "chem-input").fill("2H2 + O2 -> 2H2O");
  await tid(t, "chem-input").press("Enter");
  await tid(t, "q-option-0-1").fill("<img src=x onerror=alert(1)>");
  await tid(t, "q-correct-0-0").click();
  await shot(t, "formula-builder");
  await tid(t, "quiz-publish").click();
  await expect(tid(t, `quiz-فرمول ${stamp}`)).toBeVisible();

  const student = await login(browser, "student_demo");
  const s = student.page;
  await s.goto(topicUrl);
  await tid(s, `quiz-فرمول ${stamp}`).click();
  await tid(s, "start-quiz").click();
  await expect(tid(s, "question-choice").locator(".katex").first()).toBeVisible();
  await expect(s.locator("img[src=x]")).toHaveCount(0);
  await tid(s, "option-$\\ce{2H2 + O2 -> 2H2O}$").click();
  await expect(tid(s, "sync")).toHaveText("ذخیره شد");
  await s.setViewportSize({ width: 390, height: 844 });
  await shot(s, "formula-student-mobile");
  await tid(s, "finish-quiz").click();
  await expect(tid(s, "score")).toContainText("۱ از ۱");

  expect([...teacher.errors, ...student.errors]).toEqual([]);
});
