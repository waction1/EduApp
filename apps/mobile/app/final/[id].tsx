import { router, useLocalSearchParams } from "expo-router";
import { QuizList } from "../../src/Activities";
import { QuizForm } from "../../src/forms";
import { Card, Screen } from "../../src/ui";

/** A chapter's final exam, managed by the course owner (the server rejects everyone else). */
export default function ChapterExam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen title="آزمون پایانی فصل" back>
      <Card><QuizList path={`/chapters/${id}/quizzes`} /></Card>
      <QuizForm path={`/chapters/${id}/quizzes`} onDone={() => router.back()} />
    </Screen>
  );
}
