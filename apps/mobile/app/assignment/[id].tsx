import { faDate, faNumber, latinDigits, type Topic } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { Assignment } from "../../src/Activities";
import { api } from "../../src/api";
import { Attachments, FilePicker, type FileInfo } from "../../src/files";
import { AssignmentForm } from "../../src/forms";
import { useAction, useData } from "../../src/hooks";
import { Lesson } from "../../src/Lesson";
import { MathText } from "../../src/math/MathText";
import { RichInput } from "../../src/math/RichInput";
import { SceneLab, type LabSnapshot } from "../../src/SceneLab";
import { Badge, Button, Card, confirmAction, Field, Row, Screen, State, T } from "../../src/ui";

interface Submission {
  id: string; version: number; text: string; files: FileInfo[]; lab_state: LabSnapshot | null; status: "submitted" | "graded" | "revision";
  score: number | null; feedback: string; created_at: string; student?: string;
}
type Detail = Assignment & { font: string; owner: boolean; files: FileInfo[]; submissions: Submission[]; can_submit?: boolean };
const STATUS = { submitted: "ارسال‌شده", graded: "نمره‌داده‌شده", revision: "نیاز به اصلاح" };

/** The lab this assignment refers to: the closest one before it in the section's sequence. */
function labScene(topic: Topic | null, assignmentId: string) {
  const items = topic?.items ?? [];
  const at = items.findIndex((i) => i.assignment?.id === assignmentId);
  const before = items.slice(0, Math.max(at, 0)).reverse().find((i) => i.scene);
  return (before ?? items.find((i) => i.scene))?.scene ?? null;
}

function Version({ item, detail, topic, reload }: { item: Submission; detail: Detail; topic: Topic | null; reload: () => Promise<void> }) {
  const [score, setScore] = useState(item.score?.toString() ?? "");
  const [feedback, setFeedback] = useState(item.feedback);
  const [lab, setLab] = useState(false);
  const action = useAction();
  const grade = (body: object) => action.run(async () => { await api.request(`/submissions/${item.id}/grade`, "POST", body); await reload(); });
  return (
    <Card testID="submission">
      <Row>
        <T variant="heading">{item.student ?? "پاسخ شما"}</T>
        <T variant="small" tone="muted">{`نسخه ${faNumber(item.version, 0)} — ${faDate(item.created_at, true)}`}</T>
        <Badge text={STATUS[item.status]} tone={item.status === "graded" ? "success" : item.status === "revision" ? "danger" : "primary"} />
      </Row>
      {!!item.text && <MathText font={detail.font}>{item.text}</MathText>}
      <Attachments files={item.files} />
      {item.lab_state && labScene(topic, detail.id) && (
        <>
          <Button small kind="ghost" title={lab ? "بستن آزمایشگاه" : "دیدن کار آزمایشگاه"} onPress={() => setLab(!lab)} />
          {lab && <SceneLab scene={labScene(topic, detail.id)!} initial={item.lab_state} />}
        </>
      )}
      {item.score !== null && <T testID="score" tone="success">{`نمره: ${faNumber(item.score)} از ${faNumber(detail.max_score)}`}</T>}
      {!detail.owner && !!item.feedback && <MathText testID="feedback" font={detail.font} prefix="بازخورد: ">{item.feedback}</MathText>}
      {detail.owner && (
        <View style={{ gap: 8 }}>
          {action.error && <T tone="danger">{action.error}</T>}
          <Field testID="grade-score" label={`نمره (از ${faNumber(detail.max_score)})`} ltr keyboardType="numeric" value={score} onChangeText={setScore} />
          <RichInput font={detail.font} testID="grade-feedback" label="بازخورد" value={feedback} onChangeText={setFeedback} maxLength={4000} />
          <Row>
            <Button small testID="grade-save" title="ثبت نمره" disabled={!score.trim()} onPress={() => grade({ score: Number(latinDigits(score)), feedback })} />
            <Button small kind="ghost" testID="grade-revision" title="درخواست اصلاح" onPress={() => grade({ request_revision: true, feedback })} />
          </Row>
        </View>
      )}
    </Card>
  );
}

function SubmitForm({ detail, topic, reload }: { detail: Detail; topic: Topic | null; reload: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [useLab, setUseLab] = useState(false);
  const [lab, setLab] = useState<LabSnapshot>({});
  const action = useAction();
  return (
    <Card>
      <T variant="heading">ارسال پاسخ</T>
      <RichInput font={detail.font} testID="answer" label="پاسخ متنی" value={text} onChangeText={setText} maxLength={10000} />
      <FilePicker files={files} onChange={setFiles} />
      {labScene(topic, detail.id) && <Button small kind="ghost" title={useLab ? "حذف کار آزمایشگاه از پاسخ" : "پاسخ با کار در آزمایشگاه"} onPress={() => setUseLab(!useLab)} />}
      {useLab && labScene(topic, detail.id) && <SceneLab scene={labScene(topic, detail.id)!} onState={setLab} />}
      {action.error && <T tone="danger">{action.error}</T>}
      <Button testID="send-answer" title="ارسال" disabled={!text.trim() && !files.length && !useLab} onPress={() => action.run(async () => {
        await api.request(`/assignments/${detail.id}/submissions`, "POST", { text, file_ids: files.map((f) => f.id), lab_state: useLab ? lab : null });
        setText("");
        setFiles([]);
        await reload();
      })} />
    </Card>
  );
}

function Body({ detail, reload }: { detail: Detail; reload: () => Promise<void> }) {
  const topic = useData<Topic>(`/topics/${detail.topic_id}`);
  const action = useAction();
  const [editing, setEditing] = useState(false);
  return (
    <>
      <Card>
        {!!detail.body && <Lesson body={detail.body} font={detail.font} />}
        <Attachments files={detail.files} />
        <T variant="small" tone="muted">{`بیشینه‌ی نمره ${faNumber(detail.max_score)}${detail.due_at ? ` — مهلت ${faDate(detail.due_at, true)}` : " — بدون مهلت"}`}</T>
        {action.error && <T tone="danger">{action.error}</T>}
        {detail.owner && <Button small kind="ghost" testID="assignment-edit" title={editing ? "بستن ویرایش" : "ویرایش تکلیف"} onPress={() => setEditing(!editing)} />}
        {detail.owner && <Button small kind="danger" title="حذف تکلیف" onPress={async () => {
          if (await confirmAction("تکلیف و همه‌ی پاسخ‌ها حذف شود؟") && await action.run(() => api.request(`/assignments/${detail.id}`, "DELETE"))) router.back();
        }} />}
      </Card>
      {editing && <AssignmentForm topicId={detail.topic_id} existing={detail} onDone={() => { setEditing(false); void reload(); }} />}
      {!detail.owner && detail.can_submit && <SubmitForm detail={detail} topic={topic.data} reload={reload} />}
      {detail.submissions.length === 0 && <State empty="هنوز پاسخی ارسال نشده است." />}
      {detail.submissions.map((s) => <Version key={s.id} item={s} detail={detail} topic={topic.data} reload={reload} />)}
    </>
  );
}

export default function AssignmentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useData<Detail>(`/assignments/${id}`);
  return (
    <Screen title={data?.title ?? "تکلیف"} back>
      {data ? <Body detail={data} reload={reload} /> : <State loading={loading} error={error} retry={reload} />}
    </Screen>
  );
}
