import { faDigits } from "@danesh/shared";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useTheme } from "./theme";
import { MONO, T } from "./ui";

/** Left-to-right Python editor with line numbers. */
export function CodeEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  const lines = value.split("\n").length;
  const text = { fontFamily: MONO, fontSize: 13, lineHeight: 20 } as const;
  const height = Math.max(12, lines + 1) * 20 + 16;
  return (
    <View style={{ gap: 4 }}>
      <T variant="small" tone="muted">کد پایتون</T>
      <View style={{ flexDirection: "row", direction: "ltr", backgroundColor: colors.code, borderColor: colors.border, borderWidth: 1, borderRadius: 12 }}>
        <Text accessible={false} style={[text, { color: colors.muted, padding: 8, textAlign: "right" }]}>
          {Array.from({ length: lines }, (_, i) => faDigits(i + 1)).join("\n")}
        </Text>
        <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
          <TextInput
            testID="code"
            accessibilityLabel="ویرایشگر کد"
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            value={value}
            onChangeText={onChange}
            style={[text, { flex: 1, minWidth: 640, height, padding: 8, color: colors.text, textAlign: "left", writingDirection: "ltr", textAlignVertical: "top" }]}
          />
        </ScrollView>
      </View>
    </View>
  );
}
