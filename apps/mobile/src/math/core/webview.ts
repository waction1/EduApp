/** Entry point of the editor inside the native WebView (bundled by scripts/build-math-assets.mjs). */
import { createRichEditor, type MathLiveLibrary, type RichEditorHandle } from "./editor";
import { EDITOR_CSS } from "./styles";

declare global {
  interface Window {
    MathLive: MathLiveLibrary;
    ReactNativeWebView?: { postMessage(message: string): void };
    daneshEditor?: RichEditorHandle;
    daneshMount: (config: { value: string; label: string; testId: string; font: string; compact: boolean; maxLength?: number }) => void;
  }
}

window.daneshMount = (config) => {
  const post = (message: object) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  const style = document.createElement("style");
  style.textContent = EDITOR_CSS;
  document.head.appendChild(style);
  window.MathLive.MathfieldElement.fontsDirectory = null;
  window.MathLive.MathfieldElement.soundsDirectory = null;
  const host = document.getElementById("c")!;
  window.daneshEditor = createRichEditor(host, {
    value: config.value,
    label: config.label,
    testId: config.testId,
    fontFamily: config.font,
    compact: config.compact,
    maxLength: config.maxLength,
    loadMathLive: () => Promise.resolve(window.MathLive),
    onChange: (value) => post({ value }),
  });
  // The WebView grows with the content and the formula panel.
  const report = () => post({ height: Math.ceil(host.getBoundingClientRect().height) + 4 });
  new ResizeObserver(report).observe(host);
  report();
};
