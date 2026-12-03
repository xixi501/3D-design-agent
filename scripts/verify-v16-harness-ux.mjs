#!/usr/bin/env node
/**
 * V16 Outer-Loop Self-Evolving Harness, Dropdown Anti-Clip, 2F Pure Isolation & Executive Dossier Gate
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { launch } from "../reference/upstream/scripts/browser.mjs";

const argVal = (prefix) => process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
const BASE = (argVal("--base-url=") || process.env.ACTISCAPE_URL || "http://127.0.0.1:3131").replace(/\/$/, "");
const PUBLIC = (argVal("--public-url=") || BASE).replace(/\/$/, "");
const SHOT_DIR = argVal("--shot-dir=") || "/tmp/v16-showcase-1080p";
fs.mkdirSync(SHOT_DIR, { recursive: true });

const WS = "v16-harness-gate";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function assertCheck(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function apiReq(origin, route, opts = {}) {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${origin}${route}`, {
        ...opts,
        headers: {
          "content-type": "application/json",
          "x-actiscape-workspace": WS,
          ...(opts.headers || {}),
        },
      });
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        await wait(1000);
        continue;
      }
      const data = await res.json().catch(() => ({}));
      return { status: res.status, ok: res.ok, data };
    } catch (e) {
      lastErr = e;
      await wait(1000);
    }
  }
  throw lastErr;
}

// --- Part 1: Outer-Loop Harness Live Backend & Public API Gate ---
const ledgerRes = await apiReq(PUBLIC, "/api/harness/ledger");
assertCheck("Public GET /api/harness/ledger online & seeded", ledgerRes.ok && ledgerRes.data.totalRules >= 6, `rules=${ledgerRes.data.totalRules}, promoted=${ledgerRes.data.promotedPatches}`);

// Gatekeeper MUST reject an invalid colliding plan (422 GATE_REJECTED)
const badPlan = {
  name: "违规碰撞测试",
  rooms: [],
  walls: [
    { id: "w1", a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, thickness: 200 },
    { id: "w2", a: { x: 4000, y: 0 }, b: { x: 4000, y: 4000 }, thickness: 200 },
    { id: "w3", a: { x: 4000, y: 4000 }, b: { x: 0, y: 4000 }, thickness: 200 },
    { id: "w4", a: { x: 0, y: 4000 }, b: { x: 0, y: 0 }, thickness: 200 },
  ],
  openings: [],
  furniture: [
    { id: "f1", key: "bed", name: "床A", x: 2000, y: 2000, w: 1800, d: 2000, h: 900, rot: 0 },
    { id: "f2", key: "wardrobe", name: "穿模衣柜B", x: 2000, y: 2000, w: 1200, d: 600, h: 2100, rot: 0 },
  ],
};
const rejectRes = await apiReq(PUBLIC, "/api/harness/distill-tweak", {
  method: "POST",
  body: JSON.stringify({ projectName: "违规碰撞测试", plan: badPlan, sourceKind: "user_3d_tweak" }),
});
assertCheck("Harness Gatekeeper rejects colliding trajectory (HTTP 422)", rejectRes.status === 422 && rejectRes.data.error === "GATE_REJECTED", `status=${rejectRes.status}, code=${rejectRes.data.error}`);

// Create clean duplex project & distill valid tweak
const pCreate = await apiReq(PUBLIC, "/api/projects", { method: "POST", body: JSON.stringify({ name: "V16-Duplex-Verify" }) });
const pidDuplex = pCreate.data.project?.id || pCreate.data.id;
await apiReq(PUBLIC, `/api/projects/${pidDuplex}/apply-template`, { method: "POST", body: JSON.stringify({ templateId: "duplex-harmony-villa" }) });

const validDistill = await apiReq(PUBLIC, "/api/harness/distill-tweak", {
  method: "POST",
  body: JSON.stringify({
    projectId: pidDuplex,
    projectName: "260㎡ 鸿蒙全屋智能双层空中别墅",
    sourceKind: "user_3d_tweak",
    itemName: "现代轻奢四人主沙发",
  }),
});
assertCheck("Harness distills gate-verified 3D tweak into ExperienceRuleV1", validDistill.ok && validDistill.data.ok === true && Boolean(validDistill.data.rule?.id), `ruleId=${validDistill.data.rule?.id}`);

// Run live A/B Evolution Benchmark across all 3 target cases
for (const cid of ["elderly_wardrobe_door", "medical_hall_radar", "commercial_desk_swing"]) {
  const ab = await apiReq(PUBLIC, "/api/harness/ab-benchmark", { method: "POST", body: JSON.stringify({ caseId: cid }) });
  assertCheck(
    `A/B Evolution Benchmark (${cid}) evolved beats cold baseline`,
    ab.ok && ab.data.evolved?.firstPassViolations === 0 && ab.data.evolved?.firstPassViolations < ab.data.baseline?.firstPassViolations && ab.data.evolved?.sandboxRetries === 0,
    `baseline=${ab.data.baseline?.firstPassViolations}errs/${ab.data.baseline?.sandboxRetries}retries -> evolved=${ab.data.evolved?.firstPassViolations}errs/0retries (${ab.data.evolved?.elapsedMs}ms)`,
  );
}

// Promote newly distilled rule to Skill Patch after regression check
const promoteRes = await apiReq(PUBLIC, "/api/harness/promote-patch", {
  method: "POST",
  body: JSON.stringify({ id: validDistill.data.rule.id }),
});
assertCheck("Canary promotion passes 42-skill & 20-case zero-regression gate", promoteRes.ok && promoteRes.data.rule?.promotedPatchStatus === "promoted" && promoteRes.data.regressionCheck?.regressionsFound === 0, `id=${promoteRes.data.rule?.id}, skill=${promoteRes.data.rule?.targetSkillId}`);

// Create commercial-harmony-flagship & assert 0 errors AND 0 warnings
const pCom = await apiReq(PUBLIC, "/api/projects", { method: "POST", body: JSON.stringify({ name: "V16-Commercial-Verify" }) });
const pidCom = pCom.data.project?.id || pCom.data.id;
const comApply = await apiReq(PUBLIC, `/api/projects/${pidCom}/apply-template`, { method: "POST", body: JSON.stringify({ templateId: "commercial-harmony-flagship" }) });
const comIssues = comApply.data.check?.issues || [];
assertCheck("commercial-harmony-flagship has 0 errors AND 0 overlap warnings", comIssues.length === 0, `issues=${comIssues.length}`);

// --- Part 2: Real Browser Pixel & Geometry Verification ---
const browser = await launch({ gpu: false, viewport: { width: 1920, height: 1080 }, args: ["--no-proxy-server"] });
const page = await browser.newPage();
page.setDefaultTimeout(30000);
await page.setCacheEnabled(false);

const pageErrors = [];
const failedHttp = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("favicon")) failedHttp.push(`${r.status()} ${r.url()}`);
});

await page.goto(`${BASE}/?workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await page.evaluate((ws) => localStorage.setItem("actiscape-workspace-id", ws), WS);
await wait(900);

// 1) Open #product-tour-menu and assert ALL 6 cards are unclipped (height >= 52px, span fully inside button, left-aligned!)
await page.evaluate(() => {
  const m = document.getElementById("product-tour-menu");
  if (m) m.open = true;
});
await wait(450);
const dropdownGeom = await page.evaluate(() => {
  const btns = [...document.querySelectorAll("#product-tour-menu .product-tour-pop button")];
  return btns.map((b) => {
    const br = b.getBoundingClientRect();
    const sp = b.querySelector(".pt-copy span")?.getBoundingClientRect();
    const cs = getComputedStyle(b);
    return {
      tour: b.getAttribute("data-tour"),
      h: Math.round(br.height),
      scrollClip: b.scrollHeight > b.clientHeight + 2,
      spanClipped: sp ? sp.bottom > br.bottom - 2 : true,
      textAlign: cs.textAlign,
    };
  });
});
const allTourUnclipped = dropdownGeom.length === 6 && dropdownGeom.every((x) => x.h >= 52 && !x.scrollClip && !x.spanClipped && x.textAlign === "left");
assertCheck("Product Tour dropdown 6 cards unclipped & left-aligned (zero text chop)", allTourUnclipped, JSON.stringify(dropdownGeom));
await page.screenshot({ path: path.join(SHOT_DIR, "v16_01_product_tour_dropdown_1080p.png") });
await page.evaluate(() => {
  const m = document.getElementById("product-tour-menu");
  if (m) m.open = false;
});

// 2) Open duplex-harmony-villa & check ALL other dropdowns (.export-actions, .more-actions, #stage-more) + 2F pure isolation!
await page.goto(`${BASE}/?project=${encodeURIComponent(pidDuplex)}&workspace=${encodeURIComponent(WS)}&debug`, { waitUntil: "networkidle2" });
await wait(1700);

const otherMenusOk = await page.evaluate(() => {
  const sels = [".export-actions", ".more-actions", "#stage-more"];
  const bad = [];
  for (const s of sels) {
    const det = document.querySelector(s);
    if (!det) continue;
    det.open = true;
    const btns = [...det.querySelectorAll("button")];
    for (const b of btns) {
      if (b.hidden || getComputedStyle(b).display === 'none') continue;
      const r = b.getBoundingClientRect();
      if (r.height < 30 || b.scrollHeight > b.clientHeight + 3) {
        bad.push({ menu: s, text: b.textContent?.trim(), h: r.height, sh: b.scrollHeight, ch: b.clientHeight });
      }
    }
    det.open = false;
  }
  return { badCount: bad.length, bad };
});
assertCheck("All other dropdown menus (.export-actions / .more-actions / #stage-more) unclipped", otherMenusOk.badCount === 0, JSON.stringify(otherMenusOk));

// Switch to 2F 二层 (data-mf="2") — which also auto-activates 3D stage — and assert ZERO 1F roomLabels & ZERO 1F HarmonyOS props!
await page.evaluate(() => document.querySelector('#multifloor-bar button[data-mf="2"]')?.click());
await wait(950);
const iso2f = await page.evaluate(() => {
  const app = window.__actiscape;
  const visible1fLabels = (app?.three?.roomLabels || []).filter((sp) => sp.visible).length;
  // Also check HarmonyOS group children with devFloor === 1
  let visible1fHarmony = 0;
  app?.three?.scene?.traverse((obj) => {
    if (obj.userData?.devFloor === 1 && obj.visible) visible1fHarmony++;
  });
  return { visible1fLabels, visible1fHarmony };
});
assertCheck("2F 二层 mode cleanly hides all 1F room labels & 1F HarmonyOS props", iso2f.visible1fLabels === 0 && iso2f.visible1fHarmony === 0, JSON.stringify(iso2f));
await page.screenshot({ path: path.join(SHOT_DIR, "v16_02_duplex_2f_clean_isolation_1080p.png") });

// Restore exploded view & verify left-rail Harness pill + contextual starter chips
await page.evaluate(() => document.querySelector('#multifloor-bar button[data-mf="exploded"]')?.click());
await wait(600);
const railCheck = await page.evaluate(() => ({
  hasFlywheelPill: Boolean(document.querySelector("#open-harness-flywheel")),
  hasDossierQuick: Boolean(document.querySelector("#open-dossier-quick")),
  expCount: Number(document.querySelector("#harness-exp-count")?.textContent || "0"),
  distillHiddenInitially: Boolean((document.querySelector("#harness-distill-bar"))?.hidden),
  hasPlainOwnerNeeds: (document.querySelector("#agent-host")?.textContent || "").includes("本案业主需求"),
}));
assertCheck("Left AI rail shows clean cross-case Harness pill, plain owner-needs & 0 false distill popup", railCheck.hasFlywheelPill && railCheck.hasDossierQuick && railCheck.expCount >= 6 && railCheck.distillHiddenInitially && railCheck.hasPlainOwnerNeeds, JSON.stringify(railCheck));

// 3) Open commercial-harmony-flagship in Cinema mode -> capture clean 0-warning view!
await page.goto(`${BASE}/?project=${encodeURIComponent(pidCom)}&workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await wait(1600);
await page.evaluate(() => document.querySelector("#safety-twin-btn")?.click());
await wait(800);
await page.evaluate(() => document.querySelector('[data-hm="cinema"]')?.click());
await wait(1200);
const yellowWarns = await page.evaluate(() => (document.body.innerText || "").includes("POSSIBLE_OVERLAP"));
assertCheck("Commercial showroom UI has 0 POSSIBLE_OVERLAP warnings", !yellowWarns);
await page.screenshot({ path: path.join(SHOT_DIR, "v16_03_commercial_zero_warnings_1080p.png") });

// 4) Open AgentArts Cockpit Tab 5 (5. 外层 Harness 自进化飞轮) & run live A/B comparison!
await page.evaluate(() => document.querySelector("#open-harness-flywheel")?.click());
await page.waitForSelector('#aa-run-ab', { timeout: 10000 });
await wait(1100);
const tab5Ok = await page.evaluate(() => {
  const txt = document.querySelector("#aa-body")?.textContent || "";
  return txt.includes("A/B 自进化实效实时对决实验台") && txt.includes("一次全过") && txt.includes("actiscape.experience.v1");
});
assertCheck("AgentArts Cockpit Tab 5 renders live A/B evolution benchmark & 3-source ledger", tab5Ok);
await page.screenshot({ path: path.join(SHOT_DIR, "v16_04_agentarts_tab5_harness_ab_1080p.png") });
await page.evaluate(() => document.querySelector("#aa-close")?.click());
await wait(300);

// 5) Open 42-Skill Studio & verify promoted Harness patch badge in Contract Inspector!
await page.goto(`${BASE}/?project=${encodeURIComponent(pidDuplex)}&workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await wait(1500);
await page.evaluate(() => document.querySelector("#open-skill-studio")?.click());
await page.waitForSelector(".ss-modal", { timeout: 10000 });
await wait(800);
// Click a skill card with promoted Harness patch to inspect Contract Inspector
await page.evaluate(() => {
  const cards = [...document.querySelectorAll("[data-skill-id], [data-skill], [data-select-skill], .ss-rec-card, .ss-cat-card, .ss-card")];
  const hit = cards.find((c) => {
    const sid = c.getAttribute("data-skill-id") || c.getAttribute("data-skill") || c.textContent || "";
    return ["duplex-vertical-circulation", "harmonyos-whole-home-plc", "medical-rehab-accessibility", "双层", "鸿蒙", "医养"].some((k) => sid.includes(k));
  });
  if (hit) hit.click();
});
await wait(550);
const patchShown = await page.evaluate(() => (document.querySelector(".ss-modal")?.textContent || "").includes("已融合外层 Harness 自进化补丁"));
assertCheck("Skill Studio Contract Inspector displays promoted Harness patches", patchShown);
await page.screenshot({ path: path.join(SHOT_DIR, "v16_05_skill_contract_evolved_patch_1080p.png") });
await page.evaluate(() => document.querySelector("#ss-close")?.click());
await wait(300);

// 6) Open upgraded 全案空间交付报告 (#open-dossier-quick) & verify pure Chinese swatches + Harness provenance!
await page.evaluate(() => document.querySelector("#open-dossier-quick")?.click());
await page.waitForSelector("#mb-sheet", { timeout: 10000 });
await wait(1000);
const dossierCheck = await page.evaluate(() => {
  const txt = document.querySelector("#mb-sheet")?.textContent || "";
  const rawEn = /White Oak Herringbone|Warm Mist Wall Paint|MATERIAL MOODBOARD/.test(txt);
  return {
    hasTitle: txt.includes("全案空间交付报告") || txt.includes("全案交付报告"),
    hasMultiFloorKpi: txt.includes("双层立体楼宇"),
    hasHarnessProvenance: txt.includes("外层 Harness 本案命中自进化经验溯源"),
    rawEn,
  };
});
assertCheck("Executive Delivery Dossier renders multi-floor KPI, Harness provenance & 0 raw English", dossierCheck.hasTitle && dossierCheck.hasMultiFloorKpi && dossierCheck.hasHarnessProvenance && !dossierCheck.rawEn, JSON.stringify(dossierCheck));
await page.screenshot({ path: path.join(SHOT_DIR, "v16_06_executive_delivery_dossier_1080p.png") });


// 7) LIVE Turn-1 Natural-Language Double-Floor Generation ("给我生成一个双层欧式古典别墅")!
async function runPublicAgent(projectId, input, mode) {
  const cRes = await apiReq(PUBLIC, "/api/agent/conversations", {
    method: "POST",
    body: JSON.stringify({ projectId }),
  });
  const cid = cRes.data?.id;
  if (!cid) return { status: `conv_err_${cRes.status}`, data: cRes.data };
  const tRes = await apiReq(PUBLIC, `/api/agent/conversations/${cid}/tasks`, {
    method: "POST",
    body: JSON.stringify({
      requestId: crypto.randomUUID(),
      projectId,
      input,
      selectedIds: [],
      preferLocal: true,
      ...(mode ? { mode } : {}),
    }),
  });
  let task = tRes.data?.task || tRes.data;
  const terminal = new Set(["completed", "failed", "waiting_input", "cancelled", "conflict"]);
  for (let k = 0; k < 55 && task?.id && !terminal.has(task.status); k++) {
    await wait(1000);
    const poll = await apiReq(PUBLIC, `/api/agent/tasks/${task.id}`);
    task = poll.data?.task || poll.data;
  }
  return task;
}

const pNl = await apiReq(PUBLIC, "/api/projects", { method: "POST", body: JSON.stringify({ name: "V16-NL-Duplex-Verify" }) });
const pidNl = pNl.data.project?.id || pNl.data.id;
const nlDone = await runPublicAgent(
  pidNl,
  "给我生成一个双层欧式古典别墅，一楼挑空客厅餐厅厨房，二楼全景主卧次卧和书房",
  "generate_rectangular",
);
const nlProjRes = await apiReq(PUBLIC, `/api/projects/${pidNl}`);
const nlPlan = nlProjRes.data.plan || nlProjRes.data.project?.plan || {};
const nlMf = nlPlan.source?.multiFloor;
const nlChkRes = await apiReq(PUBLIC, `/api/projects/${pidNl}/checks`);
const nlErrs = (nlChkRes.data.issues || []).filter((i) => i.level === "error");
assertCheck(
  "NL natural-language duplex generation produces real 3D 1F+2F multiFloor with 0 errors",
  nlDone?.status === "completed" && Array.isArray(nlMf?.levels) && nlMf.levels.length === 2 && nlPlan.rooms?.length >= 3 && nlMf.levels[1].plan?.rooms?.length >= 3 && nlErrs.length === 0,
  `status=${nlDone?.status}, 1F_rooms=${nlPlan.rooms?.length}, 2F_rooms=${nlMf?.levels?.[1]?.plan?.rooms?.length}, errs=${nlErrs.length}`,
);

// 8) LIVE Turn-2 Edit-Mode Follow-up ("我要一个双层的" on an existing single-floor project) upgrades cleanly to 1F+2F!
const pUp = await apiReq(PUBLIC, "/api/projects", { method: "POST", body: JSON.stringify({ name: "V16-Single-To-Duplex" }) });
const pidUp = pUp.data.project?.id || pUp.data.id;
await apiReq(PUBLIC, `/api/projects/${pidUp}/apply-template`, { method: "POST", body: JSON.stringify({ templateId: "modern-wood-3br" }) });
const upDone = await runPublicAgent(
  pidUp,
  "我要一个双层的，帮我做成双层复式",
  "edit",
);
const upProjRes = await apiReq(PUBLIC, `/api/projects/${pidUp}`);
const upMf = (upProjRes.data.plan || upProjRes.data.project?.plan || {}).source?.multiFloor;
assertCheck(
  "Follow-up edit prompt '我要一个双层的' upgrades single-floor project to real 1F+2F duplex",
  upDone?.status === "completed" && Array.isArray(upMf?.levels) && upMf.levels.length === 2,
  `status=${upDone?.status}, levels=${upMf?.levels?.length || 1}, msg=${String(upDone?.result?.message || "").slice(0, 80)}`,
);

// Open the AI-generated European Classical Duplex in 3D browser & verify #multifloor-bar + clean left rail!
await page.goto(`${BASE}/?project=${encodeURIComponent(pidNl)}&workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await wait(1800);
await page.evaluate(() => document.querySelector('#multifloor-bar button[data-mf="exploded"]')?.click());
await wait(950);
const nlUiOk = await page.evaluate(() => {
  const bar = document.getElementById("multifloor-bar");
  return Boolean(bar && !bar.hidden);
});
assertCheck("AI-generated NL duplex renders live 3D #multifloor-bar & exploded 1F+2F view", nlUiOk);
await page.screenshot({ path: path.join(SHOT_DIR, "v16_07_nl_generated_european_duplex_1080p.png") });

assertCheck("Zero uncaught pageerrors", pageErrors.length === 0, pageErrors.join("; "));
assertCheck("Zero unexpected 4xx/5xx HTTP errors", failedHttp.length === 0, failedHttp.join("; "));

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\nV16 HARNESS & UX GATE SUMMARY: ${results.length - failed.length}/${results.length} PASSED (public=${PUBLIC}, ui=${BASE})`);
if (failed.length) process.exit(1);
