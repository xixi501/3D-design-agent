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

interface RemySampleDef {
  id: "elderly-bedroom" | "old-study" | "old-living";
  fileName: string;
  title: string;
  roomName: string;
  projectName: string;
  areaLabel: string;
  summary: string;
}

const REMY_BUILTIN_SAMPLES: RemySampleDef[] = [
  {
    id: "elderly-bedroom",
    fileName: "elderly-bedroom-remy.ply",
    title: "父母住的旧卧室（22.9 m² 实拍样板）",
    roomName: "父母旧卧室",
    projectName: "父母旧卧室适老改造方案",
    areaLabel: "5.2m × 4.4m（22.9 m²）",
    summary: "旧茶几挡住 1.5 米轮椅转身、衣柜靠门太近撞门扇、高衣柜未做靠墙固定并遮挡顶装感应器。",
  },
  {
    id: "old-study",
    fileName: "old-study-remy.ply",
    title: "老旧凌乱小书房（14.8 m² 实拍样板）",
    roomName: "旧书房改造间",
    projectName: "14.8 m² 旧书房重排改造方案",
    areaLabel: "4.2m × 3.5m（14.8 m²）",
    summary: "杂物矮几堵在门口与书桌通道之间、高大旧书柜未靠墙防倒固定并遮挡顶装人体感应视角。",
  },
  {
    id: "old-living",
    fileName: "old-living-remy.ply",
    title: "老旧客厅适老智家焕新（23.5 m² 实拍样板）",
    roomName: "老旧客厅改造间",
    projectName: "23.5 m² 老旧客厅适老智家焕新方案",
    areaLabel: "5.6m × 4.2m（23.5 m²）",
    summary: "旧茶几占据中心通道挤占 1.5 米轮椅回转区，东侧高柜逼近入户门扇且未做防倾倒靠墙固定，伴随手机扫描散点噪声。",
  },
];

function resolveBuiltinSamplePath(sampleId = "elderly-bedroom"): { def: RemySampleDef; filePath: string } {
  const def = REMY_BUILTIN_SAMPLES.find((s) => s.id === sampleId) || REMY_BUILTIN_SAMPLES[0];
  const candidates = [
    path.resolve(process.cwd(), "apps/editor/public/remy-samples", def.fileName),
    path.resolve(process.cwd(), "public/remy-samples", def.fileName),
    path.join("/workspace/actiscape-data/3D-design-agent/apps/editor/public/remy-samples", def.fileName),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return { def, filePath: p };
  }
  throw new SceneError("REMY_SAMPLE_MISSING", `内置鸿蒙 Remy 3DGS 示例文件未找到：${def.fileName}`, 404);
}

export function remyRoutes(
  app: FastifyInstance,
  store: ProjectStore,
  requestWorkspaceFn: (req: any) => string | undefined,
) {
  app.get("/api/remy/sample-meta", async () => {
    const primary = resolveBuiltinSamplePath("elderly-bedroom");
    const stat = fs.statSync(primary.filePath);
    const samples = REMY_BUILTIN_SAMPLES.map((s) => {
      try {
        const hit = resolveBuiltinSamplePath(s.id);
        return {
          ...s,
          bytes: fs.statSync(hit.filePath).size,
          plyUrl: `/remy-samples/${s.fileName}`,
        };
      } catch {
        return { ...s, bytes: 0, plyUrl: `/remy-samples/${s.fileName}` };
      }
    });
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
      samples,
    };
  });

  app.post("/api/remy/reconstruct-room", async (request) => {
    const body = (request.body || {}) as {
      useBuiltinSample?: boolean;
      sampleId?: string;
      plyBase64?: string;
      plyText?: string;
      roomName?: string;
      projectName?: string;
    };

    let plyBytes: Uint8Array;
    let matchedDef: RemySampleDef = REMY_BUILTIN_SAMPLES[0];
    if (body.plyBase64 && typeof body.plyBase64 === "string") {
      const clean = body.plyBase64.includes(",") ? body.plyBase64.split(",").pop()! : body.plyBase64;
      plyBytes = new Uint8Array(Buffer.from(clean, "base64"));
    } else if (body.plyText && typeof body.plyText === "string") {
      plyBytes = new Uint8Array(Buffer.from(body.plyText, "utf-8"));
    } else {
      const hit = resolveBuiltinSamplePath(body.sampleId || "elderly-bedroom");
      matchedDef = hit.def;
      plyBytes = new Uint8Array(fs.readFileSync(hit.filePath));
    }

    const splats = parseRemy3dgsPly(plyBytes, 22000);
    const recon = reconstructStructuredRoomFromRemyPly(splats, {
      roomName: body.roomName || matchedDef.roomName,
      projectName: body.projectName || matchedDef.projectName,
    });

    // Assign coherent photorealistic Hero GLB 3D assets to reconstructed rigid-body furniture!
    try {
      assignCoherentHeroAssets(recon.plan, "nordic");
      const hasBed = (recon.plan.furniture || []).some((x) => String(x.key || "").startsWith("bed"));
      for (const f of recon.plan.furniture || []) {
        if (f.key === "armchair" || f.key === "chair") {
          const warmHero = hasBed ? "modern-chair-01" : "armchair-03";
          f.opt = { ...(f.opt || {}), heroId: warmHero };
          f.color = hasBed ? "#ede4d6" : "#c6966b";
        }
      }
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
      sourceLabel: "旧房原始摆放状态与调整后方案对照",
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
