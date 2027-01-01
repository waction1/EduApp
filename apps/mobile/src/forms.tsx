import { latinDigits, parseJalali, toJalaliInput } from "@danesh/shared";
import { useState } from "react";
import { api } from "./api";
import { RichInput } from "./math/RichInput";
import { FilePicker, type FileInfo } from "./files";
import { useAction } from "./hooks";
import { FontPicker } from "./FontPicker";
import { Button, Card, Field, T } from "./ui";

export { QuizForm, type ExistingQuiz } from "./QuizBuilder";

/** Empty → null; anything unparsable is reported instead of silently ignored. */
function date(input: string): string | null {
  if (!input.trim()) return null;
  const value = parseJalali(input);
  if (!value) throw new Error("date");
  return value;
}
const DATE_HINT = "تاریخ شمسی، مثل ۱۴۰۵/۱۰/۲۰ ۲۳:۵۹ (اختیاری)";

export interface ExistingAssignment { id: string; topic_id: string; title: string; body: string; due_at: string | null; max_score: number; font?: string; files: FileInfo[] }

export function AssignmentForm({ topicId, existing, onDone }: { topicId: string; existing?: ExistingAssignment; onDone: () => void }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [due, setDue] = useState(existing?.due_at ? toJalaliInput(existing.due_at) : "");
  const [score, setScore] = useState(String(existing?.max_score ?? 20));
  const [files, setFiles] = useState<FileInfo[]>(existing?.files ?? []);
  const [font, setFont] = useState(existing?.font ?? "vazirmatn");
  const [invalid, setInvalid] = useState<string | null>(null);
  const action = useAction();
  return (
    <Card>
      <T variant="heading">{existing ? "ویرایش تکلیف" : "تکلیف تازه"}</T>
      <Field testID="assignment-title" label="عنوان تکلیف" value={title} onChangeText={setTitle} />
      <FontPicker value={font} onChange={setFont} />
      <RichInput font={font} testID="assignment-body" label="شرح" value={body} onChangeText={setBody} maxLength={10000} />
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
          const payload = { title, body, due_at, max_score: Number(latinDigits(score)), font, file_ids: files.map((f) => f.id) };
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
