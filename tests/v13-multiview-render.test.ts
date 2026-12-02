import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../apps/service/src/app.js";
import {
  AI_RENDER_LIGHTING_MOODS,
  AI_RENDER_STYLE_PRESETS,
  buildGeometryLockedRenderPrompt,
} from "../apps/service/src/ai-render-provider.js";

const FAKE_IMG_BUF = Buffer.alloc(400, 0x89);
const TINY_PNG_DATAURL = `data:image/png;base64,${FAKE_IMG_BUF.toString("base64")}`;

test("V13 Module 2: dual-camera prompt strictly separates overview_dollhouse vs room_interior", () => {
  const plan: any = {
    rooms: [{ name: "客餐厅" }, { name: "主卧室" }, { name: "厨房" }],
    furniture: [{ name: "三人沙发" }, { name: "双人床" }, { name: "冰箱" }],
    source: { safetyProfile: { enabled: true } },
  };
  const preset = AI_RENDER_STYLE_PRESETS.find((p) => p.id === "chinese_zen")!;
  const mood = AI_RENDER_LIGHTING_MOODS.find((m) => m.id === "warm_evening")!;

  const overviewPrompt = buildGeometryLockedRenderPrompt({
    plan,
    stylePreset: preset,
    lightingMood: mood,
    cameraMode: "overview_dollhouse",
  });
  assert.match(overviewPrompt, /无天花板的 3D 全屋俯视剖切建筑模型/);
  assert.match(overviewPrompt, /严格禁止将机位改为室内平视人眼视角/);
  assert.match(overviewPrompt, /严格禁止添加天花板封顶/);
  assert.doesNotMatch(overviewPrompt, /窗外微暮蓝调/);

  const roomPrompt = buildGeometryLockedRenderPrompt({
    plan,
    stylePreset: preset,
    lightingMood: mood,
    cameraMode: "room_interior",
    roomName: "主卧室",
    roomFurnitureNames: ["双人床", "实木衣柜"],
  });
  assert.match(roomPrompt, /「主卧室」内部 1\.45 米真实人眼平视室内透视图/);
  assert.match(roomPrompt, /双人床、实木衣柜/);
  assert.doesNotMatch(roomPrompt, /三人沙发/);
});

test("V13 Module 2: /ai-render isolates cache keys by cameraMode and roomId for multi-room albums", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "actiscape-v13-render-"));
  let calls = 0;
  const fakeBuf = Buffer.from(TINY_PNG_DATAURL.split(",")[1], "base64");
  const { app } = await createApp({
    dataDir: dir,
    customAiRenderer: async () => {
      calls++;
      return { imageBuffer: fakeBuf, provider: "test-mock", model: "qwen-image-2.0" };
    },
  } as any);
  try {
    const createRes = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "V13 Multi-Room" } });
    const pid = createRes.json().id;

    // Shot 0: overview_dollhouse
    const r0 = await app.inject({
      method: "POST",
      url: `/api/projects/${pid}/ai-render`,
      payload: {
        snapshotDataUrl: TINY_PNG_DATAURL,
        stylePreset: "chinese_zen",
        lightingMood: "warm_evening",
        cameraMode: "overview_dollhouse",
        shotLabel: "全屋鸟瞰剖切总览",
      },
    });
    assert.equal(r0.statusCode, 200);
    assert.equal(r0.json().render.cameraMode, "overview_dollhouse");
    assert.equal(calls, 1);

    // Shot 1: room_interior for living room (even with identical snapshot bytes, MUST NOT collide with overview cache!)
    const r1 = await app.inject({
      method: "POST",
      url: `/api/projects/${pid}/ai-render`,
      payload: {
        snapshotDataUrl: TINY_PNG_DATAURL,
        stylePreset: "chinese_zen",
        lightingMood: "warm_evening",
        cameraMode: "room_interior",
        roomId: "living-1",
        roomName: "客餐厅",
        shotLabel: "客餐厅 · 室内实景视角",
        roomFurnitureNames: ["三人沙发", "胡桃木茶几"],
      },
    });
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.json().render.cameraMode, "room_interior");
    assert.equal(r1.json().render.roomId, "living-1");
    assert.equal(calls, 2);

    // Shot 1 replay -> cache hit!
    const r1Replay = await app.inject({
      method: "POST",
      url: `/api/projects/${pid}/ai-render`,
      payload: {
        snapshotDataUrl: TINY_PNG_DATAURL,
        stylePreset: "chinese_zen",
        lightingMood: "warm_evening",
        cameraMode: "room_interior",
        roomId: "living-1",
        roomName: "客餐厅",
      },
    });
    assert.equal(r1Replay.statusCode, 200);
    assert.equal(r1Replay.json().render.cached, true);
    assert.equal(calls, 2);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
