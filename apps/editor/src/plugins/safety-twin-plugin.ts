import { HarmonyDevices3DController, HARMONY_SCENE_MODES, type HarmonySceneMode } from "./harmony-devices-3d.js";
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
  WHEELCHAIR_TURNING_BLOCKED: { title: "轮椅原地转身空间不足", std: "GB 50763-2012" },
  WHEELCHAIR_CORRIDOR_BLOCKED: { title: "过道净宽偏窄（不足 0.85 米）", std: "GB 50763 §3.5.3" },
  SEISMIC_TOPPLE_BED_HAZARD: { title: "高柜震时倾覆砸床高危", std: "GB 50011 §13.2" },
  SEISMIC_TOPPLE_EXIT_BLOCKED: { title: "高柜倒伏封堵逃生通道", std: "GB 50011 §13.2" },
  SEISMIC_UNANCHORED_CABINET: { title: "高柜未做靠墙防倒固定", std: "GB 50011 §13.2" },
  SENSOR_BLIND_SPOT: { title: "顶装看护感应器视线受挡", std: "居家看护建议" },
  "CIR-02": { title: "室内主通行净宽不足", std: "GB 50096" },
  DOORWAY_BLOCKED: { title: "逃生门洞开启净空被占用", std: "建筑安全规范" },
  DOOR_CABINET_CONFLICT: { title: "门扇与高柜开启扇区冲突", std: "建筑安全规范" },
  OPENABLE_FRONT_BLOCKED: { title: "柜门前向开启净空受阻", std: "人体工学净空" },
};

const PLUGIN_CSS = `
#safety-twin-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 9px;
  padding: 0 12px;
  height: 35px;
  font-size: 12.5px;
  font-weight: 600;
  border: 1px solid rgba(140, 90, 60, 0.28);
  background: #faf9f5;
  color: #18181b;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.16s ease;
}
#safety-twin-btn:hover {
  background: #f3ece5;
  border-color: rgba(24, 24, 27, 0.45);
}
#safety-twin-btn.active {
  background: #18181b;
  color: #ffffff;
  border-color: #18181b;
  box-shadow: 0 6px 16px -6px rgba(24, 24, 27, 0.45);
}

.st-studio-root {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 2px 0 18px;
  color: #141b23;
  font-size: 13px;
  line-height: 1.5;
  box-sizing: border-box;
  max-width: 100%;
  overflow-x: hidden;
}
.st-studio-root * {
  box-sizing: border-box;
}
.st-studio-root input[type="checkbox"],
.st-studio-root input[type="radio"] {
  accent-color: #18181b !important;
}
.st-hm-btn.active {
  background: #18181b !important;
  border-color: #18181b !important;
  color: #faf9f5 !important;
}
.st-hm-chip {
  background: #f4f2ec !important;
  border: 1px solid #dfdace !important;
  color: #3f3f46 !important;
}
.st-preset-tag {
  color: #8c5a3c !important;
}
.st-tech-pill {
  background: #f3ece5 !important;
  color: #6e4730 !important;
  border: 1px solid #e2d5c6 !important;
}

.st-intro-card {
  background: linear-gradient(180deg, #ffffff 0%, #f8faf9 100%);
  border: 1px solid rgba(17, 22, 29, 0.08);
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.st-intro-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.st-intro-head strong {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14.5px;
  font-weight: 700;
  color: #11161d;
}
.st-tech-pill {
  font-size: 11px;
  font-weight: 600;
  color: #18181b;
  background: #f3ece5;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.st-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: #525c68;
}

.st-step-card {
  background: #ffffff;
  border: 1px solid rgba(17, 22, 29, 0.08);
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.02);
}
.st-step-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.st-step-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #141b23;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.st-step-head strong {
  font-size: 13.5px;
  font-weight: 700;
  color: #11161d;
}
.st-explain,
.st-note,
.st-radar-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: #5b6572;
}
.st-radar-tip {
  background: #f7f8f6;
  border: 1px solid rgba(17, 22, 29, 0.06);
  border-radius: 9px;
  padding: 7px 10px;
}

/* Step 1: Sample Scene Presets */
.st-presets {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
.st-preset-btn {
  border: 1px solid rgba(17, 22, 29, 0.10) !important;
  background: #faf9f6 !important;
  border-radius: 10px !important;
  padding: 9px 7px !important;
  min-height: 68px !important;
  height: auto !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: flex-start !important;
  justify-content: space-between !important;
  gap: 3px !important;
  text-align: left !important;
  white-space: normal !important;
  cursor: pointer;
  transition: all 0.15s ease !important;
}
.st-preset-btn:hover {
  background: #f5f0e8 !important;
  border-color: rgba(24, 24, 27, 0.36) !important;
}
.st-preset-btn.active {
  background: #f3ece5 !important;
  border-color: #18181b !important;
  box-shadow: inset 0 0 0 1px #18181b;
}
.st-preset-tag {
  font-size: 10px;
  font-weight: 600;
  color: #18181b;
}
.st-preset-btn b {
  font-size: 12.5px;
  font-weight: 700;
  color: #11161d;
  line-height: 1.25;
}
.st-preset-btn small {
  font-size: 10.5px;
  color: #64707d;
  line-height: 1.25;
}

/* KPI Strip */
.st-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
.st-kpi {
  background: #f8f8f6;
  border: 1px solid rgba(17, 22, 29, 0.08);
  border-radius: 10px;
  padding: 8px 6px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.st-kpi small {
  font-size: 11px;
  color: #64707d;
}
.st-kpi b,
.st-kpi strong {
  font-size: 13px;
  font-weight: 700;
  color: #141b23;
}
.st-kpi.ok {
  background: #f3f1eb;
  border-color: rgba(24, 24, 27, 0.25);
}
.st-kpi.ok b,
.st-kpi.ok strong { color: #18181b; }
.st-kpi.bad {
  background: #fef3f2;
  border-color: rgba(220, 38, 38, 0.26);
}
.st-kpi.bad b,
.st-kpi.bad strong { color: #b91c1c; }

/* Unified Calm Ergonomic Buttons (>= 38px height, zero rainbow clash) */
.st-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.st-btn {
  border-radius: 10px !important;
  min-height: 38px !important;
  height: 38px !important;
  padding: 0 12px !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  cursor: pointer;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 6px !important;
  white-space: nowrap !important;
  border: 1px solid rgba(17, 22, 29, 0.13) !important;
  background: #ffffff !important;
  color: #141b23 !important;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease !important;
}
.st-btn:hover:not(:disabled) {
  background: #f5f5f2 !important;
  border-color: rgba(17, 22, 29, 0.28) !important;
}
.st-btn-scan {
  width: 100%;
  background: #141b23 !important;
  color: #ffffff !important;
  border-color: #141b23 !important;
}
.st-btn-scan:hover:not(:disabled) {
  background: #24303d !important;
  color: #ffffff !important;
}
.st-btn-agent {
  width: 100%;
  min-height: 40px !important;
  height: 40px !important;
  background: #18181b !important;
  color: #ffffff !important;
  border-color: #18181b !important;
}
.st-btn-agent:hover:not(:disabled) {
  background: #0a4640 !important;
  color: #ffffff !important;
}
.st-btn-anchor {
  width: 100%;
  background: #f7f8f6 !important;
  color: #141b23 !important;
}
.st-btn-night.active {
  background: #141b23 !important;
  color: #ffffff !important;
  border-color: #141b23 !important;
}
.st-btn-quake {
  background: #fff7ed !important;
  color: #9a3412 !important;
  border-color: rgba(194, 65, 12, 0.32) !important;
}
.st-btn-quake:hover:not(:disabled) {
  background: #ffedd5 !important;
  border-color: rgba(194, 65, 12, 0.5) !important;
}
.st-btn-quote {
  background: #f0f9f7 !important;
  color: #18181b !important;
  border-color: rgba(24, 24, 27, 0.34) !important;
}
.st-btn-quote:hover:not(:disabled) {
  background: #e1f3ef !important;
}

.st-two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.st-quake-row {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 8px;
}

/* 3D Viewport Marker & Layer Controls */
.st-marker-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 2px;
}
.st-marker-bar > span {
  font-size: 12px;
  font-weight: 600;
  color: #374151;
}
.st-marker-btns {
  display: inline-flex;
  gap: 6px;
}
.st-mini-pill {
  height: 30px !important;
  padding: 0 10px !important;
  border-radius: 999px !important;
  border: 1px solid rgba(17, 22, 29, 0.14) !important;
  background: #faf9f6 !important;
  color: #374151 !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  cursor: pointer;
  white-space: nowrap !important;
}
.st-mini-pill.active {
  background: #141b23 !important;
  color: #ffffff !important;
  border-color: #141b23 !important;
}

.st-layers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.st-layers label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 6px;
  border-radius: 8px;
  background: #f7f7f4;
  border: 1px solid rgba(17, 22, 29, 0.08);
  font-size: 11.5px;
  color: #374151;
  cursor: pointer;
  white-space: nowrap;
}
.st-layers input[type="checkbox"] {
  margin: 0;
  accent-color: #18181b;
}

/* Seismic Intensity Segmented Row */
.st-intensity-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  padding: 3px;
  border-radius: 10px;
  background: #f3f3ef;
  border: 1px solid rgba(17, 22, 29, 0.08);
}
.st-int-btn {
  border: 0 !important;
  border-radius: 7px !important;
  height: 30px !important;
  padding: 0 6px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  color: #525c68 !important;
  background: transparent !important;
  cursor: pointer;
}
.st-int-btn.active {
  background: #ffffff !important;
  color: #141b23 !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.st-night-status {
  padding: 8px 10px;
  border-radius: 9px;
  font-size: 12px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  color: #166534;
}
.st-night-status.blind {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}
.st-night-status[hidden] { display: none !important; }

.st-seismo-box {
  background: #141b23;
  color: #f8fafc;
  border-radius: 10px;
  padding: 10px;
}
.st-seismo-box[hidden] { display: none !important; }
.st-seismo-svg { width: 100%; height: 42px; display: block; margin: 4px 0; }
.st-quake-verdict { margin-top: 6px; padding: 6px 8px; border-radius: 7px; font-size: 12px; font-weight: 600; }
.st-quake-verdict[hidden] { display: none !important; }
.st-quake-verdict.danger { background: rgba(220, 38, 38, 0.24); border: 1px solid rgba(248, 113, 113, 0.65); color: #fecaca; }
.st-quake-verdict.safe { background: rgba(16, 185, 129, 0.2); border: 1px solid rgba(52, 211, 153, 0.62); color: #dcd7cb; }
.st-progress { height: 5px; background: rgba(255, 255, 255, 0.16); border-radius: 999px; overflow: hidden; margin-top: 4px; }
.st-progress > i { display: block; height: 100%; width: 0%; background: linear-gradient(90deg, #f59e0b, #ef4444); transition: width 0.08s linear; }

/* Issue List, Delta Card & Quote Panel */
.st-list { display: flex; flex-direction: column; gap: 6px; max-height: 210px; overflow-y: auto; }
.st-issue {
  background: #fef3f2;
  border-left: 3px solid #dc2626;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12px;
  color: #7f1d1d;
}
.st-issue.warn { background: #fffbeb; border-left-color: #d97706; color: #78350f; }
.st-issue.ok { background: #f0fdf4; border-left-color: #3f624d; color: #14532d; }
.st-issue-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 3px; }
.st-issue-head b { font-size: 12.5px; color: inherit; }
.st-issue-std { font-size: 10.5px; padding: 1px 6px; border-radius: 999px; background: rgba(17, 22, 29, 0.06); color: #374151; white-space: nowrap; }
.st-issue-body { font-size: 12px; line-height: 1.48; opacity: 0.92; }

.st-delta-card {
  background: #f3f1eb;
  border: 1px solid rgba(24, 24, 27, 0.28);
  border-radius: 11px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.st-delta-card[hidden] { display: none !important; }
.st-delta-title { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 700; color: #18181b; }
.st-delta-grid { display: flex; flex-direction: column; gap: 4px; }
.st-delta-row { display: flex; justify-content: space-between; font-size: 12px; color: #1f2937; }
.st-delta-row strong { color: #18181b; }

.st-quote-row {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
}
.st-budget-select {
  background: #ffffff !important;
  color: #141b23 !important;
  border: 1px solid rgba(17, 22, 29, 0.14) !important;
  border-radius: 10px !important;
  height: 38px !important;
  padding: 0 8px !important;
  font-size: 12px !important;
}
.st-quote-panel {
  background: #ffffff;
  border: 1px solid rgba(24, 24, 27, 0.28);
  border-radius: 11px;
  padding: 11px 12px;
}
.st-quote-panel[hidden] { display: none !important; }
.st-quote-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; }
.st-quote-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: #dcfce7; color: #166534; }
.st-quote-badge.local { background: #fef3c7; color: #92400e; }
.st-quote-total { font-size: 14px; font-weight: 700; color: #18181b; }
.st-quote-summary { font-size: 12px; color: #525c68; margin-bottom: 8px; line-height: 1.5; }
.st-quote-items { display: flex; flex-direction: column; gap: 6px; max-height: 210px; overflow-y: auto; }
.st-quote-item { background: #f8f8f6; border: 1px solid rgba(17, 22, 29, 0.08); border-radius: 8px; padding: 8px 9px; font-size: 12px; }
.st-quote-item-top { display: flex; justify-content: space-between; gap: 6px; font-weight: 650; color: #141b23; }
.st-quote-item-meta { font-size: 11px; color: #64707d; margin-top: 3px; }
.st-quote-item-purpose { font-size: 11.5px; color: #18181b; margin-top: 3px; }
.st-quote-stds { margin-top: 8px; padding-top: 7px; border-top: 1px dashed rgba(17, 22, 29, 0.12); font-size: 11px; color: #525c68; line-height: 1.45; }
.st-quote-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 9px; }

.st-citations {
  background: #faf9f6;
  border: 1px solid rgba(17, 22, 29, 0.08);
  border-radius: 11px;
  padding: 8px 12px;
}
.st-citations > summary {
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: #374151;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  white-space: nowrap;
}
.st-citations ul {
  margin: 8px 0 2px;
  padding-left: 16px;
  font-size: 11.5px;
  color: #525c68;
  line-height: 1.55;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.st-hero-head, .st-hero-title { flex-wrap: nowrap !important; gap: 6px !important; }
.st-hero-title strong, .st-hero-head strong { white-space: nowrap !important; font-size: 13.5px !important; }
#st-kb-chip, .st-kb-chip { white-space: nowrap !important; font-size: 10.5px !important; padding: 2px 7px !important; flex-shrink: 0 !important; }

.st-harmony-modes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
.st-hm-btn { min-height: 34px; border-radius: 9px; border: 1px solid #d5e2df; background: #f8fbfa; color: #1f2937; font-size: 12px; font-weight: 600; cursor: pointer; padding: 5px 6px; white-space: nowrap; transition: all 0.14s ease; }
.st-hm-btn:hover { border-color: #8c5a3c; color: #8c5a3c; background: #faf9f5; }
.st-hm-btn.active { background: #18181b; color: #faf9f5; border-color: #18181b; box-shadow: none; }
#st-plc-toggle.st-hm-btn { background: #faf9f5 !important; color: #6e6d68 !important; border: 1px dashed #cfc8ba !important; box-shadow: none !important; font-weight: 500 !important; }
#st-plc-toggle.st-hm-btn.active { background: #f3ece5 !important; color: #6e4730 !important; border: 1px solid #8c5a3c !important; box-shadow: none !important; font-weight: 600 !important; }
.st-hm-desc { margin: 8px 0 0; font-size: 11.5px; line-height: 1.5; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 7px 9px; }
.st-hm-hw-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; align-items: center; justify-content: space-between; }
.st-hm-hw-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.st-hm-chip { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: #eef7f5; color: #8c5a3c; border: 1px solid #c7e6e0; font-weight: 600; }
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
  const harmony3d = new HarmonyDevices3DController(host.three);
  let lastAudit: any = null;
  let auditSeq = 0;
  let riskBaseline: { projectId: string; risk: any } | null = null;
  let riskDelta: { projectId: string; before: any; after: any; summary: string } | null = null;
  let selectedIntensity: 6 | 7 | 8 = 7;
  let baseline: BaselineMetrics | null = null;
  let waveHistory: number[] = [];
  let liveSensorsOverride: any[] | null = null;

  // Place sleek studio button inside top-center stage toolbar
  const moreMenu = document.querySelector("#stage-more .stage-more-menu");
  const stageActions = document.querySelector(".stage-actions");
  const toggleBtn = document.createElement("button");
  toggleBtn.id = "safety-twin-btn";
  toggleBtn.type = "button";
  toggleBtn.innerHTML = `${svgIcon("shield", 13)}<span>安全与灯光检视</span>`;
  toggleBtn.title = "打开右侧安全防倒与全屋灯光检视栏";
  if (moreMenu) {
    moreMenu.prepend(toggleBtn);
  } else if (stageActions) {
    stageActions.prepend(toggleBtn);
  }

  const twinHost =
    document.querySelector<HTMLElement>("#twin-panel-host") ||
    document.body;
  const rootEl = document.createElement("div");
  rootEl.className = "st-studio-root";
  rootEl.innerHTML = `
    <div class="st-intro-card">
      <div class="st-intro-head">
        <strong>${svgIcon("shield", 15)}起居安全与全屋灯光检视</strong>
        <span class="st-tech-pill" id="st-kb-chip">安全防倒与感应</span>
      </div>
      <p class="st-desc">自动检查轮椅与走道宽度、高柜靠墙防倒稳固度及顶装人体感应范围，可一键摆顺家具并汇总参考预算。</p>
    </div>

    <div class="st-step-card">
      
    <div class="st-card" id="st-harmony-card">
      <div class="st-step-head">
        <strong>全屋灯光与窗帘场景预览</strong>
      </div>
      <div class="st-harmony-modes" id="st-harmony-modes">
        <button type="button" class="st-hm-btn active" data-hm="welcome">回家亮灯</button>
        <button type="button" class="st-hm-btn" data-hm="focus">阅读办公</button>
        <button type="button" class="st-hm-btn" data-hm="cinema">观影暗场</button>
        <button type="button" class="st-hm-btn" data-hm="night_care">起夜柔光</button>
        <button type="button" class="st-hm-btn" data-hm="away_guard">离家节能</button>
        <button type="button" class="st-hm-btn active" id="st-plc-toggle" aria-pressed="true">设备连线</button>
      </div>
      <p class="st-hm-desc" id="st-hm-desc">4000K 暖白渐亮 ｜ 电动窗帘开启 85% ｜ 客厅大屏与音响轻柔联动</p>
      <div class="st-hm-hw-row">
        <div class="st-hm-hw-chips" id="st-hm-hw-chips">
          <span class="st-hm-chip">墙面触控面板</span>
          <span class="st-hm-chip">全屋智能主机</span>
          <span class="st-hm-chip">客厅智慧大屏</span>
          <span class="st-hm-chip">环绕音响</span>
          <span class="st-hm-chip">顶装人体感应器</span>
        </div>
      </div>
    </div>

    <div class="st-step-head">
        <span class="st-step-num">1</span>
        <strong>选择体验样板或体检当前空间</strong>
      </div>
      <div class="st-presets">
        <button type="button" class="st-preset-btn" data-preset="elderly-care-hazard">
          <span class="st-preset-tag">样板一</span>
          <b>适老隐患房</b>
          <small>轮椅受阻 + 看护盲区</small>
        </button>
        <button type="button" class="st-preset-btn" data-preset="seismic-bedroom-hazard">
          <span class="st-preset-tag">样板二</span>
          <b>地震测试房</b>
          <small>高柜靠墙防倒对比</small>
        </button>
        <button type="button" class="st-preset-btn" data-preset="elderly-master-suite">
          <span class="st-preset-tag">样板三</span>
          <b>康养标准房</b>
          <small>无障碍达标范本</small>
        </button>
      </div>

      <div class="st-kpis">
        <div class="st-kpi" id="st-kpi-wheel"><small>轮椅通行</small><b>待检测</b></div>
        <div class="st-kpi" id="st-kpi-seismic"><small>高柜防倒</small><b>待检测</b></div>
        <div class="st-kpi" id="st-kpi-radar"><small>感应覆盖</small><b>待检测</b></div>
      </div>

      <button type="button" class="st-btn st-btn-scan" id="st-run-audit">${svgIcon("shield", 14)}重新体检全屋安全</button>

      <div class="st-marker-bar">
        <span>3D 视口标注</span>
        <div class="st-marker-btns">
          <button type="button" class="st-mini-pill" id="st-badge-all" aria-pressed="false">显示全部标注</button>
          <button type="button" class="st-mini-pill" id="st-badge-hide" aria-pressed="false">隐藏浮标</button>
        </div>
      </div>

      <div class="st-layers">
        <label><input type="checkbox" data-layer="radar" checked> 感应范围</label>
        <label><input type="checkbox" data-layer="wheelchair" checked> 轮椅回转</label>
        <label><input type="checkbox" data-layer="seismic" checked> 倾覆区域</label>
      </div>
      <p class="st-radar-tip">提示：在三维天花板上直接拖动白色顶装感应器，可实时查看地面感应覆盖变化。</p>

      <div id="st-issue-list" class="st-list">
        <div class="st-issue ok">
          <div class="st-issue-head"><b>等待运行全屋安全体检</b><span class="st-issue-std">国标合规</span></div>
          <div class="st-issue-body">点击上方样板房快速体验，或点击「重新体检全屋安全」扫描当前户型的通行、防震与看护盲区。</div>
        </div>
      </div>
    </div>

    <div class="st-step-card">
      <div class="st-step-head">
        <span class="st-step-num">2</span>
        <strong>家具贴合、起夜灯光与防倒测试</strong>
      </div>
      <p class="st-explain">在真 3D 环境中直观测试家具重力贴合度、老人夜间下床柔光感应与抗震稳定性：</p>
      <div class="st-two-col">
        <button type="button" class="st-btn st-btn-gravity" id="st-gravity-drop">${svgIcon("cube", 13)}家具重力落位</button>
        <button type="button" class="st-btn st-btn-night" id="st-night-linkage">${svgIcon("moon", 13)}<span id="st-night-btn-text">夜间起夜柔光</span></button>
      </div>
      <div id="st-night-status" class="st-night-status" hidden></div>

      <div class="st-intensity-row" role="group" aria-label="地震设防烈度">
        <button type="button" class="st-int-btn" data-intensity="6">6度 轻微</button>
        <button type="button" class="st-int-btn active" data-intensity="7">7度 标准</button>
        <button type="button" class="st-int-btn" data-intensity="8">8度 强震</button>
      </div>
      <div class="st-quake-row">
        <button type="button" class="st-btn st-btn-quake" id="st-run-quake">${svgIcon("bolt", 13)}<span id="st-quake-btn-text">模拟 7度地震</span></button>
        <button type="button" class="st-btn" id="st-reset-quake">无损复位</button>
      </div>
      <div id="st-quake-hud" class="st-seismo-box" hidden>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#fcd34d;">
          <span id="st-quake-label">物理引擎推演中…</span>
          <span id="st-quake-time">0.0 / 8.0s</span>
        </div>
        <svg id="st-seismo-svg" class="st-seismo-svg" viewBox="0 0 280 42" preserveAspectRatio="none">
          <line x1="0" y1="21" x2="280" y2="21" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3 3" stroke-width="1"/>
          <polyline id="st-seismo-line" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linejoin="round" points="0,21 280,21"/>
        </svg>
        <div class="st-progress"><i id="st-quake-bar"></i></div>
        <div id="st-quake-verdict" class="st-quake-verdict" hidden></div>
      </div>
    </div>

    <div class="st-step-card">
      <div class="st-step-head">
        <span class="st-step-num">3</span>
        <strong>一键整改与改造硬件报价</strong>
      </div>
      <p class="st-note">自动挪顺挡路家具、为高柜加上靠墙防倒固定，并按房间汇总改造设备与五金参考预算：</p>
      <div class="st-actions">
        <button type="button" class="st-btn st-btn-agent" id="st-ask-agent">${svgIcon("cpu", 14)}一键自动优化安全布局</button>
        <button type="button" class="st-btn st-btn-anchor" id="st-anchor-all">${svgIcon("lock", 13)}为高柜加装靠墙防倒固定</button>
      </div>

      <div id="st-delta-card" class="st-delta-card" hidden>
        <div class="st-delta-title">${svgIcon("check", 13)}安全整改前后对比</div>
        <div id="st-delta-grid" class="st-delta-grid"></div>
        <button type="button" class="st-btn st-btn-quote" id="st-delta-to-quote" style="width:100%;">${svgIcon("receipt", 13)}同步生成改造硬件报价单</button>
        <button type="button" class="st-btn" id="st-open-moodboard" style="width:100%;">${svgIcon("palette", 13)}打开材质色卡与改造方案书</button>
      </div>

      <div class="st-quote-row">
        <select id="st-budget-select" class="st-budget-select" title="改造采购预算上限">
          <option value="2000">预算 ≤ ¥2,000</option>
          <option value="5000" selected>预算 ≤ ¥5,000</option>
          <option value="10000">预算 ≤ ¥10,000</option>
        </select>
        <button type="button" class="st-btn st-btn-quote" id="st-gen-quote">${svgIcon("receipt", 13)}更新改造预算单</button>
      </div>
      <div id="st-quote-panel" class="st-quote-panel" hidden></div>
    </div>

    <details class="st-citations" id="st-citations-box">
      <summary id="st-citations-summary">${svgIcon("file", 13)}查看住宅无障碍与安全固定尺寸参考</summary>
      <ul id="st-citations-list">
        <li><b>[KB-ACC-001]</b> GB 50763-2012《无障碍设计规范》：轮椅回转直径 ≥ 1500mm，通道净宽 ≥ 850mm</li>
        <li><b>[KB-SEI-001]</b> GB 50011-2010《建筑抗震设计规范》：高深比 ≥ 2.0 高大柜体须入墙机械固定</li>
        <li><b>[KB-HMS-001]</b> 顶装人体存在与防跌倒感应器：地面有效无遮挡覆盖率 ≥ 85%</li>
      </ul>
    </details>  `;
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
        auditSeq++;
        drill.reset();
        overlay.hide();
        rootEl.querySelector<HTMLElement>("#st-night-status")!.hidden = true;
        rootEl.querySelector("#st-night-linkage")?.classList.remove("active");
        const nLblTab = rootEl.querySelector("#st-night-btn-text");
        if (nLblTab) nLblTab.textContent = "夜间起夜柔光";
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
        `<div class="st-delta-row"><span>顶装感应覆盖率</span><strong>${baseline.radarCovPct.toFixed(1)}% → ${radarCovPct.toFixed(1)}%</strong></div>`,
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
        summaryEl.innerHTML = `${svgIcon("file", 13)}住宅无障碍与安全固定尺寸参考`;
      if (chipEl) chipEl.textContent = "云端实时规范库";
    } else if (
      firstSource === "agentarts-kb-synced-mirror" ||
      firstMode === "synced-corpus-mirror"
    ) {
      if (summaryEl)
        summaryEl.innerHTML = `${svgIcon("file", 13)}住宅无障碍与安全固定尺寸参考`;
      if (chipEl) chipEl.textContent = "安全防倒与感应";
    } else {
      if (summaryEl)
        summaryEl.innerHTML = `${svgIcon("file", 13)}查看住宅无障碍与安全固定尺寸参考`;
      if (chipEl) chipEl.textContent = "安全防倒与感应";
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
      (kpiWheel.querySelector("b, strong") || kpiWheel).textContent = `Ø${minWheel.maxDiameterMm}mm`;
    } else {
      kpiWheel.className = "st-kpi ok";
      (kpiWheel.querySelector("b, strong") || kpiWheel).textContent = "达标";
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
      (kpiSeismic.querySelector("b, strong") || kpiSeismic).textContent = `${unanchoredCrit.length} 处高危`;
    } else {
      kpiSeismic.className = "st-kpi ok";
      (kpiSeismic.querySelector("b, strong") || kpiSeismic).textContent =
        anchoredCount > 0 ? `${anchoredCount} 柜已固定` : "全屋稳固";
    }

    const kpiRadar = rootEl.querySelector("#st-kpi-radar")!;
    const covNum = Number(((sa.radar?.coverageRatio ?? 1) * 100).toFixed(1));
    const radarOk = (sa.radar?.coverageRatio ?? 1) >= 0.85;
    kpiRadar.className = `st-kpi ${radarOk ? "ok" : "danger"}`;
    (kpiRadar.querySelector("b, strong") || kpiRadar).textContent = `${covNum.toFixed(1)}%`;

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
        <div class="st-issue-head"><b>全屋起居动线与安全检查通过</b><span class="st-issue-std">全部顺畅</span></div>
        <div class="st-issue-body">日常走动与 1.5 米轮椅转身宽裕、高柜已配靠墙防倒固定、顶装感应覆盖无死角。</div>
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
            `已调整顶装人体感应器至 (${xMm}, ${yMm}) mm，最新地面覆盖率 ${(liveSa.radar.coverageRatio * 100).toFixed(1)}%`,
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
      `安全体检完成：${res.blockingCount} 项阻断隐患，顶装人体感应器覆盖率 ${(res.safetyAudit.radar.coverageRatio * 100).toFixed(1)}%`,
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
      if (lbl) lbl.textContent = `模拟 ${val}度地震`;
    };
  });

  const badgeAllBtn = rootEl.querySelector<HTMLButtonElement>("#st-badge-all");
  const badgeHideBtn = rootEl.querySelector<HTMLButtonElement>("#st-badge-hide");
  const syncBadgeBtns = () => {
    const hiddenNow = !overlay.isBadgesVisible();
    const allNow = !hiddenNow && overlay.getBadgeMode() === "all";
    if (badgeAllBtn) {
      badgeAllBtn.classList.toggle("active", allNow);
      badgeAllBtn.setAttribute("aria-pressed", allNow ? "true" : "false");
    }
    if (badgeHideBtn) {
      badgeHideBtn.classList.toggle("active", hiddenNow);
      badgeHideBtn.setAttribute("aria-pressed", hiddenNow ? "true" : "false");
    }
  };
  badgeAllBtn?.addEventListener("click", () => {
    const nextMode = overlay.isBadgesVisible() && overlay.getBadgeMode() === "all" ? "hazards" : "all";
    overlay.setBadgeMode(nextMode);
    syncBadgeBtns();
  });
  badgeHideBtn?.addEventListener("click", () => {
    const nextVis = !overlay.isBadgesVisible();
    overlay.setBadgesVisible(nextVis);
    syncBadgeBtns();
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
        host.notifyMessage("正在载入起居安全体验样板…");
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
      if (nLbl) nLbl.textContent = "夜间起夜柔光";
      nightStatus.hidden = true;
      host.three.setLightingMood("day");
      document.querySelector("#toggle-mood")?.classList.remove("active");
      host.notifyMessage("已结束夜间起夜灯光预览，恢复白天自然采光");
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
    if (nLblOn) nLblOn.textContent = "退出起夜柔光";
    overlay.startNightRiseSimulation(
      proj.plan,
      lastAudit?.safetyAudit,
      (st) => {
        nightStatus.hidden = !st.active;
        nightStatus.className = `st-night-status ${st.inBlindSpot ? "blind" : ""}`;
        nightStatus.textContent = st.text;
      },
    );
    host.notifyMessage("已开启顶装人体感应器与 2700K 床下柔和夜灯联动预览");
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

  
  let plcMeshOn = true;
  rootEl.querySelectorAll<HTMLButtonElement>(".st-hm-btn[data-hm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.hm as HarmonySceneMode;
      if (!mode || !HARMONY_SCENE_MODES[mode]) return;
      rootEl.querySelectorAll(".st-hm-btn[data-hm]").forEach((b) => b.classList.toggle("active", b === btn));
      const desc = rootEl.querySelector("#st-hm-desc");
      if (desc) desc.textContent = HARMONY_SCENE_MODES[mode].shortDesc;
      host.setViewMode("3d");
      const proj = host.getProject();
      if (proj) harmony3d.syncFromPlan(proj.plan);
      harmony3d.setSceneMode(mode);
      if (mode === "night_care") {
        void runAudit().catch(() => {});
      }
      host.notifyMessage(`华为鸿蒙智家已切换至「${HARMONY_SCENE_MODES[mode].label}」：${HARMONY_SCENE_MODES[mode].shortDesc}`);
    });
  });
  rootEl.querySelector<HTMLButtonElement>("#st-plc-toggle")?.addEventListener("click", (ev) => {
    plcMeshOn = !plcMeshOn;
    const b = ev.currentTarget as HTMLButtonElement;
    b.classList.toggle("active", plcMeshOn);
    b.setAttribute("aria-pressed", String(plcMeshOn));
    harmony3d.setPlcMeshVisible(plcMeshOn);
  });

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
          ? `实时参考核价 (${q.elapsedMs ?? "--"}ms)`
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
        ? `<span class="st-quote-badge local" style="background:#fef2f2;color:#b91c1c;border-color:#fecaca;">建议补充的安全五金与感应器</span>`
        : `<span class="st-quote-badge" style="background:#f3f1eb;color:#3f624d;border-color:#dcd7cb;">已配齐设备与固定五金</span>`;
    const citedList: string[] = Array.isArray(q.citedStandards) ? q.citedStandards : [];
    const citedHtml = citedList.length
      ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:5px 0 2px;font-size:10px;color:#8c5a3c;align-items:center;">
          <span>${q.kbGrounded ? "住宅尺寸参考依据：" : "规范条文依据："}</span>
          ${citedList.map((cid) => `<span style="padding:1px 6px;border-radius:999px;background:#faf9f5;border:1px solid #dfd6c7;font-weight:600;">${escHtml(cid)}</span>`).join("")}
        </div>`
      : "";
    const statusLabel = (s: any) =>
      s === "unanchored_hazard"
        ? '<span style="margin-left:5px;padding:1px 5px;border-radius:4px;background:#fef2f2;color:#b91c1c;font-size:9.5px;font-weight:600;">待整改</span>'
        : '<span style="margin-left:5px;padding:1px 5px;border-radius:4px;background:#f3f1eb;color:#3f624d;font-size:9.5px;font-weight:600;">已规划</span>';
    quotePanel.innerHTML = `
      <div class="st-quote-head">
        <span class="st-quote-badge ${isCloud ? "" : "local"}">${svgIcon("cpu", 11)}${isCloud ? "本案设备与五金参考报价" : "本地参考价目表"}${secs ? ` · ${secs}` : ""}</span>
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
              <span style="color:#8c5a3c;white-space:nowrap;">¥${escHtml(it.subtotalCny ?? (it.unitPriceCny || 0) * (it.quantity || 1))}</span>
            </div>
            <div class="st-quote-item-meta">${escHtml(it.skuId || "")} · ${escHtml(it.brandOrEcosystem || "")} · ${escHtml(it.channel || "")} · ¥${escHtml(it.unitPriceCny ?? 0)} × ${escHtml(it.quantity ?? 1)}</div>
            ${it.safetyPurpose ? `<div class="st-quote-item-purpose">${escHtml(it.safetyPurpose)}</div>` : ""}
          </div>`,
                )
                .join("")
            : '<div class="st-quote-item">当前房间暂无待补充硬件采购项。</div>'
        }
      </div>
      <div class="st-quote-stds">依据规范：${escHtml(
        Array.isArray(q.citedStandards) && q.citedStandards.length
          ? q.citedStandards.join(" · ")
          : Array.isArray(res.citations) && res.citations.length
            ? res.citations.map((c: any) => c.id || c.code || c.standard || "GB 50763").join(" · ")
            : "GB 50763 无障碍设计规范 · GB 50011 抗震规范 · 鸿蒙康养规范",
      )}</div>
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
      /* keep citations collapsed unless user clicks summary */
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
    quoteBtn.textContent = "正在汇总参考预算…";
    try {
      const budgetLimitCny = Number(budgetSelect.value) || 5000;
      const res = await post<any>(`/projects/${proj.id}/procurement-quote`, {
        budgetLimitCny,
      });
      renderQuotePanel(res);
      const isCloud = res?.quote?.provider === "agentarts-a2a-subagent";
      const itemLen = extractQuoteItems(res?.quote).length;
      host.notifyMessage(
        `${isCloud ? "智能硬件参考清单" : "参考价目表"}已生成 ${itemLen} 项真实 SKU 报价：¥${res?.quote?.totalEstimatedCny ?? 0} 元`,
      );
    } catch (e: any) {
      host.notifyMessage(e?.message || "生成改造采购报价失败");
    } finally {
      quoteBtn.disabled = false;
      quoteBtn.innerHTML = prevHtml;
    }
  });

  window.addEventListener("actiscape:scene-repaired", () => {
    void runAudit();
  });

  return {
    overlay,
    drill,
    runAudit,
    getLastAudit: () => lastAudit,
    startSeismicFromDock: async (intensity: 6 | 7 | 8, timeScale: number, onStatus: (s: SeismicDrillStatus) => void) => {
      const proj = host.getProject();
      if (!proj) return;
      selectedIntensity = intensity;
      host.setViewMode("3d");
      if (!lastAudit || lastAudit.projectId !== proj.id) {
        await runAudit();
      }
      await drill.start(proj.plan, {
        intensity,
        timeScale,
        toppleZones: lastAudit?.safetyAudit?.toppleZones || [],
        onUpdate: (st) => {
          renderDrillStatus(st);
          onStatus(st);
        },
      });
    },
    resetSeismicFromDock: () => {
      drill.reset();
      waveHistory = [];
      const qHud = rootEl.querySelector<HTMLElement>("#st-quake-hud");
      if (qHud) qHud.hidden = true;
      if (lastAudit) renderAuditResult(lastAudit);
    },
    triggerAutoRepairFromDock: async () => {
      const proj = host.getProject();
      if (!proj) return;
      drill.reset();
      const profRes = await post<any>(`/projects/${proj.id}/safety-profile`, {
        enabled: true,
        elderlyWheelchair: true,
        seismicIntensity: selectedIntensity,
        radarCheck: true,
        baseRevision: proj.revision,
      });
      const baseRev = profRes?.project?.revision ?? proj.revision;
      const repairRes = await post<any>(`/projects/${proj.id}/auto-repair`, {
        includeSafety: true,
        baseRevision: baseRev,
      });
      const nextProj = repairRes?.project || profRes?.project;
      if (nextProj) {
        await host.openProject(nextProj);
        await runAudit();
        window.dispatchEvent(new CustomEvent("actiscape:scene-repaired", { detail: { project: nextProj } }));
      }
    },
    getRiskDelta: () => {
      const pid = host.getProject()?.id;
      return riskDelta && riskDelta.projectId === pid ? riskDelta : null;
    },
    getRiskBaseline: () => {
      const pid = host.getProject()?.id;
      return riskBaseline && riskBaseline.projectId === pid ? riskBaseline.risk : null;
    },
    manageSmartDevices: async (payload: {
      action: "clear_all" | "remove_device" | "install_recommended" | "toggle_anchors";
      deviceId?: string;
      kind?: string;
      kinds?: string[];
      includeAnchors?: boolean;
      anchored?: boolean;
    }) => {
      let proj = host.getProject();
      if (!proj) {
        host.notifyMessage("请先打开一个空间场景");
        return null;
      }
      if ((proj as any).isPublic) {
        const forked = await post<Project>(`/projects/${proj.id}/fork`, {});
        if (forked?.id) {
          await host.openProject(forked);
          proj = forked;
        }
      }
      drill.reset();
      host.setViewMode("3d");
      const res = await post<any>(`/projects/${proj.id}/smart-devices`, {
        ...payload,
        baseRevision: proj.revision,
      });
      if (res?.project) {
        const isRiskExpose =
          payload.action === "clear_all" ||
          payload.action === "remove_device" ||
          (payload.action === "toggle_anchors" && payload.anchored === false);
        if (isRiskExpose && res.afterRisk) {
          riskBaseline = { projectId: res.project.id, risk: res.afterRisk };
          riskDelta = null;
        } else if (res.afterRisk) {
          const prevBase =
            riskBaseline && riskBaseline.projectId === res.project.id
              ? riskBaseline.risk
              : res.beforeRisk;
          if (prevBase) {
            riskDelta = {
              projectId: res.project.id,
              before: prevBase,
              after: res.afterRisk,
              summary: res.summary || "已完成系统推荐安装与加固",
            };
          }
        }
        await host.openProject(res.project);
        harmony3d.syncFromPlanImmediate(res.project.plan);
        const auditPayload = {
          projectId: res.project.id,
          revision: res.project.revision,
          safetyAudit: res.safetyAudit,
          blockingCount: res.afterRisk?.blockingCount ?? 0,
        };
        renderAuditResult(auditPayload);
        if ((res.safetyAudit?.radar?.sensors || []).length === 0) {
          overlay.clear();
        }
        host.three.invalidate();
        (window as any).__actiscapeSyncSmartHomeHub?.(res.project);
        window.dispatchEvent(new CustomEvent("actiscape:smart-devices-changed", { detail: res }));
        host.notifyMessage(res.summary || "智家设备与安全加固状态已更新");
      }
      return res;
    },
    toggleNightRiseFromDock: () => {
      nightBtn.click();
    },
    openTwinInspectorTab,
    setBadgesVisible: (on: boolean) => {
      overlay.setBadgesVisible(on);
      host.three.invalidate();
    },
    harmony3d,
    setHarmonySceneMode: (mode: HarmonySceneMode) => {
      const sel = '.st-hm-btn[data-hm="' + mode + '"]';
      const btn = rootEl.querySelector<HTMLButtonElement>(sel);
      if (btn) btn.click();
      else harmony3d.setSceneMode(mode);
    },
    onProjectChanged: () => {
      auditSeq++;
      const curP = host.getProject();
      if (curP) harmony3d.syncFromPlan(curP.plan); else harmony3d.clear();
      drill.reset();
      overlay.hide();
      lastAudit = undefined as any;
      const rk = rootEl.querySelector("#st-kpi-radar b, #st-kpi-radar strong");
      const wk = rootEl.querySelector("#st-kpi-wheel b, #st-kpi-wheel strong");
      const sk = rootEl.querySelector("#st-kpi-seismic b, #st-kpi-seismic strong");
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
