import { faNumber } from "@danesh/shared";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Platform, Pressable, ScrollView, Text, TextInput, View,
  type TextInputProps, type TextProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "./theme";

export const FONT = "Vazirmatn";
export const BOLD = "VazirmatnBold";
export const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" });

export function T({ variant = "body", tone, style, ...props }: TextProps & { variant?: "title" | "heading" | "body" | "small"; tone?: "muted" | "danger" | "success" | "primary" }) {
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

export function Card({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 }}>
      {children}
    </View>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>{children}</View>
);

export function Button({ title, onPress, kind = "primary", disabled, label, testID, small }: {
  title: string; onPress: () => unknown; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; label?: string; testID?: string; small?: boolean;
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
        minHeight: small ? 44 : 48, minWidth: 44, paddingHorizontal: small ? 12 : 20, borderRadius: 12, alignItems: "center",
        justifyContent: "center", backgroundColor: filled ? colors.primary : "transparent", borderWidth: 1,
        borderColor: filled ? colors.primary : colors.border, opacity: disabled || busy ? 0.5 : pressed ? 0.75 : 1,
      })}
    >
      <Text style={{ fontFamily: BOLD, fontSize: small ? 13 : 15, color }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ltr, ...props }: TextInputProps & { label: string; ltr?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4, flexGrow: 1 }}>
      <T variant="small" tone="muted">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[{
          fontFamily: FONT, fontSize: 15, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 12,
          paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, backgroundColor: colors.surface,
          textAlign: ltr ? "left" : "right", writingDirection: ltr ? "ltr" : "rtl",
        }, props.style]}
      />
    </View>
  );
}

export function Badge({ text, tone = "muted" }: { text: string; tone?: "muted" | "success" | "danger" | "primary" }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderColor: colors[tone], borderWidth: 1, borderRadius: 99, paddingHorizontal: 10 }}>
      <T variant="small" tone={tone}>{text}</T>
    </View>
  );
}

export function Progress({ value }: { value: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="پیشرفت" accessibilityValue={{ min: 0, max: 100, now: value }} style={{ gap: 4 }}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" }}>
        <View style={{ width: `${value}%`, height: 8, backgroundColor: colors.success }} />
      </View>
      <T variant="small" tone="muted">{`پیشرفت ${faNumber(value, 0)}٪`}</T>
    </View>
  );
}

export function State({ loading, error, empty, retry }: { loading?: boolean; error?: string | null; empty?: string; retry?: () => void }) {
  const { colors } = useTheme();
  if (loading) return <ActivityIndicator accessibilityLabel="در حال بارگذاری" size="large" color={colors.primary} style={{ margin: 32 }} />;
  if (error) {
    return (
      <Card>
        <T tone="danger" accessibilityLiveRegion="polite">{error}</T>
        {retry && <Button title="تلاش دوباره" kind="ghost" onPress={retry} />}
      </Card>
    );
  }
  return empty ? <T tone="muted" style={{ textAlign: "center", padding: 24 }}>{empty}</T> : null;
}

export function Screen({ title, back, children, action }: { title: string; back?: boolean; children: ReactNode; action?: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== "web" }).start();
  }, [fade]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 48 + insets.bottom }}>
        <Animated.View style={{ width: "100%", maxWidth: 960, alignSelf: "center", gap: 16, opacity: fade }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {back && <Button small kind="ghost" title="→" label="بازگشت" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />}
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
