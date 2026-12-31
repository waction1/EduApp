/** Dashboard, gradebook + CSV, announcements, invite code and member removal; desktop and phone layouts. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const stamp = Date.now().toString(36);
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(700); // entrance animation
  await page.screenshot({ path: `e2e/results/${name}.png` });
};

async function open(browser: Browser, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  return { page, errors };
}

async function signIn(page: Page, username: string, password: string) {
  await tid(page, "username").fill(username);
  await tid(page, "password").fill(password);
  await tid(page, "submit").click();
  await expect(page).not.toHaveURL(/login/);
}

test("class management: announce, gradebook, new invite code, remove a member", async ({ browser }) => {
  const teacher = await open(browser);
  const t = teacher.page;
  await shot(t, "10-login");
  await signIn(t, "teacher_demo", process.env.SEED_PASSWORD!);
  await expect(t.getByTestId("todo")).toBeVisible();

  // a throwaway course keeps the demo data untouched
  await tid(t, "new-course").fill(`مدیریت ${stamp}`);
  await tid(t, "new-course-submit").click();
  const first = (await tid(t, "invite-code").innerText()).trim();
  const courseUrl = t.url();
  await tid(t, "publish-course").click();
  await expect(tid(t, "publish-course")).toHaveText("برگرداندن به پیش‌نویس");
  await tid(t, "new-code").click();
  await expect(tid(t, "invite-code")).not.toHaveText(first);
  const code = (await tid(t, "invite-code").innerText()).trim();

  const student = await open(browser, { width: 390, height: 844 });
  const s = student.page;
  await tid(s, "toggle-register").click();
  await tid(s, "display-name").fill(`عضو ${stamp}`);
  await signIn(s, `m_${stamp}`, "e2e-password-123");
  await tid(s, "new-course").fill(code);
  await tid(s, "new-course-submit").click();
  await expect(s).toHaveURL(/course/);

  await t.reload();
  await tid(t, "announcement").fill("جلسه‌ی فردا ساعت ده");
  await tid(t, "announce").click();
  await expect(t.getByText("برای ۱ دانش‌آموز فرستاده شد.")).toBeVisible();
  await tid(s, "notifications").click();
  await expect(s.getByText("جلسه‌ی فردا ساعت ده").first()).toBeVisible();
  await shot(s, "11-phone-notifications");

  await tid(t, "gradebook").click();
  await expect(tid(t, "gradebook-table")).toContainText(`عضو ${stamp}`);
  const download = t.waitForEvent("download");
  await tid(t, "export-csv").click();
  const csv = await readFile((await (await download).path())!, "utf-8");
  expect(csv).toContain(`"عضو ${stamp}","0"`);

  await t.goto(courseUrl);
  await tid(t, `remove-عضو ${stamp}`).click();
  await expect(t.getByText("هنوز کسی عضو نشده است.")).toBeVisible();
  await s.goto(courseUrl);
  await expect(s.getByText("پیدا نشد").last()).toBeVisible();

  await t.goto(courseUrl);
  await t.getByRole("button", { name: "حذف درس", exact: true }).click();
  await expect(t).not.toHaveURL(/course/);
  await shot(t, "12-teacher-dashboard");
  await t.getByText("علوم و ریاضی نمونه").last().click();
  await shot(t, "13-teacher-course");
  expect([...teacher.errors, ...student.errors]).toEqual([]);
});

test("student screens on a phone and in dark mode", async ({ browser }) => {
  const { page, errors } = await open(browser, { width: 390, height: 844 });
  await shot(page, "14-phone-login");
  await signIn(page, "student_demo", process.env.SEED_PASSWORD!);
  await expect(page.getByTestId("todo")).toBeVisible();
  await shot(page, "15-phone-dashboard");
  await tid(page, "account").click();
  await tid(page, "theme-dark").click();
  await shot(page, "16-phone-account-dark");
  await tid(page, "home").click();
  await shot(page, "17-phone-dashboard-dark");
  await page.getByText("علوم و ریاضی نمونه").last().click();
  await shot(page, "18-phone-course-dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "19-course-dark");
  await tid(page, "account").click();
  await tid(page, "theme-light").click();
  await tid(page, "home").click();
  await shot(page, "20-student-dashboard");
  await page.getByText("علوم و ریاضی نمونه").last().click();
  await tid(page, "topic-حرکت پرتابی").click();
  await tid(page, "lab-surface").scrollIntoViewIfNeeded();
  await shot(page, "21-lab");
  expect(errors).toEqual([]);
});
