/** Assignment → feedback → quiz (with a real network outage) → chat. */
import { expect, test, type Browser, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const tid = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true }).last();

async function login(browser: Browser, username: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await tid(page, "username").fill(username);
  await tid(page, "password").fill(process.env.SEED_PASSWORD!);
  await tid(page, "submit").click();
  await expect(page).not.toHaveURL(/login/);
  return { context, page, errors };
}

async function openTopic(page: Page) {
  await page.getByText("علوم و ریاضی نمونه").last().click();
  await tid(page, "topic-حرکت پرتابی").click();
  // the course outline opens the studio for the teacher and the section page for students
  await expect(page).toHaveURL(/\/(studio|topic)\//);
  if (page.url().includes("/studio/")) await page.goto(page.url().replace("/studio/", "/topic/"));
  await expect(tid(page, "lab")).toBeVisible();
}

test("assignment, quiz with offline recovery, and private chat", async ({ browser }) => {
  const teacher = await login(browser, "teacher_demo");
  const t = teacher.page;
  await openTopic(t);
  const topicUrl = t.url();
  await tid(t, "edit-topic").click();
  await tid(t, "add-assignment").click();
  await tid(t, "assignment-title").fill(`گزارش ${stamp}`);
  await tid(t, "assignment-body").fill("نتیجه‌ی آزمایش را بنویسید.");
  await tid(t, "assignment-create").click();
  await expect(t.getByText(`گزارش ${stamp}`).last()).toBeVisible();
  await tid(t, "add-quiz").click();

  await tid(t, "quiz-title").fill(`آزمونک ${stamp}`);
  await tid(t, "add-choice").click();
  await tid(t, "q-text-0").fill("بیشترین برد در کدام زاویه است؟");
  await tid(t, "q-option-0-0").fill("۳۰");
  await tid(t, "q-option-0-1").fill("۴۵");
  await tid(t, "q-correct-0-1").click();
  await tid(t, "add-numeric").click();
  await tid(t, "q-text-1").fill("g چند است؟");
  await tid(t, "q-answer-1").fill("9.8");
  await tid(t, "add-essay").click();
  await tid(t, "q-text-2").fill("چرا مسیر سهمی است؟");
  await tid(t, "quiz-publish").click();
  await expect(tid(t, `quiz-آزمونک ${stamp}`)).toBeVisible();

  const student = await login(browser, "student_demo");
  const s = student.page;
  await openTopic(s);
  const studentTopic = s.url();
  await tid(s, `assignment-گزارش ${stamp}`).click();
  await tid(s, "answer").fill("برد در ۴۵ درجه بیشینه بود.");
  const chooser = s.waitForEvent("filechooser");
  await tid(s, "attach").click();
  await (await chooser).setFiles({
    name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("measurements: 33.06 m"),
  });
  await expect(s.getByText("note.txt").last()).toBeVisible();
  await tid(s, "send-answer").click();
  await expect(tid(s, "submission")).toContainText("ارسال‌شده");
  const assignmentUrl = s.url();

  await t.goto(assignmentUrl);
  await tid(t, "grade-feedback").fill("واحد را هم بنویس.");
  await tid(t, "grade-revision").click();
  await expect(tid(t, "submission")).toContainText("نیاز به اصلاح");
  await s.goto(assignmentUrl);
  await tid(s, "answer").fill("برد ۳۳ متر بود.");
  await tid(s, "send-answer").click();
  await expect(s.getByTestId("submission").filter({ visible: true })).toHaveCount(2);
  await t.goto(assignmentUrl);
  await t.getByTestId("grade-score").first().fill("۱۸");
  await t.getByTestId("grade-save").first().click();
  await expect(t.getByText("نمره: ۱۸ از ۲۰").last()).toBeVisible();
  await s.goto(assignmentUrl);
  await expect(s.getByText("نمره: ۱۸ از ۲۰").last()).toBeVisible();

  await s.goto(studentTopic);
  await tid(s, `quiz-آزمونک ${stamp}`).click();
  const quizUrl = s.url();
  await tid(s, "start-quiz").click();
  await expect(tid(s, "timer")).toBeVisible();
  await tid(s, "option-۴۵").click();
  await expect(tid(s, "sync")).toHaveText("ذخیره شد");
  // lose the connection, keep answering, reconnect
  await student.context.setOffline(true);
  await tid(s, "numeric-answer").fill("۹٫۸");
  await expect(tid(s, "sync")).toContainText("آفلاین");
  await tid(s, "essay-answer").fill("چون شتاب ثابت است.");
  await student.context.setOffline(false);
  await expect(tid(s, "sync")).toHaveText("ذخیره شد");
  // chat is locked while the exam runs
  const second = await student.context.newPage();
  await second.goto("/inbox");
  await expect(second.getByText("هنگام آزمون گفت‌وگو غیرفعال است")).toBeVisible();
  await second.close();
  // reload resumes the same attempt with the saved answers
  await s.reload();
  await tid(s, "start-quiz").click();
  await expect(tid(s, "essay-answer")).toHaveText("چون شتاب ثابت است.");
  await s.screenshot({ path: "e2e/results/08-quiz.png" });
  await tid(s, "finish-quiz").click();
  await expect(tid(s, "score")).toContainText("۲ از ۳");

  await t.goto(quizUrl);
  await tid(t, "essay-score").fill("1");
  await tid(t, "quiz-grade").click();
  await expect(tid(t, "score")).toContainText("۳ از ۳");

  await s.goto(studentTopic);
  await tid(s, "ask-subject").fill(`سؤال ${stamp}`);
  await tid(s, "ask-text").fill("چرا در ۶۰ درجه برد کم می‌شود؟");
  await tid(s, "ask-send").click();
  await expect(tid(s, "message")).toContainText("ارسال شد");
  await t.goto("/inbox");
  await tid(t, "filter-unread").click();
  await tid(t, `thread-سؤال ${stamp}`).click();
  await expect(tid(s, "message")).toContainText("خوانده شد"); // pushed over WebSocket, no reload
  await tid(t, "message-input").fill("چون سرعت افقی کمتر است.");
  await tid(t, "send-message").click();
  await expect(s.getByText("چون سرعت افقی کمتر است.").last()).toBeVisible();
  await s.screenshot({ path: "e2e/results/09-chat.png" });
  await s.goto("/notifications");
  await expect(s.getByText("پیام تازه از معلم نمونه").first()).toBeVisible();
  await s.screenshot({ path: "e2e/results/10-notifications.png" });

  await t.goto(topicUrl);
  expect([...teacher.errors, ...student.errors]).toEqual([]);
});
