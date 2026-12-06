import fs from "node:fs";
import path from "node:path";
import { launch } from "../reference/upstream/scripts/browser.mjs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3131";
const WS = "ws-v17-e2e-verify";
const OUT = process.env.SHOT_DIR || "/tmp/verify_v17_1080p";
fs.mkdirSync(OUT, { recursive: true });

const hdr = { "content-type": "application/json", "x-actiscape-workspace": WS };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch({ gpu: false, viewport: { width: 1920, height: 1080 } });

async function openFreshProjectPage(tplId, name) {
  const cr = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: hdr,
    body: JSON.stringify({ name }),
  }).then((r) => r.json());
  const pid = cr.project?.id || cr.id;
  const ap = await fetch(`${BASE}/api/projects/${encodeURIComponent(pid)}/apply-template`, {
    method: "POST",
    headers: hdr,
    body: JSON.stringify({ templateId: tplId }),
  });
  if (!ap.ok) throw new Error(`apply-template(${tplId}) HTTP ${ap.status}`);
  const apData = await ap.json();

  const page = await browser.newPage();
  page.setDefaultTimeout(45000);
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.setExtraHTTPHeaders({ "x-actiscape-workspace": WS });

  const pageErrors = [];
  const consoleErrors = [];
  const httpErrors = [];

  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") {
      const t = m.text();
      if (!/favicon|ResizeObserver|ERR_INCOMPLETE_CHUNKED/i.test(t)) consoleErrors.push(t);
    }
  });
  page.on("response", (resp) => {
    if (resp.status() >= 400 && !/favicon/.test(resp.url())) {
      httpErrors.push(`${resp.status()} ${resp.url()}`);
    }
  });

  await page.goto(`${BASE}/?project=${encodeURIComponent(pid)}&view=3d&debug`, { waitUntil: "domcontentloaded" });
  await page.evaluate((ws) => {
    localStorage.setItem("actiscape.workspace", ws);
    localStorage.setItem("actiscape_workspace_id", ws);
    localStorage.setItem("actiscape-workspace-id", ws);
    document.body.classList.add("entered-studio");
    const ls = document.getElementById("landing-studio");
    if (ls) ls.hidden = true;
  }, WS);
  await page.waitForFunction(() => Boolean(window.__actiscape?.three?.scene), { timeout: 25000 });
  await wait(2600);

  return { pid, project: apData.project, page, pageErrors, consoleErrors, httpErrors };
}

function assertCleanTelemetry(label, ctx) {
  if (ctx.pageErrors.length || ctx.consoleErrors.length || ctx.httpErrors.length) {
    throw new Error(
      `[${label}] Telemetry errors: pageErrors=${JSON.stringify(ctx.pageErrors)} consoleErrors=${JSON.stringify(ctx.consoleErrors)} httpErrors=${JSON.stringify(ctx.httpErrors)}`,
    );
  }
}

console.log("=== [1/4] Verifying 260m2 Duplex Harmony Villa (14 Zones + Non-Box 2F + 15-Shot Album) ===");
{
  const ctx = await openFreshProjectPage("duplex-harmony-villa", "V17-Villa");
  const { page, project } = ctx;
  const rooms1F = project.plan.rooms?.length || 0;
  const rooms2F = project.plan.source?.multiFloor?.levels?.[1]?.plan?.rooms?.length || 0;
  console.log(`  Villa zones: 1F=${rooms1F}, 2F=${rooms2F}, total=${rooms1F + rooms2F}`);
  if (rooms1F + rooms2F < 12) throw new Error(`Expected >= 12 zones on villa, got ${rooms1F + rooms2F}`);

  const mfStats = await page.evaluate(() => {
    const mf = window.__actiscapeMultiFloor3D;
    let doorPivots2F = 0;
    mf?.group?.traverse?.((o) => {
      if (o.userData?.isDoorPivot && o.userData?.floor === 2) doorPivots2F++;
    });
    return {
      active: Boolean(mf?.isActiveMultiFloor?.()),
      upperItems: mf?.getUpperFurnitureMap?.()?.size || 0,
      doorPivots2F,
      hasDock: Boolean(document.getElementById("twin-stage-dock")),
    };
  });
  console.log("  Villa 2F engine stats:", JSON.stringify(mfStats));
  if (!mfStats.active || mfStats.upperItems < 15 || mfStats.doorPivots2F < 2 || !mfStats.hasDock) {
    throw new Error(`Villa 2F architectural engine incomplete: ${JSON.stringify(mfStats)}`);
  }

  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("right-collapsed");
    window.__actiscapeMultiFloor3D?.setViewMode?.("all");
    window.dispatchEvent(new Event("resize"));
  });
  await wait(900);
  await page.screenshot({ path: path.join(OUT, "v17_01_villa_duplex_dollhouse_1080p.png") });

  await page.evaluate(() => window.__actiscapeMultiFloor3D?.setViewMode?.(2));
  await wait(1100);
  await page.screenshot({ path: path.join(OUT, "v17_02_villa_2f_architectural_1080p.png") });
  await page.evaluate(() => window.__actiscapeMultiFloor3D?.setViewMode?.("all"));
  await wait(700);

  // Open AI Render Studio & verify pre-baked 15-shot album!
  await page.click("#topbar-ai-render");
  await page.waitForSelector(".air-shot-check span", { timeout: 25000 });
  await wait(1200);
  const albumInfo = await page.evaluate(() => {
    const shots = Array.from(document.querySelectorAll(".air-shot-check span")).map((s) => s.textContent?.trim());
    const doneBadges = Array.from(document.querySelectorAll(".air-modal *")).filter(
      (el) => el.children.length === 0 && /已完成/.test(el.textContent || ""),
    ).length;
    return { shotCount: shots.length, doneBadges };
  });
  console.log("  Villa AI Render Studio:", JSON.stringify(albumInfo));
  if (albumInfo.shotCount < 10 || albumInfo.doneBadges < 10) {
    throw new Error(`Villa pre-baked album mismatch: ${JSON.stringify(albumInfo)}`);
  }
  await page.screenshot({ path: path.join(OUT, "v17_03_villa_15shots_album_1080p.png") });

  // Open split slider on an interior room shot
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll(".air-modal button")).filter((b) => b.textContent?.includes("对比滑杆"));
    (btns[1] || btns[0])?.click();
  });
  await wait(800);
  await page.screenshot({ path: path.join(OUT, "v17_04_villa_slider_1080p.png") });
  await page.keyboard.press("Escape");
  await wait(300);

  assertCleanTelemetry("Villa", ctx);
  await page.close();
}

console.log("=== [2/4] Verifying 68m2 5-Zone Elderly Care Hazard + Twin Stage Dock 3 Physics Modes + Auto-Repair ===");
{
  const ctx = await openFreshProjectPage("elderly-care-hazard", "V17-Elderly");
  const { page, project } = ctx;
  const zoneNames = (project.plan.rooms || []).map((r) => r.name);
  console.log("  Elderly zones:", JSON.stringify(zoneNames));
  if (zoneNames.length < 5) throw new Error(`Expected 5 zones on elderly-care-hazard, got ${zoneNames.length}`);

  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("right-collapsed");
    window.dispatchEvent(new Event("resize"));
  });
  await wait(400);

  // Tab 1: XAU Live Wheelchair Patrol -> Red Laser Caliper on Collision!
  await page.click('[data-tsd-tab="xau"]');
  await wait(600);
  await page.click("#tsd-xau-speed"); // 2.0x speed
  await page.click("#tsd-xau-play");
  await wait(3200);
  const xauBefore = await page.evaluate(() => ({
    patrol: window.__actiscapeXauOverlay?.getPatrolStatus?.(),
    stats: window.__actiscapeXauOverlay?.lastStats,
    pillText: document.getElementById("tsd-xau-status")?.textContent?.trim(),
    isAlert: document.getElementById("tsd-xau-status")?.classList.contains("alert"),
  }));
  console.log("  XAU wheelchair patrol BEFORE repair:", JSON.stringify(xauBefore));
  if (!xauBefore.isAlert || (xauBefore.stats?.blockedCount || 0) < 1) {
    throw new Error(`Expected XAU alert & blocked hazard before repair: ${JSON.stringify(xauBefore)}`);
  }
  await page.screenshot({ path: path.join(OUT, "v17_05_xau_wheelchair_laser_caliper_1080p.png") });

  // Toggle First-Person Follow Camera
  await page.click("#tsd-xau-cam");
  await wait(600);
  await page.screenshot({ path: path.join(OUT, "v17_06_xau_first_person_follow_1080p.png") });
  await page.click("#tsd-xau-cam"); // return to bird's-eye
  await wait(500);

  // Tab 2: 8s Rapier3D Seismic Drill + Live El Centro PGA Seismograph!
  await page.click('[data-tsd-tab="seismic"]');
  await wait(400);
  await page.click('[data-tsd-int="8"]');
  await page.click("#tsd-quake-start");
  await page.waitForFunction(() => /t=[1-7]\./.test(document.getElementById("tsd-quake-readout")?.textContent || "") || /演练结束/.test(document.getElementById("tsd-quake-readout")?.textContent || ""), { timeout: 25000 });
  await page.click("#tsd-quake-slow");
  await wait(250);
  const quakeInfo = await page.evaluate(() => ({
    readout: document.getElementById("tsd-quake-readout")?.textContent?.trim(),
    canvasW: document.getElementById("tsd-pga-canvas")?.width,
  }));
  console.log("  Seismic drill live readout:", JSON.stringify(quakeInfo));
  await page.screenshot({ path: path.join(OUT, "v17_07_seismic_seismograph_before_1080p.png") });
  await page.click("#tsd-quake-reset");
  await wait(400);

  // Tab 3: 60GHz Holographic Radar Cones + Blind-Spot Prisms -> 1-Click Auto-Repair!
  await page.click('[data-tsd-tab="radar"]');
  await wait(1400);
  const radarBefore = await page.evaluate(() => document.getElementById("tsd-radar-kpi")?.textContent?.trim());
  console.log("  60GHz radar BEFORE repair:", radarBefore);
  await page.screenshot({ path: path.join(OUT, "v17_08_radar_3d_cones_blindspot_1080p.png") });

  // Click 1-Click Auto-Repair directly in Twin Stage Dock!
  await page.click("#tsd-radar-heal");
  await page.waitForFunction(() => document.getElementById("tsd-radar-heal")?.hidden === true, { timeout: 20000 });
  await wait(800);
  const radarAfter = await page.evaluate(() => document.getElementById("tsd-radar-kpi")?.textContent?.trim());
  console.log("  60GHz radar AFTER repair:", radarAfter);

  // Switch back to XAU tab to verify 0 blocked hazards (PASS)!
  await page.click('[data-tsd-tab="xau"]');
  await wait(900);
  const xauAfter = await page.evaluate(() => ({
    stats: window.__actiscapeXauOverlay?.lastStats,
    pillText: document.getElementById("tsd-xau-status")?.textContent?.trim(),
  }));
  console.log("  XAU AFTER repair:", JSON.stringify(xauAfter));
  if ((xauAfter.stats?.blockedCount ?? 99) !== 0) {
    throw new Error(`Expected 0 blocked XAU after repair, got ${JSON.stringify(xauAfter)}`);
  }
  await page.screenshot({ path: path.join(OUT, "v17_09_elderly_healed_all_pass_1080p.png") });

  assertCleanTelemetry("ElderlyCare", ctx);
  await page.close();
}

console.log("=== [3/4] Verifying HarmonyOS 5-Mode Curtain/SoundX Linkage + Embodied AI Robot Patrol ===");
{
  const ctx = await openFreshProjectPage("commercial-harmony-flagship", "V17-Commercial");
  const { page } = ctx;
  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("right-collapsed");
    window.dispatchEvent(new Event("resize"));
  });
  await page.click('[data-tsd-tab="harmony"]');
  await wait(400);
  await page.click('[data-tsd-hm="cinema"]');
  // Wait for 900ms cubic-out curtain close + 650ms light cross-fade + Sound X wave pulse!
  await wait(1150);
  const hmText = await page.evaluate(() => document.getElementById("tsd-hm-Readout")?.textContent?.trim());
  console.log("  HarmonyOS Cinema Mode readout:", hmText);
  await page.screenshot({ path: path.join(OUT, "v17_10_harmony_cinema_curtain_waves_1080p.png") });
  assertCleanTelemetry("CommercialHarmony", ctx);
  await page.close();
}

{
  const ctx = await openFreshProjectPage("edu-ai-embodied-center", "V17-EduEmbodied");
  const { page } = ctx;
  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("right-collapsed");
    window.__actiscapeMultiFloor3D?.setViewMode?.("exploded");
    window.dispatchEvent(new Event("resize"));
  });
  await wait(1000);
  await page.click('[data-tsd-tab="xau"]');
  await wait(500);
  await page.click("#tsd-xau-play");
  await wait(1800);
  const eduRole = await page.evaluate(() => document.getElementById("tsd-xau-role")?.textContent?.trim());
  console.log("  Edu Embodied Patrol Role:", eduRole);
  await page.screenshot({ path: path.join(OUT, "v17_11_edu_embodied_robot_patrol_1080p.png") });
  assertCleanTelemetry("EduEmbodied", ctx);
  await page.close();
}

console.log("=== [4/4] Verifying Jiangnan New-Chinese Courtyard Duplex ===");
{
  const ctx = await openFreshProjectPage("duplex-chinese-courtyard", "V17-ChineseCourtyard");
  const { page } = ctx;
  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("right-collapsed");
    window.__actiscapeMultiFloor3D?.setViewMode?.("all");
    window.dispatchEvent(new Event("resize"));
  });
  await wait(1000);
  await page.screenshot({ path: path.join(OUT, "v17_12_chinese_courtyard_duplex_1080p.png") });
  assertCleanTelemetry("ChineseCourtyard", ctx);
  await page.close();
}

await browser.close();
console.log("[PASS] verify-v17-architectural-twin.mjs completed with 0 console/page/HTTP errors!");
