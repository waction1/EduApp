import { View } from "react-native";
import { MathText } from "./math/MathText";

export function Lesson({ body, font }: { body: string; font?: string }) {
  return (
    <View testID="lesson">
      <MathText font={font}>{body}</MathText>
    </View>
  );
}
