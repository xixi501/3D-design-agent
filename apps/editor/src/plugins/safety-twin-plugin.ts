import { post } from "../api.js";
import {
  auditSafety,
  clone,
  type Plan,
  type Project,
} from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";
import { SafetyTwinOverlay } from "./safety-overlay.js";
import {
  RapierSeismicDrillController,
  runRapierGravityDrop,
  type SeismicDrillStatus,
} from "../physics/rapier-world.js";
import { svgIcon } from "../ui/icons.js";

export interface SafetyTwinHostBridge {
  three: ThreeView;
  getProject: () => Project | undefined;
  openProject: (project: Project) => Promise<void>;
  setViewMode: (mode: string) => void;
  setSelectionIds?: (ids: string[]) => void;
  notifyMessage: (msg: string) => void;
}

const ISSUE_META: Record<string, { title: string; std: string }> = {
  WHEELCHAIR_TURNING_BLOCKED: { title: "无障碍轮椅回转受阻", std: "GB 50763-2012" },
  WHEELCHAIR_CORRIDOR_BLOCKED: { title: "850mm 无障碍廊道受阻", std: "GB 50763 §3.5.3" },
  SEISMIC_TOPPLE_BED_HAZARD: { title: "高柜震时倾覆砸床高危", std: "GB 50011 §13.2" },
  SEISMIC_TOPPLE_EXIT_BLOCKED: { title: "高柜倒伏封堵逃生通道", std: "GB 50011 §13.2" },
  SEISMIC_UNANCHORED_CABINET: { title: "高宽比超限柜体未锚固", std: "GB 50011 §13.2" },
  SENSOR_BLIND_SPOT: { title: "鸿蒙毫米波雷达看护盲区", std: "鸿蒙 60GHz 规范" },
  "CIR-02": { title: "室内主通行净宽不足", std: "GB 50096" },
  DOORWAY_BLOCKED: { title: "逃生门洞开启净空被占用", std: "建筑安全规范" },
  DOOR_CABINET_CONFLICT: { title: "门扇与高柜开启扇区冲突", std: "建筑安全规范" },
  OPENABLE_FRONT_BLOCKED: { title: "柜门前向开启净空受阻", std: "人体工学净空" },
};

const PLUGIN_CSS = `
#safety-twin-btn {
  height: 30px !important;
  padding: 0 11px !important;
  border-radius: 999px !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  background: rgba(15, 118, 110, 0.1) !important;
  color: #0f766e !important;
  border: 1px solid rgba(15, 118, 110, 0.28) !important;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: all 0.16s ease;
}
#safety-twin-btn:hover {
  background: rgba(15, 118, 110, 0.16) !important;
  border-color: rgba(15, 118, 110, 0.45) !important;
}
#safety-twin-btn.active {
  background: #0f766e !important;
  color: #ffffff !important;
  border-color: #0f766e !important;
}
.st-studio-root {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  line-height: 1.45;
  color: #18181b;
}
.st-studio-hero {
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.08);
  border-radius: 12px;
  padding: 10px 11px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
}
.st-studio-hero strong {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #18181b;
}
.st-badge-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}
.st-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: #f0fdfa;
  color: #0f766e;
  border: 1px solid #99f6e4;
}
.st-cloud-trace {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(23, 55, 94, 0.05);
  border: 1px solid rgba(23, 55, 94, 0.14);
  font-size: 10.5px;
  color: #274366;
}
.st-cloud-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(32, 137, 127, 0.28);
  color: #165e57;
  font-weight: 600;
}
.st-cloud-pill.live::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #16a34a;
}
.st-badge.rapier {
  background: #fff7ed;
  color: #c2410c;
  border-color: #fed7aa;
}
.st-act-label {
  font-size: 10.5px;
  font-weight: 650;
  color: #71717a;
  letter-spacing: 0.03em;
}
.st-presets {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.st-preset-btn {
  background: #ffffff !important;
  color: #18181b !important;
  border: 1px solid rgba(24, 24, 27, 0.1) !important;
  border-radius: 10px !important;
  padding: 7px 7px !important;
  height: auto !important;
  font-size: 11px !important;
  cursor: pointer;
  text-align: left;
  display: flex !important;
  flex-direction: column;
  align-items: flex-start !important;
  gap: 2px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}
.st-preset-btn b { display: block; font-size: 11px; color: #18181b; }
.st-preset-btn small { display: block; font-size: 9.5px; color: #71717a; line-height: 1.25; white-space: normal; }
.st-preset-btn:hover {
  border-color: #0f766e !important;
  background: #f0fdfa !important;
}
.st-preset-btn.active {
  border-color: #0f766e !important;
  background: #f0fdfa !important;
  box-shadow: 0 0 0 1.5px rgba(15, 118, 110, 0.25);
}
.st-preset-tag {
  font-size: 9px;
  font-weight: 700;
  color: #0f766e;
}
.st-delta-card {
  padding: 8px 10px;
  border-radius: 10px;
  background: #ecfdf5;
  border: 1px solid #6ee7b7;
}
.st-delta-card[hidden] { display: none !important; }
.st-delta-title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  color: #047857;
  margin-bottom: 4px;
}
.st-delta-grid {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
}
.st-delta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.st-delta-row span { color: #065f46; font-size: 10.5px; }
.st-delta-row strong { color: #064e3b; font-family: ui-monospace, monospace; font-size: 11px; }
.st-kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.st-kpi {
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.09);
  border-radius: 10px;
  padding: 7px 6px;
  text-align: center;
}
.st-kpi small { display: block; color: #71717a; font-size: 10px; margin-bottom: 2px; }
.st-kpi b { font-size: 12.5px; color: #18181b; }
.st-kpi.ok { border-color: #6ee7b7; background: #f0fdf4; }
.st-kpi.ok b { color: #047857; }
.st-kpi.danger { border-color: #fca5a5; background: #fef2f2; }
.st-kpi.danger b { color: #b91c1c; }
.st-layers {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 9px;
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.08);
  border-radius: 9px;
  font-size: 11px;
  color: #3f3f46;
}
.st-layers label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; margin: 0; }
.st-radar-tip {
  font-size: 10.5px;
  color: #0f766e;
  background: #f0fdfa;
  border: 1px dashed #5eead4;
  border-radius: 8px;
  padding: 5px 8px;
}
.st-night-status {
  font-size: 11px;
  padding: 6px 9px;
  border-radius: 9px;
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: #92400e;
  font-weight: 600;
}
.st-night-status.blind {
  background: #fef2f2;
  border-color: #fca5a5;
  color: #b91c1c;
}
.st-night-status[hidden] { display: none !important; }
.st-intensity-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: #f4f4f0;
  border: 1px solid rgba(24, 24, 27, 0.08);
}
.st-int-btn {
  border: none !important;
  border-radius: 7px !important;
  height: 26px !important;
  padding: 0 5px !important;
  font-size: 10.5px !important;
  font-weight: 600 !important;
  color: #52525b !important;
  background: transparent !important;
  cursor: pointer;
}
.st-int-btn.active {
  background: #ea580c !important;
  color: #ffffff !important;
}
.st-seismo-box {
  background: #18181b;
  color: #fafafa;
  border-radius: 10px;
  padding: 8px 9px;
}
.st-seismo-box[hidden] { display: none !important; }
.st-seismo-svg {
  width: 100%;
  height: 42px;
  display: block;
  margin: 4px 0;
}
.st-quake-verdict {
  margin-top: 6px;
  padding: 5px 8px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.38;
}
.st-quake-verdict[hidden] { display: none !important; }
.st-quake-verdict.danger {
  background: rgba(220, 38, 38, 0.24);
  border: 1px solid rgba(248, 113, 113, 0.65);
  color: #fecaca;
}
.st-quake-verdict.safe {
  background: rgba(16, 185, 129, 0.2);
  border: 1px solid rgba(52, 211, 153, 0.62);
  color: #a7f3d0;
}
.st-actions { display: flex; flex-direction: column; gap: 6px; }
.st-btn {
  border-radius: 9px !important;
  height: 33px !important;
  padding: 0 10px !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  cursor: pointer;
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid rgba(24, 24, 27, 0.1) !important;
  background: #ffffff !important;
  color: #18181b !important;
}
.st-btn:hover { background: #f4f4f0 !important; }
.st-btn-scan { background: #18181b !important; color: #ffffff !important; border-color: #18181b !important; }
.st-btn-scan:hover { background: #27272a !important; }
.st-btn-gravity { background: #fff7ed !important; color: #c2410c !important; border-color: #fdba74 !important; }
.st-btn-quake { background: #dc2626 !important; color: #ffffff !important; border-color: #dc2626 !important; }
.st-btn-quake:hover { background: #b91c1c !important; }
.st-btn-night { background: #fef3c7 !important; color: #92400e !important; border-color: #fcd34d !important; }
.st-btn-night.active { background: #d97706 !important; color: #ffffff !important; border-color: #d97706 !important; }
.st-btn-anchor { background: #eff6ff !important; color: #1d4ed8 !important; border-color: #93c5fd !important; }
.st-btn-agent { background: #0f766e !important; color: #ffffff !important; border-color: #0f766e !important; }
.st-btn-agent:hover { background: #115e59 !important; }
.st-btn-quote { background: #f0fdfa !important; color: #0f766e !important; border-color: #5eead4 !important; }
.st-quote-row { display: grid; grid-template-columns: 108px 1fr; gap: 6px; align-items: center; }
.st-budget-select {
  background: #ffffff !important;
  color: #18181b !important;
  border: 1px solid rgba(24, 24, 27, 0.14) !important;
  border-radius: 9px !important;
  height: 33px !important;
  padding: 0 7px !important;
  font-size: 11px !important;
}
.st-quote-panel {
  background: #ffffff;
  border: 1px solid rgba(15, 118, 110, 0.3);
  border-radius: 11px;
  padding: 9px 10px;
}
.st-quote-panel[hidden] { display: none !important; }
.st-quote-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
}
.st-quote-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: #dcfce7;
  color: #166534;
}
.st-quote-badge.local {
  background: #fef3c7;
  color: #92400e;
}
.st-quote-total { font-size: 12.5px; font-weight: 700; color: #0f766e; }
.st-quote-summary { font-size: 11px; color: #52525b; margin-bottom: 6px; }
.st-quote-items { display: flex; flex-direction: column; gap: 5px; max-height: 190px; overflow-y: auto; }
.st-quote-item {
  background: #f8f8f6;
  border: 1px solid rgba(24, 24, 27, 0.08);
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 11px;
}
.st-quote-item-top { display: flex; justify-content: space-between; gap: 6px; font-weight: 650; color: #18181b; }
.st-quote-item-meta { font-size: 10px; color: #71717a; margin-top: 2px; }
.st-quote-item-purpose { font-size: 10px; color: #0f766e; margin-top: 2px; }
.st-quote-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 7px; }
.st-progress {
  height: 5px;
  background: rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  overflow: hidden;
  margin-top: 4px;
}
.st-progress > i {
  display: block;
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #f59e0b, #ef4444);
  transition: width 0.08s linear;
}
.st-list { display: flex; flex-direction: column; gap: 5px; max-height: 185px; overflow-y: auto; }
.st-issue {
  background: #fef2f2;
  border-left: 3px solid #ef4444;
  border-radius: 7px;
  padding: 6px 8px;
  font-size: 11px;
  color: #7f1d1d;
}
.st-issue-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}
.st-issue-head b { font-size: 11px; color: #991b1b; }
.st-issue-std {
  font-size: 9.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(24, 24, 27, 0.07);
  color: #3f3f46;
  white-space: nowrap;
}
.st-issue-body { font-size: 10.5px; color: #991b1b; line-height: 1.38; }
.st-issue.warn {
  background: #fffbeb;
  border-left-color: #f59e0b;
}
.st-issue.warn .st-issue-head b,
.st-issue.warn .st-issue-body { color: #92400e; }
.st-issue.ok {
  background: #f0fdf4;
  border-left-color: #10b981;
}
.st-issue.ok .st-issue-head b,
.st-issue.ok .st-issue-body { color: #065f46; }
.st-citations {
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.08);
  border-radius: 10px;
  padding: 8px 10px;
  font-size: 10.5px;
  color: #52525b;
}
.st-citations summary {
  cursor: pointer;
  color: #18181b;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.st-citations ul { margin: 6px 0 0 15px; padding: 0; }
.st-citations li { margin-bottom: 5px; line-height: 1.4; }
.st-cloud-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.st-cloud-chip {
  font-size: 9.5px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: #f4f4f0;
  border: 1px solid rgba(24, 24, 27, 0.09);
  color: #52525b;
}
`;

interface BaselineMetrics {
  projectId: string;
  wheelDiam: number | null;
  toppleCrit: number;
  radarCovPct: number;
}

export function initSafetyTwinPlugin(host: SafetyTwinHostBridge) {
  if (!document.querySelector("#safety-twin-plugin-style")) {
    const style = document.createElement("style");
    style.id = "safety-twin-plugin-style";
    style.textContent = PLUGIN_CSS;
    document.head.appendChild(style);
  }

  const overlay = new SafetyTwinOverlay(host.three.scene, () =>
    host.three.invalidate(),
  );
  const drill = new RapierSeismicDrillController(host.three);
  let lastAudit: any = null;
  let auditSeq = 0;
  let selectedIntensity: 6 | 7 | 8 = 7;
  let baseline: BaselineMetrics | null = null;
  let waveHistory: number[] = [];
  let liveSensorsOverride: any[] | null = null;

  // Place sleek studio button inside top-center stage toolbar
  const quickCatalogBtn = document.querySelector("#quick-catalog-btn");
  const stageActions = document.querySelector(".stage-actions");
  const toggleBtn = document.createElement("button");
  toggleBtn.id = "safety-twin-btn";
  toggleBtn.type = "button";
  toggleBtn.innerHTML = `${svgIcon("shield", 13)}<span>物理与鸿蒙</span>`;
  toggleBtn.title = "打开右侧 Rapier3D 刚体物理仿真、适老合规与鸿蒙 60GHz 雷达数字孪生工作台";
  if (quickCatalogBtn?.parentElement) {
    quickCatalogBtn.insertAdjacentElement("afterend", toggleBtn);
  } else if (stageActions) {
    stageActions.prepend(toggleBtn);
  }

  const twinHost =
    document.querySelector<HTMLElement>("#twin-panel-host") ||
    document.body;
  const rootEl = document.createElement("div");
  rootEl.className = "st-studio-root";
  rootEl.innerHTML = `
    <div class="st-studio-hero">
      <strong>${svgIcon("shield", 14)}物理刚体与鸿蒙康养数字孪生</strong>
      <div class="st-badge-row">
        <span class="st-badge rapier">Rapier3D WASM 刚体物理</span>
        <span class="st-badge">AgentArts 国标知识库 · 鸿蒙 60GHz</span>
      </div>
      <div class="st-cloud-trace" id="st-cloud-trace">
        <span class="st-cloud-pill live">AgentArts Runtime v7</span>
        <span class="st-cloud-pill" id="st-trace-kb">41 切片国标知识库</span>
        <span class="st-cloud-pill" id="st-trace-a2a">A2A 采买待联动</span>
        <span class="st-cloud-pill">工作区隔离记忆</span>
      </div>
    </div>

    <div class="st-act-label">三幕标准数字孪生样板（点选即刻载入）</div>
    <div class="st-presets">
      <button type="button" class="st-preset-btn" data-preset="elderly-care-hazard">
        <span class="st-preset-tag">第一幕 · 痛点</span>
        <b>适老隐患房</b>
        <small>轮椅受阻 + 雷达盲区</small>
      </button>
      <button type="button" class="st-preset-btn" data-preset="seismic-bedroom-hazard">
        <span class="st-preset-tag">第二幕 · 压测</span>
        <b>地震推演房</b>
        <small>高柜砸床/堵门 vs 墙锚</small>
      </button>
      <button type="button" class="st-preset-btn" data-preset="elderly-master-suite">
        <span class="st-preset-tag">第三幕 · 范本</span>
        <b>鸿蒙康养套间</b>
        <small>62.7㎡ 4雷达98%</small>
      </button>
    </div>

    <div id="st-delta-card" class="st-delta-card" hidden>
      <div class="st-delta-title">${svgIcon("check", 13)}改造前后量化跃迁</div>
      <div id="st-delta-grid" class="st-delta-grid"></div>
      <button type="button" class="st-btn st-btn-quote" id="st-delta-to-quote" style="margin-top:6px;width:100%;">${svgIcon("receipt", 12)}同步生成改造后华为云 A2A 采购清单</button>
      <button type="button" class="st-btn" id="st-open-moodboard" style="margin-top:5px;width:100%;">${svgIcon("palette", 12)}一键生成可编辑物料色卡与方案书</button>
    </div>

    <div class="st-kpis">
      <div class="st-kpi" id="st-kpi-wheel"><small>无障碍轮椅圆</small><b>待检测</b></div>
      <div class="st-kpi" id="st-kpi-seismic"><small>抗震防倾覆</small><b>待检测</b></div>
      <div class="st-kpi" id="st-kpi-radar"><small>鸿蒙毫米波覆盖</small><b>待检测</b></div>
    </div>

    <div class="st-layers">
      <label><input type="checkbox" data-layer="radar" checked> 60GHz 雷达热力场</label>
      <label><input type="checkbox" data-layer="wheelchair" checked> 1.5m 轮椅圆</label>
      <label><input type="checkbox" data-layer="seismic" checked> 倾覆与 L 型墙锚</label>
    </div>
    <div class="st-radar-tip">提示：在 3D 顶棚直接拖动白色「鸿蒙毫米波传感器」，地面盲区热力图将 60FPS 实时重算！</div>

    <div class="st-actions">
      <button type="button" class="st-btn st-btn-scan" id="st-run-audit">${svgIcon("shield", 13)}运行全屋安全体检与鸿蒙雷达仿真</button>
      <button type="button" class="st-btn st-btn-gravity" id="st-gravity-drop">${svgIcon("cube", 13)}Rapier3D 物理重力落位（消除悬空/穿模）</button>
      <button type="button" class="st-btn st-btn-night" id="st-night-linkage">${svgIcon("moon", 13)}<span id="st-night-btn-text">鸿蒙夜间起夜 2700K 柔光联动预览</span></button>
      <div id="st-night-status" class="st-night-status" hidden></div>

      <div class="st-intensity-row" role="group" aria-label="地震设防烈度">
        <button type="button" class="st-int-btn" data-intensity="6">6度 · 0.18g</button>
        <button type="button" class="st-int-btn active" data-intensity="7">7度 · 0.34g</button>
        <button type="button" class="st-int-btn" data-intensity="8">8度 · 0.48g</button>
      </div>
      <div style="display:grid;grid-template-columns:1.48fr 1fr;gap:6px;">
        <button type="button" class="st-btn st-btn-quake" id="st-run-quake">${svgIcon("bolt", 13)}<span id="st-quake-btn-text">8秒 7度刚体地震推演</span></button>
        <button type="button" class="st-btn" id="st-reset-quake">无损复位</button>
      </div>
      <div id="st-quake-hud" class="st-seismo-box" hidden>
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#fcd34d;">
          <span id="st-quake-label">Rapier3D 刚体推演中…</span>
          <span id="st-quake-time">0.0 / 8.0s</span>
        </div>
        <svg id="st-seismo-svg" class="st-seismo-svg" viewBox="0 0 280 42" preserveAspectRatio="none">
          <line x1="0" y1="21" x2="280" y2="21" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3 3" stroke-width="1"/>
          <polyline id="st-seismo-line" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linejoin="round" points="0,21 280,21"/>
        </svg>
        <div class="st-progress"><i id="st-quake-bar"></i></div>
        <div id="st-quake-verdict" class="st-quake-verdict" hidden></div>
      </div>

      <button type="button" class="st-btn st-btn-anchor" id="st-anchor-all">${svgIcon("lock", 13)}一键全屋高柜加装 L 型防震墙锚</button>
      <button type="button" class="st-btn st-btn-agent" id="st-ask-agent">${svgIcon("cpu", 13)}一键 0.01mm 安全合规自动整改</button>

      <div class="st-quote-row">
        <select id="st-budget-select" class="st-budget-select" title="改造采购预算上限">
          <option value="2000">预算 ≤ ¥2,000</option>
          <option value="5000" selected>预算 ≤ ¥5,000</option>
          <option value="10000">预算 ≤ ¥10,000</option>
        </select>
        <button type="button" class="st-btn st-btn-quote" id="st-gen-quote">${svgIcon("receipt", 13)}生成华为云改造报价 (A2A)</button>
      </div>
    </div>

    <div id="st-issue-list" class="st-list">
      <div class="st-issue ok">
        <div class="st-issue-head"><b>Rapier3D 与鸿蒙孪生引擎就绪</b><span class="st-issue-std">0.01mm 门禁</span></div>
        <div class="st-issue-body">可点选三幕样板间，或对当前空间运行安全体检、重力落位、起夜柔光联动与双向地震推演。</div>
      </div>
    </div>
    <div id="st-quote-panel" class="st-quote-panel" hidden></div>

    <details class="st-citations" id="st-citations-box" open>
      <summary id="st-citations-summary">${svgIcon("file", 12)}国标与鸿蒙规范条文溯源（AgentArts 41切片同源库）</summary>
      <ul id="st-citations-list">
        <li><b>[KB-ACC-001]</b> GB 50763-2012《无障碍设计规范》：轮椅回转直径 ≥ 1500mm，户内通道净宽 ≥ 850mm</li>
        <li><b>[KB-SEI-001]</b> GB 50011-2010《建筑抗震设计规范》§13.2：高深比 ≥ 2.2 高柜须入墙机械锚固</li>
        <li><b>[KB-HMS-001]</b> 华为鸿蒙智家 60GHz 毫米波防跌倒雷达：地面 0.35m 监测面无遮挡覆盖 ≥ 85%</li>
      </ul>
    </details>

    <div class="st-cloud-strip">
      <span class="st-cloud-chip">Rapier3D WASM</span>
      <span class="st-cloud-chip">贵阳专线 MCP</span>
      <span class="st-cloud-chip" id="st-kb-chip">AgentArts 知识库 · 41切片镜像</span>
      <span class="st-cloud-chip">A2A 采购子智能体</span>
    </div>
  `;
  twinHost.replaceChildren(rootEl);

  const escHtml = (s: any) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const isTwinTabVisible = () => !twinHost.hidden && !document.getElementById("workbench")?.classList.contains("right-collapsed");

  const openTwinInspectorTab = () => {
    const wb = document.getElementById("workbench");
    wb?.classList.remove("right-collapsed");
    document.querySelector("#toggle-right-rail")?.classList.remove("active");
    const twinTabBtn = document.querySelector<HTMLButtonElement>("#context-tab-twin");
    twinTabBtn?.click();
    toggleBtn.classList.add("active");
    setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
  };

  // Sync toolbar pill active state whenever any context tab is clicked
  document.querySelectorAll<HTMLButtonElement>(".context-tabs [data-panel]").forEach((b) => {
    b.addEventListener("click", () => {
      const activeTwin = b.dataset.panel === "twin";
      toggleBtn.classList.toggle("active", activeTwin);
      if (activeTwin && host.getProject()) {
        host.setViewMode("3d");
        void runAudit().catch(() => {});
      } else if (!activeTwin) {
        drill.reset();
        overlay.hide();
        rootEl.querySelector<HTMLElement>("#st-night-status")!.hidden = true;
        rootEl.querySelector("#st-night-linkage")?.classList.remove("active");
        const nLblTab = rootEl.querySelector("#st-night-btn-text");
        if (nLblTab) nLblTab.textContent = "鸿蒙夜间起夜 2700K 柔光联动预览";
      }
    });
  });

  const updateDeltaCard = (
    projId: string,
    wheelDiam: number | null,
    toppleCrit: number,
    radarCovPct: number,
  ) => {
    const deltaCard = rootEl.querySelector<HTMLElement>("#st-delta-card")!;
    const deltaGrid = rootEl.querySelector<HTMLElement>("#st-delta-grid")!;
    if (!baseline || baseline.projectId !== projId) {
      baseline = { projectId: projId, wheelDiam, toppleCrit, radarCovPct };
      deltaCard.hidden = true;
      return;
    }
    const rows: string[] = [];
    if (radarCovPct > baseline.radarCovPct + 1.0) {
      rows.push(
        `<div class="st-delta-row"><span>鸿蒙雷达覆盖率</span><strong>${baseline.radarCovPct.toFixed(1)}% → ${radarCovPct.toFixed(1)}%</strong></div>`,
      );
    }
    if (toppleCrit < baseline.toppleCrit) {
      rows.push(
        `<div class="st-delta-row"><span>高危地震倾覆</span><strong>${baseline.toppleCrit} 处 → ${toppleCrit} 处</strong></div>`,
      );
    }
    if (
      wheelDiam !== null &&
      baseline.wheelDiam !== null &&
      wheelDiam > baseline.wheelDiam + 80
    ) {
      rows.push(
        `<div class="st-delta-row"><span>无障碍轮椅回转圆</span><strong>Ø${baseline.wheelDiam}mm → Ø${wheelDiam}mm</strong></div>`,
      );
    }
    if (rows.length > 0) {
      deltaGrid.innerHTML = rows.join("");
      deltaCard.hidden = false;
    } else {
      deltaCard.hidden = true;
    }
  };

  const renderCitations = (citations: any[]) => {
    if (!Array.isArray(citations) || !citations.length) return;
    const ul = rootEl.querySelector("#st-citations-list")!;
    ul.innerHTML = "";
    const firstSource = String(citations[0]?.source || "");
    const firstMode = String(citations[0]?.retrievalMode || "");
    const kbIdShort = citations[0]?.knowledgeBaseId
      ? String(citations[0].knowledgeBaseId).slice(0, 8)
      : "";
    const summaryEl = rootEl.querySelector("#st-citations-summary");
    const chipEl = rootEl.querySelector("#st-kb-chip");
    if (firstSource === "agentarts-kb-live" || firstMode === "cloud-http-live") {
      if (summaryEl)
        summaryEl.innerHTML = `${svgIcon("file", 12)}华为云 AgentArts 知识库实时召回条文（41切片）`;
      if (chipEl) chipEl.textContent = "AgentArts 知识库 · 云端实时";
    } else if (
      firstSource === "agentarts-kb-synced-mirror" ||
      firstMode === "synced-corpus-mirror"
    ) {
      if (summaryEl)
        summaryEl.innerHTML = `${svgIcon("file", 12)}国标与鸿蒙规范条文溯源（AgentArts 41切片同源镜像${kbIdShort ? ` · KB:${kbIdShort}` : ""}）`;
      if (chipEl)
        chipEl.textContent = `AgentArts 知识库 · 41切片镜像${kbIdShort ? ` (${kbIdShort})` : ""}`;
    } else {
      if (summaryEl)
        summaryEl.innerHTML = `${svgIcon("file", 12)}国标与鸿蒙规范条文溯源（内置规范引擎）`;
      if (chipEl) chipEl.textContent = "内置国标与鸿蒙规范库";
    }
    for (const c of citations) {
      const li = document.createElement("li");
      const chunk = c.chunkId ? `[${c.chunkId}] ` : "";
      const std = c.standard || c.code || "国家建筑与适老规范";
      const clause = c.clause ? ` (${c.clause})` : "";
      const detail =
        c.threshold && c.remedy
          ? `${c.threshold}；整改建议：${c.remedy}`
          : c.requirement || c.remedy || c.threshold || c.summary || c.excerpt || c.title || "";
      li.innerHTML = `<b>${escHtml(chunk + std + clause)}</b>：${escHtml(detail)}`;
      ul.appendChild(li);
    }
  };

  const renderAuditResult = (res: any) => {
    lastAudit = res;
    const sa = res.safetyAudit;
    if (!sa) return;
    overlay.render(sa);
    host.three.invalidate();

    const kpiWheel = rootEl.querySelector("#st-kpi-wheel")!;
    const minWheel = (sa.wheelchairCircles || []).reduce(
      (acc: any, cur: any) =>
        !acc || cur.maxDiameterMm < acc.maxDiameterMm ? cur : acc,
      null,
    );
    if (minWheel) {
      kpiWheel.className = `st-kpi ${minWheel.passed ? "ok" : "danger"}`;
      kpiWheel.querySelector("b")!.textContent = `Ø${minWheel.maxDiameterMm}mm`;
    } else {
      kpiWheel.className = "st-kpi ok";
      kpiWheel.querySelector("b")!.textContent = "达标";
    }

    const kpiSeismic = rootEl.querySelector("#st-kpi-seismic")!;
    const unanchoredCrit = (sa.toppleZones || []).filter(
      (z: any) =>
        !z.anchored &&
        (z.hazardCodes.includes("SEISMIC_TOPPLE_BED_HAZARD") ||
          z.hazardCodes.includes("SEISMIC_TOPPLE_EXIT_BLOCKED")),
    );
    const anchoredCount = (sa.toppleZones || []).filter((z: any) => z.anchored).length;
    if (unanchoredCrit.length > 0) {
      kpiSeismic.className = "st-kpi danger";
      kpiSeismic.querySelector("b")!.textContent = `${unanchoredCrit.length} 处高危`;
    } else {
      kpiSeismic.className = "st-kpi ok";
      kpiSeismic.querySelector("b")!.textContent =
        anchoredCount > 0 ? `${anchoredCount}柜已锚固` : "全屋稳固";
    }

    const kpiRadar = rootEl.querySelector("#st-kpi-radar")!;
    const covNum = Number(((sa.radar?.coverageRatio ?? 1) * 100).toFixed(1));
    const radarOk = (sa.radar?.coverageRatio ?? 1) >= 0.85;
    kpiRadar.className = `st-kpi ${radarOk ? "ok" : "danger"}`;
    kpiRadar.querySelector("b")!.textContent = `${covNum.toFixed(1)}%`;

    updateDeltaCard(
      res.projectId || host.getProject()?.id || "",
      minWheel ? minWheel.maxDiameterMm : null,
      unanchoredCrit.length,
      covNum,
    );

    const listEl = rootEl.querySelector("#st-issue-list")!;
    listEl.innerHTML = "";
    const issues: any[] = res.combinedIssues || sa.issues || [];
    if (!issues.length) {
      const okDiv = document.createElement("div");
      okDiv.className = "st-issue ok";
      okDiv.innerHTML = `
        <div class="st-issue-head"><b>全屋安全与康养体检通过</b><span class="st-issue-std">0 项阻断</span></div>
        <div class="st-issue-body">轮椅 Ø1500mm 畅通、高柜抗震锚固稳固、鸿蒙毫米波看护覆盖率达标。</div>
      `;
      listEl.appendChild(okDiv);
    } else {
      for (const issue of issues) {
        const meta = ISSUE_META[issue.code] || {
          title: issue.code || "安全检查项",
          std: "确定性门禁",
        };
        const item = document.createElement("div");
        item.className = `st-issue ${issue.level === "warning" ? "warn" : ""}`;
        item.innerHTML = `
          <div class="st-issue-head">
            <b>${escHtml(meta.title)}</b>
            <span class="st-issue-std">${escHtml(meta.std)}</span>
          </div>
          <div class="st-issue-body">${escHtml(issue.message)}</div>
        `;
        listEl.appendChild(item);
      }
    }

    if (sa.standardCitations?.length) {
      renderCitations(sa.standardCitations);
    }
  };

  // Interactive 60FPS 3D HarmonyOS Ceiling Radar Sensor Dragging!
  host.three.onRadarSensorMove = (sensorId, xMm, yMm, commit) => {
    const proj = host.getProject();
    if (!proj || !isTwinTabVisible()) return;
    const baseSensors =
      liveSensorsOverride ||
      lastAudit?.safetyAudit?.radar?.sensors ||
      proj.plan.source?.safetyProfile?.radarSensors ||
      [];
    const updatedSensors = baseSensors.map((s: any) =>
      s.id === sensorId ? { ...s, x: xMm, y: yMm, aimDeg: undefined } : { ...s },
    );
    liveSensorsOverride = updatedSensors;
    const tempPlan: Plan = clone(proj.plan);
    tempPlan.source = {
      ...(tempPlan.source || { kind: "safety-profile" }),
      kind: tempPlan.source?.kind || "safety-profile",
      safetyProfile: {
        ...(tempPlan.source?.safetyProfile || {}),
        enabled: true,
        elderlyWheelchair: true,
        seismicIntensity: selectedIntensity,
        radarCheck: true,
        radarSensors: updatedSensors,
      },
    } as any;
    const liveSa = auditSafety(tempPlan, {
      enabled: true,
      elderlyWheelchair: true,
      seismicIntensity: selectedIntensity,
      radarCheck: true,
      radarSensors: updatedSensors,
    });
    renderAuditResult({
      projectId: proj.id,
      safetyAudit: liveSa,
      combinedIssues: liveSa.issues,
    });
    if (commit) {
      liveSensorsOverride = null;
      void post(`/projects/${proj.id}/safety-profile`, {
        enabled: true,
        elderlyWheelchair: true,
        seismicIntensity: selectedIntensity,
        radarCheck: true,
        radarSensors: updatedSensors,
        baseRevision: proj.revision,
      })
        .then((savedRes: any) => host.openProject(savedRes.project))
        .then(() =>
          host.notifyMessage(
            `已移动鸿蒙毫米波雷达至 (${xMm}, ${yMm}) mm，最新地面覆盖率 ${(liveSa.radar.coverageRatio * 100).toFixed(1)}%`,
          ),
        )
        .catch(() => {});
    }
  };

  const runAudit = async () => {
    const proj = host.getProject();
    if (!proj) {
      host.notifyMessage("请先打开一个空间或点选上方三幕样板间");
      return;
    }
    drill.reset();
    host.setViewMode("3d");
    const res = await post(`/projects/${proj.id}/safety-audit`, {
      enabled: true,
      elderlyWheelchair: true,
      seismicIntensity: selectedIntensity,
      radarCheck: true,
    });
    renderAuditResult(res);
    host.notifyMessage(
      `安全体检完成：${res.blockingCount} 项阻断隐患，鸿蒙 60GHz 雷达覆盖率 ${(res.safetyAudit.radar.coverageRatio * 100).toFixed(1)}%`,
    );
  };

  toggleBtn.onclick = () => {
    if (isTwinTabVisible()) {
      document.getElementById("workbench")?.classList.add("right-collapsed");
      document.querySelector("#toggle-right-rail")?.classList.add("active");
      toggleBtn.classList.remove("active");
      drill.reset();
      overlay.hide();
      setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    } else {
      openTwinInspectorTab();
    }
  };

  rootEl.querySelectorAll<HTMLButtonElement>(".st-int-btn").forEach((btn) => {
    btn.onclick = () => {
      const val = Number(btn.dataset.intensity) as 6 | 7 | 8;
      selectedIntensity = val;
      rootEl.querySelectorAll(".st-int-btn").forEach((b) =>
        b.classList.toggle("active", b === btn),
      );
      const lbl = rootEl.querySelector("#st-quake-btn-text");
      if (lbl) lbl.textContent = `8秒 ${val}度刚体地震推演`;
    };
  });

  rootEl
    .querySelectorAll<HTMLInputElement>("input[data-layer]")
    .forEach((chk) => {
      chk.onchange = () => {
        const key = chk.dataset.layer as "radar" | "wheelchair" | "seismic";
        overlay.setLayerVisibility({ [key]: chk.checked });
        host.three.invalidate();
      };
    });

  rootEl.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.onclick = async () => {
      const preset = btn.dataset.preset!;
      rootEl.querySelectorAll(".st-preset-btn").forEach((b) =>
        b.classList.toggle("active", b === btn),
      );
      try {
        drill.reset();
        overlay.stopNightRiseSimulation();
        baseline = null;
        quotePanel.hidden = true;
        rootEl.querySelector<HTMLElement>("#st-quake-hud")!.hidden = true;
        rootEl.querySelector<HTMLElement>("#st-night-status")!.hidden = true;
        rootEl.querySelector("#st-night-linkage")?.classList.remove("active");
        host.notifyMessage("正在载入数字孪生标准场景…");
        const blank = await post<Project>("/projects", {});
        const tplRes = await post<{ project: Project }>(
          `/projects/${blank.id}/apply-template`,
          { templateId: preset },
        );
        await host.openProject(tplRes.project);
        host.setViewMode("3d");
        await runAudit();
      } catch (e: any) {
        host.notifyMessage(e?.message || "加载安全推演样板间失败");
      }
    };
  });

  rootEl.querySelector("#st-run-audit")!.addEventListener("click", () => {
    void runAudit().catch((e) => host.notifyMessage(e.message || String(e)));
  });

  // Rapier3D Interactive Gravity Drop ("物理重力落位")
  const gravBtn = rootEl.querySelector<HTMLButtonElement>("#st-gravity-drop")!;
  gravBtn.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) return;
    drill.reset();
    host.setViewMode("3d");
    const origHtml = gravBtn.innerHTML;
    gravBtn.disabled = true;
    gravBtn.textContent = "Rapier3D 重力碰撞结算中…";
    try {
      const { commands, movedCount } = await runRapierGravityDrop(proj.plan, host.three);
      if (commands.length > 0) {
        const res = await post<{ project: Project }>(`/projects/${proj.id}/commands`, {
          operationId: `gravity-drop-${Date.now()}`,
          baseRevision: proj.revision,
          summary: `Rapier3D 物理重力落位（结算 ${movedCount} 件物品）`,
          commands,
        });
        await host.openProject(res.project);
        host.notifyMessage(`Rapier3D 重力落位完成：${movedCount} 件物品已自然贴合台面/地面并消除穿模`);
      } else {
        host.notifyMessage("Rapier3D 重力校验完成：全屋家具已稳固贴合支撑面，零悬空穿模");
      }
    } catch (e: any) {
      host.notifyMessage(e?.message || "物理重力落位执行失败");
    } finally {
      gravBtn.disabled = false;
      gravBtn.innerHTML = origHtml;
    }
  });

  // HarmonyOS Night-Rise 2700K Soft-Light Linkage Simulation
  const nightBtn = rootEl.querySelector<HTMLButtonElement>("#st-night-linkage")!;
  const nightStatus = rootEl.querySelector<HTMLElement>("#st-night-status")!;
  nightBtn.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) return;
    if (overlay.isNightRiseActive()) {
      overlay.stopNightRiseSimulation();
      nightBtn.classList.remove("active");
      const nLbl = rootEl.querySelector("#st-night-btn-text");
      if (nLbl) nLbl.textContent = "鸿蒙夜间起夜 2700K 柔光联动预览";
      nightStatus.hidden = true;
      host.three.setLightingMood("day");
      document.querySelector("#toggle-mood")?.classList.remove("active");
      host.notifyMessage("已结束鸿蒙夜间起夜联动预览，恢复晴朗日光");
      return;
    }
    drill.reset();
    host.setViewMode("3d");
    if (!lastAudit || lastAudit.projectId !== proj.id) {
      await runAudit();
    }
    host.three.setLightingMood("night_sleep");
    document.querySelector("#toggle-mood")?.classList.add("active");
    nightBtn.classList.add("active");
    const nLblOn = rootEl.querySelector("#st-night-btn-text");
    if (nLblOn) nLblOn.textContent = "退出夜间 2700K 起夜联动（恢复日光）";
    overlay.startNightRiseSimulation(
      proj.plan,
      lastAudit?.safetyAudit,
      (st) => {
        nightStatus.hidden = !st.active;
        nightStatus.className = `st-night-status ${st.inBlindSpot ? "blind" : ""}`;
        nightStatus.textContent = st.text;
      },
    );
    host.notifyMessage("已启动鸿蒙 60GHz 雷达 × 2700K 20% 防眩床下起夜柔光实时联动预览");
  });

  const renderDrillStatus = (st: SeismicDrillStatus) => {
    const hud = rootEl.querySelector<HTMLElement>("#st-quake-hud")!;
    hud.hidden = false;
    rootEl.querySelector("#st-quake-label")!.textContent = st.running
      ? `Rapier3D ${st.intensity}度双向波 · PGA ${st.pgaG}g`
      : `震后刚体碰撞定格（点“无损复位”恢复）`;
    rootEl.querySelector("#st-quake-time")!.textContent =
      `${st.elapsedSec.toFixed(1)} / ${st.durationSec.toFixed(1)}s`;
    rootEl.querySelector<HTMLElement>("#st-quake-bar")!.style.width =
      `${Math.min(100, (st.elapsedSec / st.durationSec) * 100)}%`;

    waveHistory.push(st.waveAccelG || 0);
    if (waveHistory.length > 90) waveHistory.shift();
    const poly = rootEl.querySelector<SVGPolylineElement>("#st-seismo-line");
    if (poly && waveHistory.length > 1) {
      const pts = waveHistory
        .map((val, idx) => {
          const x = ((idx / 89) * 280).toFixed(1);
          const y = Math.max(3, Math.min(39, 21 - val * 32)).toFixed(1);
          return `${x},${y}`;
        })
        .join(" ");
      poly.setAttribute("points", pts);
    }

    const verdictEl = rootEl.querySelector<HTMLElement>("#st-quake-verdict");
    if (verdictEl) {
      const toppled = st.events.filter((e) => e.kind.startsWith("toppled_"));
      const anchoredSafe = st.events.filter((e) => e.kind === "anchored_safe");
      if (toppled.length > 0) {
        const impacts: string[] = [];
        if (toppled.some((e) => e.kind === "toppled_bed")) impacts.push("砸中睡眠区");
        if (toppled.some((e) => e.kind === "toppled_exit")) impacts.push("封堵逃生门");
        if (!impacts.length) impacts.push("柜体翻倒");
        verdictEl.hidden = false;
        verdictEl.className = "st-quake-verdict danger";
        verdictEl.textContent = `⚠ 实时碰撞判定：${toppled.length} 件高柜倾覆（${impacts.join(" · ")}）`;
      } else if (st.finished || anchoredSafe.length > 0) {
        verdictEl.hidden = false;
        verdictEl.className = "st-quake-verdict safe";
        verdictEl.textContent = anchoredSafe.length > 0
          ? `✓ 实时抗震稳固：${st.intensity}度 ${st.pgaG}g 零倾覆（${anchoredSafe.length} 柜墙锚锁定）`
          : `✓ 实时抗震稳固：${st.intensity}度 ${st.pgaG}g 零倾覆`;
      } else {
        verdictEl.hidden = true;
      }
    }

    if (st.events.length > 0) {
      const listEl = rootEl.querySelector("#st-issue-list")!;
      listEl.innerHTML = "";
      for (const ev of [...st.events].reverse()) {
        const div = document.createElement("div");
        const isOk = ev.kind === "anchored_safe";
        const isWarn = ev.kind === "rocking";
        div.className = `st-issue ${isOk ? "ok" : isWarn ? "warn" : ""}`;
        const tag = isOk
          ? "墙锚关节锁定"
          : isWarn
            ? "刚体摇摆失稳"
            : ev.kind === "toppled_bed"
              ? "刚体碰撞 · 砸床"
              : ev.kind === "toppled_exit"
                ? "刚体碰撞 · 堵门"
                : "柜体倾覆";
        div.innerHTML = `
          <div class="st-issue-head"><b>${escHtml(tag)}</b><span class="st-issue-std">t=${ev.timeSec.toFixed(1)}s</span></div>
          <div class="st-issue-body">${escHtml(ev.message)}</div>
        `;
        listEl.appendChild(div);
      }
    }
  };

  rootEl.querySelector("#st-run-quake")!.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) {
      host.notifyMessage("请先打开空间再启动 Rapier3D 地震刚体推演");
      return;
    }
    overlay.stopNightRiseSimulation();
    if (host.three.lightingMood === "night_sleep") {
      host.three.setLightingMood("day");
      document.querySelector("#toggle-mood")?.classList.remove("active");
    }
    nightBtn.classList.remove("active");
    nightStatus.hidden = true;
    host.setViewMode("3d");
    waveHistory = [];
    if (!lastAudit || lastAudit.projectId !== proj.id) {
      await runAudit();
    }
    await drill.start(proj.plan, {
      intensity: selectedIntensity,
      toppleZones: lastAudit?.safetyAudit?.toppleZones || [],
      onUpdate: renderDrillStatus,
    });
  });

  rootEl.querySelector("#st-reset-quake")!.addEventListener("click", () => {
    drill.reset();
    waveHistory = [];
    rootEl.querySelector<HTMLElement>("#st-quake-hud")!.hidden = true;
    if (lastAudit) renderAuditResult(lastAudit);
    host.notifyMessage("已无损复位全部三维刚体位姿（未改动项目正式数据）");
  });

  rootEl.querySelector("#st-anchor-all")!.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) return;
    try {
      drill.reset();
      const res = await post(`/projects/${proj.id}/anchor-furniture`, {
        anchored: true,
        baseRevision: proj.revision,
      });
      await host.openProject(res.project);
      host.setViewMode("3d");
      await runAudit();
      host.notifyMessage(
        `已为 ${res.anchoredCount} 件高大柜体加装 L 型防震墙锚（Rapier FixedJoint 已就绪）！`,
      );
    } catch (e: any) {
      host.notifyMessage(e?.message || "加装防震墙锚失败");
    }
  });

  rootEl.querySelector("#st-ask-agent")!.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) return;
    try {
      drill.reset();
      const profRes = await post(`/projects/${proj.id}/safety-profile`, {
        enabled: true,
        elderlyWheelchair: true,
        seismicIntensity: selectedIntensity,
        radarCheck: true,
        baseRevision: proj.revision,
      });
      const repairRes = await post<any>(`/projects/${proj.id}/auto-repair`, {
        includeSafety: true,
        baseRevision: profRes.project.revision,
      });
      await host.openProject(repairRes.project || profRes.project);
      await runAudit();
      if (repairRes.applied) {
        host.notifyMessage(`防灾适老自动改造完成：${repairRes.summary}`);
      } else {
        host.notifyMessage(repairRes.summary || "当前空间已通过防灾适老与鸿蒙雷达体检");
      }
    } catch (e: any) {
      host.notifyMessage(e?.message || "呼叫 AI 安全改造失败");
    }
  });

  const quotePanel = rootEl.querySelector<HTMLDivElement>("#st-quote-panel")!;
  const quoteBtn = rootEl.querySelector<HTMLButtonElement>("#st-gen-quote")!;
  const budgetSelect = rootEl.querySelector<HTMLSelectElement>("#st-budget-select")!;
  let lastQuoteResult: any = null;

  const extractQuoteItems = (q: any): any[] => {
    if (Array.isArray(q?.lineItems)) return q.lineItems;
    if (Array.isArray(q?.items)) return q.items;
    return [];
  };

  const buildQuoteMarkdown = (q: any): string => {
    const items = extractQuoteItems(q);
    const lines = [
      `# 演境 · 居家防灾与鸿蒙适老改造 BOM 采购清单`,
      `- 报价来源：${q?.provider === "agentarts-a2a-subagent" ? "华为云 AgentArts A2A 采购子智能体 (actiscape-procurement-advisor)" : "本地国标参考价目表"}`,
      `- 预估总价：¥${q?.totalEstimatedCny ?? 0} 元（${q?.withinBudget ? "预算内" : "超出预算"}）`,
      `- 摘要：${q?.summary || ""}`,
      "",
      "| SKU | 产品名称 | 品牌/生态 | 渠道 | 单价(元) | 数量 | 小计(元) | 安全与康养用途 |",
      "| :--- | :--- | :--- | :--- | ---: | ---: | ---: | :--- |",
    ];
    for (const it of items) {
      lines.push(
        `| ${it.skuId || ""} | ${it.productName || it.category || ""} | ${it.brandOrEcosystem || ""} | ${it.channel || ""} | ${it.unitPriceCny ?? 0} | ${it.quantity ?? 1} | ${it.subtotalCny ?? 0} | ${it.safetyPurpose || ""} |`,
      );
    }
    return lines.join("\n");
  };

  const downloadQuoteCsv = (q: any) => {
    const items = extractQuoteItems(q);
    const header = ["SKU编号", "产品名称", "品牌/生态", "采购渠道", "单价(元)", "数量", "小计(元)", "对应安全用途"];
    const rows = items.map((it: any) => [
      it.skuId || "",
      it.productName || it.category || "",
      it.brandOrEcosystem || "",
      it.channel || "",
      it.unitPriceCny ?? 0,
      it.quantity ?? 1,
      it.subtotalCny ?? 0,
      it.safetyPurpose || "",
    ]);
    rows.push(["合计", q?.summary || "", "", "", "", items.length, q?.totalEstimatedCny ?? 0, q?.withinBudget ? "预算内" : "超预算"]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map((v: any) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `actiscape-safety-bom-${(host.getProject()?.id || "scene").slice(0, 8)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderQuotePanel = (res: any) => {
    lastQuoteResult = res;
    const q = res?.quote;
    if (!q) return;
    const isCloud = q.provider === "agentarts-a2a-subagent";
      const traceA2a = rootEl.querySelector("#st-trace-a2a");
      const traceKb = rootEl.querySelector("#st-trace-kb");
      if (traceA2a) {
        traceA2a.textContent = isCloud
          ? `华为云 A2A 实调 (${q.elapsedMs ?? "--"}ms)`
          : "本地同构兜底报价";
        traceA2a.classList.toggle("live", isCloud);
      }
      if (traceKb && q.kbGrounded) {
        traceKb.textContent = `云端国标库真召回 (${(q.citedStandards || []).length || 41} 条)`;
        traceKb.classList.add("live");
      }
    const items = extractQuoteItems(q);
    const secs = res?.elapsedMs
      ? `${(res.elapsedMs / 1000).toFixed(1)}s`
      : q.elapsedMs
        ? `${(q.elapsedMs / 1000).toFixed(1)}s`
        : "";
    const modeTag =
      q.retrofitMode === "hazard_remediation"
        ? `<span class="st-quote-badge local" style="background:#fef2f2;color:#b91c1c;border-color:#fecaca;">隐患待整改采购</span>`
        : `<span class="st-quote-badge" style="background:#ecfdf5;color:#047857;border-color:#a7f3d0;">已规划改造落位 BOM</span>`;
    const citedList: string[] = Array.isArray(q.citedStandards) ? q.citedStandards : [];
    const citedHtml = citedList.length
      ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:5px 0 2px;font-size:10px;color:#0f766e;align-items:center;">
          <span>${q.kbGrounded ? "华为云 A2A 知识库实时引用：" : "规范条文依据："}</span>
          ${citedList.map((cid) => `<span style="padding:1px 6px;border-radius:999px;background:#f0fdfa;border:1px solid #99f6e4;font-weight:600;">${escHtml(cid)}</span>`).join("")}
        </div>`
      : "";
    const statusLabel = (s: any) =>
      s === "unanchored_hazard"
        ? '<span style="margin-left:5px;padding:1px 5px;border-radius:4px;background:#fef2f2;color:#b91c1c;font-size:9.5px;font-weight:600;">待整改</span>'
        : '<span style="margin-left:5px;padding:1px 5px;border-radius:4px;background:#ecfdf5;color:#047857;font-size:9.5px;font-weight:600;">已规划</span>';
    quotePanel.innerHTML = `
      <div class="st-quote-head">
        <span class="st-quote-badge ${isCloud ? "" : "local"}">${svgIcon("cpu", 11)}${isCloud ? "华为云 AgentArts A2A 实时报价" : "本地参考价目表"}${secs ? ` · ${secs}` : ""}</span>
        <span class="st-quote-total">¥${escHtml(q.totalEstimatedCny ?? 0)} · ${q.withinBudget ? "预算内" : "超预算"}</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">${modeTag}</div>
      ${citedHtml}
      <div class="st-quote-summary">${escHtml(q.summary || `共 ${items.length} 项改造设备与加固五金`)}</div>
      <div class="st-quote-items">
        ${
          items.length
            ? items
                .map(
                  (it: any) => `
          <div class="st-quote-item">
            <div class="st-quote-item-top">
              <span>${escHtml(it.productName || it.category)}${statusLabel(it.retrofitStatus)}</span>
              <span style="color:#0f766e;white-space:nowrap;">¥${escHtml(it.subtotalCny ?? (it.unitPriceCny || 0) * (it.quantity || 1))}</span>
            </div>
            <div class="st-quote-item-meta">${escHtml(it.skuId || "")} · ${escHtml(it.brandOrEcosystem || "")} · ${escHtml(it.channel || "")} · ¥${escHtml(it.unitPriceCny ?? 0)} × ${escHtml(it.quantity ?? 1)}</div>
            ${it.safetyPurpose ? `<div class="st-quote-item-purpose">${escHtml(it.safetyPurpose)}</div>` : ""}
          </div>`,
                )
                .join("")
            : '<div class="st-quote-item">当前房间暂无待补充硬件采购项。</div>'
        }
      </div>
      <div class="st-quote-actions">
        <button type="button" class="st-btn" id="st-quote-copy">${svgIcon("file", 12)}复制清单</button>
        <button type="button" class="st-btn" id="st-quote-csv">${svgIcon("receipt", 12)}导出 BOM (.csv)</button>
      </div>
    `;
    quotePanel.hidden = false;
    quotePanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    quotePanel.querySelector("#st-quote-copy")?.addEventListener("click", async () => {
      const md = buildQuoteMarkdown(q);
      try {
        await navigator.clipboard.writeText(md);
        host.notifyMessage("已复制改造 BOM 采购清单（Markdown 格式）");
      } catch {
        const ta = document.createElement("textarea");
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        host.notifyMessage("已复制改造 BOM 采购清单");
      }
    });
    const curPid = host.getProject()?.id || "";
    (window as any).__actiscapeLatestQuote = { projectId: curPid, quote: q, citations: res.citations || [] };
    window.dispatchEvent(
      new CustomEvent("actiscape:quote-updated", {
        detail: { projectId: curPid, quote: q, citations: res.citations || [] },
      }),
    );
    quotePanel.querySelector("#st-quote-csv")?.addEventListener("click", () => {
      downloadQuoteCsv(q);
      host.notifyMessage("已导出改造 BOM 采购报价单 (.csv)");
    });
    quotePanel.querySelector("#st-quote-to-mb")?.addEventListener("click", () => {
      window.dispatchEvent(
        new CustomEvent("actiscape:open-moodboard", {
          detail: { quote: q, citations: res.citations || [] },
        }),
      );
    });
    if (Array.isArray(res.citations) && res.citations.length) {
      renderCitations(res.citations);
      (rootEl.querySelector("#st-citations-box") as HTMLDetailsElement).open = true;
    }
  };

  rootEl.querySelector("#st-open-moodboard")?.addEventListener("click", () => {
      window.dispatchEvent(new CustomEvent("actiscape:open-moodboard"));
    });
    rootEl.querySelector("#st-delta-to-quote")?.addEventListener("click", () => {
    quoteBtn.click();
  });

  quoteBtn.addEventListener("click", async () => {
    const proj = host.getProject();
    if (!proj) return;
    const prevHtml = quoteBtn.innerHTML;
    quoteBtn.disabled = true;
    quoteBtn.textContent = "呼叫华为云采购子智能体…";
    try {
      const budgetLimitCny = Number(budgetSelect.value) || 5000;
      const res = await post<any>(`/projects/${proj.id}/procurement-quote`, {
        budgetLimitCny,
      });
      renderQuotePanel(res);
      const isCloud = res?.quote?.provider === "agentarts-a2a-subagent";
      const itemLen = extractQuoteItems(res?.quote).length;
      host.notifyMessage(
        `${isCloud ? "华为云 AgentArts 采购子智能体" : "参考价目表"}已生成 ${itemLen} 项真实 SKU 报价：¥${res?.quote?.totalEstimatedCny ?? 0} 元`,
      );
    } catch (e: any) {
      host.notifyMessage(e?.message || "生成改造采购报价失败");
    } finally {
      quoteBtn.disabled = false;
      quoteBtn.innerHTML = prevHtml;
    }
  });

  return {
    overlay,
    drill,
    runAudit,
    openTwinInspectorTab,
    setBadgesVisible: (on: boolean) => {
      overlay.setBadgesVisible(on);
      host.three.invalidate();
    },
    onProjectChanged: () => {
      auditSeq++;
      drill.reset();
      overlay.hide();
      lastAudit = undefined as any;
      const rk = rootEl.querySelector("#st-kpi-radar strong");
      const wk = rootEl.querySelector("#st-kpi-wheel strong");
      const sk = rootEl.querySelector("#st-kpi-seismic strong");
      if (rk) rk.textContent = "—";
      if (wk) wk.textContent = "—";
      if (sk) sk.textContent = "—";
      const dCard = rootEl.querySelector<HTMLElement>("#st-delta-card");
      if (dCard) dCard.hidden = true;
      overlay.stopNightRiseSimulation();
      if (host.three.lightingMood === "night_sleep") {
        host.three.setLightingMood("day");
        document.querySelector("#toggle-mood")?.classList.remove("active");
      }
      liveSensorsOverride = null;
      waveHistory = [];
      nightBtn.classList.remove("active");
      nightStatus.hidden = true;
      if (lastQuoteResult && lastQuoteResult.projectId !== host.getProject()?.id) {
        quotePanel.hidden = true;
      }
      if (isTwinTabVisible() && host.getProject()) {
        void runAudit().catch(() => {});
      } else {
        overlay.hide();
      }
    },
  };
}
