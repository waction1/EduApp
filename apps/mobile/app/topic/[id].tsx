import type { Topic } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { Activities } from "../../src/Activities";
import { Ask } from "../../src/Ask";
import { api } from "../../src/api";
import { useAction, useData } from "../../src/hooks";
import { Lesson } from "../../src/Lesson";
import { SceneLab } from "../../src/SceneLab";
import { useSession } from "../../src/session";
import { Button, Card, Screen, State, T } from "../../src/ui";
import { VideoPlayer } from "../../src/VideoPlayer";

export default function TopicPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: topic, error, loading, reload } = useData<Topic>(`/topics/${id}`, true);
  const action = useAction();
  if (!topic) return <Screen title="سرفصل" back><State loading={loading} error={error} retry={reload} /></Screen>;
  return (
    <Screen title={topic.title} back action={topic.owner ? <Button small testID="edit-topic" title="ویرایش" onPress={() => router.push(`/studio/${id}`)} /> : undefined}>
      <T variant="small" tone="muted">{topic.course_title}</T>
      {!!topic.body && <Card><Lesson body={topic.body} /></Card>}
      {topic.video_job_id && <Card><T variant="heading">ویدیوی درس</T><VideoPlayer jobId={topic.video_job_id} /></Card>}
      {topic.scene && <SceneLab key={JSON.stringify(topic.scene)} scene={topic.scene} />}
      {topic.scene_video_job_id && <Card><T variant="heading">ویدیوی آزمایش</T><VideoPlayer jobId={topic.scene_video_job_id} /></Card>}
      {!topic.body && !topic.video_job_id && !topic.scene && <State empty="هنوز محتوایی افزوده نشده است." />}
      <Activities topicId={id} />
      {user?.role === "student" && (
        <>
          <Ask topicId={id} />
          {action.error && <T tone="danger">{action.error}</T>}
          <Button testID="complete" title={topic.done ? "✓ یاد گرفته شد" : "یاد گرفتم"} disabled={topic.done}
            onPress={() => action.run(async () => { await api.request(`/topics/${id}/complete`, "POST"); await reload(); })} />
        </>
      )}
    </Screen>
  );
}
