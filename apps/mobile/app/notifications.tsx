import { faDate } from "@danesh/shared";
import { router, type Href } from "expo-router";
import { Pressable } from "react-native";
import { api } from "../src/api";
import { useAction, useData } from "../src/hooks";
import { useEvents } from "../src/useEvents";
import { Badge, Button, Card, Row, Screen, State, T } from "../src/ui";

interface Inbox { unread: number; items: { id: string; text: string; link: string; read: boolean; created_at: string }[] }

export default function Notifications() {
  const { data, error, loading, reload } = useData<Inbox>("/notifications");
  const action = useAction();
  useEvents(() => void reload());
  return (
    <Screen title="اعلان‌ها" back>
      <State loading={loading} error={error || action.error} retry={reload} empty={data?.items.length === 0 ? "اعلانی ندارید." : undefined} />
      {!!data?.unread && <Button small kind="ghost" title="همه خوانده شد" onPress={() => action.run(async () => { await api.request("/notifications/read", "POST"); await reload(); })} />}
      {data?.items.map((n) => (
        <Pressable key={n.id} accessibilityRole="link" accessibilityLabel={n.text} onPress={() => n.link && router.push(n.link as Href)}>
          <Card testID="notification">
            <Row>
              <T>{n.text}</T>
              {!n.read && <Badge tone="primary" text="تازه" />}
            </Row>
            <T variant="small" tone="muted">{faDate(n.created_at, true)}</T>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
