import type { Job } from "@danesh/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { useEvents } from "./useEvents";
import { message } from "./hooks";

/** Job list kept fresh by WebSocket events, with polling as a fallback while work is pending. */
export function useJobs(topicId: string) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setJobs(await api.request<Job[]>(`/topics/${topicId}/jobs`));
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [topicId]);
  const pending = jobs.some((j) => j.status === "queued" || j.status === "rendering");

  useEffect(() => {
    void reload();
  }, [reload]);
  useEvents((event) => event.type === "job" && void reload());

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => void reload(), 4000);
    return () => clearInterval(timer);
  }, [pending, reload]);

  return { jobs, error, reload };
}
