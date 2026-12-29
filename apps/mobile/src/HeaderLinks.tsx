import { faNumber } from "@danesh/shared";
import { router } from "expo-router";
import { useData } from "./hooks";
import { useEvents } from "./useEvents";
import { Button, Row } from "./ui";

export function HeaderLinks() {
  const { data, reload } = useData<{ unread: number }>("/notifications");
  useEvents((e) => e.type === "notification" && void reload());
  return (
    <Row>
      <Button small kind="ghost" testID="inbox" title="پیام‌ها" onPress={() => router.push("/inbox")} />
      <Button small kind="ghost" testID="notifications" title={data?.unread ? `اعلان‌ها (${faNumber(data.unread, 0)})` : "اعلان‌ها"} onPress={() => router.push("/notifications")} />
      <Button small kind="ghost" testID="account" title="حساب" onPress={() => router.push("/account")} />
    </Row>
  );
}
