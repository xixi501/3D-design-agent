#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const ENV = {};
if (fs.existsSync(path.join(REPO_ROOT, ".env"))) {
  for (const line of fs.readFileSync(path.join(REPO_ROOT, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m) ENV[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}
const TOKEN = process.env.ACTISCAPE_TOOL_TOKEN || ENV.ACTISCAPE_TOOL_TOKEN || "";
const HEADERS = {
  "content-type": "application/json",
  "x-actiscape-workspace": "eval-v23-g3-probe",
  ...(TOKEN ? { authorization: `Bearer ${TOKEN}`, "x-actiscape-token": TOKEN } : {}),
};

async function probe(name, url, init = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { name, ok: res.ok, status: res.status, ms: Math.round(performance.now() - t0), preview: json || text.slice(0, 200) };
  } catch (e) {
    return { name, ok: false, status: 0, ms: Math.round(performance.now() - t0), error: e.message };
  }
}

async function main() {
  const probes = [];
  probes.push(await probe("service_health_3131", "http://127.0.0.1:3131/api/health", { headers: HEADERS }));
  probes.push(await probe("asset_service_v100_3133", "http://127.0.0.1:3133/api/v1/health"));
  probes.push(await probe("mcp_openapi_v1", "http://127.0.0.1:3131/api/mcp/openapi.json", { headers: HEADERS }));
  probes.push(await probe("remy_sample_meta", "http://127.0.0.1:3131/api/remy/sample-meta", { headers: HEADERS }));
  probes.push(
    await probe("remy_old_living_reconstruct", "http://127.0.0.1:3131/api/remy/reconstruct-room", {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ useBuiltinSample: true, sampleId: "old-living" }),
    }),
  );
  probes.push(await probe("templates_catalog_23", "http://127.0.0.1:3131/api/templates", { headers: HEADERS }));
  probes.push(await probe("agentarts_overview", "http://127.0.0.1:3131/api/agentarts/overview", { headers: HEADERS }));
  probes.push(
    await probe("agentarts_rag_search", "http://127.0.0.1:3131/api/agentarts/rag-search", {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ query: "老人轮椅 1500mm 60GHz 雷达覆盖", topK: 3 }),
    }),
  );
  // Also test real MCP dry-run audit & 3D asset queue on our brand-new Chinese Song 3BHK showcase!
  const pCreate = await probe("create_probe_proj", "http://127.0.0.1:3131/api/projects", {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({}),
  });
  if (pCreate.ok && pCreate.preview?.id) {
    const pid = pCreate.preview.id;
    await probe("apply_song_3bhk", `http://127.0.0.1:3131/api/projects/${pid}/apply-template`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ templateId: "chinese-song-3bhk" }),
    });
    probes.push(
      await probe("mcp_try_safety_audit", "http://127.0.0.1:3131/api/agentarts/mcp-try", {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ toolName: "run_safety_and_geometry_audit", projectId: pid }),
      }),
    );
    probes.push(
      await probe("mcp_try_3d_asset_jobs", "http://127.0.0.1:3131/api/agentarts/mcp-try", {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ toolName: "list_3d_asset_jobs", projectId: pid }),
      }),
    );
  }

  const out = {
    timestamp: new Date().toISOString(),
    passCount: probes.filter((p) => p.ok).length,
    totalProbes: probes.length,
    probes: probes.map((p) => ({
      name: p.name,
      ok: p.ok,
      status: p.status,
      ms: p.ms,
      summary:
        p.name === "templates_catalog_23"
          ? { templateCount: p.preview?.templates?.length || 0 }
          : p.name === "remy_sample_meta"
            ? { sampleCount: p.preview?.samples?.length || 0 }
            : p.name === "remy_old_living_reconstruct"
              ? { obbs: p.preview?.detectedObbs?.length || 0, hazards: p.preview?.initialHazards }
              : p.name === "mcp_openapi_v1"
                ? { pathCount: Object.keys(p.preview?.paths || {}).length }
                : p.preview && typeof p.preview === "object"
                  ? Object.fromEntries(Object.entries(p.preview).slice(0, 6))
                  : p.error || p.preview,
    })),
  };
  fs.mkdirSync(path.join(REPO_ROOT, "test-results/eval-v23"), { recursive: true });
  fs.writeFileSync(path.join(REPO_ROOT, "test-results/eval-v23/exp_g3_live_health.json"), JSON.stringify(out, null, 2));
  console.log("=== EXP G3 LIVE ECOSYSTEM HEALTH ===");
  console.log(JSON.stringify(out, null, 2));
}

main();
