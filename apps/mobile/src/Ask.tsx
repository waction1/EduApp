import { router } from "expo-router";
import { useState } from "react";
import { api } from "./api";
import { FilePicker, type FileInfo } from "./files";
import { useAction } from "./hooks";
import { RichInput } from "./math/RichInput";
import { Button, Card, Field, T } from "./ui";

export function Ask({ topicId }: { topicId: string }) {
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<FileInfo[]>([]);
  const action = useAction();
  return (
    <Card>
      <T variant="heading">پرسش خصوصی از معلم</T>
      <Field testID="ask-subject" label="عنوان سؤال" value={subject} onChangeText={setSubject} />
      <RichInput testID="ask-text" label="متن سؤال" value={text} onChangeText={setText} maxLength={4000} />
      <FilePicker files={files} onChange={setFiles} images max={1} />
      {action.error && <T tone="danger">{action.error}</T>}
      <Button testID="ask-send" title="ارسال سؤال" disabled={!subject.trim() || (!text.trim() && !files.length)} onPress={() => action.run(async () => {
        const thread = await api.request<{ id: string }>(`/topics/${topicId}/threads`, "POST", { subject, text, file_id: files[0]?.id ?? null });
        setSubject(""); setText(""); setFiles([]);
        router.push(`/chat/${thread.id}`);
      })} />
    </Card>
  );
}
