/** Exam survives a reload without network; quiz editing, admin password reset and password change. */
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();
const FIRST = "first-pass-12345";

async function bearer(request: APIRequestContext, username: string, password: string) {
  const response = await request.post("/api/auth/login", { headers: { "X-Client": "mobile" }, data: { username, password } });
  expect(response.ok()).toBeTruthy();
  return { "X-Client": "mobile", Authorization: `Bearer ${(await response.json()).access_token}` };
}

async function signIn(browser: Browser, username: string, password: string) {
  const page = await (await browser.newContext()).newPage();
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await tid(page, "username").fill(username);
  await tid(page, "password").fill(password);
  await tid(page, "submit").click();
  await expect(page).not.toHaveURL(/login/);
  return page;
}

test("exam resumes after an offline reload; editing and account recovery work", async ({ browser, request }) => {
  const username = `pupil_${stamp}`;
  await request.post("/api/auth/register", { headers: { "X-Client": "mobile" }, data: { username, password: FIRST, display_name: "شاگرد آزمایشی" } });
  const teacher = await bearer(request, "teacher_demo", process.env.SEED_PASSWORD!);
  const student = await bearer(request, username, FIRST);
  const courses: { id: string; title: string; invite_code: string }[] = await (await request.get("/api/courses", { headers: teacher })).json();
  const course = courses.find((c) => c.title === "علوم و ریاضی نمونه")!;
  await request.post("/api/courses/join", { headers: student, data: { code: course.invite_code } });
  const detail = await (await request.get(`/api/courses/${course.id}`, { headers: teacher })).json();
  const topic = detail.chapters[0].topics[0];
  const quiz = await (await request.post(`/api/topics/${topic.id}/quizzes`, {
    headers: teacher,
    data: { title: `بازیابی ${stamp}`, status: "published", questions: [{ type: "numeric", text: "۶×۷", answer: 42 }] },
  })).json();

  // teacher edits the quiz before anyone has taken it
  const t = await signIn(browser, "teacher_demo", process.env.SEED_PASSWORD!);
  await t.goto(`/quiz/${quiz.id}`);
  await tid(t, "quiz-edit").click();
  await tid(t, "quiz-title").fill(`ویرایش‌شده ${stamp}`);
  await tid(t, "quiz-publish").click();
  await expect(t.getByText(`ویرایش‌شده ${stamp}`).filter({ visible: true }).last()).toBeVisible();

  const s = await signIn(browser, username, FIRST);
  await s.goto(`/quiz/${quiz.id}`);
  await tid(s, "start-quiz").click();
  await tid(s, "numeric-answer").fill("۴۲");
  await expect(tid(s, "sync")).toContainText("ذخیره شد");

  // no API at all, then a full reload: the session and the exam come from the device
  await s.route("**/api/**", (route) => route.abort("internetdisconnected"));
  await s.reload();
  await expect(s).not.toHaveURL(/login/);
  await tid(s, "start-quiz").click();
  await expect(tid(s, "numeric-answer")).toHaveValue("42");
  await expect(tid(s, "sync")).toContainText("آفلاین");
  await s.unroute("**/api/**");
  await tid(s, "finish-quiz").click();
  await expect(tid(s, "score")).toContainText("۱ از ۱");

  // forgotten password: the administrator issues a one-off one
  const a = await signIn(browser, process.env.ADMIN_USERNAME!, process.env.ADMIN_PASSWORD!);
  await a.goto("/admin");
  await tid(a, "tab-users").click();
  await a.getByLabel("جست‌وجوی کاربر").fill(username);
  await expect(a.getByText(`@${username}`, { exact: false }).first()).toBeVisible();
  await expect(a.getByRole("button", { name: /بازنشانی رمز/ })).toHaveCount(1);
  await a.getByRole("button", { name: /بازنشانی رمز/ }).click();
  const temporary = (await tid(a, "temp-password").innerText()).trim();

  // the student signs in with it and chooses a new one
  const again = await signIn(browser, username, temporary);
  await again.goto("/account");
  await tid(again, "current-password").fill(temporary);
  await tid(again, "new-password").fill("brand-new-pass-77");
  await tid(again, "change-password").click();
  await expect(again.getByText("رمز تغییر کرد", { exact: false })).toBeVisible();
  await again.reload();
  await expect(again).not.toHaveURL(/login/);
  await bearer(request, username, "brand-new-pass-77");
});
