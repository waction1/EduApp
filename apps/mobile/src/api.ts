import { createApi } from "@danesh/shared";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export const isWeb = Platform.OS === "web";
export const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? (isWeb ? "" : "http://10.0.2.2:8080");

const REFRESH = "danesh.refresh";

export const api = createApi({
  baseUrl: BASE_URL,
  mode: isWeb ? "web" : "mobile",
  readCookie: (name) => (typeof document === "undefined" ? "" : (document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1] ?? "")),
  store: {
    get: async () => (isWeb ? null : SecureStore.getItemAsync(REFRESH)),
    set: async (value) => {
      if (isWeb) return;
      if (value) await SecureStore.setItemAsync(REFRESH, value);
      else await SecureStore.deleteItemAsync(REFRESH);
    },
  },
});

/** Non-secret preferences (theme). */
export const prefs = {
  get: async (key: string) => (isWeb ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key)),
  set: async (key: string, value: string) => {
    if (isWeb) globalThis.localStorage?.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
};
