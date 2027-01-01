import { hasMath, insertFormula, listFormulas, replaceFormula } from "@danesh/shared";
import { useRef, useState } from "react";
import { View, type TextInputProps } from "react-native";
import { useTheme } from "../theme";
import { Button, Field, Row, T } from "../ui";
import { FormulaEditor } from "./FormulaEditor";
import { MathText } from "./MathText";

type Target = { index: number | null; latex: string; display: boolean };

/** A text box for content with formulas: visual formula editor, editable formulas and a live preview. */
export function RichInput({ value, onChangeText, label, testID, compact, ...props }:
  Omit<TextInputProps, "value" | "onChangeText"> & { value: string; onChangeText: (v: string) => void; label: string; compact?: boolean }) {
  const { colors } = useTheme();
  const caret = useRef<number | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const formulas = listFormulas(value);

  return (
    <View style={{ gap: 6, flexGrow: 1, alignSelf: "stretch" }}>
      <Field
        testID={testID}
        label={label}
        multiline
        // a box that starts with a formula reads left to right, like the formula itself
        ltr={value.trimStart().startsWith("$")}
        {...props}
        value={value}
        onChangeText={onChangeText}
        onSelectionChange={(e) => { caret.current = e.nativeEvent.selection.end; }}
        style={[{ minHeight: compact ? 50 : 90, textAlignVertical: "top" }, props.style]}
      />
      <Row>
        <Button small kind="ghost" testID={testID ? `${testID}-formula` : "add-formula"} title="افزودن فرمول" icon="calculator-outline"
          label={`افزودن فرمول به ${label}`} onPress={() => setTarget({ index: null, latex: "", display: false })} />
        {formulas.map((f, i) => (
          <Button key={i} small kind="ghost" icon="create-outline" testID={testID ? `${testID}-edit-${i}` : undefined}
            title={`فرمول ${new Intl.NumberFormat("fa-IR").format(i + 1)}`}
            label={`ویرایش فرمول ${i + 1}: ${f.value}`}
            onPress={() => setTarget({ index: i, latex: f.value, display: f.type === "display" })} />
        ))}
      </Row>
      {hasMath(value) && (
        <View testID={testID ? `${testID}-preview` : undefined} style={{ borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, padding: 10 }}>
          <T variant="small" tone="muted">پیش‌نمایش</T>
          <MathText>{value}</MathText>
        </View>
      )}
      {target && (
        <FormulaEditor
          initial={target.latex}
          display={target.display}
          onClose={() => setTarget(null)}
          onRemove={target.index === null ? undefined : () => { onChangeText(replaceFormula(value, target.index!, "", false)); setTarget(null); }}
          onSave={(latex, display) => {
            if (target.index === null) {
              const result = insertFormula(value, caret.current ?? value.length, latex, display);
              caret.current = result.caret;
              onChangeText(result.text);
            } else onChangeText(replaceFormula(value, target.index, latex, display));
            setTarget(null);
          }}
        />
      )}
    </View>
  );
}
