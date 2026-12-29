import { faNumber, type Param } from "@danesh/shared";
import { useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import { useTheme } from "./theme";
import { Button, T } from "./ui";

/** Left-to-right numeric slider with step buttons (also operable with a screen reader). */
export function Slider({ param, value, onChange }: { param: Param; value: number; onChange: (v: number) => void }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(1);
  const latest = useRef({ width, onChange, param });
  latest.current = { width, onChange, param };
  const snap = (raw: number) => {
    const { min, max, step } = latest.current.param;
    return Number(Math.min(max, Math.max(min, min + Math.round((raw - min) / step) * step)).toFixed(4));
  };
  const start = useRef(0);
  const set = (x: number) => {
    const { param: p, width: w, onChange: change } = latest.current;
    change(snap(p.min + (x / w) * (p.max - p.min)));
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      start.current = e.nativeEvent.locationX;
      set(start.current);
    },
    onPanResponderMove: (_, g) => set(start.current + g.dx),
  })).current;
  const percent = ((value - param.min) / (param.max - param.min)) * 100;
  const text = `${faNumber(value)} ${param.unit}`;
  return (
    <View style={{ gap: 4 }}>
      <T variant="small">{`${param.label}: ${text}`}</T>
      <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 8 }}>
        <Button small kind="ghost" title="−" label={`کاهش ${param.label}`} onPress={() => onChange(snap(value - param.step))} />
        <View
          {...pan.panHandlers}
          testID={`slider-${param.id}`}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={param.label}
          accessibilityValue={{ text }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => onChange(snap(value + (e.nativeEvent.actionName === "increment" ? 1 : -1) * param.step))}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ flex: 1, height: 44, justifyContent: "center" }}
        >
          <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: colors.border }}>
            <View style={{ width: `${percent}%`, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
            <View style={{ position: "absolute", left: `${percent}%`, top: -8, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary }} />
          </View>
        </View>
        <Button small kind="ghost" title="+" label={`افزایش ${param.label}`} onPress={() => onChange(snap(value + param.step))} />
      </View>
    </View>
  );
}
