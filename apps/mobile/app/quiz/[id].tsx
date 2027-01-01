import { faDate, faDigits, faNumber, latinDigits } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import type { QuizSummary } from "../../src/Activities";
import { api } from "../../src/api";
import { MathText } from "../../src/math/MathText";
import { RichInput } from "../../src/math/RichInput";
import { useTheme } from "../../src/theme";
import { QuizForm, type ExistingQuiz } from "../../src/forms";
import { useAction, useData } from "../../src/hooks";
import { Badge, Button, Card, confirmAction, Field, Row, Screen, State, T } from "../../src/ui";
import { useAttempt, type Answer, type Attempt } from "../../src/useAttempt";

type Detail = QuizSummary & { owner: boolean; attempts: Attempt[] };
const show = (q: Attempt["questions"][number], value: Answer | undefined) =>
  value === undefined || value === null || value === "" ? "—"
    : q.type === "choice" ? (q.options.find((o) => o.value === value)?.text ?? "—")
    : q.type === "boolean" ? (value ? "درست" : "غلط") : faDigits(String(value));

/** One radio-style answer; the label may contain formulas. */
function Option({ text, selected, onPress, font }: { font: string; text: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable testID={`option-${text}`} accessibilityRole="radio" aria-checked={selected} accessibilityState={{ checked: selected }}
      accessibilityLabel={`${text.replace(/\$/g, "")}${selected ? " (انتخاب‌شده)" : ""}`} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 4, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : "transparent" }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 2, borderColor: selected ? colors.primary : colors.muted }} />
      <View pointerEvents="none" style={{ flex: 1 }}><MathText font={font}>{text}</MathText></View>
    </Pressable>
  );
}

function Question({ q, index, value, onChange, font }: { font: string; q: Attempt["questions"][number]; index: number; value: Answer | undefined; onChange: (v: Answer) => void }) {
  const [text, setText] = useState(typeof value === "number" || typeof value === "string" ? String(value) : "");
  const options = q.type === "choice" ? q.options : q.type === "boolean" ? [{ value: true, text: "درست" }, { value: false, text: "غلط" }] : [];
  return (
    <Card testID={`question-${q.type}`}>
      <MathText font={font} prefix={`${faNumber(index + 1, 0)}. `}>{q.text}</MathText>
      <T variant="small" tone="muted">{`${faNumber(q.points)} نمره`}</T>
      {options.map((o) => <Option font={font} key={String(o.value)} text={o.text} selected={value === o.value} onPress={() => onChange(o.value)} />)}
      {q.type === "numeric" && <Field testID="numeric-answer" label="پاسخ عددی" ltr keyboardType="numeric" value={text} onChangeText={(v) => {
        setText(v);
        const n = Number(latinDigits(v));
        onChange(v.trim() && Number.isFinite(n) ? n : null);
      }} />}
      {q.type === "essay" && <RichInput font={font} testID="essay-answer" label="پاسخ تشریحی" value={text} onChangeText={(v) => { setText(v); onChange(v); }} maxLength={10000} />}
    </Card>
  );
}

/** All questions at once, or one at a time with a numbered navigator. */
function Paper({ questions, answers, onAnswer, font }: { font: string; questions: Attempt["questions"]; answers: Record<string, Answer>; onAnswer: (id: string, v: Answer) => void }) {
  const [current, setCurrent] = useState<number | null>(null);
  const done = (id: string) => answers[id] !== undefined && answers[id] !== null && answers[id] !== "";
  const shown = current === null ? questions.map((q, i) => ({ q, i })) : [{ q: questions[current]!, i: current }];
  return (
    <View style={{ gap: 16 }}>
      <Card testID="navigator">
        <T variant="small" tone="muted">{`پاسخ داده‌شده: ${faNumber(questions.filter((q) => done(q.id)).length, 0)} از ${faNumber(questions.length, 0)}`}</T>
        <Row>
          {questions.map((q, i) => (
            <Button key={q.id} small testID={`nav-${i + 1}`} kind={current === i || done(q.id) ? "primary" : "ghost"} title={faNumber(i + 1, 0)}
              label={`سؤال ${i + 1}${done(q.id) ? "، پاسخ داده شده" : "، بی‌پاسخ"}`} onPress={() => setCurrent(i)} />
          ))}
          <Button small kind="ghost" testID="view-mode" title={current === null ? "تک‌سؤالی" : "همه‌ی سؤال‌ها"} onPress={() => setCurrent(current === null ? 0 : null)} />
        </Row>
      </Card>
      {shown.map(({ q, i }) => <Question font={font} key={q.id} q={q} index={i} value={answers[q.id]} onChange={(v) => onAnswer(q.id, v)} />)}
      {current !== null && (
        <Row>
          <Button small kind="ghost" title="قبلی" disabled={current === 0} onPress={() => setCurrent(current - 1)} />
          <Button small title="بعدی" disabled={current === questions.length - 1} onPress={() => setCurrent(current + 1)} />
        </Row>
      )}
    </View>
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
          <MathText font={attempt.font} prefix={`${faNumber(i + 1, 0)}. `}>{q.text}</MathText>
          <MathText variant="small" tone="muted" prefix="پاسخ: ">{show(q, attempt.answers[q.id])}</MathText>
          {q.answer !== undefined && q.answer !== null && <MathText variant="small" tone="success" prefix="پاسخ صحیح: ">{show(q, q.answer)}</MathText>}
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
        <Paper font={quiz.font} questions={exam.attempt.questions} answers={exam.answers} onAnswer={exam.answer} />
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
          {!!a.feedback && <MathText font={quiz.font} prefix="بازخورد: ">{a.feedback}</MathText>}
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
