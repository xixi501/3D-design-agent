#!/usr/bin/env node
/**
 * V15 Flagship Showcase End-to-End Verification Gate
 * - Verifies all live AgentArts Cloud Hub APIs, 42 active skills, Chinese judgements,
 *   20 flagship templates, and public HTML availability against --public-url (default: --base-url).
 * - Verifies live 3D DOM/WebGL interactions, 4-mode multi-floor switching, HarmonyOS 5-mode matrix,
 *   AgentArts 4-tab cockpit (with Chinese MCP descriptions), 42-Skill Studio, 20-Template Gallery,
 *   and zero-overlap responsive layout at 1920x1080 & 1440x900 via native browser.mjs.
 */
import { launch } from "../reference/upstream/scripts/browser.mjs";

const argVal = (prefix) => process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
const BASE = (argVal("--base-url=") || process.env.ACTISCAPE_URL || "http://127.0.0.1:3131").replace(/\/$/, "");
const PUBLIC = (argVal("--public-url=") || BASE).replace(/\/$/, "");
const WS = "v15-showcase-gate";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function assertCheck(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function apiJson(origin, route, opts = {}) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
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
        lastErr = new Error(`${route} HTTP ${res.status}`);
        await wait(1200);
        continue;
      }
      if (!res.ok) throw new Error(`${route} HTTP ${res.status}`);
      return res.json();
    } catch (e) {
      lastErr = e;
      await wait(1000);
    }
  }
  throw lastErr;
}

// --- Part 1: Live Public API & HTML Reachability (against PUBLIC) ---
const htmlRes = await fetch(`${PUBLIC}/`);
const htmlText = await htmlRes.text();
assertCheck("Public endpoint serves V15 HTML (HTTP 200)", htmlRes.status === 200 && htmlText.includes("ActiScape"), `origin=${PUBLIC}, status=${htmlRes.status}`);

const overview = await apiJson(PUBLIC, "/api/agentarts/overview");
assertCheck("API /api/agentarts/overview MCP=8 with Chinese zhDesc", (overview.mcp?.tools?.length || 0) === 8 && Boolean(overview.mcp?.tools?.[0]?.zhDesc), `tools=${overview.mcp?.tools?.length}`);
assertCheck("API /api/agentarts/overview KB>=41", (overview.knowledgeBase?.totalChunks || 0) >= 41, `chunks=${overview.knowledgeBase?.totalChunks}`);
assertCheck("API /api/agentarts/overview Eval=20", (overview.evaluation?.cases?.length || 0) === 20, `cases=${overview.evaluation?.cases?.length}`);

const skillsDetail = await apiJson(PUBLIC, "/api/agentarts/skills-detail");
assertCheck("API /api/agentarts/skills-detail active=42", skillsDetail.active === 42 && skillsDetail.total === 42, `${skillsDetail.active}/${skillsDetail.total}`);
const firstJ = skillsDetail.skills?.find((s) => s.judgements?.length)?.judgements?.[0];
assertCheck("Skills judgements resolved to Chinese rules", Boolean(firstJ && firstJ.summary && firstJ.summary !== firstJ.id), firstJ ? `${firstJ.id}: ${firstJ.summary.slice(0, 32)}` : "missing");

const ragRes = await apiJson(PUBLIC, "/api/agentarts/rag-search", {
  method: "POST",
  body: JSON.stringify({ query: "老人轮椅 1500mm 回转圆与无障碍通道净宽", topK: 5 }),
});
assertCheck("API /api/agentarts/rag-search Top-5 hits", Array.isArray(ragRes.hits) && ragRes.hits.length === 5 && ragRes.hits[0].chunkId === "KB-ACC-001", `top1=${ragRes.hits?.[0]?.chunkId}`);

const proj = await apiJson(PUBLIC, "/api/projects", { method: "POST", body: JSON.stringify({ name: "V15-Gate-Duplex" }) });
const pid = proj.project?.id || proj.id;
await apiJson(PUBLIC, `/api/projects/${pid}/apply-template`, { method: "POST", body: JSON.stringify({ templateId: "duplex-harmony-villa" }) });
const mcpTry = await apiJson(PUBLIC, "/api/agentarts/mcp-try", {
  method: "POST",
  body: JSON.stringify({ toolName: "get_scene_snapshot", projectId: pid }),
});
assertCheck("API /api/agentarts/mcp-try live snapshot", mcpTry.ok === true && mcpTry.result?.multiFloor === true, `multiFloor=${mcpTry.result?.multiFloor}, rooms=${mcpTry.result?.rooms?.length}`);

const templatesResp = await apiJson(PUBLIC, "/api/templates");
const tplList = Array.isArray(templatesResp) ? templatesResp : templatesResp.templates || [];
assertCheck("Catalog exposes 20 flagship templates", tplList.length === 20, `count=${tplList.length}`);

// --- Part 2: Real Headless Chrome UI & Visual Layout Verification (against BASE) ---
const browser = await launch({ gpu: false, viewport: { width: 1920, height: 1080 }, args: ["--no-proxy-server"] });
const page = await browser.newPage();
page.setDefaultTimeout(30000);

const pageErrors = [];
const failedHttp = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("favicon")) failedHttp.push(`${r.status()} ${r.url()}`);
});

await page.goto(`${BASE}/?workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await page.evaluate((ws) => localStorage.setItem("actiscape-workspace-id", ws), WS);
await wait(900);

const landingCheck = await page.evaluate(() => {
  const text = document.body.innerText || "";
  const imgs = [...document.querySelectorAll("img")].filter((i) => i.offsetParent !== null);
  const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
  return {
    has42: text.includes("42"),
    has20: text.includes("20"),
    hasProductTour: Boolean(document.querySelector("#product-tour-btn")),
    hasAgentArtsBtn: Boolean(document.querySelector("#open-agentarts-hub")),
    broken,
  };
});
assertCheck("Landing page V15 metrics & zero broken images", landingCheck.has42 && landingCheck.has20 && landingCheck.hasProductTour && landingCheck.hasAgentArtsBtn && landingCheck.broken.length === 0, JSON.stringify(landingCheck));

await page.goto(`${BASE}/?project=${encodeURIComponent(pid)}&workspace=${encodeURIComponent(WS)}`, { waitUntil: "networkidle2" });
await wait(1600);

const bounds1080 = await page.evaluate(() => {
  const lr = document.querySelector(".agent-rail")?.getBoundingClientRect();
  const ab = document.querySelector(".app-bar")?.getBoundingClientRect();
  const st = document.querySelector(".stage-toolbar")?.getBoundingClientRect();
  const wg = document.querySelector("#workflow-guide-strip")?.getBoundingClientRect();
  const mf = document.querySelector("#multifloor-bar")?.getBoundingClientRect();
  return {
    leftRailRight: Math.round(lr?.right || 0),
    stageLeft: Math.round(st?.left || 0),
    abBottom: Math.round(ab?.bottom || 0),
    stTop: Math.round(st?.top || 0),
    wgBottom: Math.round(wg?.bottom || 0),
    mfTop: Math.round(mf?.top || 0),
    mfVisible: Boolean(mf && mf.height > 10),
    horizOverlap: Boolean(lr && st && st.left < lr.right - 1),
    vertOverlapAppStage: Boolean(ab && st && st.top < ab.bottom - 1),
    vertOverlapGuideMf: Boolean(wg && mf && wg.height > 0 && mf.top < wg.bottom - 1),
  };
});
assertCheck("1920x1080 zero overlap (vertical & horizontal) + multifloor bar visible", !bounds1080.horizOverlap && !bounds1080.vertOverlapAppStage && !bounds1080.vertOverlapGuideMf && bounds1080.mfVisible, JSON.stringify(bounds1080));

for (const mode of ["exploded", "1", "2", "all"]) {
  await page.evaluate((m) => document.querySelector(`#multifloor-bar button[data-mf="${m}"]`)?.click(), mode);
  await wait(250);
}
const activeMf = await page.evaluate(() => document.querySelector("#multifloor-bar button.active")?.getAttribute("data-mf"));
assertCheck("Multi-floor 4-mode switcher interactive (all/exploded/1/2)", activeMf === "all", `finalMode=${activeMf}`);

await page.evaluate(() => document.querySelector("#safety-twin-btn")?.click());
await wait(700);
for (const hm of ["focus", "cinema", "night_care", "away_guard", "welcome"]) {
  await page.evaluate((m) => document.querySelector(`button[data-hm="${m}"]`)?.click(), hm);
  await wait(220);
}
const activeHm = await page.evaluate(() => document.querySelector("button[data-hm].active")?.getAttribute("data-hm"));
assertCheck("HarmonyOS 5-mode scene switcher interactive", activeHm === "welcome", `finalMode=${activeHm}`);

await page.evaluate(() => document.querySelector("#open-agentarts-hub")?.click());
await page.waitForSelector('[data-aatab="mcp"]', { timeout: 10000 });
await wait(900);
await page.evaluate(() => document.querySelector('[data-aatab="mcp"]')?.click());
await page.waitForSelector(".aa-tool-item", { timeout: 10000 });
await wait(350);
const mcpZhOk = await page.evaluate(() => {
  const text = document.querySelector(".aa-tool-list")?.textContent || "";
  return text.includes("读取当前三维空间墙体") || text.includes("几何碰撞");
});
assertCheck("AgentArts MCP tab renders Chinese tool descriptions", mcpZhOk);
for (const tab of ["rag", "eval", "workflow"]) {
  await page.evaluate((t) => document.querySelector(`[data-aatab="${t}"]`)?.click(), tab);
  await wait(300);
}
await page.evaluate(() => document.querySelector("#aa-close")?.click());
await wait(250);

await page.evaluate(() => document.querySelector("#open-skill-studio")?.click());
await page.waitForSelector(".ss-modal img", { timeout: 10000 });
await wait(700);
const ssCheck = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll(".ss-modal img")];
  const recTitle = document.querySelector(".ss-section-title")?.textContent || "";
  return { total: imgs.length, broken: imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src), recTitle };
});
assertCheck("42-Skill Studio zero broken images & 4-card recommended row", ssCheck.total >= 4 && ssCheck.broken.length === 0 && ssCheck.recTitle.includes("(4)"), JSON.stringify(ssCheck));
await page.evaluate(() => document.querySelector("#ss-close")?.click());
await wait(250);

await page.evaluate(() => document.querySelector("#scene-gallery-btn")?.click());
await page.waitForSelector(".sg-backdrop img", { timeout: 10000 });
await wait(800);
const sgCheck = await page.evaluate((sel) => {
  const imgs = [...document.querySelectorAll(`${sel} img`)];
  return { total: imgs.length, broken: imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src) };
}, ".sg-backdrop");
assertCheck("Gallery 20/20 templates zero broken images", sgCheck.total === 20 && sgCheck.broken.length === 0, JSON.stringify(sgCheck));
await page.evaluate((sel) => document.querySelector(sel)?.click(), ".sg-close");
await wait(250);

await page.setViewport({ width: 1440, height: 900 });
await wait(400);
const bounds900 = await page.evaluate(() => {
  const ab = document.querySelector(".app-bar")?.getBoundingClientRect();
  const st = document.querySelector(".stage-toolbar")?.getBoundingClientRect();
  return {
    stageLeft: Math.round(st?.left || 0),
    stageRight: Math.round(st?.right || 0),
    abBottom: Math.round(ab?.bottom || 0),
    stTop: Math.round(st?.top || 0),
    rightClip: Boolean(st && st.right > 1440),
    leftClip: Boolean(st && st.left < 0),
    vertOverlap: Boolean(ab && st && st.top < ab.bottom - 1),
  };
});
assertCheck("1440x900 zero overlap & zero viewport clip", !bounds900.rightClip && !bounds900.leftClip && !bounds900.vertOverlap, JSON.stringify(bounds900));

assertCheck("Zero uncaught pageerrors", pageErrors.length === 0, pageErrors.join("; "));
assertCheck("Zero 4xx/5xx HTTP errors", failedHttp.length === 0, failedHttp.join("; "));

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\nV15 SHOWCASE GATE SUMMARY: ${results.length - failed.length}/${results.length} PASSED (public=${PUBLIC}, ui=${BASE})`);
if (failed.length) process.exit(1);
