import { HARMONY_SCENE_MODES, type HarmonySceneMode } from "./harmony-devices-3d.js";
import type { XauActivityOverlayController, XauPatrolLiveStatus } from "./xau-activity-overlay.js";
import type { SeismicDrillStatus } from "../physics/rapier-world.js";

export type TwinDockTab = "xau" | "seismic" | "radar" | "harmony";

const DOCK_CSS = `
#twin-stage-dock {
  position: absolute;
  left: 50%;
  bottom: 38px;
  transform: translateX(-50%);
  z-index: 36;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: min(calc(100% - 24px), 940px);
  min-width: 0;
  max-width: calc(100% - 24px);
  padding: 8px 12px;
  border-radius: 13px;
  background: rgba(250, 249, 245, 0.95);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(24, 24, 27, 0.11);
  box-shadow: 0 16px 40px -14px rgba(24, 24, 27, 0.18);
  color: #18181b;
  font-size: 12px;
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
  gap: 6px;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #3f3f46;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}
.tsd-tab:hover {
  background: #f5f0e8;
  border-color: #8c5a3c;
  color: #18181b;
}
.tsd-tab.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
  font-weight: 600;
}
.tsd-collapse-btn {
  appearance: none;
  border: 1px solid #ddd8cd;
  background: #efece4;
  color: #3f3f46;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.tsd-collapse-btn:hover {
  color: #18181b;
  background: #e5e1d7;
}
.tsd-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 6px;
  border-top: 1px solid #e6e2d8;
}
.tsd-pane {
  display: none;
  width: 100%;
  flex-direction: column;
  align-items: stretch;
  gap: 7px;
}
.tsd-pane.active {
  display: flex;
}
.tsd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.tsd-script-bar {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 5px;
  border-top: 1px dashed #e3dfd6;
}
.tsd-script-strip {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  flex-wrap: nowrap;
}
.tsd-script-strip::-webkit-scrollbar { display: none; }
.tsd-script-label {
  font-size: 11px;
  color: #6e6d68;
  font-weight: 500;
  margin-right: 2px;
  white-space: nowrap;
  flex-shrink: 0;
}
.tsd-step-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #3f3f46;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s ease;
  white-space: nowrap;
  flex-shrink: 0;
}
.tsd-step-chip:hover {
  border-color: #8c5a3c;
  background: #f5f0e8;
  color: #18181b;
}
.tsd-step-chip.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
  font-weight: 600;
}
.tsd-step-chip.blocked {
  border-color: #e5bfb8;
  background: #faf1ef;
  color: #a63a2b;
}
.tsd-step-chip.blocked.active {
  background: #a63a2b;
  border-color: #a63a2b;
  color: #faf9f5;
}
.tsd-step-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #3f624d;
  flex-shrink: 0;
}
.tsd-step-chip.blocked .tsd-step-dot { background: #a63a2b; }
.tsd-step-chip.active .tsd-step-dot { background: #faf9f5; }
.tsd-live-harmony {
  display: block;
  font-size: 11px;
  color: #6e4730;
  background: #f5efe7;
  border: 1px solid #e2d4c2;
  border-radius: 7px;
  padding: 3px 10px;
  line-height: 1.4;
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
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #27272a;
  border-radius: 8px;
  padding: 5px 11px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}
.tsd-btn:hover {
  border-color: #8c5a3c;
  background: #f5f0e8;
  color: #18181b;
}
.tsd-btn.primary {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
}
.tsd-btn.primary:hover {
  background: #8c5a3c;
  border-color: #8c5a3c;
}
.tsd-btn.danger {
  background: #a63a2b;
  border-color: #a63a2b;
  color: #faf9f5;
}
.tsd-btn.active {
  background: #f3ece5;
  border-color: #8c5a3c;
  color: #6e4730;
  font-weight: 600;
}
.tsd-pill {
  padding: 3px 10px;
  border-radius: 999px;
  background: #f3f1eb;
  border: 1px solid #dcd7cb;
  color: #3f5848;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.tsd-pill.alert {
  background: #faf1ef;
  border-color: #e5bfb8;
  color: #a63a2b;
}
.tsd-scrubber {
  width: 96px;
  accent-color: #8c5a3c;
  cursor: pointer;
}
.tsd-wave-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #f4f2ec;
  border: 1px solid #dedad0;
  border-radius: 8px;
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
      <div class="tsd-tabs" role="tablist" aria-label="空间动态检查与灯光体验台">
        <button type="button" class="tsd-tab" data-tsd-tab="xau"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="m9 20 3-6 3 6"/><path d="m6 8 6 2 6-2"/><path d="M12 10v4"/></svg><span>走动与开门检查</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="seismic"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg><span>地震稳固测试</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="radar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/></svg><span>感应覆盖范围</span></button>
        <button type="button" class="tsd-tab" data-tsd-tab="harmony"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg><span>全屋灯光氛围</span></button>
      </div>
      <button type="button" class="tsd-collapse-btn" id="tsd-collapse-toggle">展开体验台 ▲</button>
    </div>
    <div class="tsd-body">
      <div class="tsd-pane" data-tsd-pane="xau">
        <div class="tsd-row">
          <div class="tsd-group">
            <span class="tsd-pill" id="tsd-xau-role">日常试住模拟</span>
            <button type="button" class="tsd-btn primary" id="tsd-xau-play"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>开始试住</span></button>
            <button type="button" class="tsd-btn" id="tsd-xau-reset"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg><span>复位</span></button>
            <input type="range" min="0" max="100" value="0" class="tsd-scrubber" id="tsd-xau-scrub" title="拖动查看沿途各位置" />
            <button type="button" class="tsd-btn" id="tsd-xau-speed">1.0x</button>
            <button type="button" class="tsd-btn" id="tsd-xau-cam"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>人眼视角跟拍</span></button>
            <button type="button" class="tsd-btn" id="tsd-xau-doors">打开全部门柜</button>
            <button type="button" class="tsd-btn active" id="tsd-xau-autolink" title="走动到不同房间时自动切换华为全屋灯光与窗帘">联动全屋灯光</button>
          </div>
          <div class="tsd-group">
            <span class="tsd-pill" id="tsd-xau-status">就绪｜A* 实景避障寻路与门柜开合检验</span>
            <button type="button" class="tsd-btn danger" id="tsd-xau-autorepair" hidden><span>自动摆顺家具</span></button>
          </div>
        </div>
        <div class="tsd-script-bar" id="tsd-script-bar" hidden>
          <div class="tsd-script-strip">
            <span class="tsd-script-label">行动剧本</span>
            <div class="tsd-script-strip" id="tsd-script-steps"></div>
          </div>
          <span class="tsd-live-harmony" id="tsd-xau-harmony-live">华为全屋预调试就绪｜点击上方站点或开始试住触发实景联动</span>
        </div>
      </div>

      <div class="tsd-pane" data-tsd-pane="seismic">
        <div class="tsd-row">
          <div class="tsd-group">
            <button type="button" class="tsd-btn" data-tsd-int="6">6度微震</button>
            <button type="button" class="tsd-btn active" data-tsd-int="7">7度设防</button>
            <button type="button" class="tsd-btn" data-tsd-int="8">8度强震</button>
            <button type="button" class="tsd-btn primary" id="tsd-quake-start"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>开始震动测试</span></button>
            <button type="button" class="tsd-btn" id="tsd-anchor-toggle"><span>拆除高柜防倒锚固</span></button>
            <button type="button" class="tsd-btn" id="tsd-quake-slow">0.5x 慢动作</button>
            <button type="button" class="tsd-btn" id="tsd-quake-reset"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg><span>恢复原位</span></button>
          </div>
          <div class="tsd-wave-wrap">
            <canvas id="tsd-pga-canvas" width="220" height="38"></canvas>
            <span class="tsd-pill" id="tsd-quake-readout">7度设防｜待测试</span>
          </div>
        </div>
      </div>

      <div class="tsd-pane" data-tsd-pane="radar">
        <div class="tsd-row">
          <div class="tsd-group">
            <span class="tsd-pill" id="tsd-radar-kpi">感应覆盖测算中…</span>
            <button type="button" class="tsd-btn primary" id="tsd-radar-scan"><span>重新测算范围</span></button>
            <button type="button" class="tsd-btn" id="tsd-radar-toggle"><span>拆除顶装雷达（测盲区）</span></button>
            <button type="button" class="tsd-btn" id="tsd-radar-night"><span>模拟夜间起夜亮柔光</span></button>
            <button type="button" class="tsd-btn danger" id="tsd-radar-heal" hidden><span>自动移开高柜遮挡</span></button>
          </div>
          <span style="font-size:11.5px;color:#6e6d68;">可直接拖动天花板上的圆形感应器调整安装位置</span>
        </div>
      </div>

      <div class="tsd-pane" data-tsd-pane="harmony">
        <div class="tsd-row">
          <div class="tsd-group">
            <button type="button" class="tsd-btn active" data-tsd-hm="welcome">回家亮灯</button>
            <button type="button" class="tsd-btn" data-tsd-hm="focus">阅读办公</button>
            <button type="button" class="tsd-btn" data-tsd-hm="cinema">观影暗场</button>
            <button type="button" class="tsd-btn" data-tsd-hm="night_care">起夜柔光</button>
            <button type="button" class="tsd-btn" data-tsd-hm="away_guard">离家节能</button>
            <button type="button" class="tsd-btn" id="tsd-open-plc-drawer">华为智家空间预调试</button>
          </div>
          <span class="tsd-pill" id="tsd-hm-Readout">窗帘打开 85% ｜ 4000K 暖白灯光 ｜ 音响轻柔播放</span>
        </div>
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
  let forcedFloorTag: string | null = null;
  window.addEventListener("actiscape:floor-mode", (ev: any) => {
    const m = ev?.detail?.mode;
    forcedFloorTag = m === 2 || m === "2" ? "2F" : m === 1 || m === "1" ? "1F" : null;
    const rEl = dock.querySelector<HTMLElement>("#tsd-xau-role");
    if (rEl && rEl.textContent) {
      const stNow = host.xauOverlay.getPatrolStatus();
      const flTag = forcedFloorTag || `${stNow.currentFloor}F`;
      rEl.textContent = rEl.textContent.replace(/\([12]F\)/, `(${flTag})`);
    }
  });
  let quakeIntensity: 6 | 7 | 8 = 7;
  let quakeSlowMo = false;
  const pgaSamples: Array<{ g: number; alert: boolean }> = [];
  const pgaCanvas = dock.querySelector<HTMLCanvasElement>("#tsd-pga-canvas")!;
  const pgaCtx = pgaCanvas.getContext("2d")!;

  const drawSeismograph = (status?: SeismicDrillStatus) => {
    const w = pgaCanvas.width;
    const h = pgaCanvas.height;
    pgaCtx.clearRect(0, 0, w, h);
    pgaCtx.strokeStyle = "rgba(24, 24, 27, 0.14)";
    pgaCtx.lineWidth = 1;
    pgaCtx.beginPath();
    pgaCtx.moveTo(0, h / 2);
    pgaCtx.lineTo(w, h / 2);
    pgaCtx.stroke();

    if (!pgaSamples.length) {
      pgaCtx.fillStyle = "#78756e";
      pgaCtx.font = "11px sans-serif";
      pgaCtx.fillText("震动波形记录就绪", 62, h / 2 + 4);
      return;
    }
    pgaCtx.strokeStyle = status?.events?.some((e) => e.kind.startsWith("toppled")) ? "#a63a2b" : "#8c5a3c";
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
    collapseBtn.textContent = collapsed ? "展开体验台 ▲" : "收起 ▼";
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

  // --- Pane 1: XAU Patrol Controls + Daily Living Script & Live Huawei Linkage ---
  const roleEl = dock.querySelector<HTMLElement>("#tsd-xau-role")!;
  const playBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-play")!;
  const scrubEl = dock.querySelector<HTMLInputElement>("#tsd-xau-scrub")!;
  const speedBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-speed")!;
  const camBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-cam")!;
  const doorsBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-doors")!;
  const autoLinkBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-autolink")!;
  const xauStatusEl = dock.querySelector<HTMLElement>("#tsd-xau-status")!;
  const xauHealBtn = dock.querySelector<HTMLButtonElement>("#tsd-xau-autorepair")!;
  const scriptBarEl = dock.querySelector<HTMLElement>("#tsd-script-bar")!;
  const scriptStepsEl = dock.querySelector<HTMLElement>("#tsd-script-steps")!;
  const harmonyLiveEl = dock.querySelector<HTMLElement>("#tsd-xau-harmony-live")!;
  let autoLinkHarmony = true;
  let lastScriptKey = "";

  autoLinkBtn.addEventListener("click", () => {
    autoLinkHarmony = !autoLinkHarmony;
    autoLinkBtn.classList.toggle("active", autoLinkHarmony);
    harmonyLiveEl.textContent = autoLinkHarmony ? "已开启：走动到各区自动联动华为灯光" : "已暂停自动灯光联动";
  });

  window.addEventListener("actiscape:script-step-trigger", (ev: any) => {
    const step = ev?.detail?.step;
    if (!step) return;
    if (autoLinkHarmony && step.harmonyMode) {
      host.getSafetyPlugin()?.setHarmonySceneMode?.(step.harmonyMode);
      (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(
        step.reachable ? "#8c5a3c" : "#a63a2b",
        !step.reachable,
      );
      dock.querySelectorAll<HTMLButtonElement>("[data-tsd-hm]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tsdHm === step.harmonyMode);
      });
      harmonyLiveEl.textContent = `已联动：${step.harmonyEventLabel}`;
      harmonyLiveEl.title = `${step.harmonyDeviceLabel} — ${step.harmonyEventLabel}`;
    } else {
      harmonyLiveEl.textContent = `当前站点：${step.shortTitle}｜${step.actionVerb}`;
    }
  });

  const renderScriptChips = (st: XauPatrolLiveStatus) => {
    const steps = st.scriptSteps || [];
    if (!steps.length) {
      scriptBarEl.hidden = true;
      return;
    }
    scriptBarEl.hidden = false;
    const key = steps.map((s) => `${s.id}:${s.shortTitle}:${s.reachable ? 1 : 0}`).join("|");
    if (key !== lastScriptKey) {
      lastScriptKey = key;
      const firstStep = steps[0];
      if (firstStep?.harmonyEventLabel) {
        harmonyLiveEl.textContent = `待联动：${firstStep.harmonyEventLabel}`;
        harmonyLiveEl.title = `${firstStep.harmonyDeviceLabel} — ${firstStep.harmonyEventLabel}`;
      } else {
        harmonyLiveEl.textContent = "华为全屋预调试就绪｜点击上方站点或开始试住触发实景联动";
      }
      scriptStepsEl.innerHTML = steps
        .slice(0, 8)
        .map(
          (s, idx) =>
            `<button type="button" class="tsd-step-chip ${s.reachable ? "" : "blocked"}" data-script-idx="${idx}" title="${s.actionVerb}"><span class="tsd-step-dot"></span><span>${s.order}. ${s.shortTitle}</span></button>`,
        )
        .join("");
      scriptStepsEl.querySelectorAll<HTMLButtonElement>("[data-script-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.scriptIdx || 0);
          host.xauOverlay.jumpToScriptStep(idx);
        });
      });
    }
    scriptStepsEl.querySelectorAll<HTMLButtonElement>("[data-script-idx]").forEach((btn) => {
      const idx = Number(btn.dataset.scriptIdx || -1);
      btn.classList.toggle("active", idx === st.activeStepIndex);
    });
  };

  const syncXauUi = (st: XauPatrolLiveStatus) => {
    roleEl.textContent = `${st.roleLabel} (${st.playing ? `${st.currentFloor}F` : (forcedFloorTag || `${st.currentFloor}F`)})`;
    playBtn.innerHTML = st.playing ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg><span>暂停试住</span>' : '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg><span>开始试住</span>';
    scrubEl.value = String(Math.round(st.progress * 100));
    speedBtn.textContent = `${st.speed}.0x`;
    speedBtn.classList.toggle("active", st.speed === 2);
    camBtn.classList.toggle("active", st.followCamera);
    camBtn.innerHTML = st.followCamera ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>返回全局俯视</span>' : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg><span>人眼视角跟拍</span>';
    renderScriptChips(st);
    const totalBlk = host.xauOverlay.lastStats.blockedCount;
    const navBlockedCnt = (st.scriptSteps || []).filter((s) => !s.reachable).length;
    if (st.blocked && st.blockedMessage) {
      xauStatusEl.textContent = st.blockedMessage;
      xauStatusEl.classList.add("alert");
      xauHealBtn.hidden = false;
    } else if (totalBlk > 0 || navBlockedCnt > 0) {
      xauStatusEl.textContent = `发现 ${Math.max(totalBlk, navBlockedCnt)} 处过道或开门受阻｜点击步骤或开始试住定位`;
      xauStatusEl.classList.add("alert");
      xauHealBtn.hidden = false;
    } else {
      xauStatusEl.textContent =
        st.playing || st.progress > 0.01
          ? `A* 实景避障顺畅｜${st.activeStep ? st.activeStep.shortTitle : "沿途巡检"}（${Math.round(st.progress * 100)}%）`
          : "全屋过道宽敞、门柜开合与智能预调试就绪";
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
      quakeReadout.textContent = `${quakeIntensity}度震动测试｜就绪`;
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
            ? `演练结束 | ${toppled} 组高柜未固定发生倾倒`
            : `演练结束 | 全屋高柜稳固无倾倒`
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
    quakeReadout.textContent = `已将全部家具恢复原位`;
  });

  // V24: Seismic Anchor Toggle & Radar Install/Remove Toggle
  const anchorToggleBtn = dock.querySelector<HTMLButtonElement>("#tsd-anchor-toggle")!;
  const syncAnchorToggleBtn = () => {
    const plan = host.getProject()?.plan;
    const tall = (plan?.furniture || []).filter(
      (f: any) =>
        Number(f.h || 0) >= 1400 &&
        Number(f.h || 0) / Math.max(1, Math.min(Number(f.w || 500), Number(f.d || 500))) >= 2.0 &&
        !/plant|lamp|curtain|art|mirror|column|pillar|door|window/i.test(`${f.key || ""} ${f.type || ""}`),
    );
    const unanchored = tall.filter((f: any) => !(f.opt as any)?.wallAnchored);
    if (!tall.length) {
      anchorToggleBtn.hidden = true;
      return;
    }
    anchorToggleBtn.hidden = false;
    if (unanchored.length > 0) {
      anchorToggleBtn.textContent = `按推荐加装防倒墙锚（${unanchored.length} 柜待加固）`;
      anchorToggleBtn.classList.add("primary");
      anchorToggleBtn.classList.remove("danger");
      quakeReadout.textContent = `警告：${unanchored.length} 组高柜未防倒固定，可先震动演练看倾倒风险`;
      quakeReadout.classList.add("alert");
    } else {
      anchorToggleBtn.textContent = `拆除高柜防倒锚固（测未加固倾倒）`;
      anchorToggleBtn.classList.remove("primary");
      anchorToggleBtn.classList.remove("danger");
    }
  };
  anchorToggleBtn.addEventListener("click", async () => {
    const plan = host.getProject()?.plan;
    const anyUnanchored = (plan?.furniture || []).some(
      (f: any) =>
        Number(f.h || 0) >= 1400 &&
        Number(f.h || 0) / Math.max(1, Math.min(Number(f.w || 500), Number(f.d || 500))) >= 2.0 &&
        !(f.opt as any)?.wallAnchored,
    );
    anchorToggleBtn.disabled = true;
    try {
      await host.getSafetyPlugin()?.manageSmartDevices?.({
        action: "toggle_anchors",
        anchored: anyUnanchored,
      });
      syncAnchorToggleBtn();
    } finally {
      anchorToggleBtn.disabled = false;
    }
  });

  // --- Pane 3: 60GHz Radar Field ---
  const radarKpi = dock.querySelector<HTMLElement>("#tsd-radar-kpi")!;
  const radarHealBtn = dock.querySelector<HTMLButtonElement>("#tsd-radar-heal")!;
  const radarToggleBtn = dock.querySelector<HTMLButtonElement>("#tsd-radar-toggle")!;
  const refreshRadarKpi = () => {
    const plan = host.getProject()?.plan;
    const aud = host.getSafetyPlugin()?.getLastAudit?.();
    const isManaged = Boolean((plan?.source as any)?.harmonyDevicesManaged);
    const radarRemoved =
      Boolean((plan?.source as any)?.safetyProfile?.radarUninstalled) ||
      (isManaged &&
        Array.isArray((plan?.source as any)?.harmonyDevices) &&
        !(plan?.source as any).harmonyDevices.some((d: any) => d.kind === "radar_60g"));
    const sensorsLen = aud?.safetyAudit?.radar?.sensors?.length;
    const noRadar = radarRemoved || sensorsLen === 0;
    if (noRadar) {
      radarKpi.textContent = "未安装顶装雷达（覆盖率 0.0%，存在跌倒监护盲区）";
      radarKpi.classList.add("alert");
      radarHealBtn.hidden = true;
      radarToggleBtn.textContent = "按推荐安装 60GHz 雷达";
      radarToggleBtn.classList.add("primary");
      return;
    }
    radarToggleBtn.textContent = "拆除顶装雷达（测无感应盲区）";
    radarToggleBtn.classList.remove("primary");
    const ratio = aud?.safetyAudit?.radar?.coverageRatio;
    if (typeof ratio === "number") {
      const pct = (ratio * 100).toFixed(1);
      const ok = ratio >= 0.85;
      radarKpi.textContent = ok ? `顶装感应覆盖 ${pct}%（无遮挡）` : `顶装感应覆盖仅 ${pct}%（高柜有遮挡）`;
      radarKpi.classList.toggle("alert", !ok);
      radarHealBtn.hidden = ok;
    }
  };
  radarToggleBtn.addEventListener("click", async () => {
    const plan = host.getProject()?.plan;
    const isManaged = Boolean((plan?.source as any)?.harmonyDevicesManaged);
    const noRadar =
      Boolean((plan?.source as any)?.safetyProfile?.radarUninstalled) ||
      (isManaged &&
        Array.isArray((plan?.source as any)?.harmonyDevices) &&
        !(plan?.source as any).harmonyDevices.some((d: any) => d.kind === "radar_60g"));
    radarToggleBtn.disabled = true;
    try {
      if (noRadar) {
        await host.getSafetyPlugin()?.manageSmartDevices?.({
          action: "install_recommended",
          kinds: ["radar_60g"],
          includeAnchors: false,
        });
        host.getSafetyPlugin()?.overlay?.show?.();
      } else {
        await host.getSafetyPlugin()?.manageSmartDevices?.({
          action: "remove_device",
          kind: "radar_60g",
        });
      }
      refreshRadarKpi();
      syncAnchorToggleBtn();
    } finally {
      radarToggleBtn.disabled = false;
    }
  });
  window.addEventListener("actiscape:smart-devices-changed", () => {
    refreshRadarKpi();
    syncAnchorToggleBtn();
  });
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
      hmReadout.textContent = `窗帘打开 ${pct}% ｜ ${cfg.kelvin} 灯光 ｜ ${cfg.soundWaves ? "背景音乐轻柔播放" : "全屋安静待机"}`;
    });
  });
  dock.querySelector("#tsd-open-plc-drawer")?.addEventListener("click", () => {
    (window as any).__actiscapePlcDrawer?.toggle?.("plc");
  });

  const api = {
    openTab,
    setCollapsed,
    onProjectChanged: () => {
      pgaSamples.length = 0;
      drawSeismograph();
      radarKpi.textContent = "感应覆盖测算中…";
      radarKpi.classList.remove("alert");
      radarHealBtn.hidden = true;
      lastScriptKey = "";
      syncAnchorToggleBtn();
      refreshRadarKpi();
      harmonyLiveEl.textContent = "华为全屋预调试就绪｜点击上方站点或开始试住触发实景联动";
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
