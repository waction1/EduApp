export interface MathTextProps {
  children: string;
  variant?: "heading" | "body" | "small";
  tone?: "muted" | "danger" | "success";
  testID?: string;
  /** Plain text put before the content, e.g. a question number. */
  prefix?: string;
  /** Persian font id (see FONT_CHOICES). */
  font?: string;
}

export interface RichInputProps {
  value: string;
  onChangeText: (value: string) => void;
  label: string;
  testID?: string;
  compact?: boolean;
  /** Character limit of the stored value; exceeding it is reported under the box. */
  maxLength?: number;
  /** Persian font id (see FONT_CHOICES). */
  font?: string;
}
