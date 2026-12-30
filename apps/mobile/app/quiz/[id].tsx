import { faDate, faDigits, faNumber, latinDigits } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { QuizSummary } from "../../src/Activities";
import { api } from "../../src/api";
import { QuizForm, type ExistingQuiz } from "../../src/forms";
import { useAction, useData } from "../../src/hooks";
import { Badge, Button, Card, confirmAction, Field, Row, Screen, State, T } from "../../src/ui";
import { useAttempt, type Answer, type Attempt } from "../../src/useAttempt";

type Detail = QuizSummary & { owner: boolean; attempts: Attempt[] };
const show = (q: Attempt["questions"][number], value: Answer | undefined) =>
  value === undefined || value === null || value === "" ? "—"
    : q.type === "choice" ? (q.options.find((o) => o.value === value)?.text ?? "—")
    : q.type === "boolean" ? (value ? "درست" : "غلط") : faDigits(String(value));

function Question({ q, index, value, onChange }: { q: Attempt["questions"][number]; index: number; value: Answer | undefined; onChange: (v: Answer) => void }) {
  const [text, setText] = useState(typeof value === "number" || typeof value === "string" ? String(value) : "");
  const options = q.type === "choice" ? q.options : q.type === "boolean" ? [{ value: true, text: "درست" }, { value: false, text: "غلط" }] : [];
  return (
    <Card testID={`question-${q.type}`}>
      <T>{`${faNumber(index + 1, 0)}. ${q.text}`}</T>
      <T variant="small" tone="muted">{`${faNumber(q.points)} نمره`}</T>
      {options.map((o) => (
        <Button key={String(o.value)} small testID={`option-${o.text}`} kind={value === o.value ? "primary" : "ghost"} title={o.text}
          label={`${o.text}${value === o.value ? " (انتخاب‌شده)" : ""}`} onPress={() => onChange(o.value)} />
      ))}
      {q.type === "numeric" && <Field testID="numeric-answer" label="پاسخ عددی" ltr keyboardType="numeric" value={text} onChangeText={(v) => {
        setText(v);
        const n = Number(latinDigits(v));
        onChange(v.trim() && Number.isFinite(n) ? n : null);
      }} />}
      {q.type === "essay" && <Field testID="essay-answer" label="پاسخ تشریحی" multiline value={text} onChangeText={(v) => { setText(v); onChange(v); }} style={{ minHeight: 100 }} />}
    </Card>
  );
}

function Result({ id, teacher, reload }: { id: string | Attempt; teacher?: boolean; reload: () => Promise<void> }) {
  const [attempt, setAttempt] = useState<Attempt | null>(typeof id === "string" ? null : id);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState(typeof id === "string" ? "" : id.feedback);
  const action = useAction();
  if (!attempt) {
    return <Button small kind="ghost" title="دیدن برگه" onPress={() => action.run(async () => setAttempt(await api.request<Attempt>(`/attempts/${id as string}`)))} />;
  }
  return (
    <View style={{ gap: 8 }}>
      {attempt.questions.map((q, i) => (
        <View key={q.id}>
          <T>{`${faNumber(i + 1, 0)}. ${q.text}`}</T>
          <T variant="small" tone="muted">{`پاسخ: ${show(q, attempt.answers[q.id])}`}</T>
          {q.answer !== undefined && q.answer !== null && <T variant="small" tone="success">{`پاسخ صحیح: ${show(q, q.answer)}`}</T>}
          {teacher && q.type === "essay" && attempt.status !== "in_progress" && (
            <Field testID="essay-score" label={`نمره‌ی تشریحی (از ${faNumber(q.points)})`} ltr keyboardType="numeric"
              value={scores[q.id] ?? q.awarded?.toString() ?? ""} onChangeText={(v) => setScores({ ...scores, [q.id]: v })} />
          )}
        </View>
      ))}
      {teacher && attempt.status !== "in_progress" && (
        <>
          <Field testID="quiz-feedback" label="بازخورد" value={feedback} onChangeText={setFeedback} />
          <Button small testID="quiz-grade" title="ثبت تصحیح" onPress={() => action.run(async () => {
            await api.request(`/attempts/${attempt.id}/grade`, "POST", {
              feedback,
              scores: Object.fromEntries(Object.entries(scores).filter(([, v]) => v.trim()).map(([k, v]) => [k, Number(latinDigits(v))])),
            });
            await reload();
          })} />
        </>
      )}
      {action.error && <T tone="danger">{action.error}</T>}
    </View>
  );
}

function Body({ quiz, reload }: { quiz: Detail; reload: () => Promise<void> }) {
  const exam = useAttempt(quiz.id, () => void reload());
  const action = useAction();
  const [editing, setEditing] = useState(false);
  const info = (
    <Card>
      <T>{`${faNumber(quiz.question_count, 0)} سؤال — ${faNumber(quiz.duration_minutes, 0)} دقیقه — ${faNumber(quiz.points)} نمره — ${faNumber(quiz.max_attempts, 0)} بار مجاز`}</T>
      {!!quiz.opens_at && <T variant="small" tone="muted">{`آغاز: ${faDate(quiz.opens_at, true)}`}</T>}
      {!!quiz.closes_at && <T variant="small" tone="muted">{`پایان: ${faDate(quiz.closes_at, true)}`}</T>}
      <T variant="small" tone="muted">هنگام آزمون گفت‌وگو غیرفعال است. پاسخ صحیح تنها پس از پایان بازه‌ی برگزاری نمایش داده می‌شود.</T>
    </Card>
  );
  if (quiz.owner) {
    return (
      <>
        {info}
        {action.error && <T tone="danger">{action.error}</T>}
        <Button small testID="quiz-status" title={quiz.status === "published" ? "برگرداندن به پیش‌نویس" : "انتشار آزمون"} onPress={() => action.run(async () => {
          await api.request(`/quizzes/${quiz.id}`, "PATCH", { status: quiz.status === "published" ? "draft" : "published" });
          await reload();
        })} />
        {quiz.attempts.length === 0 && <Button small kind="ghost" testID="quiz-edit" title={editing ? "بستن ویرایش" : "ویرایش آزمون"} onPress={() => setEditing(!editing)} />}
        {editing && <QuizForm path="" existing={quiz as unknown as ExistingQuiz} onDone={() => { setEditing(false); void reload(); }} />}
        <Button small kind="danger" title="حذف آزمون" onPress={async () => {
          if (await confirmAction("آزمون و همه‌ی پاسخ‌ها حذف شود؟") && await action.run(() => api.request(`/quizzes/${quiz.id}`, "DELETE"))) router.back();
        }} />
        {quiz.attempts.length === 0 && <State empty="هنوز کسی شرکت نکرده است." />}
        {quiz.attempts.map((a) => (
          <Card key={a.id}>
            <Row>
              <T variant="heading">{a.student!}</T>
              <Badge text={a.status === "in_progress" ? "در حال آزمون" : a.status === "graded" ? "تصحیح‌شده" : "در انتظار تصحیح"} />
              {a.score !== null && <T testID="score">{`${faNumber(a.score)} از ${faNumber(a.max_score)}`}</T>}
            </Row>
            <Result id={a} teacher reload={reload} />
          </Card>
        ))}
      </>
    );
  }
  if (exam.attempt) {
    const clock = `${String(Math.floor(exam.left / 60)).padStart(2, "0")}:${String(exam.left % 60).padStart(2, "0")}`;
    return (
      <>
        <Card>
          <T variant="heading" testID="timer" style={{ writingDirection: "ltr" }}>{faDigits(clock)}</T>
          <T testID="sync" variant="small" tone={exam.sync === "offline" ? "danger" : "muted"} accessibilityLiveRegion="polite">
            {exam.sync === "offline" ? "آفلاین: پاسخ‌ها روی دستگاه نگه داشته می‌شوند" : exam.sync === "saving" ? "در حال ذخیره…" : "ذخیره شد"}
          </T>
        </Card>
        {exam.attempt.questions.map((q, i) => <Question key={q.id} q={q} index={i} value={exam.answers[q.id]} onChange={(v) => exam.answer(q.id, v)} />)}
        {exam.error && <T tone="danger">{exam.error}</T>}
        <Button testID="finish-quiz" title="پایان و ارسال آزمون" onPress={exam.submit} />
      </>
    );
  }
  const running = quiz.attempts.some((a) => a.status === "in_progress");
  return (
    <>
      {info}
      {exam.error && <T tone="danger">{exam.error}</T>}
      {(running || quiz.attempts.length < quiz.max_attempts) && <Button testID="start-quiz" title={running ? "ادامه‌ی آزمون" : "شروع آزمون"} onPress={exam.start} />}
      {quiz.attempts.filter((a) => a.status !== "in_progress").map((a) => (
        <Card key={a.id}>
          <T testID="score">{`تلاش ${faNumber(a.number, 0)}: ${faNumber(a.score ?? 0)} از ${faNumber(quiz.points)}${a.status === "submitted" ? " (بخش تشریحی در انتظار تصحیح)" : ""}`}</T>
          {!!a.feedback && <T>{`بازخورد: ${a.feedback}`}</T>}
          <Result id={a.id} reload={reload} />
        </Card>
      ))}
    </>
  );
}

export default function QuizPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useData<Detail>(`/quizzes/${id}`, true);
  return (
    <Screen title={data?.title ?? "آزمون"} back>
      {data ? <Body quiz={data} reload={reload} /> : <State loading={loading} error={error} retry={reload} />}
    </Screen>
  );
}
