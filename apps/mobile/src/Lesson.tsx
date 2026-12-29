import { prettyFormula, splitFormulas } from "@danesh/shared";
import { Text, View } from "react-native";
import { useTheme } from "./theme";
import { MONO, T } from "./ui";

export function Lesson({ body }: { body: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }} testID="lesson">
      {splitFormulas(body).map((line, i) => (
        <T key={i}>
          {line.length === 0 ? " " : line.map((part, j) =>
            part.formula ? (
              // LRI…PDI isolates keep the formula left-to-right inside right-to-left text
              <Text key={j} style={{ fontFamily: MONO, backgroundColor: colors.code }}>{`\u2066${prettyFormula(part.text)}\u2069`}</Text>
            ) : part.text)}
        </T>
      ))}
    </View>
  );
}
