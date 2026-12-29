import { faNumber } from "@danesh/shared";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { Image, Linking, View } from "react-native";
import { api, BASE_URL, isWeb } from "./api";
import { useAction } from "./hooks";
import { Button, Row, T } from "./ui";

export interface FileInfo { id: string; name: string; mime: string; size: number }

async function signedUrl(id: string) {
  return BASE_URL + (await api.request<{ url: string }>(`/uploads/${id}/link`)).url;
}

export function FilePicker({ files, onChange, images, max = 5 }: { files: FileInfo[]; onChange: (f: FileInfo[]) => void; images?: boolean; max?: number }) {
  const action = useAction();
  const pick = () =>
    action.run(async () => {
      const result = await DocumentPicker.getDocumentAsync({ type: images ? "image/*" : ["image/*", "application/pdf", "text/plain"] });
      const asset = result.assets?.[0];
      if (!asset) return;
      const form = new FormData();
      if (isWeb && asset.file) form.append("file", asset.file);
      else form.append("file", { uri: asset.uri, name: asset.name, type: asset.mimeType ?? "application/octet-stream" } as unknown as Blob);
      onChange([...files, await api.request<FileInfo>("/uploads", "POST", form)]);
    });
  return (
    <View style={{ gap: 8 }}>
      {files.map((f) => (
        <Row key={f.id}>
          <T variant="small">{f.name}</T>
          <Button small kind="ghost" title="×" label={`حذف پیوست ${f.name}`} onPress={() => onChange(files.filter((x) => x.id !== f.id))} />
        </Row>
      ))}
      {action.error && <T tone="danger">{action.error}</T>}
      {files.length < max && <Button small kind="ghost" testID="attach" title={images ? "پیوست عکس" : "پیوست فایل یا عکس"} onPress={pick} />}
    </View>
  );
}

function Attachment({ file }: { file: FileInfo }) {
  const [uri, setUri] = useState<string | null>(null);
  const action = useAction();
  const image = file.mime.startsWith("image/");
  useEffect(() => {
    if (image) void signedUrl(file.id).then(setUri).catch(() => undefined);
  }, [file.id, image]);
  return (
    <View style={{ gap: 4 }}>
      {image && uri && <Image source={{ uri }} accessibilityLabel={file.name} resizeMode="contain" style={{ width: "100%", maxWidth: 360, height: 220 }} />}
      {action.error && <T tone="danger">{action.error}</T>}
      <Button small kind="ghost" title={`دریافت ${file.name} (${faNumber(file.size / 1024, 0)} کیلوبایت)`} onPress={() => action.run(async () => Linking.openURL(await signedUrl(file.id)))} />
    </View>
  );
}

export const Attachments = ({ files }: { files: FileInfo[] }) => <>{files.map((f) => <Attachment key={f.id} file={f} />)}</>;
