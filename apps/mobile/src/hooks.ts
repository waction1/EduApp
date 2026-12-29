import { ApiError } from "@danesh/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "./api";

export const message = (error: unknown) => (error instanceof ApiError ? error.message : "خطای غیرمنتظره رخ داد");

export function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await api.request<T>(path));
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [path]);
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
