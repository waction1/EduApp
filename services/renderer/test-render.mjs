/** Determinism + parity: the same frame renders identically, and pixels sit where the shared logic says. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { project } from "../../packages/shared/src/camera.ts";
import { renderFrame, renderVideo, validateScene } from "./render.mjs";

const scene = JSON.parse(readFileSync(process.argv[2], "utf8"));
assert.throws(() => validateScene({ ...scene, extra: 1 }));
assert.throws(() => validateScene({ ...scene, duration: 1e9 }));
await renderFrame(scene, 60, "/tmp/still-a.png");
await renderFrame(scene, 60, "/tmp/still-b.png");
assert.deepEqual(readFileSync("/tmp/still-a.png"), readFileSync("/tmp/still-b.png"), "same frame must be identical");

// Parity: where the shared projectile equations + camera say the ball is, the video has the ball's orange.
// (The ball is drawn at t = 2 s with the scene defaults; maths repeated here independently of the composition.)
const value = (id) => scene.params.find((p) => p.id === id).value;
const rad = (value("angle") * Math.PI) / 180;
const t = 2;
const ball = [value("v0") * Math.cos(rad) * t, value("v0") * Math.sin(rad) * t - (value("g") * t * t) / 2, 0];
const key = scene.video.camera;
const k = t / key[1].t, ease = k * k * (3 - 2 * k);
const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * ease);
const camera = { position: mix(key[0].position, key[1].position), target: mix(key[0].target, key[1].target) };
const at = project(camera, ball, 1280, 720);
const image = PNG.sync.read(readFileSync("/tmp/still-a.png"));
const i = (Math.round(at.y) * image.width + Math.round(at.x)) * 4;
const [r, g, b] = image.data.subarray(i, i + 3);
assert.ok(r > 120 && g > 60 && g < r && b < 90, `expected the orange ball at ${at.x},${at.y}, got rgb(${r},${g},${b})`);
console.log(`parity ok: ball pixel rgb(${r},${g},${b}) at ${Math.round(at.x)},${Math.round(at.y)}`);

const started = Date.now();
await renderVideo(scene, "/tmp/scene.mp4");
console.log(`render ok: deterministic still, video in ${Math.round((Date.now() - started) / 1000)}s`);
