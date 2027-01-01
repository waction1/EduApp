import NetInfo from "@react-native-community/netinfo";
import { useFonts } from "expo-font";
import { Stack, usePathname, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { I18nManager, Platform, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppNav } from "../src/AppNav";
import { SessionProvider, useSession } from "../src/session";
import { ThemeProvider, useTheme } from "../src/theme";
import { State, T } from "../src/ui";

if (Platform.OS === "web") {
  if (typeof document !== "undefined") {
    document.documentElement.dir = "rtl";
    document.documentElement.lang = "fa";
    document.title = "دانش";
  }
} else {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

function Shell() {
  const { colors, dark } = useTheme();
  const { user, ready } = useSession();
  const path = usePathname();
  const wide = useWindowDimensions().width >= 860;
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener((s) => setOffline(s.isConnected === false)), []);
  useEffect(() => {
    if (!ready) return;
    if (!user && path !== "/login") router.replace("/login");
    if (user && path === "/login") router.replace("/");
  }, [ready, user, path]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {offline && (
        <View accessibilityLiveRegion="assertive" style={{ backgroundColor: colors.danger, padding: 8 }}>
          <T variant="small" style={{ color: colors.bg, textAlign: "center" }}>اتصال اینترنت قطع است</T>
        </View>
      )}
      {/* the tree stays the same across sizes, so rotating the screen never resets the current page */}
      <View style={{ flex: 1, flexDirection: wide ? "row" : "column-reverse" }}>
        {user && path !== "/login" ? <AppNav wide={wide} /> : <View />}
        <View style={{ flex: 1 }}>
          {ready ? <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} /> : <State loading />}
        </View>
      </View>
    </View>
  );
}

export default function Layout() {
  // "Farsi Digits" builds: every number in the interface is drawn with Persian digits.
  const [loaded] = useFonts({
    Vazirmatn: require("../assets/fonts/Vazirmatn-FD-Regular.ttf"),
    VazirmatnBold: require("../assets/fonts/Vazirmatn-FD-Bold.ttf"),
    Sahel: require("../assets/fonts/Sahel-FD.ttf"),
    SahelBold: require("../assets/fonts/Sahel-Bold-FD.ttf"),
    Samim: require("../assets/fonts/Samim-FD.ttf"),
    SamimBold: require("../assets/fonts/Samim-Bold-FD.ttf"),
    Shabnam: require("../assets/fonts/Shabnam-FD.ttf"),
    ShabnamBold: require("../assets/fonts/Shabnam-Bold-FD.ttf"),
    NotoNaskh: require("../assets/fonts/NotoNaskh-FD-Regular.ttf"),
    NotoNaskhBold: require("../assets/fonts/NotoNaskh-FD-Bold.ttf"),
  });

  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <Shell />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
