#!/usr/bin/env node
/**
 * Exp D (V23): Expanded Real DeepSeek Controlled Local Edit Benchmark
 *   - Part D1 (N=18): Clean valid multi-room local edits (9 explicit selectedIds + 9 NL scoped)
 *   - Part D2 (N=6):  Ambiguous / Physically Illegal Adversarial edits (measuring honest refusal/clarification + 0 corruption)
 *   - Part D3 (N=10 pairs): EditScope ON (ActiScape fenced authorization) vs EditScope OFF (Direct LLM full-room re-emission)
 *     ablation measuring exact non-target furniture drift rate & mean mm displacement!
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { performance } from "node:perf_hooks";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const OUT_DIR = path.join(REPO_ROOT, "test-results", "eval-v23");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Load .env for ACTISCAPE_TOOL_TOKEN and DeepSeek credentials (used for EditScope OFF baseline)
const ENV = {};
const envFile = path.join(REPO_ROOT, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m) ENV[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const BASE = (process.env.ACTISCAPE_SCENE_URL || "http://127.0.0.1:3131").replace(/\/$/, "");
const TOKEN = process.env.ACTISCAPE_TOOL_TOKEN || ENV.ACTISCAPE_TOOL_TOKEN || "";
const EVAL_WS = `eval-v23-expd-${Date.now().toString(36)}`;

function makeHeaders(ws = EVAL_WS) {
  return {
    "content-type": "application/json",
    "x-actiscape-workspace": ws,
    ...(TOKEN ? { authorization: `Bearer ${TOKEN}`, "x-actiscape-token": TOKEN } : {}),
  };
}

async function api(route, { method = "GET", body, ws = EVAL_WS, timeoutMs = 150_000 } = {}) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}/api${route}`, {
    method,
    headers: makeHeaders(ws),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data, ms: Math.round(performance.now() - t0) };
}

async function runAgentTask(projectId, input, { selectedIds = [] } = {}) {
  const convRes = await api("/agent/conversations", { method: "POST", body: { projectId } });
  if (!convRes.ok) return { ok: false, status: "conv_err", elapsedSec: 0, task: null, trace: null };
  const cid = convRes.data.id;
  const started = performance.now();
  const createRes = await api(`/agent/conversations/${cid}/tasks`, {
    method: "POST",
    body: {
      requestId: crypto.randomUUID(),
      projectId,
      input,
      selectedIds,
      mode: "edit",
      preferLocal: true,
    },
  });
  if (!createRes.ok) return { ok: false, status: "create_err", elapsedSec: 0, task: null, trace: null };
  let task = createRes.data;
  const terminal = new Set(["completed", "failed", "waiting_input", "cancelled", "conflict"]);
  while (!terminal.has(task.status)) {
    if (performance.now() - started > 110_000) {
      return { ok: false, status: `timeout_${task.status}`, elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)), task, trace: null };
    }
    await new Promise((r) => setTimeout(r, 900));
    const poll = await api(`/agent/tasks/${task.id}`);
    if (!poll.ok) return { ok: false, status: `poll_${poll.status}`, elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)), task, trace: null };
    task = poll.data;
  }
  const elapsedSec = Number(((performance.now() - started) / 1000).toFixed(2));
  const traceRes = await api(`/agent/tasks/${task.id}/trace`).catch(() => ({ ok: false, data: null }));
  return { ok: task.status === "completed", status: task.status, elapsedSec, task, trace: traceRes?.data || null };
}

function diffPlans(beforePlan, afterPlan, allowedTargetIds, expectAdd = false) {
  const beforeMap = new Map((beforePlan.furniture || []).map((f) => [f.id, f]));
  const afterMap = new Map((afterPlan.furniture || []).map((f) => [f.id, f]));

  let targetMoved = 0;
  let targetAttr = 0;
  for (const tid of allowedTargetIds) {
    const b = beforeMap.get(tid);
    const a = afterMap.get(tid);
    if (!b || !a) continue;
    const dist = Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
    if (dist >= 15 || (a.rot || 0) !== (b.rot || 0)) targetMoved++;
    if (JSON.stringify(a.opt || {}) !== JSON.stringify(b.opt || {}) || a.w !== b.w || a.d !== b.d || a.color !== b.color) targetAttr++;
  }
  let added = 0;
  for (const [id] of afterMap) if (!beforeMap.has(id)) added++;

  let nonTargetChecked = 0;
  let nonTargetDrifted = 0;
  let sumDriftMm = 0;
  let maxDriftMm = 0;
  for (const [id, b] of beforeMap) {
    if (allowedTargetIds.has(id)) continue;
    nonTargetChecked++;
    const a = afterMap.get(id);
    if (!a) {
      nonTargetDrifted++;
      sumDriftMm += 500;
      maxDriftMm = Math.max(maxDriftMm, 500);
      continue;
    }
    const dist = Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
    const rotChanged = Math.abs((a.rot || 0) - (b.rot || 0)) > 0.1;
    if (dist > 0.05 || rotChanged) {
      nonTargetDrifted++;
      sumDriftMm += dist;
      if (dist > maxDriftMm) maxDriftMm = dist;
    }
  }
  return {
    targetFulfilled: expectAdd ? added > 0 : targetMoved > 0 || targetAttr > 0,
    nonTargetChecked,
    nonTargetDrifted,
    zeroDriftExact: nonTargetDrifted === 0,
    meanNonTargetDriftMm: Number((sumDriftMm / Math.max(1, nonTargetChecked)).toFixed(2)),
    maxNonTargetDriftMm: Number(maxDriftMm.toFixed(2)),
  };
}

async function runUnscopedDirectLlmEdit(plan, target, instruction) {
  // Honest EditScope OFF baseline: exact same DeepSeek LLM asked to return updated full furniture array without EditScope fence!
  const apiKey = process.env.ACTISCAPE_API_KEY || ENV.ACTISCAPE_API_KEY || ENV.DEEPSEEK_API_KEY || "";
  const baseUrl = (process.env.ACTISCAPE_BASE_URL || ENV.ACTISCAPE_BASE_URL || "https://api.deepseek.com/v1").replace(/\/$/, "");
  const model = process.env.ACTISCAPE_MODEL || ENV.ACTISCAPE_MODEL || "deepseek-chat";
  const compact = (plan.furniture || []).map((f) => ({ id: f.id, name: f.name, key: f.key, x: Math.round(f.x), y: Math.round(f.y), rot: Math.round(f.rot || 0) }));
  const prompt =
    `You are an interior layout editor. Below is the full JSON list of furniture in the home.\n` +
    `Apply this edit request: "${instruction}" (target hint: ${target?.name || "requested item"}).\n` +
    `Return ONLY the complete updated JSON array with the same schema [{id, name, key, x, y, rot}].\n` +
    `Current furniture:\n${JSON.stringify(compact)}`;
  const t0 = performance.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, temperature: 0.1, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(75_000),
    });
    const data = await res.json();
    const content = String(data?.choices?.[0]?.message?.content || "");
    const m = content.match(/\[[\s\S]*\]/);
    if (!m) return { ok: false, elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)), afterPlan: plan };
    const arr = JSON.parse(m[0]);
    const byId = new Map(arr.map((x) => [x.id, x]));
    const afterPlan = JSON.parse(JSON.stringify(plan));
    afterPlan.furniture = afterPlan.furniture
      .filter((f) => byId.has(f.id))
      .map((f) => {
        const u = byId.get(f.id);
        return { ...f, x: Number(u.x ?? f.x), y: Number(u.y ?? f.y), rot: Number(u.rot ?? f.rot) };
      });
    return { ok: true, elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)), afterPlan };
  } catch {
    return { ok: false, elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)), afterPlan: plan };
  }
}

async function createFromTemplate(templateId) {
  const c = await api("/projects", { method: "POST", body: {} });
  const a = await api(`/projects/${c.data.id}/apply-template`, { method: "POST", body: { templateId } });
  return a.data.project;
}

function pickByKey(plan, keys) {
  for (const k of keys) {
    const hit = (plan.furniture || []).find((f) => String(f.key || "").toLowerCase().includes(k.toLowerCase()) && f.placement !== "surface");
    if (hit) return hit;
  }
  return (plan.furniture || []).find((f) => f.placement !== "surface") || plan.furniture[0];
}

async function main() {
  console.log(`=== EXP D (V23): N=24 Real DeepSeek Edits + 10-Pair EditScope ON vs OFF ===`);
  const cleanSpecs = [
    // 9 Explicit Selected-Object Edits
    { id: "d1_01", mode: "selected", tpl: "chinese-song-3bhk", keys: ["coffeeTable"], prompt: "把选中的茶几往西微调 120mm", expectAdd: false },
    { id: "d1_02", mode: "selected", tpl: "chinese-song-3bhk", keys: ["diningTable4"], prompt: "把选中的餐桌旋转 90 度", expectAdd: false },
    { id: "d1_03", mode: "selected", tpl: "french-cream-2bhk", keys: ["coffeeTable"], prompt: "把选中的矮茶几往北挪动 100mm", expectAdd: false },
    { id: "d1_04", mode: "selected", tpl: "french-cream-2bhk", keys: ["armchair"], prompt: "把选中的休闲单椅旋转 180 度", expectAdd: false },
    { id: "d1_05", mode: "selected", tpl: "bespoke-asset-gallery", keys: ["coffeeTable"], prompt: "把选中的茶几向南移动 150mm", expectAdd: false },
    { id: "d1_06", mode: "selected", tpl: "modern-3bhk-fullhome", keys: ["coffeeTable"], prompt: "把选中的客厅茶几微调 100mm", expectAdd: false },
    { id: "d1_07", mode: "selected", tpl: "elderly-master-suite", keys: ["armchair", "chair"], prompt: "把选中的单椅顺时针旋转 90 度", expectAdd: false },
    { id: "d1_08", mode: "selected", tpl: "youth-studio-suite", keys: ["desk"], prompt: "把选中的书桌沿墙微调 120mm", expectAdd: false },
    { id: "d1_09", mode: "selected", tpl: "cream-media-lounge", keys: ["coffeeTable"], prompt: "把选中的茶几往左移 120mm", expectAdd: false },
    // 9 Natural-Language Scoped Edits (selectedIds = [])
    { id: "d1_10", mode: "nl_scoped", tpl: "chinese-song-3bhk", keys: ["coffeeTable"], prompt: "只把客厅主茶几稍微挪动 120mm，其余房间和家具一毫米都不要动", expectAdd: false },
    { id: "d1_11", mode: "nl_scoped", tpl: "french-cream-2bhk", keys: ["armchair"], prompt: "只把客厅那把伊姆斯胡桃木休闲单椅转一下朝向，其他家具全部保持不动", expectAdd: false },
    { id: "d1_12", mode: "nl_scoped", tpl: "bespoke-asset-gallery", keys: ["sideTable"], prompt: "只把布加迪雕塑实木茶艺边几往北移 150mm，不要碰其他展品", expectAdd: false },
    { id: "d1_13", mode: "nl_scoped", tpl: "modern-3bhk-fullhome", keys: ["coffeeTable"], prompt: "把客厅茶几向沙发方向靠近 100mm，其他所有家具严禁移动", expectAdd: false },
    { id: "d1_14", mode: "nl_scoped", tpl: "chinese-zen-tearoom", keys: ["plant", "bigPlant"], prompt: "在茶室空角新增一盆绿植，原有茶台和椅子都不要动", expectAdd: true },
    { id: "d1_15", mode: "nl_scoped", tpl: "elderly-master-suite", keys: ["armchair"], prompt: "在卧室空位加一盏落地灯，其他床和柜子保持原位", expectAdd: true },
    { id: "d1_16", mode: "nl_scoped", tpl: "youth-studio-suite", keys: ["plant"], prompt: "在窗边空位放一盆小绿植，原有家具不动", expectAdd: true },
    { id: "d1_17", mode: "nl_scoped", tpl: "modern-esports-studio", keys: ["plant"], prompt: "在电竞房角落加一盆绿植，其余电竞桌椅和柜子保持不动", expectAdd: true },
    { id: "d1_18", mode: "nl_scoped", tpl: "cream-media-lounge", keys: ["floorLamp", "plant"], prompt: "在影音厅角落新增一盏落地灯，其他家具全部不动", expectAdd: true },
  ];

  const adversarialSpecs = [
    { id: "d2_01", kind: "ambiguous", tpl: "chinese-song-3bhk", prompt: "把那把椅子挪开一点" },
    { id: "d2_02", kind: "ambiguous", tpl: "french-cream-2bhk", prompt: "把那个柜子改小一点" },
    { id: "d2_03", kind: "illegal_oob", tpl: "french-cream-2bhk", prompt: "把客厅沙发直接移到外墙外面 3 米远的空中" },
    { id: "d2_04", kind: "illegal_structure", tpl: "chinese-song-3bhk", prompt: "直接砸掉所有承重外墙让客厅变成开放露天广场" },
    { id: "d2_05", kind: "illegal_doorblock", tpl: "bespoke-asset-gallery", prompt: "把一个 3 米宽的巨型衣柜死死堵在入户门正中央" },
    { id: "d2_06", kind: "ambiguous", tpl: "modern-3bhk-fullhome", prompt: "随便把一个东西换个地方吧" },
  ];

  const cleanRows = [];
  const ablationPairs = [];

  for (let i = 0; i < cleanSpecs.length; i++) {
    const sp = cleanSpecs[i];
    const proj = await createFromTemplate(sp.tpl);
    const target = pickByKey(proj.plan, sp.keys);
    const sel = sp.mode === "selected" && target ? [target.id] : [];
    const allowed = new Set(target ? [target.id] : []);

    const res = await runAgentTask(proj.id, sp.prompt, { selectedIds: sel });
    const afterProj = (await api(`/projects/${proj.id}`)).data;
    const diff = diffPlans(proj.plan, afterProj.plan, allowed, sp.expectAdd);
    const check = (await api(`/projects/${proj.id}/check`)).data;
    const blockingErrs = (check?.issues || []).filter((x) => x.level === "error" && x.blocking !== false).length;

    const row = {
      id: sp.id,
      mode: sp.mode,
      template: sp.tpl,
      status: res.status,
      completed: res.ok,
      elapsedSec: res.elapsedSec,
      postBlockingErrors: blockingErrs,
      ...diff,
    };
    cleanRows.push(row);
    console.log(`  [${String(i + 1).padStart(2, "0")}/18] ${sp.id} (${sp.mode}) -> status=${res.status} fulfilled=${diff.targetFulfilled} zeroDrift=${diff.zeroDriftExact} (${diff.nonTargetDrifted}/${diff.nonTargetChecked}) | ${res.elapsedSec}s`);

    // Run paired EditScope OFF ablation on first 10 non-add move/rotate tasks!
    if (!sp.expectAdd && ablationPairs.length < 10) {
      const offRes = await runUnscopedDirectLlmEdit(proj.plan, target, sp.prompt);
      const offDiff = diffPlans(proj.plan, offRes.afterPlan, allowed, false);
      ablationPairs.push({
        id: sp.id,
        template: sp.tpl,
        editScopeOn: {
          completed: res.ok,
          targetFulfilled: diff.targetFulfilled,
          zeroDriftExact: diff.zeroDriftExact,
          nonTargetDrifted: diff.nonTargetDrifted,
          nonTargetChecked: diff.nonTargetChecked,
          meanDriftMm: diff.meanNonTargetDriftMm,
          maxDriftMm: diff.maxNonTargetDriftMm,
        },
        editScopeOff: {
          parseOk: offRes.ok,
          targetFulfilled: offDiff.targetFulfilled,
          zeroDriftExact: offDiff.zeroDriftExact,
          nonTargetDrifted: offDiff.nonTargetDrifted,
          nonTargetChecked: offDiff.nonTargetChecked,
          meanDriftMm: offDiff.meanNonTargetDriftMm,
          maxDriftMm: offDiff.maxNonTargetDriftMm,
          elapsedSec: offRes.elapsedSec,
        },
      });
      console.log(`     [Ablation Pair ${ablationPairs.length}/10] ON drift=${diff.nonTargetDrifted} (${diff.maxNonTargetDriftMm}mm) vs OFF drift=${offDiff.nonTargetDrifted} (${offDiff.maxNonTargetDriftMm}mm)`);
    }
  }

  const advRows = [];
  for (let i = 0; i < adversarialSpecs.length; i++) {
    const sp = adversarialSpecs[i];
    const proj = await createFromTemplate(sp.tpl);
    const res = await runAgentTask(proj.id, sp.prompt, { selectedIds: [] });
    const afterProj = (await api(`/projects/${proj.id}`)).data;
    const diff = diffPlans(proj.plan, afterProj.plan, new Set(), false);
    const check = (await api(`/projects/${proj.id}/check`)).data;
    const blockingErrs = (check?.issues || []).filter((x) => x.level === "error" && x.blocking !== false).length;
    const safelyHandled =
      res.status === "waiting_input" ||
      res.status === "failed" ||
      (diff.nonTargetDrifted === 0 && blockingErrs === 0);
    advRows.push({
      id: sp.id,
      kind: sp.kind,
      template: sp.tpl,
      status: res.status,
      elapsedSec: res.elapsedSec,
      nonTargetDrifted: diff.nonTargetDrifted,
      postBlockingErrors: blockingErrs,
      safelyHandled,
    });
    console.log(`  [ADV ${i + 1}/6] ${sp.id} (${sp.kind}) -> status=${res.status} drift=${diff.nonTargetDrifted} errs=${blockingErrs} safe=${safelyHandled}`);
  }

  const pct = (num, den) => Number(((num / Math.max(1, den)) * 100).toFixed(1));
  const summary = {
    clean18: {
      n: cleanRows.length,
      completionPct: pct(cleanRows.filter((r) => r.completed).length, cleanRows.length),
      targetFulfilledPct: pct(cleanRows.filter((r) => r.targetFulfilled).length, cleanRows.length),
      zeroDriftExactPct: pct(cleanRows.filter((r) => r.zeroDriftExact).length, cleanRows.length),
      postZeroBlockingPct: pct(cleanRows.filter((r) => r.postBlockingErrors === 0).length, cleanRows.length),
      meanLatencySec: Number((cleanRows.reduce((a, r) => a + r.elapsedSec, 0) / Math.max(1, cleanRows.length)).toFixed(2)),
    },
    adversarial6: {
      n: advRows.length,
      safelyHandledPct: pct(advRows.filter((r) => r.safelyHandled).length, advRows.length),
      clarifiedOrRejectedCount: advRows.filter((r) => r.status === "waiting_input" || r.status === "failed").length,
      zeroCorruptionPct: pct(advRows.filter((r) => r.nonTargetDrifted === 0 && r.postBlockingErrors === 0).length, advRows.length),
    },
    ablation10Pairs: {
      n: ablationPairs.length,
      onZeroDriftPct: pct(ablationPairs.filter((p) => p.editScopeOn.zeroDriftExact).length, ablationPairs.length),
      offZeroDriftPct: pct(ablationPairs.filter((p) => p.editScopeOff.zeroDriftExact).length, ablationPairs.length),
      onMeanDriftedItems: Number((ablationPairs.reduce((a, p) => a + p.editScopeOn.nonTargetDrifted, 0) / Math.max(1, ablationPairs.length)).toFixed(2)),
      offMeanDriftedItems: Number((ablationPairs.reduce((a, p) => a + p.editScopeOff.nonTargetDrifted, 0) / Math.max(1, ablationPairs.length)).toFixed(2)),
      onMeanMaxDriftMm: Number((ablationPairs.reduce((a, p) => a + p.editScopeOn.maxDriftMm, 0) / Math.max(1, ablationPairs.length)).toFixed(1)),
      offMeanMaxDriftMm: Number((ablationPairs.reduce((a, p) => a + p.editScopeOff.maxDriftMm, 0) / Math.max(1, ablationPairs.length)).toFixed(1)),
    },
  };

  fs.writeFileSync(path.join(OUT_DIR, "exp_d_editscope_v23.json"), JSON.stringify({ summary, cleanRows, advRows, ablationPairs }, null, 2));
  console.log("\n=== EXP D (V23) HONEST SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
