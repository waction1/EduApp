import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../theme";
import { T } from "../ui";
import { ensureMathStyles } from "./MathText.web";
import type { MathFieldHandle, MathFieldProps } from "./types";

type Mathfield = HTMLElement & {
  value: string;
  setValue(value: string, options?: object): void;
  insert(latex: string, options?: object): void;
  executeCommand(command: string): void;
  mathVirtualKeyboardPolicy: string;
  menuItems: unknown[];
};
type Library = { MathfieldElement: { new (): Mathfield; fontsDirectory: string | null; soundsDirectory: string | null } };

let loading: Promise<Library> | null = null;
/** MathLive is a same-origin script loaded on first use, so it does not weigh down the app bundle. */
function load(): Promise<Library> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/mathlive.min.js";
    script.onload = () => {
      const library = (window as unknown as { MathLive: Library }).MathLive;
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

export const MathField = forwardRef<MathFieldHandle, MathFieldProps>(function MathField({ value, onChange }, ref) {
  const { colors } = useTheme();
  const host = useRef<HTMLDivElement | null>(null);
  const field = useRef<Mathfield | null>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    ensureMathStyles();
    load().then(({ MathfieldElement }) => {
      if (!alive || !host.current) return;
      const element = new MathfieldElement();
      element.setAttribute("aria-label", "ویرایشگر بصری فرمول");
      element.setAttribute("data-testid", "mathfield");
      Object.assign(element.style, { width: "100%", fontSize: "24px", padding: "8px", border: "none", background: "transparent" });
      host.current.replaceChildren(element);
      element.mathVirtualKeyboardPolicy = "manual";
      element.menuItems = [];
      element.setValue(latest.current.value, { silenceNotifications: true });
      element.addEventListener("input", () => latest.current.onChange(element.value));
      field.current = element;
      element.focus();
    }).catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      field.current = null;
    };
  }, []);

  // Changes coming from the LaTeX source box.
  useEffect(() => {
    if (field.current && field.current.value !== value) field.current.setValue(value, { silenceNotifications: true });
  }, [value]);

  useImperativeHandle(ref, () => ({
    insert(latex) {
      const element = field.current;
      if (!element) return latest.current.onChange(latest.current.value + latex.replace(/#[?@]/g, ""));
      element.focus();
      element.insert(latex, { selectionMode: "placeholder" });
      latest.current.onChange(element.value);
    },
    command(name) {
      field.current?.focus();
      field.current?.executeCommand(name);
      if (field.current) latest.current.onChange(field.current.value);
    },
  }), []);

  return (
    <View style={{ borderWidth: 1.5, borderColor: colors.primary, borderRadius: 14, backgroundColor: colors.surfaceAlt, minHeight: 64, justifyContent: "center" }}>
      {failed && <T tone="danger">ویرایشگر بصری بارگذاری نشد؛ از کادر LaTeX استفاده کنید.</T>}
      {createElement("div", { ref: host, dir: "ltr", style: { color: colors.text } })}
    </View>
  );
});
