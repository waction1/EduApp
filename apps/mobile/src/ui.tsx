import Ionicons from "@expo/vector-icons/Ionicons";
import { faNumber } from "@danesh/shared";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Platform, Pressable, ScrollView, Text, TextInput, View, type ViewStyle,
  type TextInputProps, type TextProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "./theme";

export const FONT = "Vazirmatn";
export const BOLD = "VazirmatnBold";
export const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" });

export function T({ variant = "body", tone, style, ...props }: TextProps & { variant?: "title" | "heading" | "body" | "small"; tone?: "muted" | "danger" | "success" | "primary" | "warn" }) {
  const { colors } = useTheme();
  const size = { title: 24, heading: 18, body: 15, small: 13 }[variant];
  const bold = variant === "title" || variant === "heading";
  return (
    <Text
      accessibilityRole={bold ? "header" : undefined}
      {...props}
      style={[{ fontFamily: bold ? BOLD : FONT, fontSize: size, lineHeight: size * 1.7, color: colors[tone ?? "text"], writingDirection: "rtl" }, style]}
    />
  );
}

export type IconName = keyof typeof Ionicons.glyphMap;

/** Decorative by default: the control around it carries the accessible name. */
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={name} size={size} color={color ?? colors.muted} />
    </View>
  );
}

export function Card({ children, testID, style }: { children: ReactNode; testID?: string; style?: ViewStyle }) {
  const { colors, dark } = useTheme();
  return (
    <View testID={testID} style={[{
      backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 20, padding: 18, gap: 12,
      shadowColor: "#1B1F4B", shadowOpacity: dark ? 0 : 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: dark ? 0 : 1,
    }, style]}>
      {children}
    </View>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }, style]}>{children}</View>
);

export function Button({ title, onPress, kind = "primary", disabled, label, testID, small, icon }: {
  title: string; onPress: () => unknown; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; label?: string; testID?: string; small?: boolean; icon?: IconName;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const filled = kind === "primary";
  const color = filled ? colors.onPrimary : kind === "danger" ? colors.danger : colors.primary;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled: !!disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
      style={({ pressed }) => ({
        flexDirection: "row", gap: 6, minHeight: small ? 44 : 50, minWidth: 44, paddingHorizontal: title ? (small ? 14 : 22) : 0,
        borderRadius: 14, alignItems: "center", justifyContent: "center",
        backgroundColor: filled ? colors.primary : kind === "danger" ? colors.dangerSoft : colors.primarySoft,
        opacity: disabled || busy ? 0.45 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : icon && <Icon name={icon} size={small ? 17 : 19} color={color} />}
      {!!title && <Text style={{ fontFamily: BOLD, fontSize: small ? 13 : 15, color }}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ltr, ...props }: TextInputProps & { label: string; ltr?: boolean }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 4, flexGrow: 1 }}>
      <T variant="small" tone="muted">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        style={[{
          fontFamily: FONT, fontSize: 15, color: colors.text, borderColor: focused ? colors.primary : colors.border, borderWidth: 1.5,
          borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, minHeight: 50, backgroundColor: colors.surfaceAlt,
          textAlign: ltr ? "left" : "right", writingDirection: ltr ? "ltr" : "rtl",
        }, props.style]}
      />
    </View>
  );
}

type Tone = "muted" | "success" | "danger" | "primary" | "warn";

export function Badge({ text, tone = "muted", icon }: { text: string; tone?: Tone; icon?: IconName }) {
  const { colors } = useTheme();
  const background = { muted: colors.surfaceAlt, success: colors.successSoft, danger: colors.dangerSoft, primary: colors.primarySoft, warn: colors.warnSoft }[tone];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: background, borderRadius: 99, paddingHorizontal: 10 }}>
      {icon && <Icon name={icon} size={13} color={colors[tone]} />}
      <T variant="small" tone={tone}>{text}</T>
    </View>
  );
}

export function Progress({ value }: { value: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="پیشرفت" accessibilityValue={{ min: 0, max: 100, now: value }} style={{ gap: 4 }}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" }}>
        <View style={{ width: `${value}%`, height: 8, borderRadius: 4, backgroundColor: colors.success }} />
      </View>
      <T variant="small" tone="muted">{`پیشرفت ${faNumber(value, 0)}٪`}</T>
    </View>
  );
}

/** Rounded square with an icon, used to lead list rows and headings. */
export function IconBubble({ name, tone = "primary" }: { name: IconName; tone?: Exclude<Tone, "muted"> }) {
  const { colors } = useTheme();
  const background = { success: colors.successSoft, danger: colors.dangerSoft, primary: colors.primarySoft, warn: colors.warnSoft }[tone];
  return (
    <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: background, alignItems: "center", justifyContent: "center" }}>
      <Icon name={name} size={20} color={colors[tone]} />
    </View>
  );
}

export function State({ loading, error, empty, retry }: { loading?: boolean; error?: string | null; empty?: string; retry?: () => void }) {
  const { colors } = useTheme();
  if (loading) return <ActivityIndicator accessibilityLabel="در حال بارگذاری" size="large" color={colors.primary} style={{ margin: 32 }} />;
  if (error) {
    return (
      <Card>
        <Row><IconBubble name="alert-circle-outline" tone="danger" /><T tone="danger" accessibilityLiveRegion="polite" style={{ flex: 1 }}>{error}</T></Row>
        {retry && <Button title="تلاش دوباره" icon="refresh" kind="ghost" onPress={retry} />}
      </Card>
    );
  }
  return empty ? (
    <View style={{ alignItems: "center", gap: 8, padding: 24 }}>
      <Icon name="file-tray-outline" size={34} />
      <T tone="muted" style={{ textAlign: "center" }}>{empty}</T>
    </View>
  ) : null;
}

export function Screen({ title, back, children, action }: { title: string; back?: boolean; children: ReactNode; action?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: Platform.OS !== "web" }).start();
  }, [fade]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Animated.View style={{ width: "100%", maxWidth: 960, alignSelf: "center", gap: 16, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {back && <Button small kind="ghost" title="" icon="arrow-forward" label="بازگشت" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />}
            <View style={{ flex: 1 }}><T variant="title">{title}</T></View>
            {action}
          </View>
          {children}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

export function confirmAction(message: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(globalThis.confirm(message));
  const { Alert } = require("react-native") as typeof import("react-native");
  return new Promise((resolve) =>
    Alert.alert("تأیید", message, [
      { text: "انصراف", style: "cancel", onPress: () => resolve(false) },
      { text: "بله", style: "destructive", onPress: () => resolve(true) },
    ]),
  );
}
