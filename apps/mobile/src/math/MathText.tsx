import { fontOf, hasMath, KATEX_OPTIONS, parseMathText, RICH_MATH_CSS, richMathHtml } from "@danesh/shared";
import katex from "katex";
import "katex/contrib/mhchem";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { useTheme } from "../theme";
import { T } from "../ui";
import { FONT_CSS } from "./generated/fontsCss";
import { KATEX_CSS } from "./generated/katexCss";
import type { MathTextProps } from "./types";

const render = (latex: string, display: boolean) => katex.renderToString(latex, { ...KATEX_OPTIONS, displayMode: display });
const MEASURE = `
  const send = () => window.ReactNativeWebView.postMessage(String(document.getElementById("c").scrollHeight));
  document.fonts.ready.then(send); send(); true;`;

/** Native: formulas are rendered to static HTML by KaTeX and shown in a self-sizing, offline WebView. */
export function MathText({ children, variant = "body", tone, testID, prefix = "", font }: MathTextProps) {
  const { colors } = useTheme();
  const [height, setHeight] = useState(40);
  const source = prefix + children;
  const html = useMemo(() => (hasMath(source) ? richMathHtml(source, render) : null), [source]);
  if (html === null) {
    return <T testID={testID} selectable variant={variant} tone={tone} style={font ? { fontFamily: fontOf(font).family } : undefined}>{parseMathText(source).map((s) => s.value).join("")}</T>;
  }
  const size = variant === "small" ? 13 : variant === "heading" ? 18 : 15;
  const page = `<!doctype html><html dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
<style>${FONT_CSS[fontOf(font).family]}${KATEX_CSS}${RICH_MATH_CSS}html,body{margin:0;padding:0;background:transparent}
#c{font-family:${fontOf(font).family};font-size:${size}px;line-height:2.1;color:${colors[tone ?? "text"]};overflow-wrap:anywhere}</style></head><body><div id="c">${html}</div></body></html>`;
  return (
    <View testID={testID} style={{ height, alignSelf: "stretch" }} accessible accessibilityLabel={source.replace(/\$/g, " ")}>
      <WebView
        source={{ html: page }}
        originWhitelist={["about:*"]}
        injectedJavaScript={MEASURE}
        onMessage={(e) => setHeight(Math.max(24, Math.min(2000, Number(e.nativeEvent.data) || 40)))}
        scrollEnabled={false}
        pointerEvents="none"
        style={{ backgroundColor: "transparent" }}
      />
    </View>
  );
}
