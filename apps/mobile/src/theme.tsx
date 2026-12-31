import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { prefs } from "./api";

// Text/background pairs keep a contrast of at least 4.5:1 in both themes.
const light = {
  bg: "#F4F5FB", surface: "#FFFFFF", surfaceAlt: "#F7F8FD", text: "#141A2E", muted: "#515C77",
  primary: "#4F46E5", primarySoft: "#ECEBFF", onPrimary: "#FFFFFF", border: "#E3E6F0",
  success: "#0A6B45", successSoft: "#E2F6EC", danger: "#B4232A", dangerSoft: "#FDECEC",
  warn: "#8A4B00", warnSoft: "#FFF1DC", code: "#F1F3FA", hero: "#3730A3", onHero: "#FFFFFF", heroMuted: "#D9D8FF",
};
const dark: typeof light = {
  bg: "#0B0E17", surface: "#141927", surfaceAlt: "#1A2032", text: "#EDF0FA", muted: "#A7B1CA",
  primary: "#A5B4FC", primarySoft: "#252B4F", onPrimary: "#14123A", border: "#262E45",
  success: "#6EE7B7", successSoft: "#123529", danger: "#FCA5A5", dangerSoft: "#3A1C22",
  warn: "#FCD34D", warnSoft: "#382C10", code: "#0F1320", hero: "#2A2670", onHero: "#FFFFFF", heroMuted: "#C9C7FF",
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

/** A stable accent per course, so students recognise it at a glance. White text passes on each. */
const ACCENTS = ["#4F46E5", "#0F766E", "#B45309", "#BE185D", "#1D4ED8", "#6D28D9"];
export const accentFor = (id: string) => ACCENTS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % ACCENTS.length]!;
