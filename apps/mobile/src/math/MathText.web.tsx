import { fontOf, hasMath, KATEX_OPTIONS, parseMathText, RICH_MATH_CSS, richMathHtml } from "@danesh/shared";
import katex from "katex";
import "katex/contrib/mhchem";
import { createElement, useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../theme";
import { T } from "../ui";
import { KATEX_CSS } from "./generated/katexCss";
import type { MathTextProps } from "./types";

export function ensureMathStyles() {
  if (typeof document === "undefined" || document.getElementById("danesh-math-css")) return;
  const style = document.createElement("style");
  style.id = "danesh-math-css";
  style.textContent = KATEX_CSS + RICH_MATH_CSS;
  document.head.appendChild(style);
}

const render = (latex: string, display: boolean) => katex.renderToString(latex, { ...KATEX_OPTIONS, displayMode: display });

/** Text with formulas. The only innerHTML in the app: user text is escaped and KaTeX runs untrusted. */
export function MathText({ children, variant = "body", tone, testID, prefix = "", font }: MathTextProps) {
  const { colors } = useTheme();
  const source = prefix + children;
  const html = useMemo(() => (hasMath(source) ? richMathHtml(source, render) : null), [source]);
  if (html === null) {
    return <T testID={testID} selectable variant={variant} tone={tone} style={font ? { fontFamily: fontOf(font).family } : undefined}>{parseMathText(source).map((s) => s.value).join("")}</T>;
  }
  ensureMathStyles();
  const size = variant === "small" ? 13 : variant === "heading" ? 18 : 15;
  return (
    <View testID={testID} style={{ minWidth: 0, alignSelf: "stretch" }}>
      {createElement("div", {
        dir: "rtl",
        style: { fontFamily: fontOf(font).family, fontSize: size, lineHeight: 2.1, color: colors[tone ?? "text"], textAlign: "right", overflowWrap: "anywhere" },
        dangerouslySetInnerHTML: { __html: html },
      })}
    </View>
  );
}
