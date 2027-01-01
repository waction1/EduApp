import { faDate } from "@danesh/shared";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../../src/api";
import { Attachments, FilePicker, type FileInfo } from "../../src/files";
import { useAction, useData } from "../../src/hooks";
import { useTheme } from "../../src/theme";
import { useEvents } from "../../src/useEvents";
import { MathText } from "../../src/math/MathText";
import { RichInput } from "../../src/math/RichInput";
import { Button, Card, Screen, State, T } from "../../src/ui";

interface Thread {
  subject: string; resolved: boolean;
  messages: { id: string; mine: boolean; text: string; created_at: string; read: boolean; file: FileInfo | null }[];
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { data, error, loading, reload } = useData<Thread>(`/threads/${id}`);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<FileInfo[]>([]);
  const action = useAction();
  useEvents(() => void reload());
  return (
    <Screen title={data?.subject ?? "گفت‌وگو"} back>
      <State loading={loading} error={error} retry={reload} />
      {data && !error && (
        <>
          {data.messages.map((m) => (
            <View key={m.id} testID="message" style={{ alignSelf: m.mine ? "flex-start" : "flex-end", maxWidth: "85%", backgroundColor: colors.surface, borderWidth: 1, borderColor: m.mine ? colors.primary : colors.border, borderRadius: 16, padding: 12, gap: 6 }}>
              {!!m.text && <MathText>{m.text}</MathText>}
              {m.file && <View style={{ minWidth: 220 }}><Attachments files={[m.file]} /></View>}
              <T variant="small" tone="muted">{`${faDate(m.created_at, true)}${m.mine ? (m.read ? " ✓✓ خوانده شد" : " ✓ ارسال شد") : ""}`}</T>
            </View>
          ))}
          <Card>
            <RichInput compact testID="message-input" label="پیام" value={text} onChangeText={setText} maxLength={4000} />
            <FilePicker files={files} onChange={setFiles} images max={1} />
            {action.error && <T tone="danger">{action.error}</T>}
            <Button testID="send-message" title="ارسال" disabled={!text.trim() && !files.length} onPress={() => action.run(async () => {
              await api.request(`/threads/${id}/messages`, "POST", { text, file_id: files[0]?.id ?? null });
              setText("");
              setFiles([]);
              await reload();
            })} />
            <Button small kind="ghost" title={data.resolved ? "بازکردن دوباره" : "علامت‌گذاری به‌عنوان حل‌شده"} onPress={() => action.run(async () => {
              await api.request(`/threads/${id}`, "PATCH", { resolved: !data.resolved });
              await reload();
            })} />
          </Card>
        </>
      )}
    </Screen>
  );
}
