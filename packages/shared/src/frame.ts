/** SceneDoc + parameters + time → renderer-independent description. Used by the lab AND the video. */
import { checkMolecule, ELEMENTS, formulaOf, MOLECULES, REACTIONS, shells, type Bond } from "./chemistry";
import { compileFormula } from "./formula";
import * as physics from "./physics";
import type { SceneDoc, Vec3 } from "./types";

export interface Node3 {
  id: string; shape: "sphere" | "box" | "cylinder"; position: Vec3; size: Vec3; rotationZ?: number;
  color: string; label?: string; draggable?: boolean;
}
export interface Rod { id: string; from: Vec3; to: Vec3; radius: number; color: string }
export interface Arrow { id: string; from: Vec3; to: Vec3; color: string; label: string }
export interface Metric { id: string; label: string; value: number; unit: string }
export interface Frame { nodes: Node3[]; rods: Rod[]; arrows: Arrow[]; metrics: Metric[]; graph: string | null; status: string }
export interface LabState { positions?: Record<string, Vec3>; bonds?: Bond[] }
export type Params = Record<string, number>;

export const defaultParams = (scene: SceneDoc): Params => Object.fromEntries(scene.params.map((p) => [p.id, p.value]));

export const ASSUMPTIONS: Record<SceneDoc["template"], string> = {
  projectile: "بدون مقاومت هوا، g ثابت، پرتاب از سطح زمین. واحدها: متر، ثانیه.",
  pendulum: "نخ بی‌جرم و بدون کشش، بدون اصطکاک؛ حل عددی RK4. دوره تناوب با تقریب سری.",
  spring: "فنر ایده‌آل (قانون هوک)، سطح بدون اصطکاک، بدون میرایی.",
  incline: "جسم نقطه‌ای، ضریب اصطکاک ایستایی و جنبشی برابر، طول سطح ۸ متر.",
  collision: "برخورد یک‌بعدی، لحظه‌ای، بدون اصطکاک؛ ضریب بازگشت ثابت.",
  custom: "حرکت فقط از فرمول‌های معلم پیروی می‌کند؛ قانون فیزیکی اعمال نمی‌شود.",
  molecule: "مدل گوی و میله؛ اندازه‌ها و زاویه‌ها تقریبی‌اند.",
  molecule_builder: "فقط قاعده‌ی ظرفیت پیوند کووالانسی بررسی می‌شود؛ پایداری واقعی ممکن است متفاوت باشد.",
  atom: "مدل ساده‌ی بور (لایه‌ای)؛ الکترون‌ها در واقع مدار دایره‌ای ندارند.",
  reaction: "نمایش نمادین بازآرایی اتم‌ها؛ سازوکار و انرژی واقعی واکنش نشان داده نمی‌شود.",
};

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const ball = (id: string, position: Vec3, radius: number, color: string, extra: Partial<Node3> = {}): Node3 =>
  ({ id, shape: "sphere", position, size: [radius, radius, radius], color, ...extra });
const box = (id: string, position: Vec3, size: Vec3, color: string, extra: Partial<Node3> = {}): Node3 =>
  ({ id, shape: "box", position, size, color, ...extra });
const metric = (id: string, label: string, value: number, unit = ""): Metric => ({ id, label, value, unit });

function bondRods(prefix: string, positions: Vec3[], bonds: readonly Bond[], color = "#94a3b8"): Rod[] {
  return bonds.flatMap((b) => {
    const from = positions[b.a]!, to = positions[b.b]!;
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const len = Math.hypot(dx, dy) || 1;
    const normal: Vec3 = [-dy / len, dx / len, 0];
    return Array.from({ length: b.order }, (_, i) => {
      const off = (i - (b.order - 1) / 2) * 0.2;
      const shift: Vec3 = [normal[0] * off, normal[1] * off, 0];
      return { id: `${prefix}${b.a}-${b.b}-${i}`, from: add(from, shift), to: add(to, shift), radius: 0.07, color };
    });
  });
}

function path(prefix: string, points: Vec3[], radius: number, color: string): Rod[] {
  return points.slice(1).map((to, i) => ({ id: `${prefix}${i}`, from: points[i]!, to, radius, color }));
}

export function computeFrame(scene: SceneDoc, params: Params, t: number, lab: LabState = {}): Frame {
  const p = { ...defaultParams(scene), ...params };
  const frame: Frame = { nodes: [], rods: [], arrows: [], metrics: [], graph: null, status: "" };
  const { nodes, rods, arrows, metrics } = frame;
  const v = (name: string) => p[name]!;

  switch (scene.template) {
    case "projectile": {
      const s = physics.projectile(v("v0"), v("angle"), v("g"), t);
      nodes.push(box("ground", [20, -0.6, 0], [50, 0.2, 6], "#64748b"));
      nodes.push(ball("ball", [s.x, s.y, 0], 0.6, "#f59e0b", { label: "توپ" }));
      const trail = Array.from({ length: 25 }, (_, i) => {
        const q = physics.projectile(v("v0"), v("angle"), v("g"), (Math.min(t, s.flightTime) * i) / 24);
        return [q.x, q.y, 0] as Vec3;
      });
      if (t > 0) rods.push(...path("trail", trail, 0.08, "#fbbf24"));
      arrows.push({ id: "v", from: [s.x, s.y, 0], to: [s.x + s.vx * 0.25, s.y + s.vy * 0.25, 0], color: "#2563eb", label: "سرعت" });
      arrows.push({ id: "g", from: [s.x, s.y, 0], to: [s.x, s.y - v("g") * 0.25, 0], color: "#dc2626", label: "گرانش" });
      metrics.push(metric("x", "مکان افقی", s.x, "m"), metric("y", "ارتفاع", s.y, "m"), metric("speed", "تندی", s.speed, "m/s"),
        metric("range", "برد", s.range, "m"), metric("maxHeight", "اوج", s.maxHeight, "m"),
        metric("flightTime", "زمان پرواز", s.flightTime, "s"));
      frame.graph = "y";
      break;
    }
    case "pendulum": {
      const s = physics.pendulum(v("length"), v("theta0"), v("g"), t);
      const L = v("length");
      const pivot: Vec3 = [0, L + 1, 0];
      const bob: Vec3 = [L * Math.sin(s.theta), L + 1 - L * Math.cos(s.theta), 0];
      nodes.push(box("support", [0, L + 1.15, 0], [2, 0.2, 1], "#64748b"), ball("bob", bob, 0.4, "#f59e0b", { label: "وزنه" }));
      rods.push({ id: "string", from: pivot, to: bob, radius: 0.04, color: "#94a3b8" });
      const speed = s.omega * L;
      arrows.push({ id: "v", from: bob, to: add(bob, [speed * Math.cos(s.theta) * 0.35, speed * Math.sin(s.theta) * 0.35, 0]), color: "#2563eb", label: "سرعت" });
      metrics.push(metric("angle", "زاویه", (s.theta * 180) / Math.PI, "°"), metric("omega", "سرعت زاویه‌ای", s.omega, "rad/s"),
        metric("period", "دوره تناوب", s.period, "s"), metric("energy", "انرژی بر جرم", s.energyPerKg, "J/kg"));
      frame.graph = "angle";
      break;
    }
    case "spring": {
      const s = physics.spring(v("mass"), v("k"), v("amplitude"), t);
      const side = 0.5 * Math.cbrt(v("mass")) + 0.3;
      const x = s.x;
      nodes.push(box("wall", [-4.6, 1, 0], [0.3, 2.4, 1.6], "#64748b"), box("floor", [0, -0.15, 0], [10, 0.2, 2], "#64748b"),
        box("mass", [x, side / 2, 0], [side, side, side], "#f59e0b", { label: "جسم" }));
      const start = -4.45, end = x - side / 2;
      const coil = Array.from({ length: 33 }, (_, i): Vec3 => [start + ((end - start) * i) / 32, side / 2 + (i % 32 === 0 ? 0 : 0.25 * (i % 2 ? 1 : -1)), 0]);
      rods.push(...path("coil", coil, 0.045, "#94a3b8"));
      arrows.push({ id: "v", from: [x, side + 0.3, 0], to: [x + s.v * 0.3, side + 0.3, 0], color: "#2563eb", label: "سرعت" });
      arrows.push({ id: "f", from: [x, side + 0.8, 0], to: [x + s.a * v("mass") * 0.06, side + 0.8, 0], color: "#dc2626", label: "نیروی فنر" });
      metrics.push(metric("x", "جابه‌جایی", s.x, "m"), metric("speed", "سرعت", s.v, "m/s"), metric("period", "دوره تناوب", s.period, "s"),
        metric("kinetic", "انرژی جنبشی", s.kinetic, "J"), metric("potential", "انرژی پتانسیل", s.potential, "J"));
      frame.graph = "x";
      break;
    }
    case "incline": {
      const s = physics.incline(v("angle"), v("mu"), v("mass"), v("g"), t);
      const th = physics.rad(v("angle"));
      const along: Vec3 = [Math.cos(th), -Math.sin(th), 0];
      const up: Vec3 = [Math.sin(th), Math.cos(th), 0];
      const top: Vec3 = [-4 * along[0], physics.RAMP_LENGTH * Math.sin(th) + 0.2, 0];
      const at = (d: number, h: number): Vec3 => [top[0] + along[0] * d + up[0] * h, top[1] + along[1] * d + up[1] * h, 0];
      const center = at(s.distance + 0.5, 0.45);
      nodes.push(box("ramp", at((physics.RAMP_LENGTH + 1) / 2, -0.15), [physics.RAMP_LENGTH + 1, 0.3, 2], "#64748b", { rotationZ: -th }),
        box("block", center, [0.9, 0.9, 0.9], "#f59e0b", { rotationZ: -th, label: "جسم" }));
      const force = (id: string, dir: Vec3, size: number, color: string, label: string) =>
        arrows.push({ id, from: center, to: add(center, [dir[0] * size * 0.08, dir[1] * size * 0.08, 0.6]), color, label });
      force("weight", [0, -1, 0], v("mass") * v("g"), "#dc2626", "وزن");
      force("normal", up, s.normal, "#16a34a", "عمودی سطح");
      force("friction", [-along[0], -along[1], 0], s.friction, "#7c3aed", "اصطکاک");
      metrics.push(metric("acceleration", "شتاب", s.acceleration, "m/s²"), metric("speed", "تندی", s.speed, "m/s"),
        metric("distance", "مسافت", s.distance, "m"), metric("normal", "نیروی عمودی", s.normal, "N"), metric("friction", "اصطکاک", s.friction, "N"));
      frame.graph = "speed";
      break;
    }
    case "collision": {
      const s = physics.collision(v("m1"), v("m2"), v("v1"), v("v2"), v("e"), t);
      nodes.push(box("floor", [0, -0.15, 0], [20, 0.2, 2], "#64748b"),
        ball("a", [s.x1, s.r1, 0], s.r1, "#2563eb", { label: "گوی ۱" }), ball("b", [s.x2, s.r2, 0], s.r2, "#dc2626", { label: "گوی ۲" }));
      arrows.push({ id: "v1", from: [s.x1, 2.2, 0], to: [s.x1 + s.v1 * 0.3, 2.2, 0], color: "#2563eb", label: "v1" });
      arrows.push({ id: "v2", from: [s.x2, 2.7, 0], to: [s.x2 + s.v2 * 0.3, 2.7, 0], color: "#dc2626", label: "v2" });
      metrics.push(metric("v1", "سرعت گوی ۱", s.v1, "m/s"), metric("v2", "سرعت گوی ۲", s.v2, "m/s"),
        metric("momentum", "تکانه کل", s.momentum, "kg·m/s"), metric("kinetic", "انرژی جنبشی کل", s.kinetic, "J"));
      frame.graph = "v1";
      break;
    }
    case "custom":
      metrics.push(metric("t", "زمان", t, "s"));
      break;
    case "molecule":
    case "molecule_builder": {
      const builder = scene.template === "molecule_builder";
      const preset = builder ? null : MOLECULES[scene.chemistry.molecule ?? "H2O"]!;
      const elements = preset ? preset.atoms.map((a) => a.element) : (scene.chemistry.elements ?? []);
      const positions = elements.map((_, i): Vec3 => {
        if (preset) return preset.atoms[i]!.position;
        const angle = (2 * Math.PI * i) / elements.length;
        return lab.positions?.[`atom${i}`] ?? [Math.cos(angle) * 2, Math.sin(angle) * 2, 0];
      });
      const bonds = preset ? preset.bonds : (lab.bonds ?? []);
      elements.forEach((symbol, i) => nodes.push(ball(`atom${i}`, positions[i]!, ELEMENTS[symbol]!.radius, ELEMENTS[symbol]!.color,
        { label: symbol, draggable: builder })));
      rods.push(...bondRods("bond", positions, bonds));
      const check = checkMolecule(elements, bonds);
      metrics.push(metric("atoms", "تعداد اتم", elements.length), metric("bonds", "پیوندها", bonds.reduce((n, b) => n + b.order, 0)),
        metric("stable", "ظرفیت کامل", check.stable ? 1 : 0));
      frame.status = `${formulaOf(elements)} — ${check.stable ? "همه‌ی ظرفیت‌ها کامل است" : check.connected ? "ظرفیت برخی اتم‌ها خالی است" : "اتم‌ها هنوز به هم متصل نیستند"}`;
      break;
    }
    case "atom": {
      const symbol = scene.chemistry.element ?? "C";
      const element = ELEMENTS[symbol]!;
      const count = element.mass;
      for (let i = 0; i < count; i++) {
        // golden-angle spiral: deterministic packing without random numbers
        const y = count === 1 ? 0 : 1 - (2 * i) / (count - 1);
        const r = Math.sqrt(1 - y * y), a = i * 2.39996;
        const R = count === 1 ? 0 : 0.22 * Math.cbrt(count);
        const isProton = Math.floor(((i + 1) * element.z) / count) > Math.floor((i * element.z) / count);
        nodes.push(ball(`n${i}`, [R * r * Math.cos(a), 2 + R * y, R * r * Math.sin(a)], 0.22, isProton ? "#dc2626" : "#94a3b8"));
      }
      const layers = shells(element.z);
      layers.forEach((n, layer) => {
        const radius = 1.7 + layer * 1.1;
        const ring = Array.from({ length: 49 }, (_, i): Vec3 => [radius * Math.cos((i / 48) * 2 * Math.PI), 2 + radius * Math.sin((i / 48) * 2 * Math.PI), 0]);
        rods.push(...path(`shell${layer}-`, ring, 0.015, "#64748b"));
        for (let i = 0; i < n; i++) {
          const a = (2 * Math.PI * i) / n + (t * 1.2) / (layer + 1);
          nodes.push(ball(`e${layer}-${i}`, [radius * Math.cos(a), 2 + radius * Math.sin(a), 0], 0.15, "#2563eb"));
        }
      });
      metrics.push(metric("z", "عدد اتمی", element.z), metric("massNumber", "عدد جرمی", element.mass),
        metric("electrons", "الکترون", element.z), metric("outer", "الکترون لایه آخر", layers[layers.length - 1]!));
      frame.status = `${symbol} — ${element.name} — آرایش لایه‌ای ${layers.join("، ")}`;
      break;
    }
    case "reaction": {
      const r = REACTIONS[scene.chemistry.reaction ?? "water"]!;
      const progress = Math.min(1, Math.max(0, t / scene.duration));
      const move = Math.min(1, Math.max(0, (progress - 0.2) / 0.6));
      const ease = move * move * (3 - 2 * move);
      const positions = r.from.map((from, i) => from.map((c, k) => c + (r.to[i]![k]! - c) * ease) as Vec3);
      r.elements.forEach((symbol, i) => nodes.push(ball(`atom${i}`, positions[i]!, ELEMENTS[symbol]!.radius, ELEMENTS[symbol]!.color, { label: symbol })));
      if (progress < 0.35) rods.push(...bondRods("from", positions, r.fromBonds));
      if (progress > 0.65) rods.push(...bondRods("to", positions, r.toBonds));
      metrics.push(metric("progress", "پیشرفت", progress * 100, "٪"), metric("atoms", "تعداد اتم (پایسته)", r.elements.length));
      frame.status = `${r.equation} — ${r.note}`;
      frame.graph = "progress";
      break;
    }
  }

  const variables = [...scene.params.map((x) => x.id), "t"];
  for (const object of scene.objects) {
    const computed = object.position.map((source) => {
      const value = compileFormula(source, variables)({ ...p, t });
      return Number.isFinite(value) ? Math.max(-1000, Math.min(1000, value)) : 0;
    }) as Vec3;
    const s = object.size;
    nodes.push({ id: object.id, shape: object.shape, position: lab.positions?.[object.id] ?? computed,
      size: object.shape === "cylinder" ? [s / 3, s * 3, s / 3] : [s, s, s],
      color: object.color, label: object.label, draggable: object.draggable });
  }
  return frame;
}

export function goalReached(scene: SceneDoc, frame: Frame): boolean {
  const found = scene.goal && frame.metrics.find((m) => m.id === scene.goal!.metric);
  return !!found && Math.abs(found.value - scene.goal!.target) <= scene.goal!.tolerance + 1e-9;
}
