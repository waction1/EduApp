import { type CourseSummary } from "@danesh/shared";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { api } from "../src/api";
import { useAction, useData } from "../src/hooks";
import { HeaderLinks } from "../src/HeaderLinks";
import { useSession } from "../src/session";
import { Badge, Button, Card, Field, Progress, Row, Screen, State, T } from "../src/ui";

function Courses({ teacher }: { teacher: boolean }) {
  const { data, error, loading, reload } = useData<CourseSummary[]>("/courses", true);
  const [value, setValue] = useState("");
  const action = useAction();
  const submit = () =>
    action.run(async () => {
      const course = await api.request<CourseSummary>(teacher ? "/courses" : "/courses/join", "POST",
        teacher ? { title: value } : { code: value });
      setValue("");
      await reload();
      router.push(`/course/${course.id}`);
    });
  return (
    <>
      <Card>
        <Field testID="new-course" label={teacher ? "عنوان درس تازه" : "کد دعوت"} ltr={!teacher} autoCapitalize={teacher ? "sentences" : "characters"}
          value={value} onChangeText={setValue} />
        {action.error && <T tone="danger">{action.error}</T>}
        <Button testID="new-course-submit" title={teacher ? "ساخت درس" : "عضویت در درس"} disabled={!value.trim()} onPress={submit} />
      </Card>
      <State loading={loading} error={error} retry={reload} empty={data?.length === 0 ? (teacher ? "هنوز درسی نساخته‌اید." : "هنوز عضو درسی نیستید.") : undefined} />
      {data?.map((course) => (
        <Pressable key={course.id} accessibilityRole="link" accessibilityLabel={course.title} testID={`course-${course.title}`} onPress={() => router.push(`/course/${course.id}`)}>
          <Card>
            <Row>
              <T variant="heading">{course.title}</T>
              {teacher && <Badge text={course.status === "published" ? "منتشرشده" : "پیش‌نویس"} tone={course.status === "published" ? "success" : "muted"} />}
            </Row>
            {!!course.description && <T tone="muted">{course.description}</T>}
            {!teacher && <Progress value={course.progress ?? 0} />}
          </Card>
        </Pressable>
      ))}
    </>
  );
}

export default function Home() {
  const { user } = useSession();
  if (!user) return null;
  if (user.role === "admin") return <Redirect href="/admin" />;
  return (
    <Screen title="درس‌های من" action={<HeaderLinks />}>
      <T tone="muted">سلام {user.display_name}</T>
      <Courses teacher={user.role === "teacher"} />
    </Screen>
  );
}
