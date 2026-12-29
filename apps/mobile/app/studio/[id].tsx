import { faDate, type CodeTemplate, type Job, type Topic } from "@danesh/shared";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Activities } from "../../src/Activities";
import { api } from "../../src/api";
import { CodeEditor } from "../../src/CodeEditor";
import { AssignmentForm, QuizForm } from "../../src/forms";
import { useAction, useData } from "../../src/hooks";
import { Lesson } from "../../src/Lesson";
import { SceneLab } from "../../src/SceneLab";
import { useTheme } from "../../src/theme";
import { Badge, Button, Card, Field, Row, Screen, State, T, MONO } from "../../src/ui";
import { useJobs } from "../../src/useJobs";
import { VideoPlayer } from "../../src/VideoPlayer";

type Templates = { manim: CodeTemplate[]; scene3d: CodeTemplate[] };
type Tab = "text" | "manim" | "scene" | "tasks";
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
          {(job.kind !== "manim" || job.quality === "final") && !published && <Button small testID={`publish-${job.kind}`} title="انتشار در سرفصل" onPress={onPublish} />}
          {onVideo && <Button small kind="ghost" testID="make-video" title="ساخت ویدیوی این صحنه" onPress={onVideo} />}
        </Row>
      )}
      {open && <VideoPlayer jobId={job.id} />}
    </Card>
  );
}

function Studio({ topic, reloadTopic }: { topic: Topic; reloadTopic: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>("text");
  const [body, setBody] = useState(topic.body);
  const [title, setTitle] = useState(topic.title);
  const [saved, setSaved] = useState(false);
  const templates = useData<Templates>("/templates");
  const { jobs, error, reload } = useJobs(topic.id);
  const [code, setCode] = useState<{ manim: string; scene: string }>({ manim: "", scene: "" });
  const action = useAction();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    // start from the latest submitted code, otherwise the first template
    setCode((current) => ({
      manim: current.manim || jobs.find((j) => j.kind === "manim")?.code || templates.data?.manim[0]?.code || "",
      scene: current.scene || jobs.find((j) => j.kind === "scene_compile")?.code || templates.data?.scene3d[0]?.code || "",
    }));
  }, [templates.data, jobs.length]);

  const submit = (body: Record<string, unknown>) =>
    action.run(async () => {
      await api.request(`/topics/${topic.id}/jobs`, "POST", body);
      await reload();
    });
  const publish = (job: Job) =>
    action.run(async () => {
      await api.request(`/jobs/${job.id}/publish`, "POST");
      await reloadTopic();
    });
  const compiled = jobs.find((j) => j.kind === "scene_compile" && j.status === "succeeded");
  const isPublished = (job: Job) =>
    job.id === topic.video_job_id || job.id === topic.scene_video_job_id ||
    (job.kind === "scene_compile" && !!topic.scene && JSON.stringify(job.scene) === JSON.stringify(topic.scene));
  const visible = jobs.filter((j) => (tab === "manim" ? j.kind === "manim" : j.kind !== "manim"));

  return (
    <>
      <Row>
        {([["text", "متن و فرمول"], ["manim", "ویدیوی ریاضی"], ["scene", "آزمایش سه‌بعدی"], ["tasks", "تکلیف و آزمون"]] as [Tab, string][]).map(([key, label]) => (
          <Button key={key} small testID={`tab-${key}`} kind={tab === key ? "primary" : "ghost"} title={label} onPress={() => setTab(key)} />
        ))}
      </Row>
      {(action.error || error) && <T tone="danger" accessibilityLiveRegion="polite">{action.error || error}</T>}
      {tab === "text" && (
        <Card>
          <Field label="عنوان سرفصل" value={title} onChangeText={setTitle} />
          <Field testID="body" label="متن درس (فرمول را بین دو علامت $ بنویسید)" multiline value={body}
            onChangeText={(v) => { setBody(v); setSaved(false); }} style={{ minHeight: 180, textAlignVertical: "top" }} />
          <Button testID="save-body" title="ذخیره" onPress={() => action.run(async () => {
            await api.request(`/topics/${topic.id}`, "PATCH", { body, title });
            setSaved(true);
            await reloadTopic();
          })} />
          {saved && <T tone="success" accessibilityLiveRegion="polite">ذخیره شد</T>}
          {!!body && <><T variant="small" tone="muted">پیش‌نمایش</T><Lesson body={body} /></>}
        </Card>
      )}
      {tab === "tasks" && (
        <>
          <Activities key={version} topicId={topic.id} />
          <AssignmentForm topicId={topic.id} onDone={() => setVersion(version + 1)} />
          <QuizForm path={`/topics/${topic.id}/quizzes`} onDone={() => setVersion(version + 1)} />
        </>
      )}
      {(tab === "manim" || tab === "scene") && (
        <Card>
          <Row>
            <T variant="small">قالب‌ها:</T>
            {templates.data?.[tab === "manim" ? "manim" : "scene3d"].map((t) => (
              <Button key={t.id} small kind="ghost" testID={`template-${t.id}`} title={t.title} onPress={() => setCode((c) => ({ ...c, [tab]: t.code }))} />
            ))}
          </Row>
          <CodeEditor value={code[tab]} onChange={(v) => setCode((c) => ({ ...c, [tab]: v }))} />
          {tab === "manim" ? (
            <Row>
              <Button testID="render-preview" title="پیش‌نمایش سریع" kind="ghost" onPress={() => submit({ kind: "manim", code: code.manim, quality: "preview" })} />
              <Button testID="render-final" title="رندر نهایی" onPress={() => submit({ kind: "manim", code: code.manim, quality: "final" })} />
            </Row>
          ) : (
            <>
              <Button testID="compile-scene" title="ساخت صحنه" onPress={() => submit({ kind: "scene_compile", code: code.scene })} />
              <T variant="small" tone="muted" style={{ fontFamily: MONO, writingDirection: "ltr" }}>from scene3d import Scene</T>
            </>
          )}
        </Card>
      )}
      {tab === "scene" && compiled?.scene && <SceneLab key={compiled.id} scene={compiled.scene} />}
      {(tab === "manim" || tab === "scene") && visible.length === 0 && <State empty="هنوز کاری ارسال نشده است." />}
      {(tab === "manim" || tab === "scene") && visible.map((job) => (
        <JobCard key={job.id} job={job} published={isPublished(job)} onPublish={() => publish(job)}
          onVideo={job.kind === "scene_compile" ? () => submit({ kind: "scene_video", source_job_id: job.id }) : undefined} />
      ))}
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
