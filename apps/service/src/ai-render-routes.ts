import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import type { ProjectStore } from "./store.js";
import { AiRenderService, type ExternalImageRendererFn } from "./ai-render-provider.js";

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
    store.get(id);
    return {
      projectId: id,
      renders: service.listRenders(id),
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
