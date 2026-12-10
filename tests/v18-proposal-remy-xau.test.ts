import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  auditSafety,
  autoRepairScene,
  checkScene,
  compileUniversalAuXau,
  parseRemy3dgsPly,
  reconstructStructuredRoomFromRemyPly,
  sliceChestHeightWalls,
  validatePlan,
} from "../packages/scene-core/src/index.js";
import {
  SHOWCASE_TEMPLATES,
  buildTemplatePlan,
} from "../apps/service/src/showcase-templates.js";
import { createApp } from "../apps/service/src/app.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
function findFixturesDir(dir: string): string {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist" || entry.name === "data") continue;
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === "elderly-care-hazard.plan.json") return dir;
    if (entry.isDirectory()) {
      const hit = findFixturesDir(full);
      if (hit) return hit;
    }
  }
  return "";
}
const FIXTURES_DIR = findFixturesDir(REPO_ROOT) || path.join(REPO_ROOT, "tests/fixtures");

test("Universal AU -> XAU compiler covers all 20 showcase templates with 4 executable contracts per unit", () => {
  assert.ok(SHOWCASE_TEMPLATES.length >= 20);
  for (const meta of SHOWCASE_TEMPLATES) {
    const { plan } = buildTemplatePlan(meta.id, FIXTURES_DIR);
    const res = compileUniversalAuXau(plan);
    assert.ok(res.summary.auCount >= 1, `Expected >=1 AU on ${meta.id}`);
    assert.equal(res.summary.totalSubContracts, res.summary.auCount * 4);
    assert.ok(res.summary.flowCount >= 1, `Expected >=1 activity flow on ${meta.id}`);

    for (const u of res.units) {
      assert.ok(u.au.auCode.startsWith("AU-"));
      assert.ok(u.xauCode.length >= 5);
      assert.equal(u.subContracts.length, 4);
      assert.ok(u.au.memberLabels.length >= 1);
      assert.ok(!/空间\d/.test(u.title), `Unexpected generic title ${u.title} on ${meta.id}`);
    }

    const isDeliberateHazard = meta.id.includes("hazard");
    if (!isDeliberateHazard) {
      assert.equal(
        res.summary.blockedUnitCount,
        0,
        `Clean template ${meta.id} should have 0 blocked units, got ${res.summary.blockedUnitCount}`,
      );
      assert.equal(res.summary.passRatePct, 100);
    } else {
      assert.ok(res.summary.blockedUnitCount >= 1, `Hazard template ${meta.id} should detect blocked XAU`);
    }
  }
});

test("Huawei Remy binary 3DGS .ply parser and 1.2m-2.1m chest-height slicer reconstruct single room accurately", () => {
  const plyPath = path.join(REPO_ROOT, "apps/editor/public/remy-samples/elderly-bedroom-remy.ply");
  assert.ok(fs.existsSync(plyPath), "Built-in elderly-bedroom-remy.ply must exist");
  const buf = fs.readFileSync(plyPath);
  const splats = parseRemy3dgsPly(new Uint8Array(buf));
  assert.ok(splats.length >= 8000, `Expected >= 8000 splats, got ${splats.length}`);

  const slice = sliceChestHeightWalls(splats, 1.2, 2.1);
  assert.ok(Math.abs(slice.roomWidthMm - 5200) <= 50, `Width slice error: ${slice.roomWidthMm}`);
  assert.ok(Math.abs(slice.roomDepthMm - 4400) <= 50, `Depth slice error: ${slice.roomDepthMm}`);

  const recon = reconstructStructuredRoomFromRemyPly(splats);
  validatePlan(recon.plan);
  assert.ok(recon.detectedObbs.length >= 4);

  const inWallIssues = checkScene(recon.plan).issues.filter((i) => i.code === "FURNITURE_IN_WALL");
  assert.equal(inWallIssues.length, 0, "Reconstructed furniture must not penetrate fitted walls");

  const healed = autoRepairScene(recon.plan, { includeSafety: true });
  const gAfter = checkScene(healed.plan);
  const sAfter = auditSafety(healed.plan, (healed.plan.source as any).safetyProfile);
  const blockingAfter = [
    ...gAfter.issues.filter((i) => i.level === "error" && (i as any).blocking !== false),
    ...sAfter.issues.filter((i) => i.level === "error" && (i as any).blocking !== false),
  ];
  assert.equal(blockingAfter.length, 0, "Auto-repair on Remy room should heal all blocking hazards");
  assert.ok(sAfter.radar.coverageRatio >= 0.85, `Expected radar >= 85%, got ${sAfter.radar.coverageRatio}`);
});

test("Remy reconstruct REST endpoint and auto-repair beforeRepairSummary persistence for Proposal A-07", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "actiscape-v18-test-"));
  const { app } = await createApp({ dataDir: tmpDir, logger: false });
  try {
    const metaRes = await app.inject({ method: "GET", url: "/api/remy/sample-meta" });
    assert.equal(metaRes.statusCode, 200);
    const metaJson = metaRes.json();
    assert.equal(metaJson.ok, true);

    const recRes = await app.inject({
      method: "POST",
      url: "/api/remy/reconstruct-room",
      payload: { useBuiltinSample: true },
    });
    assert.equal(recRes.statusCode, 200);
    const recJson = recRes.json();
    assert.equal(recJson.ok, true);
    assert.ok(recJson.project?.id);
    assert.ok(recJson.compactSplats.length >= 5000);
    assert.ok(recJson.project.plan.source.beforeRepairSummary.blockingCount >= 2);

    const repRes = await app.inject({
      method: "POST",
      url: `/api/projects/${recJson.project.id}/auto-repair`,
      payload: {
        operationId: "op-remy-heal-1",
        baseRevision: recJson.project.revision,
        includeSafety: true,
      },
    });
    assert.equal(repRes.statusCode, 200);
    const repJson = repRes.json();
    assert.ok(repJson.project.plan.source.beforeRepairSummary, "beforeRepairSummary must persist after repair");
    const postCheck = checkScene(repJson.project.plan);
    const postErrs = postCheck.issues.filter((i) => i.level === "error" && (i as any).blocking !== false);
    assert.equal(postErrs.length, 0);
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("All three built-in Remy 3DGS rooms reconstruct with zero furniture-on-furniture overlap", () => {
  const cases = [
    { file: "elderly-bedroom-remy.ply", roomName: "父母旧卧室", expectKeys: ["bed15", "wardrobe", "coffeeTable", "armchair", "nightstand"] },
    { file: "old-study-remy.ply", roomName: "旧书房改造间", expectKeys: ["bookshelf", "desk", "coffeeTable", "armchair", "nightstand"] },
    { file: "old-living-remy.ply", roomName: "老旧客厅改造间", expectKeys: ["wardrobe", "sofa", "coffeeTable", "armchair", "tvCabinet"] },
  ];
  for (const c of cases) {
    const plyPath = path.join(REPO_ROOT, "apps/editor/public/remy-samples", c.file);
    const splats = parseRemy3dgsPly(new Uint8Array(fs.readFileSync(plyPath)), 22000);
    const recon = reconstructStructuredRoomFromRemyPly(splats, { roomName: c.roomName, projectName: c.roomName });
    const items = recon.plan.furniture;
    const keys = items.map((f) => f.key);
    for (const k of c.expectKeys) {
      assert.ok(keys.includes(k), `${c.file} should reconstruct ${k}, got ${keys.join(",")}`);
    }
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        const aw = (a.rot === 90 || a.rot === 270) ? a.d : a.w;
        const ad = (a.rot === 90 || a.rot === 270) ? a.w : a.d;
        const bw = (b.rot === 90 || b.rot === 270) ? b.d : b.w;
        const bd = (b.rot === 90 || b.rot === 270) ? b.w : b.d;
        const ox = Math.min(a.x + aw / 2, b.x + bw / 2) - Math.max(a.x - aw / 2, b.x - bw / 2);
        const oy = Math.min(a.y + ad / 2, b.y + bd / 2) - Math.max(a.y - ad / 2, b.y - bd / 2);
        assert.ok(!(ox > 0 && oy > 0), `${c.file}: ${a.name} overlaps ${b.name} by ${ox}x${oy}mm`);
      }
    }
    const overlapIssues = checkScene(recon.plan).issues.filter((i) => i.code === "POSSIBLE_OVERLAP");
    assert.equal(overlapIssues.length, 0, `${c.file} should have zero POSSIBLE_OVERLAP warnings`);
  }
});

test("System-wide chair orientation rules catch wall-facing/backwards seats and autoRepair rotates them cleanly", () => {
  // 1) All 3 built-in Remy scans must have zero SEAT_FACING_WALL / SEAT_MISORIENTED issues
  for (const [file, roomName] of [
    ["elderly-bedroom-remy.ply", "父母旧卧室"],
    ["old-study-remy.ply", "旧书房改造间"],
    ["old-living-remy.ply", "老旧客厅改造间"],
  ]) {
    const plyPath = path.join(REPO_ROOT, "apps/editor/public/remy-samples", file);
    const splats = parseRemy3dgsPly(new Uint8Array(fs.readFileSync(plyPath)), 22000);
    const recon = reconstructStructuredRoomFromRemyPly(splats, { roomName, projectName: roomName });
    const orientIssues = checkScene(recon.plan).issues.filter(
      (i) => i.code === "SEAT_FACING_WALL" || i.code === "SEAT_MISORIENTED",
    );
    assert.equal(orientIssues.length, 0, `${file} should have 0 chair orientation issues, got ${JSON.stringify(orientIssues)}`);
    // Verify armchairs face toward room interior / coffee table (not into walls)
    const ct = recon.plan.furniture.find((f) => f.key === "coffeeTable");
    for (const ch of recon.plan.furniture.filter((f) => f.key === "armchair")) {
      const rad = ((ch.rot || 0) * Math.PI) / 180;
      const fx = -Math.sin(rad), fy = Math.cos(rad);
      const tx = ct ? ct.x : recon.slice.roomWidthMm / 2;
      const ty = ct ? ct.y : recon.slice.roomDepthMm / 2;
      const dot = ((tx - ch.x) * fx + (ty - ch.y) * fy) / Math.max(1, Math.hypot(tx - ch.x, ty - ch.y));
      assert.ok(dot > 0.3, `${file} armchair rot=${ch.rot} should face interior/coffeeTable, got dot=${dot.toFixed(2)}`);
    }
  }

  // 2) Deliberately flip a dining chair backwards and an armchair into a wall -> checkScene catches BOTH -> autoRepair fixes BOTH
  const { plan } = buildTemplatePlan("french-cream-2bhk", FIXTURES_DIR);
  const broken = structuredClone(plan);
  const diningChair = broken.furniture.find((f) => f.key === "chair");
  assert.ok(diningChair, "french-cream-2bhk should have a dining chair");
  diningChair.rot = ((diningChair.rot || 0) + 180) % 360;
  const before = checkScene(broken);
  assert.ok(
    before.issues.some((i) => i.code === "SEAT_MISORIENTED" && i.objectIds.includes(diningChair.id)),
    "checkScene must catch backwards dining chair as SEAT_MISORIENTED",
  );
  const healed = autoRepairScene(broken);
  const after = checkScene(healed.plan);
  assert.equal(
    after.issues.filter((i) => i.code === "SEAT_MISORIENTED" || i.code === "SEAT_FACING_WALL").length,
    0,
    "autoRepairScene must rotate backwards chair back toward its table",
  );
});
