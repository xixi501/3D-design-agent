import test from "node:test";
import assert from "node:assert/strict";
import {
  applyCommands,
  auditSafety,
  blankPlan,
  createFurniture,
  importDocument,
} from "../packages/scene-core/src/index.js";
import { compileRectangular } from "../packages/scene-core/src/rectangular.js";
import { exportPlanToDxf } from "../apps/editor/src/export-dxf.js";

function makeRectRoom(widthMm: number, depthMm: number, roomType = "living_dining") {
  return compileRectangular(
    {
      name: "V9测试空间",
      width: { value: widthMm, unit: "mm" },
      depth: { value: depthMm, unit: "mm" },
      doors: [{ side: "south", position: "center" }],
      windows: [{ side: "north", position: "center" }],
      roomType,
    },
    "v9-test-seed",
  ).state;
}

test("V9 exportPlanToDxf produces valid AutoCAD R12 layers, walls, doors, and furniture", () => {
  const state = makeRectRoom(4800, 3800, "living_dining");
  const sofa = createFurniture("sofa", 2400, 1800, { rot: 0 });
  const next = applyCommands(state, [
    { type: "add", collection: "furniture", object: sofa },
  ]);
  const dxf = exportPlanToDxf(next.plan);
  assert.match(dxf, /AC1009/);
  assert.match(dxf, /A-WALL/);
  assert.match(dxf, /A-OPENING/);
  assert.match(dxf, /I-FURN/);
  assert.match(dxf, /A-ROOM-TXT/);
  assert.match(dxf, /EOF\r\n$/);
});

test("V9 per-wall independent PBR accent finishes persist cleanly through applyCommands and importDocument", () => {
  const state = makeRectRoom(4200, 3600, "master_bedroom");
  const northWall = state.plan.walls[0];
  const updated = applyCommands(state, [
    {
      type: "update",
      collection: "walls",
      id: northWall.id,
      patch: { accent: "walnutSlats" },
    },
  ]);
  assert.equal((updated.plan.walls[0] as any).accent, "walnutSlats");
  const roundtrip = importDocument({ formatVersion: 1, plan: updated.plan });
  assert.equal((roundtrip.plan.walls[0] as any).accent, "walnutSlats");
});

test("V9 auditSafety detects 850mm accessible corridor pinch point between doorway and room interior", () => {
  const state = makeRectRoom(4600, 4600, "master_bedroom");
  const leftBlock = createFurniture("sideboard", 1300, 3650, { w: 1800, d: 500, h: 900 });
  const rightBlock = createFurniture("sideboard", 3300, 3650, { w: 1800, d: 500, h: 900 });
  const next = applyCommands(state, [
    { type: "add", collection: "furniture", object: leftBlock },
    { type: "add", collection: "furniture", object: rightBlock },
  ]);
  const report = auditSafety(next.plan, {
    enabled: true,
    elderlyWheelchair: true,
    accessibleCorridorMm: 850,
  });
  assert.equal(report.wheelchairCircles[0]?.passed, true);
  assert.ok(
    report.issues.some((i) => i.code === "WHEELCHAIR_CORRIDOR_BLOCKED"),
    "Expected WHEELCHAIR_CORRIDOR_BLOCKED warning when doorway corridor is pinched < 850mm",
  );
});
