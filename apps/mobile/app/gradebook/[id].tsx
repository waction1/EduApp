import { faNumber, gradebookCsv, type Gradebook, type GradeCell } from "@danesh/shared";
import { useLocalSearchParams } from "expo-router";
import { Platform, ScrollView, Share, View } from "react-native";
import { useData } from "../../src/hooks";
import { useTheme } from "../../src/theme";
import { Button, Card, Screen, State, T } from "../../src/ui";

async function exportCsv(book: Gradebook) {
  const csv = gradebookCsv(book);
  if (Platform.OS !== "web") return Share.share({ title: `${book.course}.csv`, message: csv });
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "gradebook.csv";
  link.click();
  URL.revokeObjectURL(url);
}

const cellText = (cell: GradeCell | null) =>
  !cell ? "—" : cell.status === "revision" ? "اصلاح" : cell.score === null ? "منتظر" : faNumber(cell.score, 2);

export default function GradebookPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useData<Gradebook>(`/courses/${id}/gradebook`);
  const { colors } = useTheme();
  const cell = (key: string, text: string, head = false, width = 130) => (
    <View key={key} style={{ width, padding: 10, justifyContent: "center" }}>
      <T variant="small" tone={head ? "muted" : undefined} numberOfLines={2}>{text}</T>
    </View>
  );
  return (
    <Screen title="دفتر نمره" back>
      <State loading={loading} error={error} retry={reload} empty={data?.rows.length === 0 ? "هنوز دانش‌آموزی عضو نشده است." : undefined} />
      {data && data.rows.length > 0 && (
        <>
          <T tone="muted">{data.course}</T>
          <Card style={{ padding: 0, overflow: "hidden" }}>
            <ScrollView horizontal>
              <View testID="gradebook-table">
                <View style={{ flexDirection: "row", backgroundColor: colors.surfaceAlt }}>
                  {cell("name", "دانش‌آموز", true, 150)}
                  {cell("progress", "پیشرفت", true, 90)}
                  {data.columns.map((c) => cell(c.id, `${c.title} (از ${faNumber(c.max, 2)})`, true))}
                </View>
                {data.rows.map((row) => (
                  <View key={row.id} style={{ flexDirection: "row", borderTopWidth: 1, borderColor: colors.border }}>
                    {cell("name", row.student, false, 150)}
                    {cell("progress", `${faNumber(row.progress, 0)}٪`, false, 90)}
                    {row.cells.map((value, i) => cell(data.columns[i]!.id, cellText(value)))}
                  </View>
                ))}
              </View>
            </ScrollView>
          </Card>
          <Button kind="ghost" icon="download-outline" testID="export-csv" title="خروجی CSV (اکسل)" onPress={() => exportCsv(data)} />
          <T variant="small" tone="muted">برای آزمون‌ها بهترین نمره نمایش داده می‌شود؛ «منتظر» یعنی نیازمند تصحیح شما.</T>
        </>
      )}
    </Screen>
  );
}
