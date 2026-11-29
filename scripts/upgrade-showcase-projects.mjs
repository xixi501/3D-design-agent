import path from "node:path";
import crypto from "node:crypto";
import { checkScene } from "../packages/scene-core/src/index.js";
import { buildTemplatePlan, SHOWCASE_TEMPLATES } from "../apps/service/src/showcase-templates.js";
import { assignCoherentHeroAssets } from "../apps/service/src/hero-selector.js";
import { ProjectStore } from "../apps/service/src/store.js";

const fixturesDir = path.resolve("fixtures");
const dataDir = path.resolve("data");

console.log("=== VERIFYING ALL 10 SHOWCASE TEMPLATES (WITH COHERENT HERO ASSETS) ===");
let anyFailure = false;
for (const meta of SHOWCASE_TEMPLATES) {
  const { plan } = buildTemplatePlan(meta.id, fixturesDir);
  const report = checkScene(plan);
  const errors = report.issues.filter((i) => i.level === "error" && i.blocking !== false);
  const heroBound = plan.furniture.filter((f) => f.opt?.heroId).length;
  const safetyExpected = meta.tier === "safety_lab";
  console.log(
    `  ${meta.id.padEnd(26)} | rooms=${plan.rooms.length} furn=${plan.furniture.length} heroBound=${heroBound} | errors=${errors.length}` +
      (errors.length ? ` -> ${errors.map((e) => e.code).join(",")}` : ""),
  );
  if (!safetyExpected && errors.length > 0) {
    anyFailure = true;
    console.error("UNEXPECTED TEMPLATE ERRORS:", meta.id, errors);
  }
}
if (anyFailure) process.exit(1);

const TARGET_ID = "344b1655-4733-4f81-8b39-42f5c349b5f0";
const store = new ProjectStore(dataDir);
const now = new Date().toISOString();

// 1) In-place upgrade of the primary advisor showcase project 344b1655
const existing = store.get(TARGET_ID);
if (existing) {
  const { plan } = buildTemplatePlan("modern-3bhk-fullhome", fixturesDir);
  const report = checkScene(plan);
  const errors = report.issues.filter((i) => i.level === "error" && i.blocking !== false);
  if (errors.length > 0) {
    console.error("REFUSING to overwrite 344b1655 with check errors:", errors);
    process.exit(1);
  }
  const nextState = { plan, roomLabelArchive: [] };
  const nextRevision = existing.revision + 1;
  const row = store.db.prepare("SELECT state, timeline, cursor FROM projects WHERE id=?").get(TARGET_ID);
  const prevState = JSON.parse(row.state);
  const timeline = JSON.parse(row.timeline || "[]").slice(0, row.cursor || 0);
  timeline.push({
    id: `upgrade-${crypto.randomUUID()}`,
    summary: "V2 资产净化与成套智能选品升级（绑定 VLM 审美英雄资产、消除违和道具）",
    at: now,
    before: prevState,
    after: nextState,
  });
  const trimmed = timeline.slice(-200);
  store.db
    .prepare("UPDATE projects SET revision=?, updated=?, state=?, timeline=?, cursor=? WHERE id=?")
    .run(nextRevision, now, JSON.stringify(nextState), JSON.stringify(trimmed), trimmed.length, TARGET_ID);
  console.log(
    `UPDATED ${TARGET_ID} in-place -> rev=${nextRevision}, furn=${plan.furniture.length}, heroBound=${plan.furniture.filter((f) => f.opt?.heroId).length}`,
  );
}

// 2) Refresh coherent opt.heroId across ALL existing non-empty projects in data/projects.sqlite
//    (including historical showcases like 阳光客餐厅 · 36.4㎡) without altering geometry/safety coordinates.
const rows = store.db.prepare("SELECT id, revision, state FROM projects").all();
let upgradedCount = 0;
for (const row of rows) {
  if (row.id === TARGET_ID) continue;
  let state;
  try {
    state = JSON.parse(row.state);
  } catch {
    continue;
  }
  const plan = state?.plan;
  if (!plan || !Array.isArray(plan.furniture) || plan.furniture.length === 0) continue;

  const beforeJson = JSON.stringify(plan.furniture.map((f) => f.opt?.heroId || null));
  const inferredStyle =
    plan.furniture.find((f) => f.opt?.style && !["american", "industrial"].includes(f.opt.style))?.opt?.style ||
    (plan.name?.includes("中式")
      ? "chinese"
      : plan.name?.includes("奶油")
        ? "cream"
        : plan.name?.includes("日式")
          ? "japanese"
          : plan.name?.includes("欧式")
            ? "luxury"
            : "modern");

  for (const f of plan.furniture) {
    if (f.opt?.style === "american" || f.opt?.style === "industrial") {
      f.opt = { ...f.opt, style: "modern" };
    }
  }
  assignCoherentHeroAssets(plan, inferredStyle);

  const afterJson = JSON.stringify(plan.furniture.map((f) => f.opt?.heroId || null));
  if (afterJson !== beforeJson) {
    store.db
      .prepare("UPDATE projects SET updated=?, state=? WHERE id=?")
      .run(now, JSON.stringify(state), row.id);
    upgradedCount++;
  }
}
console.log(`BATCH_UPGRADED_DB_PROJECTS=${upgradedCount} / ${rows.length}`);
store.close();
