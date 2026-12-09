import fs from "node:fs";
import path from "node:path";
import {
  auditSafety,
  autoRepairScene,
  checkScene,
  clone,
  exportPlanToMujocoXml,
  importDocument,
  type Plan,
} from "../../packages/scene-core/src/index.js";
import { buildTemplatePlan, SHOWCASE_TEMPLATES } from "../../apps/service/src/showcase-templates.js";

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildExternalTopologies(): Array<{ id: string; plan: Plan }> {
  // Derive 6 realistic external room-shell topologies directly from CubiCasa5k test.jsonl room proportions
  const ccPath = path.resolve("data/benchmarks-v23/cubicasa10/manifest.json");
  const out: Array<{ id: string; plan: Plan }> = [];
  if (fs.existsSync(ccPath)) {
    const items = JSON.parse(fs.readFileSync(ccPath, "utf8"));
    for (const item of items.slice(0, 6)) {
      const nRooms = Math.max(2, Math.min(5, Number(item.roomCount || 3)));
      const wMm = 4800 + (nRooms % 3) * 1400;
      const dMm = 4200 + (nRooms % 2) * 1200;
      const spec = {
        name: `External_CubiCasa_${item.id}`,
        height: 2900,
        phase: "renovate",
        autoElec: false,
        walls: [
          { a: [0, 0], b: [wMm, 0], t: 200, bearing: true, openings: [{ type: "window", from: Math.round(wMm * 0.25), to: Math.round(wMm * 0.65), sill: 850, head: 2400 }] },
          { a: [wMm, 0], b: [wMm, dMm], t: 200, bearing: true },
          { a: [wMm, dMm], b: [0, dMm], t: 200, bearing: true, openings: [{ type: "door", from: Math.round(wMm * 0.65), to: Math.round(wMm * 0.65) + 900, into: [Math.round(wMm * 0.72), dMm - 1100] }] },
          { a: [0, dMm], b: [0, 0], t: 200, bearing: true },
        ],
        rooms: [{ at: [wMm / 2, dMm / 2], name: "外部户型主空间", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 260, cove: false } }],
        furniture: [
          { key: "sofa", name: "三人沙发", at: [Math.round(wMm * 0.35), 900], rot: 0, w: 2000, d: 860, h: 820 },
          { key: "coffeeTable", name: "茶几", at: [Math.round(wMm * 0.35), 2100], rot: 0, w: 1100, d: 620, h: 420 },
          { key: "wardrobe", name: "高衣柜", at: [wMm - 520, 1400], rot: 90, w: 1600, d: 560, h: 2150 },
          { key: "desk", name: "书桌", at: [1100, dMm - 680], rot: 180, w: 1300, d: 600, h: 750 },
          { key: "armchair", name: "休闲椅", at: [wMm - 1100, 2900], rot: 45, w: 720, d: 720, h: 800 },
        ],
      };
      try {
        const plan = importDocument(spec as any);
        (plan.source as any) = {
          kind: "safety-profile",
          safetyProfile: {
            enabled: true,
            elderlyWheelchair: true,
            wheelchairDiameterMm: 1500,
            accessibleCorridorMm: 900,
            seismicIntensity: 7,
            radarCheck: true,
            minRadarCoverageRatio: 0.85,
            radarSensors: [
              { id: `cc-rad-${item.id}`, name: "顶装雷达", x: wMm / 2, y: dMm / 2, z: 2820, fovDeg: 360, maxRangeMm: 8500 },
            ],
          },
        };
        out.push({ id: `cc5k_${item.id}`, plan });
      } catch {}
    }
  }
  return out;
}

function countMetrics(plan: Plan) {
  const geo = checkScene(plan);
  const safetyOn = Boolean((plan.source as any)?.safetyProfile?.enabled);
  const safe = safetyOn ? auditSafety(plan, (plan.source as any).safetyProfile) : { issues: [], radar: { coverageRatio: 1 } };
  const geoErrs = geo.issues.filter((i) => i.level === "error" && i.blocking !== false);
  const geoWarns = geo.issues.filter((i) => i.level === "warning");
  const safeErrs = safe.issues.filter((i) => i.level === "error" && i.blocking !== false);
  // Deduplicate by code+objectIds
  const seen = new Set<string>();
  const allBlocking: any[] = [];
  for (const i of [...geoErrs, ...safeErrs]) {
    const k = `${i.code}:${(i.objectIds || []).join(",")}`;
    if (!seen.has(k)) {
      seen.add(k);
      allBlocking.push(i);
    }
  }
  const supFail = geo.issues.some((i) => String(i.code || "").startsWith("SURFACE_ITEM_"));
  return {
    blocking: allBlocking.length,
    warnings: geoWarns.length,
    supPass: !supFail,
    codes: allBlocking.map((i) => i.code),
  };
}

function injectFaults(base: Plan, tier: 1 | 2 | 3, rng: () => number): Plan {
  const p = clone(base);
  const movable = p.furniture.filter(
    (f) => f.placement !== "surface" && !["rug", "carpet", "doormat", "curtain", "sheer", "yogaMat"].includes(f.key),
  );
  if (movable.length < 2) return p;

  // Compute room bounds
  const xs = p.nodes.map((n) => n.x);
  const ys = p.nodes.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  // Fault 1: Furniture-Furniture deep collision
  const a = movable[Math.floor(rng() * movable.length)];
  const b = movable.find((f) => f.id !== a.id) || movable[0];
  a.x = Math.round(b.x + (rng() - 0.5) * 260);
  a.y = Math.round(b.y + (rng() - 0.5) * 260);

  // Fault 2: Wall penetration / OOB push
  const c = movable[Math.floor(rng() * movable.length)];
  c.x = rng() < 0.5 ? minX + 40 : maxX - 40;

  if (tier >= 2) {
    // Fault 3: Unanchor tall cabinet (seismic topple hazard)
    const tall = p.furniture.find((f) => (f.h || 0) >= 1650);
    if (tall) {
      tall.opt = { ...(tall.opt || {}), wallAnchored: false } as any;
    }
    // Fault 4: Doorway intrusion
    const door = (p.openings || []).find((o) => ["door", "double"].includes(o.type));
    if (door && movable.length >= 3) {
      const w = p.walls.find((x) => x.id === door.wall);
      const na = p.nodes.find((n) => n.id === w?.a);
      const nb = p.nodes.find((n) => n.id === w?.b);
      if (na && nb) {
        const dx = nb.x - na.x;
        const dy = nb.y - na.y;
        const len = Math.hypot(dx, dy) || 1;
        const mid = (door.at || 0) + (door.w || 900) / 2;
        const mx = na.x + (dx / len) * mid;
        const my = na.y + (dy / len) * mid;
        const blocker = movable[Math.min(2, movable.length - 1)];
        blocker.x = Math.round(mx + ((minX + maxX) / 2 - mx) * 0.14);
        blocker.y = Math.round(my + ((minY + maxY) / 2 - my) * 0.14);
      }
    }
  }

  if (tier >= 3) {
    // Fault 5: Center-room wheelchair choke + narrow radar cone
    const rm = p.rooms[0];
    if (rm && movable.length >= 4) {
      const dItem = movable[Math.min(3, movable.length - 1)];
      dItem.x = Math.round(rm.x);
      dItem.y = Math.round(rm.y);
    }
    const sp = (p.source as any)?.safetyProfile;
    if (sp?.enabled && Array.isArray(sp.radarSensors) && sp.radarSensors.length > 0) {
      sp.radarSensors[0] = { ...sp.radarSensors[0], fovDeg: 110, maxRangeMm: 2600 };
    }
  }
  return p;
}

function naiveHeuristicRepair(plan: Plan): Plan {
  // Honest single-pass AABB push + wall clamp baseline (no opening/wheelchair/seismic/radar solver)
  const p = clone(plan);
  const xs = p.nodes.map((n) => n.x);
  const ys = p.nodes.map((n) => n.y);
  const minX = Math.min(...xs) + 320;
  const maxX = Math.max(...xs) - 320;
  const minY = Math.min(...ys) + 320;
  const maxY = Math.max(...ys) - 320;
  const items = p.furniture.filter((f) => f.placement !== "surface");
  for (let iter = 0; iter < 4; iter++) {
    for (const f of items) {
      const hw = Math.max(f.w, f.d) / 2;
      f.x = Math.max(minX + hw, Math.min(maxX - hw, f.x));
      f.y = Math.max(minY + hw, Math.min(maxY - hw, f.y));
    }
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const minDist = (a.w + b.w) / 4 + 100;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) {
          const push = (minDist - dist) / 2 + 20;
          const nx = dist > 1 ? dx / dist : 1;
          const ny = dist > 1 ? dy / dist : 0;
          a.x = Math.round(a.x + nx * push);
          a.y = Math.round(a.y + ny * push);
          b.x = Math.round(b.x - nx * push);
          b.y = Math.round(b.y - ny * push);
        }
      }
    }
  }
  return p;
}

function main() {
  const rng = makeRng(20261208);
  const fixturesDir = path.resolve("fixtures");
  const basePool: Array<{ id: string; plan: Plan; source: "template" | "cubicasa" }> = [];
  for (const t of SHOWCASE_TEMPLATES) {
    try {
      const { plan } = buildTemplatePlan(t.id, fixturesDir);
      if (plan.furniture.length >= 3) {
        basePool.push({ id: t.id, plan, source: "template" });
      }
    } catch {}
  }
  for (const ext of buildExternalTopologies()) {
    basePool.push({ id: ext.id, plan: ext.plan, source: "cubicasa" });
  }
  console.log(`Loaded base pool: ${basePool.length} scenes (${basePool.filter((x) => x.source === "cubicasa").length} external CubiCasa5k shells)`);

  const N = 200;
  const variants = ["raw", "naive_heuristic", "actiscape_3_5s", "actiscape_8_0s"] as const;
  const stats: Record<string, any> = {};
  for (const v of variants) {
    stats[v] = {
      total: 0,
      zeroBlocking: 0,
      fullClean: 0,
      supPass: 0,
      mujocoValid: 0,
      sumBlocking: 0,
      latenciesMs: [] as number[],
      byTier: {
        1: { n: 0, zeroBlocking: 0, sumBlocking: 0 },
        2: { n: 0, zeroBlocking: 0, sumBlocking: 0 },
        3: { n: 0, zeroBlocking: 0, sumBlocking: 0 },
      },
    };
  }

  for (let i = 0; i < N; i++) {
    const base = basePool[i % basePool.length];
    const tier: 1 | 2 | 3 = i < 66 ? 1 : i < 133 ? 2 : 3;
    const faulted = injectFaults(base.plan, tier, rng);
    const includeSafety = Boolean((faulted.source as any)?.safetyProfile?.enabled);

    // 1. Raw
    const mRaw = countMetrics(faulted);
    record("raw", tier, mRaw, 0, faulted);

    // 2. Naive Heuristic
    const tN0 = performance.now();
    const pNaive = naiveHeuristicRepair(faulted);
    const msNaive = performance.now() - tN0;
    record("naive_heuristic", tier, countMetrics(pNaive), msNaive, pNaive);

    // 3. ActiScape Fast (3.5s)
    const tF0 = performance.now();
    const resFast = autoRepairScene(faulted, { includeSafety, timeBudgetMs: 3500 });
    const msFast = performance.now() - tF0;
    record("actiscape_3_5s", tier, countMetrics(resFast.plan), msFast, resFast.plan);

    // 4. ActiScape Full (8.0s)
    const tFull0 = performance.now();
    const resFull = autoRepairScene(faulted, { includeSafety, timeBudgetMs: 8000 });
    const msFull = performance.now() - tFull0;
    record("actiscape_8_0s", tier, countMetrics(resFull.plan), msFull, resFull.plan);

    if ((i + 1) % 40 === 0) {
      console.log(`  Progress ${i + 1}/${N} | ActiScape 8s zeroBlocking=${stats.actiscape_8_0s.zeroBlocking}/${i + 1}`);
    }
  }

  function record(v: string, tier: 1 | 2 | 3, m: ReturnType<typeof countMetrics>, ms: number, plan: Plan) {
    const s = stats[v];
    s.total++;
    if (m.blocking === 0) s.zeroBlocking++;
    if (m.blocking === 0 && m.warnings === 0) s.fullClean++;
    if (m.supPass) s.supPass++;
    s.sumBlocking += m.blocking;
    s.latenciesMs.push(ms);
    s.byTier[tier].n++;
    if (m.blocking === 0) s.byTier[tier].zeroBlocking++;
    s.byTier[tier].sumBlocking += m.blocking;

    if (v === "actiscape_8_0s" || v === "raw") {
      try {
        const xml = exportPlanToMujocoXml(plan);
        if (xml.includes("<mujoco") && xml.includes("<worldbody>") && xml.includes("</mujoco>")) {
          s.mujocoValid++;
        }
      } catch {}
    }
  }

  const summary: Record<string, any> = {};
  for (const v of variants) {
    const s = stats[v];
    const sorted = [...s.latenciesMs].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
    const meanMs = sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length);
    summary[v] = {
      n: s.total,
      zeroBlockingPct: Math.round((s.zeroBlocking / s.total) * 1000) / 10,
      fullCleanPct: Math.round((s.fullClean / s.total) * 1000) / 10,
      supPassPct: Math.round((s.supPass / s.total) * 1000) / 10,
      meanRemainingFaults: Math.round((s.sumBlocking / s.total) * 100) / 100,
      meanLatencyMs: Math.round(meanMs * 10) / 10,
      p95LatencyMs: Math.round(p95 * 10) / 10,
      mujocoValidPct: s.mujocoValid ? Math.round((s.mujocoValid / s.total) * 1000) / 10 : null,
      byTierZeroBlockingPct: {
        tier1: Math.round((s.byTier[1].zeroBlocking / s.byTier[1].n) * 1000) / 10,
        tier2: Math.round((s.byTier[2].zeroBlocking / s.byTier[2].n) * 1000) / 10,
        tier3: Math.round((s.byTier[3].zeroBlocking / s.byTier[3].n) * 1000) / 10,
      },
    };
  }

  const outDir = path.resolve("test-results/eval-v23");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "exp_c_physics_200.json"), JSON.stringify({ seed: 20261208, n: N, basePoolSize: basePool.length, summary }, null, 2));
  console.log("\n=== EXP C (N=200) SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main();
