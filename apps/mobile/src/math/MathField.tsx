import { RICH_MATH_CSS } from "@danesh/shared";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { useTheme } from "../theme";
import { KATEX_CSS } from "./generated/katexCss";
import { MATHLIVE_JS } from "./generated/mathliveJs";
import type { MathFieldHandle, MathFieldProps } from "./types";

/** JSON that is safe to splice into an inline script. */
const literal = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");

/** Native: MathLive inside an offline WebView; only LaTeX strings cross the bridge. */
export const MathField = forwardRef<MathFieldHandle, MathFieldProps>(function MathField({ value, onChange }, ref) {
  const { colors } = useTheme();
  const web = useRef<WebView>(null);
  const current = useRef(value);
  const [ready, setReady] = useState(false);
  const [page] = useState(() => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>${KATEX_CSS}${RICH_MATH_CSS}html,body{margin:0;background:transparent}math-field{width:100%;box-sizing:border-box;font-size:24px;padding:10px;border:none;background:transparent;color:${colors.text}}</style></head>
<body dir="ltr"><script>${MATHLIVE_JS}</script><script>
MathLive.MathfieldElement.fontsDirectory = null; MathLive.MathfieldElement.soundsDirectory = null;
window.mf = new MathLive.MathfieldElement(); document.body.appendChild(mf);
mf.mathVirtualKeyboardPolicy = "manual"; mf.menuItems = [];
mf.setValue(${literal(value)}, { silenceNotifications: true });
window.report = () => window.ReactNativeWebView.postMessage(JSON.stringify({ value: mf.value }));
mf.addEventListener("input", report);
window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
</script></body></html>`);
  const run = (code: string) => web.current?.injectJavaScript(`try{${code}}catch(e){};true;`);

  useEffect(() => {
    if (ready && current.current !== value) {
      current.current = value;
      run(`mf.setValue(${literal(value)},{silenceNotifications:true})`);
    }
  }, [value, ready]);

  useImperativeHandle(ref, () => ({
    insert: (latex) => run(`mf.focus();mf.insert(${literal(latex)},{selectionMode:"placeholder"});report()`),
    command: (name) => run(`mf.focus();mf.executeCommand(${literal(name)});report()`),
  }), []);

  return (
    <View style={{ height: 96, borderWidth: 1.5, borderColor: colors.primary, borderRadius: 14, overflow: "hidden", backgroundColor: colors.surfaceAlt }}>
      <WebView
        ref={web}
        source={{ html: page }}
        originWhitelist={["about:*"]}
        keyboardDisplayRequiresUserAction={false}
        onMessage={(e) => {
          const message = JSON.parse(e.nativeEvent.data) as { ready?: boolean; value?: string };
          if (message.ready) setReady(true);
          if (typeof message.value === "string") {
            current.current = message.value;
            onChange(message.value);
          }
        }}
        style={{ backgroundColor: "transparent" }}
      />
    </View>
  );
});
