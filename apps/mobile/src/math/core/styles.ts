/** Styles of the rich editor. Colours come from CSS variables so every host can theme it. */
export const EDITOR_CSS = `
.rm-editor{--rm-font:Vazirmatn;display:flex;flex-direction:column;gap:8px;font-family:var(--rm-font),Vazirmatn,sans-serif;color:var(--rm-text,#141a2e);min-width:0;text-align:right}
.rm-box{min-height:96px;padding:12px 14px;border:1.5px solid var(--rm-border,#e3e6f0);border-radius:16px;background:var(--rm-soft,#f7f8fd);font-size:16px;line-height:2.4;white-space:pre-wrap;overflow-wrap:anywhere;outline:none;transition:border-color .15s,box-shadow .15s;font-family:inherit;position:relative;cursor:text}
.rm-compact .rm-box{min-height:52px;padding:8px 12px}
.rm-box:focus,.rm-box:focus-within{border-color:var(--rm-primary,#4f46e5);box-shadow:0 0 0 4px color-mix(in srgb,var(--rm-primary,#4f46e5) 14%,transparent)}
.rm-box.rm-is-empty::before{content:attr(data-placeholder);color:var(--rm-muted,#515c77);opacity:.7;position:absolute;pointer-events:none}
.rm-chip{display:inline-block;direction:ltr;unicode-bidi:isolate;vertical-align:middle;padding:0 5px;margin:0 2px;border-radius:9px;cursor:pointer;line-height:1.6;white-space:normal;max-width:100%;user-select:none}
.rm-chip:hover{background:color-mix(in srgb,var(--rm-primary,#4f46e5) 10%,transparent)}
.rm-chip.rm-display{display:block;text-align:center;margin:4px 0;padding:6px}
.rm-chip.rm-active{background:var(--rm-surface,#fff);box-shadow:0 0 0 2px var(--rm-primary,#4f46e5);user-select:auto}
.rm-chip .katex-display{margin:0}
.rm-empty{color:var(--rm-primary,#4f46e5);padding:0 8px}
.rm-chip math-field{min-width:56px;font-size:1.25em;border:none;background:transparent;color:inherit;outline:none;padding:2px 4px;--primary:var(--rm-primary,#4f46e5)}
math-field::part(menu-toggle),math-field::part(virtual-keyboard-toggle){display:none}
.rm-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.rm-hint,.rm-note{font-size:12px;color:var(--rm-muted,#515c77);margin:0}
.rm-panel{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:18px;background:var(--rm-surface,#fff);border:1px solid var(--rm-border,#e3e6f0);box-shadow:0 14px 34px rgba(27,31,75,.14)}
.rm-panel[hidden]{display:none}
.rm-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.rm-tabs{flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px}
.rm-tabs .rm-btn{white-space:nowrap;flex-shrink:0}
.rm-spacer{flex:1}
.rm-btn{font-family:Vazirmatn,sans-serif;font-size:13px;min-height:38px;min-width:38px;padding:4px 12px;border-radius:12px;border:1px solid transparent;background:var(--rm-soft,#f1f2fb);color:inherit;cursor:pointer}
.rm-btn:hover{border-color:var(--rm-primary,#4f46e5)}
.rm-btn[aria-pressed="true"],.rm-btn.rm-primary{background:var(--rm-primary,#4f46e5);color:var(--rm-on-primary,#fff)}
.rm-add{color:var(--rm-primary,#4f46e5);font-weight:700}
.rm-danger{color:var(--rm-danger,#b4232a)}
.rm-keys{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:210px;overflow-y:auto;padding:2px}
.rm-key .katex{white-space:nowrap;font-size:1em}
.rm-key.rm-wide{grid-column:span 2}
.rm-key{direction:ltr;min-height:46px;padding:2px 4px;font-size:15px;overflow:hidden}
.rm-chem{font-family:ui-monospace,Menlo,monospace;font-size:17px;padding:10px 12px;border-radius:12px;border:1.5px solid var(--rm-border,#e3e6f0);background:var(--rm-soft,#f7f8fd);color:inherit;outline:none}
.rm-chem:focus{border-color:var(--rm-primary,#4f46e5)}
.rm-error{color:var(--rm-danger,#b4232a);margin:0;font-size:13px}
`;
