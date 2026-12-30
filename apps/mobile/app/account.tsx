import { useState } from "react";
import { api } from "../src/api";
import { useAction } from "../src/hooks";
import { useSession } from "../src/session";
import { useTheme } from "../src/theme";
import { Button, Card, confirmAction, Field, Row, Screen, T } from "../src/ui";

export default function Account() {
  const { user, reload, signOut, clear } = useSession();
  const { mode, setMode } = useTheme();
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const action = useAction();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [changed, setChanged] = useState(false);
  if (!user) return null;
  return (
    <Screen title="حساب کاربری" back>
      <Card>
        <T variant="heading">{user.display_name}</T>
        <T tone="muted">@{user.username}</T>
        <Button testID="logout" kind="ghost" title="خروج" onPress={signOut} />
      </Card>
      <Card>
        <T variant="heading">پوسته</T>
        <Row>
          {([["system", "سیستم"], ["light", "روشن"], ["dark", "تاریک"]] as const).map(([key, label]) => (
            <Button key={key} small testID={`theme-${key}`} kind={mode === key ? "primary" : "ghost"} title={label} onPress={() => setMode(key)} />
          ))}
        </Row>
      </Card>
      {action.error && <T tone="danger">{action.error}</T>}
      {user.role === "student" && (
        <Card>
          <T variant="heading">معلم هستید؟</T>
          {user.teacher_request === "pending" ? <T tone="muted">درخواست شما در انتظار تأیید مدیر است.</T> : (
            <>
              {user.teacher_request === "rejected" && <T tone="danger">درخواست پیشین رد شده است.</T>}
              <Field label="توضیح برای مدیر" value={note} onChangeText={setNote} testID="teacher-note" />
              <Button testID="teacher-request" title="درخواست حساب معلم" onPress={() => action.run(async () => { await api.request("/auth/teacher-request", "POST", { note }); await reload(); })} />
            </>
          )}
        </Card>
      )}
      <Card>
        <T variant="heading">تغییر رمز</T>
        <Field testID="current-password" label="رمز فعلی" ltr secureTextEntry value={current} onChangeText={setCurrent} />
        <Field testID="new-password" label="رمز تازه (دست‌کم ۸ نویسه)" ltr secureTextEntry value={next} onChangeText={setNext} />
        {changed && <T tone="success" accessibilityLiveRegion="polite">رمز تغییر کرد و دستگاه‌های دیگر خارج شدند.</T>}
        <Button testID="change-password" title="تغییر رمز" disabled={!current || next.length < 8} onPress={async () => {
          setChanged(false);
          if (await action.run(() => api.request("/auth/password", "POST", { current_password: current, new_password: next }))) {
            setCurrent(""); setNext(""); setChanged(true);
          }
        }} />
      </Card>
      <Card>
        <T variant="heading" tone="danger">حذف حساب</T>
        <T tone="muted">حساب و همه‌ی داده‌های وابسته برای همیشه حذف می‌شود.</T>
        <Field label="رمز عبور برای تأیید" ltr secureTextEntry value={password} onChangeText={setPassword} />
        <Button kind="danger" title="حذف حساب من" disabled={!password} onPress={async () => {
          if (await confirmAction("مطمئن هستید؟")) await action.run(async () => { await api.request("/auth/me", "DELETE", { password }); clear(); });
        }} />
      </Card>
    </Screen>
  );
}
