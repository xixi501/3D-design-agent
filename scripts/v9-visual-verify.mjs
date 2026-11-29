import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.env.ACTISCAPE_BASE_URL || "http://127.0.0.1:3131";
const OUT_DIR = "/tmp/v9_shots";
fs.mkdirSync(OUT_DIR, { recursive: true });

function findChrome() {
  for (const c of [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ].filter(Boolean)) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chrome/Chromium binary found");
}

const cleanupIds = [];

async function apiPost(route, body = {}) {
  const r = await fetch(`${BASE}/api${route}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-actiscape-workspace": "ws-v9-verify001",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`POST ${route} -> ${r.status}: ${await r.text()}`);
  return r.json();
}

async function createShowTemplate(templateId, displayTitle, extraWallAccent = false) {
  const blank = await apiPost("/projects", {});
  const applied = await apiPost(`/projects/${blank.id}/apply-template`, { templateId });
  let proj = applied.project;
  cleanupIds.push(proj.id);
  const cmds = [{ type: "project", patch: { name: displayTitle } }];
  if (extraWallAccent && proj.plan.walls?.length) {
    cmds.push({
      type: "update",
      collection: "walls",
      id: proj.plan.walls[0].id,
      patch: { accent: "walnutSlats" },
    });
  }
  const updated = await apiPost(`/projects/${proj.id}/commands`, {
    operationId: `title-${Date.now()}-${Math.random()}`,
    baseRevision: proj.revision,
    summary: "Set display title",
    commands: cmds,
  });
  return updated.project;
}

async function waitSceneSettled(page, ms = 1800) {
  await page.waitForFunction(
    () => {
      const pill = document.querySelector("#hero-load-pill");
      return Boolean(window.__actiscape?.three) && (!pill || pill.hidden);
    },
    { timeout: 25000 },
  ).catch(() => {});
  await new Promise((r) => setTimeout(r, ms));
  await page.evaluate(() => {
    window.__actiscape?.three?.renderSettledNow?.();
  });
  await new Promise((r) => setTimeout(r, 150));
}

const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: "new",
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--window-size=1440,900",
  ],
});

try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem("actiscape-workspace-id", "ws-v9-verify001");
  });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });

  await apiPost("/agent/memory", {
    scopeKey: "default",
    note: "家里有老人轮椅无障碍需求，7度地震高柜防倾覆，偏爱胡桃木",
  });

  const only = process.env.ONLY_SHOTS
    ? new Set(process.env.ONLY_SHOTS.split(",").map((s) => s.trim()))
    : null;

  // Shot 1: Full-bleed Studio UI + 115m2 3BHK
  if (!only || only.has("1")) {
    const p3bhk = await createShowTemplate("modern-3bhk-fullhome", "115㎡ 轻奢三室两厅");
    await page.goto(`${BASE}/?project=${p3bhk.id}&view=3d&realism&debug`, {
      waitUntil: "domcontentloaded",
    });
    await waitSceneSettled(page, 2000);
    await page.screenshot({
      path: `${OUT_DIR}/v9_01_fullbleed_studio_3bhk.jpg`,
      type: "jpeg",
      quality: 90,
    });
    console.log("[shot 1] ok");
  }

  // Shot 3: 3D Gizmo + Slatted Walnut Accent Wall + Floating 2D Structure Sub-Dock
  if (!only || only.has("3")) {
    const pEsports = await createShowTemplate("modern-esports-studio", "现代暗调电竞工作站", true);
    await page.goto(`${BASE}/?project=${pEsports.id}&view=3d&realism&debug`, {
      waitUntil: "domcontentloaded",
    });
    await waitSceneSettled(page, 1600);
    await page.evaluate(() => {
      document.getElementById("workbench")?.classList.add("left-collapsed");
      document.body.classList.add("structure-open");
      document.querySelector("#quick-structure-btn")?.classList.add("active");
      const furns = window.__actiscape?.project?.plan?.furniture || [];
      const target = furns.find((f) => /gamingDesk|desk/i.test(f.key)) || furns[0];
      if (target) {
        window.__actiscape.select({ id: target.id, collection: "furniture" });
      }
      window.dispatchEvent(new Event("resize"));
      window.__actiscape?.three?.renderSettledNow();
    });
    await new Promise((r) => setTimeout(r, 450));
    await page.screenshot({
      path: `${OUT_DIR}/v9_03_gizmo_accent_wall_lroom.jpg`,
      type: "jpeg",
      quality: 90,
    });
    console.log("[shot 3] ok");
  }

  if (!only || only.has("4") || only.has("6")) {
  // Shot 4: Docked Frosted Light-Studio Twin Tab + Real Rapier3D WASM 8-Deg Seismic Collision Topple!
  const pSeismic = await createShowTemplate("seismic-bedroom-hazard", "地震刚体推演主卧");
  await page.goto(`${BASE}/?project=${pSeismic.id}&view=3d&realism&debug`, {
    waitUntil: "domcontentloaded",
  });
  await waitSceneSettled(page, 1600);
  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("left-collapsed");
    window.dispatchEvent(new Event("resize"));
  });
  await page.click("#safety-twin-btn");
  await new Promise((r) => setTimeout(r, 800));
  await page.click(".st-int-btn[data-intensity='8']");
  await page.click("#st-run-quake");
  await new Promise((r) => setTimeout(r, 5200));
  await page.screenshot({
    path: `${OUT_DIR}/v9_04_rapier_seismic_physics.jpg`,
    type: "jpeg",
    quality: 90,
  });
  console.log("[shot 4] ok");

  // Shot 6: Live Huawei Cloud Procurement A2A Quote + Pangu KB Citations
  await page.click("#st-reset-quake");
  await new Promise((r) => setTimeout(r, 250));
  await page.click("#st-gen-quote");
  await page.waitForFunction(
    () => {
      const panel = document.querySelector("#st-quote-panel");
      return panel && !panel.hidden && panel.querySelectorAll(".st-quote-item").length > 0;
    },
    { timeout: 35000 },
  );
  await page.evaluate(() => {
    document.querySelector("#st-quote-panel")?.scrollIntoView({ block: "center" });
  });
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({
    path: `${OUT_DIR}/v9_06_huawei_bom_and_citations.jpg`,
    type: "jpeg",
    quality: 90,
  });
  console.log("[shot 6] ok");
  }

  // Shot 5: HarmonyOS 60GHz Radar + Night-Rise 2700K Soft-Light Linkage
  if (!only || only.has("5")) {
  const pHarmony = await createShowTemplate("elderly-master-suite", "鸿蒙康养主卧套间");
  await page.goto(`${BASE}/?project=${pHarmony.id}&view=3d&realism&debug`, {
    waitUntil: "domcontentloaded",
  });
  await waitSceneSettled(page, 1600);
  await page.evaluate(() => {
    document.getElementById("workbench")?.classList.add("left-collapsed");
    window.dispatchEvent(new Event("resize"));
  });
  await page.click("#safety-twin-btn");
  await new Promise((r) => setTimeout(r, 800));
  await page.click("#st-night-linkage");
  await new Promise((r) => setTimeout(r, 1800));
  await page.screenshot({
    path: `${OUT_DIR}/v9_05_harmonyos_night_linkage.jpg`,
    type: "jpeg",
    quality: 90,
  });
  console.log("[shot 5] ok");
  }

  // Tag temporary test projects as Evaluation only so user galleries stay spotless
  for (const pid of cleanupIds) {
    try {
      const cur = await (await fetch(`${BASE}/api/projects/${pid}`, {
        headers: { "x-actiscape-workspace": "ws-v9-verify001" },
      })).json();
      await apiPost(`/projects/${pid}/commands`, {
        operationId: `cleanup-${Date.now()}-${Math.random()}`,
        baseRevision: cur.revision,
        summary: "Cleanup eval tag",
        commands: [{ type: "project", patch: { name: `Evaluation only: ${cur.plan.name}` } }],
      });
    } catch {}
  }
} finally {
  await browser.close();
}
