import type { FastifyInstance } from "fastify";
import fs from "node:fs";
import path from "node:path";
import {
  auditSafety,
  checkScene,
  compileUniversalAuXau,
  parseRemy3dgsPly,
  reconstructStructuredRoomFromRemyPly,
  SceneError,
} from "../../../packages/scene-core/src/index.js";
import { assignCoherentHeroAssets } from "./hero-selector.js";
import type { ProjectStore } from "./store.js";

function resolveBuiltinSamplePath(): string {
  const candidates = [
    path.resolve(process.cwd(), "apps/editor/public/remy-samples/elderly-bedroom-remy.ply"),
    path.resolve(process.cwd(), "public/remy-samples/elderly-bedroom-remy.ply"),
    "/workspace/actiscape-data/3D-design-agent/apps/editor/public/remy-samples/elderly-bedroom-remy.ply",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new SceneError("REMY_SAMPLE_MISSING", "内置鸿蒙 Remy 3DGS 老人房示例文件未找到", 404);
}

export function remyRoutes(
  app: FastifyInstance,
  store: ProjectStore,
  requestWorkspaceFn: (req: any) => string | undefined,
) {
  app.get("/api/remy/sample-meta", async () => {
    const samplePath = resolveBuiltinSamplePath();
    const stat = fs.statSync(samplePath);
    return {
      ok: true,
      sampleId: "elderly-bedroom-remy",
      title: "存量老旧住宅独居长辈卧室（鸿蒙 6 Remy 实景 3DGS）",
      captureDevice: "HUAWEI Pura 70 Pro | HarmonyOS 6 Spatial Recon Kit",
      format: "Standard 3DGS .ply (binary_little_endian 1.0)",
      bytes: stat.size,
      plyUrl: "/remy-samples/elderly-bedroom-remy.ply",
      sliceBandMeters: [1.2, 2.1],
      precisionNote: "单房间 1.2m-2.1m 净高点云水平切片拟墙（误差 ±35mm 方案快检级，墙厚按国标 240mm 推定）",
    };
  });

  app.post("/api/remy/reconstruct-room", async (request) => {
    const body = (request.body || {}) as {
      useBuiltinSample?: boolean;
      plyBase64?: string;
      plyText?: string;
      roomName?: string;
      projectName?: string;
    };

    let plyBytes: Uint8Array;
    if (body.plyBase64 && typeof body.plyBase64 === "string") {
      const clean = body.plyBase64.includes(",") ? body.plyBase64.split(",").pop()! : body.plyBase64;
      plyBytes = new Uint8Array(Buffer.from(clean, "base64"));
    } else if (body.plyText && typeof body.plyText === "string") {
      plyBytes = new Uint8Array(Buffer.from(body.plyText, "utf-8"));
    } else {
      const samplePath = resolveBuiltinSamplePath();
      plyBytes = new Uint8Array(fs.readFileSync(samplePath));
    }

    const splats = parseRemy3dgsPly(plyBytes, 22000);
    const recon = reconstructStructuredRoomFromRemyPly(splats, {
      roomName: body.roomName || "鸿蒙 Remy 存量老人卧室",
      projectName: body.projectName || "华为 Remy 3DGS 存量老人房适老安全改造",
    });

    // Assign coherent photorealistic Hero GLB 3D assets to reconstructed rigid-body furniture!
    try {
      assignCoherentHeroAssets(recon.plan, "nordic");
    } catch {
      // fallback to clean parametric models if hero manifest unavailable
    }

    // Precompute initial hazard snapshot before repair so Proposal Book A-07 always has complete Before vs After proof!
    const geoBefore = checkScene(recon.plan);
    const safetyBefore = auditSafety(recon.plan, (recon.plan.source as any)?.safetyProfile);
    const auBefore = compileUniversalAuXau(recon.plan, safetyBefore);
    const rawBlocking = [
      ...(geoBefore.issues || []).filter((i: any) => i.level === "error" && i.blocking !== false),
      ...(safetyBefore.issues || []).filter((i: any) => i.level === "error" && i.blocking !== false),
    ];
    const seenHazardCodes = new Set<string>();
    const blockingIssues = rawBlocking.filter((i: any) => {
      const c = String(i.code || "");
      if (!c || seenHazardCodes.has(c)) return false;
      seenHazardCodes.add(c);
      return true;
    });

    (recon.plan.source as any).beforeRepairSummary = {
      capturedAt: new Date().toISOString(),
      sourceLabel: "华为鸿蒙 6 Remy 单房间 3DGS 实景解构初始现状",
      blockingCount: blockingIssues.length,
      radarCoveragePct: Math.round((safetyBefore.radar.coverageRatio || 0) * 1000) / 10,
      minWheelchairDiaMm: safetyBefore.wheelchairCircles?.[0]
        ? Math.round(safetyBefore.wheelchairCircles[0].maxDiameterMm)
        : 1080,
      unanchoredTallCount: recon.plan.furniture.filter(
        (f) => (f.h || 0) >= 1650 && !(f.opt as any)?.wallAnchored,
      ).length,
      blockedAuCount: auBefore.summary.blockedUnitCount,
      issues: blockingIssues.slice(0, 8).map((i: any) => ({
        code: String(i.code || ""),
        message: String(i.message || ""),
        standardRef: String(i.standardRef || "GB 50763 / GB 50011"),
      })),
      furnitureBefore: recon.plan.furniture.map((f) => ({
        id: f.id,
        name: f.name,
        key: f.key,
        x: Math.round(f.x),
        y: Math.round(f.y),
        w: Math.round(f.w),
        d: Math.round(f.d),
        h: Math.round(f.h),
        rot: Math.round(f.rot || 0),
        anchored: Boolean((f.opt as any)?.wallAnchored),
      })),
    };

    const ws = requestWorkspaceFn(request);
    const created = store.create(recon.plan);
    if (ws && typeof (store as any).setOwner === "function") {
      try {
        (store as any).setOwner("project", created.id, ws);
      } catch {}
    }

    // Downsample splats to <= 12000 compact tuples for crisp 60fps Three.js Gaussian Shader rendering
    const renderStep = Math.max(1, Math.floor(splats.length / 12000));
    const compactSplats: Array<[number, number, number, number, number, number, number, number]> = [];
    for (let i = 0; i < splats.length; i += renderStep) {
      const s = splats[i];
      compactSplats.push([
        Math.round((s.x - recon.slice.xMinM) * 1000) / 1000,
        Math.round((s.y - recon.slice.yMinM) * 1000) / 1000,
        Math.round(s.z * 1000) / 1000,
        Math.round(s.r * 255),
        Math.round(s.g * 255),
        Math.round(s.b * 255),
        Math.round(s.scale * 1000) / 1000,
        Math.round(s.opacity * 100) / 100,
      ]);
    }

    return {
      ok: true,
      project: created,
      slice: recon.slice,
      detectedObbs: recon.detectedObbs,
      initialHazards: blockingIssues.length,
      compactSplats,
    };
  });
}
