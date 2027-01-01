import { fontOf } from "@danesh/shared";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { useTheme } from "../theme";
import { T } from "../ui";
import { EDITOR_JS } from "./generated/editorJs";
import { FONT_CSS } from "./generated/fontsCss";
import { KATEX_CSS } from "./generated/katexCss";
import { MATHLIVE_JS } from "./generated/mathliveJs";
import type { RichInputProps } from "./types";

/** JSON that is safe to splice into an inline script. */
const literal = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");

/** Native: the shared WYSIWYG editor inside an offline WebView; only plain strings cross the bridge. */
export function RichInput({ value, onChangeText, label, testID, compact, font, maxLength }: RichInputProps) {
  const { colors } = useTheme();
  const web = useRef<WebView>(null);
  const current = useRef(value);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(compact ? 110 : 160);
  const family = fontOf(font).family;
  const [page] = useState(() => {
    const vars = `--rm-text:${colors.text};--rm-muted:${colors.muted};--rm-border:${colors.border};--rm-soft:${colors.surfaceAlt};--rm-surface:${colors.surface};--rm-primary:${colors.primary};--rm-on-primary:${colors.onPrimary};--rm-danger:${colors.danger}`;
    return `<!doctype html><html dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>${Object.values(FONT_CSS).join("")}${KATEX_CSS}:root{${vars}}html,body{margin:0;padding:0;background:transparent}</style></head>
<body><div id="c"></div><script>${MATHLIVE_JS}</script><script>${EDITOR_JS}</script><script>
daneshMount(${literal({ value, label, testId: testID ?? "rich", font: family, compact: !!compact, maxLength })});
window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
</script></body></html>`;
  });
  const run = (code: string) => web.current?.injectJavaScript(`try{${code}}catch(e){};true;`);

  useEffect(() => {
    if (ready && current.current !== value) {
      current.current = value;
      run(`daneshEditor.setValue(${literal(value)})`);
    }
  }, [value, ready]);
  useEffect(() => {
    if (ready) run(`daneshEditor.setFont(${literal(family)})`);
  }, [family, ready]);

  return (
    <View style={{ gap: 4, alignSelf: "stretch", flexGrow: 1 }}>
      <T variant="small" tone="muted">{label}</T>
      <View testID={testID} style={{ height, alignSelf: "stretch" }}>
        <WebView
          ref={web}
          source={{ html: page }}
          originWhitelist={["about:*"]}
          keyboardDisplayRequiresUserAction={false}
          scrollEnabled={false}
          onMessage={(e) => {
            const message = JSON.parse(e.nativeEvent.data) as { ready?: boolean; value?: string; height?: number };
            if (message.ready) setReady(true);
            if (typeof message.height === "number") setHeight(Math.max(60, Math.min(1600, message.height)));
            if (typeof message.value === "string") {
              current.current = message.value;
              onChangeText(message.value);
            }
          }}
          style={{ backgroundColor: "transparent" }}
        />
      </View>
    </View>
  );
}
