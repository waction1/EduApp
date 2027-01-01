import type { Topic } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { Quizzes } from "../../src/Activities";
import { Ask } from "../../src/Ask";
import { api } from "../../src/api";
import { useAction, useData } from "../../src/hooks";
import { Sequence } from "../../src/Sequence";
import { useSession } from "../../src/session";
import { Button, Screen, State, T } from "../../src/ui";

export default function TopicPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { data: topic, error, loading, reload } = useData<Topic>(`/topics/${id}`, true);
  const action = useAction();
  if (!topic) return <Screen title="بخش" back><State loading={loading} error={error} retry={reload} /></Screen>;
  return (
    <Screen title={topic.title} back action={topic.owner ? <Button small testID="edit-topic" title="ویرایش" onPress={() => router.push(`/studio/${id}`)} /> : undefined}>
      <T variant="small" tone="muted">{topic.course_title}</T>
      <Sequence items={topic.items} />
      {topic.items.length === 0 && <State empty="هنوز محتوایی افزوده نشده است." />}
      <Quizzes topicId={id} />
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
