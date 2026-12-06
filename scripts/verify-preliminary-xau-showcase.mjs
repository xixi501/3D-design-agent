import fs from "node:fs";
import path from "node:path";
import { launch } from "../reference/upstream/scripts/browser.mjs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3131";
const OUT = "/tmp/preliminary_xau_1080p";
const THUMB_PUB = path.resolve("apps/editor/public/showcase-thumbs");
const THUMB_DIST = path.resolve("dist/editor/showcase-thumbs");
fs.mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WS = "showcase-preliminary-xau";

async function createAndApply(tplId) {
  const hdr = { "content-type": "application/json", "x-actiscape-workspace": WS };
  const pRes = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: hdr,
    body: JSON.stringify({ name: `XAU-${tplId}` }),
  });
  if (!pRes.ok) throw new Error(`create project failed: ${pRes.status}`);
  const pData = await pRes.json();
  const pid = pData.project?.id || pData.id;
  const aRes = await fetch(`${BASE}/api/projects/${encodeURIComponent(pid)}/apply-template`, {
    method: "POST",
    headers: hdr,
    body: JSON.stringify({ templateId: tplId }),
  });
  if (!aRes.ok) throw new Error(`apply-template ${tplId} failed: ${aRes.status}`);
  const aData = await aRes.json();
  return { pid, data: aData };
}

const browser = await launch({ gpu: false, viewport: { width: 1920, height: 1080 } });
const page = await browser.newPage();
page.setDefaultTimeout(30000);

const pageErrors = [];
const failedReqs = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("favicon")) {
    failedReqs.push(`${r.status()} ${r.url()}`);
  }
});

await page.goto(BASE, { waitUntil: "networkidle2" });
await page.evaluate((ws) => {
  localStorage.setItem("actiscape.workspace", ws);
  localStorage.setItem("actiscape_workspace_id", ws);
  localStorage.setItem("actiscape-workspace-id", ws);
}, WS);
await wait(600);

async function openTemplate(tplId, floorMode = "all") {
  const { pid, data } = await createAndApply(tplId);
  await page.goto(`${BASE}/?project=${encodeURIComponent(pid)}`, { waitUntil: "networkidle2" });
  await page.evaluate(() => {
    document.body.classList.add("entered-studio");
    const ls = document.getElementById("landing-studio");
    if (ls) ls.hidden = true;
    document.querySelector('[data-view="3d"]')?.click();
  });
  await wait(2400);
  if (floorMode && floorMode !== "all") {
    await page.evaluate((m) => {
      const btn =
        document.querySelector(`#multifloor-bar button[data-mf="${m}"]`) ||
        Array.from(document.querySelectorAll("#multifloor-bar button, #mf-level-bar button")).find((b) =>
          b.textContent?.includes(m === "exploded" ? "爆炸" : String(m)),
        );
      btn?.click();
    }, floorMode);
    await wait(1400);
  }
  return { pid, data };
}

// 1. Refresh 4 flagship 3D cover thumbnails cleanly
for (const tid of [
  "duplex-harmony-villa",
  "med-rehab-care-center",
  "edu-ai-embodied-center",
  "commercial-harmony-flagship",
]) {
  await openTemplate(tid, tid === "duplex-harmony-villa" ? "exploded" : "all");
  await page.evaluate(() => {
    document.querySelector(".workbench")?.classList.add("left-collapsed", "right-collapsed");
    document.querySelectorAll(".app-bar, .stage-toolbar, #workflow-guide-strip, #multifloor-bar, #mf-level-bar, .status-bar").forEach((el) => {
      el.style.display = "none";
    });
  });
  await wait(700);
  const buf = await page.screenshot({ type: "jpeg", quality: 90, clip: { x: 240, y: 70, width: 1440, height: 920 } });
  if (fs.existsSync(THUMB_PUB)) fs.writeFileSync(path.join(THUMB_PUB, `${tid}.jpg`), buf);
  if (fs.existsSync(THUMB_DIST)) fs.writeFileSync(path.join(THUMB_DIST, `${tid}.jpg`), buf);
}
console.log("Refreshed 4 flagship 3D cover thumbnails.");

// 2. Act 01: Duplex Harmony Villa (85 items, Golden Tour Menu, Exploded XAU, 2F Wood/Hero, Pre-baked Render Album)
const villa = await openTemplate("duplex-harmony-villa", "exploded");
const f1 = villa.data?.project?.plan?.furniture?.length || 0;
const f2 = villa.data?.project?.plan?.source?.multiFloor?.levels?.[1]?.plan?.furniture?.length || 0;
console.log(`Act 01 duplex-harmony-villa: 1F=${f1}, 2F=${f2}, total=${f1 + f2}`);
if (f1 + f2 < 75) throw new Error(`Expected >= 75 villa items, got ${f1 + f2}`);

// Shot 00: Golden Showcase Tour Menu
await page.evaluate(() => document.querySelector("#product-tour-btn")?.click());
await wait(500);
await page.screenshot({ path: path.join(OUT, "00_golden_tour_menu_1080p.png") });
await page.evaluate(() => document.querySelector("#product-tour-btn")?.click());
await wait(250);

// Shot 01a: Exploded Villa + XAU Overlay
await page.evaluate(() => document.querySelector("#topbar-xau-btn")?.click());
await wait(1000);
const villaStats = await page.evaluate(() => window.__actiscapeXauOverlay?.lastStats);
console.log("Villa XAU stats:", villaStats);
if (!villaStats || villaStats.blockedCount !== 0) {
  throw new Error(`Expected 0 blocked in villa, got ${JSON.stringify(villaStats)}`);
}
await page.screenshot({ path: path.join(OUT, "01a_villa_exploded_xau_1080p.png") });

// Shot 01b: 2F Isolated View (Wood/Marble PBR + Hero GLBs + Cutaway Walls + XAU)
await page.evaluate(() => {
  const btn =
    document.querySelector('#multifloor-bar button[data-mf="2"]') ||
    Array.from(document.querySelectorAll("#multifloor-bar button, #mf-level-bar button")).find((b) =>
      b.textContent?.includes("2F"),
    );
  btn?.click();
});
await wait(1800);
await page.screenshot({ path: path.join(OUT, "01b_villa_2f_hero_wood_1080p.png") });

// Shot 01c: Pre-baked AI Render Album (all room cards ready + split slider)
await page.evaluate(() => document.querySelector("#topbar-ai-render")?.click());
await wait(1200);
// Click first completed card or slider button to show crisp 3D-vs-Photoreal split slider!
await page.evaluate(() => {
  const compareBtn = Array.from(document.querySelectorAll(".air-modal button")).find((b) =>
    b.textContent?.includes("对比") || b.textContent?.includes("查看"),
  );
  compareBtn?.click();
});
await wait(600);
await page.screenshot({ path: path.join(OUT, "01c_villa_prebaked_render_album_1080p.png") });
await page.keyboard.press("Escape");
await page.evaluate(() => {
  const b = document.querySelector(".air-backdrop");
  if (b) b.hidden = true;
});
await wait(350);

// 3. Act 02: Elderly Care Hazard Before -> After Reversal!
const eh = await openTemplate("elderly-care-hazard", "all");
await page.evaluate(() => {
  if (!window.__actiscapeXauOverlay?.isEnabled?.()) document.querySelector("#topbar-xau-btn")?.click();
});
await wait(500);
await page.evaluate(() => {
  const openBtn = Array.from(document.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("门柜全开"),
  );
  openBtn?.click();
});
await wait(1000);
const ehBefore = await page.evaluate(() => window.__actiscapeXauOverlay?.lastStats);
console.log("Elderly BEFORE stats:", ehBefore);
if (!ehBefore || ehBefore.blockedCount < 2) {
  throw new Error(`Expected blocked XAU before repair, got ${JSON.stringify(ehBefore)}`);
}
await page.screenshot({ path: path.join(OUT, "02a_elderly_hazard_before_open_blocked_1080p.png") });

// Trigger 1-click Auto-Repair
const repRes = await fetch(`${BASE}/api/projects/${encodeURIComponent(eh.pid)}/auto-repair`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-actiscape-workspace": WS },
  body: JSON.stringify({ includeSafety: true }),
});
if (!repRes.ok) throw new Error(`auto-repair failed: ${repRes.status}`);
await page.goto(`${BASE}/?project=${encodeURIComponent(eh.pid)}`, { waitUntil: "networkidle2" });
await page.evaluate(() => {
  document.body.classList.add("entered-studio");
  const ls = document.getElementById("landing-studio");
  if (ls) ls.hidden = true;
  document.querySelector('[data-view="3d"]')?.click();
});
await wait(1800);
await page.evaluate(() => document.querySelector("#topbar-xau-btn")?.click());
await wait(500);
await page.evaluate(() => {
  const openBtn = Array.from(document.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("门柜全开"),
  );
  openBtn?.click();
});
await wait(1000);
const ehAfter = await page.evaluate(() => window.__actiscapeXauOverlay?.lastStats);
console.log("Elderly AFTER stats:", ehAfter);
if (!ehAfter || ehAfter.blockedCount !== 0) {
  throw new Error(`Expected 0 blocked after repair, got ${JSON.stringify(ehAfter)}`);
}
await page.screenshot({ path: path.join(OUT, "02b_elderly_hazard_after_healed_1080p.png") });

// 4. Act 03: Higher-Ed Seminar & Embodied AI Center (2F Seminar XAU + 0 blockages!)
await openTemplate("edu-ai-embodied-center", "2");
await page.evaluate(() => document.querySelector("#topbar-xau-btn")?.click());
await wait(1000);
const eduStats = await page.evaluate(() => window.__actiscapeXauOverlay?.lastStats);
console.log("Edu 2F XAU stats:", eduStats);
if (!eduStats || eduStats.blockedCount !== 0) {
  throw new Error(`Expected 0 blocked in Edu 2F, got ${JSON.stringify(eduStats)}`);
}
await page.screenshot({ path: path.join(OUT, "03_edu_seminar_2f_xau_flows_1080p.png") });

// 5. Act 04: Commercial Flagship Showroom + Cinema Dusk Mode + XAU Ring Tour!
await openTemplate("commercial-harmony-flagship", "all");
await page.evaluate(() => {
  document.querySelector("#topbar-xau-btn")?.click();
  window.__actiscapeHarmony3D?.setSceneMode?.("cinema");
  const cBtn = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes("影院沉浸"));
  cBtn?.click();
});
await wait(1300);
await page.screenshot({ path: path.join(OUT, "04_commercial_cinema_xau_1080p.png") });

// 6. Act 05: Official Sample Photo-to-3D Hub & Sample Floorplan Entry
await page.evaluate(() => document.querySelector("#upload-photo")?.click());
await wait(900);
await page.screenshot({ path: path.join(OUT, "05_photo_to_3d_sample_hub_1080p.png") });
await page.evaluate(() => {
  const d = document.getElementById("dialog");
  if (d && d.open) d.close();
});
await wait(300);

// 7. Act 06: AgentArts XAU Harness & Skill Studio XAU Contracts
await page.evaluate(() => document.querySelector("#topbar-agentarts-btn")?.click());
await wait(800);
await page.evaluate(() => document.querySelector('.aa-tab[data-aatab="harness"]')?.click());
await wait(900);
await page.evaluate(() => document.querySelector('[data-ab-case="seminar_chair_sightline"]')?.click());
await wait(1000);
await page.screenshot({ path: path.join(OUT, "06a_agentarts_xau_harness_ab_1080p.png") });
await page.keyboard.press("Escape");
await page.evaluate(() => document.querySelectorAll(".aa-backdrop").forEach((el) => (el.hidden = true)));
await wait(350);

await page.evaluate(() => document.querySelector("#topbar-skills-btn")?.click());
await wait(1000);
await page.screenshot({ path: path.join(OUT, "06b_skill_studio_xau_contract_1080p.png") });

await browser.close();

console.log("Page errors:", pageErrors.length, pageErrors);
console.log("HTTP >=400 errors:", failedReqs.length, failedReqs);
if (pageErrors.length > 0 || failedReqs.length > 0) process.exit(2);
console.log("ALL 6 GOLDEN SHOWCASE ACTS CAPTURED & VERIFIED WITH 0 ERRORS!");
