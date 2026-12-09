import fs from "node:fs";
import path from "node:path";
import {
  auditSafety,
  autoRepairScene,
  checkScene,
  clone,
  compileUniversalAuXau,
  createFurniture,
  type Plan,
} from "../../packages/scene-core/src/index.js";
import { buildTemplatePlan, SHOWCASE_TEMPLATES } from "../../apps/service/src/showcase-templates.js";

function segmentHitsBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  f: { x: number; y: number; w: number; d: number; rot?: number },
): boolean {
  const rad = -((f.rot || 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const hw = f.w / 2 - 25;
  const hd = f.d / 2 - 25;
  if (hw <= 0 || hd <= 0) return false;
  for (let t = 0.05; t <= 0.95; t += 0.05) {
    const px = ax + (bx - ax) * t - f.x;
    const py = ay + (by - ay) * t - f.y;
    const lx = px * c - py * s;
    const ly = px * s + py * c;
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hd) return true;
  }
  return false;
}

function polylineHitsObstacles(points: Array<[number, number]>, plan: Plan): boolean {
  const solid = plan.furniture.filter(
    (f) => f.placement !== "surface" && !["rug", "carpet", "doormat", "curtain", "sheer", "yogaMat"].includes(f.key) && (f.h || 0) >= 220,
  );
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    for (const f of solid) {
      if (segmentHitsBox(ax, ay, bx, by, f)) return true;
    }
  }
  return false;
}

function pathLengthMm(points: Array<[number, number]>): number {
  let len = 0;
  for (let i = 0; i < points.length - 1; i++) {
    len += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
  }
  return len;
}

function main() {
  const fixturesDir = path.resolve("fixtures");

  // Part E1: Static A* vs Polyline across ALL 23 templates
  const staticRows: any[] = [];
  let totalFlows = 0;
  let astarClear = 0;
  let polyClear = 0;
  let totalXauUnits = 0;
  let totalCompileMs = 0;

  for (const tpl of SHOWCASE_TEMPLATES) {
    const { plan } = buildTemplatePlan(tpl.id, fixturesDir);
    const safety = auditSafety(plan, (plan.source as any)?.safetyProfile);
    const t0 = performance.now();
    const compiled = compileUniversalAuXau(plan, safety);
    const ms = performance.now() - t0;
    totalCompileMs += ms;
    totalXauUnits += compiled.units.length;

    let tplFlows = 0;
    let tplAstarOk = 0;
    let tplPolyOk = 0;
    for (const fl of compiled.flows) {
      if (!fl.points || fl.points.length < 2) continue;
      tplFlows++;
      totalFlows++;
      const aHit = polylineHitsObstacles(fl.points, plan);
      if (!aHit) {
        astarClear++;
        tplAstarOk++;
      }
      // Straight-line naive baseline between start & end of flow
      const straight: Array<[number, number]> = [fl.points[0], fl.points[fl.points.length - 1]];
      const pHit = polylineHitsObstacles(straight, plan);
      if (!pHit) {
        polyClear++;
        tplPolyOk++;
      }
    }
    staticRows.push({
      templateId: tpl.id,
      rooms: plan.rooms.length,
      xauUnits: compiled.units.length,
      flows: tplFlows,
      astarClear: tplAstarOk,
      polyClear: tplPolyOk,
      compileMs: Math.round(ms * 10) / 10,
    });
  }

  // Part E2: 30-Case Dynamic User-Edit Obstacle -> Real-Time XAU Recompilation (15 partial detourable + 15 hard-blocked)
  const candidateTemplates = [
    "chinese-song-3bhk",
    "french-cream-2bhk",
    "bespoke-asset-gallery",
    "modern-3bhk-fullhome",
    "duplex-harmony-villa",
    "elderly-master-suite",
    "youth-studio-suite",
    "cream-media-lounge",
    "chinese-zen-tearoom",
    "modern-esports-studio",
    "commercial-harmony-flagship",
    "med-rehab-care-center",
    "edu-ai-embodied-center",
    "duplex-chinese-courtyard",
    "duplex-cream-loft",
  ];

  const dynamicRows: any[] = [];
  let partialDetourSuccess = 0;
  let partialRerouteMsSum = 0;
  let partialDetourRatioSum = 0;
  let hardBlockDetected = 0;
  let hardBlockRepaired = 0;
  let hardRecompileMsSum = 0;

  // 15 Partial Detourable Cases: place compact 520x520 stool/sideTable right on an open flow midpoint
  for (let i = 0; i < 15; i++) {
    const tid = candidateTemplates[i % candidateTemplates.length];
    const { plan } = buildTemplatePlan(tid, fixturesDir);
    const beforeSafety = auditSafety(plan, (plan.source as any)?.safetyProfile);
    const beforeXau = compileUniversalAuXau(plan, beforeSafety);
    const fl = beforeXau.flows.find((x) => x.points.length >= 3) || beforeXau.flows[0];
    const midPt = fl ? fl.points[Math.floor(fl.points.length / 2)] : [plan.rooms[0].x, plan.rooms[0].y];
    const baseLen = fl ? pathLengthMm(fl.points) : 1000;

    const edited = clone(plan);
    const obs = createFurniture("sideTable", Math.round(midPt[0]), Math.round(midPt[1]), {
      name: `动态试摆边几_${i + 1}`,
      w: 480,
      d: 480,
      h: 540,
    });
    edited.furniture.push(obs);

    const t0 = performance.now();
    const afterSafety = auditSafety(edited, (edited.source as any)?.safetyProfile);
    const afterXau = compileUniversalAuXau(edited, afterSafety);
    const recompileMs = performance.now() - t0;
    partialRerouteMsSum += recompileMs;

    const newFl = afterXau.flows.find((x) => x.id === fl?.id) || afterXau.flows[0];
    const newLen = newFl ? pathLengthMm(newFl.points) : baseLen;
    const detourClear = newFl ? !polylineHitsObstacles(newFl.points, edited) : false;
    if (detourClear) partialDetourSuccess++;
    const ratio = newLen / Math.max(1, baseLen);
    partialDetourRatioSum += ratio;

    dynamicRows.push({
      caseId: `dyn_partial_${i + 1}`,
      type: "partial_detour",
      templateId: tid,
      recompileMs: Math.round(recompileMs * 10) / 10,
      detourClear,
      detourLengthRatio: Math.round(ratio * 1000) / 1000,
    });
  }

  // 15 Hard-Blocked Cases: drop a wide 2100mm wardrobe directly across a doorway / main passage
  for (let i = 0; i < 15; i++) {
    const tid = candidateTemplates[i % candidateTemplates.length];
    const { plan } = buildTemplatePlan(tid, fixturesDir);
    const edited = clone(plan);
    const door = (edited.openings || []).find((o) => ["door", "double", "sliding"].includes(o.type));
    let bx = edited.rooms[0]?.x || 2000;
    let by = edited.rooms[0]?.y || 2000;
    if (door) {
      const w = edited.walls.find((x) => x.id === door.wall);
      const na = edited.nodes.find((n) => n.id === w?.a);
      const nb = edited.nodes.find((n) => n.id === w?.b);
      if (na && nb) {
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const len = Math.hypot(dx, dy) || 1;
        const mid = (door.at || 0) + (door.w || 900) / 2;
        const mx = na.x + (dx / len) * mid;
        const my = na.y + (dy / len) * mid;
        const cx = edited.rooms[0]?.x || mx;
        const cy = edited.rooms[0]?.y || my;
        bx = Math.round(mx + (cx - mx) * 0.12);
        by = Math.round(my + (cy - my) * 0.12);
      }
    }
    const blocker = createFurniture("wardrobe", bx, by, {
      name: `违章堵门高衣柜_${i + 1}`,
      w: 1800,
      d: 600,
      h: 2150,
      opt: { wallAnchored: false },
    });
    edited.furniture.push(blocker);

    const t0 = performance.now();
    const geo = checkScene(edited);
    const safe = auditSafety(edited, (edited.source as any)?.safetyProfile);
    const xau = compileUniversalAuXau(edited, safe);
    const recompileMs = performance.now() - t0;
    hardRecompileMsSum += recompileMs;

    const detected =
      xau.summary.blockedUnitCount > 0 ||
      geo.issues.some((x) => x.level === "error") ||
      safe.issues.some((x) => x.level === "error");
    if (detected) hardBlockDetected++;

    const rep = autoRepairScene(edited, { includeSafety: Boolean((edited.source as any)?.safetyProfile?.enabled), timeBudgetMs: 6000 });
    const geoPost = checkScene(rep.plan);
    const safePost = auditSafety(rep.plan, (rep.plan.source as any)?.safetyProfile);
    const blockingPost =
      geoPost.issues.filter((x) => x.level === "error" && x.blocking !== false).length +
      safePost.issues.filter((x) => x.level === "error" && x.blocking !== false).length;
    if (blockingPost === 0) hardBlockRepaired++;

    dynamicRows.push({
      caseId: `dyn_hard_${i + 1}`,
      type: "hard_blocked",
      templateId: tid,
      recompileMs: Math.round(recompileMs * 10) / 10,
      detected,
      blockedXauUnits: xau.summary.blockedUnitCount,
      blockingPostRepair: blockingPost,
      repairedClean: blockingPost === 0,
    });
  }

  const summary = {
    staticAllTemplates: {
      templateCount: SHOWCASE_TEMPLATES.length,
      totalXauUnits,
      totalFlows,
      astarCollisionFreePct: Math.round((astarClear / Math.max(1, totalFlows)) * 1000) / 10,
      polylineCollisionFreePct: Math.round((polyClear / Math.max(1, totalFlows)) * 1000) / 10,
      meanCompileMs: Math.round((totalCompileMs / SHOWCASE_TEMPLATES.length) * 10) / 10,
    },
    dynamic30Cases: {
      partialDetourTotal: 15,
      partialDetourClearPct: Math.round((partialDetourSuccess / 15) * 1000) / 10,
      partialMeanRecompileMs: Math.round((partialRerouteMsSum / 15) * 10) / 10,
      partialMeanDetourRatio: Math.round((partialDetourRatioSum / 15) * 1000) / 1000,
      hardBlockTotal: 15,
      hardBlockDetectionPct: Math.round((hardBlockDetected / 15) * 1000) / 10,
      hardBlockAutoRepairPct: Math.round((hardBlockRepaired / 15) * 1000) / 10,
      hardMeanRecompileMs: Math.round((hardRecompileMsSum / 15) * 10) / 10,
    },
  };

  const outDir = path.resolve("test-results/eval-v23");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "exp_e_xau_dynamic_30.json"), JSON.stringify({ summary, staticRows, dynamicRows }, null, 2));
  console.log("=== EXP E STATIC & DYNAMIC 30 SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main();
