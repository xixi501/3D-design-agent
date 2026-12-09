import fs from "node:fs";
import path from "node:path";
import { launch } from "../../reference/upstream/scripts/browser.mjs";

// Read ACTISCAPE_TOOL_TOKEN from .env if present
let TOOL_TOKEN = process.env.ACTISCAPE_TOOL_TOKEN || "";
if (!TOOL_TOKEN && fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*ACTISCAPE_TOOL_TOKEN\s*=\s*(.+)\s*$/);
    if (m) TOOL_TOKEN = m[1].trim().replace(/^["']|["']$/g, "");
  }
}

const BASE = "http://127.0.0.1:3131";
const HEADERS = {
  "content-type": "application/json",
  ...(TOOL_TOKEN ? { authorization: `Bearer ${TOOL_TOKEN}` } : {}),
};

const TARGET_TEMPLATES = [
  { id: "chinese-song-3bhk", heroRoomHint: "宋韵横厅客餐厅" },
  { id: "french-cream-2bhk", heroRoomHint: "法式奶油横厅客餐厅" },
  { id: "bespoke-asset-gallery", heroRoomHint: "现代会客软装主展厅" },
];

async function apiPost(urlPath, body) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${urlPath} -> ${res.status} ${await res.text()}`);
  return res.json();
}

async function apiGet(urlPath) {
  const res = await fetch(`${BASE}${urlPath}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`GET ${urlPath} -> ${res.status} ${await res.text()}`);
  return res.json();
}

const browser = await launch({ gpu: false, viewport: { width: 1440, height: 920 } });
const results = [];

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("[pageerror]", e.message));

  for (const tpl of TARGET_TEMPLATES) {
    console.log(`\n=== Pre-baking flagship template: ${tpl.id} ===`);
    const created = await apiPost("/api/projects", {});
    const applied = await apiPost(`/api/projects/${created.id}/apply-template`, { templateId: tpl.id });
    const projId = applied.project.id;
    console.log(`  Created project=${projId} rooms=${applied.project.plan.rooms.length} furn=${applied.project.plan.furniture.length}`);

    const url = `${BASE}/?project=${encodeURIComponent(projId)}${TOOL_TOKEN ? `&token=${encodeURIComponent(TOOL_TOKEN)}` : ""}`;
    await page.goto(url, { waitUntil: "load", timeout: 60000 });
    await page.waitForSelector("#three-view canvas", { timeout: 30000 });
    await page.evaluate(() => {
      document.body.classList.remove("is-landing-hero");
      const btn3d = document.querySelector('[data-view="3d"], #mode-3d, button[data-mode="3d"]');
      if (btn3d) btn3d.click();
    });
    await new Promise((r) => setTimeout(r, 7500));

    // Open AI Photoreal Render Studio modal via native custom event (auto-captures clean 1.45m room shots!)
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent("actiscape:open-ai-render"));
    });

    await page.waitForSelector(".air-shot-card", { timeout: 35000 });
    await new Promise((r) => setTimeout(r, 1500));
    const shotCount = await page.$$eval(".air-shot-card", (els) => els.length);
    console.log(`  Captured ${shotCount} clean camera shots in AI Render Studio. Triggering qwen-image-2.0 batch...`);

    await page.click("#air-generate");

    // Wait up to 120s for all selected shots to finish
    const t0 = Date.now();
    while (Date.now() - t0 < 150000) {
      const state = await page.evaluate(() => {
        const cards = [...document.querySelectorAll(".air-shot-card")];
        const done = cards.filter((c) => c.classList.contains("is-done")).length;
        const rendering = document.querySelectorAll(".air-shot-status.rendering").length;
        const errors = document.querySelectorAll(".air-shot-status.error").length;
        const genBtn = document.querySelector("#air-generate");
        const busy = genBtn ? genBtn.disabled : false;
        return { total: cards.length, done, rendering, errors, busy };
      });
      if (!state.busy && (state.done + state.errors >= state.total || state.done >= 3)) {
        console.log(`  Batch complete: ${JSON.stringify(state)} (${Math.round((Date.now() - t0) / 1000)}s)`);
        break;
      }
      await new Promise((r) => setTimeout(r, 2500));
    }

    const album = await apiGet(`/api/projects/${projId}/ai-renders`);
    console.log(`  Fingerprint=${album.fingerprint} | renders=${(album.renders || []).length}`);
    results.push({
      templateId: tpl.id,
      heroRoomHint: tpl.heroRoomHint,
      projectId: projId,
      fingerprint: album.fingerprint,
      renders: album.renders || [],
    });

    // Close modal before next template
    const closeBtn = await page.$("#air-close");
    if (closeBtn) await closeBtn.click();
    await new Promise((r) => setTimeout(r, 400));
  }

  fs.mkdirSync("test-results/eval-v23", { recursive: true });
  fs.writeFileSync("test-results/eval-v23/prebake-raw-results.json", JSON.stringify(results, null, 2));
  console.log("\nSaved test-results/eval-v23/prebake-raw-results.json");
} finally {
  await browser.close();
}
