import { faNumber, latinDigits, parseJalali, toJalaliInput } from "@danesh/shared";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { api } from "./api";
import { useAction, useData } from "./hooks";
import { MathText } from "./math/MathText";
import { RichInput } from "./math/RichInput";
import { FontPicker } from "./FontPicker";
import { useTheme } from "./theme";
import { Badge, Button, Card, Field, Row, State, T } from "./ui";

type Kind = "choice" | "boolean" | "numeric" | "essay";
type Difficulty = "easy" | "medium" | "hard";
interface Question { type: Kind; text: string; options: string[]; answer: boolean | number | null; tolerance: number; points: number }
interface Draft { key: number; open: boolean; type: Kind; text: string; options: string[]; correct: number; truth: boolean; answer: string; tolerance: string; points: string }
interface BankItem { id: string; tag: string; difficulty: Difficulty; question: Question }

export interface ExistingQuiz {
  font?: string;
  id: string; title: string; duration_minutes: number; max_attempts: number; shuffle: boolean; opens_at: string | null; closes_at: string | null;
  questions: Question[];
}

const KINDS: Record<Kind, string> = { choice: "چندگزینه‌ای", boolean: "درست/غلط", numeric: "عددی", essay: "تشریحی" };
const LEVELS: Record<Difficulty, string> = { easy: "آسان", medium: "متوسط", hard: "دشوار" };
const LETTERS = ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸"];
const DATE_HINT = "تاریخ شمسی، مثل ۱۴۰۵/۱۰/۲۰ ۲۳:۵۹ (اختیاری)";

let counter = 0;
const blank = (type: Kind): Draft => ({ key: ++counter, open: true, type, text: "", options: type === "choice" ? ["", "", "", ""] : [], correct: 0, truth: true, answer: "", tolerance: "0", points: "1" });
const toDraft = (q: Question): Draft => ({
  ...blank(q.type), open: false, text: q.text, options: [...q.options], correct: q.type === "choice" ? Number(q.answer) : 0,
  truth: q.answer !== false, answer: q.type === "numeric" ? String(q.answer) : "", tolerance: String(q.tolerance), points: String(q.points),
});
const number = (v: string) => (v.trim() ? Number(latinDigits(v)) : NaN);

/** The API form of a draft. Empty option rows are dropped and the correct index follows. */
function toQuestion(q: Draft): Question {
  const kept = q.options.map((text, i) => ({ text: text.trim(), i })).filter((o) => o.text);
  const answer = q.type === "choice" ? kept.findIndex((o) => o.i === q.correct) : q.type === "boolean" ? q.truth : q.type === "numeric" ? number(q.answer) : null;
  return { type: q.type, text: q.text.trim(), options: q.type === "choice" ? kept.map((o) => o.text) : [], answer, tolerance: number(q.tolerance) || 0, points: number(q.points) };
}

function problem(q: Draft): string | null {
  const data = toQuestion(q);
  if (!data.text) return "متن سؤال خالی است";
  if (q.type === "choice" && data.options.length < 2) return "دست‌کم دو گزینه لازم است";
  if (q.type === "choice" && (data.answer as number) < 0) return "گزینه‌ی صحیح را انتخاب کنید";
  if (q.type === "numeric" && !Number.isFinite(data.answer)) return "پاسخ عددی نامعتبر است";
  if (!(data.points > 0 && data.points <= 100)) return "نمره باید بین ۰ و ۱۰۰ باشد";
  return null;
}

/** Read-only view of a question, as it appears on the exam paper. */
export function QuestionPreview({ q, index, showAnswer, font }: { q: Question; index: number; showAnswer?: boolean; font?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <MathText font={font} prefix={`${faNumber(index + 1, 0)}. `}>{q.text || "—"}</MathText>
      {q.type === "choice" && q.options.map((option, i) => (
        <View key={i} style={{ borderRadius: 12, borderWidth: 1, borderColor: showAnswer && q.answer === i ? colors.success : colors.border, paddingHorizontal: 12, paddingVertical: 4 }}>
          <MathText font={font} variant="small" prefix={`${LETTERS[i]}) `}>{option}</MathText>
        </View>
      ))}
      {showAnswer && q.type === "boolean" && <T variant="small" tone="success">{`پاسخ صحیح: ${q.answer ? "درست" : "غلط"}`}</T>}
      {showAnswer && q.type === "numeric" && Number.isFinite(q.answer) && <T variant="small" tone="success">{`پاسخ صحیح: ${faNumber(q.answer as number, 4)}`}</T>}
    </View>
  );
}

/** The teacher's own reusable questions. */
function Bank({ onPick }: { onPick: (q: Question) => void }) {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState<Difficulty | "">("");
  const [added, setAdded] = useState<string[]>([]);
  const action = useAction();
  const { data, loading, error, reload } = useData<BankItem[]>(`/bank/questions?search=${encodeURIComponent(search)}${level ? `&difficulty=${level}` : ""}`);
  return (
    <Card testID="bank">
      <T variant="heading">بانک سؤال من</T>
      <Field testID="bank-search" label="جست‌وجو در متن و برچسب" value={search} onChangeText={setSearch} />
      <Row>
        {(["", "easy", "medium", "hard"] as const).map((l) => (
          <Button key={l || "all"} small kind={level === l ? "primary" : "ghost"} title={l ? LEVELS[l] : "همه"} onPress={() => setLevel(l)} />
        ))}
      </Row>
      <State loading={loading && !data} error={error || action.error} empty={data?.length === 0 ? "سؤالی در بانک پیدا نشد." : undefined} retry={reload} />
      {data?.map((item) => (
        <Card key={item.id} testID="bank-item">
          <Row>
            <Badge text={KINDS[item.question.type]} tone="primary" />
            <Badge text={LEVELS[item.difficulty]} tone={item.difficulty === "hard" ? "danger" : item.difficulty === "easy" ? "success" : "warn"} />
            {!!item.tag && <Badge text={item.tag} />}
          </Row>
          <QuestionPreview q={item.question} index={0} showAnswer />
          <Row>
            <Button small testID="bank-add" icon="add" title={added.includes(item.id) ? "افزوده شد" : "افزودن به آزمون"} disabled={added.includes(item.id)}
              onPress={() => { onPick(item.question); setAdded([...added, item.id]); }} />
            <Button small kind="danger" title="حذف از بانک" onPress={() => action.run(async () => { await api.request(`/bank/questions/${item.id}`, "DELETE"); await reload(); })} />
          </Row>
        </Card>
      ))}
    </Card>
  );
}

function SaveToBank({ draft }: { draft: Draft }) {
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState("");
  const [saved, setSaved] = useState(false);
  const action = useAction();
  if (!open) return <Button small kind="ghost" testID="bank-open-save" icon="bookmark-outline" title={saved ? "در بانک ذخیره شد" : "ذخیره در بانک"} disabled={saved || !!problem(draft)} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 8, alignSelf: "stretch" }}>
      <Field testID="bank-tag" label="برچسب (مثلاً فصل یا مبحث)" value={tag} onChangeText={setTag} maxLength={60} />
      {action.error && <T tone="danger">{action.error}</T>}
      <Row>
        <T variant="small">سطح دشواری:</T>
        {(Object.keys(LEVELS) as Difficulty[]).map((difficulty) => (
          <Button key={difficulty} small kind="ghost" testID={`bank-save-${difficulty}`} title={LEVELS[difficulty]} onPress={async () => {
            if (await action.run(() => api.request("/bank/questions", "POST", { tag, difficulty, question: toQuestion(draft) }))) {
              setSaved(true);
              setOpen(false);
            }
          }} />
        ))}
      </Row>
    </View>
  );
}

function Editor({ q, i, patch, font }: { q: Draft; i: number; font: string; patch: (change: Partial<Draft>) => void }) {
  const { colors } = useTheme();
  const option = (k: number, text: string) => patch({ options: q.options.map((o, j) => (j === k ? text : o)) });
  return (
    <View style={{ gap: 12 }}>
      <RichInput font={font} testID={`q-text-${i}`} label="متن سؤال" value={q.text} onChangeText={(text) => patch({ text })} maxLength={4000} />
      {q.type === "choice" && (
        <>
          <T variant="small" tone="muted">گزینه‌ها — دایره‌ی کنار گزینه‌ی صحیح را بزنید</T>
          {q.options.map((text, k) => (
            <View key={k} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
              <Pressable testID={`q-correct-${i}-${k}`} accessibilityRole="radio" accessibilityState={{ checked: q.correct === k }} aria-checked={q.correct === k}
                accessibilityLabel={`گزینه‌ی ${k + 1} صحیح است`} onPress={() => patch({ correct: k })}
                style={{ width: 44, height: 44, marginTop: 24, borderRadius: 22, borderWidth: 2, alignItems: "center", justifyContent: "center", borderColor: q.correct === k ? colors.success : colors.border, backgroundColor: q.correct === k ? colors.successSoft : "transparent" }}>
                <T tone={q.correct === k ? "success" : "muted"}>{q.correct === k ? "✓" : LETTERS[k]!}</T>
              </Pressable>
              <RichInput font={font} compact testID={`q-option-${i}-${k}`} label={`گزینه‌ی ${LETTERS[k]}`} value={text} onChangeText={(v) => option(k, v)} maxLength={600} />
              {q.options.length > 2 && (
                <Button small kind="danger" title="" icon="close" label={`حذف گزینه‌ی ${k + 1}`} onPress={() => patch({
                  options: q.options.filter((_, j) => j !== k), correct: q.correct === k ? 0 : q.correct > k ? q.correct - 1 : q.correct,
                })} />
              )}
            </View>
          ))}
          {q.options.length < 8 && <Button small kind="ghost" icon="add" title="گزینه‌ی تازه" onPress={() => patch({ options: [...q.options, ""] })} />}
        </>
      )}
      {q.type === "boolean" && (
        <Row>
          <T variant="small">پاسخ صحیح:</T>
          <Button small testID={`q-true-${i}`} kind={q.truth ? "primary" : "ghost"} title="درست" onPress={() => patch({ truth: true })} />
          <Button small testID={`q-false-${i}`} kind={q.truth ? "ghost" : "primary"} title="غلط" onPress={() => patch({ truth: false })} />
        </Row>
      )}
      {q.type === "numeric" && (
        <Row>
          <Field testID={`q-answer-${i}`} label="پاسخ صحیح" ltr value={q.answer} onChangeText={(answer) => patch({ answer })} />
          <Field label="خطای مجاز" ltr value={q.tolerance} onChangeText={(tolerance) => patch({ tolerance })} />
        </Row>
      )}
      <Field testID={`q-points-${i}`} label="نمره" ltr keyboardType="numeric" value={q.points} onChangeText={(points) => patch({ points })} />
    </View>
  );
}

export function QuizForm({ path, existing, onDone }: { path: string; existing?: ExistingQuiz; onDone: () => void }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [minutes, setMinutes] = useState(String(existing?.duration_minutes ?? 15));
  const [attempts, setAttempts] = useState(String(existing?.max_attempts ?? 1));
  const [opens, setOpens] = useState(existing?.opens_at ? toJalaliInput(existing.opens_at) : "");
  const [closes, setCloses] = useState(existing?.closes_at ? toJalaliInput(existing.closes_at) : "");
  const [shuffle, setShuffle] = useState(existing?.shuffle ?? true);
  const [questions, setQuestions] = useState<Draft[]>(() => existing?.questions.map(toDraft) ?? []);
  const [font, setFont] = useState(existing?.font ?? "vazirmatn");
  const [paper, setPaper] = useState(false);
  const [bank, setBank] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);
  const action = useAction();

  const patch = (key: number, change: Partial<Draft>) => setQuestions((all) => all.map((q) => (q.key === key ? { ...q, ...change } : q)));
  const move = (i: number, by: number) => setQuestions((all) => {
    const next = [...all];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    return next;
  });
  const total = questions.reduce((sum, q) => sum + (number(q.points) || 0), 0);

  const save = (status: "draft" | "published") => {
    const bad = questions.findIndex((q) => problem(q));
    if (bad >= 0) {
      patch(questions[bad]!.key, { open: true });
      return setInvalid(`سؤال ${faNumber(bad + 1, 0)}: ${problem(questions[bad]!)}`);
    }
    const date = (input: string) => {
      if (!input.trim()) return null;
      const value = parseJalali(input);
      if (!value) throw new Error("date");
      return value;
    };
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
        title, status, font, opens_at, closes_at, shuffle, duration_minutes: number(minutes), max_attempts: number(attempts),
        questions: questions.map(toQuestion),
      });
      if (!existing) { setTitle(""); setQuestions([]); }
      onDone();
    });
  };

  return (
    <Card testID="quiz-builder">
      <T variant="heading">{existing ? "ویرایش آزمون" : "آزمون تازه"}</T>
      <Field testID="quiz-title" label="عنوان آزمون" value={title} onChangeText={setTitle} />
      <FontPicker value={font} onChange={setFont} />
      <Row>
        <Field label="مدت (دقیقه)" ltr keyboardType="numeric" value={minutes} onChangeText={setMinutes} />
        <Field label="دفعات مجاز" ltr keyboardType="numeric" value={attempts} onChangeText={setAttempts} />
      </Row>
      <Field label={`آغاز — ${DATE_HINT}`} ltr value={opens} onChangeText={setOpens} />
      <Field label={`پایان — ${DATE_HINT}`} ltr value={closes} onChangeText={setCloses} />
      <Button small kind="ghost" icon="shuffle" title={shuffle ? "ترتیب تصادفی: روشن" : "ترتیب تصادفی: خاموش"} onPress={() => setShuffle(!shuffle)} />

      <Row>
        <Badge tone="primary" icon="list" text={`${faNumber(questions.length, 0)} سؤال`} />
        <Badge tone="success" icon="ribbon-outline" text={`بارم کل ${faNumber(total)}`} />
        <Button small kind="ghost" testID="quiz-paper" icon="eye-outline" title={paper ? "بازگشت به ویرایش" : "نمایش برگه‌ی آزمون"} disabled={!questions.length} onPress={() => setPaper(!paper)} />
        <Button small kind="ghost" testID="bank-toggle" icon="library-outline" title={bank ? "بستن بانک سؤال" : "افزودن از بانک سؤال"} onPress={() => setBank(!bank)} />
      </Row>
      {bank && <Bank onPick={(q) => setQuestions((all) => [...all, toDraft(q)])} />}

      {paper ? (
        <View testID="paper" style={{ gap: 16 }}>
          {questions.map((q, i) => <QuestionPreview font={font} key={q.key} q={toQuestion(q)} index={i} showAnswer />)}
        </View>
      ) : questions.map((q, i) => (
        <Card key={q.key} testID="question-card">
          <Row style={{ justifyContent: "space-between" }}>
            <Row>
              <Badge text={`سؤال ${faNumber(i + 1, 0)}`} tone="primary" />
              <Badge text={KINDS[q.type]} />
              {!q.open && !!problem(q) && <Badge text="ناقص" tone="danger" />}
            </Row>
            <Row>
              <Button small kind="ghost" title="" icon="arrow-up" label={`انتقال سؤال ${i + 1} به بالا`} disabled={i === 0} onPress={() => move(i, -1)} />
              <Button small kind="ghost" title="" icon="arrow-down" label={`انتقال سؤال ${i + 1} به پایین`} disabled={i === questions.length - 1} onPress={() => move(i, 1)} />
              <Button small kind="ghost" title="" icon="copy-outline" testID={`q-copy-${i}`} label={`تکرار سؤال ${i + 1}`} onPress={() => setQuestions((all) => [...all.slice(0, i + 1), { ...q, key: ++counter, options: [...q.options] }, ...all.slice(i + 1)])} />
              <Button small kind="danger" title="" icon="trash-outline" label="حذف سؤال" onPress={() => setQuestions((all) => all.filter((x) => x.key !== q.key))} />
              <Button small kind="ghost" testID={`q-toggle-${i}`} title={q.open ? "بستن" : "ویرایش"} onPress={() => patch(q.key, { open: !q.open })} />
            </Row>
          </Row>
          {q.open ? <Editor font={font} q={q} i={i} patch={(change) => patch(q.key, change)} /> : <QuestionPreview font={font} q={toQuestion(q)} index={i} showAnswer />}
          <SaveToBank draft={q} />
        </Card>
      ))}

      {!paper && (
        <Row>
          {(Object.keys(KINDS) as Kind[]).map((type) => (
            <Button key={type} small kind="ghost" testID={`add-${type}`} icon="add" title={KINDS[type]} onPress={() => setQuestions((all) => [...all, blank(type)])} />
          ))}
        </Row>
      )}
      {(invalid || action.error) && <T tone="danger" accessibilityLiveRegion="polite">{invalid || action.error}</T>}
      <Row>
        <Button testID="quiz-publish" title={existing ? "ذخیره و انتشار" : "ساخت و انتشار"} disabled={!title.trim() || !questions.length} onPress={() => save("published")} />
        <Button kind="ghost" testID="quiz-draft" title="ذخیره‌ی پیش‌نویس" disabled={!title.trim() || !questions.length} onPress={() => save("draft")} />
      </Row>
    </Card>
  );
}
