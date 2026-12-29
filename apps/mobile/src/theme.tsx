import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { prefs } from "./api";

const light = {
  bg: "#F6F7FB", surface: "#FFFFFF", text: "#172033", muted: "#4F5B73", primary: "#4338CA", onPrimary: "#FFFFFF",
  border: "#D9DEEA", success: "#0B6B45", danger: "#B4232A", code: "#F0F2F8",
};
const dark: typeof light = {
  bg: "#0E1117", surface: "#171C26", text: "#EDF0F7", muted: "#A9B3C7", primary: "#A5B4FC", onPrimary: "#14123A",
  border: "#2C3445", success: "#6EE7B7", danger: "#FCA5A5", code: "#10141C",
};
export type ThemeMode = "system" | "light" | "dark";

const Context = createContext({ colors: light, dark: false, mode: "system" as ThemeMode, setMode: (() => {}) as (mode: ThemeMode) => void });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, update] = useState<ThemeMode>("system");
  useEffect(() => {
    void prefs.get("theme").then((v) => v && update(v as ThemeMode));
  }, []);
  const isDark = mode === "dark" || (mode === "system" && system === "dark");
  const setMode = (value: ThemeMode) => {
    update(value);
    void prefs.set("theme", value);
  };
  return <Context.Provider value={{ colors: isDark ? dark : light, dark: isDark, mode, setMode }}>{children}</Context.Provider>;
}
export const useTheme = () => useContext(Context);
