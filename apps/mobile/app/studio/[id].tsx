import { faDate, faNumber, type CodeTemplate, type ItemKind, type Job, type SectionItem, type Topic } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Quizzes } from "../../src/Activities";
import { api } from "../../src/api";
import { CodeEditor } from "../../src/CodeEditor";
import { FontPicker } from "../../src/FontPicker";
import { RichInput } from "../../src/math/RichInput";
import { AssignmentForm, QuizForm } from "../../src/forms";
import { useAction, useData } from "../../src/hooks";
import { SceneLab } from "../../src/SceneLab";
import { ITEM_KINDS } from "../../src/Sequence";
import { useTheme } from "../../src/theme";
import { Badge, Button, Card, confirmAction, Field, IconBubble, Row, Screen, State, T, MONO } from "../../src/ui";
import { useJobs } from "../../src/useJobs";
import { VideoPlayer } from "../../src/VideoPlayer";

type Templates = { manim: CodeTemplate[]; scene3d: CodeTemplate[] };
const STATUS = { queued: "در صف", rendering: "در حال رندر", succeeded: "موفق", failed: "خطا" };
const KIND = { manim: "ویدیوی ریاضی", scene_compile: "ساخت صحنه", scene_video: "ویدیوی آزمایش" };

function JobCard({ job, published, onPublish, onVideo }: { job: Job; published: boolean; onPublish: () => unknown; onVideo?: () => unknown }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card testID={`job-${job.kind}-${job.status}`}>
      <Row>
        <T>{KIND[job.kind]}{job.kind === "manim" ? (job.quality === "final" ? " (نهایی)" : " (پیش‌نمایش)") : ""}</T>
        <Badge text={STATUS[job.status]} tone={job.status === "succeeded" ? "success" : job.status === "failed" ? "danger" : "primary"} />
        {published && <Badge text="منتشرشده" tone="success" />}
        <T variant="small" tone="muted">{faDate(job.created_at, true)}</T>
      </Row>
      {!!job.error && (
        <View style={{ backgroundColor: colors.code, borderRadius: 8, padding: 8 }}>
          <T tone="danger" selectable>{job.error}</T>
        </View>
      )}
      {job.status === "succeeded" && (
        <Row>
          {job.has_output && <Button small kind="ghost" title={open ? "بستن ویدیو" : "تماشا"} onPress={() => setOpen(!open)} />}
          {(job.kind !== "manim" || job.quality === "final") && !published && <Button small testID={`publish-${job.kind}`} title="انتشار در این بخش" onPress={onPublish} />}
          {onVideo && <Button small kind="ghost" testID="make-video" title="ساخت ویدیوی این صحنه" onPress={onVideo} />}
        </Row>
      )}
      {open && <VideoPlayer jobId={job.id} />}
    </Card>
  );
}

/** Manim video (for a lesson) or 3D lab (for a lab item): code, render queue and publishing into the item. */
function Renders({ topic, item, mode, reloadTopic }: { topic: Topic; item: SectionItem; mode: "manim" | "scene"; reloadTopic: () => Promise<void> }) {
  const templates = useData<Templates>("/templates");
  const { jobs, error, reload } = useJobs(topic.id);
  const [code, setCode] = useState("");
  const action = useAction();
  const list = templates.data?.[mode === "manim" ? "manim" : "scene3d"] ?? [];
  const kind = mode === "manim" ? "manim" : "scene_compile";

  useEffect(() => {
    // start from the latest submitted code, otherwise the first template
    setCode((current) => current || jobs.find((j) => j.kind === kind)?.code || list[0]?.code || "");
  }, [templates.data, jobs.length]);

  const submit = (body: Record<string, unknown>) =>
    action.run(async () => {
      await api.request(`/topics/${topic.id}/jobs`, "POST", body);
      await reload();
    });
  const publish = (job: Job) =>
    action.run(async () => {
      await api.request(`/jobs/${job.id}/publish?item_id=${item.id}`, "POST");
      await reloadTopic();
    });
  const compiled = jobs.find((j) => j.kind === "scene_compile" && j.status === "succeeded");
  const isPublished = (job: Job) =>
    job.id === item.video_job_id || job.id === item.scene_video_job_id ||
    (job.kind === "scene_compile" && !!item.scene && JSON.stringify(job.scene) === JSON.stringify(item.scene));
  const visible = jobs.filter((j) => (mode === "manim" ? j.kind === "manim" : j.kind !== "manim"));

  return (
    <>
      {(action.error || error) && <T tone="danger" accessibilityLiveRegion="polite">{action.error || error}</T>}
      <Card>
        <Row>
          <T variant="small">قالب‌ها:</T>
          {list.map((t) => <Button key={t.id} small kind="ghost" testID={`template-${t.id}`} title={t.title} onPress={() => setCode(t.code)} />)}
        </Row>
        <CodeEditor value={code} onChange={setCode} />
        {mode === "manim" ? (
          <Row>
            <Button testID="render-preview" title="پیش‌نمایش سریع" kind="ghost" onPress={() => submit({ kind: "manim", code, quality: "preview" })} />
            <Button testID="render-final" title="رندر نهایی" onPress={() => submit({ kind: "manim", code, quality: "final" })} />
          </Row>
        ) : (
          <>
            <Button testID="compile-scene" title="ساخت صحنه" onPress={() => submit({ kind: "scene_compile", code })} />
            <T variant="small" tone="muted" style={{ fontFamily: MONO, writingDirection: "ltr" }}>from scene3d import Scene</T>
          </>
        )}
      </Card>
      {mode === "scene" && compiled?.scene && <SceneLab key={compiled.id} scene={compiled.scene} />}
      {visible.length === 0 && <State empty="هنوز کاری ارسال نشده است." />}
      {visible.map((job) => (
        <JobCard key={job.id} job={job} published={isPublished(job)} onPublish={() => publish(job)}
          onVideo={job.kind === "scene_compile" ? () => submit({ kind: "scene_video", source_job_id: job.id }) : undefined} />
      ))}
    </>
  );
}

function ItemEditor({ topic, item, reloadTopic }: { topic: Topic; item: SectionItem; reloadTopic: () => Promise<void> }) {
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const [font, setFont] = useState(item.font);
  const [saved, setSaved] = useState(false);
  const [media, setMedia] = useState(false);
  const action = useAction();
  if (item.kind === "assignment") {
    return (
      <Card>
        <T>{`تکلیف «${item.title}»`}</T>
        <Button small testID="open-assignment" title="ویرایش و تصحیح تکلیف" onPress={() => router.push(`/assignment/${item.assignment!.id}`)} />
      </Card>
    );
  }
  const lab = item.kind === "lab";
  return (
    <>
      <Card>
        <Field testID="item-title" label="عنوان" value={title} onChangeText={(v) => { setTitle(v); setSaved(false); }} />
        <FontPicker value={font} onChange={(v) => { setFont(v); setSaved(false); }} />
        <RichInput testID="body" font={font} label={lab ? "دستور کار آزمایش" : "متن درسنامه"} value={body}
          onChangeText={(v) => { setBody(v); setSaved(false); }} />
        {action.error && <T tone="danger">{action.error}</T>}
        <Button testID="save-body" title="ذخیره" disabled={!title.trim()} onPress={() => action.run(async () => {
          await api.request(`/items/${item.id}`, "PATCH", { title, body, font });
          setSaved(true);
          await reloadTopic();
        })} />
        {saved && <T tone="success" accessibilityLiveRegion="polite">ذخیره شد</T>}
        <Button small kind="ghost" testID={lab ? "open-scene" : "open-manim"} icon={lab ? "flask-outline" : "videocam-outline"}
          title={media ? "بستن" : lab ? "ساخت آزمایش سه‌بعدی" : "ساخت ویدیوی ریاضی"} onPress={() => setMedia(!media)} />
      </Card>
      {media && <Renders topic={topic} item={item} mode={lab ? "scene" : "manim"} reloadTopic={reloadTopic} />}
    </>
  );
}

function Studio({ topic, reloadTopic }: { topic: Topic; reloadTopic: () => Promise<void> }) {
  const { colors } = useTheme();
  const [title, setTitle] = useState(topic.title);
  const [selected, setSelected] = useState<string | null>(topic.items[0]?.id ?? null);
  const [adding, setAdding] = useState<"assignment" | "quiz" | null>(null);
  const [version, setVersion] = useState(0);
  const action = useAction();
  const items = topic.items;
  const current = items.find((i) => i.id === selected);

  const add = (kind: ItemKind) => action.run(async () => {
    const item = await api.request<SectionItem>(`/topics/${topic.id}/items`, "POST", { kind, title: ITEM_KINDS[kind].title });
    await reloadTopic();
    setSelected(item.id);
    setAdding(null);
  });
  const move = (index: number, delta: number) => action.run(async () => {
    const ids = items.map((i) => i.id);
    const to = index + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to]!, ids[index]!];
    await api.request(`/topics/${topic.id}/items/order`, "PUT", { ids });
    await reloadTopic();
  });

  return (
    <>
      {action.error && <T tone="danger" accessibilityLiveRegion="polite">{action.error}</T>}
      <Card>
        <Row>
          <Field testID="section-title" label="عنوان بخش" value={title} onChangeText={setTitle} />
          <Button small title="ذخیره‌ی عنوان" disabled={!title.trim() || title === topic.title} onPress={() => action.run(async () => {
            await api.request(`/topics/${topic.id}`, "PATCH", { title });
            await reloadTopic();
          })} />
        </Row>
      </Card>
      <Card testID="sequence-editor">
        <T variant="heading">ترتیب محتوای بخش</T>
        {items.map((item, i) => (
          <View key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: 14, borderWidth: 1.5, borderColor: selected === item.id ? colors.primary : colors.border }}>
            <Pressable testID={`select-item-${i}`} accessibilityRole="button" accessibilityLabel={`ویرایش ${item.title}`} onPress={() => setSelected(item.id)}
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
              <IconBubble name={ITEM_KINDS[item.kind].icon} tone={ITEM_KINDS[item.kind].tone} />
              <View style={{ flex: 1 }}><T>{`${faNumber(i + 1, 0)}. ${item.title}`}</T><T variant="small" tone="muted">{ITEM_KINDS[item.kind].title}</T></View>
            </Pressable>
            <Button small kind="ghost" title="" icon="arrow-up" testID={`item-up-${i}`} label={`بالا بردن ${item.title}`} disabled={i === 0} onPress={() => move(i, -1)} />
            <Button small kind="ghost" title="" icon="arrow-down" testID={`item-down-${i}`} label={`پایین بردن ${item.title}`} disabled={i === items.length - 1} onPress={() => move(i, 1)} />
            <Button small kind="danger" title="" icon="trash-outline" label={`حذف ${item.title}`} onPress={async () => {
              if (await confirmAction(item.kind === "assignment" ? "تکلیف و همه‌ی پاسخ‌ها حذف شود؟" : `«${item.title}» حذف شود؟`)) {
                await action.run(async () => { await api.request(`/items/${item.id}`, "DELETE"); await reloadTopic(); });
              }
            }} />
          </View>
        ))}
        {items.length === 0 && <State empty="اولین گام این بخش را اضافه کنید." />}
        <Row>
          <Button small testID="add-lesson" icon="add" title="درسنامه" onPress={() => add("lesson")} />
          <Button small testID="add-assignment" icon="add" kind="ghost" title="تکلیف" onPress={() => setAdding(adding === "assignment" ? null : "assignment")} />
          <Button small testID="add-lab" icon="add" kind="ghost" title="آزمایش" onPress={() => add("lab")} />
        </Row>
      </Card>
      {adding === "assignment" && <AssignmentForm topicId={topic.id} onDone={() => { setAdding(null); void reloadTopic(); }} />}
      {current && <ItemEditor key={current.id} topic={topic} item={current} reloadTopic={reloadTopic} />}
      <Quizzes key={version} topicId={topic.id} />
      <Button small testID="add-quiz" icon="add" title="آزمون تازه (پایان بخش)" onPress={() => setAdding(adding === "quiz" ? null : "quiz")} />
      {adding === "quiz" && <QuizForm path={`/topics/${topic.id}/quizzes`} onDone={() => { setAdding(null); setVersion(version + 1); }} />}
    </>
  );
}

export default function StudioPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useData<Topic>(`/topics/${id}`);
  return (
    <Screen title={data ? `ویرایش: ${data.title}` : "ویرایش"} back>
      {data?.owner ? <Studio topic={data} reloadTopic={reload} /> : <State loading={loading} error={data ? "اجازه‌ی ویرایش ندارید" : error} retry={reload} />}
    </Screen>
  );
}
