import { faDate, faNumber, type CourseSummary } from "@danesh/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { useData } from "../src/hooks";
import { useSession } from "../src/session";
import { useEvents } from "../src/useEvents";
import { Badge, Button, Card, Row, Screen, State, T } from "../src/ui";

interface ThreadSummary { id: string; subject: string; resolved: boolean; updated_at: string; topic: string; student: string; unread: number }

export default function Inbox() {
  const { user } = useSession();
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState(false);
  const [course, setCourse] = useState("");
  const query = new URLSearchParams({ ...(unread ? { unread: "true" } : {}), ...(open ? { resolved: "false" } : {}), ...(course ? { course_id: course } : {}) });
  const { data, error, loading, reload } = useData<ThreadSummary[]>(`/threads?${query.toString()}`);
  const courses = useData<CourseSummary[]>("/courses");
  useEvents(() => void reload());
  return (
    <Screen title="پیام‌ها" back>
      {user?.role === "teacher" && (
        <Row>
          <Button small testID="filter-unread" kind={unread ? "primary" : "ghost"} title="خوانده‌نشده" onPress={() => setUnread(!unread)} />
          <Button small kind={open ? "primary" : "ghost"} title="حل‌نشده" onPress={() => setOpen(!open)} />
          {courses.data?.map((c) => <Button key={c.id} small kind={course === c.id ? "primary" : "ghost"} title={c.title} onPress={() => setCourse(course === c.id ? "" : c.id)} />)}
        </Row>
      )}
      <State loading={loading} error={error} retry={reload} empty={data?.length === 0 ? "پیامی نیست. دانش‌آموز می‌تواند از صفحه‌ی هر سرفصل سؤال بپرسد." : undefined} />
      {!error && data?.map((t) => (
        <Pressable key={t.id} accessibilityRole="link" accessibilityLabel={t.subject} testID={`thread-${t.subject}`} onPress={() => router.push(`/chat/${t.id}`)}>
          <Card>
            <Row>
              <T variant="heading">{t.subject}</T>
              {t.unread > 0 && <Badge tone="danger" text={`${faNumber(t.unread, 0)} تازه`} />}
              {t.resolved && <Badge tone="success" text="حل‌شده" />}
            </Row>
            <T variant="small" tone="muted">{`${user?.role === "teacher" ? `${t.student} — ` : ""}${t.topic} — ${faDate(t.updated_at, true)}`}</T>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
