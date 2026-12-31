import { faNumber } from "@danesh/shared";
import { router, usePathname, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "./api";
import { useSession } from "./session";
import { useTheme } from "./theme";
import { BOLD, FONT, Icon, type IconName } from "./ui";
import { useEvents } from "./useEvents";

interface Item { path: string; label: string; testID: string; icon: IconName; active: IconName }
const HOME: Item = { path: "/", label: "خانه", testID: "home", icon: "home-outline", active: "home" };
const INBOX: Item = { path: "/inbox", label: "پیام‌ها", testID: "inbox", icon: "chatbubbles-outline", active: "chatbubbles" };
const BELL: Item = { path: "/notifications", label: "اعلان‌ها", testID: "notifications", icon: "notifications-outline", active: "notifications" };
const ACCOUNT: Item = { path: "/account", label: "حساب", testID: "account", icon: "person-circle-outline", active: "person-circle" };
const ADMIN: Item = { path: "/admin", label: "مدیریت", testID: "home", icon: "shield-checkmark-outline", active: "shield-checkmark" };

/** Side rail on wide screens, bottom bar on phones. */
export function AppNav({ wide }: { wide: boolean }) {
  const { user } = useSession();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(() => {
    void api.request<{ unread: number }>("/notifications").then((r) => setUnread(r.unread)).catch(() => undefined);
  }, []);
  useEffect(refresh, [refresh, path]);
  useEvents((e) => e.type === "notification" && refresh());
  if (!user) return null;
  const items = user.role === "admin" ? [ADMIN, BELL, ACCOUNT] : [HOME, INBOX, BELL, ACCOUNT];
  return (
    <View accessibilityRole="tablist" style={{
      flexDirection: wide ? "column" : "row", backgroundColor: colors.surface, borderColor: colors.border, gap: 4,
      ...(wide
        ? { width: 104, paddingTop: 20 + insets.top, paddingHorizontal: 10, borderStartWidth: 0, borderEndWidth: 1 }
        : { paddingTop: 6, paddingBottom: 6 + insets.bottom, paddingHorizontal: 8, borderTopWidth: 1 }),
    }}>
      {wide && (
        <View style={{ alignItems: "center", marginBottom: 20 }}>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.hero, alignItems: "center", justifyContent: "center" }}>
            <Icon name="school" size={26} color={colors.onHero} />
          </View>
        </View>
      )}
      {items.map((item) => {
        const current = path === item.path;
        const count = item === BELL ? unread : 0;
        return (
          <Pressable key={item.path} testID={item.testID} accessibilityRole="tab" accessibilityState={{ selected: current }}
            accessibilityLabel={count ? `${item.label}، ${faNumber(count, 0)} خوانده‌نشده` : item.label}
            onPress={() => !current && router.push(item.path as Href)}
            style={({ pressed }) => ({ flex: wide ? undefined : 1, minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 4, backgroundColor: current ? colors.primarySoft : "transparent", opacity: pressed ? 0.7 : 1 })}>
            <View>
              <Icon name={current ? item.active : item.icon} size={22} color={current ? colors.primary : colors.muted} />
              {count > 0 && (
                <View style={{ position: "absolute", top: -6, left: -12, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: BOLD, fontSize: 10, color: colors.surface }}>{faNumber(Math.min(count, 99), 0)}</Text>
                </View>
              )}
            </View>
            <Text style={{ fontFamily: current ? BOLD : FONT, fontSize: 11, color: current ? colors.primary : colors.muted }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
