import AsyncStorage from "@react-native-async-storage/async-storage";

/** Last successful reads, so a restart without network still shows who you are and lets an exam resume. */
const PREFIX = "offline.";

export async function remember(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value)).catch(() => undefined);
}

export async function recall<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(PREFIX + key).catch(() => null);
  return raw ? (JSON.parse(raw) as T) : null;
}

/** Called on sign-out: shared devices must not show the previous person's data. */
export async function forgetAll(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(PREFIX))).catch(() => undefined);
}
