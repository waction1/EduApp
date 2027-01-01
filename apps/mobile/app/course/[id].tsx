import { faDigits, faNumber, type Chapter, type Course } from "@danesh/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { QuizList } from "../../src/Activities";
import { api } from "../../src/api";
import { accentFor, useTheme } from "../../src/theme";
import { useAction, useData } from "../../src/hooks";
import { Badge, Button, Card, confirmAction, Field, Icon, Progress, Row, Screen, State, T } from "../../src/ui";

function AddForm({ label, testID, onAdd }: { label: string; testID: string; onAdd: (title: string) => Promise<unknown> }) {
  const [title, setTitle] = useState("");
  return (
    <Row>
      <Field label={label} value={title} onChangeText={setTitle} testID={testID} />
      <Button small title="افزودن" testID={`${testID}-submit`} disabled={!title.trim()} onPress={async () => { await onAdd(title); setTitle(""); }} />
    </Row>
  );
}

function Students({ courseId }: { courseId: string }) {
  const { data, error, loading, reload } = useData<{ id: string; display_name: string; progress: number }[]>(`/courses/${courseId}/students`);
  const action = useAction();
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <T variant="heading">دانش‌آموزان</T>
        <Button small kind="ghost" icon="grid-outline" testID="gradebook" title="دفتر نمره" onPress={() => router.push(`/gradebook/${courseId}`)} />
      </Row>
      <State loading={loading} error={error || action.error} retry={reload} empty={data?.length === 0 ? "هنوز کسی عضو نشده است." : undefined} />
      {data?.map((s) => (
        <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}><T>{s.display_name}</T><Progress value={s.progress} /></View>
          <Button small kind="danger" title="" icon="person-remove-outline" label={`حذف ${s.display_name} از درس`} testID={`remove-${s.display_name}`} onPress={async () => {
            if (await confirmAction(`«${s.display_name}» از این درس حذف شود؟`)) {
              await action.run(async () => { await api.request(`/courses/${courseId}/students/${s.id}`, "DELETE"); await reload(); });
            }
          }} />
        </View>
      ))}
    </Card>
  );
}

function Announce({ courseId }: { courseId: string }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<number | null>(null);
  const action = useAction();
  return (
    <Card>
      <T variant="heading">اطلاعیه برای کلاس</T>
      <Field label="متن اطلاعیه (حداکثر ۲۰۰ نویسه)" multiline maxLength={200} value={text} onChangeText={(v) => { setText(v); setSent(null); }} testID="announcement" />
      {action.error && <T tone="danger">{action.error}</T>}
      {sent !== null && <T tone="success" accessibilityLiveRegion="polite">{`برای ${faNumber(sent, 0)} دانش‌آموز فرستاده شد.`}</T>}
      <Button small icon="megaphone-outline" testID="announce" title="ارسال اطلاعیه" disabled={!text.trim()} onPress={() => action.run(async () => {
        const result = await api.request<{ sent: number }>(`/courses/${courseId}/announcements`, "POST", { text });
        setText("");
        setSent(result.sent);
      })} />
    </Card>
  );
}

export default function CoursePage() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: course, error, loading, reload } = useData<Course>(`/courses/${id}`, true);
  const action = useAction();
  const [closed, setClosed] = useState<string[]>([]);
  if (!course) return <Screen title="درس" back><State loading={loading} error={error} retry={reload} /></Screen>;

  const change = (path: string, method: string, body?: unknown) =>
    action.run(async () => {
      await api.request(path, method, body);
      await reload();
    });
  const toggle = (path: string, status: string) => change(path, "PATCH", { status: status === "published" ? "draft" : "published" });
  const move = (chapterIndex: number, topicIndex: number | null, delta: number) => {
    const chapters = course.chapters.map((c) => ({ id: c.id, topic_ids: c.topics.map((t) => t.id) }));
    const list: unknown[] = topicIndex === null ? chapters : chapters[chapterIndex]!.topic_ids;
    const from = topicIndex ?? chapterIndex;
    const to = from + delta;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    return change(`/courses/${id}/order`, "PUT", { chapters });
  };
  const remove = async (path: string, name: string) => {
    if (await confirmAction(`«${name}» و محتوای آن حذف شود؟`)) await change(path, "DELETE");
  };

  const controls = (path: string, item: { title: string; status: string }, onMove: (d: number) => unknown) => (
    <Row>
      <Button small kind="ghost" testID={`publish-${item.title}`} title={item.status === "published" ? "پیش‌نویس کردن" : "انتشار"} onPress={() => toggle(path, item.status)} />
      <Button small kind="ghost" title="" icon="arrow-up" label={`بالا بردن ${item.title}`} onPress={() => onMove(-1)} />
      <Button small kind="ghost" title="" icon="arrow-down" label={`پایین بردن ${item.title}`} onPress={() => onMove(1)} />
      <Button small kind="danger" title="" icon="trash-outline" label={`حذف ${item.title}`} onPress={() => remove(path, item.title)} />
    </Row>
  );

  return (
    <Screen title={course.title} back>
      {action.error && <T tone="danger">{action.error}</T>}
      <View style={{ backgroundColor: accentFor(course.id), borderRadius: 20, padding: 20, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Icon name="book" size={32} color="#FFFFFF" />
        <T style={{ color: "#FFFFFF", flex: 1 }}>{course.description || `${faNumber(course.chapters.length, 0)} فصل`}</T>
      </View>
      {course.owner ? (
        <Card>
          <Row>
            <Badge text={course.status === "published" ? "منتشرشده" : "پیش‌نویس"} tone={course.status === "published" ? "success" : "muted"} />
            <T>کد دعوت:</T>
            <T variant="heading" testID="invite-code" selectable style={{ writingDirection: "ltr" }}>{course.invite_code}</T>
            <Button small kind="ghost" title="" icon="refresh" testID="new-code" label="ساخت کد دعوت تازه" onPress={async () => {
              if (await confirmAction("کد فعلی باطل و کد تازه ساخته شود؟ اعضای کنونی باقی می‌مانند.")) await change(`/courses/${id}/invite-code`, "POST");
            }} />
          </Row>
          <Row>
            <Button small testID="publish-course" title={course.status === "published" ? "برگرداندن به پیش‌نویس" : "انتشار درس"} onPress={() => toggle(`/courses/${id}`, course.status)} />
            <Button small kind="danger" title="حذف درس" onPress={async () => {
              if (await confirmAction("کل درس حذف شود؟")) {
                if (await action.run(() => api.request(`/courses/${id}`, "DELETE"))) router.replace("/");
              }
            }} />
          </Row>
        </Card>
      ) : <Progress value={course.progress ?? 0} />}
      {course.chapters.length === 0 && <State empty="هنوز فصلی وجود ندارد." />}
      {course.chapters.map((chapter: Chapter, ci) => {
        const open = !closed.includes(chapter.id);
        return (
          <Card key={chapter.id}>
            <Pressable testID={`chapter-${chapter.title}`} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
              accessibilityLabel={`فصل ${chapter.title}`} onPress={() => setClosed(open ? [...closed, chapter.id] : closed.filter((c) => c !== chapter.id))}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
              <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: accentFor(course.id), alignItems: "center", justifyContent: "center" }}>
                <T style={{ color: "#FFFFFF" }}>{faDigits(ci + 1)}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="heading">{`فصل ${faDigits(ci + 1)}: ${chapter.title}`}</T>
                <T variant="small" tone="muted">{`${faNumber(chapter.topics.length, 0)} بخش`}</T>
              </View>
              <Icon name={open ? "chevron-up" : "chevron-down"} />
            </Pressable>
            {course.owner && controls(`/chapters/${chapter.id}`, chapter, (d) => move(ci, null, d))}
            {open && (
              <>
                <View style={{ borderStartWidth: 2, borderColor: colors.border, marginStart: 19, paddingStart: 16, gap: 10 }}>
                  {chapter.topics.map((topic, ti) => (
                    <View key={topic.id} style={{ gap: 6 }}>
                      <Pressable accessibilityRole="link" accessibilityLabel={topic.title} testID={`topic-${topic.title}`}
                        onPress={() => router.push(course.owner ? `/studio/${topic.id}` : `/topic/${topic.id}`)}
                        style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surfaceAlt }}>
                        <Row>
                          <T tone="primary">{`${topic.done ? "✓ " : ""}بخش ${faNumber(ti + 1, 0)}: ${topic.title}`}</T>
                          <Badge text={`${faNumber(topic.item_count, 0)} گام`} />
                          {topic.has_video && <Badge text="ویدیو" />}
                          {topic.has_scene && <Badge text="آزمایشگاه" />}
                          {course.owner && topic.status === "draft" && <Badge text="پیش‌نویس" />}
                        </Row>
                      </Pressable>
                      {course.owner && (
                        <Row>
                          <Button small kind="ghost" testID={`view-${topic.title}`} title="پیش‌نمایش" onPress={() => router.push(`/topic/${topic.id}`)} />
                          {controls(`/topics/${topic.id}`, topic, (d) => move(ci, ti, d))}
                        </Row>
                      )}
                    </View>
                  ))}
                </View>
                {course.owner && <AddForm label="بخش تازه" testID={`new-topic-${ci}`} onAdd={(title) => change(`/chapters/${chapter.id}/topics`, "POST", { title })} />}
                <QuizList path={`/chapters/${chapter.id}/quizzes`} />
                {course.owner && <Button small kind="ghost" testID={`final-${chapter.title}`} title="آزمون پایانی فصل" onPress={() => router.push(`/final/${chapter.id}`)} />}
              </>
            )}
          </Card>
        );
      })}
      {course.owner && (
        <>
          <Card><AddForm label="فصل تازه" testID="new-chapter" onAdd={(title) => change(`/courses/${id}/chapters`, "POST", { title })} /></Card>
          {course.status === "published" && <Announce courseId={id} />}
          <Students courseId={id} />
        </>
      )}
    </Screen>
  );
}
