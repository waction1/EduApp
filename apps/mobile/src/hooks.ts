import { ApiError } from "@danesh/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "./api";
import { recall, remember } from "./offline";

export const message = (error: unknown) => (error instanceof ApiError ? error.message : "خطای غیرمنتظره رخ داد");

/** `cache` keeps the last answer on the device and serves it when there is no network. */
export function useData<T>(path: string, cache = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const value = await api.request<T>(path);
      setData(value);
      setError(null);
      if (cache) await remember(path, value);
    } catch (e) {
      const saved = cache && e instanceof ApiError && e.status === 0 ? await recall<T>(path) : null;
      if (saved) setData(saved);
      setError(message(e));
    }
  }, [path, cache]);
  useFocusEffect(useCallback(() => {
    void reload();
  }, [reload]));
  return { data, error, reload, loading: !data && !error };
}

/** Runs a mutation and keeps its error message for display. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    }
  };
  return { error, run };
}
