import fs from "node:fs";
import {
  auditSafety,
  autoRepairScene,
  catalog,
  checkScene,
  compileUniversalAuXau,
  importDocument,
  type Plan,
} from "../../packages/scene-core/src/index.js";

/**
 * Node bridge for Exp B (SceneEval-100):
 * Reads a JSON file of { id, spec, runRepair } entries, compiles each with scene-core,
 * optionally runs autoRepairScene (for ActiScape), and outputs exact 5 SceneEval physical metrics
 * (SUP, COL, OOB, OPC, NAV) plus the repaired furniture coordinates for VLM visual judging.
 */
function evaluatePlan(plan: Plan) {
  const geo = checkScene(plan);
  const safety = auditSafety(plan, (plan.source as any)?.safetyProfile);
  const xau = compileUniversalAuXau(plan, safety);

  const errs = geo.issues.filter((i) => i.level === "error" && i.blocking !== false);
  const codes = new Set(errs.map((i) => String(i.code || "")));
  const supFail = [...codes].some((c) => c.startsWith("SURFACE_ITEM_")) ||
    plan.furniture.some((f) => {
      const catZ = Number((catalog as any)[f.key]?.z || 0);
      return f.placement !== "surface" && catZ === 0 && (f.z || 0) > 40;
    });
  const colFail =
    codes.has("OVERLAP") ||
    codes.has("FURNITURE_OVERLAP") ||
    errs.some((i) => /重叠|碰撞|相交/.test(String(i.message || "")) && !String(i.code || "").startsWith("WALL") && !String(i.code || "").includes("DOOR"));
  const oobFail =
    codes.has("OUT_OF_BOUNDS") ||
    codes.has("WALL_OVERLAP") ||
    errs.some((i) => /墙体|房间外|越界|穿墙/.test(String(i.message || "")));
  const opcFail =
    codes.has("DOORWAY_BLOCKED") ||
    codes.has("DOOR_CABINET_CONFLICT") ||
    codes.has("OPENABLE_FRONT_BLOCKED") ||
    codes.has("CUR-01") ||
    codes.has("WIN-01") ||
    errs.some((i) => /门洞|门扇|开启|窗帘|窗前/.test(String(i.message || "")));
  const navFail =
    codes.has("CIR-02") ||
    codes.has("WHEELCHAIR_TURNING_BLOCKED") ||
    xau.summary.blockedUnitCount > 0 ||
    errs.some((i) => /可达|通道|通行/.test(String(i.message || "")));

  const sup = !supFail;
  const col = !colFail;
  const oob = !oobFail;
  const opc = !opcFail;
  const nav = !navFail;

  return {
    sup,
    col,
    oob,
    opc,
    nav,
    fullPhysicalPass: sup && col && oob && opc && nav && errs.length === 0,
    blockingErrorCount: errs.length,
    errorCodes: [...codes],
    furniture: plan.furniture.map((f) => ({
      id: f.id,
      key: f.key,
      name: f.name,
      x: Math.round(f.x),
      y: Math.round(f.y),
      z: Math.round(f.z || 0),
      w: Math.round(f.w),
      d: Math.round(f.d),
      h: Math.round(f.h),
      rot: Math.round(f.rot || 0),
      placement: f.placement || "floor",
      parentObjectId: f.parentObjectId || null,
    })),
  };
}

function main() {
  const inFile = process.argv[2];
  const outFile = process.argv[3];
  const items = JSON.parse(fs.readFileSync(inFile, "utf8"));
  const results: Record<string, any> = {};

  for (const item of items) {
    try {
      const rawSpec = JSON.parse(JSON.stringify(item.spec));
      const surfHints: Array<{ idx: number; hostKey?: string; hostAt?: number[] }> = [];
      if (Array.isArray(rawSpec.furniture)) {
        rawSpec.furniture.forEach((f: any, idx: number) => {
          if (f.placement === "surface" && f._hostHintKey) {
            surfHints.push({ idx, hostKey: f._hostHintKey, hostAt: f._hostHintAt });
          }
          delete f._hostHintKey;
          delete f._hostHintAt;
        });
      }
      const state = importDocument(rawSpec);
      const plan = state.plan;
      // Attach surface items to their real compiled host with exact catalog height (identical across all 3 systems)
      for (const h of surfHints) {
        const child = plan.furniture[h.idx];
        if (!child) continue;
        const host = plan.furniture.find(
          (cand, ci) =>
            ci !== h.idx &&
            cand.key === h.hostKey &&
            h.hostAt &&
            Math.hypot(cand.x - h.hostAt[0], cand.y - h.hostAt[1]) <= 80,
        );
        if (host) {
          child.placement = "surface";
          child.parentObjectId = host.id;
          child.x = host.x;
          child.y = host.y;
          child.z = Math.round((host.z || 0) + (host.h || 720));
        }
      }
      if (item.runRepair) {
        const t0 = performance.now();
        const rep = autoRepairScene(plan, { includeSafety: false, timeBudgetMs: 4000 });
        const repairMs = Math.round((performance.now() - t0) * 10) / 10;
        results[item.uid] = { ok: true, repairMs, ...evaluatePlan(rep.plan) };
      } else {
        results[item.uid] = { ok: true, repairMs: 0, ...evaluatePlan(plan) };
      }
    } catch (e: any) {
      results[item.uid] = {
        ok: false,
        error: e?.message || String(e),
        sup: false,
        col: false,
        oob: false,
        opc: false,
        nav: false,
        fullPhysicalPass: false,
        blockingErrorCount: 5,
        errorCodes: ["COMPILE_ERROR"],
        furniture: [],
      };
    }
  }
  fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
}

main();
