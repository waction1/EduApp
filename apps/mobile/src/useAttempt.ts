import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiError } from "@danesh/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { message } from "./hooks";
import { useSession } from "./session";

export type Answer = boolean | number | string | null;
export interface Attempt {
  font: string;
  id: string; number: number; status: "in_progress" | "submitted" | "graded"; answers: Record<string, Answer>;
  questions: { id: string; type: "choice" | "boolean" | "numeric" | "essay"; text: string; points: number;
    options: { value: number; text: string }[]; answer?: Answer; awarded?: number | null }[];
  score: number | null; max_score: number; feedback: string; remaining_seconds: number; student?: string;
}

/**
 * Autosaving exam attempt. Answers are written to device storage first and synced to the server,
 * so a lost connection or a restart loses nothing. Time and score are decided by the server only.
 */
export function useAttempt(quizId: string, onFinished: () => void) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [left, setLeft] = useState(0);
  const [sync, setSync] = useState<"saved" | "saving" | "offline">("saved");
  const [error, setError] = useState<string | null>(null);
  const dirty = useRef(false);
  const latest = useRef({ attempt, answers });
  latest.current = { attempt, answers };
  const userId = useSession().user?.id ?? "";
  // "offline." prefix: wiped on sign-out. Keyed by user so nobody inherits another person's answers.
  const cacheKey = `offline.exam.${userId}.${quizId}`;

  const open = useCallback(async (value: Attempt, local?: Record<string, Answer>) => {
    const merged = { ...value.answers, ...local };
    dirty.current = !!local && Object.keys(local).length > 0;
    setAttempt(value);
    setAnswers(merged);
    setLeft(value.remaining_seconds);
    await AsyncStorage.setItem(cacheKey, JSON.stringify({ attempt: value, answers: merged, savedAt: Date.now() }));
  }, [cacheKey]);

  const start = useCallback(async () => {
    setError(null);
    const raw = await AsyncStorage.getItem(cacheKey);
    const cache = raw ? (JSON.parse(raw) as { attempt: Attempt; answers: Record<string, Answer>; savedAt: number }) : null;
    try {
      const value = await api.request<Attempt>(`/quizzes/${quizId}/attempts`, "POST");
      await open(value, cache?.attempt.id === value.id ? cache.answers : undefined);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0 && cache) {
        const elapsed = Math.floor((Date.now() - cache.savedAt) / 1000);
        await open({ ...cache.attempt, remaining_seconds: Math.max(0, cache.attempt.remaining_seconds - elapsed) }, cache.answers);
        setSync("offline");
      } else setError(message(e));
    }
  }, [quizId, cacheKey, open]);

  const answer = (id: string, value: Answer) => {
    const next = { ...latest.current.answers, [id]: value };
    dirty.current = true;
    setAnswers(next);
    void AsyncStorage.setItem(cacheKey, JSON.stringify({ attempt: { ...latest.current.attempt!, remaining_seconds: left }, answers: next, savedAt: Date.now() }));
  };

  const submit = useCallback(async () => {
    const current = latest.current;
    if (!current.attempt) return;
    try {
      await api.request(`/attempts/${current.attempt.id}/submit`, "POST", { answers: current.answers });
      await AsyncStorage.removeItem(cacheKey);
      setAttempt(null);
      setError(null);
      onFinished();
    } catch (e) {
      setError(message(e));
      setSync("offline");
    }
  }, [cacheKey, onFinished]);

  // sync loop: push unsaved answers shortly after a change and keep retrying while offline
  useEffect(() => {
    if (!attempt) return;
    const timer = setInterval(async () => {
      if (!dirty.current) return;
      dirty.current = false;
      setSync("saving");
      try {
        await api.request(`/attempts/${attempt.id}/answers`, "PUT", { answers: latest.current.answers });
        setSync("saved");
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) return void submit();
        dirty.current = true;
        setSync("offline");
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [attempt, submit]);

  useEffect(() => {
    if (!attempt) return;
    const ends = Date.now() + attempt.remaining_seconds * 1000;
    let sent = 0;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.round((ends - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0 && Date.now() - sent > 5000) {
        sent = Date.now();
        void submit();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [attempt, submit]);

  return { attempt, answers, answer, start, submit, left, sync, error };
}
