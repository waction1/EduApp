export interface MathTextProps {
  children: string;
  variant?: "heading" | "body" | "small";
  tone?: "muted" | "danger" | "success";
  testID?: string;
  /** Plain text put before the content, e.g. a question number. */
  prefix?: string;
}

export interface MathFieldHandle {
  /** Inserts a palette snippet (`#?` = empty box, `#@` = selection). */
  insert(latex: string): void;
  /** A MathLive editing command, e.g. "deleteBackward" or "undo". */
  command(name: string): void;
}

export interface MathFieldProps {
  value: string;
  onChange: (latex: string) => void;
}
