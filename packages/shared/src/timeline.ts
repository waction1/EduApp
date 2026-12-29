/** Video timeline: a pure function of video time, so rendering is deterministic. */
import { defaultCamera, type Camera } from "./camera";
import { defaultParams, type Params } from "./frame";
import type { SceneDoc, Vec3 } from "./types";

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function videoState(scene: SceneDoc, time: number) {
  const { video } = scene;
  const params: Params = defaultParams(scene);
  let restart = 0;
  let changing = false;
  for (const { id } of scene.params) {
    const keys = video.params.filter((k) => k.id === id).sort((a, b) => a.t - b.t);
    let previous = { t: 0, value: params[id]! };
    for (const [i, key] of keys.entries()) {
      const from = i === 0 ? { t: key.t, value: previous.value } : previous;
      if (time >= key.t) {
        params[id] = key.value;
        if (from.value !== key.value) restart = Math.max(restart, key.t);
      } else {
        if (i > 0 && time > from.t && from.value !== key.value) {
          params[id] = lerp(from.value, key.value, (time - from.t) / (key.t - from.t));
          changing = true;
        }
        break;
      }
      previous = key;
    }
  }

  let camera: Camera = defaultCamera(scene);
  const keys = [...video.camera].sort((a, b) => a.t - b.t);
  if (keys.length) {
    const next = keys.findIndex((k) => k.t > time);
    if (next === 0) camera = keys[0]!;
    else if (next < 0) camera = keys[keys.length - 1]!;
    else {
      const a = keys[next - 1]!, b = keys[next]!;
      const raw = (time - a.t) / (b.t - a.t);
      const k = raw * raw * (3 - 2 * raw);
      const mix = (p: Vec3, q: Vec3) => p.map((v, i) => lerp(v, q[i]!, k)) as Vec3;
      camera = { position: mix(a.position, b.position), target: mix(a.target, b.target) };
    }
  }

  const active = <T extends { t: number; end: number }>(items: T[]) => items.filter((x) => time >= x.t && time < x.end);
  return {
    params,
    // the simulation clock restarts after every parameter change
    simTime: changing ? 0 : Math.max(0, time - restart),
    camera: { position: camera.position, target: camera.target },
    labels: active(video.labels),
    subtitles: active(video.subtitles),
  };
}
