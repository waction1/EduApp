import { FONT_CHOICES, fontOf } from "@danesh/shared";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "./theme";
import { Row, T } from "./ui";

/** Persian font of a lesson, assignment or quiz. Every choice previews itself, digits included. */
export function FontPicker({ value, onChange, label = "فونت فارسی" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T variant="small" tone="muted">{label}</T>
      <Row>
        {FONT_CHOICES.map((font) => {
          const selected = fontOf(value).id === font.id;
          return (
            <Pressable key={font.id} testID={`font-${font.id}`} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              aria-checked={selected} accessibilityLabel={`فونت ${font.title}`} onPress={() => onChange(font.id)}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, justifyContent: "center", borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : "transparent" }}>
              <Text style={{ fontFamily: font.family, fontSize: 15, color: selected ? colors.primary : colors.text }}>{`${font.title} ۱۲۳`}</Text>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}
