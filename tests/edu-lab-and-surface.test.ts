import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  checkScene,
  createFurniture,
  isSurfaceHost,
  sceneRoomKind,
} from "../packages/scene-core/src/index.js";
import { SHOWCASE_TEMPLATES, buildTemplatePlan, applyStylePackToPlan } from "../apps/service/src/showcase-templates.js";
import { auditSafety } from "../packages/scene-core/src/safety-audit.js";

const FIXTURES_DIR = path.resolve("fixtures");

test("bio-chem-teaching-lab and multimedia-seminar-room templates compile with 0 check issues", () => {
  for (const templateId of ["bio-chem-teaching-lab", "multimedia-seminar-room"]) {
    const { meta, plan } = buildTemplatePlan(templateId, FIXTURES_DIR);
    assert.equal(meta.tier, "edu_lab");
    const report = checkScene(plan);
    const errors = report.issues.filter((i) => i.level === "error");
    assert.equal(
      errors.length,
      0,
      `${templateId} had check errors: ${errors.map((e) => `${e.code}:${e.message}`).join("; ")}`,
    );
  }
});

test("teaching lab and seminar tabletop keys are recognized as surface hosts and room kinds map cleanly", () => {
  assert.equal(sceneRoomKind("teaching_lab"), "multipurpose");
  assert.equal(sceneRoomKind("seminar_classroom"), "multipurpose");
  for (const key of ["kitchenIsland", "conferenceTable", "pantryCounter", "lectern", "deskBench2"]) {
    const item = createFurniture(key, 3000, 3000);
    assert.equal(isSurfaceHost(item), true, `${key} should be a valid surface host`);
  }
});

test("V7 applyStylePackToPlan locks dark charcoal #353942 rug on darkWood gaming rooms", () => {
  const plan: any = {
    name: "电竞房样式测试",
    rooms: [
      {
        id: "r1",
        name: "电竞房",
        mat: "darkWood",
        pts: [
          { x: 0, y: 0 },
          { x: 4000, y: 0 },
          { x: 4000, y: 3500 },
          { x: 0, y: 3500 },
        ],
      },
    ],
    walls: [],
    nodes: [],
    openings: [],
    furniture: [
      createFurniture("gamingDesk", 800, 1750),
      createFurniture("rug", 2000, 1750, { color: "#ebe5db" }),
    ],
  };
  const styled = applyStylePackToPlan(plan, "modern");
  const rug = styled.furniture.find((f: any) => f.key === "rug");
  assert.equal(rug?.color, "#353942", "darkWood room rug should stay dark charcoal #353942 after modern style pack");
});

test("V8 all 10 non-hazard curated showcase templates compile with 0 errors and elderly-master-suite passes HarmonyOS radar >= 85%", () => {
  const nonHazard = SHOWCASE_TEMPLATES.filter((t) => t.tier !== "safety_lab");
  assert.ok(nonHazard.length >= 10, `Expected >=10 non-hazard templates, got ${nonHazard.length}`);
  for (const tpl of nonHazard) {
    const { plan } = buildTemplatePlan(tpl.id, FIXTURES_DIR);
    const errs = checkScene(plan).issues.filter((i) => i.level === "error");
    assert.equal(errs.length, 0, `${tpl.id} had errors: ${errs.map((e) => `${e.code}:${e.message}`).join("; ")}`);
  }
  const suitePlan = buildTemplatePlan("elderly-master-suite", FIXTURES_DIR).plan;
  const audit = auditSafety(suitePlan);
  assert.ok(audit.radar.coverageRatio >= 0.85, `Expected HarmonyOS suite radar >=85%, got ${(audit.radar.coverageRatio * 100).toFixed(1)}%`);
});
