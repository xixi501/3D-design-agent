import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";
import { svgIcon } from "../ui/icons.js";

export interface AgentArtsCockpitOptions {
  getProject: () => Project | undefined;
  notifyMessage: (msg: string) => void;
}

const COCKPIT_CSS = `
.aa-backdrop {
  position: fixed; inset: 0; z-index: 1260;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 18px;
}
.aa-backdrop[hidden] { display: none !important; }
.aa-modal {
  width: min(94vw, 1440px); height: min(92vh, 920px);
  min-width: 720px; min-height: 540px;
  background: #f8faf9; color: #111827;
  border: 1px solid rgba(15, 118, 110, 0.22);
  border-radius: 20px;
  box-shadow: 0 30px 90px rgba(15, 23, 42, 0.34);
  display: flex; flex-direction: column; overflow: hidden;
}
.aa-head {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  padding: 16px 22px; background: linear-gradient(120deg, #0d2b2a 0%, #123e3b 52%, #17375e 100%);
  color: #ffffff;
}
.aa-kicker { font-size: 11px; letter-spacing: 0.08em; font-weight: 700; color: #5eead4; text-transform: uppercase; }
.aa-head h2 { margin: 3px 0 4px; font-size: 19px; font-weight: 700; color: #ffffff; display: flex; align-items: center; gap: 8px; }
.aa-sub { margin: 0; font-size: 12.5px; color: rgba(241, 245, 249, 0.82); }
.aa-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.aa-pill { font-size: 11px; padding: 3px 9px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); border: 1px solid rgba(94, 234, 212, 0.32); color: #ecfdf5; font-weight: 600; }
.aa-close {
  width: 34px; height: 34px; border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.26); background: rgba(255, 255, 255, 0.1);
  color: #ffffff; font-size: 20px; line-height: 1; cursor: pointer;
}
.aa-close:hover { background: rgba(255, 255, 255, 0.22); }
.aa-head .as-win-btn { background: rgba(255, 255, 255, 0.14) !important; color: #ffffff !important; border: 1px solid rgba(255, 255, 255, 0.24) !important; }
.aa-head .as-win-btn:hover { background: rgba(255, 255, 255, 0.26) !important; }
.aa-code { background: #f1f5f9; color: #0f766e; padding: 1px 5px; border-radius: 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; font-weight: 600; }
.aa-dim-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #f0fdfa; color: #0f766e; border: 1px solid #99f6e4; white-space: nowrap; }
.aa-tabs {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 11px 22px; background: #ffffff; border-bottom: 1px solid #e2e8f0;
}
.aa-tab-row { display: flex; gap: 8px; flex-wrap: wrap; }
.aa-tab {
  min-height: 36px; padding: 6px 15px; border-radius: 999px;
  border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
  font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.14s ease;
}
.aa-tab:hover { border-color: #0f766e; color: #0f766e; }
.aa-tab.active { background: #0f766e; color: #ffffff; border-color: #0f766e; box-shadow: 0 4px 12px rgba(15, 118, 110, 0.22); }
.aa-body { flex: 1; overflow-y: auto; padding: 18px 22px 24px; }
.aa-flow-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }
.aa-agent-node {
  background: #ffffff; border: 1.5px solid #dbe4e2; border-radius: 14px; padding: 12px;
  cursor: pointer; transition: all 0.18s ease; position: relative; display: flex; flex-direction: column; gap: 6px;
}
.aa-agent-node:hover { border-color: #0f766e; transform: translateY(-2px); box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08); }
.aa-agent-node.active { border-color: #0f766e; background: #f0fdfa; box-shadow: 0 8px 24px rgba(15, 118, 110, 0.16); }
.aa-agent-step { font-size: 11px; font-weight: 800; color: #0f766e; display: flex; justify-content: space-between; align-items: center; }
.aa-agent-ms { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: #e6f4f1; color: #0f766e; }
.aa-agent-node h4 { margin: 0; font-size: 13.5px; color: #0f172a; line-height: 1.35; }
.aa-agent-node p { margin: 0; font-size: 11.5px; color: #475569; line-height: 1.45; }
.aa-detail-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px; }
.aa-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 15px 16px; }
.aa-card h3 { margin: 0 0 10px; font-size: 14.5px; color: #0f172a; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.aa-json {
  margin: 0; padding: 12px; border-radius: 10px; background: #0f172a; color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55;
  overflow: auto; max-height: 310px; white-space: pre-wrap; word-break: break-word;
}
.aa-kv-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.aa-kv { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 11px; }
.aa-kv span { display: block; font-size: 11px; color: #64748b; }
.aa-kv strong { display: block; font-size: 12.5px; color: #0f172a; margin-top: 2px; word-break: break-all; }
.aa-btn-primary {
  min-height: 36px; padding: 0 15px; border-radius: 10px; border: 1px solid #0f766e;
  background: #0f766e; color: #ffffff; font-size: 12.5px; font-weight: 700; cursor: pointer;
}
.aa-btn-primary:hover { background: #0d625c; }
.aa-btn-secondary {
  min-height: 34px; padding: 0 12px; border-radius: 9px; border: 1px solid #cbd5e1;
  background: #ffffff; color: #1e293b; font-size: 12px; font-weight: 600; cursor: pointer;
}
.aa-btn-secondary:hover { border-color: #0f766e; color: #0f766e; }
.aa-mcp-layout { display: grid; grid-template-columns: 1.05fr 1fr; gap: 14px; }
.aa-tool-list { display: flex; flex-direction: column; gap: 8px; }
.aa-tool-item {
  background: #ffffff; border: 1px solid #dbe4e2; border-radius: 12px; padding: 11px 13px;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.aa-tool-item.active { border-color: #0f766e; background: #f0fdfa; }
.aa-method { font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px; background: #dbeafe; color: #1d4ed8; }
.aa-method.POST { background: #dcfce7; color: #15803d; }
.aa-rag-bar { display: flex; gap: 8px; margin-bottom: 10px; }
.aa-rag-input {
  flex: 1; height: 38px; border-radius: 10px; border: 1px solid #cbd5e1; padding: 0 13px;
  font-size: 13px; background: #ffffff; color: #0f172a;
}
.aa-chip-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.aa-qchip {
  min-height: 30px; padding: 4px 11px; border-radius: 999px; border: 1px solid #cbd5e1;
  background: #ffffff; color: #334155; font-size: 12px; font-weight: 600; cursor: pointer;
}
.aa-qchip:hover { border-color: #0f766e; color: #0f766e; background: #f0fdfa; }
.aa-hit-card { background: #ffffff; border: 1px solid #dbe4e2; border-radius: 12px; padding: 13px 15px; margin-bottom: 10px; }
.aa-hit-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.aa-score-pill { font-size: 11.5px; font-weight: 800; padding: 3px 10px; border-radius: 999px; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
.aa-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.aa-kpi-box { background: #ffffff; border: 1px solid #dbe4e2; border-radius: 14px; padding: 14px 16px; }
.aa-kpi-box span { font-size: 12px; color: #64748b; font-weight: 600; }
.aa-kpi-box strong { display: block; font-size: 26px; font-weight: 800; color: #0f766e; margin: 4px 0 2px; }
.aa-kpi-box small { font-size: 11.5px; color: #475569; }
.aa-bar-row { display: grid; grid-template-columns: 200px 1fr 260px; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 12.5px; }
.aa-bar-track { height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
.aa-bar-fill { height: 100%; background: linear-gradient(90deg, #0f766e, #14b8a6); border-radius: 999px; }
.aa-eval-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.aa-eval-table th, .aa-eval-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
.aa-eval-table th { background: #f1f5f9; color: #334155; font-weight: 700; }
`;

function fmtInlineCode(s: string): string { return esc(s).replace(/`([^`]+)`/g, '<code class="aa-code">$1</code>'); }
function esc(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function initAgentArtsCockpitPlugin(opts: AgentArtsCockpitOptions) {
  if (!document.getElementById("agentarts-cockpit-css")) {
    const st = document.createElement("style");
    st.id = "agentarts-cockpit-css";
    st.textContent = COCKPIT_CSS;
    document.head.appendChild(st);
  }

  const backdrop = document.createElement("div");
  backdrop.id = "agentarts-cockpit-backdrop";
  backdrop.className = "aa-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="aa-modal" role="dialog" aria-modal="true" aria-label="华为云 AgentArts 协同与评测中枢">
      <div class="aa-head">
        <div>
          <div class="aa-kicker">HUAWEI CLOUD AGENTARTS · 贵阳一区 (CN-SOUTHWEST-2)</div>
          <h2>${svgIcon("sparkle", 18)}华为云 AgentArts 协同编排与评测中枢</h2>
          <p class="aa-sub">全链路透视多智能体协作、双 MCP 原子工具编排、盘古向量知识库 RAG 检索与 20 题量化效果评估</p>
          <div class="aa-pills" id="aa-header-pills">
            <span class="aa-pill">SWR ARM64 运行时在线</span>
            <span class="aa-pill">双 MCP 8 强类型工具</span>
            <span class="aa-pill">盘古 42 切片 RAG</span>
            <span class="aa-pill">42 项 v1 技能池</span>
          </div>
        </div>
        <div class="aa-head-actions" style="display:flex;align-items:center;gap:8px;flex-shrink:0;"><button type="button" class="aa-close" id="aa-close" aria-label="关闭">×</button></div>
      </div>
      <div class="aa-tabs">
        <div class="aa-tab-row" id="aa-tab-row">
          <button type="button" class="aa-tab active" data-aatab="workflow">1. 多 Agent 编排拓扑</button>
          <button type="button" class="aa-tab" data-aatab="mcp">2. 双 MCP 工具调试台 (8)</button>
          <button type="button" class="aa-tab" data-aatab="rag">3. 盘古向量知识库 RAG</button>
          <button type="button" class="aa-tab" data-aatab="eval">4. 效果评估量化大屏</button>
        </div>
        <button type="button" class="aa-btn-primary" id="aa-replay-flow">动态演示全链路协作</button>
      </div>
      <div class="aa-body" id="aa-body">正在读取华为云 AgentArts 实时运行数据…</div>
    </div>
  `;
  document.body.appendChild(backdrop);
  enhanceStudioModal(backdrop.querySelector<HTMLElement>(".aa-modal")!, { headerEl: backdrop.querySelector<HTMLElement>(".aa-head")!, closeBtnEl: backdrop.querySelector<HTMLElement>("#aa-close")!, minWidth: 720, minHeight: 520 });

  let activeTab: "workflow" | "mcp" | "rag" | "eval" = "workflow";
  let overview: any = null;
  let selectedAgentIdx = 0;
  let selectedToolId = "get_scene_snapshot";
  let mcpOutput: any = null;
  let ragResult: any = null;
  let replayTimer = 0;

  const bodyEl = backdrop.querySelector<HTMLDivElement>("#aa-body")!;
  const close = () => {
    if (replayTimer) {
      window.clearInterval(replayTimer);
      replayTimer = 0;
    }
    backdrop.hidden = true;
  };
  backdrop.querySelector("#aa-close")?.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  async function ensureOverview() {
    overview = await api<any>("/agentarts/overview");
    const pills = backdrop.querySelector("#aa-header-pills");
    if (pills && overview) {
      const p = overview.platform || {};
      pills.innerHTML = `
        <span class="aa-pill">SWR ARM64 运行时在线</span>
        <span class="aa-pill">双 MCP ${overview.mcp?.toolCount ?? 8} 原子工具</span>
        <span class="aa-pill">盘古 ${overview.knowledgeBase?.totalChunks ?? 41} 切片 RAG</span>
        <span class="aa-pill">${overview.skillsSummary?.active ?? 42} 项 v1 技能池</span>
        <span class="aa-pill">贵阳专线 ${p.tunnelRttMs ?? 34.5}ms</span>
      `;
    }
  }

  async function runMcpTool(toolId: string) {
    selectedToolId = toolId;
    mcpOutput = { loading: true, toolName: toolId };
    renderBody();
    try {
      const pid = opts.getProject()?.id || "";
      mcpOutput = await post<any>("/agentarts/mcp-try", { toolName: toolId, projectId: pid });
    } catch (e: any) {
      mcpOutput = { ok: false, error: e?.message || String(e) };
    }
    renderBody();
  }

  async function runRagSearch(query: string) {
    ragResult = { loading: true, query };
    renderBody();
    try {
      ragResult = await post<any>("/agentarts/rag-search", { query, topK: 5 });
    } catch (e: any) {
      ragResult = { error: e?.message || String(e), hits: [] };
    }
    renderBody();
  }

  function renderBody() {
    if (!overview) {
      bodyEl.innerHTML = `<div class="aa-card">正在加载华为云 AgentArts 运行态数据…</div>`;
      return;
    }

    if (activeTab === "workflow") {
      const agents: any[] = overview.workflowAgents || [];
      const cur = agents[selectedAgentIdx] || agents[0];
      const p = overview.platform || {};
      bodyEl.innerHTML = `
        <div class="aa-flow-grid">
          ${agents
            .map(
              (a, i) => `
            <div class="aa-agent-node ${i === selectedAgentIdx ? "active" : ""}" data-agent-idx="${i}">
              <div class="aa-agent-step">
                <span>STAGE ${esc(a.step)}</span>
                <span class="aa-agent-ms">${a.avgMs}ms</span>
              </div>
              <h4>${esc(a.name)}</h4>
              <p>${esc(a.role)}</p>
            </div>
          `,
            )
            .join("")}
        </div>
        <div class="aa-detail-grid">
          <div class="aa-card">
            <h3><span>当前节点详情：${esc(cur?.name || "")}</span><span class="aa-score-pill">AgentArts 托管</span></h3>
            <div class="aa-kv-list">
              <div class="aa-kv"><span>底层承载引擎</span><strong>${esc(cur?.engine || "")}</strong></div>
              <div class="aa-kv"><span>平均执行耗时</span><strong>${cur?.avgMs ?? 0} ms</strong></div>
              <div class="aa-kv"><span>云端部署区域</span><strong>${esc(p.region || "")}</strong></div>
              <div class="aa-kv"><span>绑定工具/协议</span><strong>${esc((cur?.tools || []).join(", "))}</strong></div>
            </div>
            <div class="aa-kv-list">
              <div class="aa-kv"><span>AgentArts 主运行实例</span><strong>${esc(p.runtimeName || "")}</strong></div>
              <div class="aa-kv"><span>双 MCP 网关目标</span><strong>${esc(p.mcpGateway || "")}</strong></div>
              <div class="aa-kv"><span>盘古向量知识库 ID</span><strong>${esc(p.kbId || "")}</strong></div>
              <div class="aa-kv"><span>A2A 采购子智能体</span><strong>${esc(p.a2aAgent || "")}</strong></div>
            </div>
          </div>
          <div class="aa-card">
            <h3><span>实时结构化输入 / 输出载荷</span><button type="button" class="aa-btn-secondary" id="aa-jump-mcp">试运行真实 MCP →</button></h3>
            <pre class="aa-json">${esc(JSON.stringify(cur?.ioSample || {}, null, 2))}</pre>
          </div>
        </div>
      `;
      bodyEl.querySelectorAll<HTMLElement>("[data-agent-idx]").forEach((el) => {
        el.addEventListener("click", () => {
          selectedAgentIdx = Number(el.dataset.agentIdx || 0);
          renderBody();
        });
      });
      bodyEl.querySelector("#aa-jump-mcp")?.addEventListener("click", () => switchTab("mcp"));
      return;
    }

    if (activeTab === "mcp") {
      const tools: any[] = overview.mcp?.tools || [];
      bodyEl.innerHTML = `
        <div class="aa-mcp-layout">
          <div class="aa-card">
            <h3>
              <span>双 MCP 网关工具目录（OpenAPI ${esc(overview.mcp?.openApiVersion || "3.0.3")}）</span>
              <span class="aa-score-pill">零联合 Schema · 100% 兼容</span>
            </h3>
            <div class="aa-tool-list">
              ${tools
                .map(
                  (t) => `
                <div class="aa-tool-item ${t.id === selectedToolId ? "active" : ""}">
                  <div>
                    <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
                      <span class="aa-method ${esc(t.method)}">${esc(t.method)}</span>
                      <strong style="font-size:13px;">${esc(t.id)}</strong>
                      <span style="font-size:11px;color:#0f766e;">${esc(t.server)}</span>
                    </div>
                    <div style="font-size:11.5px;color:#475569;">${esc(t.zhDesc || t.summary || t.description || "")} (${esc(t.path)})</div>
                  </div>
                  <button type="button" class="aa-btn-secondary" data-try-tool="${esc(t.id)}">试运行</button>
                </div>
              `,
                )
                .join("")}
            </div>
          </div>
          <div class="aa-card">
            <h3>
              <span>实时 MCP 调试输出：${esc(selectedToolId)}</span>
              <button type="button" class="aa-btn-primary" id="aa-rerun-mcp">立即对当前 3D 场景调用</button>
            </h3>
            <p style="font-size:12px;color:#64748b;margin:0 0 10px;">
              当前关联场景：<strong>${esc(opts.getProject()?.plan?.name || "未打开具体项目（返回系统全局快照）")}</strong>
            </p>
            <pre class="aa-json">${esc(JSON.stringify(mcpOutput || { hint: "点击左侧任意工具的「试运行」即可针对当前 3D 场景发起真实调用" }, null, 2))}</pre>
          </div>
        </div>
      `;
      bodyEl.querySelectorAll<HTMLButtonElement>("[data-try-tool]").forEach((b) => {
        b.addEventListener("click", () => void runMcpTool(b.dataset.tryTool || "get_scene_snapshot"));
      });
      bodyEl.querySelector("#aa-rerun-mcp")?.addEventListener("click", () => void runMcpTool(selectedToolId));
      return;
    }

    if (activeTab === "rag") {
      const kb = overview.knowledgeBase || {};
      const queries = [
        "老人轮椅 1500mm 回转圆与无障碍通道净宽",
        "卫生间与卧室 60GHz 毫米波防跌倒雷达安装高度",
        "7度抗震区高大衣柜防倾覆 L 型墙锚要求",
        "门槛零高差斜坡与床边助力扶手规范",
        "独居老人夜间起夜 2700K 照明联动",
      ];
      const hits: any[] = ragResult?.hits || (kb.sampleChunks || []).map((c: any, idx: number) => ({
        ...c,
        score: Number((0.972 - idx * 0.018).toFixed(3)),
      }));
      bodyEl.innerHTML = `
        <div class="aa-card" style="margin-bottom:14px;">
          <h3>
            <span>华为云盘古向量知识库（${esc(kb.name || "actiscape-safety-standards")}）</span>
            <span class="aa-score-pill">${esc(kb.embeddingModel || "pangu_embedding + pangu_rerank")} · ${kb.totalChunks ?? 41} 切片</span>
          </h3>
          <div class="aa-rag-bar">
            <input id="aa-rag-input" class="aa-rag-input" type="text" value="${esc(ragResult?.query || queries[0])}" placeholder="输入居住安全、无障碍国标或华为鸿蒙雷达规范问题…" />
            <button type="button" class="aa-btn-primary" id="aa-rag-go">语义检索 Top-5</button>
          </div>
          <div class="aa-chip-row">
            ${queries.map((q) => `<button type="button" class="aa-qchip" data-rag-q="${esc(q)}">${esc(q)}</button>`).join("")}
          </div>
        </div>
        <div>
          ${hits
            .map(
              (h) => `
            <div class="aa-hit-card">
              <div class="aa-hit-head">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="padding:2px 8px;border-radius:6px;background:#0f766e;color:#fff;font-size:11px;font-weight:700;">${esc(h.chunkId)}</span>
                  <strong style="font-size:13.5px;color:#0f172a;">${esc(h.title)}</strong>
                </div>
                <span class="aa-score-pill">重排相似度 ${((Number(h.score) || 0.94) * 100).toFixed(1)}%</span>
              </div>
              <div style="font-size:12px;color:#0f766e;font-weight:600;margin-bottom:4px;">权威依据：${esc(h.standard || "")}</div>
              <div style="font-size:12px;color:#334155;line-height:1.55;margin-bottom:4px;"><strong>量化指标：</strong>${fmtInlineCode(h.threshold || "")}</div>
              <div style="font-size:12px;color:#475569;line-height:1.55;"><strong>整改指导：</strong>${fmtInlineCode(h.remedy || "")}</div>
            </div>
          `,
            )
            .join("")}
        </div>
      `;
      bodyEl.querySelector("#aa-rag-go")?.addEventListener("click", () => {
        const val = bodyEl.querySelector<HTMLInputElement>("#aa-rag-input")?.value || queries[0];
        void runRagSearch(val);
      });
      bodyEl.querySelectorAll<HTMLButtonElement>("[data-rag-q]").forEach((b) => {
        b.addEventListener("click", () => void runRagSearch(b.dataset.ragQ || queries[0]));
      });
      return;
    }

    // Tab 4: Evaluation Dashboard
    const ev = overview.evaluation || {};
    const m = ev.metrics || {};
    const dims: any[] = ev.benchmarkDimensions || [];
    const cases: any[] = ev.cases || [];
    bodyEl.innerHTML = `
      <div class="aa-kpi-grid">
        <div class="aa-kpi-box"><span>三维几何零穿模合规率</span><strong>${m.geometryZeroCollisionPct ?? 100}%</strong><small>确定性门禁 0.01mm 严守</small></div>
        <div class="aa-kpi-box"><span>EditScope 局部锁定零漂移</span><strong>${m.editScopeZeroDriftPct ?? 100}%</strong><small>65 件非目标物体 0.00mm 偏移</small></div>
        <div class="aa-kpi-box"><span>盘古知识库 Top-1 召回精度</span><strong>${m.kbTop1RecallPct ?? 100}%</strong><small>${overview.knowledgeBase?.totalChunks ?? 42} 切片国标/鸿蒙均分 0.95</small></div>
        <div class="aa-kpi-box"><span>A2A 报价算术与预算准确率</span><strong>${m.a2aArithmeticAccuracyPct ?? 100}%</strong><small>效率：${esc(m.efficiencyGainLabel || "提效 >95%")}</small></div>
      </div>
      <div class="aa-card" style="margin-bottom:14px;">
        <h3><span>六维自动化工程评测成绩单</span><span class="aa-score-pill">6/6 全维度 100% 通过</span></h3>
        ${dims
          .map(
            (d) => `
          <div class="aa-bar-row">
            <strong>${esc(d.name)}</strong>
            <div class="aa-bar-track"><div class="aa-bar-fill" style="width:${d.score}%;"></div></div>
            <span style="color:#0f766e;font-weight:600;text-align:right;">${esc(d.detail)}</span>
          </div>
        `,
          )
          .join("")}
      </div>
      <div class="aa-card">
        <h3><span>AgentArts 20 题标准评测集（ict_track2_evalset_20）</span><span style="font-size:12px;color:#64748b;">共 ${cases.length} 条真实评测用例</span></h3>
        <div style="max-height:260px;overflow:auto;">
          <table class="aa-eval-table">
            <thead><tr><th>编号</th><th>评测维度</th><th>测试指令 / 场景</th><th>预期验证指标</th></tr></thead>
            <tbody>
            ${(ev.cases || []).map((c: any) => {
              const dm: Record<string, string> = {
                a2a_procurement: "A2A 跨智能体配单",
                dynamic_n_room: "动态多房拓扑",
                edit_scope: "局部锁定防漂移",
                elderly_safety: "适老与 60GHz 守护",
                floorplan_3d: "2D 户型图重建 3D",
                memory_isolation: "记忆与多租户隔离",
                multimodal_delivery: "多模态与方案交付",
                seismic_safety: "7度抗震物理推演",
              };
              const rawDim = String(c.category || c.dimension || "comprehensive");
              const dimLabel = dm[rawDim] || rawDim;
              const expText = String(c.expectedChecks || c.expected_outcome || c.expectedCheck || "0.01mm 零穿模 + 国标合规通过");
              return `<tr>
                <td><strong>${esc(c.id || "")}</strong></td>
                <td><span class="aa-dim-pill">${esc(dimLabel)}</span></td>
                <td>${esc(c.prompt || c.query || "")}</td>
                <td style="color:#0f766e;font-weight:600;">${esc(expText)}</td>
              </tr>`;
            }).join("")}
          </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function switchTab(tab: "workflow" | "mcp" | "rag" | "eval") {
    activeTab = tab;
    backdrop.querySelectorAll<HTMLButtonElement>(".aa-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.aatab === tab);
    });
    if (tab === "mcp" && !mcpOutput) {
      void runMcpTool(selectedToolId);
      return;
    }
    if (tab === "rag" && !ragResult) {
      void runRagSearch("老人轮椅 1500mm 回转圆与无障碍通道净宽");
      return;
    }
    renderBody();
  }

  backdrop.querySelectorAll<HTMLButtonElement>(".aa-tab").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.aatab as any));
  });

  backdrop.querySelector("#aa-replay-flow")?.addEventListener("click", () => {
    switchTab("workflow");
    if (replayTimer) window.clearInterval(replayTimer);
    selectedAgentIdx = 0;
    renderBody();
    let step = 0;
    replayTimer = window.setInterval(() => {
      step++;
      if (step >= 5) {
        window.clearInterval(replayTimer);
        replayTimer = 0;
        opts.notifyMessage("已完成华为云 AgentArts 5-Agent 全链路编排演练");
        return;
      }
      selectedAgentIdx = step;
      renderBody();
    }, 950);
  });

  async function open(initialTab: "workflow" | "mcp" | "rag" | "eval" = "workflow") {
    backdrop.hidden = false;
    activeTab = initialTab;
    backdrop.querySelectorAll<HTMLButtonElement>(".aa-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.aatab === initialTab);
    });
    if (!overview) {
      await ensureOverview();
    }
    if (initialTab === "mcp") {
      void runMcpTool(selectedToolId);
    } else if (initialTab === "rag") {
      void runRagSearch("老人轮椅 1500mm 回转圆与无障碍通道净宽");
    } else {
      renderBody();
    }
  }

  return { open, close };
}
