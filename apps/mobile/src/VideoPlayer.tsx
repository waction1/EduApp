import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { api, BASE_URL } from "./api";
import { message } from "./hooks";
import { State } from "./ui";

function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: "100%", height: "100%" }} />;
}

/** Fetches a short-lived signed URL for a render job and plays it. */
export function VideoPlayer({ jobId }: { jobId: string }) {
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setUri(null);
    api.request<{ url: string }>(`/jobs/${jobId}/link`).then((r) => setUri(BASE_URL + r.url)).catch((e) => setError(message(e)));
  }, [jobId]);
  if (!uri) return <State loading={!error} error={error} />;
  return (
    <View testID="video" accessibilityLabel="ویدیوی درس" style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000", borderRadius: 12, overflow: "hidden" }}>
      <Player uri={uri} />
    </View>
  );
}
