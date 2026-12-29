import { timingSafeEqual } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { prepare, renderVideo, validateScene } from "./render.mjs";

const token = Buffer.from(process.env.RENDERER_TOKEN ?? "");
if (token.length < 16) throw new Error("RENDERER_TOKEN must be at least 16 characters");
let queue = Promise.resolve(); // one render at a time

const authorised = (value = "") => {
  const given = Buffer.from(value);
  return given.length === token.length && timingSafeEqual(given, token);
};

async function read(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 200_000) throw Object.assign(new Error("too large"), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function render(scene) {
  const dir = await mkdtemp(path.join(tmpdir(), "render-"));
  try {
    const file = path.join(dir, "out.mp4");
    await renderVideo(scene, file);
    return await readFile(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

await prepare();
createServer(async (request, response) => {
  const reply = (status, body = "", type = "text/plain") => response.writeHead(status, { "Content-Type": type }).end(body);
  if (request.method === "GET" && request.url === "/health") return reply(200, "ok");
  if (request.method !== "POST" || request.url !== "/render" || !authorised(request.headers["x-renderer-token"])) return reply(403);
  try {
    const scene = validateScene(await read(request));
    const job = queue.then(() => render(scene));
    queue = job.catch(() => undefined);
    reply(200, await job, "video/mp4");
  } catch (error) {
    console.error("render failed:", error.message);
    reply(error.status ?? 500, "render failed");
  }
}).listen(Number(process.env.PORT ?? 8200), "0.0.0.0", () => console.log("renderer ready"));
