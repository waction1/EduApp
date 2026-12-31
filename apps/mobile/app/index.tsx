import { faDate, faNumber, type CourseSummary, type Dashboard, type TodoItem } from "@danesh/shared";
import { Redirect, router, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { api } from "../src/api";
import { useAction, useData } from "../src/hooks";
import { useSession } from "../src/session";
import { accentFor, useTheme } from "../src/theme";
import { Badge, BOLD, Button, Card, Field, FONT, Icon, IconBubble, Progress, Row, Screen, State, T, type IconName } from "../src/ui";

const KINDS: Record<TodoItem["kind"], { text: string; icon: IconName; tone: "primary" | "warn" | "danger" }> = {
  resume: { text: "آزمون در جریان", icon: "timer-outline", tone: "danger" },
  revision: { text: "نیازمند اصلاح", icon: "refresh-circle-outline", tone: "warn" },
  assignment: { text: "تکلیف", icon: "document-text-outline", tone: "primary" },
  quiz: { text: "آزمون", icon: "help-circle-outline", tone: "primary" },
  grade_assignment: { text: "تصحیح تکلیف", icon: "create-outline", tone: "warn" },
  grade_quiz: { text: "تصحیح آزمون", icon: "checkmark-done-outline", tone: "warn" },
};

function Hero({ name, teacher, stats }: { name: string; teacher: boolean; stats?: Dashboard["stats"] }) {
  const { colors } = useTheme();
  const tiles: [string, number | undefined, IconName][] = [
    ["درس", stats?.courses, "book-outline"],
    teacher ? ["دانش‌آموز", stats?.students, "people-outline"] : ["میانگین پیشرفت ٪", stats?.progress, "trending-up-outline"],
    [teacher ? "در انتظار تصحیح" : "کار پیش رو", stats?.todo, "flag-outline"],
    ["پیام خوانده‌نشده", stats?.unread, "mail-unread-outline"],
  ];
  return (
    <View style={{ backgroundColor: colors.hero, borderRadius: 24, padding: 20, gap: 16, overflow: "hidden" }}>
      <View aria-hidden style={{ position: "absolute", width: 220, height: 220, borderRadius: 110, backgroundColor: "#FFFFFF14", top: -90, end: -50 }} />
      <View>
        <Text style={{ fontFamily: FONT, fontSize: 13, color: colors.heroMuted, writingDirection: "rtl" }}>{faDate(new Date().toISOString())}</Text>
        <Text accessibilityRole="header" style={{ fontFamily: BOLD, fontSize: 24, lineHeight: 42, color: colors.onHero, writingDirection: "rtl" }}>{`سلام ${name} 👋`}</Text>
      </View>
      <Row style={{ gap: 10 }}>
        {tiles.map(([label, value, icon]) => (
          <View key={label} accessible accessibilityLabel={`${label}: ${value ?? "…"}`} style={{ flexGrow: 1, flexBasis: 140, backgroundColor: "#FFFFFF1F", borderRadius: 16, padding: 12, gap: 2 }}>
            <Icon name={icon} color={colors.heroMuted} />
            <Text style={{ fontFamily: BOLD, fontSize: 22, color: colors.onHero }}>{value === undefined ? "…" : faNumber(value, 0)}</Text>
            <Text style={{ fontFamily: FONT, fontSize: 12, color: colors.heroMuted, writingDirection: "rtl" }}>{label}</Text>
          </View>
        ))}
      </Row>
    </View>
  );
}

function Todo({ items, teacher }: { items: TodoItem[]; teacher: boolean }) {
  return (
    <Card testID="todo">
      <T variant="heading">{teacher ? "در انتظار بررسی شما" : "کارهای پیش رو"}</T>
      {items.length === 0 && <T tone="muted">{teacher ? "همه چیز تصحیح شده است. 🎉" : "کاری باقی نمانده است. آفرین! 🎉"}</T>}
      {items.map((item) => {
        const kind = KINDS[item.kind];
        return (
          <Pressable key={`${item.kind}${item.link}`} accessibilityRole="link" accessibilityLabel={`${kind.text}: ${item.title}`}
            onPress={() => router.push(item.link as Href)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 })}>
            <IconBubble name={kind.icon} tone={kind.tone} />
            <View style={{ flex: 1 }}>
              <T>{item.title}</T>
              <T variant="small" tone="muted">{`${item.course}${item.due_at ? ` • مهلت ${faDate(item.due_at, true)}` : ""}`}</T>
            </View>
            <Badge tone={kind.tone} text={item.count ? `${faNumber(item.count, 0)} مورد` : kind.text} />
          </Pressable>
        );
      })}
    </Card>
  );
}

function Courses({ teacher }: { teacher: boolean }) {
  const { data, error, loading, reload } = useData<CourseSummary[]>("/courses", true);
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");
  const action = useAction();
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 700;
  const submit = () =>
    action.run(async () => {
      const course = await api.request<CourseSummary>(teacher ? "/courses" : "/courses/join", "POST",
        teacher ? { title: value } : { code: value });
      setValue("");
      await reload();
      router.push(`/course/${course.id}`);
    });
  const shown = data?.filter((c) => c.title.includes(search.trim())) ?? [];
  return (
    <>
      <Card>
        <Row style={{ alignItems: "flex-end" }}>
          <Field testID="new-course" label={teacher ? "عنوان درس تازه" : "کد دعوت"} ltr={!teacher} autoCapitalize={teacher ? "sentences" : "characters"}
            value={value} onChangeText={setValue} />
          <Button testID="new-course-submit" icon={teacher ? "add" : "enter-outline"} title={teacher ? "ساخت درس" : "عضویت در درس"} disabled={!value.trim()} onPress={submit} />
        </Row>
        {action.error && <T tone="danger">{action.error}</T>}
      </Card>
      <T variant="heading">درس‌های من</T>
      {(data?.length ?? 0) > 3 && <Field label="جست‌وجوی درس" value={search} onChangeText={setSearch} testID="search" />}
      <State loading={loading} error={error} retry={reload} empty={data?.length === 0 ? (teacher ? "هنوز درسی نساخته‌اید." : "هنوز عضو درسی نیستید.") : undefined} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {shown.map((course) => (
          <Pressable key={course.id} accessibilityRole="link" accessibilityLabel={course.title} testID={`course-${course.title}`}
            onPress={() => router.push(`/course/${course.id}`)} style={({ pressed }) => ({ width: wide ? "48.8%" : "100%", opacity: pressed ? 0.85 : 1 })}>
            <Card style={{ padding: 0, gap: 0, overflow: "hidden", flex: 1 }}>
              <View style={{ height: 72, backgroundColor: accentFor(course.id), alignItems: "flex-start", justifyContent: "center", paddingHorizontal: 18 }}>
                <Icon name="book" size={30} color="#FFFFFF" />
              </View>
              <View style={{ padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.border }}>
                <Row>
                  <T variant="heading">{course.title}</T>
                  {teacher && <Badge text={course.status === "published" ? "منتشرشده" : "پیش‌نویس"} tone={course.status === "published" ? "success" : "muted"} />}
                </Row>
                {!!course.description && <T tone="muted" numberOfLines={2}>{course.description}</T>}
                {!teacher && <Progress value={course.progress ?? 0} />}
              </View>
            </Card>
          </Pressable>
        ))}
      </View>
    </>
  );
}

export default function Home() {
  const { user } = useSession();
  if (!user) return null;
  if (user.role === "admin") return <Redirect href="/admin" />;
  return <Board name={user.display_name} teacher={user.role === "teacher"} />;
}

function Board({ name, teacher }: { name: string; teacher: boolean }) {
  const { data, error, reload } = useData<Dashboard>("/dashboard", true);
  return (
    <Screen title="داشبورد">
      <Hero name={name} teacher={teacher} stats={data?.stats} />
      {error && !data && <State error={error} retry={reload} />}
      {data && <Todo items={data.todo} teacher={teacher} />}
      <Courses teacher={teacher} />
    </Screen>
  );
}
