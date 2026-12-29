import {
  ASSUMPTIONS, computeFrame, cycleBond, defaultCamera, defaultParams, faNumber, goalReached, hitTest, orbit, project, unproject,
  type Bond, type Camera, type LabState, type SceneDoc, type Vec3,
} from "@danesh/shared";
import { SceneContents } from "@danesh/shared/render";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, View } from "react-native";
import SceneCanvas from "./SceneCanvas";
import { Slider } from "./Slider";
import { useTheme } from "./theme";
import { Button, Card, Row, T } from "./ui";

function Graph({ values, label }: { values: number[]; label: string }) {
  const { colors } = useTheme();
  const low = Math.min(0, ...values), high = Math.max(0.001, ...values);
  return (
    <View accessibilityLabel={`نمودار ${label}`} testID="graph" style={{ gap: 4 }}>
      <T variant="small" tone="muted">{`نمودار زنده‌ی ${label} بر حسب زمان (از ${faNumber(low)} تا ${faNumber(high)})`}</T>
      <View style={{ height: 80, flexDirection: "row", direction: "ltr", gap: 1, borderColor: colors.border, borderWidth: 1 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1 }}>
            <View style={{ position: "absolute", left: 0, right: 0, bottom: `${((v - low) / (high - low)) * 95}%`, height: 3, backgroundColor: colors.primary }} />
          </View>
        ))}
      </View>
    </View>
  );
}

export type LabSnapshot = LabState & { params?: Record<string, number> };

export function SceneLab({ scene, initial, onState }: { scene: SceneDoc; initial?: LabSnapshot; onState?: (state: LabSnapshot) => void }) {
  const { colors } = useTheme();
  const [params, setParams] = useState(() => ({ ...defaultParams(scene), ...initial?.params }));
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [vectors, setVectors] = useState(scene.interactions.vectors);
  const [camera, setCamera] = useState<Camera>(() => defaultCamera(scene));
  const [lab, setLab] = useState<LabState>({ positions: initial?.positions, bonds: initial?.bonds });
  const report = useRef(onState);
  report.current = onState;
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });

  useEffect(() => report.current?.({ ...lab, params }), [lab, params]);

  const frame = useMemo(() => computeFrame(scene, params, t, lab), [scene, params, t, lab]);
  const state = useRef({ frame, camera, size, selected, lab });
  state.current = { frame, camera, size, selected, lab };

  useEffect(() => {
    if (!playing) return;
    let last = Date.now();
    let id = requestAnimationFrame(function tick() {
      const now = Date.now();
      const dt = ((now - last) / 1000) * (slow ? 0.25 : 1);
      last = now;
      setT((value) => Math.min(scene.duration, value + dt));
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, slow, scene.duration]);
  useEffect(() => {
    if (t >= scene.duration) setPlaying(false);
  }, [t, scene.duration]);

  const tap = (id: string | null) => {
    const previous = state.current.selected;
    if (scene.template === "molecule_builder" && previous && id && previous !== id) {
      const elements = scene.chemistry.elements ?? [];
      const index = (s: string) => Number(s.replace("atom", ""));
      const result = cycleBond(elements, state.current.lab.bonds ?? [], index(previous), index(id));
      setNotice(result.error);
      setLab((l) => ({ ...l, bonds: result.bonds as Bond[] }));
      setSelected(null);
    } else setSelected(id);
  };

  const gesture = useRef({ dragging: null as string | null, through: [0, 0, 0] as Vec3, x: 0, y: 0, dx: 0, dy: 0, pinch: 0 });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const { frame: f, camera: c, size: s } = state.current;
      const { locationX: x, locationY: y } = e.nativeEvent;
      const hit = scene.interactions.drag ? hitTest(c, f.nodes, x, y, s.width, s.height) : null;
      const node = f.nodes.find((n) => n.id === hit);
      // decided once, at touch start: a gesture either drags an object or moves the camera
      gesture.current = { dragging: hit, through: node?.position ?? [0, 0, 0], x, y, dx: 0, dy: 0, pinch: 0 };
    },
    onPanResponderMove: (e, g) => {
      const current = gesture.current;
      const { camera: c, size: s } = state.current;
      const touches = e.nativeEvent.touches;
      if (!current.dragging && touches.length === 2 && scene.interactions.zoom) {
        const distance = Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY);
        if (current.pinch) setCamera(orbit(c, 0, 0, current.pinch / distance));
        current.pinch = distance;
      } else if (current.dragging) {
        const id = current.dragging;
        const next = unproject(c, current.x + g.dx, current.y + g.dy, current.through, s.width, s.height);
        if (Math.hypot(g.dx, g.dy) > 6) setLab((l) => ({ ...l, positions: { ...l.positions, [id]: next } }));
      } else if (scene.interactions.rotate) {
        setCamera(orbit(c, -(g.dx - current.dx) * 0.008, (g.dy - current.dy) * 0.008));
      }
      current.dx = g.dx;
      current.dy = g.dy;
    },
    onPanResponderRelease: (_, g) => {
      if (Math.hypot(g.dx, g.dy) <= 6) tap(gesture.current.dragging);
    },
  })).current;

  const surface = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== "web" || !scene.interactions.zoom) return;
    const element = surface.current as unknown as HTMLElement | null;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setCamera((c) => orbit(c, 0, 0, e.deltaY > 0 ? 1.1 : 0.9));
    };
    element?.addEventListener("wheel", wheel, { passive: false });
    return () => element?.removeEventListener("wheel", wheel);
  }, [scene]);

  const reset = () => {
    setParams(defaultParams(scene));
    setT(0);
    setPlaying(false);
    setLab({});
    setSelected(null);
    setNotice(null);
    setCamera(defaultCamera(scene));
  };

  const graphMetric = scene.interactions.graph ? frame.metrics.find((m) => m.id === frame.graph) : undefined;
  const tick = Math.ceil(t * 10) / 10;
  const series = useMemo(() => {
    if (!graphMetric || tick === 0) return [];
    return Array.from({ length: 50 }, (_, i) =>
      computeFrame(scene, params, (tick * i) / 49, lab).metrics.find((m) => m.id === graphMetric.id)?.value ?? 0);
  }, [scene, params, tick, lab, graphMetric?.id]);

  const labelled = frame.nodes.filter((n) => n.label);
  return (
    <Card testID="lab">
      <T variant="heading">{scene.title}</T>
      {!!scene.description && <T tone="muted">{scene.description}</T>}
      {scene.goal && (
        <T testID="goal" tone={goalReached(scene, frame) ? "success" : "primary"} accessibilityLiveRegion="polite">
          {goalReached(scene, frame) ? "✓ هدف تمرین انجام شد: " : "هدف تمرین: "}{scene.goal.text}
        </T>
      )}
      <View style={{ height: 340, borderRadius: 12, overflow: "hidden", borderColor: colors.border, borderWidth: 1 }}
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <SceneCanvas camera={camera} background={colors.code}>
          <SceneContents frame={frame} vectors={vectors} selected={selected} />
        </SceneCanvas>
        <View ref={surface} {...pan.panHandlers} testID="lab-surface" accessibilityLabel="صحنه‌ی سه‌بعدی؛ برای چرخش بکشید"
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, direction: "ltr", ...(Platform.OS === "web" ? { touchAction: "none", userSelect: "none" } as object : null) }}>
          {labelled.map((node) => {
            const at = project(camera, node.position, size.width, size.height);
            return at && (
              <View key={node.id} pointerEvents="none" style={{ position: "absolute", left: at.x - 30, top: at.y - Math.max(...node.size) * at.scale - 26, width: 60, alignItems: "center" }}>
                <T variant="small" style={{ backgroundColor: colors.surface, paddingHorizontal: 4, borderRadius: 4 }}>{node.label}</T>
              </View>
            );
          })}
        </View>
      </View>
      {!!frame.status && <T testID="lab-status" accessibilityLiveRegion="polite">{frame.status}</T>}
      {!!notice && <T tone="danger" accessibilityLiveRegion="assertive">{notice}</T>}
      {scene.template === "molecule_builder" && <T variant="small" tone="muted">برای ساخت پیوند دو اتم را پشت سر هم لمس کنید؛ لمس دوباره مرتبه‌ی پیوند را تغییر می‌دهد.</T>}
      <Row>
        <Button small testID="play" title={playing ? "توقف" : "اجرا"} onPress={() => { if (t >= scene.duration) setT(0); setPlaying(!playing); }} />
        <Button small kind="ghost" testID="reset" title="بازنشانی" onPress={reset} />
        <Button small kind="ghost" title={slow ? "سرعت عادی" : "حرکت آهسته"} onPress={() => setSlow(!slow)} />
        {scene.interactions.vectors && <Button small kind="ghost" title={vectors ? "پنهان‌کردن بردارها" : "نمایش بردارها"} onPress={() => setVectors(!vectors)} />}
        {scene.interactions.rotate && <Button small kind="ghost" title="⟲" label="چرخش دوربین" onPress={() => setCamera(orbit(camera, 0.3, 0))} />}
        {scene.interactions.zoom && <Button small kind="ghost" title="بزرگ‌نمایی" onPress={() => setCamera(orbit(camera, 0, 0, 0.8))} />}
        {scene.interactions.zoom && <Button small kind="ghost" title="کوچک‌نمایی" onPress={() => setCamera(orbit(camera, 0, 0, 1.25))} />}
      </Row>
      <Slider param={{ id: "time", label: "زمان", unit: "s", min: 0, max: scene.duration, step: 0.05, value: 0 }} value={t}
        onChange={(v) => { setPlaying(false); setT(v); }} />
      {scene.params.map((p) => (
        <Slider key={p.id} param={p} value={params[p.id]!} onChange={(v) => { setParams((old) => ({ ...old, [p.id]: v })); setT(0); }} />
      ))}
      <Row>
        {frame.metrics.map((m) => (
          <View key={m.id} testID={`metric-${m.id}`} style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 }}>
            <T variant="small" tone="muted">{m.label}</T>
            <T>{`${faNumber(m.value)} ${m.unit}`}</T>
          </View>
        ))}
      </Row>
      {selected && (() => {
        const node = frame.nodes.find((n) => n.id === selected);
        return node ? <T variant="small">{`انتخاب‌شده: ${node.label || node.id} — مکان (${node.position.map((v) => faNumber(v)).join("، ")})`}</T> : null;
      })()}
      {series.length > 0 && <Graph values={series} label={graphMetric!.label} />}
      <T variant="small" tone="muted">فرض‌ها: {ASSUMPTIONS[scene.template]}</T>
    </Card>
  );
}
