import { describe, expect, it, vi } from "vitest";
import {
  checkMolecule, compileFormula, computeFrame, createApi, cycleBond, defaultCamera, defaultParams, faDigits, goalReached, hitTest,
  latinDigits, MOLECULES, orbit, parseJalali, toJalaliInput, physics, project, REACTIONS, shells, toJalali, unproject, videoState, type SceneDoc, type Vec3,
} from "../src";
import cases from "./formula_cases.json";

const scene = (template: SceneDoc["template"], extra: Partial<SceneDoc> = {}): SceneDoc => ({
  version: 1, template, title: "t", description: "", duration: 6, objects: [], goal: null, chemistry: {},
  params: template === "projectile" ? [
    { id: "v0", label: "", unit: "", min: 1, max: 40, step: 1, value: 20 },
    { id: "angle", label: "", unit: "", min: 5, max: 85, step: 1, value: 45 },
    { id: "g", label: "", unit: "", min: 1, max: 25, step: 0.1, value: 9.8 },
  ] : [],
  interactions: { rotate: true, zoom: true, drag: true, vectors: true, graph: true },
  video: { duration: 8, fps: 30, camera: [], params: [], labels: [], subtitles: [] },
  ...extra,
});

describe("formula parser", () => {
  it.each(cases.valid as [string, number][])("evaluates %s", (source, expected) => {
    expect(compileFormula(source, cases.variables)({ t: 2, v0: 3 })).toBeCloseTo(expected);
  });
  it.each(cases.invalid)("rejects %s", (source) => {
    expect(() => compileFormula(source, cases.variables)).toThrow();
  });
  it("limits nesting and length", () => {
    expect(() => compileFormula("(".repeat(60) + "1" + ")".repeat(60), [])).toThrow();
    expect(() => compileFormula("1+".repeat(150) + "1", [])).toThrow();
  });
});

describe("physics", () => {
  it("projectile", () => {
    const s = physics.projectile(20, 45, 10, 100);
    expect(s.range).toBeCloseTo(40);
    expect(s.x).toBeCloseTo(40);
    expect(s.y).toBeCloseTo(0);
    expect(s.maxHeight).toBeCloseTo(10);
  });
  it("pendulum conserves energy and returns after one period", () => {
    const start = physics.pendulum(2, 40, 9.8, 0);
    const later = physics.pendulum(2, 40, 9.8, start.period);
    expect(later.energyPerKg).toBeCloseTo(start.energyPerKg, 5);
    expect(later.theta).toBeCloseTo(start.theta, 3);
  });
  it("spring conserves energy", () => {
    const e = (t: number) => { const s = physics.spring(2, 30, 1.2, t); return s.kinetic + s.potential; };
    expect(e(1.37)).toBeCloseTo(e(0));
  });
  it("incline: friction holds below the critical angle", () => {
    expect(physics.incline(10, 0.5, 2, 9.8, 3).acceleration).toBe(0);
    expect(physics.incline(30, 0, 2, 10, 1).acceleration).toBeCloseTo(5);
  });
  it("collision conserves momentum; elastic also conserves energy", () => {
    const before = physics.collision(2, 1, 4, -2, 1, 0);
    const after = physics.collision(2, 1, 4, -2, 1, 5);
    expect(after.hit).toBe(true);
    expect(after.momentum).toBeCloseTo(before.momentum);
    expect(after.kinetic).toBeCloseTo(before.kinetic);
    expect(physics.collision(2, 1, 4, -2, 0, 5).v1).toBeCloseTo(2);
  });
});

describe("chemistry", () => {
  it("all preset molecules satisfy valence", () => {
    for (const molecule of Object.values(MOLECULES)) {
      expect(checkMolecule(molecule.atoms.map((a) => a.element), molecule.bonds).stable).toBe(true);
    }
  });
  it("refuses bonds beyond valence", () => {
    const elements = ["H", "H", "O"];
    const one = cycleBond(elements, [], 0, 2).bonds;
    expect(cycleBond(elements, one, 0, 1).error).toContain("هیدروژن");
    expect(cycleBond(elements, one, 0, 2).bonds).toEqual([]);
    expect(checkMolecule(elements, cycleBond(elements, one, 1, 2).bonds).stable).toBe(true);
  });
  it("reactions conserve atoms and end in satisfied molecules", () => {
    for (const r of Object.values(REACTIONS)) {
      expect(checkMolecule(r.elements, r.fromBonds).atoms.every((a) => a.state === "complete" || a.used === 0)).toBe(true);
      expect(checkMolecule(r.elements, r.toBonds).atoms.every((a) => a.state === "complete")).toBe(true);
      expect(new Set(r.to.map(String)).size).toBe(r.elements.length);
    }
  });
  it("electron shells", () => expect(shells(17)).toEqual([2, 8, 7]));
});

describe("frames, camera and timeline", () => {
  it("is deterministic", () => {
    const s = scene("projectile");
    expect(computeFrame(s, {}, 1.234)).toEqual(computeFrame(s, {}, 1.234));
  });
  it("evaluates goals and custom objects with dragging", () => {
    const s = scene("projectile", {
      goal: { text: "", metric: "range", target: 40.8, tolerance: 0.1 },
      objects: [{ id: "m", shape: "box", position: ["v0", "t*2", "0"], size: 1, color: "#000000", label: "", draggable: true }],
    });
    const frame = computeFrame(s, defaultParams(s), 2);
    expect(goalReached(s, frame)).toBe(true);
    expect(frame.nodes.at(-1)!.position).toEqual([20, 4, 0]);
    expect(computeFrame(s, {}, 2, { positions: { m: [1, 1, 1] } }).nodes.at(-1)!.position).toEqual([1, 1, 1]);
  });
  it("project/unproject round-trip and drag vs orbit are exclusive", () => {
    const camera = orbit(defaultCamera(scene("molecule")), 0.4, 0.2);
    const point: Vec3 = [1, 0.5, -0.5];
    const at = project(camera, point, 800, 600)!;
    unproject(camera, at.x, at.y, point, 800, 600).forEach((v, i) => expect(v).toBeCloseTo(point[i]!));
    const nodes = [{ id: "a", position: point, size: [0.5, 0.5, 0.5] as Vec3, draggable: true }];
    expect(hitTest(camera, nodes, at.x, at.y, 800, 600)).toBe("a");
    expect(hitTest(camera, nodes, at.x + 200, at.y, 800, 600)).toBeNull();
    expect(hitTest(camera, [{ ...nodes[0]!, draggable: false }], at.x, at.y, 800, 600)).toBeNull();
  });
  it("timeline interpolates parameters and restarts the simulation clock", () => {
    const s = scene("projectile", { video: { duration: 8, fps: 30, camera: [], labels: [], subtitles: [{ t: 1, end: 2, text: "x" }],
      params: [{ t: 3, id: "angle", value: 45 }, { t: 4, id: "angle", value: 65 }] } });
    expect(videoState(s, 2)).toMatchObject({ simTime: 2, params: { angle: 45 } });
    expect(videoState(s, 3.5)).toMatchObject({ simTime: 0, params: { angle: 55 } });
    expect(videoState(s, 6)).toMatchObject({ simTime: 2, params: { angle: 65 } });
    expect(videoState(s, 1.5).subtitles).toHaveLength(1);
    expect(videoState(s, 2).subtitles).toHaveLength(0);
  });
});

describe("persian and api", () => {
  it("digits and jalali dates", () => {
    expect(faDigits("a12")).toBe("a۱۲");
    expect(latinDigits("۱۲٫۵")).toBe("12.5");
    expect(toJalali(2024, 3, 20)).toEqual([1403, 1, 1]);
    expect(toJalali(2025, 3, 20)).toEqual([1403, 12, 30]);
    expect(toJalali(2026, 3, 21)).toEqual([1405, 1, 1]);
  });
  it("pre-fills edit forms with the same instant", () => {
    const iso = parseJalali("1405/07/01 09:05")!;
    expect(toJalaliInput(iso)).toBe("۱۴۰۵/۰۷/۰۱ ۰۹:۰۵");
    expect(parseJalali(toJalaliInput(iso))).toBe(iso);
  });
  it("parses jalali input and round-trips", () => {
    const date = new Date(parseJalali("۱۴۰۵/۱۰/۲۰ 08:30")!);
    expect(toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate())).toEqual([1405, 10, 20]);
    expect(date.getHours()).toBe(8);
    expect(parseJalali("1404/12/30")).toBeNull();
    expect(parseJalali("1403/12/30")).not.toBeNull();
    expect(parseJalali("abc")).toBeNull();
  });
  it("refreshes once for parallel 401s", async () => {
    let refreshed = false;
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/auth/refresh")) {
        refreshed = true;
        return Response.json({ access_token: "b", refresh_token: "r2" });
      }
      return refreshed ? Response.json({ ok: 1 }) : Response.json({ detail: "x" }, { status: 401 });
    });
    const api = createApi({ baseUrl: "", mode: "mobile", fetcher, store: { get: async () => "r1", set: async () => {} } });
    await Promise.all([api.request("/a"), api.request("/b")]);
    expect(fetcher.mock.calls.filter(([u]) => String(u).endsWith("refresh"))).toHaveLength(1);
  });
});
