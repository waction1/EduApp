import { faDate, type Role } from "@danesh/shared";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../src/api";
import { useAction, useData } from "../src/hooks";
import { useSession } from "../src/session";
import { Badge, Button, Card, confirmAction, Field, Row, Screen, State, T } from "../src/ui";

const ROLE: Record<Role, string> = { admin: "مدیر", teacher: "معلم", student: "دانش‌آموز" };
type Request = { id: string; username: string; display_name: string; note: string; created_at: string };
type AdminUser = { id: string; username: string; display_name: string; role: Role; is_active: boolean; created_at: string };
type Audit = { id: string; action: string; actor: string | null; ip: string; created_at: string };

function Requests() {
  const { data, error, loading, reload } = useData<Request[]>("/admin/teacher-requests");
  const action = useAction();
  const decide = (id: string, approve: boolean) =>
    action.run(async () => { await api.request(`/admin/teacher-requests/${id}`, "POST", { approve }); await reload(); });
  return (
    <>
      <State loading={loading} error={error || action.error} retry={reload} empty={data?.length === 0 ? "درخواستی در انتظار نیست." : undefined} />
      {data?.map((r) => (
        <Card key={r.id}>
          <T variant="heading">{r.display_name}</T>
          <T tone="muted">{`@${r.username} — ${faDate(r.created_at)}`}</T>
          {!!r.note && <T>{r.note}</T>}
          <Row>
            <Button small testID={`approve-${r.username}`} title="تأیید معلم" onPress={() => decide(r.id, true)} />
            <Button small kind="danger" title="رد" onPress={() => decide(r.id, false)} />
          </Row>
        </Card>
      ))}
    </>
  );
}

function Users() {
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useData<AdminUser[]>(`/admin/users?q=${encodeURIComponent(q)}`);
  const action = useAction();
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);
  return (
    <>
      {issued && (
        <Card>
          <T>{`رمز موقت @${issued.username} — فقط همین یک بار نمایش داده می‌شود. کاربر پس از ورود آن را تغییر دهد.`}</T>
          <T testID="temp-password" selectable style={{ writingDirection: "ltr" }}>{issued.password}</T>
          <Button small kind="ghost" title="بستن" onPress={() => setIssued(null)} />
        </Card>
      )}
      <Field label="جست‌وجوی کاربر" value={q} onChangeText={setQ} />
      <State loading={loading} error={error || action.error} retry={reload} />
      {data?.map((u) => (
        <Card key={u.id}>
          <Row>
            <View style={{ flexGrow: 1 }}><T>{u.display_name}</T><T variant="small" tone="muted">{`@${u.username} — ${faDate(u.created_at)}`}</T></View>
            <Badge text={ROLE[u.role]} />
            {!u.is_active && <Badge text="غیرفعال" tone="danger" />}
            {u.role !== "admin" && <Button small kind={u.is_active ? "danger" : "ghost"} title={u.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}
              onPress={() => action.run(async () => { await api.request(`/admin/users/${u.id}`, "PATCH", { is_active: !u.is_active }); await reload(); })} />}
            {u.role !== "admin" && <Button small kind="ghost" title="بازنشانی رمز" label={`بازنشانی رمز ${u.display_name}`} onPress={async () => {
              if (!(await confirmAction("رمز فعلی این کاربر باطل شود؟"))) return;
              await action.run(async () => {
                const { password } = await api.request<{ password: string }>(`/admin/users/${u.id}/reset-password`, "POST");
                setIssued({ username: u.username, password });
              });
            }} />}
          </Row>
        </Card>
      ))}
    </>
  );
}

function Events() {
  const { data, error, loading, reload } = useData<Audit[]>("/admin/audit");
  return (
    <Card>
      <State loading={loading} error={error} retry={reload} />
      {data?.map((a) => (
        <T key={a.id} variant="small">{`${faDate(a.created_at, true)} — ${a.actor ?? "ناشناس"} — ${a.action} — ${a.ip}`}</T>
      ))}
    </Card>
  );
}

export default function Admin() {
  const { user } = useSession();
  const [tab, setTab] = useState<"requests" | "users" | "audit">("requests");
  if (user?.role !== "admin") return <Screen title="مدیریت" back><State error="اجازه‌ی دسترسی ندارید" /></Screen>;
  return (
    <Screen title="مدیریت" action={<Button small kind="ghost" title="حساب" onPress={() => router.push("/account")} />}>
      <Row>
        {([["requests", "درخواست‌ها"], ["users", "کاربران"], ["audit", "رخدادها"]] as const).map(([key, label]) => (
          <Button key={key} small testID={`tab-${key}`} kind={tab === key ? "primary" : "ghost"} title={label} onPress={() => setTab(key)} />
        ))}
      </Row>
      {tab === "requests" ? <Requests /> : tab === "users" ? <Users /> : <Events />}
    </Screen>
  );
}
