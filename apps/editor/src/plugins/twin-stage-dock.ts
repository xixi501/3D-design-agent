import { HARMONY_SCENE_MODES, type HarmonySceneMode } from "./harmony-devices-3d.js";
import type { XauActivityOverlayController, XauPatrolLiveStatus } from "./xau-activity-overlay.js";
import type { SeismicDrillStatus } from "../physics/rapier-world.js";

export type TwinDockTab = "xau" | "seismic" | "radar" | "harmony";

const DOCK_CSS = `
#twin-stage-dock {
  position: absolute;
  left: 50%;
  bottom: 44px;
  transform: translateX(-50%);
  z-index: 36;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: max-content;
  min-width: 0;
  max-width: calc(100% - 24px);
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.88);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(94, 234, 212, 0.28);
  box-shadow: 0 18px 42px -12px rgba(2, 6, 23, 0.62);
  color: #f8fafc;
  font-size: 12.5px;
  transition: opacity 0.2s ease, transform 0.2s ease;
}
#twin-stage-dock [hidden] { display: none !important; }
body.is-landing-hero #twin-stage-dock,
body.structure-open #twin-stage-dock,
#viewport[data-mode="2d"] #twin-stage-dock,
#viewport:has(#selection-actions:not([hidden])) #twin-stage-dock {
  display: none !important;
}
#twin-stage-dock.is-collapsed .tsd-body {
  display: none;
}
#twin-stage-dock.is-collapsed {
  min-width: auto;
  padding: 6px 10px;
}
.tsd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.tsd-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tsd-tab svg, .tsd-btn svg { flex-shrink: 0; vertical-align: -2px; }
.tsd-tab {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(30, 41, 59, 0.72);
  color: #cbd5e1;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 0.16s ease;
}
.tsd-tab:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #ffffff;
}
.tsd-tab.active {
  background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
  border-color: #5eead4;
  color: #ffffff;
  box-shadow: 0 4px 14px -3px rgba(20, 184, 166, 0.55);
}
.tsd-collapse-btn {
  appearance: none;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.65);
  color: #cbd5e1;
  border-radius: 8px;
  padding: 4px 9px;
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}
.tsd-collapse-btn:hover {
  color: #ffffff;
  background: rgba(51, 65, 85, 0.9);
}
.tsd-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
}
.tsd-pane {
  display: none;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.tsd-pane.active {
  display: flex;
}
.tsd-group {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.tsd-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(30, 41, 59, 0.85);
  color: #f1f5f9;
  border-radius: 9px;
  padding: 5px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}
.tsd-btn:hover {
  border-color: #5eead4;
  background: rgba(15, 118, 110, 0.42);
}
.tsd-btn.primary {
  background: #0d9488;
  border-color: #2dd4bf;
  color: #ffffff;
}
.tsd-btn.primary:hover {
  background: #0f766e;
}
.tsd-btn.danger {
  background: #dc2626;
  border-color: #fca5a5;
  color: #ffffff;
}
.tsd-btn.active {
  background: rgba(20, 184, 166, 0.28);
  border-color: #5eead4;
  color: #5eead4;
}
.tsd-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.26);
  border: 1px solid rgba(94, 234, 212, 0.35);
  color: #99f6e4;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.tsd-pill.alert {
  background: rgba(185, 28, 28, 0.36);
  border-color: rgba(252, 165, 165, 0.55);
  color: #fecaca;
}
.tsd-scrubber {
  width: 130px;
  accent-color: #14b8a6;
  cursor: pointer;
}
.tsd-wave-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: rgba(2, 6, 23, 0.72);
  border: 1px solid rgba(56, 189, 248, 0.28);
  border-radius: 9px;
  padding: 3px 8px;
}
#tsd-pga-canvas {
  width: 220px;
  height: 38px;
  display: block;
}
`;

export interface TwinStageDockHost {
  xauOverlay: XauActivityOverlayController;
  getSafetyPlugin: () => any;
  getProject: () => any;
  ensure3DView: () => void;
  toggleOpenAllDoors: () => boolean;
}

export function initTwinStageDock(host: TwinStageDockHost) {
  if (!document.getElementById("twin-stage-dock-css")) {
    const st = document.createElement("style");
    st.id = "twin-stage-dock-css";
    st.textContent = DOCK_CSS;
    document.head.appendChild(st);
  }

  const dock = document.createElement("div");
  dock.id = "twin-stage-dock";
  dock.className = "is-collapsed";
  dock.innerHTML = `
    <div class="tsd-header">
      <div class="tsd-tabs" role="tablist" aria-label="数字孪生动态演练台">
        <button type="button" class="tsd-tab" data-tsd-tab="xau"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="m9 20 3-6 3 6"/><path d="m6 8 6 2 6-2"/><path d="M12 10v4"/></svg><span>XAU 动态角色巡检</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="seismic"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg><span>8秒强震刚体推演</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="radar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/></svg><span>60GHz 雷达全息场</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="harmony"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg><span>鸿蒙五模物理声光</span></button>
      </div>
      <button type="button" class="tsd-collapse-btn" id="tsd-collapse-toggle">展开控制台 ▲</button>
    </div>
    <div class="tsd-body">
      <!-- Pane 1: XAU Live Multi-Role Patrol -->
      <div class="tsd-pane" data-tsd-pane="xau">
        <div class="tsd-group">
          <span class="tsd-pill" id="tsd-xau-role">人体工学数字人走位</span>
          <button type="button" class="tsd-btn primary" id="tsd-xau-play"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>播放巡检</span></button>
          <button type="button" class="tsd-btn" id="tsd-xau-reset"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg><span>复位</span></button>
          <input type="range" min="0" max="100" value="0" class="tsd-scrubber" id="tsd-xau-scrub" title="拖拽巡检时间轴" />
          <button type="button" class="tsd-btn" id="tsd-xau-speed">1.0x</button>
          <button type="button" class="tsd-btn" id="tsd-xau-cam"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>第一人称跟拍</span></button>
          <button type="button" class="tsd-btn" id="tsd-xau-doors">门柜全开检验</button>
        </div>
        <div class="tsd-group">
          <span class="tsd-pill" id="tsd-xau-status">就绪 | 自动推门与包络扫掠</span>
          <button type="button" class="tsd-btn danger" id="tsd-xau-autorepair" hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>一键自愈隐患</span></button>
        </div>
      </div>

      <!-- Pane 2: 8s Rapier3D Seismic + Live El Centro PGA Seismograph -->
      <div class="tsd-pane" data-tsd-pane="seismic">
        <div class="tsd-group">
          <button type="button" class="tsd-btn" data-tsd-int="6">6度 (0.18g)</button>
          <button type="button" class="tsd-btn active" data-tsd-int="7">7度罕遇 (0.34g)</button>
          <button type="button" class="tsd-btn" data-tsd-int="8">8度极罕遇 (0.48g)</button>
          <button type="button" class="tsd-btn primary" id="tsd-quake-start"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>启动地震波</span></button>
          <button type="button" class="tsd-btn" id="tsd-quake-slow">0.5x 慢动作特写</button>
          <button type="button" class="tsd-btn" id="tsd-quake-reset"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg><span>瞬间复位</span></button>
        </div>
        <div class="tsd-wave-wrap">
          <canvas id="tsd-pga-canvas" width="220" height="38"></canvas>
          <span class="tsd-pill" id="tsd-quake-readout">PGA 0.34g | 待发震</span>
        </div>
      </div>

      <!-- Pane 3: 60GHz mmWave Holographic Radar Field -->
      <div class="tsd-pane" data-tsd-pane="radar">
        <div class="tsd-group">
          <span class="tsd-pill" id="tsd-radar-kpi">60GHz 覆盖率检测中…</span>
          <button type="button" class="tsd-btn primary" id="tsd-radar-scan"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg><span>重新扫描三维波束场</span></button>
          <button type="button" class="tsd-btn" id="tsd-radar-night"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg><span>2700K 起夜柔光循迹模拟</span></button>
          <button type="button" class="tsd-btn danger" id="tsd-radar-heal" hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>自动补盲与移柜加固</span></button>
        </div>
        <span style="font-size:11.5px;color:#94a3b8;">支持在 3D 视口直接拖拽顶吸雷达调整点位</span>
      </div>

      <!-- Pane 4: HarmonyOS 5-Mode Physical Curtain + Sound X + Lighting -->
      <div class="tsd-pane" data-tsd-pane="harmony">
        <div class="tsd-group">
          <button type="button" class="tsd-btn active" data-tsd-hm="welcome">归家迎宾</button>
          <button type="button" class="tsd-btn" data-tsd-hm="focus">专注研学</button>
          <button type="button" class="tsd-btn" data-tsd-hm="cinema">影院沉浸</button>
          <button type="button" class="tsd-btn" data-tsd-hm="night_care">适老起夜</button>
          <button type="button" class="tsd-btn" data-tsd-hm="away_guard">离家布防</button>
          <button type="button" class="tsd-btn primary" id="tsd-open-plc-drawer">⚡ 端-云-边 PLC 拓扑与价值</button>
        </div>
        <span class="tsd-pill" id="tsd-hm-Readout">电动梦幻帘开启 85% | 4000K 暖白 | Sound X 声波环激活</span>
      </div>
    </div>
  `;
  (document.getElementById("viewport") || document.body).appendChild(dock);

  const enforceSingleSidebarAt1560 = (preferKeep: "left" | "right" = "left") => {
    const wb = document.getElementById("workbench");
    if (!wb || window.innerWidth > 1560) return;
    if (!wb.classList.contains("left-collapsed") && !wb.classList.contains("right-collapsed")) {
      if (preferKeep === "right") {
        wb.classList.add("left-collapsed");
        document.getElementById("toggle-left-rail")?.classList.remove("active");
      } else {
        wb.classList.add("right-collapsed");
        document.getElementById("toggle-right-rail")?.classList.remove("active");
      }
    }
  };
  const syncCanvasSafeChrome = () => {
    dock.style.removeProperty("left");
    dock.style.removeProperty("max-width");
    const stageTb = document.querySelector<HTMLElement>(".stage-toolbar");
    if (stageTb) {
      stageTb.style.removeProperty("left");
      stageTb.style.removeProperty("right");
      stageTb.style.removeProperty("max-width");
    }
  };
  enforceSingleSidebarAt1560("left");
  new MutationObserver(() => enforceSingleSidebarAt1560("left")).observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  window.addEventListener("resize", syncCanvasSafeChrome);
  const wbEl = document.getElementById("workbench");
  if (wbEl) {
    let lastLeftCollapsed = wbEl.classList.contains("left-collapsed");
    let mutGuard = false;
    new MutationObserver(() => {
      if (!mutGuard && window.innerWidth <= 1560) {
        const curL = wbEl.classList.contains("left-collapsed");
        const curR = wbEl.classList.contains("right-collapsed");
        if (!curL && !curR) {
          mutGuard = true;
          if (lastLeftCollapsed && !curL) {
            wbEl.classList.add("right-collapsed");
            document.getElementById("toggle-right-rail")?.classList.remove("active");
          } else {
            wbEl.classList.add("left-collapsed");
            document.getElementById("toggle-left-rail")?.classList.remove("active");
          }
          mutGuard = false;
        }
        lastLeftCollapsed = wbEl.classList.contains("left-collapsed");
      }
      requestAnimationFrame(syncCanvasSafeChrome);
      setTimeout(syncCanvasSafeChrome, 240);
    }).observe(wbEl, { attributes: true, attributeFilter: ["class"] });
  }
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => requestAnimationFrame(syncCanvasSafeChrome));
    const lr = document.querySelector(".agent-rail");
    const rp = document.querySelector(".context-panel");
    if (lr) ro.observe(lr);
    if (rp) ro.observe(rp);
  }
  requestAnimationFrame(syncCanvasSafeChrome);
  setTimeout(syncCanvasSafeChrome, 350);

  let activeTab: TwinDockTab | null = null;
  let quakeIntensity: 6 | 7 | 8 = 7;
  let quakeSlowMo = false;
  const pgaSamples: Array<{ g: number; alert: boolean }> = [];
  const pgaCanvas = dock.querySelector<HTMLCanvasElement>("#tsd-pga-canvas")!;
  const pgaCtx = pgaCanvas.getContext("2d")!;

  const drawSeismograph = (status?: SeismicDrillStatus) => {
    const w = pgaCanvas.width;
    const h = pgaCanvas.height;
    pgaCtx.clearRect(0, 0, w, h);
    pgaCtx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    pgaCtx.lineWidth = 1;
    pgaCtx.beginPath();
    pgaCtx.moveTo(0, h / 2);
    pgaCtx.lineTo(w, h / 2);
    pgaCtx.stroke();

    if (!pgaSamples.length) {
      pgaCtx.fillStyle = "rgba(148, 163, 184, 0.7)";
      pgaCtx.font = "11px sans-serif";
      pgaCtx.fillText("El Centro 双水平向强震仪就绪", 28, h / 2 + 4);
      return;
    }
    pgaCtx.strokeStyle = status?.events?.some((e) => e.kind.startsWith("toppled")) ? "#f87171" : "#38bdf8";
    pgaCtx.lineWidth = 1.8;
    pgaCtx.beginPath();
    const maxN = 90;
    const slice = pgaSamples.slice(-maxN);
    slice.forEach((pt, idx) => {
      const x = (idx / Math.max(1, maxN - 1)) * w;
      const y = h / 2 - Math.max(-1, Math.min(1, pt.g / 0.24)) * (h * 0.45);
      if (idx === 0) pgaCtx.moveTo(x, y);
      else pgaCtx.lineTo(x, y);
    });
    pgaCtx.stroke();
    slice.forEach((pt, idx) => {
      if (!pt.alert) return;
      const x = (idx / Math.max(1, maxN - 1)) * w;
      pgaCtx.fillStyle = "#ef4444";
      pgaCtx.beginPath();
      pgaCtx.arc(x, 6, 3.2, 0, Math.PI * 2);
      pgaCtx.fill();
    });
  };
  drawSeismograph();

  const collapseBtn = dock.querySelector<HTMLButtonElement>("#tsd-collapse-toggle")!;
  const setCollapsed = (collapsed: boolean) => {
    dock.classList.toggle("is-collapsed", collapsed);
    collapseBtn.textContent = collapsed ? "展开控制台 ▲" : "收起 ▼";
  };

  const openTab = async (tab: TwinDockTab) => {
    host.ensure3DView();
    activeTab = tab;
    setCollapsed(false);
    dock.querySelectorAll<HTMLButtonElement>(".tsd-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tsdTab === tab);
    });
    dock.querySelectorAll<HTMLElement>(".tsd-pane").forEach((p) => {
      p.classList.toggle("active", p.dataset.tsdPane === tab);
    });

    const proj = host.getProject();
    if (tab === "xau") {
      host.getSafetyPlugin()?.overlay?.hide?.();
      host.xauOverlay.setEnabled(true, proj?.plan);
      syncXauUi(host.xauOverlay.getPatrolStatus());
    } else {
      host.xauOverlay.setEnabled(false);
      document.getElementById("topbar-xau-btn")?.classList.remove("active");
    }

    if (tab === "radar" && proj) {
      await host.getSafetyPlugin()?.runAudit?.();
      refreshRadarKpi();
    } else {
      host.getSafetyPlugin()?.overlay?.hide?.();
    }
  };

  collapseBtn.addEventListener("click", () => {
    const nextCollapsed = !dock.classList.contains("is-collapsed");
    setCollapsed(nextCollapsed);
    if (nextCollapsed) {
      host.xauOverlay.setEnabled(false);
      host.getSafetyPlugin()?.overlay?.hide?.();
      document.getElementById("topbar-xau-btn")?.classList.remove("active");
      dock.querySelectorAll(".tsd-tab").forEach((b) => b.classList.remove("active"));
      activeTab = null;
    } else if (!activeTab) {
      void openTab("xau");
    }
  });

  dock.querySelectorAll<HTMLButtonElement>(".tsd-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tsdTab as TwinDockTab;
      if (activeTab === tab && !dock.classList.contains("is-collapsed")) {
        setCollapsed(true);
        if (tab === "xau") host.xauOverlay.setEnabled(false);
        if (tab === "radar") host.getSafetyPlugin()?.overlay?.hide?.();
        btn.classList.remove("active");
        activeTab = null;
        return;
      }
      void openTab(tab);
    });
  });

  // --- Pane 1: XAU Patrol Controls ---
  const roleEl = dock.querySelector<HTMLElement>("#tsd-xau-role")!;
  const playBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-play")!;
  const scrubEl = dock.querySelector<HTMLInputElement>("#tsd-xau-scrub")!;
  const speedBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-speed")!;
  const camBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-cam")!;
  const doorsBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-doors")!;
  const xauStatusEl = dock.querySelector<HTMLElement>("#tsd-xau-status")!;
  const xauHealBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-autorepair")!;

  const syncXauUi = (st: XauPatrolLiveStatus) => {
    roleEl.textContent = `${st.roleLabel} (${st.currentFloor}F)`;
    playBtn.innerHTML = st.playing ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg><span>暂停巡检</span>' : '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>播放巡检</span>';
    scrubEl.value = String(Math.round(st.progress * 100));
    speedBtn.textContent = `${st.speed}.0x`;
    speedBtn.classList.toggle("active", st.speed === 2);
    camBtn.classList.toggle("active", st.followCamera);
    camBtn.innerHTML = st.followCamera ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>退出跟拍 (回鸟瞰)</span>' : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>第一人称跟拍</span>';
    const totalBlk = host.xauOverlay.lastStats.blockedCount;
    if (st.blocked && st.blockedMessage) {
      xauStatusEl.textContent = st.blockedMessage;
      xauStatusEl.classList.add("alert");
      xauHealBtn.hidden = false;
    } else if (totalBlk > 0) {
      xauStatusEl.textContent = `检出 ${totalBlk} 处空间阻断隐患 | 点击播放实测碰撞卡尺`;
      xauStatusEl.classList.add("alert");
      xauHealBtn.hidden = false;
    } else {
      xauStatusEl.textContent = `全绿畅通 PASS | 实时推门 ${st.doorsOpenedCount} 扇 | 进度 ${Math.round(st.progress * 100)}%`;
      xauStatusEl.classList.remove("alert");
      xauHealBtn.hidden = true;
    }
  };
  host.xauOverlay.setPatrolStatusListener(syncXauUi);

  playBtn.addEventListener("click", () => {
    const st = host.xauOverlay.getPatrolStatus();
    if (st.playing) host.xauOverlay.pausePatrol();
    else host.xauOverlay.playPatrol();
  });
  dock.querySelector("#tsd-xau-reset")?.addEventListener("click", () => host.xauOverlay.resetPatrol());
  const handleScrub = () => {
    const proj = host.getProject();
    if (!host.xauOverlay.isEnabled() && proj?.plan) {
      host.xauOverlay.setEnabled(true, proj.plan);
    }
    host.xauOverlay.pausePatrol();
    host.xauOverlay.seekPatrol(Number(scrubEl.value) / 100);
    syncXauUi(host.xauOverlay.getPatrolStatus());
  };
  scrubEl.addEventListener("input", handleScrub);
  scrubEl.addEventListener("change", handleScrub);
  speedBtn.addEventListener("click", () => {
    const next = host.xauOverlay.getPatrolStatus().speed === 1 ? 2 : 1;
    host.xauOverlay.setPatrolSpeed(next);
  });
  camBtn.addEventListener("click", () => {
    host.xauOverlay.setFollowCamera(!host.xauOverlay.getPatrolStatus().followCamera);
  });
  doorsBtn.addEventListener("click", () => {
    const nowOpen = host.toggleOpenAllDoors();
    doorsBtn.textContent = nowOpen ? "复位全部门柜" : "门柜全开检验";
  });
  xauHealBtn.addEventListener("click", async () => {
    host.xauOverlay.resetPatrol();
    await host.getSafetyPlugin()?.triggerAutoRepairFromDock?.();
    setTimeout(() => {
      const proj = host.getProject();
      if (proj) {
        host.xauOverlay.rebuild(proj.plan);
        syncXauUi(host.xauOverlay.getPatrolStatus());
      }
    }, 350);
  });

  // --- Pane 2: Seismic Drill + PGA Seismograph ---
  const quakeReadout = dock.querySelector<HTMLElement>("#tsd-quake-readout")!;
  const slowBtn = dock.querySelector<HTMLButtonElement>("#tsd-quake-slow")!;
  dock.querySelectorAll<HTMLButtonElement>("[data-tsd-int]").forEach((b) => {
    b.addEventListener("click", () => {
      quakeIntensity = Number(b.dataset.tsdInt) as 6 | 7 | 8;
      dock.querySelectorAll("[data-tsd-int]").forEach((x) => x.classList.toggle("active", x === b));
      const pga = quakeIntensity === 8 ? "0.48g" : quakeIntensity === 7 ? "0.34g" : "0.18g";
      quakeReadout.textContent = `PGA ${pga} | 待发震`;
    });
  });
  slowBtn.addEventListener("click", () => {
    quakeSlowMo = !quakeSlowMo;
    slowBtn.classList.toggle("active", quakeSlowMo);
    host.getSafetyPlugin()?.drill?.setTimeScale?.(quakeSlowMo ? 0.5 : 1.0);
  });
  dock.querySelector("#tsd-quake-start")?.addEventListener("click", async () => {
    pgaSamples.length = 0;
    let lastEventLen = 0;
    await host.getSafetyPlugin()?.startSeismicFromDock?.(
      quakeIntensity,
      quakeSlowMo ? 0.5 : 1.0,
      (st: SeismicDrillStatus) => {
        const hasNewAlert = st.events.length > lastEventLen && st.events.slice(lastEventLen).some((e) => e.kind !== "anchored_safe");
        lastEventLen = st.events.length;
        pgaSamples.push({ g: st.waveAccelG, alert: hasNewAlert });
        drawSeismograph(st);
        const toppled = st.events.filter((e) => e.kind.startsWith("toppled")).length;
        quakeReadout.textContent = st.finished
          ? toppled > 0
            ? `演练结束 | ${toppled} 件未锚固高柜倾覆!`
            : `演练结束 | 全屋 L 型墙锚零倾覆 PASS`
          : `t=${st.elapsedSec.toFixed(1)}s | 瞬时 ${st.waveAccelG.toFixed(2)}g`;
        quakeReadout.classList.toggle("alert", toppled > 0);
      },
    );
  });
  dock.querySelector("#tsd-quake-reset")?.addEventListener("click", () => {
    host.getSafetyPlugin()?.resetSeismicFromDock?.();
    pgaSamples.length = 0;
    drawSeismograph();
    quakeReadout.classList.remove("alert");
    quakeReadout.textContent = `已无损复位 1F/2F 全部家具刚体`;
  });

  // --- Pane 3: 60GHz Radar Field ---
  const radarKpi = dock.querySelector<HTMLElement>("#tsd-radar-kpi")!;
  const radarHealBtn = dock.querySelector<HTMLButtonElement>("#tsd-radar-heal")!;
  const refreshRadarKpi = () => {
    const aud = host.getSafetyPlugin()?.getLastAudit?.();
    const ratio = aud?.safetyAudit?.radar?.coverageRatio;
    if (typeof ratio === "number") {
      const pct = (ratio * 100).toFixed(1);
      const ok = ratio >= 0.85;
      radarKpi.textContent = ok ? `60GHz 全域覆盖 ${pct}% (达标 PASS)` : `60GHz 覆盖率仅 ${pct}% (存在高柜遮挡盲区)`;
      radarKpi.classList.toggle("alert", !ok);
      radarHealBtn.hidden = ok;
    }
  };
  dock.querySelector("#tsd-radar-scan")?.addEventListener("click", async () => {
    await host.getSafetyPlugin()?.runAudit?.();
    refreshRadarKpi();
  });
  dock.querySelector("#tsd-radar-night")?.addEventListener("click", (e) => {
    host.getSafetyPlugin()?.toggleNightRiseFromDock?.();
    (e.currentTarget as HTMLElement).classList.toggle("active");
  });
  radarHealBtn.addEventListener("click", async () => {
    radarHealBtn.disabled = true;
    try {
      await host.getSafetyPlugin()?.triggerAutoRepairFromDock?.();
      const proj = host.getProject();
      if (proj && host.xauOverlay.isEnabled()) {
        host.xauOverlay.rebuild(proj.plan);
      }
      refreshRadarKpi();
    } finally {
      radarHealBtn.disabled = false;
    }
  });

  // --- Pane 4: HarmonyOS 5-Mode Physical Actuation ---
  const hmReadout = dock.querySelector<HTMLElement>("#tsd-hm-Readout")!;
  dock.querySelectorAll<HTMLButtonElement>("[data-tsd-hm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.tsdHm as HarmonySceneMode;
      if (mode !== "away_guard") {
        host.getSafetyPlugin()?.overlay?.hide?.();
      }
      dock.querySelectorAll("[data-tsd-hm]").forEach((b) => b.classList.toggle("active", b === btn));
      host.getSafetyPlugin()?.setHarmonySceneMode?.(mode);
      const cfg = HARMONY_SCENE_MODES[mode];
      const pct = Math.round(cfg.curtainOpenRatio * 100);
      hmReadout.textContent = `电动窗帘平滑调至 ${pct}% | ${cfg.kelvin} | ${cfg.soundWaves ? "Sound X 3D 声波环激活" : "静音守护态"}`;
    });
  });
  const plcBtn = dock.querySelector<HTMLButtonElement>("#tsd-open-plc-drawer");
  plcBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    (window as any).__actiscapePlcDrawer?.toggle?.("plc");
    const drawerEl = document.getElementById("harmony-plc-drawer");
    plcBtn.classList.toggle("active", Boolean(drawerEl && !drawerEl.hidden));
  });
  window.addEventListener("actiscape:plc-drawer-visibility", ((ev: CustomEvent) => {
    plcBtn?.classList.toggle("active", Boolean(ev.detail?.open));
  }) as EventListener);

  const api = {
    openTab,
    setCollapsed,
    onProjectChanged: () => {
      pgaSamples.length = 0;
      drawSeismograph();
      radarKpi.textContent = "60GHz 覆盖率检测中…";
      radarKpi.classList.remove("alert");
      radarHealBtn.hidden = true;
      if (activeTab !== "radar") {
        host.getSafetyPlugin()?.overlay?.hide?.();
      } else {
        void host.getSafetyPlugin()?.runAudit?.().then(() => refreshRadarKpi());
      }
      if (activeTab === "xau") {
        const proj = host.getProject();
        if (proj?.plan) host.xauOverlay.setEnabled(true, proj.plan);
        syncXauUi(host.xauOverlay.getPatrolStatus());
      } else {
        host.xauOverlay.setEnabled(false);
      }
    },
  };
  (window as any).__actiscapeTwinStageDock = api;
  return api;
}
