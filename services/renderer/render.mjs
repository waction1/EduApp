import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import Ajv from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const schema = JSON.parse(readFileSync(require.resolve("../../packages/shared/scene.schema.json"), "utf8"));
const validate = new Ajv({ strict: false }).compile(schema);
// Software WebGL: works on servers without a GPU.
const chromiumOptions = { gl: "swangle" };
let serveUrl;

export function validateScene(scene) {
  if (!validate(scene)) throw Object.assign(new Error("invalid scene"), { status: 422 });
  return scene;
}

export async function prepare() {
  await ensureBrowser();
  serveUrl ??= process.env.BUNDLE_DIR ?? (await bundle({ entryPoint: path.join(here, "src/index.tsx"), publicDir: path.join(here, "public") }));
  return serveUrl;
}

async function composition(scene) {
  await prepare();
  const inputProps = { scene: validateScene(scene) };
  return { inputProps, composition: await selectComposition({ serveUrl, id: "scene", inputProps, chromiumOptions }) };
}

export async function renderVideo(scene, outputLocation) {
  const data = await composition(scene);
  await renderMedia({ ...data, serveUrl, codec: "h264", outputLocation, chromiumOptions, concurrency: 1, muted: true, timeoutInMilliseconds: 60_000 });
}

export async function renderFrame(scene, frame, output) {
  const data = await composition(scene);
  await renderStill({ ...data, serveUrl, frame, output, chromiumOptions });
}
