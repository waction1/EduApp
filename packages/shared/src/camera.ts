/** Camera maths shared by the lab (orbit, hit-testing, dragging), label overlays and the video. */
import type { SceneDoc, Vec3 } from "./types";

export const FOV = 45;
export interface Camera { position: Vec3; target: Vec3 }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(...a) || 1));

function basis(camera: Camera) {
  const forward = norm(sub(camera.target, camera.position));
  const right = norm(cross(forward, [0, 1, 0]));
  return { forward, right, up: cross(right, forward) };
}

export function defaultCamera(scene: SceneDoc): Camera {
  const views: Partial<Record<SceneDoc["template"], Camera>> = {
    projectile: { position: [17, 8, 30], target: [17, 5, 0] },
    pendulum: { position: [0, 3, 12], target: [0, 2.5, 0] },
    spring: { position: [0, 4, 13], target: [0, 1, 0] },
    incline: { position: [1, 6, 16], target: [0, 2.5, 0] },
    collision: { position: [0, 6, 17], target: [0, 1, 0] },
    atom: { position: [0, 2, 13], target: [0, 2, 0] },
  };
  return views[scene.template] ?? { position: [0, 2, 11], target: [0, 0, 0] };
}

export function orbit(camera: Camera, dYaw: number, dPitch: number, zoom = 1): Camera {
  const offset = sub(camera.position, camera.target);
  const distance = Math.hypot(...offset);
  const yaw = Math.atan2(offset[0], offset[2]) + dYaw;
  const pitch = Math.max(-1.3, Math.min(1.3, Math.asin(offset[1] / distance) + dPitch));
  const d = Math.max(3, Math.min(150, distance * zoom));
  return {
    target: camera.target,
    position: add(camera.target, [d * Math.cos(pitch) * Math.sin(yaw), d * Math.sin(pitch), d * Math.cos(pitch) * Math.cos(yaw)]),
  };
}

/** World point → pixel coordinates (null when behind the camera). */
export function project(camera: Camera, point: Vec3, width: number, height: number) {
  const { forward, right, up } = basis(camera);
  const rel = sub(point, camera.position);
  const depth = dot(rel, forward);
  if (depth <= 0.1) return null;
  const scale = height / 2 / Math.tan((FOV * Math.PI) / 360) / depth;
  return { x: width / 2 + dot(rel, right) * scale, y: height / 2 - dot(rel, up) * scale, scale };
}

/** Pixel → point on the camera-facing plane through `through` (used for dragging). */
export function unproject(camera: Camera, x: number, y: number, through: Vec3, width: number, height: number): Vec3 {
  const { forward, right, up } = basis(camera);
  const depth = dot(sub(through, camera.position), forward);
  const unit = (depth * Math.tan((FOV * Math.PI) / 360)) / (height / 2);
  return add(camera.position, add(mul(forward, depth), add(mul(right, (x - width / 2) * unit), mul(up, (height / 2 - y) * unit))));
}

/** A pointer starting on a draggable object drags it; anywhere else it orbits. Never both. */
export function hitTest(camera: Camera, nodes: { id: string; position: Vec3; size: Vec3; draggable?: boolean }[],
  x: number, y: number, width: number, height: number): string | null {
  let best: { id: string; distance: number } | null = null;
  for (const node of nodes) {
    if (!node.draggable) continue;
    const at = project(camera, node.position, width, height);
    if (!at) continue;
    const distance = Math.hypot(at.x - x, at.y - y);
    if (distance <= Math.max(24, Math.max(...node.size) * at.scale) && (!best || distance < best.distance)) {
      best = { id: node.id, distance };
    }
  }
  return best?.id ?? null;
}
