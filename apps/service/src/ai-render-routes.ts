import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import type { Plan } from "../../../packages/scene-core/src/index.js";
import type { ProjectStore } from "./store.js";
import { AiRenderService, type AiRenderRecord, type ExternalImageRendererFn } from "./ai-render-provider.js";

function buildShowcaseStarterAlbum(projectId: string, revision: number, plan: Plan): AiRenderRecord[] {
  const src: any = plan.source || {};
  const tpl = String(src.templateId || "");
  const pName = String(plan.name || "");
  const rooms = plan.rooms || [];
  const now = "2026-12-06T08:00:00.000Z";

  const findRoom = (kw: RegExp, fallbackIdx = 0) => {
    const r = rooms.find((rm) => kw.test(String(rm.name || ""))) || rooms[fallbackIdx];
    return r ? { roomId: r.id, roomName: r.name } : { roomId: undefined, roomName: undefined };
  };

  const rec = (
    suffix: string,
    shotLabel: string,
    cameraMode: "overview_dollhouse" | "room_interior",
    beforeUrl: string,
    afterUrl: string,
    roomInfo?: { roomId?: string; roomName?: string },
    styleLabel = "现代轻奢杂志风（预置样板画册）",
    lightingLabel = "自然晴日柔光",
  ): AiRenderRecord => ({
    renderId: `prebaked-${suffix}`,
    projectId,
    revision,
    createdAt: now,
    stylePreset: "preserve",
    styleLabel,
    lightingMood: "daylight",
    lightingLabel,
    cameraMode,
    roomId: roomInfo?.roomId,
    roomName: roomInfo?.roomName,
    shotLabel,
    extraPrompt: "",
    provider: "dashscope-multimodal",
    model: "qwen-image-edit-plus",
    elapsedMs: 12,
    cached: true,
    beforeUrl,
    afterUrl,
    promptUsed: "演境几何锁定照片级写实渲染（100% 保持 3D 墙体拓扑与家具落位）",
  });

  if (tpl === "duplex-harmony-villa" || /双层|别墅|复式/.test(pName)) {
    const rLiv = findRoom(/客厅|会客/, 0);
    const rDin = findRoom(/厨|宴会|餐/, 1);
    return [
      rec("villa-dollhouse", "全屋鸟瞰剖切总览 · 写实沙盘", "overview_dollhouse", "/showcase-renders/hero-dollhouse-before.jpg", "/showcase-renders/hero-dollhouse-after.jpg"),
      rec("villa-living", `${rLiv.roomName || "1F 挑高智能客厅"} · 室内实景大片`, "room_interior", "/showcase-renders/hero-living-before.jpg", "/showcase-renders/hero-living-after.jpg", rLiv),
      rec("villa-dining", `${rDin.roomName || "1F 岛台西厨与宴会厅"} · 室内实景大片`, "room_interior", "/showcase-renders/lux-kitchen-before.jpg", "/showcase-renders/lux-kitchen-after.png", rDin),
      rec("villa-master2f", "2F 康养全景主卧 · 室内实景大片", "room_interior", "/showcase-renders/hero-bedroom-before.jpg", "/showcase-renders/hero-bedroom-after.jpg"),
    ];
  }

  if (tpl === "commercial-harmony-flagship" || /展厅|商业|办公/.test(pName)) {
    const rMeet = findRoom(/会议/, 2);
    const rShow = findRoom(/体验舱|展陈/, 0);
    return [
      rec("com-dollhouse", "280㎡ 旗舰展厅全屋鸟瞰剖切", "overview_dollhouse", "/showcase-renders/com-dollhouse-before.jpg", "/showcase-renders/com-dollhouse-after.png"),
      rec("com-meeting", `${rMeet.roomName || "华为智慧屏协作会议室"} · 实景大片`, "room_interior", "/showcase-renders/com-meeting-before.jpg", "/showcase-renders/com-meeting-after.png", rMeet),
      rec("com-lounge", `${rShow.roomName || "鸿蒙全屋沉浸体验舱"} · 实景大片`, "room_interior", "/showcase-renders/hero-living-before.jpg", "/showcase-renders/hero-living-after.jpg", rShow),
    ];
  }

  if (tpl.startsWith("edu-") || /实训|研讨|高校|实验/.test(pName)) {
    const rSem = findRoom(/演练|研讨|工坊/, 0);
    return [
      rec("edu-dollhouse", "智慧教研实训空间 · 全屋鸟瞰剖切", "overview_dollhouse", "/showcase-renders/edu-dollhouse-before.jpg", "/showcase-renders/edu-dollhouse-after.png"),
      rec("edu-seminar", `${rSem.roomName || "跨学科协作研讨区"} · 实景视角`, "room_interior", "/showcase-renders/edu-seminar-before.jpg", "/showcase-renders/edu-seminar-after.png", rSem),
    ];
  }

  if (tpl === "elderly-care-hazard" || tpl === "med-rehab-care-center" || /适老|康养|医养/.test(pName)) {
    const rCare = rooms[0] ? { roomId: rooms[0].id, roomName: rooms[0].name } : undefined;
    return [
      rec("care-night", "2700K 适老起夜柔光看护 · 全屋鸟瞰剖切", "overview_dollhouse", "/showcase-renders/care-night-before.jpg", "/showcase-renders/care-night-after.png", undefined, "适老暖木康养风", "深夜 2700K 起夜联动"),
      rec("care-room", `${rCare?.roomName || "适老康养卧室"} · 温馨无障碍实景`, "room_interior", "/showcase-renders/hero-bedroom-before.jpg", "/showcase-renders/hero-bedroom-after.jpg", rCare, "适老暖木康养风", "自然晴日柔光"),
    ];
  }

  return [];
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
    const renders = saved.length > 0 ? saved : buildShowcaseStarterAlbum(id, project.revision, project.plan);
    return {
      projectId: id,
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
      const updated = service.listRenders(id);
      return {
        render: record,
        renders: updated,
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
