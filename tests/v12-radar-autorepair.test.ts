import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { autoRepairScene } from "../packages/scene-core/src/auto-repair.js";
import { auditSafety } from "../packages/scene-core/src/safety-audit.js";

test("V12 Sprint 1: elderly-care-hazard auto-repair clears ALL blocking issues (4 -> 0) and achieves >= 92% radar coverage", () => {
  const fixturePath = path.resolve("fixtures/elderly-care-hazard.plan.json");
  const raw = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const plan = raw.plan || raw;

  const before = auditSafety(plan, { enabled: true });
  const beforeBlocking = before.issues.filter((i) => i.level === "error").length;
  assert.ok(beforeBlocking >= 3, `Expected >= 3 initial blocking issues, got ${beforeBlocking}`);
  assert.ok(before.radar.coverageRatio < 0.75, `Expected low initial radar coverage, got ${before.radar.coverageRatio}`);

  const repaired = autoRepairScene(plan, { includeSafety: true });
  const after = auditSafety(repaired.plan, { enabled: true });
  const afterBlocking = after.issues.filter((i) => i.level === "error").length;

  assert.equal(
    afterBlocking,
    0,
    `Expected 0 blocking issues after V12 auto-repair, got ${afterBlocking}: ${JSON.stringify(after.issues.map((i) => i.code))}`,
  );
  assert.ok(
    after.radar.coverageRatio >= 0.92,
    `Expected >= 92% radar coverage after V12 optimization, got ${(after.radar.coverageRatio * 100).toFixed(1)}%`,
  );
  assert.ok(
    repaired.commands.some((c) => c.type === "project"),
    "Expected atomic project command persisting optimized radarSensors",
  );
  assert.ok(
    repaired.changes.some((c) => c.action === "radar_optimized"),
    "Expected radar_optimized change record",
  );
});
