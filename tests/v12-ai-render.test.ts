import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../apps/service/src/app.js";
import { buildGeometryLockedRenderPrompt, AI_RENDER_STYLE_PRESETS, AI_RENDER_LIGHTING_MOODS } from "../apps/service/src/ai-render-provider.js";

test("V12 Sprint 2: geometry-locked photoreal prompt embeds room/furniture/safety invariants", () => {
  const prompt = buildGeometryLockedRenderPrompt({
    plan: {
      name: "适老测试间",
      height: 2800,
      nodes: [],
      walls: [],
      openings: [],
      rooms: [{ id: "r1", name: "主卧康养区", x: 1000, y: 1000 }],
      furniture: [{ id: "f1", name: "适老护理双人床", key: "bed", type: "bed", x: 1000, y: 1000, w: 1800, d: 2000, h: 900, rot: 0 }],
      source: { kind: "safety-profile", safetyProfile: { enabled: true } },
    } as any,
    stylePreset: AI_RENDER_STYLE_PRESETS[5],
    lightingMood: AI_RENDER_LIGHTING_MOODS[2],
    extraPrompt: "窗外增加柔光树影",
  });
  assert.match(prompt, /100%严格保持/);
  assert.match(prompt, /主卧康养区/);
  assert.match(prompt, /适老护理双人床/);
  assert.match(prompt, /无障碍宽通道/);
  assert.match(prompt, /窗外增加柔光树影/);
});

test("V12 Sprint 2: /api/projects/:id/ai-render caches locally, serves permanent images, and works on public projects", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "actiscape-airender-"));
  let providerCalls = 0;
  const fakePng = Buffer.alloc(600, 0x89);
  fakePng[0] = 0x89; fakePng[1] = 0x50; fakePng[2] = 0x4e; fakePng[3] = 0x47;
  const paddedSnap = "data:image/png;base64," + fakePng.toString("base64");

  const { app } = await createApp({
    dataDir: tmpDir,
    customAiRenderer: async () => {
      providerCalls++;
      return { imageBuffer: fakePng, provider: "mock-test", model: "qwen-image-2.0-mock" };
    },
  } as any);

  try {
    const createRes = await app.inject({ method: "POST", url: "/api/projects", payload: {} });
    assert.equal(createRes.statusCode, 201);
    const proj = createRes.json();

    const presetRes = await app.inject({ method: "GET", url: "/api/ai-render/presets" });
    assert.equal(presetRes.statusCode, 200);
    assert.equal(presetRes.json().presets.length, 6);

    const r1 = await app.inject({
      method: "POST",
      url: `/api/projects/${proj.id}/ai-render`,
      payload: { snapshotDataUrl: paddedSnap, stylePreset: "cream_french", lightingMood: "daylight" },
    });
    assert.equal(r1.statusCode, 200, r1.body);
    const body1 = r1.json();
    assert.equal(providerCalls, 1);
    assert.equal(body1.render.cached, false);
    assert.match(body1.render.afterUrl, /^\/api\/ai-renders\//);

    const r2 = await app.inject({
      method: "POST",
      url: `/api/projects/${proj.id}/ai-render`,
      payload: { snapshotDataUrl: paddedSnap, stylePreset: "cream_french", lightingMood: "daylight" },
    });
    assert.equal(r2.statusCode, 200);
    assert.equal(providerCalls, 1);
    assert.equal(r2.json().render.cached, true);

    const imgRes = await app.inject({ method: "GET", url: body1.render.afterUrl });
    assert.equal(imgRes.statusCode, 200);
    assert.equal(imgRes.headers["content-type"], "image/png");
    assert.equal(imgRes.rawPayload.length, fakePng.length);

    const listRes = await app.inject({ method: "GET", url: `/api/projects/${proj.id}/ai-renders` });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.json().renders.length, 1);
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
