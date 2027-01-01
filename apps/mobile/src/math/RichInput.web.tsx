import { fontOf } from "@danesh/shared";
import { createElement, useEffect, useRef } from "react";
import { View } from "react-native";
import { useTheme } from "../theme";
import { T } from "../ui";
import { createRichEditor, type MathLiveLibrary, type RichEditorHandle } from "./core/editor";
import { EDITOR_CSS } from "./core/styles";
import { ensureMathStyles } from "./MathText.web";
import type { RichInputProps } from "./types";

let loading: Promise<MathLiveLibrary> | null = null;
/** MathLive is a same-origin script loaded on first use, so it does not weigh down the app bundle. */
function loadMathLive(): Promise<MathLiveLibrary> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/mathlive.min.js";
    script.onload = () => {
      const library = (window as unknown as { MathLive: MathLiveLibrary }).MathLive;
      // Fonts come from the inlined KaTeX stylesheet; no sounds.
      library.MathfieldElement.fontsDirectory = null;
      library.MathfieldElement.soundsDirectory = null;
      resolve(library);
    };
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

function ensureEditorStyles() {
  ensureMathStyles();
  if (document.getElementById("danesh-editor-css")) return;
  const style = document.createElement("style");
  style.id = "danesh-editor-css";
  style.textContent = EDITOR_CSS;
  document.head.appendChild(style);
}

/** A text box for Persian content with formulas shown (and edited) in place. */
export function RichInput({ value, onChangeText, label, testID, compact, font, maxLength }: RichInputProps) {
  const { colors } = useTheme();
  const host = useRef<HTMLDivElement | null>(null);
  const editor = useRef<RichEditorHandle | null>(null);
  const latest = useRef({ value, onChangeText });
  latest.current = { value, onChangeText };
  const family = fontOf(font).family;

  useEffect(() => {
    if (!host.current) return;
    ensureEditorStyles();
    editor.current = createRichEditor(host.current, {
      value: latest.current.value,
      label,
      testId: testID,
      compact,
      maxLength,
      loadMathLive,
      onChange: (v) => latest.current.onChangeText(v),
    });
    return () => editor.current?.destroy();
  }, [label, testID, compact, maxLength]);
  useEffect(() => editor.current?.setValue(value), [value]);
  useEffect(() => editor.current?.setFont(family), [family]);

  return (
    <View style={{ gap: 4, alignSelf: "stretch", flexGrow: 1 }}>
      <T variant="small" tone="muted">{label}</T>
      {createElement("div", {
        ref: host,
        style: {
          "--rm-text": colors.text, "--rm-muted": colors.muted, "--rm-border": colors.border, "--rm-soft": colors.surfaceAlt,
          "--rm-surface": colors.surface, "--rm-primary": colors.primary, "--rm-on-primary": colors.onPrimary, "--rm-danger": colors.danger,
        },
      })}
    </View>
  );
}
