import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import type { Plan } from "../../../packages/scene-core/src/index.js";
import type { ProjectStore } from "./store.js";
import { AiRenderService, type AiRenderRecord, type ExternalImageRendererFn } from "./ai-render-provider.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const MANIFEST_PATH = path.join(REPO_ROOT, "apps/editor/public/showcase-renders/manifest.json");

export function computePlanRenderFingerprint(plan: Plan): string {
  const rooms = (plan.rooms || [])
    .map((r: any) => `${String(r.name || "").replace(/\s*m²/gi, "㎡").trim()}@${Math.round((r.x || 0) / 100)},${Math.round((r.y || 0) / 100)}`)
    .sort()
    .join("|");
  const furn = (plan.furniture || [])
    .map((f: any) => `${String(f.key || f.type || "")}@${Math.round((f.x || 0) / 100)},${Math.round((f.y || 0) / 100)}`)
    .sort()
    .join("|");
  return crypto.createHash("sha256").update(`${rooms}::${furn}`).digest("hex").slice(0, 16);
}

let cachedManifestMtime = -1;
let cachedManifest: Record<string, any[]> = {};

function readPrebakedManifest(): Record<string, any[]> {
  try {
    if (!fs.existsSync(MANIFEST_PATH)) return {};
    const stat = fs.statSync(MANIFEST_PATH);
    if (stat.mtimeMs !== cachedManifestMtime) {
      cachedManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) || {};
      cachedManifestMtime = stat.mtimeMs;
    }
    return cachedManifest;
  } catch {
    return {};
  }
}

function lookupExactPrebakedAlbum(projectId: string, revision: number, plan: Plan): AiRenderRecord[] {
  const fp = computePlanRenderFingerprint(plan);
  const manifest = readPrebakedManifest();
  const entries = manifest[fp];
  if (!Array.isArray(entries) || entries.length === 0) return [];
  return entries.map((item: any) => ({
    ...item,
    projectId,
    revision,
    cached: true,
  }));
}

export function aiRenderRoutes(
  app: FastifyInstance,
  store: ProjectStore,
  dataDir: string,
  customRenderer?: ExternalImageRendererFn,
) {
  const service = new AiRenderService(dataDir, customRenderer);

  app.get("/api/ai-render/presets", async () => service.status());

  app.get("/api/projects/:id/ai-renders", async (req) => {
    const id = (req.params as any).id;
    const project = store.get(id);
    const saved = service.listRenders(id);
    const renders = saved.length > 0 ? saved : lookupExactPrebakedAlbum(id, project.revision, project.plan);
    return {
      projectId: id,
      fingerprint: computePlanRenderFingerprint(project.plan),
      renders,
      status: service.status(),
    };
  });

  app.post("/api/projects/:id/ai-render", async (req, reply) => {
    const id = (req.params as any).id;
    const project = store.get(id);
    const body = (req.body as any) || {};
    const snapshotDataUrl = String(body.snapshotDataUrl || "");
    if (!snapshotDataUrl.startsWith("data:image/")) {
      return reply.code(400).send({
        error: "INVALID_SNAPSHOT",
        message: "缺少有效的 3D 视口截图（snapshotDataUrl）",
      });
    }
    try {
      const record = await service.renderPhotoreal({
        projectId: id,
        plan: project.plan,
        revision: project.revision,
        snapshotDataUrl,
        stylePreset: typeof body.stylePreset === "string" ? body.stylePreset : "preserve",
        lightingMood: typeof body.lightingMood === "string" ? body.lightingMood : "daylight",
        cameraMode: body.cameraMode === "overview_dollhouse" ? "overview_dollhouse" : "room_interior",
        roomId: typeof body.roomId === "string" ? body.roomId : undefined,
        roomName: typeof body.roomName === "string" ? body.roomName : undefined,
        shotLabel: typeof body.shotLabel === "string" ? body.shotLabel : undefined,
        roomFurnitureNames: Array.isArray(body.roomFurnitureNames) ? body.roomFurnitureNames.map(String) : undefined,
        albumId: typeof body.albumId === "string" ? body.albumId : undefined,
        extraPrompt: typeof body.extraPrompt === "string" ? body.extraPrompt : "",
        forceRegenerate: Boolean(body.forceRegenerate),
      });
      return {
        render: record,
        renders: service.listRenders(id),
      };
    } catch (err: any) {
      return reply.code(502).send({
        error: "AI_RENDER_FAILED",
        message: err?.message || String(err),
      });
    }
  });

  app.get("/api/ai-renders/:projectId/:filename", async (req, reply) => {
    const { projectId, filename } = req.params as { projectId: string; filename: string };
    const full = service.getFilePath(projectId, filename);
    if (!full) return reply.code(404).send({ error: "NOT_FOUND" });
    const ext = full.toLowerCase().endsWith(".png")
      ? "image/png"
      : full.toLowerCase().endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";
    reply.header("content-type", ext);
    reply.header("cache-control", "public, max-age=86400");
    return reply.send(fs.createReadStream(full));
  });

  return service;
}
