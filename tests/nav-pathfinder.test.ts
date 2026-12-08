import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  autoRepairScene,
  blankPlan,
  buildNavGrid,
  compileUniversalAuXau,
  createFurniture,
  findNavPath,
  wallGeometry,
} from "../packages/scene-core/src/index.js";
import { buildTemplatePlan } from "../apps/service/src/showcase-templates.js";

const FIXTURES_DIR = path.resolve(import.meta.dirname, "../fixtures");

function makeTwoRoomPlan(blockDoorway: boolean) {
  const plan = blankPlan();
  plan.name = "双室动线测试";
  plan.nodes = [
    { id: "n1", x: 0, y: 0 },
    { id: "n2", x: 6000, y: 0 },
    { id: "n3", x: 6000, y: 4000 },
    { id: "n4", x: 0, y: 4000 },
    { id: "n5", x: 3000, y: 0 },
    { id: "n6", x: 3000, y: 4000 },
  ];
  plan.walls = [
    { id: "w1", a: "n1", b: "n5", t: 200, bearing: true },
    { id: "w2", a: "n5", b: "n2", t: 200, bearing: true },
    { id: "w3", a: "n2", b: "n3", t: 200, bearing: true },
    { id: "w4", a: "n3", b: "n6", t: 200, bearing: true },
    { id: "w5", a: "n6", b: "n4", t: 200, bearing: true },
    { id: "w6", a: "n4", b: "n1", t: 200, bearing: true },
    { id: "wmid", a: "n5", b: "n6", t: 160, bearing: false },
  ];
  // Interior door near bottom of middle partition wall (y = 3000)
  plan.openings = [
    {
      id: "door-mid",
      wall: "wmid",
      type: "door",
      pos: 3000,
      width: 900,
      sill: 0,
      head: 2100,
      swing: 1,
      dir: 1,
    } as any,
  ];
  plan.rooms = [
    { id: "r1", name: "客厅", x: 1500, y: 2000 },
    { id: "r2", name: "卧室", x: 4500, y: 2000 },
  ];
  const sofa = createFurniture("sofa", 1200, 1100, { name: "布艺沙发", rot: 0 });
  const bed = createFurniture("bed18", 4700, 1300, { name: "主卧双人床", rot: 0 });
  plan.furniture.push(sofa, bed);
  if (blockDoorway) {
    const blocker = createFurniture("cabWardrobe", 3000, 3000, {
      name: "挡门大衣柜",
      w: 1400,
      d: 650,
      h: 2100,
      rot: 0,
    });
    blocker.id = "blocker-wardrobe";
    plan.furniture.push(blocker);
  }
  return plan;
}

test("A* nav-pathfinder routes around partition wall through interior doorway", () => {
  const plan = makeTwoRoomPlan(false);
  const grid = buildNavGrid(plan, { roleKind: "human", floor: 1 });
  assert.ok(grid.portals.length >= 1, "should detect interior doorway portal");
  // Start in top-left of room 1, goal in top-right of room 2
  const res = findNavPath(grid, [1200, 2100], [4500, 2600]);
  assert.equal(res.reachable, true, "rooms connected by interior door must be reachable");
  assert.ok(res.points.length >= 3, "path should bend through the doorway");

  // Verify no segment crosses solid portion of middle wall (x=3000, y in [0, 2400])
  for (let i = 0; i < res.points.length - 1; i++) {
    const [x0, y0] = res.points[i];
    const [x1, y1] = res.points[i + 1];
    if ((x0 < 3000 && x1 > 3000) || (x0 > 3000 && x1 < 3000)) {
      const t = (3000 - x0) / (x1 - x0);
      const yCross = y0 + (y1 - y0) * t;
      assert.ok(
        yCross >= 2450 && yCross <= 3550,
        `Crossing middle partition at y=${Math.round(yCross)} should pass through doorway [2550..3450]`,
      );
    }
  }
});

test("A* nav-pathfinder detects exact blocking furniture when doorway is obstructed", () => {
  const plan = makeTwoRoomPlan(true);
  const grid = buildNavGrid(plan, { roleKind: "wheelchair", floor: 1 });
  const res = findNavPath(grid, [1200, 2200], [4600, 2400]);
  assert.equal(res.reachable, false, "obstructed doorway must report unreachable");
  assert.equal(res.blockerFurnitureId, "blocker-wardrobe");
  assert.equal(res.blockerFurnitureName, "挡门大衣柜");
  assert.ok(Array.isArray(res.blockedAtMm), "should report stop coordinate in front of obstacle");
});

test("compileUniversalAuXau generates A*-routed scriptSteps & respects 2F void cutout", () => {
  const duplex = buildTemplatePlan("duplex-harmony-villa", FIXTURES_DIR);
  assert.ok(duplex, "duplex-harmony-villa template must exist");
  const compiled = compileUniversalAuXau(duplex.plan);
  assert.ok(compiled.scriptSteps.length >= 4, "duplex must produce multi-step daily living script");
  assert.ok(compiled.flows.length >= 2, "duplex must produce 1F and 2F A* flows");

  const mf = (duplex.plan.source as any)?.multiFloor;
  const lv2 = mf?.levels?.find((l: any) => l.level === 2);
  const voidRect = lv2?.voidRect;
  const f2Flow = compiled.flows.find((f) => f.floor === 2);
  assert.ok(f2Flow && f2Flow.points.length >= 2, "2F flow must exist");
  if (voidRect) {
    for (const [x, y] of f2Flow.points) {
      const insideVoid =
        x > voidRect.x + 80 &&
        x < voidRect.x + voidRect.w - 80 &&
        y > voidRect.y + 80 &&
        y < voidRect.y + voidRect.d - 80;
      assert.equal(insideVoid, false, `2F waypoint (${x},${y}) must not float inside double-height atrium void`);
    }
  }
  assert.ok(wallGeometry(duplex.plan).active.length > 0);
});

test("elderly-care-hazard autoRepair improves daily script reachability and clears unit blockers", () => {
  const tpl = buildTemplatePlan("elderly-care-hazard", FIXTURES_DIR);
  assert.ok(tpl, "elderly-care-hazard template must exist");
  const before = compileUniversalAuXau(tpl.plan);
  assert.ok(before.summary.blockedUnitCount > 0, "before-repair eldercare scene should report blocked units");
  const repaired = autoRepairScene(tpl.plan, { includeSafety: true });
  const after = compileUniversalAuXau(repaired.plan);
  assert.ok(
    after.summary.blockedUnitCount < before.summary.blockedUnitCount,
    "after autoRepairScene, blocked units must strictly decrease",
  );
  assert.ok(
    after.scriptSteps.some((s) => s.harmonyMode === "night_care"),
    "eldercare daily script must include a night_care step",
  );
});
