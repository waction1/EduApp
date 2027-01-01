import { View } from "react-native";
import { MathText } from "./math/MathText";

export function Lesson({ body }: { body: string }) {
  return (
    <View testID="lesson">
      <MathText>{body}</MathText>
    </View>
  );
}
