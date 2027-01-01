import { PALETTE, TEMPLATES, wrapFormula } from "@danesh/shared";
import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useTheme } from "../theme";
import { Button, Field, Row, T, type IconName } from "../ui";
import { MathField } from "./MathField";
import { MathText } from "./MathText";
import type { MathFieldHandle } from "./types";

const COMMANDS: { name: string; label: string; icon: IconName }[] = [
  { name: "moveToPreviousChar", label: "حرکت به چپ", icon: "chevron-back" },
  { name: "moveToNextChar", label: "حرکت به راست", icon: "chevron-forward" },
  { name: "moveToNextPlaceholder", label: "خانه‌ی خالی بعدی", icon: "scan-outline" },
  { name: "deleteBackward", label: "پاک کردن", icon: "backspace-outline" },
  { name: "undo", label: "واگرد", icon: "arrow-undo" },
  { name: "redo", label: "ازنو", icon: "arrow-redo" },
];

export function FormulaEditor({ initial, display: initialDisplay, onSave, onRemove, onClose }: {
  initial: string;
  display: boolean;
  onSave: (latex: string, display: boolean) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [latex, setLatex] = useState(initial);
  const [display, setDisplay] = useState(initialDisplay);
  const [tab, setTab] = useState(PALETTE[1]!.id);
  const [source, setSource] = useState(false);
  const field = useRef<MathFieldHandle>(null);
  const keys = PALETTE.find((p) => p.id === tab)?.keys ?? [];

  const chip = (id: string, title: string) => (
    <Button key={id} small testID={`palette-tab-${id}`} kind={tab === id ? "primary" : "ghost"} title={title} onPress={() => setTab(id)} />
  );

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(10,14,30,0.55)", justifyContent: "center", padding: 12 }}>
        <View testID="formula-editor" accessibilityViewIsModal
          style={{ backgroundColor: colors.surface, borderRadius: 22, width: "100%", maxWidth: 720, maxHeight: "96%", alignSelf: "center", overflow: "hidden" }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <T variant="heading">ویرایشگر فرمول</T>
              <Button small kind="ghost" title="" icon="close" label="بستن ویرایشگر فرمول" onPress={onClose} />
            </Row>
            <MathField ref={field} value={latex} onChange={setLatex} />
            <Row style={{ direction: "ltr" }}>
              {COMMANDS.map((c) => <Button key={c.name} small kind="ghost" title="" icon={c.icon} label={c.label} onPress={() => field.current?.command(c.name)} />)}
            </Row>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {PALETTE.map((p) => chip(p.id, p.title))}
              {chip("templates", "فرمول‌های آماده")}
            </ScrollView>
            {tab === "templates" ? (
              <View style={{ gap: 6 }}>
                {TEMPLATES.map((t) => <Button key={t.name} small kind="ghost" title={t.name} onPress={() => field.current?.insert(t.latex)} />)}
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, direction: "ltr" }}>
                {keys.map((k) => (
                  <Pressable key={k.name} accessibilityRole="button" accessibilityLabel={k.name} testID={`key-${k.name}`}
                    onPress={() => field.current?.insert(k.insert)}
                    style={({ pressed }) => ({
                      minWidth: 52, minHeight: 48, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", borderRadius: 12,
                      borderWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.primarySoft : colors.surfaceAlt,
                    })}>
                    <View pointerEvents="none" style={{ minWidth: 36, alignItems: "center" }}>
                      <MathText variant="small">{`$${k.show}$`}</MathText>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
            <Row>
              <Button small kind="ghost" testID="formula-display" title={display ? "در خط جداگانه" : "درون متن"} icon="reorder-three-outline" onPress={() => setDisplay(!display)} />
              <Button small kind="ghost" testID="formula-source" title={source ? "بستن کد LaTeX" : "کد LaTeX"} icon="code-slash" onPress={() => setSource(!source)} />
            </Row>
            {source && <Field testID="formula-latex" label="کد LaTeX" ltr multiline autoCapitalize="none" autoCorrect={false} value={latex} onChangeText={setLatex} />}
            <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: 14, padding: 10 }}>
              <T variant="small" tone="muted">پیش‌نمایش</T>
              {latex.trim() ? <MathText testID="formula-preview">{wrapFormula(latex, true)}</MathText> : <T variant="small" tone="muted">هنوز چیزی ننوشته‌اید.</T>}
            </View>
            <Row>
              <Button testID="formula-save" title="درج فرمول" icon="checkmark" disabled={!latex.trim()} onPress={() => onSave(latex, display)} />
              <Button kind="ghost" title="انصراف" onPress={onClose} />
              {onRemove && <Button kind="danger" testID="formula-remove" title="حذف فرمول" onPress={onRemove} />}
            </Row>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
