import { useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { api } from "../src/api";
import { useAction } from "../src/hooks";
import { useSession } from "../src/session";
import { useTheme } from "../src/theme";
import { BOLD, Button, Card, Field, FONT, Icon, Screen, T, type IconName } from "../src/ui";

const FEATURES: [IconName, string][] = [
  ["play-circle-outline", "درس‌ها با ویدیوی ریاضی و فرمول"],
  ["cube-outline", "آزمایشگاه سه‌بعدی فیزیک و شیمی"],
  ["checkmark-done-outline", "تکلیف، آزمون و بازخورد معلم"],
];

export default function Login() {
  const { reload } = useSession();
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 860;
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
      <View style={{ flexDirection: wide ? "row" : "column", gap: 16, alignItems: "stretch" }}>
        <View style={{ flex: wide ? 1 : undefined, backgroundColor: colors.hero, borderRadius: 24, padding: 24, gap: 16, justifyContent: "center" }}>
          <Icon name="school" size={44} color={colors.onHero} />
          <Text style={{ fontFamily: BOLD, fontSize: 22, lineHeight: 40, color: colors.onHero, writingDirection: "rtl" }}>یادگیری با دیدن و آزمودن</Text>
          {FEATURES.map(([icon, text]) => (
            <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name={icon} size={22} color={colors.heroMuted} />
              <Text style={{ fontFamily: FONT, fontSize: 14, lineHeight: 26, color: colors.heroMuted, writingDirection: "rtl", flexShrink: 1 }}>{text}</Text>
            </View>
          ))}
        </View>
        <View style={{ flex: wide ? 1 : undefined }}>
          <Card>
            <T variant="heading">{register ? "ثبت‌نام دانش‌آموز" : "ورود"}</T>
            {register && <Field label="نام نمایشی" value={name} onChangeText={setName} testID="display-name" />}
            <Field label="نام کاربری (لاتین)" ltr autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} testID="username" />
            <Field label="رمز عبور (دست‌کم ۸ نویسه)" ltr secureTextEntry value={password} onChangeText={setPassword} testID="password" onSubmitEditing={submit} />
            {error && <T tone="danger" accessibilityLiveRegion="polite">{error}</T>}
            <Button testID="submit" title={register ? "ساخت حساب" : "ورود به حساب"} onPress={submit} />
            <Button testID="toggle-register" kind="ghost" title={register ? "حساب دارم" : "حساب ندارم؛ ثبت‌نام"} onPress={() => setRegister(!register)} />
            {!register && <T variant="small" tone="muted">رمز را فراموش کرده‌اید؟ از مدیر سامانه بخواهید آن را بازنشانی کند.</T>}
            <T variant="small" tone="muted">فقط نام کاربری و نام نمایشی ذخیره می‌شود. برای حفظ حریم خصوصی از نام کامل استفاده نکنید.</T>
          </Card>
        </View>
      </View>
    </Screen>
  );
}
