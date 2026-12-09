import fs from "node:fs";
import path from "node:path";
import {
  auditSafety,
  autoRepairScene,
  checkScene,
  parseRemy3dgsPly,
  reconstructStructuredRoomFromRemyPly,
  type RemySplatPoint,
} from "../../packages/scene-core/src/index.js";

// Deterministic PRNG (Mulberry32, SEED=20261208)
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSyntheticRoomSplats(
  rng: () => number,
  wM: number,
  dM: number,
  hM: number,
  furnitureBoxes: Array<{ x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }>,
  noiseRatio: number,
): RemySplatPoint[] {
  const pts: RemySplatPoint[] = [];
  const push = (x: number, y: number, z: number, opacity = 0.92, scale = 0.032) => {
    pts.push({ x, y, z, r: 0.72, g: 0.68, b: 0.62, opacity, scale });
  };
  // Floor
  for (let i = 0; i < 1600; i++) {
    push(0.05 + rng() * (wM - 0.1), 0.05 + rng() * (dM - 0.1), rng() * 0.03, 0.94, 0.04);
  }
  // 4 Perimeter Walls
  for (let i = 0; i < 950; i++) push(rng() * wM, rng() * 0.02, 0.05 + rng() * (hM - 0.05), 0.95, 0.04);
  for (let i = 0; i < 950; i++) push(rng() * wM, dM - rng() * 0.02, 0.05 + rng() * (hM - 0.05), 0.95, 0.04);
  for (let i = 0; i < 800; i++) push(rng() * 0.02, rng() * dM, 0.05 + rng() * (hM - 0.05), 0.95, 0.04);
  for (let i = 0; i < 800; i++) push(wM - rng() * 0.02, rng() * dM, 0.05 + rng() * (hM - 0.05), 0.95, 0.04);

  // Furniture clusters
  for (const b of furnitureBoxes) {
    for (let i = 0; i < 620; i++) {
      const face = Math.floor(rng() * 6);
      let x = b.x0 + rng() * (b.x1 - b.x0);
      let y = b.y0 + rng() * (b.y1 - b.y0);
      let z = b.z0 + rng() * (b.z1 - b.z0);
      if (face === 0) z = b.z1;
      else if (face === 1) z = b.z0;
      else if (face === 2) x = b.x0;
      else if (face === 3) x = b.x1;
      else if (face === 4) y = b.y0;
      else y = b.y1;
      push(x + (rng() - 0.5) * 0.02, y + (rng() - 0.5) * 0.02, z + (rng() - 0.5) * 0.015, 0.92, 0.03);
    }
  }

  // Handheld scan floating outlier noise (uniformly scattered inside & slightly outside shell!)
  const nNoise = Math.round(pts.length * noiseRatio);
  for (let i = 0; i < nNoise; i++) {
    const x = -0.35 + rng() * (wM + 0.7);
    const y = -0.35 + rng() * (dM + 0.7);
    const z = 0.08 + rng() * (hM - 0.1);
    push(x, y, z, 0.25 + rng() * 0.65, 0.022);
  }
  return pts;
}

function main() {
  const rng = makeRng(20261208);
  const NOISE_TIERS = [0.0, 0.05, 0.1, 0.2];
  const NUM_ROOMS = 32;

  const rooms = Array.from({ length: NUM_ROOMS }, (_, idx) => {
    const wM = 3.8 + rng() * 2.6; // 3.8m .. 6.4m
    const dM = 3.2 + rng() * 2.0; // 3.2m .. 5.2m
    const hM = 2.7 + rng() * 0.3;
    const isLiving = idx % 3 === 0;
    const isStudy = idx % 3 === 1;
    // 4 well-separated boxes inside room
    const boxes = [
      { x0: 0.35, x1: 2.05, y0: 0.35, y1: 1.35, z0: 0.05, z1: isLiving ? 0.82 : 0.75 },
      { x0: wM - 1.55, x1: wM - 0.35, y0: 0.35, y1: 1.05, z0: 0.05, z1: 2.05 },
      { x0: wM * 0.38, x1: wM * 0.38 + 1.05, y0: dM * 0.45, y1: dM * 0.45 + 0.65, z0: 0.05, z1: 0.46 },
      { x0: 0.4, x1: 1.45, y0: dM - 0.95, y1: dM - 0.35, z0: 0.05, z1: isStudy ? 0.78 : 0.68 },
    ];
    return {
      roomId: `syn_room_${String(idx + 1).padStart(2, "0")}`,
      roomName: isLiving ? "老旧客厅" : isStudy ? "旧书房" : "父母旧卧室",
      wMm: Math.round(wM * 1000),
      dMm: Math.round(dM * 1000),
      wM,
      dM,
      hM,
      boxes,
    };
  });

  const rows: any[] = [];
  const summaryByModeAndNoise: Record<string, any> = {};

  for (const mode of ["before_v22_raw", "after_v23_denoise"] as const) {
    const enableDenoise = mode === "after_v23_denoise";
    for (const noise of NOISE_TIERS) {
      let sumWallErr = 0;
      let sumDimErr = 0;
      let sumObbDiff = 0;
      let exactObbMatches = 0;
      let falseSpuriousCount = 0;
      let zeroErrAfterRepair = 0;
      let totalTimeMs = 0;

      for (const rm of rooms) {
        const splats = buildSyntheticRoomSplats(rng, rm.wM, rm.dM, rm.hM, rm.boxes, noise);
        const t0 = performance.now();
        const recon = reconstructStructuredRoomFromRemyPly(splats, {
          roomName: rm.roomName,
          projectName: rm.roomId,
          enableDenoise,
        });
        const elapsed = performance.now() - t0;
        totalTimeMs += elapsed;

        const errW = Math.abs(recon.slice.roomWidthMm - rm.wMm);
        const errD = Math.abs(recon.slice.roomDepthMm - rm.dMm);
        const meanErr = (errW + errD) / 2;
        const obbCount = recon.detectedObbs.length;
        const gtCount = rm.boxes.length;
        const obbDiff = Math.abs(obbCount - gtCount);
        if (obbCount === gtCount) exactObbMatches++;
        if (obbCount > gtCount) falseSpuriousCount += obbCount - gtCount;

        const repaired = autoRepairScene(recon.plan, { includeSafety: true });
        const geoA = checkScene(repaired.plan);
        const safeA = auditSafety(repaired.plan, (repaired.plan.source as any)?.safetyProfile);
        const remErr = [
          ...geoA.issues.filter((i) => i.level === "error" && i.blocking !== false),
          ...safeA.issues.filter((i) => i.level === "error" && i.blocking !== false),
        ].length;
        if (remErr === 0) zeroErrAfterRepair++;

        sumWallErr += meanErr;
        sumDimErr += Math.max(errW, errD);
        sumObbDiff += obbDiff;
        rows.push({
          mode,
          noisePct: Math.round(noise * 100),
          roomId: rm.roomId,
          gtW: rm.wMm,
          gtD: rm.dMm,
          estW: recon.slice.roomWidthMm,
          estD: recon.slice.roomDepthMm,
          meanWallErrMm: Math.round(meanErr * 10) / 10,
          gtObbs: gtCount,
          estObbs: obbCount,
          remErrAfterRepair: remErr,
          elapsedMs: Math.round(elapsed * 10) / 10,
        });
      }

      const key = `${mode}_${Math.round(noise * 100)}pct`;
      summaryByModeAndNoise[key] = {
        mode,
        noisePct: Math.round(noise * 100),
        nRooms: NUM_ROOMS,
        meanWallErrMm: Math.round((sumWallErr / NUM_ROOMS) * 10) / 10,
        maxDimErrMeanMm: Math.round((sumDimErr / NUM_ROOMS) * 10) / 10,
        meanObbCountMae: Math.round((sumObbDiff / NUM_ROOMS) * 100) / 100,
        exactObbMatchPct: Math.round((exactObbMatches / NUM_ROOMS) * 1000) / 10,
        spuriousClusterTotal: falseSpuriousCount,
        postRepairZeroErrPct: Math.round((zeroErrAfterRepair / NUM_ROOMS) * 1000) / 10,
        meanTimeMs: Math.round((totalTimeMs / NUM_ROOMS) * 10) / 10,
      };
    }
  }

  // Real built-in 3 PLY scans
  const realScans = [
    { id: "elderly-bedroom", file: "elderly-bedroom-remy.ply", roomName: "父母旧卧室", gtW: 5200, gtD: 4400 },
    { id: "old-study", file: "old-study-remy.ply", roomName: "旧书房改造间", gtW: 4200, gtD: 3500 },
    { id: "old-living", file: "old-living-remy.ply", roomName: "老旧客厅改造间", gtW: 5600, gtD: 4200 },
  ].map((rc) => {
    const bytes = new Uint8Array(fs.readFileSync(path.resolve("apps/editor/public/remy-samples", rc.file)));
    const splats = parseRemy3dgsPly(bytes, 22000);
    const t0 = performance.now();
    const recon = reconstructStructuredRoomFromRemyPly(splats, {
      roomName: rc.roomName,
      projectName: rc.roomName,
      enableDenoise: true,
    });
    const elapsedMs = Math.round((performance.now() - t0) * 10) / 10;
    const geoB = checkScene(recon.plan);
    const safeB = auditSafety(recon.plan, (recon.plan.source as any)?.safetyProfile);
    const initHazards = [
      ...geoB.issues.filter((i) => i.level === "error" && i.blocking !== false),
      ...safeB.issues.filter((i) => i.level === "error" && i.blocking !== false),
    ].length;
    const repaired = autoRepairScene(recon.plan, { includeSafety: true });
    const geoA = checkScene(repaired.plan);
    const safeA = auditSafety(repaired.plan, (repaired.plan.source as any)?.safetyProfile);
    const postHazards = [
      ...geoA.issues.filter((i) => i.level === "error" && i.blocking !== false),
      ...safeA.issues.filter((i) => i.level === "error" && i.blocking !== false),
    ].length;
    return {
      ...rc,
      splatCount: splats.length,
      estW: recon.slice.roomWidthMm,
      estD: recon.slice.roomDepthMm,
      meanWallErrMm: Math.round(((Math.abs(recon.slice.roomWidthMm - rc.gtW) + Math.abs(recon.slice.roomDepthMm - rc.gtD)) / 2) * 10) / 10,
      detectedObbs: recon.detectedObbs.length,
      furnitureKeys: recon.plan.furniture.map((f) => f.key),
      initialHazards: initHazards,
      postRepairHazards: postHazards,
      elapsedMs,
    };
  });

  const outDir = path.resolve("test-results/eval-v23");
  fs.mkdirSync(outDir, { recursive: true });
  const payload = {
    seed: 20261208,
    nRoomsPerTier: NUM_ROOMS,
    noiseTiersPct: [0, 5, 10, 20],
    summary: summaryByModeAndNoise,
    realScans,
    rows,
  };
  fs.writeFileSync(path.join(outDir, "exp_a2_remy_ablation.json"), JSON.stringify(payload, null, 2));
  console.log("=== EXP A2 REMY DENOISE ABLATION SUMMARY ===");
  for (const v of Object.values(summaryByModeAndNoise)) {
    console.log(JSON.stringify(v));
  }
  console.log("=== REAL SCANS ===");
  for (const s of realScans) {
    console.log(JSON.stringify(s));
  }
}

main();
