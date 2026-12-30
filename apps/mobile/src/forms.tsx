import { latinDigits, parseJalali, toJalaliInput } from "@danesh/shared";
import { useState } from "react";
import { api } from "./api";
import { FilePicker, type FileInfo } from "./files";
import { useAction } from "./hooks";
import { Button, Card, Field, Row, T } from "./ui";

/** Empty → null; anything unparsable is reported instead of silently ignored. */
function date(input: string): string | null {
  if (!input.trim()) return null;
  const value = parseJalali(input);
  if (!value) throw new Error("date");
  return value;
}
const DATE_HINT = "تاریخ شمسی، مثل ۱۴۰۵/۱۰/۲۰ ۲۳:۵۹ (اختیاری)";

export interface ExistingAssignment { id: string; topic_id: string; title: string; body: string; due_at: string | null; max_score: number; files: FileInfo[] }

export function AssignmentForm({ topicId, existing, onDone }: { topicId: string; existing?: ExistingAssignment; onDone: () => void }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [due, setDue] = useState(existing?.due_at ? toJalaliInput(existing.due_at) : "");
  const [score, setScore] = useState(String(existing?.max_score ?? 20));
  const [files, setFiles] = useState<FileInfo[]>(existing?.files ?? []);
  const [invalid, setInvalid] = useState<string | null>(null);
  const action = useAction();
  return (
    <Card>
      <T variant="heading">{existing ? "ویرایش تکلیف" : "تکلیف تازه"}</T>
      <Field testID="assignment-title" label="عنوان تکلیف" value={title} onChangeText={setTitle} />
      <Field testID="assignment-body" label="شرح" multiline value={body} onChangeText={setBody} />
      <Field label={`مهلت — ${DATE_HINT}`} ltr value={due} onChangeText={setDue} />
      <Field label="بیشینه‌ی نمره" ltr keyboardType="numeric" value={score} onChangeText={setScore} />
      <FilePicker files={files} onChange={setFiles} />
      {(invalid || action.error) && <T tone="danger">{invalid || action.error}</T>}
      <Button testID="assignment-create" title={existing ? "ذخیره‌ی تغییرات" : "ساخت تکلیف"} disabled={!title.trim()} onPress={() => {
        let due_at: string | null;
        try {
          due_at = date(due);
        } catch {
          return setInvalid("تاریخ مهلت نامعتبر است");
        }
        setInvalid(null);
        return action.run(async () => {
          const payload = { title, body, due_at, max_score: Number(latinDigits(score)), file_ids: files.map((f) => f.id) };
          if (existing) await api.request(`/assignments/${existing.id}`, "PUT", payload);
          else {
            await api.request(`/topics/${topicId}/assignments`, "POST", payload);
            setTitle(""); setBody(""); setFiles([]);
          }
          onDone();
        });
      }} />
    </Card>
  );
}

type Draft = { type: "choice" | "boolean" | "numeric" | "essay"; text: string; options: string; answer: string; tolerance: string; points: string };
const blank = (type: Draft["type"]): Draft => ({ type, text: "", options: "", answer: type === "boolean" ? "true" : "1", tolerance: "0", points: "1" });
const KINDS = { choice: "چندگزینه‌ای", boolean: "درست/غلط", numeric: "عددی", essay: "تشریحی" } as const;

export interface ExistingQuiz {
  id: string; title: string; duration_minutes: number; max_attempts: number; shuffle: boolean; opens_at: string | null; closes_at: string | null;
  questions: { type: Draft["type"]; text: string; options: string[]; answer: boolean | number | null; tolerance: number; points: number }[];
}

const toDraft = (q: ExistingQuiz["questions"][number]): Draft => ({
  type: q.type, text: q.text, options: q.options.join("\n"), tolerance: String(q.tolerance), points: String(q.points),
  answer: q.type === "choice" ? String(Number(q.answer) + 1) : String(q.answer ?? ""),
});

export function QuizForm({ path, existing, onDone }: { path: string; existing?: ExistingQuiz; onDone: () => void }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [minutes, setMinutes] = useState(String(existing?.duration_minutes ?? 15));
  const [attempts, setAttempts] = useState(String(existing?.max_attempts ?? 1));
  const [opens, setOpens] = useState(existing?.opens_at ? toJalaliInput(existing.opens_at) : "");
  const [closes, setCloses] = useState(existing?.closes_at ? toJalaliInput(existing.closes_at) : "");
  const [shuffle, setShuffle] = useState(existing?.shuffle ?? true);
  const [questions, setQuestions] = useState<Draft[]>(existing?.questions.map(toDraft) ?? []);
  const [invalid, setInvalid] = useState<string | null>(null);
  const action = useAction();
  const patch = (i: number, change: Partial<Draft>) => setQuestions(questions.map((q, j) => (i === j ? { ...q, ...change } : q)));
  const number = (v: string) => Number(latinDigits(v));
  const save = (status: "draft" | "published") => {
    let opens_at: string | null, closes_at: string | null;
    try {
      opens_at = date(opens);
      closes_at = date(closes);
    } catch {
      return setInvalid("تاریخ نامعتبر است");
    }
    setInvalid(null);
    return action.run(async () => {
      await api.request(existing ? `/quizzes/${existing.id}` : path, existing ? "PUT" : "POST", {
        title, status, opens_at, closes_at, shuffle, duration_minutes: number(minutes), max_attempts: number(attempts),
        questions: questions.map((q) => {
          const options = q.type === "choice" ? q.options.split("\n").map((o) => o.trim()).filter(Boolean) : [];
          const answer = q.type === "choice" ? number(q.answer) - 1 : q.type === "boolean" ? q.answer === "true" : q.type === "numeric" ? number(q.answer) : null;
          return { type: q.type, text: q.text, options, answer, tolerance: number(q.tolerance), points: number(q.points) };
        }),
      });
      if (!existing) { setTitle(""); setQuestions([]); }
      onDone();
    });
  };
  return (
    <Card>
      <T variant="heading">{existing ? "ویرایش آزمون" : "آزمون تازه"}</T>
      <Field testID="quiz-title" label="عنوان آزمون" value={title} onChangeText={setTitle} />
      <Row>
        <Field label="مدت (دقیقه)" ltr keyboardType="numeric" value={minutes} onChangeText={setMinutes} />
        <Field label="دفعات مجاز" ltr keyboardType="numeric" value={attempts} onChangeText={setAttempts} />
      </Row>
      <Field label={`آغاز — ${DATE_HINT}`} ltr value={opens} onChangeText={setOpens} />
      <Field label={`پایان — ${DATE_HINT}`} ltr value={closes} onChangeText={setCloses} />
      <Button small kind="ghost" title={shuffle ? "ترتیب تصادفی: روشن" : "ترتیب تصادفی: خاموش"} onPress={() => setShuffle(!shuffle)} />
      {questions.map((q, i) => (
        <Card key={i}>
          <Row>
            <T>{KINDS[q.type]}</T>
            <Button small kind="danger" title="حذف سؤال" onPress={() => setQuestions(questions.filter((_, j) => j !== i))} />
          </Row>
          <Field testID={`q-text-${i}`} label="متن سؤال" multiline value={q.text} onChangeText={(text) => patch(i, { text })} />
          {q.type === "choice" && (
            <>
              <Field testID={`q-options-${i}`} label="گزینه‌ها (هر خط یک گزینه)" multiline value={q.options} onChangeText={(options) => patch(i, { options })} />
              <Field testID={`q-answer-${i}`} label="شماره‌ی گزینه‌ی صحیح" ltr value={q.answer} onChangeText={(answer) => patch(i, { answer })} />
            </>
          )}
          {q.type === "boolean" && <Button small kind="ghost" title={q.answer === "true" ? "پاسخ صحیح: درست" : "پاسخ صحیح: غلط"} onPress={() => patch(i, { answer: q.answer === "true" ? "false" : "true" })} />}
          {q.type === "numeric" && (
            <Row>
              <Field testID={`q-answer-${i}`} label="پاسخ صحیح" ltr value={q.answer} onChangeText={(answer) => patch(i, { answer })} />
              <Field label="خطای مجاز" ltr value={q.tolerance} onChangeText={(tolerance) => patch(i, { tolerance })} />
            </Row>
          )}
          <Field label="نمره" ltr value={q.points} onChangeText={(points) => patch(i, { points })} />
        </Card>
      ))}
      <Row>
        {(Object.keys(KINDS) as Draft["type"][]).map((type) => (
          <Button key={type} small kind="ghost" testID={`add-${type}`} title={`+ ${KINDS[type]}`} onPress={() => setQuestions([...questions, blank(type)])} />
        ))}
      </Row>
      {(invalid || action.error) && <T tone="danger">{invalid || action.error}</T>}
      <Row>
        <Button testID="quiz-publish" title={existing ? "ذخیره و انتشار" : "ساخت و انتشار"} disabled={!title.trim() || !questions.length} onPress={() => save("published")} />
        <Button kind="ghost" title="ذخیره‌ی پیش‌نویس" disabled={!title.trim() || !questions.length} onPress={() => save("draft")} />
      </Row>
    </Card>
  );
}
