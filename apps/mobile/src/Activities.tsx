import { faDate, faNumber } from "@danesh/shared";
import { router } from "expo-router";

import { useData } from "./hooks";
import { Badge, Button, Card, Row, State, T } from "./ui";

export interface Assignment { id: string; topic_id: string; title: string; body: string; due_at: string | null; max_score: number }
export interface QuizSummary {
  id: string; title: string; status: string; duration_minutes: number; opens_at: string | null; closes_at: string | null;
  max_attempts: number; question_count: number; points: number;
}

export function QuizList({ path }: { path: string }) {
  const { data, error } = useData<QuizSummary[]>(path);
  if (error) return <T tone="danger">{error}</T>;
  return (
    <>
      {data?.map((q) => (
        <Row key={q.id}>
          <Button small kind="ghost" testID={`quiz-${q.title}`} title={`آزمون: ${q.title}`} onPress={() => router.push(`/quiz/${q.id}`)} />
          <T variant="small" tone="muted">{`${faNumber(q.question_count, 0)} سؤال، ${faNumber(q.duration_minutes, 0)} دقیقه`}</T>
          {q.status === "draft" && <Badge text="پیش‌نویس" />}
        </Row>
      ))}
    </>
  );
}

export function Activities({ topicId }: { topicId: string }) {
  const { data, error, reload } = useData<Assignment[]>(`/topics/${topicId}/assignments`);
  return (
    <Card>
      <T variant="heading">تکلیف و آزمون</T>
      <State error={error} retry={reload} />
      {data?.map((a) => (
        <Row key={a.id}>
          <Button small kind="ghost" testID={`assignment-${a.title}`} title={`تکلیف: ${a.title}`} onPress={() => router.push(`/assignment/${a.id}`)} />
          {!!a.due_at && <T variant="small" tone="muted">{`مهلت ${faDate(a.due_at, true)}`}</T>}
        </Row>
      ))}
      <QuizList path={`/topics/${topicId}/quizzes`} />
    </Card>
  );
}

