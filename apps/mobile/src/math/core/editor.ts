/**
 * WYSIWYG Persian + formula editor (plain DOM, no framework).
 * Formulas are shown rendered inside the text itself; clicking one turns it into a math field in place.
 * The stored value stays a plain string with `$inline$` / `$$display$$`, so old content keeps working.
 * Shared by the web app, the native WebView and the Next.js demo.
 */
import katex from "katex";
import "katex/contrib/mhchem";
import { faDigits, latinDigits } from "../../../../../packages/shared/src/persian";
import { KATEX_OPTIONS, parseMathText } from "../../../../../packages/shared/src/richmath";
import { CHEM_KEYS, MATH_TABS, type EditorKey } from "./palette";

export interface MathfieldLike extends HTMLElement {
  value: string;
  position: number;
  mathVirtualKeyboardPolicy: string;
  menuItems: unknown[];
  setValue(value: string, options?: object): void;
  insert(latex: string, options?: object): void;
  executeCommand(command: string): void;
  getOffsetFromPoint(x: number, y: number, options?: object): number;
}
export type MathLiveLibrary = {
  MathfieldElement: { new (): MathfieldLike; fontsDirectory: string | null; soundsDirectory: string | null };
};

export interface RichEditorOptions {
  value: string;
  onChange: (value: string) => void;
  loadMathLive: () => Promise<MathLiveLibrary>;
  label: string;
  placeholder?: string;
  testId?: string;
  fontFamily?: string;
  compact?: boolean;
  maxLength?: number;
}
export interface RichEditorHandle {
  setValue(value: string): void;
  setFont(family: string): void;
  destroy(): void;
}

const ZWSP = "\u200B";
const CE = /^\\ce\{([\s\S]*)\}$/;

const renderLatex = (latex: string, display: boolean) =>
  katex.renderToString(latex, { ...KATEX_OPTIONS, displayMode: display });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A button that never steals the focus / caret from the text or the math field. */
function button(label: string, onClick: () => void, attrs: Record<string, string> = {}) {
  const node = el("button", { type: "button", class: "rm-btn", ...attrs }, label);
  node.addEventListener("pointerdown", (e) => e.preventDefault());
  node.addEventListener("mousedown", (e) => e.preventDefault());
  node.addEventListener("click", (e) => {
    e.preventDefault();
    onClick();
  });
  return node;
}

export function createRichEditor(host: HTMLElement, options: RichEditorOptions): RichEditorHandle {
  const testId = options.testId ?? "rich";
  let value = options.value;
  let active: HTMLElement | null = null;
  let field: MathfieldLike | null = null;
  let chem: HTMLInputElement | null = null;
  let tab = MATH_TABS[0]!.id;
  let saved: Range | null = null;
  let destroyed = false;

  const root = el("div", { class: `rm-editor${options.compact ? " rm-compact" : ""}`, dir: "rtl" });
  const box = el("div", {
    class: "rm-box", contenteditable: "true", role: "textbox", "aria-multiline": "true", dir: "rtl", spellcheck: "false",
    "aria-label": options.label, "data-testid": testId, "data-placeholder": options.placeholder ?? "بنویسید…",
  });
  const panel = el("div", { class: "rm-panel", "data-testid": "formula-editor" });
  panel.hidden = true;
  const bar = el("div", { class: "rm-bar" });
  bar.append(button("∑ افزودن فرمول", () => addFormula(), { "data-testid": `${testId}-formula`, class: "rm-btn rm-add" }));
  bar.append(el("span", { class: "rm-hint" }, "برای ویرایش، روی خود فرمول بزنید"));
  const limit = el("span", { class: "rm-error", role: "alert" });
  limit.hidden = true;
  bar.append(limit);
  const checkLimit = () => {
    const over = options.maxLength ? value.length - options.maxLength : 0;
    limit.hidden = over <= 0;
    limit.textContent = over > 0 ? `متن ${faDigits(over)} نویسه بیش از حد مجاز است` : "";
  };
  root.append(box, bar, panel);
  host.replaceChildren(root);
  if (options.fontFamily) root.style.setProperty("--rm-font", options.fontFamily);

  function makeChip(latex: string, display: boolean) {
    const chip = el("span", {
      class: `rm-chip${display ? " rm-display" : ""}`, contenteditable: "false", dir: "ltr",
      "data-latex": latex, "data-display": display ? "1" : "",
    });
    paint(chip);
    return chip;
  }

  function paint(chip: HTMLElement) {
    const latex = chip.dataset.latex ?? "";
    const empty = !latex || latex === "\\ce{}";
    chip.innerHTML = empty ? '<span class="rm-empty">□</span>' : renderLatex(latex, chip.dataset.display === "1");
    chip.setAttribute("role", "button");
    chip.setAttribute("tabindex", "0");
    chip.setAttribute("aria-label", `ویرایش فرمول ${latex}`);
  }

  function nodesFor(source: string): Node[] {
    const nodes: Node[] = [];
    for (const segment of parseMathText(source)) {
      if (segment.type === "text") nodes.push(document.createTextNode(segment.value));
      else nodes.push(makeChip(segment.value, segment.type === "display"), document.createTextNode(ZWSP));
    }
    return nodes;
  }

  function serialize(): string {
    let out = "";
    const walk = (parent: Node) => {
      parent.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          out += (node.textContent ?? "").replace(/\u200B/g, "").replace(/\u00a0/g, " ").replace(/\$/g, "\\$");
        } else if (node instanceof HTMLElement) {
          if (node.classList.contains("rm-chip")) {
            const latex = (node.dataset.latex ?? "").trim();
            if (!latex || latex === "\\ce{}") return;
            const d = node.dataset.display === "1" ? "$$" : "$";
            if (/\\$/.test(out)) out += " ";
            out += `${d}${latex.replace(/\n/g, " ")}${d}`;
          } else if (node.tagName === "BR") {
            if (node !== parent.lastChild) out += "\n";
          } else {
            if (out && !out.endsWith("\n")) out += "\n";
            walk(node);
          }
        }
      });
    };
    walk(box);
    return out;
  }

  function emit() {
    const next = serialize();
    box.classList.toggle("rm-is-empty", !next && !box.querySelector(".rm-chip"));
    if (next !== value) {
      value = next;
      checkLimit();
      options.onChange(next);
    }
  }

  function render(source: string) {
    box.replaceChildren(...nodesFor(source));
    box.classList.toggle("rm-is-empty", !source);
  }

  const inBox = (range: Range) => {
    const start = range.startContainer;
    const element = start instanceof Element ? start : start.parentElement;
    return box.contains(start) && !element?.closest(".rm-chip");
  };

  function onSelection() {
    const selection = document.getSelection();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      if (inBox(range)) saved = range.cloneRange();
    }
  }

  function caret(): Range {
    if (saved && inBox(saved)) return saved;
    const range = document.createRange();
    range.selectNodeContents(box);
    range.collapse(false);
    return range;
  }

  function setCaret(node: Node, offset: number) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    box.focus({ preventScroll: true });
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    saved = range.cloneRange();
  }

  function insertNodes(nodes: Node[]) {
    const range = caret();
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    nodes.forEach((n) => fragment.appendChild(n));
    range.insertNode(fragment);
    const last = nodes[nodes.length - 1];
    if (last) setCaret(last, last.nodeType === Node.TEXT_NODE ? (last.textContent ?? "").length : last.childNodes.length);
  }

  function addFormula() {
    close(true);
    const chip = makeChip("", false);
    insertNodes([chip, document.createTextNode(ZWSP)]);
    open(chip);
  }

  /** Turns a rendered formula into an editor, in place. */
  function open(chip: HTMLElement, point?: { x: number; y: number }) {
    if (active === chip) return;
    close(false);
    active = chip;
    const before = chip.getBoundingClientRect();
    const ratio = point && before.width ? (point.x - before.left) / before.width : 1;
    chip.classList.add("rm-active");
    panel.hidden = false;
    const latex = chip.dataset.latex ?? "";
    if (CE.test(latex)) return openChem(chip);
    drawPanel();
    options.loadMathLive().then(({ MathfieldElement }) => {
      if (destroyed || active !== chip || CE.test(chip.dataset.latex ?? "")) return;
      const mf = new MathfieldElement();
      mf.setAttribute("data-testid", "mathfield");
      mf.setAttribute("aria-label", "ویرایشگر فرمول");
      chip.replaceChildren(mf);
      chip.removeAttribute("role");
      chip.removeAttribute("tabindex");
      mf.mathVirtualKeyboardPolicy = "manual";
      mf.menuItems = [];
      mf.setValue(chip.dataset.latex ?? "", { silenceNotifications: true });
      field = mf;
      mf.addEventListener("input", () => {
        chip.dataset.latex = latinDigits(mf.value); // software keyboards send Persian digits without keydown
        emit();
      });
      // Arrow keys past either end leave the formula and continue the Persian text.
      mf.addEventListener("move-out", (e) => {
        e.preventDefault();
        const direction = (e as CustomEvent<{ direction: string }>).detail?.direction;
        close(true, direction === "backward");
      });
      requestAnimationFrame(() => {
        if (field !== mf) return;
        mf.focus();
        if (point) {
          const box = mf.getBoundingClientRect();
          const offset = mf.getOffsetFromPoint(box.left + ratio * box.width, box.top + box.height / 2);
          if (offset >= 0) mf.position = offset;
        }
      });
    }).catch(() => {
      panel.prepend(el("p", { class: "rm-error" }, "ویرایشگر فرمول بارگذاری نشد."));
    });
  }

  function openChem(chip: HTMLElement) {
    field = null;
    paint(chip);
    chip.classList.add("rm-active");
    drawPanel();
    chem?.focus();
  }

  function drawPanel() {
    if (!active) return;
    const chip = active;
    const isChem = CE.test(chip.dataset.latex ?? "");
    const modes = el("div", { class: "rm-row" });
    modes.append(
      button("ریاضی و فیزیک", () => switchMode(false), { "aria-pressed": String(!isChem), "data-testid": "mode-math" }),
      button("واکنش شیمیایی", () => switchMode(true), { "aria-pressed": String(isChem), "data-testid": "mode-chem" }),
      el("span", { class: "rm-spacer" }),
      button("خط جدا", () => {
        const display = chip.dataset.display !== "1";
        chip.dataset.display = display ? "1" : "";
        chip.classList.toggle("rm-display", display);
        if (!field) {
          paint(chip);
          chip.classList.add("rm-active");
        }
        emit();
        drawPanel();
      }, { "aria-pressed": String(chip.dataset.display === "1") }),
      button("حذف فرمول", () => {
        chip.dataset.latex = "";
        close(true);
      }, { class: "rm-btn rm-danger", "data-testid": "formula-delete" }),
      button("✓ پایان فرمول", () => close(true), { class: "rm-btn rm-primary", "data-testid": "formula-done" }),
    );
    panel.replaceChildren(modes);

    const keys = el("div", { class: "rm-keys", dir: "ltr" });
    const addKey = (item: EditorKey, onClick: () => void) => {
      const node = button("", onClick, { "aria-label": item.name, title: item.name, class: `rm-btn rm-key${item.show.length > 14 && !item.show.startsWith("\\begin") ? " rm-wide" : ""}` });
      if (item.show) node.innerHTML = renderLatex(item.show, false);
      else node.textContent = item.name;
      keys.append(node);
    };

    if (isChem) {
      chem = el("input", {
        class: "rm-chem", dir: "ltr", "aria-label": "متن واکنش شیمیایی", "data-testid": "chem-input",
        placeholder: "2H2 + O2 -> 2H2O", autocomplete: "off", autocapitalize: "off",
      });
      const input = chem;
      input.value = CE.exec(chip.dataset.latex ?? "")?.[1] ?? "";
      const update = () => {
        input.value = latinDigits(input.value);
        chip.dataset.latex = `\\ce{${input.value}}`;
        paint(chip);
        chip.classList.add("rm-active");
        emit();
      };
      input.addEventListener("input", update);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          close(true);
        }
      });
      for (const item of CHEM_KEYS) {
        addKey(item, () => {
          const at = input.selectionStart ?? input.value.length;
          input.setRangeText(item.insert, at, input.selectionEnd ?? at, "end");
          input.focus();
          update();
        });
      }
      panel.append(el("p", { class: "rm-note" }, "فرمول را ساده بنویسید؛ زیروندها و پیکان‌ها خودکار مرتب می‌شوند."), input, keys);
      return;
    }

    chem = null;
    const tabs = el("div", { class: "rm-row rm-tabs" });
    for (const t of MATH_TABS) {
      tabs.append(button(t.title, () => {
        tab = t.id;
        drawPanel();
      }, { "aria-pressed": String(t.id === tab), "data-testid": `palette-tab-${t.id}` }));
    }
    for (const item of MATH_TABS.find((t) => t.id === tab)!.keys) {
      addKey(item, () => {
        if (!field) return;
        field.focus();
        field.insert(item.insert, { selectionMode: "placeholder" });
        chip.dataset.latex = latinDigits(field.value);
        emit();
      });
    }
    const nav = el("div", { class: "rm-row", dir: "ltr" });
    const commands: [string, string, string][] = [
      ["←", "moveToPreviousChar", "حرکت به چپ"], ["→", "moveToNextChar", "حرکت به راست"],
      ["⇥", "moveToNextPlaceholder", "خانه‌ی خالی بعدی"], ["⌫", "deleteBackward", "پاک کردن"],
      ["↶", "undo", "واگرد"], ["↷", "redo", "ازنو"],
    ];
    for (const [symbol, command, name] of commands) {
      nav.append(button(symbol, () => {
        if (!field) return;
        field.focus();
        field.executeCommand(command);
        chip.dataset.latex = latinDigits(field.value);
        emit();
      }, { "aria-label": name, title: name }));
    }
    panel.append(tabs, keys, nav);
  }

  function switchMode(toChem: boolean) {
    const chip = active;
    if (!chip) return;
    const latex = chip.dataset.latex ?? "";
    if (CE.test(latex) === toChem) return;
    // Converting between the two syntaxes would corrupt content, so only empty formulas are converted.
    if (latex && latex !== "\\ce{}") {
      close(true);
      const next = makeChip(toChem ? "\\ce{}" : "", false);
      insertNodes([next, document.createTextNode(ZWSP)]);
      return open(next);
    }
    chip.dataset.latex = toChem ? "\\ce{}" : "";
    field = null;
    active = null;
    open(chip);
  }

  /** Leaves formula mode; optionally puts the caret next to the formula so typing can continue. */
  function close(focus: boolean, before = false) {
    const chip = active;
    if (!chip) return;
    if (field) chip.dataset.latex = latinDigits(field.value);
    active = null;
    field = null;
    chem = null;
    panel.hidden = true;
    panel.replaceChildren();
    chip.classList.remove("rm-active");
    const latex = (chip.dataset.latex ?? "").trim();
    let after = chip.nextSibling;
    if (!after || after.nodeType !== Node.TEXT_NODE) {
      after = document.createTextNode(ZWSP);
      chip.after(after);
    }
    if (!latex || latex === "\\ce{}") {
      chip.remove();
      if (focus) setCaret(after, 0);
    } else {
      paint(chip);
      if (focus) {
        if (before) {
          const index = Array.prototype.indexOf.call(box.childNodes, chip);
          setCaret(box, index);
        } else setCaret(after, after.textContent?.startsWith(ZWSP) ? 1 : 0);
      }
    }
    emit();
  }

  const chipOf = (target: EventTarget | null) =>
    target instanceof Element ? (target.closest(".rm-chip") as HTMLElement | null) : null;

  box.addEventListener("click", (e) => {
    const chip = chipOf(e.target);
    if (chip && box.contains(chip)) {
      e.preventDefault();
      open(chip, { x: e.clientX, y: e.clientY });
    }
  });

  box.addEventListener("keydown", (e) => {
    const chip = chipOf(e.target);
    if (chip) {
      if (chip !== active && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        open(chip);
      } else if (chip === active && (e.key === "Enter" || e.key === "Escape")) {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      } else if (field && /^[۰-۹٠-٩]$/.test(e.key)) {
        // Persian keyboard inside a formula: store Latin digits (the font shows them in Persian).
        e.preventDefault();
        e.stopPropagation();
        field.insert(latinDigits(e.key));
        chip.dataset.latex = latinDigits(field.value);
        emit();
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const text = document.createTextNode("\n" + ZWSP);
      insertNodes([text]);
      emit();
    } else if (e.key === "Backspace") {
      const selection = document.getSelection();
      const node = selection?.anchorNode;
      if (!selection?.isCollapsed || !node || node.nodeType !== Node.TEXT_NODE) return;
      const head = (node.textContent ?? "").slice(0, selection.anchorOffset);
      const previous = node.previousSibling;
      if (!head.replace(/\u200B/g, "") && previous instanceof HTMLElement && previous.classList.contains("rm-chip")) {
        e.preventDefault();
        previous.remove();
        emit();
      }
    }
  }, true);

  box.addEventListener("input", () => emit());
  box.addEventListener("paste", (e) => {
    if (chipOf(e.target)) return;
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    if (!text) return;
    insertNodes(nodesFor(text.replace(/\r\n?/g, "\n")));
    emit();
  });
  box.addEventListener("drop", (e) => e.preventDefault());

  const outside = (e: Event) => {
    if (!active) return;
    const path = e.composedPath();
    if (path.includes(panel) || path.includes(active)) return;
    close(false);
  };
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("selectionchange", onSelection);

  render(value);

  return {
    setValue(next) {
      if (next === value || next === serialize()) {
        value = next;
        return;
      }
      close(false);
      value = next;
      saved = null;
      render(next);
    },
    setFont(family) {
      root.style.setProperty("--rm-font", family);
    },
    destroy() {
      destroyed = true;
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("selectionchange", onSelection);
      root.remove();
    },
  };
}
