import { faDate, faNumber, type ItemKind, type SectionItem } from "@danesh/shared";
import { router } from "expo-router";
import { View } from "react-native";
import { Lesson } from "./Lesson";
import { SceneLab } from "./SceneLab";
import { useTheme } from "./theme";
import { Badge, Button, Card, IconBubble, Row, T, type IconName } from "./ui";
import { VideoPlayer } from "./VideoPlayer";

export const ITEM_KINDS: Record<ItemKind, { title: string; icon: IconName; tone: "primary" | "warn" | "success" }> = {
  lesson: { title: "درسنامه", icon: "book-outline", tone: "primary" },
  assignment: { title: "تکلیف", icon: "create-outline", tone: "warn" },
  lab: { title: "آزمایش", icon: "flask-outline", tone: "success" },
};

/** The section's content exactly in the order the teacher arranged it, as a numbered path. */
export function Sequence({ items }: { items: SectionItem[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      {items.map((item, i) => {
        const kind = ITEM_KINDS[item.kind];
        return (
          <Card key={item.id} testID={`item-${item.kind}`}>
            <Row>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
                <T variant="small" style={{ color: colors.onPrimary }}>{faNumber(i + 1, 0)}</T>
              </View>
              <IconBubble name={kind.icon} tone={kind.tone} />
              <View style={{ flex: 1 }}><T variant="heading">{item.title}</T></View>
              <Badge text={kind.title} tone={kind.tone} />
            </Row>
            {item.kind === "lesson" && (
              <>
                {!!item.body && <Lesson body={item.body} font={item.font} />}
                {item.video_job_id && <VideoPlayer jobId={item.video_job_id} />}
              </>
            )}
            {item.kind === "lab" && (
              <>
                {!!item.body && <Lesson body={item.body} font={item.font} />}
                {item.scene && <SceneLab key={JSON.stringify(item.scene)} scene={item.scene} />}
                {item.scene_video_job_id && <VideoPlayer jobId={item.scene_video_job_id} />}
              </>
            )}
            {item.assignment && (
              <>
                {!!item.assignment.due_at && <T variant="small" tone="muted">{`مهلت ${faDate(item.assignment.due_at, true)}`}</T>}
                <Button small testID={`assignment-${item.assignment.title}`} title={`انجام تکلیف: ${item.assignment.title}`}
                  onPress={() => router.push(`/assignment/${item.assignment!.id}`)} />
              </>
            )}
          </Card>
        );
      })}
    </View>
  );
}
