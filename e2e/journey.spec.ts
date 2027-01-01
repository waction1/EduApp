/** Teacher builds content → student joins and learns. Needs a running stack and the .env values. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { computeFrame, defaultCamera, latinDigits, project, type SceneDoc, type Vec3 } from "../packages/shared/src";

const stamp = Date.now().toString(36);
const PASSWORD = "e2e-password-123";
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).last();
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/results/${name}.png` });

async function open(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  return { page, errors };
}

async function signIn(page: Page, username: string, password: string, displayName?: string) {
  if (displayName) {
    await tid(page, "toggle-register").click();
    await tid(page, "display-name").fill(displayName);
  }
  await tid(page, "username").fill(username);
  await tid(page, "password").fill(password);
  await tid(page, "submit").click();
  await expect(page).not.toHaveURL(/login/);
}

test("teacher creates content, student learns it", async ({ browser }) => {
  const teacher = await open(browser);
  const t = teacher.page;
  await shot(t, "01-login");
  await signIn(t, `t_${stamp}`, PASSWORD, "معلم آزمایشی");
  await tid(t, "account").click();
  await tid(t, "teacher-note").fill("معلم فیزیک");
  await tid(t, "teacher-request").click();
  await expect(t.getByText("در انتظار تأیید مدیر").last()).toBeVisible();

  const admin = await open(browser);
  await signIn(admin.page, process.env.ADMIN_USERNAME!, process.env.ADMIN_PASSWORD!);
  await tid(admin.page, `approve-t_${stamp}`).click();
  await expect(admin.page.getByTestId(`approve-t_${stamp}`)).toHaveCount(0);
  await tid(admin.page, "tab-audit").click();
  await expect(admin.page.getByText("teacher_approved").first()).toBeVisible();

  await t.goto("/");
  await tid(t, "new-course").fill(`فیزیک ${stamp}`);
  await tid(t, "new-course-submit").click();
  const code = (await tid(t, "invite-code").innerText()).trim();
  await tid(t, "new-chapter").fill("حرکت");
  await tid(t, "new-chapter-submit").click();
  await tid(t, "new-topic-0").fill("پرتابه");
  await tid(t, "new-topic-0-submit").click();
  await tid(t, "publish-پرتابه").click();
  await expect(tid(t, "publish-پرتابه")).toHaveText("پیش‌نویس کردن");
  await tid(t, "publish-حرکت").click();
  await expect(tid(t, "publish-حرکت")).toHaveText("پیش‌نویس کردن");
  await tid(t, "publish-course").click();
  await expect(tid(t, "publish-course")).toHaveText("برگرداندن به پیش‌نویس");
  const courseUrl = t.url();

  await tid(t, "topic-پرتابه").click();
  await tid(t, "add-lesson").click();
  await tid(t, "body").fill("برد: ");
  await tid(t, "body-formula").click();
  await tid(t, "mathfield").waitFor();
  await tid(t, "formula-editor").getByRole("button", { name: "متغیر x" }).click();
  await tid(t, "formula-done").click();
  await tid(t, "save-body").click();
  await expect(t.getByText("ذخیره شد")).toBeVisible();

  await tid(t, "open-manim").click();
  await tid(t, "code").fill("from manim import *\nclass A(Scene):\n    def construct(self):\n        self.play(Create(Circel()))\n");
  await tid(t, "render-preview").click();
  await expect(tid(t, "job-manim-failed")).toContainText("Circel", { timeout: 90_000 });
  await shot(t, "02-manim-error");
  await tid(t, "template-geometry").click();
  await tid(t, "render-final").click();
  await expect(tid(t, "job-manim-succeeded")).toBeVisible({ timeout: 150_000 });
  await tid(t, "publish-manim").click();
  await expect(t.getByTestId("publish-manim")).toHaveCount(0);
  await shot(t, "03-studio-manim");

  await tid(t, "add-lab").click();
  await tid(t, "open-scene").click();
  await tid(t, "compile-scene").click();
  await expect(tid(t, "job-scene_compile-succeeded")).toBeVisible({ timeout: 60_000 });
  await tid(t, "publish-scene_compile").click();
  await expect(t.getByTestId("publish-scene_compile")).toHaveCount(0);

  const student = await open(browser);
  const s = student.page;
  await signIn(s, `s_${stamp}`, PASSWORD, "دانش‌آموز آزمایشی");
  await tid(s, "new-course").fill(code);
  await tid(s, "new-course-submit").click();
  await tid(s, "topic-پرتابه").click();
  await expect(tid(s, "lesson").locator(".katex").first()).toBeVisible();
  const video = s.locator("video").last();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration || 0)).toBeGreaterThan(1);
  await expect(tid(s, "lab")).toBeVisible();
  await expect(s.locator("canvas").last()).toBeVisible();

  await tid(s, "play").click();
  await expect(tid(s, "metric-x")).not.toContainText("۰ m");
  await tid(s, "play").click();
  await tid(s, "reset").click();
  await expect(tid(s, "metric-x")).toContainText("۰ m");
  await tid(s, "complete").click();
  await expect(tid(s, "complete")).toContainText("یاد گرفته شد");
  await s.goBack();
  await expect(s.getByText("پیشرفت ۱۰۰٪").last()).toBeVisible();

  await t.goto(courseUrl);
  await expect(t.getByText("پیشرفت ۱۰۰٪").last()).toBeVisible();
  // another account cannot read this course
  const other = await open(browser);
  await signIn(other.page, `o_${stamp}`, PASSWORD, "غریبه");
  await other.page.goto(courseUrl);
  await expect(other.page.getByText("پیدا نشد").last()).toBeVisible();

  for (const who of [teacher, admin, student, other]) expect(who.errors).toEqual([]);
});

test("labs: shared logic parity, camera vs drag, molecule builder, themes, account deletion", async ({ browser }) => {
  const { page, errors } = await open(browser);
  await signIn(page, "student_demo", process.env.SEED_PASSWORD!);
  await page.getByText("علوم و ریاضی نمونه").last().click();
  const courseUrl = page.url();
  await shot(page, "04-course");

  const scene = new Promise<SceneDoc>((resolve) =>
    page.on("response", async (r) => {
      if (/\/api\/topics\/\w+$/.test(r.url())) {
        const body = await r.json();
        const found = body.items?.find((i: { scene?: SceneDoc }) => i.scene?.template === "projectile");
        if (found) resolve(found.scene);
      }
    }));
  await tid(page, "topic-حرکت پرتابی").click();
  const doc = await scene;
  const slider = tid(page, "slider-time");
  await slider.scrollIntoViewIfNeeded();
  const track = (await slider.boundingBox())!;
  await page.mouse.click(track.x + track.width * 0.25, track.y + track.height / 2);
  const shown = async (id: string) => Number(latinDigits((await tid(page, id).innerText()).split("\n").pop()!).replace("−", "-").split(" ")[0]);
  const time = Number(latinDigits((await page.getByText(/^زمان: /).last().innerText()).split(": ")[1]!).split(" ")[0]);
  expect(time).toBeGreaterThan(0);
  // what the browser shows is exactly what the shared module (also used by the video) computes
  for (const m of computeFrame(doc, {}, time).metrics) expect(await shown(`metric-${m.id}`)).toBeCloseTo(m.value, 1);

  const surface = tid(page, "lab-surface");
  await surface.scrollIntoViewIfNeeded();
  const box = (await surface.boundingBox())!;
  const canvas = page.locator("canvas").last();
  const before = await canvas.screenshot();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 220, box.y + 90, { steps: 8 });
  await page.mouse.up();
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await tid(page, "reset").click();
  await page.waitForTimeout(400);
  await shot(page, "05-physics-lab");

  await page.goto(courseUrl);
  await tid(page, "topic-ساخت مولکول آب").click();
  const lab = tid(page, "lab-surface");
  await lab.scrollIntoViewIfNeeded();
  await expect(tid(page, "lab-status")).toContainText("متصل نیستند");
  const area = (await lab.boundingBox())!;
  const camera = defaultCamera({ template: "molecule_builder" } as SceneDoc);
  const atom = (i: number) => {
    const a = (2 * Math.PI * i) / 3;
    const at = project(camera, [Math.cos(a) * 2, Math.sin(a) * 2, 0] as Vec3, area.width, area.height)!;
    return [area.x + at.x, area.y + at.y] as const;
  };
  for (const i of [0, 1, 0, 2]) await page.mouse.click(...atom(i));
  await expect(tid(page, "lab-status")).toContainText("همه‌ی ظرفیت‌ها کامل است");
  await expect(tid(page, "goal")).toContainText("✓");
  await page.mouse.click(...atom(1));
  await page.mouse.click(...atom(2));
  await expect(page.getByText("ظرفیت هیدروژن کامل است")).toBeVisible();
  await shot(page, "06-chemistry-lab");
  // dragging an atom moves it (and must not orbit the camera)
  const [x, y] = atom(1);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 50, y + 40, { steps: 6 });
  await page.mouse.up();
  await page.mouse.click(x - 50, y + 40);
  await expect(page.getByText(/^انتخاب‌شده: H/)).toBeVisible();

  await page.goto("/account");
  await tid(page, "theme-dark").click();
  await page.goto(courseUrl);
  await expect(page.getByText("فصل ۱: شروع").last()).toBeVisible();
  await page.waitForTimeout(600); // entrance animation
  await shot(page, "07-dark");

  const temp = await open(browser);
  await signIn(temp.page, `d_${stamp}`, PASSWORD, "حذف‌شونده");
  await tid(temp.page, "account").click();
  await temp.page.getByLabel("رمز عبور برای تأیید").fill(PASSWORD);
  await button(temp.page, "حذف حساب من").click();
  await expect(temp.page).toHaveURL(/login/);
  await signIn(temp.page, `d_${stamp}`, PASSWORD).catch(() => undefined);
  await expect(temp.page.getByText("نادرست است")).toBeVisible();
  expect(errors).toEqual([]);
});
