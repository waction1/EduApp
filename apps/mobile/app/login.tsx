import { useState } from "react";
import { api } from "../src/api";
import { useAction } from "../src/hooks";
import { useSession } from "../src/session";
import { Button, Card, Field, Screen, T } from "../src/ui";

export default function Login() {
  const { reload } = useSession();
  const [register, setRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const { error, run } = useAction();
  const submit = () =>
    run(async () => {
      await api.request(register ? "/auth/register" : "/auth/login", "POST",
        register ? { username, password, display_name: name } : { username, password });
      await reload();
    });
  return (
    <Screen title="دانش">
      <Card>
        <T variant="heading">{register ? "ثبت‌نام دانش‌آموز" : "ورود"}</T>
        {register && <Field label="نام نمایشی" value={name} onChangeText={setName} testID="display-name" />}
        <Field label="نام کاربری (لاتین)" ltr autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} testID="username" />
        <Field label="رمز عبور (دست‌کم ۸ نویسه)" ltr secureTextEntry value={password} onChangeText={setPassword} testID="password" onSubmitEditing={submit} />
        {error && <T tone="danger" accessibilityLiveRegion="polite">{error}</T>}
        <Button testID="submit" title={register ? "ساخت حساب" : "ورود به حساب"} onPress={submit} />
        <Button testID="toggle-register" kind="ghost" title={register ? "حساب دارم" : "حساب ندارم؛ ثبت‌نام"} onPress={() => setRegister(!register)} />
        <T variant="small" tone="muted">فقط نام کاربری و نام نمایشی ذخیره می‌شود. برای حفظ حریم خصوصی از نام کامل استفاده نکنید.</T>
      </Card>
    </Screen>
  );
}
