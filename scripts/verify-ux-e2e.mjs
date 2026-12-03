#!/usr/bin/env node
/**
 * ActiScape (演境) Opaque-Box Real-Browser E2E Verification Suite
 * Covers Requirements R1-R4 across Tier 1 (Smoke) and Tiers 2-4 (Full).
 *
 * Usage:
 *   node --env-file-if-exists=.env scripts/verify-ux-e2e.mjs \
 *     [--base-url http://127.0.0.1:3131] [--mode=smoke|full] [--live-ai] [--out-dir /tmp/actiscape-ux-e2e]
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { launch, gpuInfo } from "../reference/upstream/scripts/browser.mjs";

// ---------- CLI Parsing ----------
function parseArgs(argv) {
  const opts = {
    baseUrl: process.env.ACTISCAPE_BASE_URL || "http://127.0.0.1:3131",
    mode: "smoke",
    liveAi: false,
    outDir: "/tmp/actiscape-ux-e2e",
  };
  const takeVal = (flag, i) => {
    const val = argv[i + 1];
    if (!val || val.startsWith("--")) {
      throw new Error(`Missing value for ${flag}`);
    }
    return val;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--live-ai") opts.liveAi = true;
    else if (a.startsWith("--base-url=")) {
      opts.baseUrl = a.slice("--base-url=".length);
      if (!opts.baseUrl) throw new Error("Missing value for --base-url=");
    } else if (a === "--base-url") {
      opts.baseUrl = takeVal(a, i);
      i++;
    } else if (a.startsWith("--mode=")) {
      opts.mode = a.slice("--mode=".length);
    } else if (a === "--mode") {
      opts.mode = takeVal(a, i);
      i++;
    } else if (a.startsWith("--out-dir=")) {
      opts.outDir = a.slice("--out-dir=".length);
      if (!opts.outDir) throw new Error("Missing value for --out-dir=");
    } else if (a === "--out-dir") {
      opts.outDir = takeVal(a, i);
      i++;
    }
  }
  opts.baseUrl = opts.baseUrl.replace(/\/+$/, "");
  if (opts.mode !== "smoke" && opts.mode !== "full") {
    throw new Error(`Invalid --mode="${opts.mode}". Expected smoke|full.`);
  }
  return opts;
}

const OPTS = parseArgs(process.argv.slice(2));
fs.mkdirSync(OPTS.outDir, { recursive: true });

const WS_ID = `ws-ux-e2e-${Date.now().toString(36)}`;
const TOOL_TOKEN = (process.env.ACTISCAPE_TOOL_TOKEN || "").trim();
const IS_LOCAL_TARGET = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(OPTS.baseUrl);

// ---------- Deterministic Synthetic PNG Builder (for mocked AI render) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeSolidPng(width = 32, height = 32, rgba = [214, 198, 174, 255]) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const off = y * rowSize;
    raw[off] = 0;
    for (let x = 0; x < width; x++) {
      const p = off + 1 + x * 4;
      raw[p] = rgba[0];
      raw[p + 1] = rgba[1];
      raw[p + 2] = rgba[2];
      raw[p + 3] = rgba[3];
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

const MOCK_PNG = makeSolidPng(48, 32, [198, 176, 148, 255]);

// ---------- API Helpers ----------
const createdProjectIds = new Set();

function apiHeaders(extra = {}) {
  const h = { "x-actiscape-workspace": WS_ID, ...extra };
  if (TOOL_TOKEN) h["x-actiscape-token"] = TOOL_TOKEN;
  return h;
}

async function apiGet(route) {
  const res = await fetch(`${OPTS.baseUrl}/api${route}`, { headers: apiHeaders() });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, ok: res.ok, json, text };
}

async function apiPost(route, body = {}) {
  const res = await fetch(`${OPTS.baseUrl}/api${route}`, {
    method: "POST",
    headers: apiHeaders({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  if (!res.ok) throw new Error(`POST /api${route} -> ${res.status}: ${text.slice(0, 220)}`);
  return json;
}

async function createEmptyProject(name) {
  const created = await apiPost("/projects", {});
  createdProjectIds.add(created.id);
  if (name) {
    const updated = await apiPost(`/projects/${created.id}/commands`, {
      operationId: `e2e-name-${Date.now()}-${Math.random()}`,
      baseRevision: created.revision,
      summary: "Name empty test project",
      commands: [{ type: "project", patch: { name } }],
    });
    return updated.project;
  }
  return created;
}

async function createTemplateProject(templateId, displayName) {
  const blank = await apiPost("/projects", {});
  createdProjectIds.add(blank.id);
  const res = await apiPost(`/projects/${blank.id}/apply-template`, { templateId });
  const proj = res.project;
  if (displayName) {
    const renamed = await apiPost(`/projects/${proj.id}/commands`, {
      operationId: `e2e-rename-${Date.now()}-${Math.random()}`,
      baseRevision: proj.revision,
      summary: "Rename eval project",
      commands: [{ type: "project", patch: { name: displayName } }],
    });
    return renamed.project;
  }
  return proj;
}

// ---------- Runner & Diagnostics ----------
const results = [];
const consoleErrors = [];
const pageErrors = [];
const server5xx = [];
const aiRenderCalls = [];
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildNavUrl(relPath) {
  return new URL(relPath, `${OPTS.baseUrl}/`).toString();
}

function fail(message, evidence = null) {
  const err = new Error(message);
  err.evidence = evidence;
  throw err;
}

function assert(cond, message, evidence = null) {
  if (!cond) fail(message, evidence);
}

async function runCheck({ id, tier, area, title }, fn) {
  const t0 = Date.now();
  try {
    const out = (await fn()) || {};
    const rec = {
      id,
      tier,
      area,
      title,
      status: "PASS",
      detail: out.detail || "ok",
      evidence: out.evidence ?? null,
      durationMs: Date.now() - t0,
    };
    results.push(rec);
    console.log(`[PASS] ${id} (${area}) - ${title}${rec.detail ? `: ${rec.detail}` : ""}`);
    return rec;
  } catch (err) {
    const rec = {
      id,
      tier,
      area,
      title,
      status: "FAIL",
      detail: err?.message || String(err),
      evidence: err?.evidence ?? null,
      durationMs: Date.now() - t0,
    };
    results.push(rec);
    console.log(`[FAIL] ${id} (${area}) - ${title}: ${rec.detail}`);
    return rec;
  }
}

async function shot(page, filename) {
  const full = path.join(OPTS.outDir, filename);
  await page.screenshot({ path: full });
  return full;
}

async function createSessionPage(browser, viewport = { width: 1440, height: 900 }) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  await page.evaluateOnNewDocument((ws, tok) => {
    localStorage.setItem("actiscape-workspace-id", ws);
    if (tok) localStorage.setItem("actiscape-tool-token", tok);
  }, WS_ID, TOOL_TOKEN);

  page.on("pageerror", (err) => {
    pageErrors.push({ message: err?.message || String(err), ts: Date.now() });
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/ERR_INCOMPLETE_CHUNKED_ENCODING/.test(msg.text())) {
      consoleErrors.push({ text: msg.text(), ts: Date.now() });
    }
  });
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (res.status() >= 500 && !url.includes("favicon")) {
        server5xx.push({ status: res.status(), url, ts: Date.now() });
      }
      const req = res.request();
      if (req.method() === "POST" && new URL(url).pathname === "/api/projects" && res.ok()) {
        const data = await res.json();
        if (data?.id) createdProjectIds.add(data.id);
      }
    } catch {}
  });

  if (!OPTS.liveAi) {
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = req.url();
      let pathname = "";
      try { pathname = new URL(url).pathname; } catch {}
      const mPost = pathname.match(/^\/api\/projects\/([^/]+)\/ai-render$/);
      if (req.method() === "POST" && mPost) {
        let body = {};
        try { body = JSON.parse(req.postData() || "{}"); } catch {}
        const projectId = mPost[1];
        const renderId = `mock-${Date.now().toString(36)}-${aiRenderCalls.length + 1}`;
        aiRenderCalls.push({ url: pathname, projectId, body, ts: Date.now() });
        const record = {
          renderId,
          projectId,
          createdAt: new Date().toISOString(),
          stylePreset: body.stylePreset || "preserve",
          styleLabel: body.stylePreset || "真实质感",
          lightingMood: body.lightingMood || "daylight",
          lightingLabel: body.lightingMood || "晴朗日光",
          cameraMode: body.cameraMode || "room_interior",
          roomId: body.roomId,
          roomName: body.roomName,
          shotLabel: body.shotLabel || "模拟视角",
          beforeUrl: body.snapshotDataUrl || "",
          afterUrl: `/api/ai-renders/${projectId}/${renderId}-after.png`,
          promptSummary: "mocked-e2e-render",
          cached: false,
          provider: "mock-e2e",
        };
        req.respond({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ render: record, renders: [record] }),
        });
        return;
      }
      if (req.method() === "GET" && /^\/api\/ai-renders\/[^/]+\/[^/]+$/.test(pathname)) {
        req.respond({
          status: 200,
          contentType: "image/png",
          body: MOCK_PNG,
        });
        return;
      }
      req.continue();
    });
  } else {
    page.on("request", (req) => {
      let pathname = "";
      try { pathname = new URL(req.url()).pathname; } catch {}
      const mPost = pathname.match(/^\/api\/projects\/([^/]+)\/ai-render$/);
      if (req.method() === "POST" && mPost) {
        let body = {};
        try { body = JSON.parse(req.postData() || "{}"); } catch {}
        aiRenderCalls.push({ url: pathname, projectId: mPost[1], body, ts: Date.now() });
      }
    });
  }

  return page;
}

async function waitSceneReady(page, { expectSaved = true, timeout = 25000 } = {}) {
  await page.waitForSelector("#save-state", { timeout });
  await page.waitForFunction(
    (needSaved) => {
      const st = document.querySelector("#save-state")?.textContent?.trim() || "";
      if (needSaved && !/^(已保存|已保存到项目服务|只读预览)$/.test(st)) return false;
      const pill = document.querySelector("#hero-load-pill");
      if (pill && !pill.hidden && getComputedStyle(pill).display !== "none") return false;
      const canvas = document.querySelector("#three-view canvas");
      const svg = document.querySelector("#plan-view svg");
      return Boolean(canvas || svg);
    },
    { timeout },
    expectSaved,
  );
  await sleep(650);
  await page.evaluate(() => {
    window.__actiscape?.three?.renderSettledNow?.();
  });
  await sleep(200);
}

async function dragThreeCanvas(page, dxRatio = 0.16, dyRatio = -0.07) {
  const canvas = await page.$("#three-view canvas");
  assert(canvas, "#three-view canvas not found");
  const box = await canvas.boundingBox();
  assert(box && box.width > 50 && box.height > 50, "Canvas bounding box invalid");
  const sx = box.x + box.width * 0.52;
  const sy = box.y + box.height * 0.52;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + box.width * dxRatio, sy + box.height * dyRatio, { steps: 10 });
  await page.mouse.up();
  await page.mouse.wheel({ deltaY: -180 });
  await sleep(500);
  await page.evaluate(() => {
    window.__actiscape?.three?.renderSettledNow?.();
  });
  await sleep(150);
}

async function getCameraPose(page) {
  return page.evaluate(() => {
    const cam = window.__actiscape?.three?.camera;
    if (!cam) return null;
    return {
      x: cam.position.x,
      y: cam.position.y,
      z: cam.position.z,
      fov: cam.fov,
    };
  });
}

function poseDist(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

async function ensureModalClosed(page) {
  await page.evaluate(() => {
    const aimCancel = document.querySelector("#air-aim-cancel");
    const aimPill = document.querySelector("#air-aim-pill");
    if (aimPill && !aimPill.hidden && aimCancel) aimCancel.click();
    const airClose = document.querySelector("#air-close");
    const airBack = document.querySelector(".air-backdrop");
    if (airBack && !airBack.hidden && airClose) airClose.click();
    const ssClose = document.querySelector("#ss-close");
    const ssBack = document.querySelector("#skill-studio-backdrop");
    if (ssBack && !ssBack.hidden && ssClose) ssClose.click();
    const sgClose = document.querySelector(".sg-close");
    const sgBack = document.querySelector(".sg-backdrop");
    if (sgBack && !sgBack.hidden && sgClose) sgClose.click();
    const gd = document.querySelector("#guide-dialog");
    if (gd && gd.open) document.querySelector("#close-guide")?.click();
  });
  await sleep(150);
}

async function inspectSafetyScene(page) {
  return page.evaluate(() => {
    const scene = window.__actiscape?.three?.scene;
    if (!scene) return { available: false };
    const isVis = (obj) => {
      let cur = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };
    const isUnderSafetyOverlay = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.userData?.isSafetyOverlay || cur.name === "actiscape-safety-twin-overlay") return true;
        cur = cur.parent;
      }
      return false;
    };

    let overlayGroupVisible = false;
    let overlayChildCount = 0;
    let totalVisibleSafetyBadges = 0;
    let anchoredBlueBadges = 0;
    let overlayMeshCount = 0;
    let steelBracketMeshes = 0;
    const badgeSamples = [];

    scene.traverse((obj) => {
      if (obj.name === "actiscape-safety-twin-overlay") {
        overlayGroupVisible = obj.visible;
        overlayChildCount = obj.children.length;
      }
      if (isUnderSafetyOverlay(obj) && isVis(obj)) {
        if (obj.isMesh && obj.geometry) {
          overlayMeshCount++;
          const isMetalBracket =
            Boolean(obj.userData?.isBracket) ||
            (obj.geometry?.type === "BoxGeometry" && Number(obj.material?.metalness || 0) >= 0.7);
          if (isMetalBracket) {
            steelBracketMeshes++;
          }
        }
      }
      if (obj.isSprite && obj.userData?.isSafetyBadge && isVis(obj)) {
        totalVisibleSafetyBadges++;
        let isAnchoredBlue = false;
        const textMeta = String(obj.userData?.text || obj.userData?.label || obj.userData?.badgeText || "");
        if (/已锚固/.test(textMeta) || obj.userData?.badgeKind === "anchor") {
          isAnchoredBlue = true;
        } else {
          // Sample canvas background color of CanvasTexture (rgba(15,45,92,0.92) for anchor badges)
          const img = obj.material?.map?.image;
          if (img && typeof img.getContext === "function") {
            try {
              const ctx = img.getContext("2d");
              const px = ctx.getImageData(Math.floor(img.width * 0.55), Math.min(22, img.height - 1), 1, 1).data;
              if (px[2] > px[0] + 35 && px[2] > px[1] + 15 && px[3] > 100) {
                isAnchoredBlue = true;
              }
              badgeSamples.push({ rgba: Array.from(px), kind: obj.userData?.badgeKind || null, text: textMeta || null });
            } catch {}
          }
        }
        if (isAnchoredBlue) anchoredBlueBadges++;
      }
    });

    return {
      available: true,
      overlayGroupVisible,
      overlayChildCount,
      totalVisibleSafetyBadges,
      anchoredBlueBadges,
      overlayMeshCount,
      steelBracketMeshes,
      badgeSamples: badgeSamples.slice(0, 8),
    };
  });
}

// ---------- Main Suite ----------
async function main() {
  let browser;
  let page;
  let gpu = null;
  let fatalError = null;

  try {
    console.log(`ActiScape UX E2E Suite | baseUrl=${OPTS.baseUrl} | mode=${OPTS.mode} | liveAi=${OPTS.liveAi} | ws=${WS_ID}`);
    browser = await launch({
      gpu: false,
      viewport: { width: 1440, height: 900 },
      args: ["--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable"],
    });
    page = await createSessionPage(browser, { width: 1440, height: 900 });

    // ==================== T1-R4: Health & Landing Contracts ====================
    await runCheck(
      { id: "T1-R4-01", tier: "T1", area: "R4", title: "Service health endpoints (/api/health & local :3133)" },
      async () => {
        const h = await apiGet("/health");
        assert(h.ok && h.json?.ok === true, `GET /api/health failed: ${h.status} ${h.text}`);
        let h3133 = null;
        if (IS_LOCAL_TARGET) {
          const r = await fetch("http://127.0.0.1:3133/api/v1/health");
          assert(r.ok, `Hunyuan3D :3133/api/v1/health failed: ${r.status}`);
          h3133 = await r.json();
        }
        return { detail: `3131 ok${h3133 ? ", 3133 ok" : ""}`, evidence: { health: h.json, hunyuan3d: h3133 } };
      },
    );

    await runCheck(
      { id: "T1-R4-05", tier: "T1", area: "R4", title: "Core backend APIs (presets, 34 skills, templates)" },
      async () => {
        const [presets, skills, templates] = await Promise.all([
          apiGet("/ai-render/presets"),
          apiGet("/agent/skills?activation=all"),
          apiGet("/templates"),
        ]);
        assert(presets.ok && Array.isArray(presets.json?.presets) && presets.json.presets.length >= 6, "Invalid /ai-render/presets");
        const skillCount = skills.json?.pool?.skills || skills.json?.pool?.total || skills.json?.items?.length || 0;
        assert(skills.ok && skillCount >= 34, `Expected 34 skills, got ${skillCount}`);
        assert(templates.ok && Array.isArray(templates.json?.templates) && templates.json.templates.length >= 14, "Expected >=14 templates");
        return { detail: `presets=${presets.json.presets.length}, skills=${skillCount}, templates=${templates.json.templates.length}` };
      },
    );

    // Visit landing WITHOUT ?debug
    await page.goto(buildNavUrl("/"), { waitUntil: "domcontentloaded" });
    await sleep(1200);
    gpu = await gpuInfo(page);
    await shot(page, "01-landing.png");

    await runCheck(
      { id: "T1-R4-02", tier: "T1", area: "R4", title: "Production landing hides window.__actiscape without ?debug and sets #save-state ready" },
      async () => {
        const info = await page.evaluate(() => ({
          hasDebugHook: typeof window.__actiscape !== "undefined",
          saveState: document.querySelector("#save-state")?.textContent?.trim() || "",
        }));
        assert(!info.hasDebugHook, "window.__actiscape leaked without ?debug");
        assert(/^(就绪|请选择或新建空间|连接项目服务…)$/.test(info.saveState), `Unexpected landing #save-state: "${info.saveState}"`);
        return { detail: `saveState="${info.saveState}"`, evidence: info };
      },
    );

    await runCheck(
      { id: "T1-R3-01", tier: "T1", area: "R3", title: "Landing #empty-state h1 preserves AI branding" },
      async () => {
        const info = await page.evaluate(() => ({
          visible: !document.querySelector("#empty-state")?.hidden && getComputedStyle(document.querySelector("#empty-state")).display !== "none",
          h1: document.querySelector("#empty-state h1")?.textContent?.trim() || "",
        }));
        assert(info.visible, "#empty-state not visible on landing");
        assert(info.h1.includes("AI"), `#empty-state h1 missing "AI": "${info.h1}"`);
        return { detail: `h1="${info.h1}"` };
      },
    );

    // Seed elderly-master-suite (3 rooms, 4 anchored cabinets, 4 60GHz radars)
    const pSuite = await createTemplateProject("elderly-master-suite", "E2E-康养适老主卧套间");
    await page.goto(buildNavUrl(`/?project=${pSuite.id}&view=3d&debug`), { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);

    await runCheck(
      { id: "T1-R4-03", tier: "T1", area: "R4", title: "?debug exposes __actiscape.three.scene, project saves cleanly, and .chat-connection connects" },
      async () => {
        await page.waitForFunction(
          () => document.querySelector(".chat-connection")?.textContent?.trim() === "设计助手已连接",
          { timeout: 8000 },
        ).catch(() => {});
        const info = await page.evaluate(() => ({
          hasScene: Boolean(window.__actiscape?.three?.scene),
          hasCamera: Boolean(window.__actiscape?.three?.camera),
          saveState: document.querySelector("#save-state")?.textContent?.trim() || "",
          chatConn: document.querySelector(".chat-connection")?.textContent?.trim() || "",
        }));
        assert(info.hasScene && info.hasCamera, "window.__actiscape.three.{scene,camera} missing with ?debug");
        assert(/^(已保存|已保存到项目服务)$/.test(info.saveState), `Unexpected #save-state: "${info.saveState}"`);
        assert(info.chatConn === "设计助手已连接", `Unexpected .chat-connection: "${info.chatConn}"`);
        return { detail: `saveState="${info.saveState}", chatConn="${info.chatConn}"` };
      },
    );

    await runCheck(
      { id: "T1-R4-04", tier: "T1", area: "R4", title: ".export-actions exposes #export-image, #export-pdf, #export-project" },
      async () => {
        await page.click(".export-actions summary");
        await sleep(150);
        const items = await page.evaluate(() => {
          const ids = ["#export-image", "#export-pdf", "#export-project"];
          return ids.map((id) => {
            const el = document.querySelector(id);
            const r = el?.getBoundingClientRect();
            return { id, exists: Boolean(el), visible: Boolean(r && r.width > 0 && r.height > 0) };
          });
        });
        await page.click(".export-actions summary");
        assert(items.every((i) => i.exists && i.visible), "Missing or hidden export action items", items);
        return { detail: items.map((i) => i.id).join(", ") };
      },
    );

    // ==================== T1-R1: Multi-Camera Studio Closed Loop ====================
    await page.click("#topbar-ai-render");
    await page.waitForSelector(".air-modal", { timeout: 10000 });
    await sleep(400);
    await shot(page, "02-studio-album.png");

    await runCheck(
      { id: "T1-R1-01", tier: "T1", area: "R1", title: "Studio opens directly to multi-camera album with single-view toggle removed" },
      async () => {
        const info = await page.evaluate(() => {
          const modal = document.querySelector(".air-modal");
          const singleBtnCount = document.querySelectorAll('[data-air-studio="single"]').length;
          const hasSingleText = /当前自由视角单图/.test(modal?.textContent || "");
          const cards = document.querySelectorAll(".air-shot-card").length || document.querySelectorAll("[data-air-inspect]").length;
          return { singleBtnCount, hasSingleText, cards };
        });
        assert(info.singleBtnCount === 0, `Found ${info.singleBtnCount} [data-air-studio="single"] element(s)`);
        assert(!info.hasSingleText, 'Modal still contains "当前自由视角单图"');
        assert(info.cards >= 2, `Expected >=2 album cards, found ${info.cards}`);
        return { detail: `cards=${info.cards}, singleToggle=0` };
      },
    );

    await runCheck(
      { id: "T1-R1-02", tier: "T1", area: "R1", title: "All album cards show valid preview thumbnails" },
      async () => {
        const imgs = await page.evaluate(() =>
          Array.from(document.querySelectorAll(".air-shot-card img, [data-air-inspect] img")).map((img) => ({
            srcPrefix: (img.getAttribute("src") || "").slice(0, 32),
            w: img.naturalWidth,
            h: img.naturalHeight,
          })),
        );
        assert(imgs.length >= 2, `Expected >=2 card thumbnails, got ${imgs.length}`);
        assert(
          imgs.every((i) => (i.srcPrefix.startsWith("data:image/") || i.srcPrefix.startsWith("/api/ai-renders/")) && i.w > 0 && i.h > 0),
          "One or more card thumbnails failed to load",
          imgs,
        );
        return { detail: `${imgs.length} valid thumbnails` };
      },
    );

    let targetCardIdx = 1;
    let beforeSrc = "";
    let afterSrc = "";
    let pos0 = null;
    let pos1 = null;

    await runCheck(
      { id: "T1-R1-03", tier: "T1", area: "R1", title: "Per-card 3D aiming enters 3D viewport cleanly and records initial pose" },
      async () => {
        const pre = await page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll(".air-shot-card"));
          const idx = cards.length > 1 ? 1 : 0;
          const card = cards[idx];
          const src = card?.querySelector("img")?.getAttribute("src") || "";
          const aimBtn = Array.from(card?.querySelectorAll("button") || []).find((b) =>
            /调整机位|调角度|重取景/.test(b.textContent || ""),
          );
          if (aimBtn) {
            aimBtn.click();
            return { idx, src, method: "card-aim-btn" };
          }
          const inspect = card?.querySelector("[data-air-inspect]") || card;
          inspect?.click();
          return { idx, src, method: "inspect-fallback" };
        });
        targetCardIdx = pre.idx;
        beforeSrc = pre.src;
        if (pre.method === "inspect-fallback") {
          await sleep(250);
          await page.click("#air-recapture");
        }
        await page.waitForFunction(
          () => {
            const pill = document.querySelector("#air-aim-pill");
            const back = document.querySelector(".air-backdrop");
            return pill && !pill.hidden && (!back || back.hidden);
          },
          { timeout: 6000 },
        );
        await sleep(300);
        pos0 = await getCameraPose(page);
        assert(pos0 && beforeSrc.length > 20, "Failed to enter aiming mode or capture pre-aim src", { pre, pos0 });
        return { detail: `method=${pre.method}, pos0=(${pos0.x.toFixed(2)},${pos0.y.toFixed(2)},${pos0.z.toFixed(2)})` };
      },
    );

    await runCheck(
      { id: "T1-R1-04", tier: "T1", area: "R1", title: "Dragging 3D canvas visibly orbits/moves camera in aiming mode" },
      async () => {
        await dragThreeCanvas(page, 0.18, -0.07);
        pos1 = await getCameraPose(page);
        const moved = poseDist(pos1, pos0);
        await shot(page, "03-aiming-moved.png");
        assert(moved > 0.2, `Camera moved too little (${moved.toFixed(3)}m)`, { pos0, pos1 });
        return { detail: `moved=${moved.toFixed(3)}m` };
      },
    );

    await runCheck(
      { id: "T1-R1-05", tier: "T1", area: "R1", title: "Confirming #air-aim-capture fires ZERO auto-render POST requests" },
      async () => {
        aiRenderCalls.length = 0;
        await page.click("#air-aim-capture");
        await sleep(1600);
        assert(aiRenderCalls.length === 0, `Auto-render fired ${aiRenderCalls.length} POST /ai-render request(s)!`, aiRenderCalls);
        return { detail: "0 auto-render POSTs" };
      },
    );

    await runCheck(
      { id: "T1-R1-06", tier: "T1", area: "R1", title: "Target album card updates its 3D preview thumbnail after aiming" },
      async () => {
        await sleep(250);
        await shot(page, "04-studio-updated-thumb.png");
        const post = await page.evaluate((idx) => {
          const cards = Array.from(document.querySelectorAll(".air-shot-card"));
          const singleToggle = document.querySelector('[data-air-studio="single"]');
          const card = cards[idx];
          const img = card?.querySelector("img");
          return {
            modalVisible: !document.querySelector(".air-backdrop")?.hidden,
            albumCardCount: cards.length,
            singleModeActive: Boolean(singleToggle?.classList.contains("active")),
            src: img?.getAttribute("src") || "",
            naturalWidth: img?.naturalWidth || 0,
          };
        }, targetCardIdx);
        afterSrc = post.src;
        assert(post.modalVisible && post.albumCardCount >= 2, "Modal did not return to multi-camera album", post);
        assert(!post.singleModeActive, "Modal switched to single-view mode instead of updating album card", post);
        assert(afterSrc.startsWith("data:image/"), `Expected data:image/ 3D preview, got "${afterSrc.slice(0, 48)}"`);
        assert(afterSrc !== beforeSrc, "Card thumbnail dataUrl did NOT change after camera move!");
        assert(post.naturalWidth > 0, "Updated thumbnail has naturalWidth === 0");
        return { detail: `albumCards=${post.albumCardCount}, dataUrl changed (${beforeSrc.length} -> ${afterSrc.length} chars)` };
      },
    );

    await runCheck(
      { id: "T1-R1-07", tier: "T1", area: "R1", title: "Re-entering aim on the same card restores the updated camera pose" },
      async () => {
        const clicked = await page.evaluate((idx) => {
          const card = document.querySelectorAll(".air-shot-card")[idx];
          const aimBtn = Array.from(card?.querySelectorAll("button") || []).find((b) =>
            /调整机位|调角度|重取景/.test(b.textContent || ""),
          );
          if (!aimBtn) return false;
          aimBtn.click();
          return true;
        }, targetCardIdx);
        assert(clicked, "No per-card aim button found to re-enter aim mode");
        await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
        await sleep(300);
        const posReenter = await getCameraPose(page);
        const errDist = poseDist(posReenter, pos1);
        await page.click("#air-aim-cancel");
        await sleep(250);
        assert(errDist < 0.05, `Camera pose not restored! dist=${errDist.toFixed(4)}m`, { pos1, posReenter });
        return { detail: `pose dist=${errDist.toFixed(4)}m (<0.05m)` };
      },
    );

    await runCheck(
      { id: "T1-R1-08", tier: "T1", area: "R1", title: "Manual single & batch render send exact snapshotDataUrl and 下载 PNG renders single-line" },
      async () => {
        aiRenderCalls.length = 0;
        const triggered = await page.evaluate((idx) => {
          const card = document.querySelectorAll(".air-shot-card")[idx];
          const oneBtn = card?.querySelector("[data-air-one]") || Array.from(card?.querySelectorAll("button") || []).find((b) => /生成|出图/.test(b.textContent || ""));
          if (oneBtn) {
            oneBtn.click();
            return "card-one";
          }
          const gen = document.querySelector("#air-generate");
          if (gen) {
            gen.click();
            return "generate-btn";
          }
          return null;
        }, targetCardIdx);
        assert(triggered, "Could not find manual render trigger");

        const waitTimeout = OPTS.liveAi ? 90000 : 12000;
        const deadline = Date.now() + waitTimeout;
        while (Date.now() < deadline) {
          const dlCount = await page.evaluate(() =>
            Array.from(document.querySelectorAll(".air-modal a, .air-modal button")).filter(
              (el) => el.offsetParent !== null && /下载 PNG/.test(el.textContent || ""),
            ).length,
          );
          if (aiRenderCalls.length >= 1 && dlCount >= 1) break;
          await sleep(250);
        }
        assert(aiRenderCalls.length >= 1, "Manual render did not fire POST /api/projects/*/ai-render");
        const sentSnap = aiRenderCalls[0].body?.snapshotDataUrl || "";
        assert(sentSnap === afterSrc, "POST ai-render snapshotDataUrl did not exactly match updated afterSrc", {
          sentLen: sentSnap.length,
          afterLen: afterSrc.length,
          samePrefix: sentSnap.slice(0, 64) === afterSrc.slice(0, 64),
        });
        await shot(page, "05-studio-rendered.png");

        const dlCheck = await page.evaluate(() => {
          const els = Array.from(document.querySelectorAll(".air-modal a, .air-modal button")).filter(
            (el) => el.offsetParent !== null && /下载 PNG/.test(el.textContent || ""),
          );
          return els.map((el) => {
            const r = el.getBoundingClientRect();
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const tops = [];
            let node;
            while ((node = walker.nextNode())) {
              if (!node.nodeValue || !node.nodeValue.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              for (const lr of range.getClientRects()) {
                if (lr.width > 0.5 && lr.height > 0.5) {
                  tops.push(lr.top);
                }
              }
            }
            tops.sort((a, b) => a - b);
            let lineCount = 0;
            let prevTop = -Infinity;
            for (const top of tops) {
              if (lineCount === 0 || top - prevTop > 6) {
                lineCount++;
                prevTop = top;
              }
            }
            return {
              text: el.textContent?.trim(),
              lineCount: lineCount || 1,
              height: Math.round(r.height),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
            };
          });
        });
        assert(dlCheck.length >= 1, "No visible 下载 PNG button after render");
        assert(
          dlCheck.every((d) => d.lineCount === 1 && d.scrollWidth <= d.clientWidth + 1 && d.height <= 38),
          "下载 PNG wrapped onto multiple lines or clipped",
          dlCheck,
        );

        // Batch generation check via #air-generate across >= 2 selected idle cards
        await page.evaluate(() => {
          const back = document.querySelector("#air-back-album");
          if (back && back.offsetParent !== null) back.click();
        });
        await sleep(200);
        const batchPrep = await page.evaluate((limitToTwo) => {
          const cards = Array.from(document.querySelectorAll(".air-shot-card"));
          const doneBefore = cards.filter((c) => c.classList.contains("is-done")).length;
          let idleSelected = 0;
          for (const c of cards) {
            if (c.classList.contains("is-done")) continue;
            const cb = c.querySelector("[data-air-toggle]");
            if (cb) {
              if (limitToTwo && idleSelected >= 2) {
                if (cb.checked) cb.click();
              } else {
                if (!cb.checked) cb.click();
                idleSelected++;
              }
            } else {
              idleSelected++;
            }
          }
          return { totalCards: cards.length, doneBefore, idleSelected };
        }, OPTS.liveAi);
        assert(batchPrep.idleSelected >= 2, `Expected >=2 idle selected cards for batch render, got ${batchPrep.idleSelected}`, batchPrep);

        aiRenderCalls.length = 0;
        await page.evaluate(() => document.querySelector("#air-generate")?.click());
        const batchDeadline = Date.now() + (OPTS.liveAi ? 120000 : 15000);
        while (Date.now() < batchDeadline) {
          const doneNow = await page.evaluate(() => document.querySelectorAll(".air-shot-card.is-done").length);
          if (aiRenderCalls.length >= 2 && doneNow >= batchPrep.doneBefore + 2) break;
          await sleep(250);
        }
        const batchCalls = aiRenderCalls.slice();
        const doneAfter = await page.evaluate(() => document.querySelectorAll(".air-shot-card.is-done").length);
        assert(batchCalls.length >= 2, `Expected >=2 batch POST /ai-render calls from #air-generate, got ${batchCalls.length}`, batchCalls);
        assert(doneAfter >= batchPrep.doneBefore + 2, `Expected >=2 cards to transition to rendered state (${batchPrep.doneBefore} -> ${doneAfter})`);

        return { detail: `trigger=${triggered}, exactSnap=true, single-line 下载 PNG (${dlCheck[0].height}px), batchCalls=${batchCalls.length}` };
      },
    );

    await ensureModalClosed(page);

    // ==================== T1-R2: Safety Twin & 3D Marker Decluttering ====================
    await page.click("#safety-twin-btn");
    await sleep(1100);
    await shot(page, "06-safety-twin.png");

    await runCheck(
      { id: "T1-R2-01", tier: "T1", area: "R2", title: "「物理与鸿蒙」 right rail width >= 350px with zero horizontal overflow" },
      async () => {
        const panel = await page.evaluate(() => {
          const el = document.querySelector("#context-panel");
          const r = el?.getBoundingClientRect();
          const host = document.querySelector("#twin-panel-host");
          return {
            width: r ? Math.round(r.width) : 0,
            clientWidth: el?.clientWidth || 0,
            scrollWidth: el?.scrollWidth || 0,
            hostHidden: Boolean(host?.hidden),
          };
        });
        assert(!panel.hostHidden, "#twin-panel-host remained hidden after clicking #safety-twin-btn");
        assert(panel.width >= 350, `Right rail width ${panel.width}px < 350px`, panel);
        assert(panel.scrollWidth <= panel.clientWidth + 1, `Right rail horizontal overflow: ${panel.scrollWidth} > ${panel.clientWidth}`, panel);
        return { detail: `width=${panel.width}px, scrollWidth=${panel.scrollWidth}` };
      },
    );

    await runCheck(
      { id: "T1-R2-02", tier: "T1", area: "R2", title: "Visible #st-* controls, zero clipping/overlap, plain-Chinese copy, audit & gravity-drop active" },
      async () => {
        const check = await page.evaluate(() => {
          const host = document.querySelector("#twin-panel-host");
          const req = [
            "#st-run-audit",
            "#st-gravity-drop",
            "#st-night-linkage",
            '.st-int-btn[data-intensity="6"]',
            '.st-int-btn[data-intensity="7"]',
            '.st-int-btn[data-intensity="8"]',
            "#st-run-quake",
            "#st-reset-quake",
            "#st-anchor-all",
            "#st-ask-agent",
            "#st-budget-select",
            "#st-gen-quote",
          ];
          const isVis = (el) => {
            if (!el || !host?.contains(el)) return false;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return el.offsetParent !== null && cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
          };
          const missingOrHidden = req.filter((sel) => !isVis(document.querySelector(sel)));
          const presets = document.querySelectorAll("#twin-panel-host [data-preset]").length;

          const btns = Array.from(host?.querySelectorAll("button, summary") || []).filter(isVis);
          const clipped = [];
          const overlaps = [];
          for (const b of btns) {
            if (b.scrollWidth > b.clientWidth + 2) {
              clipped.push({ id: b.id, text: (b.textContent || "").trim().slice(0, 24), sw: b.scrollWidth, cw: b.clientWidth });
            }
          }
          for (let i = 0; i < btns.length; i++) {
            const a = btns[i].getBoundingClientRect();
            for (let j = i + 1; j < btns.length; j++) {
              const b = btns[j].getBoundingClientRect();
              const hit = !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
              if (hit) {
                overlaps.push({ a: btns[i].id || btns[i].textContent?.trim(), b: btns[j].id || btns[j].textContent?.trim() });
              }
            }
          }

          const proseBlocks = Array.from(host?.querySelectorAll("p, small, li, .st-radar-tip, .st-issue-body, .st-desc, .st-guide, .st-help, .st-explain, .st-note") || [])
            .filter(isVis)
            .map((el) => (el.textContent || "").replace(/\s+/g, " ").trim())
            .filter((t) => (t.match(/[\u4e00-\u9fff]/g) || []).length >= 12);

          return { missingOrHidden, presets, proseCount: proseBlocks.length, clipped, overlaps, btnCount: btns.length };
        });
        assert(check.missingOrHidden.length === 0, `Missing or hidden #st-* controls: ${check.missingOrHidden.join(", ")}`, check);
        assert(check.presets >= 3, `Expected >=3 judge presets, found ${check.presets}`);
        assert(check.clipped.length === 0, `Clipped buttons in #twin-panel-host: ${JSON.stringify(check.clipped)}`, check);
        assert(check.overlaps.length === 0, `Overlapping buttons in #twin-panel-host: ${JSON.stringify(check.overlaps)}`, check);
        assert(check.proseCount >= 2, `Insufficient plain-Chinese descriptive sentences (${check.proseCount}) in #twin-panel-host`, check);

        await page.evaluate(() => {
          document.querySelector("#st-run-audit")?.scrollIntoView({ block: "center" });
          document.querySelector("#st-run-audit")?.click();
        });
        await sleep(600);
        await page.evaluate(() => {
          document.querySelector("#st-gravity-drop")?.scrollIntoView({ block: "center" });
          document.querySelector("#st-gravity-drop")?.click();
        });
        await sleep(700);
        const postActions = await page.evaluate(() => ({
          issueLen: (document.querySelector("#st-issue-list")?.textContent || "").trim().length,
          hostHidden: Boolean(document.querySelector("#twin-panel-host")?.hidden),
        }));
        assert(!postActions.hostHidden && postActions.issueLen > 20, "Audit/gravity-drop left #twin-panel-host unhealthy", postActions);
        return { detail: `12 visible #st-* + ${check.presets} presets + ${check.btnCount} buttons clean + audit & gravity-drop ok` };
      },
    );

    await runCheck(
      { id: "T1-R2-03", tier: "T1", area: "R2", title: "Default 3D Twin view on elderly-master-suite has 0 anchored floating badges while keeping steel brackets" },
      async () => {
        const sceneInfo = await inspectSafetyScene(page);
        assert(sceneInfo.available, "Three scene unavailable for inspection");
        assert(sceneInfo.anchoredBlueBadges === 0, `Found ${sceneInfo.anchoredBlueBadges} visible anchored-cabinet floating sprite(s) in default Twin mode`, sceneInfo);
        assert(sceneInfo.totalVisibleSafetyBadges <= 6, `Too many floating safety badges (${sceneInfo.totalVisibleSafetyBadges} > 6) in default Twin mode`, sceneInfo);
        assert(sceneInfo.steelBracketMeshes > 0, "Expected 3D steel L-bracket meshes to remain visible", sceneInfo);
        return { detail: `anchoredBadges=0, totalBadges=${sceneInfo.totalVisibleSafetyBadges}, steelBrackets=${sceneInfo.steelBracketMeshes}, overlayMeshes=${sceneInfo.overlayMeshCount}` };
      },
    );

    await runCheck(
      { id: "T1-R2-04", tier: "T1", area: "R2", title: "Marker/layer toggles hide safety badges cleanly and restore them" },
      async () => {
        let before = await inspectSafetyScene(page);
        let enabledShowAll = false;
        if (before.totalVisibleSafetyBadges === 0) {
          enabledShowAll = await page.evaluate(() => {
            document.querySelectorAll("[data-e2e-show-all-prep]").forEach((el) => el.removeAttribute("data-e2e-show-all-prep"));
            const showBtn = Array.from(document.querySelectorAll("#twin-panel-host button, #twin-panel-host label")).find((el) => {
              if (el.offsetParent === null) return false;
              return /显示全部标注|全部标注|显示浮标|全部浮标/.test(el.textContent || "");
            });
            if (showBtn) {
              const inp = showBtn.tagName === "LABEL" ? showBtn.querySelector("input[type='checkbox']") : null;
              const alreadyOn = inp
                ? inp.checked
                : showBtn.classList.contains("active") || showBtn.getAttribute("aria-pressed") === "true" || showBtn.dataset.active === "true";
              if (!alreadyOn) {
                showBtn.setAttribute("data-e2e-show-all-prep", "1");
                showBtn.click();
                return true;
              }
            }
            const layerControls = Array.from(document.querySelectorAll("#twin-panel-host [data-layer]")).filter((el) => el.offsetParent !== null);
            let enabled = 0;
            for (const c of layerControls) {
              const inp = c.tagName === "INPUT" ? c : c.querySelector("input[type='checkbox']");
              const isActive = inp
                ? inp.checked
                : c.classList.contains("active") || c.getAttribute("aria-pressed") === "true" || c.dataset.active === "true";
              if (!isActive) {
                c.setAttribute("data-e2e-show-all-prep", "1");
                c.click();
                enabled++;
              }
            }
            return enabled > 0;
          });
          if (enabledShowAll) {
            await sleep(300);
            before = await inspectSafetyScene(page);
          }
        }
        assert(before.totalVisibleSafetyBadges > 0, `Expected >0 safety badges before hide toggle (enabledShowAll=${enabledShowAll}), got ${before.totalVisibleSafetyBadges}`, before);
        const toggleMode = await page.evaluate(() => {
          document.querySelectorAll("[data-e2e-marker-toggle]").forEach((el) => el.removeAttribute("data-e2e-marker-toggle"));
          const isCtrlActive = (el) => {
            const inp = el.tagName === "INPUT" ? el : el.querySelector("input[type='checkbox']");
            if (inp) return inp.checked;
            return el.classList.contains("active") || el.getAttribute("aria-pressed") === "true" || el.dataset.active === "true";
          };
          const candidates = Array.from(document.querySelectorAll("#twin-panel-host button, #twin-panel-host label")).filter(
            (el) => el.offsetParent !== null,
          );
          const hideBtn = candidates.find((el) => /隐藏浮标|隐藏标注|仅看模型/.test(el.textContent || ""));
          if (hideBtn) {
            hideBtn.setAttribute("data-e2e-marker-toggle", "1");
            hideBtn.click();
            return "twin-hide-btn";
          }
          const hazardsBtn = candidates.find((el) => /只看隐患/.test(el.textContent || "") && !isCtrlActive(el));
          if (hazardsBtn) {
            hazardsBtn.setAttribute("data-e2e-marker-toggle", "1");
            hazardsBtn.click();
            return "twin-hazards-btn";
          }
          const layerControls = Array.from(document.querySelectorAll("#twin-panel-host [data-layer]")).filter((el) => el.offsetParent !== null);
          if (layerControls.length) {
            let toggled = 0;
            for (const c of layerControls) {
              if (isCtrlActive(c)) {
                c.setAttribute("data-e2e-marker-toggle", "1");
                c.click();
                toggled++;
              }
            }
            if (toggled > 0) return "layer-controls";
          }
          const showPrepBtn = document.querySelector("[data-e2e-show-all-prep='1']");
          if (showPrepBtn) {
            showPrepBtn.setAttribute("data-e2e-marker-toggle", "1");
            showPrepBtn.click();
            return "show-all-toggle";
          }
          const labelsBtn = document.querySelector("#toggle-labels");
          if (labelsBtn) {
            labelsBtn.setAttribute("data-e2e-marker-toggle", "1");
            labelsBtn.click();
            return "toggle-labels";
          }
          return null;
        });
        assert(toggleMode, "No marker/layer hide toggle found");
        await sleep(300);
        const after = await inspectSafetyScene(page);
        assert(
          after.totalVisibleSafetyBadges === 0 || after.totalVisibleSafetyBadges < before.totalVisibleSafetyBadges,
          `Marker toggle (${toggleMode}) did not reduce visible badges (${before.totalVisibleSafetyBadges} -> ${after.totalVisibleSafetyBadges})`,
        );
        await page.evaluate((mode) => {
          if (mode === "twin-hazards-btn") {
            const showPrep = document.querySelector("[data-e2e-show-all-prep='1']");
            if (showPrep) {
              showPrep.click();
              document.querySelectorAll("[data-e2e-marker-toggle='1']").forEach((el) => el.removeAttribute("data-e2e-marker-toggle"));
              return;
            }
          }
          document.querySelectorAll("[data-e2e-marker-toggle='1']").forEach((el) => {
            el.click();
            el.removeAttribute("data-e2e-marker-toggle");
          });
        }, toggleMode);
        await sleep(300);
        const restored = await inspectSafetyScene(page);
        assert(restored.totalVisibleSafetyBadges > 0, `Restoring marker toggle (${toggleMode}) did not restore visible badges (${restored.totalVisibleSafetyBadges})`, restored);
        await page.evaluate(() => {
          document.querySelectorAll("[data-e2e-show-all-prep]").forEach((el) => el.removeAttribute("data-e2e-show-all-prep"));
        });
        return { detail: `mode=${toggleMode}, prepShowAll=${enabledShowAll}, badges ${before.totalVisibleSafetyBadges} -> ${after.totalVisibleSafetyBadges} -> ${restored.totalVisibleSafetyBadges}` };
      },
    );

    await runCheck(
      { id: "T1-R2-05", tier: "T1", area: "R2", title: "A2A procurement quote (#st-gen-quote) populates #st-quote-panel with BOM items, total, budget & citations" },
      async () => {
        await page.click("#st-gen-quote");
        await page.waitForFunction(
          () => {
            const p = document.querySelector("#st-quote-panel");
            return p && !p.hidden && p.querySelectorAll(".st-quote-item").length > 0;
          },
          { timeout: 35000 },
        );
        const qInfo = await page.evaluate(() => {
          const panel = document.querySelector("#st-quote-panel");
          return {
            hidden: Boolean(panel?.hidden),
            itemCount: panel?.querySelectorAll(".st-quote-item").length || 0,
            panelText: (panel?.textContent || "").replace(/\s+/g, " ").trim(),
          };
        });
        assert(!qInfo.hidden && qInfo.itemCount >= 1, "No .st-quote-item rendered in #st-quote-panel", qInfo);
        assert(/¥\s*\d+/.test(qInfo.panelText), "Missing totalEstimatedCny (¥...) inside #st-quote-panel", qInfo);
        assert(/预算内|超预算/.test(qInfo.panelText), "Missing budget compliance indicator inside #st-quote-panel", qInfo);
        assert(/A2A|报价|价目/.test(qInfo.panelText), "Missing A2A/quote indicator inside #st-quote-panel", qInfo);
        assert(/KB-|GB|JGJ|规范|条文|鸿蒙/i.test(qInfo.panelText), "Missing dynamic GB/standard citations inside #st-quote-panel", qInfo);
        return { detail: `items=${qInfo.itemCount}, quotePanel verified` };
      },
    );

    await runCheck(
      { id: "T1-R2-06", tier: "T1", area: "R2", title: "Family memory presets update memory, Skill Studio shows 42 skills, and EditScope locks selection" },
      async () => {
        const beforeMem = await page.evaluate(() => ({
          presets: document.querySelectorAll(".chat-mem-preset").length,
          chips: document.querySelectorAll(".chat-mem-chip").length,
          firstLabel: document.querySelector(".chat-mem-preset")?.textContent?.trim() || "",
        }));
        assert(beforeMem.presets >= 1, "No .chat-mem-preset chips found in left rail");
        await page.click(".chat-mem-preset");
        await page.waitForFunction(
          (prev) => {
            const chips = document.querySelectorAll(".chat-mem-chip").length;
            const presets = document.querySelectorAll(".chat-mem-preset").length;
            return chips > prev.chips || presets < prev.presets;
          },
          { timeout: 5000 },
          beforeMem,
        );
        const afterMem = await page.evaluate(() => ({
          presets: document.querySelectorAll(".chat-mem-preset").length,
          chips: document.querySelectorAll(".chat-mem-chip").length,
        }));
        const memApi = await apiGet(`/agent/memory?scopeKey=${encodeURIComponent(WS_ID)}`);
        assert(
          afterMem.chips > beforeMem.chips || afterMem.presets < beforeMem.presets,
          "Clicking .chat-mem-preset did not update memory UI",
          { beforeMem, afterMem, memApi: memApi.json },
        );

        await page.click("#open-skill-studio");
        await page.waitForFunction(() => {
          const bd = document.querySelector("#skill-studio-backdrop");
          return bd && !bd.hidden;
        }, { timeout: 5000 });
        await sleep(600);
        await shot(page, "07-skill-studio.png");
        const ssText = await page.evaluate(() => document.querySelector("#skill-studio-backdrop")?.textContent || "");
        await page.click("#ss-close");
        await sleep(200);
        assert(/42/.test(ssText), 'Skill Studio did not display "42" skills');

        await page.evaluate(() => {
          const furn = window.__actiscape?.project?.plan?.furniture?.[0];
          if (furn) window.__actiscape.select({ id: furn.id, collection: "furniture" });
        });
        await page.waitForSelector("#sel-ai-edit:not([hidden])", { timeout: 5000 });
        await page.click("#sel-ai-edit");
        await sleep(250);
        const editScopeOk = await page.evaluate(() => /EditScope|锁定|已锁/.test(document.querySelector("#agent-rail")?.textContent || ""));
        assert(editScopeOk, "EditScope lock not reflected in #agent-rail after #sel-ai-edit");
        await page.evaluate(() => {
          document.querySelector(".chat-editscope-lock button")?.click();
          window.__actiscape?.select?.(null);
        });
        return { detail: `memChips ${beforeMem.chips}->${afterMem.chips}, skillStudio=34, EditScope ok` };
      },
    );

    // ==================== T1-R3: Global Button Audit, Sizing & Onboarding ====================
    await runCheck(
      { id: "T1-R3-02", tier: "T1", area: "R3", title: "Duplicate triggers removed (#ai-photoreal-btn, duplicate select) and #toggle-orbit/#toggle-quality removed from primary toolbar" },
      async () => {
        const audit = await page.evaluate(() => {
          const aiDup = document.querySelectorAll("#ai-photoreal-btn").length;
          const selectCount = document.querySelectorAll('[data-tool="select"]').length;
          const stageMore = document.querySelector("#stage-more");
          const orbitInMore = Boolean(stageMore?.querySelector("#toggle-orbit"));
          const qualityInMore = Boolean(stageMore?.querySelector("#toggle-quality"));
          const orbitInPrimary = Boolean(document.querySelector(".stage-actions > #toggle-orbit"));
          const qualityInPrimary = Boolean(document.querySelector(".stage-actions > #toggle-quality"));
          return { aiDup, selectCount, orbitInMore, qualityInMore, orbitInPrimary, qualityInPrimary };
        });
        assert(audit.aiDup === 0, `Duplicate #ai-photoreal-btn still present (${audit.aiDup})`);
        assert(audit.selectCount === 1, `Expected 1 [data-tool="select"], found ${audit.selectCount}`);
        assert(!audit.orbitInPrimary, "#toggle-orbit still present in primary .stage-actions", audit);
        assert(!audit.qualityInPrimary, "#toggle-quality still present in primary .stage-actions", audit);
        return { detail: `0 duplicates, orbit/quality removed from primary (inMore=${audit.orbitInMore}/${audit.qualityInMore})` };
      },
    );

    await runCheck(
      { id: "T1-R3-03", tier: "T1", area: "R3", title: "Button height audit (>=34px primary/CTA, >=28px view pills & memory chips, >=32px rail toggles)" },
      async () => {
        const report = await page.evaluate(() => {
          const vis = (el) => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
          };
          const bad = [];
          const checkList = (sel, minH, minW = 0) => {
            document.querySelectorAll(sel).forEach((el) => {
              if (!vis(el)) return;
              const r = el.getBoundingClientRect();
              if (r.height < minH - 0.5 || r.width < minW - 0.5) {
                bad.push({ sel, id: el.id || el.className, text: (el.textContent || "").trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height), minH });
              }
            });
          };
          checkList(".app-bar .bar-actions > button:not(.rail-toggle-btn), .app-bar .bar-actions > details > summary", 34);
          checkList(".stage-toolbar > button, .stage-toolbar .stage-actions > button, .stage-toolbar .stage-actions > details > summary", 34);
          checkList("#safety-twin-btn", 34);
          checkList(".stage-view button", 28);
          checkList(".rail-toggle-btn", 32, 32);
          checkList(".chat-mem-preset", 28);
          checkList("#twin-panel-host .st-btn", 34);
          return bad;
        });
        assert(report.length === 0, `${report.length} undersized button(s): ${JSON.stringify(report.slice(0, 5))}`, report);
        return { detail: "All audited buttons meet ergonomic size floors" };
      },
    );

    await runCheck(
      { id: "T1-R3-04", tier: "T1", area: "R3", title: "Zero button text clipping, 2-line wrapping, or pairwise bounding-box overlap in app-bar & stage-toolbar" },
      async () => {
        const geo = await page.evaluate(() => {
          const vis = (el) => {
            const det = el.closest("details");
            if (det && !det.open && el.tagName !== "SUMMARY") return false;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
          };
          const countTextLines = (el) => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            const tops = [];
            let n;
            while ((n = walker.nextNode())) {
              if (!n.nodeValue || !n.nodeValue.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(n);
              for (const lr of range.getClientRects()) {
                if (lr.width > 0.5 && lr.height > 0.5) tops.push(lr.top);
              }
            }
            tops.sort((a, b) => a - b);
            let bands = 0;
            let prevTop = -Infinity;
            for (const top of tops) {
              if (bands === 0 || top - prevTop > 6) {
                bands++;
                prevTop = top;
              }
            }
            return bands || 1;
          };
          const clipped = [];
          const wrapped = [];
          const overlaps = [];
          for (const containerSel of [".app-bar", ".stage-toolbar"]) {
            const els = Array.from(document.querySelectorAll(`${containerSel} button, ${containerSel} summary`)).filter(vis);
            for (const el of els) {
              const r = el.getBoundingClientRect();
              if (el.scrollWidth > el.clientWidth + 2) {
                clipped.push({ id: el.id, text: (el.textContent || "").trim(), sw: el.scrollWidth, cw: el.clientWidth });
              }
              const lines = countTextLines(el);
              if (lines > 1 || r.height > 46) {
                wrapped.push({ id: el.id, text: (el.textContent || "").trim(), lines, h: Math.round(r.height) });
              }
            }
            for (let i = 0; i < els.length; i++) {
              const a = els[i].getBoundingClientRect();
              for (let j = i + 1; j < els.length; j++) {
                const b = els[j].getBoundingClientRect();
                const hit = !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
                if (hit) {
                  overlaps.push({ a: els[i].id || els[i].textContent?.trim(), b: els[j].id || els[j].textContent?.trim() });
                }
              }
            }
          }
          return { clipped, wrapped, overlaps };
        });
        assert(geo.clipped.length === 0, `Clipped buttons: ${JSON.stringify(geo.clipped)}`, geo);
        assert(geo.wrapped.length === 0, `Multi-line wrapped toolbar buttons: ${JSON.stringify(geo.wrapped)}`, geo);
        assert(geo.overlaps.length === 0, `Overlapping buttons: ${JSON.stringify(geo.overlaps)}`, geo);
        return { detail: "0 clipped, 0 wrapped, 0 overlaps" };
      },
    );

    await runCheck(
      { id: "T1-R3-05", tier: "T1", area: "R3", title: "Dismissible 3-step plain-Chinese workflow guide strip and readable #guide-dialog" },
      async () => {
        const strip = await page.evaluate(() => {
          const stepRe = /(①.*②.*③|0?1\D+0?2\D+0?3|第一步.*第二步.*第三步)/;
          const isDismissBtn = (b) =>
            /×|✕|关闭|收起|知道了|隐藏|不再/.test(
              `${b.textContent || ""} ${b.getAttribute("aria-label") || ""} ${b.getAttribute("title") || ""}`,
            );
          const hasDismissBtn = (el) => Array.from(el.querySelectorAll("button")).some(isDismissBtn);
          const candidates = Array.from(document.querySelectorAll("#workbench *, .stage-shell *")).filter((el) => {
            if (el.closest("#guide-dialog") || el.closest("#empty-state") || el.closest(".air-backdrop")) return false;
            const t = (el.textContent || "").replace(/\s+/g, " ").trim();
            if (!stepRe.test(t) || t.length > 260) return false;
            const r = el.getBoundingClientRect();
            return r.width > 200 && r.height > 20 && r.height < 140;
          });
          const target = [...candidates].reverse().find((el) => hasDismissBtn(el)) || candidates[candidates.length - 1];
          if (!target) return { found: false };
          target.setAttribute("data-e2e-workflow-strip", "1");
          const dismissBtn = Array.from(target.querySelectorAll("button")).find(isDismissBtn);
          if (dismissBtn) dismissBtn.click();
          return { found: true, text: target.textContent?.trim().slice(0, 80), hadDismiss: Boolean(dismissBtn) };
        });
        assert(strip.found, "No visible 3-step workflow guide strip found on workspace");
        assert(strip.hadDismiss, "3-step workflow guide strip lacks a dismiss button");
        await sleep(200);
        const stillVisible = await page.evaluate(() => {
          const tagged = document.querySelector('[data-e2e-workflow-strip="1"]');
          if (!tagged) return false;
          const r = tagged.getBoundingClientRect();
          const cs = getComputedStyle(tagged);
          const vis = !tagged.hidden && cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 10;
          tagged.removeAttribute("data-e2e-workflow-strip");
          return vis;
        });
        assert(!stillVisible, "3-step workflow strip container did not hide after clicking dismiss");

        await page.click("#open-guide");
        await sleep(250);
        const gd = await page.evaluate(() => {
          const dlg = document.querySelector("#guide-dialog");
          const r = dlg?.getBoundingClientRect();
          return { open: Boolean(dlg?.open), w: r?.width || 0, textLen: (dlg?.textContent || "").trim().length };
        });
        await page.click("#close-guide");
        assert(gd.open && gd.w > 400 && gd.textLen > 80, "#guide-dialog failed to open cleanly", gd);
        return { detail: `strip dismissed ok, guideDialog width=${Math.round(gd.w)}px` };
      },
    );

    await runCheck(
      { id: "T1-R3-06", tier: "T1", area: "R3", title: ".chat-starter-deck auto-collapses when active project has content" },
      async () => {
        const deck = await page.evaluate(() => {
          const el = document.querySelector(".chat-starter-deck");
          return { exists: Boolean(el), open: Boolean(el?.open) };
        });
        assert(deck.exists, ".chat-starter-deck not found");
        assert(!deck.open, ".chat-starter-deck remained expanded on active project");
        return { detail: "collapsed=true" };
      },
    );

    // ==================== FULL MODE: TIERS 2, 3, 4 ====================
    if (OPTS.mode === "full") {
      await runCheck(
        { id: "T2-01", tier: "T2", area: "Boundary", title: "1280x800 vs 1440x900 layout invariants with both rails open & #selection-actions visible" },
        async () => {
          const p3bhk = await createTemplateProject("modern-3bhk-fullhome", "E2E-115㎡三室两厅");
          await page.goto(buildNavUrl(`/?project=${p3bhk.id}&view=3d&debug`), { waitUntil: "domcontentloaded" });
          await waitSceneReady(page);
          await page.evaluate(() => {
            document.getElementById("workbench")?.classList.remove("left-collapsed", "right-collapsed");
            const furn = window.__actiscape?.project?.plan?.furniture?.[0];
            if (furn) window.__actiscape.select({ id: furn.id, collection: "furniture" });
          });
          await page.click("#safety-twin-btn");
          await sleep(800);

          const checkViewport = async (w, h) => {
            await page.setViewport({ width: w, height: h });
            await page.evaluate(() => window.dispatchEvent(new Event("resize")));
            await sleep(450);
            return page.evaluate(() => {
              const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
              const cp = document.querySelector("#context-panel");
              const cpOverflow = cp ? cp.scrollWidth > cp.clientWidth + 1 : false;
              const sel = document.querySelector("#selection-actions");
              const selRect = sel && !sel.hidden ? sel.getBoundingClientRect() : null;
              const lrRect = document.querySelector("#agent-rail")?.getBoundingClientRect();
              const rrRect = cp?.getBoundingClientRect();
              const selOverlapRight = Boolean(selRect && rrRect && selRect.right > rrRect.left + 2);
              const selOverlapLeft = Boolean(selRect && lrRect && selRect.left < lrRect.right - 2);
              const selClipped = Boolean(selRect && (selRect.left < 0 || selRect.right > window.innerWidth + 1 || selRect.bottom > window.innerHeight + 1));

              const vis = (el) => {
                const det = el.closest("details");
                if (det && !det.open && el.tagName !== "SUMMARY") return false;
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
              };
              const barClipped = [];
              const barOverlaps = [];
              for (const containerSel of [".app-bar", ".stage-toolbar"]) {
                const els = Array.from(document.querySelectorAll(`${containerSel} button, ${containerSel} summary`)).filter(vis);
                for (const el of els) {
                  const r = el.getBoundingClientRect();
                  if (el.scrollWidth > el.clientWidth + 2 || r.right > window.innerWidth + 1) {
                    barClipped.push({ containerSel, id: el.id, text: (el.textContent || "").trim(), sw: el.scrollWidth, cw: el.clientWidth, right: Math.round(r.right) });
                  }
                }
                for (let i = 0; i < els.length; i++) {
                  const a = els[i].getBoundingClientRect();
                  for (let j = i + 1; j < els.length; j++) {
                    const b = els[j].getBoundingClientRect();
                    const hit = !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
                    if (hit) {
                      barOverlaps.push({ containerSel, a: els[i].id || els[i].textContent?.trim(), b: els[j].id || els[j].textContent?.trim() });
                    }
                  }
                }
              }
              return { w: window.innerWidth, h: window.innerHeight, docOverflow, cpOverflow, hasSel: Boolean(selRect), selOverlapRight, selOverlapLeft, selClipped, barClipped, barOverlaps };
            });
          };

          const r1440 = await checkViewport(1440, 900);
          const r1280 = await checkViewport(1280, 800);
          await shot(page, "08-t2-1280x800.png");
          await page.setViewport({ width: 1440, height: 900 });
          await sleep(250);

          for (const r of [r1440, r1280]) {
            assert(!r.docOverflow, `Horizontal page overflow at ${r.w}x${r.h}`, r);
            assert(!r.cpOverflow, `#context-panel overflow at ${r.w}x${r.h}`, r);
            assert(r.hasSel, `#selection-actions not visible at ${r.w}x${r.h}`, r);
            assert(!r.selOverlapLeft && !r.selOverlapRight && !r.selClipped, `#selection-actions collision/clipping at ${r.w}x${r.h}`, r);
            assert(r.barClipped.length === 0, `.app-bar/.stage-toolbar button clipping at ${r.w}x${r.h}: ${JSON.stringify(r.barClipped)}`, r);
            assert(r.barOverlaps.length === 0, `.app-bar/.stage-toolbar button overlap at ${r.w}x${r.h}: ${JSON.stringify(r.barOverlaps)}`, r);
          }
          return { detail: "1440x900 & 1280x800 zero overflow/collision" };
        },
      );

      await runCheck(
        { id: "T2-02", tier: "T2", area: "Boundary", title: "0-room empty project opens unified AI album with 1 card and updates pose on aim" },
        async () => {
          await ensureModalClosed(page);
          const pEmpty = await createEmptyProject("E2E-空白0房间项目");
          await page.goto(buildNavUrl(`/?project=${pEmpty.id}&view=2d&debug`), { waitUntil: "domcontentloaded" });
          await waitSceneReady(page);
          await page.evaluate(() => {
            (document.querySelector("#quick-catalog-btn") || document.querySelector("#open-catalog"))?.click();
          });
          await page.waitForFunction(() => {
            const d = document.querySelector("#catalog-drawer");
            return d && !d.hidden && document.querySelectorAll("#catalog [data-key]").length > 0;
          }, { timeout: 6000 });
          await sleep(200);
          await page.evaluate(() => {
            const firstDet = document.querySelector("#catalog details");
            if (firstDet && !firstDet.open) firstDet.open = true;
            const btn = document.querySelector("#catalog details[open] [data-key]") || document.querySelector("#catalog [data-key]");
            btn?.scrollIntoView({ block: "center" });
            btn?.click();
          });
          await sleep(450);
          await page.evaluate(() => document.querySelector("#close-catalog")?.click());
          await page.evaluate(() => document.querySelector('[data-view="3d"]')?.click());
          await sleep(500);
          await page.click("#topbar-ai-render");
          await page.waitForSelector(".air-modal", { timeout: 8000 });
          await sleep(300);

          const st = await page.evaluate(() => ({
            singleToggle: document.querySelectorAll('[data-air-studio="single"]').length,
            cards: document.querySelectorAll(".air-shot-card").length,
          }));
          assert(st.singleToggle === 0, "Single-view toggle found on 0-room project");
          assert(st.cards === 1, `Expected 1 fallback overview card on 0-room project, found ${st.cards}`);

          const clickAim = async () => page.evaluate(() => {
            const card = document.querySelector(".air-shot-card");
            const aimBtn = Array.from(card?.querySelectorAll("button") || []).find((b) => /调整机位|调角度|重取景/.test(b.textContent || ""));
            if (!aimBtn) return false;
            aimBtn.click();
            return true;
          });
          assert(await clickAim(), "No per-card aim button on 0-room fallback card");
          await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
          const p0 = await getCameraPose(page);
          await dragThreeCanvas(page, 0.2, -0.05);
          const p1 = await getCameraPose(page);
          assert(poseDist(p1, p0) > 0.2, `Camera did not move on 0-room project (p0=${JSON.stringify(p0)}, p1=${JSON.stringify(p1)})`);
          aiRenderCalls.length = 0;
          await page.click("#air-aim-capture");
          await sleep(600);
          assert(aiRenderCalls.length === 0, "Auto-render fired on 0-room aim confirm");
          const after = await page.evaluate(() => document.querySelector(".air-shot-card img")?.getAttribute("src") || "");
          assert(after.startsWith("data:image/"), "0-room card missing data:image/ preview");
          assert(await clickAim(), "Failed to re-enter aim on 0-room card");
          await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
          const p2 = await getCameraPose(page);
          await ensureModalClosed(page);
          assert(poseDist(p2, p1) < 0.05, `0-room card pose not restored (dist=${poseDist(p2, p1).toFixed(4)}m)`);
          return { detail: `1 unified card, pose restored (dist=${poseDist(p2, p1).toFixed(4)}m)` };
        },
      );

      await runCheck(
        { id: "T2-03", tier: "T2", area: "Boundary", title: "Rapid modal cycles & re-aiming rendered card clears stale render" },
        async () => {
          await page.goto(buildNavUrl(`/?project=${pSuite.id}&view=3d&debug`), { waitUntil: "domcontentloaded" });
          await waitSceneReady(page);

          await ensureModalClosed(page);
          for (let i = 0; i < 3; i++) {
            await page.click("#topbar-ai-render");
            await sleep(180);
            await page.evaluate(() => document.querySelector("#air-close")?.click());
            await sleep(120);
            await page.click("#scene-gallery-btn");
            await sleep(180);
            await page.evaluate(() => document.querySelector(".sg-close")?.click());
            await sleep(120);
            await page.click("#open-skill-studio");
            await sleep(250);
            await page.evaluate(() => document.querySelector("#ss-close")?.click());
            await sleep(120);
          }
          const dupCount = await page.evaluate(() => ({
            air: document.querySelectorAll(".air-backdrop").length,
            sg: document.querySelectorAll(".sg-backdrop").length,
            ss: document.querySelectorAll("#skill-studio-backdrop").length,
          }));
          assert(dupCount.air === 1 && dupCount.sg === 1 && dupCount.ss === 1, "Duplicate modal DOMs detected", dupCount);

          await page.click("#topbar-ai-render");
          await page.waitForSelector(".air-shot-card", { timeout: 8000 });
          await page.evaluate(() => {
            const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
            card?.querySelector("[data-air-one]")?.click();
          });
          const waitDone = OPTS.liveAi ? 90000 : 10000;
          await page.waitForFunction(
            () => {
              const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
              return card?.classList.contains("is-done");
            },
            { timeout: waitDone },
          );
          const renderedSrc = await page.evaluate(() => {
            const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
            return card?.querySelector("img")?.getAttribute("src") || "";
          });
          const reaimed = await page.evaluate(() => {
            const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
            const btn = Array.from(card?.querySelectorAll("button") || []).find((b) => /调整机位|调角度|重取景/.test(b.textContent || ""));
            btn?.click();
            return Boolean(btn);
          });
          assert(reaimed, "Missing aim button on rendered card");
          await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
          await dragThreeCanvas(page, -0.15, 0.06);
          await page.click("#air-aim-capture");
          await sleep(500);

          const afterReaim = await page.evaluate(() => {
            const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
            return {
              isDone: Boolean(card?.classList.contains("is-done")),
              src: card?.querySelector("img")?.getAttribute("src") || "",
            };
          });
          await ensureModalClosed(page);
          assert(!afterReaim.isDone, "Card remained status=done after re-aiming");
          assert(afterReaim.src.startsWith("data:image/") && afterReaim.src !== renderedSrc, "Stale AI render URL not cleared on re-aim", { renderedSrc, afterReaim });
          return { detail: "3 rapid cycles clean; stale render cleared to 3D preview" };
        },
      );

      await runCheck(
        { id: "T2-04", tier: "T2", area: "Boundary", title: "Multi-layer 3D toggles, eyelevel room-label suppression, and Twin tab hide/restore" },
        async () => {
          await ensureModalClosed(page);
          await page.click("#safety-twin-btn");
          await sleep(800);
          const onTwin = await inspectSafetyScene(page);
          assert(onTwin.overlayGroupVisible, "Safety overlay not visible in Twin tab");

          const countRoomLabelSprites = () => page.evaluate(() => {
            const tv = window.__actiscape?.three;
            if (!tv?.scene) return -1;
            let count = 0;
            tv.scene.traverse((o) => {
              if (
                o.isSprite &&
                !o.userData?.isSafetyBadge &&
                !o.userData?.isEveningGlowHalo &&
                (o.userData?.isRoomLabel || o.renderOrder === 20) &&
                o.visible
              ) {
                let p = o.parent;
                let vis = true;
                while (p) { if (!p.visible) vis = false; p = p.parent; }
                if (vis) count++;
              }
            });
            return count;
          });

          const birdseyeLabels = await countRoomLabelSprites();
          assert(birdseyeLabels >= 2, `Expected >=2 room-label sprites in birdseye mode, got ${birdseyeLabels}`);

          await page.click("#toggle-camera-preset");
          await sleep(400);
          const eyeLabelsVisible = await countRoomLabelSprites();
          await page.click("#toggle-camera-preset");
          await sleep(300);

          // Ensure full-overlay mode is active if a toggle button like "显示全部标注" exists and is currently inactive
          const enabledFullOverlay = await page.evaluate(() => {
            const showAll = Array.from(document.querySelectorAll("#twin-panel-host button, #twin-panel-host label")).find((el) => {
              if (el.offsetParent === null) return false;
              return /显示全部标注|全部标注|显示浮标|全部浮标/.test(el.textContent || "");
            });
            if (!showAll) return false;
            const inp = showAll.tagName === "LABEL" ? showAll.querySelector("input[type='checkbox']") : null;
            const isActive = inp
              ? inp.checked
              : showAll.classList.contains("active") || showAll.getAttribute("aria-pressed") === "true" || showAll.dataset.active === "true";
            if (!isActive) {
              showAll.setAttribute("data-e2e-full-overlay-prep", "1");
              showAll.click();
              return true;
            }
            return false;
          });
          if (enabledFullOverlay) await sleep(300);

          // Test individual 3D safety layer toggles (radar, wheelchair, seismic)
          const layerResults = [];
          const layerSpecs = [
            { layer: "radar", textRe: "雷达|60GHz|radar" },
            { layer: "wheelchair", textRe: "轮椅|wheelchair" },
            { layer: "seismic", textRe: "地震|倾覆|墙锚|seismic" },
          ];
          for (const spec of layerSpecs) {
            const ctrlInfo = await page.evaluate(({ layer, textRe }) => {
              const host = document.querySelector("#twin-panel-host");
              if (!host) return { found: false };
              const re = new RegExp(textRe, "i");
              let el = host.querySelector(`[data-layer="${layer}"]`);
              if (!el) {
                el = Array.from(host.querySelectorAll("button, input[type='checkbox']")).find((cand) => {
                  const lbl = cand.closest("label")?.textContent || cand.textContent || "";
                  return re.test(lbl);
                });
              }
              if (!el) return { found: false };
              el.setAttribute("data-e2e-layer-ctrl", layer);
              const inp = el.tagName === "INPUT" ? el : el.querySelector("input[type='checkbox']");
              const isActive = inp
                ? inp.checked
                : el.classList.contains("active") || el.getAttribute("aria-pressed") === "true" || el.dataset.active === "true";
              if (!isActive) {
                el.click();
              }
              return { found: true, wasInitiallyActive: isActive };
            }, spec);
            assert(ctrlInfo.found, `Layer toggle control for "${spec.layer}" not found in #twin-panel-host`);
            if (!ctrlInfo.wasInitiallyActive) await sleep(250);
            const beforeLayer = await inspectSafetyScene(page);
            await page.evaluate((layer) => {
              const el = document.querySelector(`[data-e2e-layer-ctrl="${layer}"]`);
              if (el) el.click();
            }, spec.layer);
            await sleep(250);
            const afterOff = await inspectSafetyScene(page);
            await page.evaluate((layer) => {
              const el = document.querySelector(`[data-e2e-layer-ctrl="${layer}"]`);
              if (el) el.click();
            }, spec.layer);
            await sleep(250);
            const afterOn = await inspectSafetyScene(page);
            if (!ctrlInfo.wasInitiallyActive) {
              await page.evaluate((layer) => {
                const el = document.querySelector(`[data-e2e-layer-ctrl="${layer}"]`);
                if (el) el.click();
              }, spec.layer);
              await sleep(200);
            }
            await page.evaluate((layer) => {
              document.querySelector(`[data-e2e-layer-ctrl="${layer}"]`)?.removeAttribute("data-e2e-layer-ctrl");
            }, spec.layer);
            assert(
              afterOff.overlayMeshCount < beforeLayer.overlayMeshCount,
              `Toggling off layer "${spec.layer}" did not reduce 3D overlay meshes (${beforeLayer.overlayMeshCount} -> ${afterOff.overlayMeshCount})`,
              { layer: spec.layer, wasInitiallyActive: ctrlInfo.wasInitiallyActive, beforeLayer, afterOff },
            );
            assert(
              afterOn.overlayMeshCount === beforeLayer.overlayMeshCount,
              `Restoring layer "${spec.layer}" did not restore 3D overlay meshes (${beforeLayer.overlayMeshCount} vs ${afterOn.overlayMeshCount})`,
              { layer: spec.layer, wasInitiallyActive: ctrlInfo.wasInitiallyActive, beforeLayer, afterOn },
            );
            layerResults.push(`${spec.layer}(init=${ctrlInfo.wasInitiallyActive ? "on" : "off"}):${beforeLayer.overlayMeshCount}->${afterOff.overlayMeshCount}->${afterOn.overlayMeshCount}`);
          }
          if (enabledFullOverlay) {
            await page.evaluate(() => {
              document.querySelectorAll("[data-e2e-full-overlay-prep]").forEach((el) => el.removeAttribute("data-e2e-full-overlay-prep"));
            });
          }

          await page.click('[data-panel="overview"]');
          await sleep(300);
          const offTwin = await inspectSafetyScene(page);
          await page.click('[data-panel="twin"]');
          await sleep(500);
          const backTwin = await inspectSafetyScene(page);

          assert(eyeLabelsVisible === 0, `Expected 0 visible room-label sprites in eyelevel mode, got ${eyeLabelsVisible}`);
          assert(!offTwin.overlayGroupVisible, "Safety overlay remained visible when switching off Twin tab");
          assert(backTwin.overlayGroupVisible, "Safety overlay did not restore when returning to Twin tab");
          return { detail: `birdseyeLabels=${birdseyeLabels}->eyelevelLabels=0, layers=[${layerResults.join(", ")}], overlay hide/restore ok` };
        },
      );

      await runCheck(
        { id: "T2-05", tier: "T2", area: "Boundary", title: "Landing #landing-compare-stage slider & #empty-example gallery tabs" },
        async () => {
          await page.goto(buildNavUrl("/"), { waitUntil: "domcontentloaded" });
          await sleep(900);
          const cmp = await page.$("#landing-compare-stage");
          assert(cmp, "#landing-compare-stage missing on landing");
          const box = await cmp.boundingBox();
          await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 6 });
          await page.mouse.up();
          await sleep(200);
          const splitVal = await page.evaluate(() => document.querySelector("#landing-compare-stage")?.style.getPropertyValue("--split") || "");

          await page.click("#empty-example");
          await page.waitForSelector(".sg-modal", { timeout: 6000 });
          const tabCount = await page.evaluate(() => document.querySelectorAll(".sg-tab[data-tier]").length);
          const cardCountAll = await page.evaluate(() => document.querySelectorAll(".sg-card").length);
          await page.click('.sg-tab[data-tier="safety_lab"]');
          await sleep(200);
          const cardCountFiltered = await page.evaluate(() => document.querySelectorAll(".sg-card").length);
          await page.click(".sg-close");

          assert(splitVal.length > 0, "Landing compare slider --split did not update");
          assert(tabCount >= 4 && cardCountAll >= 14 && cardCountFiltered > 0 && cardCountFiltered < cardCountAll, "Gallery tabs/filtering anomaly", { tabCount, cardCountAll, cardCountFiltered });
          return { detail: `split="${splitVal}", gallery ${cardCountAll} -> ${cardCountFiltered}` };
        },
      );

      await runCheck(
        { id: "T3-01", tier: "T3", area: "CrossFeature", title: "Gallery -> EditScope -> AI Studio aim -> Safety auto-repair + A2A quote -> save integrity" },
        async () => {
          await page.goto(buildNavUrl("/?debug"), { waitUntil: "domcontentloaded" });
          await sleep(900);
          await page.click("#scene-gallery-btn");
          await page.waitForSelector('[data-tpl-id="elderly-care-hazard"]', { timeout: 8000 });
          await page.click('[data-tpl-id="elderly-care-hazard"]');
          await waitSceneReady(page);
          await page.click('[data-view="3d"]');
          await sleep(500);

          await page.evaluate(() => {
            const furn = window.__actiscape?.project?.plan?.furniture?.[0];
            if (furn) window.__actiscape.select({ id: furn.id, collection: "furniture" });
          });
          await page.waitForSelector("#sel-ai-edit:not([hidden])", { timeout: 5000 });
          await page.click("#sel-ai-edit");
          await sleep(250);
          const editScopeOk = await page.evaluate(() => /EditScope|锁定|已锁/.test(document.querySelector("#agent-rail")?.textContent || ""));
          assert(editScopeOk, "EditScope lock not reflected in #agent-rail after #sel-ai-edit");

          await page.click("#topbar-ai-render");
          await page.waitForSelector(".air-shot-card", { timeout: 8000 });
          const aimEntered = await page.evaluate(() => {
            const card = document.querySelectorAll(".air-shot-card")[1] || document.querySelector(".air-shot-card");
            const btn = Array.from(card?.querySelectorAll("button") || []).find((b) => /调整机位|调角度|重取景/.test(b.textContent || ""));
            btn?.click();
            return Boolean(btn);
          });
          assert(aimEntered, "Missing per-card aim button in T3-01");
          await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
          await dragThreeCanvas(page, 0.14, -0.05);
          aiRenderCalls.length = 0;
          await page.click("#air-aim-capture");
          await sleep(500);
          assert(aiRenderCalls.length === 0, "Auto-render fired in T3-01");
          await ensureModalClosed(page);

          await page.click("#safety-twin-btn");
          await sleep(900);
          await page.click("#st-ask-agent");
          await page.waitForFunction(
            () => {
              const d = document.querySelector("#st-delta-card");
              return d && !d.hidden;
            },
            { timeout: 20000 },
          );
          await page.click("#st-gen-quote");
          await page.waitForFunction(
            () => {
              const p = document.querySelector("#st-quote-panel");
              return p && !p.hidden && p.querySelectorAll(".st-quote-item").length > 0;
            },
            { timeout: 35000 },
          );
          await shot(page, "09-t3-01-chain.png");

          const saveState = await page.evaluate(() => document.querySelector("#save-state")?.textContent?.trim() || "");
          assert(/^(已保存|已保存到项目服务)$/.test(saveState), `Unexpected final #save-state: "${saveState}"`);
          return { detail: `EditScope + aim + auto-repair + A2A quote -> "${saveState}"` };
        },
      );

      await runCheck(
        { id: "T3-02", tier: "T3", area: "CrossFeature", title: "Family memory chip + Skill Studio tabs + structure wall tool + .export-actions & #stage-more viewport bounds" },
        async () => {
          const p3bhk = await createTemplateProject("modern-3bhk-fullhome", "E2E-全屋联动测试");
          await page.goto(buildNavUrl(`/?project=${p3bhk.id}&view=3d&debug`), { waitUntil: "domcontentloaded" });
          await waitSceneReady(page);

          const beforeMem = await page.evaluate(() => ({
            chips: document.querySelectorAll(".chat-mem-chip").length,
            presets: document.querySelectorAll(".chat-mem-preset").length,
          }));
          await page.click(".chat-mem-preset");
          await page.waitForFunction(
            (prev) =>
              document.querySelectorAll(".chat-mem-chip").length > prev.chips ||
              document.querySelectorAll(".chat-mem-preset").length < prev.presets,
            { timeout: 5000 },
            beforeMem,
          );
          const afterMem = await page.evaluate(() => ({
            chips: document.querySelectorAll(".chat-mem-chip").length,
            presets: document.querySelectorAll(".chat-mem-preset").length,
          }));
          assert(
            afterMem.chips > beforeMem.chips || afterMem.presets < beforeMem.presets,
            "Memory chip/preset DOM did not update after clicking .chat-mem-preset",
            { beforeMem, afterMem },
          );

          await ensureModalClosed(page);
          await page.click("#open-skill-studio");
          await page.waitForFunction(() => {
            const bd = document.querySelector("#skill-studio-backdrop");
            return bd && !bd.hidden && /42/.test(bd.textContent || "");
          }, { timeout: 6000 });
          await sleep(250);
          for (const tab of ["all", "style", "harmony_safety", "multifloor_layout", "industry", "multimodal_deliver"]) {
            await page.evaluate((t) => document.querySelector(`[data-ss-tab="${t}"]`)?.click(), tab);
            await sleep(120);
          }
          await page.evaluate(() => document.querySelector("#ss-close")?.click());
          await sleep(200);

          // Exercise #quick-structure-btn or #open-structure and verify [data-tool="wall"] becomes visible
          const structMethod = await page.evaluate(() => {
            const q = document.querySelector("#quick-structure-btn");
            if (q && q.offsetParent !== null) {
              q.click();
              return "quick-structure-btn";
            }
            const more = document.querySelector(".more-actions summary");
            more?.click();
            const os = document.querySelector("#open-structure");
            if (os) {
              os.click();
              return "open-structure";
            }
            return null;
          });
          assert(structMethod, "Neither #quick-structure-btn nor #open-structure found");
          await page.waitForFunction(() => {
            const w = document.querySelector('[data-tool="wall"]');
            if (!w) return false;
            const r = w.getBoundingClientRect();
            return w.offsetParent !== null && r.width > 0 && r.height > 0;
          }, { timeout: 5000 });
          await page.evaluate((m) => {
            if (m === "quick-structure-btn") document.querySelector("#quick-structure-btn")?.click();
            else {
              document.querySelector(".more-actions summary")?.click();
              document.querySelector("#open-structure")?.click();
            }
          }, structMethod);
          await sleep(200);

          await page.click(".export-actions summary");
          await sleep(150);
          const expBounds = await page.evaluate(() =>
            ["#export-image", "#export-pdf", "#export-project"].map((sel) => {
              const r = document.querySelector(sel)?.getBoundingClientRect();
              return { sel, ok: Boolean(r && r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth) };
            }),
          );
          await page.click(".export-actions summary");

          await page.click("#stage-more summary");
          await sleep(150);
          const moreBounds = await page.evaluate(() =>
            Array.from(document.querySelectorAll("#stage-more .stage-more-menu button, #stage-more button"))
              .filter((el) => getComputedStyle(el).display !== "none" && !el.hidden)
              .map((el) => {
                const r = el.getBoundingClientRect();
                return {
                  id: el.id || el.textContent?.trim(),
                  ok: Boolean(r && r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth),
                };
              }),
          );
          await page.click("#stage-more summary");

          assert(expBounds.every((x) => x.ok), "Export menu item out of bounds", expBounds);
          assert(moreBounds.length >= 1 && moreBounds.every((x) => x.ok), "#stage-more visible buttons missing or out of bounds", moreBounds);
          return { detail: `memChips=${afterMem.chips}, 5 skill tabs, ${structMethod}->wall visible, ${moreBounds.length} stage-more items ok` };
        },
      );

      await runCheck(
        { id: "T4-01", tier: "T4", area: "Scenario", title: "Everyday novice flow: new space -> catalog add -> 3D rotate -> AI aim -> manual render" },
        async () => {
          await page.goto(buildNavUrl("/?debug"), { waitUntil: "domcontentloaded" });
          await sleep(900);
          await page.evaluate(() => {
            const np = document.querySelector("#new-project");
            const ep = document.querySelector("#empty-prompt");
            const vis = (el) => el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 0;
            if (vis(np)) np.click();
            else if (vis(ep)) ep.click();
          });
          await waitSceneReady(page);

          await page.evaluate(() => {
            (document.querySelector("#quick-catalog-btn") || document.querySelector("#open-catalog"))?.click();
          });
          await page.waitForFunction(() => {
            const d = document.querySelector("#catalog-drawer");
            return d && !d.hidden && document.querySelectorAll("#catalog [data-key]").length > 0;
          }, { timeout: 6000 });
          await sleep(250);
          const added = await page.evaluate(() => {
            const firstDet = document.querySelector("#catalog details");
            if (firstDet && !firstDet.open) firstDet.open = true;
            const btn = document.querySelector("#catalog details[open] [data-key]") || document.querySelector("#catalog [data-key]");
            if (!btn) return false;
            btn.scrollIntoView({ block: "center" });
            btn.click();
            return true;
          });
          assert(added, "No catalog item button clickable in #catalog");
          await sleep(500);
          await page.evaluate(() => document.querySelector("#close-catalog")?.click());
          await sleep(250);

          await page.click('[data-view="3d"]');
          await sleep(500);
          await page.evaluate(() => {
            const furn = window.__actiscape?.project?.plan?.furniture?.[0];
            if (furn) window.__actiscape.select({ id: furn.id, collection: "furniture" });
          });
          await page.waitForSelector("#sel-rot-90:not([hidden])", { timeout: 5000 });
          await page.click("#sel-rot-90");
          await sleep(400);

          await page.click("#topbar-ai-render");
          await page.waitForSelector(".air-shot-card", { timeout: 8000 });
          await page.evaluate(() => {
            const card = document.querySelector(".air-shot-card");
            const btn = Array.from(card?.querySelectorAll("button") || []).find((b) => /调整机位|调角度|重取景/.test(b.textContent || ""));
            btn?.click();
          });
          await page.waitForFunction(() => !document.querySelector("#air-aim-pill")?.hidden, { timeout: 5000 });
          await dragThreeCanvas(page, 0.15, -0.05);
          aiRenderCalls.length = 0;
          await page.click("#air-aim-capture");
          await sleep(500);
          assert(aiRenderCalls.length === 0, "Auto-render fired during novice flow");

          await page.evaluate(() => document.querySelector("#air-generate")?.click());
          const waitDone = OPTS.liveAi ? 90000 : 10000;
          const deadline = Date.now() + waitDone;
          while (Date.now() < deadline) {
            if (aiRenderCalls.length >= 1) break;
            await sleep(200);
          }
          assert(aiRenderCalls.length >= 1, "Manual render did not trigger in novice flow");
          await sleep(500);
          await shot(page, "10-t4-01-novice.png");
          await ensureModalClosed(page);
          return { detail: "novice flow completed end-to-end" };
        },
      );

      await runCheck(
        { id: "T4-02", tier: "T4", area: "Scenario", title: "Huawei ICT Judge 1-minute 3-act demo flow (<60s)" },
        async () => {
          const tStart = Date.now();
          await page.goto(buildNavUrl(`/?project=${pSuite.id}&view=3d&debug`), { waitUntil: "domcontentloaded" });
          await waitSceneReady(page);
          const sClick = async (sel) => {
            await page.waitForSelector(sel, { timeout: 8000 });
            await page.evaluate((q) => {
              const el = document.querySelector(q);
              if (!el) throw new Error("Missing " + q);
              el.scrollIntoView({ block: "center" });
              el.click();
            }, sel);
          };
          await sClick("#safety-twin-btn");
          await sleep(700);

          await sClick('[data-preset="elderly-care-hazard"]');
          await sleep(1600);

          await sClick('[data-preset="seismic-bedroom-hazard"]');
          await sleep(1600);
          await sClick('.st-int-btn[data-intensity="8"]');
          await sClick("#st-run-quake");
          await sleep(1700);
          await sClick("#st-reset-quake");
          await sleep(300);
          await sClick("#st-anchor-all");
          await sleep(900);
          const afterAnchor = await inspectSafetyScene(page);
          assert(afterAnchor.anchoredBlueBadges === 0, `Judge Act 2 still spawned ${afterAnchor.anchoredBlueBadges} 已锚固 floating badges`, afterAnchor);

          await sClick('[data-preset="elderly-master-suite"]');
          await sleep(1600);
          await sClick("#st-night-linkage");
          await sleep(700);
          await sClick("#st-gen-quote");
          await page.waitForFunction(
            () => {
              const p = document.querySelector("#st-quote-panel");
              return p && !p.hidden && p.querySelectorAll(".st-quote-item").length > 0;
            },
            { timeout: 35000 },
          );
          await shot(page, "11-t4-02-judge.png");

          await page.click("#open-skill-studio");
          await page.waitForFunction(() => {
            const bd = document.querySelector("#skill-studio-backdrop");
            return bd && !bd.hidden && /42/.test(bd.textContent || "");
          }, { timeout: 6000 });
          await sleep(250);
          await page.evaluate(() => document.querySelector("#ss-close")?.click());

          const elapsed = Date.now() - tStart;
          assert(elapsed < 60000, `Judge demo exceeded 60s budget (${elapsed}ms)`);
          return { detail: `completed in ${(elapsed / 1000).toFixed(1)}s (<60s)` };
        },
      );
    }
  } catch (err) {
    fatalError = err?.stack || err?.message || String(err);
    console.error("Fatal E2E runner error:", err);
  } finally {
    for (const pid of createdProjectIds) {
      try {
        const cur = await apiGet(`/projects/${pid}`);
        const name = cur.json?.plan?.name || pid;
        if (cur.ok && cur.json && !String(name).startsWith("Evaluation only:")) {
          await apiPost(`/projects/${pid}/commands`, {
            operationId: `cleanup-${Date.now()}-${Math.random()}`,
            baseRevision: cur.json.revision,
            summary: "Cleanup E2E eval project",
            commands: [{ type: "project", patch: { name: `Evaluation only: ${name}` } }],
          });
        }
      } catch {}
    }
    if (browser) {
      try { await browser.close(); } catch {}
    }

    const passedCount = results.filter((r) => r.status === "PASS").length;
    const failedCount = results.filter((r) => r.status === "FAIL").length;
    const report = {
      timestamp: new Date().toISOString(),
      baseUrl: OPTS.baseUrl,
      mode: OPTS.mode,
      liveAi: OPTS.liveAi,
      outDir: OPTS.outDir,
      workspaceId: WS_ID,
      gpu,
      fatalError,
      summary: {
        total: results.length,
        passed: passedCount,
        failed: failedCount,
        fatalError: Boolean(fatalError),
        consoleErrorCount: consoleErrors.length,
        pageErrorCount: pageErrors.length,
        server5xxCount: server5xx.length,
      },
      checks: results,
      consoleErrors,
      pageErrors,
      server5xx,
      createdProjectIds: Array.from(createdProjectIds),
    };
    const reportPath = path.join(OPTS.outDir, "report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\nReport written to ${reportPath}`);
    console.log(`Summary: ${passedCount}/${results.length} PASS, ${failedCount} FAIL, fatalError=${Boolean(fatalError)}, consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}, server5xx=${server5xx.length}`);

    const cleanExit = !fatalError && failedCount === 0 && consoleErrors.length === 0 && pageErrors.length === 0;
    process.exitCode = cleanExit ? 0 : 1;
  }
}

main();
