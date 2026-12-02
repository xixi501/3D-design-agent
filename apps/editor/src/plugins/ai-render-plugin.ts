import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";
import { svgIcon } from "../ui/icons.js";

export interface AiRenderRecord {
  renderId: string;
  projectId: string;
  revision: number;
  createdAt: string;
  stylePreset: string;
  styleLabel: string;
  lightingMood: string;
  lightingLabel: string;
  extraPrompt: string;
  provider: string;
  model: string;
  elapsedMs: number;
  cached: boolean;
  beforeUrl: string;
  afterUrl: string;
}

interface PresetItem {
  id: string;
  label: string;
  tagline: string;
  swatches: [string, string, string];
}

interface MoodItem {
  id: string;
  label: string;
}

export interface AiRenderPluginOptions {
  three: ThreeView;
  getProject: () => Project | undefined;
  setViewMode: (mode: "2d" | "split" | "3d") => void;
  notifyMessage: (msg: string) => void;
  onOpenMoodboard?: (heroRenderUrl?: string) => void;
}

const DEFAULT_PRESETS: PresetItem[] = [
  { id: "preserve", label: "忠实增强原风格", tagline: "保持原色材质 · 升级真实光影", swatches: ["#ece6dc", "#c8a982", "#353942"] },
  { id: "modern_luxury", label: "现代轻奢杂志风", tagline: "暖灰岩板 · 胡桃木 · 金属细节", swatches: ["#dcd6cd", "#6f4e37", "#2c3440"] },
  { id: "cream_french", label: "法式奶油柔光风", tagline: "奶杏柔雾墙 · 羊羔绒布艺", swatches: ["#f5efe6", "#dfc8b0", "#b89b7c"] },
  { id: "chinese_zen", label: "新中式禅意雅居", tagline: "深胡桃实木 · 东方留白光影", swatches: ["#efe9df", "#5c3d28", "#8c9e8a"] },
  { id: "japanese_wood", label: "日式原木自然光", tagline: "浅白橡木 · 亚麻清透日光", swatches: ["#f4f0e8", "#cfa97e", "#98a496"] },
  { id: "aging_care_warm", label: "适老暖木康养风", tagline: "防眩暖木 · 防滑哑光温馨感", swatches: ["#f2eadf", "#c99f72", "#6fa89b"] },
];

const DEFAULT_MOODS: MoodItem[] = [
  { id: "daylight", label: "自然晴日柔光" },
  { id: "warm_evening", label: "傍晚 3000K 暖居" },
  { id: "night_sleep_2700k", label: "深夜 2700K 起夜" },
];

function injectStyles() {
  if (document.getElementById("ai-render-plugin-css")) return;
  const st = document.createElement("style");
  st.id = "ai-render-plugin-css";
  st.textContent = `
.air-backdrop {
  position: fixed; inset: 0; z-index: 1250;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
}
.air-backdrop[hidden] { display: none !important; }
.air-modal {
  width: min(1240px, 96vw);
  max-height: 92vh;
  background: #faf9f6;
  border: 1px solid rgba(23, 55, 94, 0.14);
  border-radius: 18px;
  box-shadow: 0 28px 70px rgba(15, 23, 42, 0.34);
  display: flex; flex-direction: column;
  overflow: hidden;
  color: #1e293b;
}
.air-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
  background: #ffffff;
}
.air-head-left { display: flex; flex-direction: column; gap: 2px; }
.air-kicker { font-size: 10.5px; letter-spacing: 0.08em; font-weight: 700; color: #20897f; }
.air-head h2 { margin: 0; font-size: 17px; display: flex; align-items: center; gap: 8px; color: #17375e; }
.air-head-sub { margin: 0; font-size: 12px; color: #64748b; }
.air-close {
  width: 32px; height: 32px; border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12); background: #fff;
  font-size: 20px; line-height: 1; cursor: pointer; color: #334155;
}
.air-close:hover { background: #f1f5f9; }
.air-body {
  display: grid;
  grid-template-columns: minmax(0, 1.68fr) 336px;
  gap: 16px;
  padding: 16px 20px;
  overflow-y: auto;
  flex: 1;
}
@media (max-width: 980px) {
  .air-body { grid-template-columns: 1fr; }
}
.air-stage-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.air-stage-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
}
.air-mode-pills { display: inline-flex; background: #edeae4; padding: 3px; border-radius: 10px; gap: 2px; }
.air-mode-pills button {
  border: 0; background: transparent; padding: 5px 11px; border-radius: 8px;
  font-size: 12px; font-weight: 600; color: #475569; cursor: pointer;
}
.air-mode-pills button.active { background: #ffffff; color: #17375e; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
.air-meta-pill {
  font-size: 11.5px; color: #165e57; background: #e8f5f3;
  border: 1px solid rgba(32, 137, 127, 0.25); padding: 4px 10px; border-radius: 999px; font-weight: 600;
}
.air-canvas-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 14px;
  overflow: hidden;
  background: #e7e2d8;
  border: 1px solid rgba(15, 23, 42, 0.1);
  user-select: none;
}
.air-compare {
  position: relative; width: 100%; height: 100%; cursor: ew-resize;
}
.air-compare img {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
  pointer-events: none;
}
.air-after-clip {
  position: absolute; inset: 0; overflow: hidden;
}
.air-divider {
  position: absolute; top: 0; bottom: 0; width: 2px;
  background: #ffffff; box-shadow: 0 0 10px rgba(0,0,0,0.45);
  pointer-events: none;
}
.air-handle {
  position: absolute; top: 50%; transform: translate(-50%, -50%);
  width: 38px; height: 38px; border-radius: 50%;
  background: #ffffff; color: #17375e;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.35);
  border: 2px solid #20897f;
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 13px; pointer-events: none;
}
.air-tag {
  position: absolute; top: 12px; padding: 4px 10px; border-radius: 8px;
  font-size: 11.5px; font-weight: 700; color: #fff;
  background: rgba(15, 23, 42, 0.68); backdrop-filter: blur(4px);
  pointer-events: none;
}
.air-tag.left { left: 12px; }
.air-tag.right { right: 12px; background: rgba(32, 137, 127, 0.88); }
.air-sidebyside {
  display: grid; grid-template-columns: 1fr 1fr; gap: 6px; width: 100%; height: 100%; background: #1e293b; padding: 6px;
}
.air-sidebyside .air-sbs-pane { position: relative; border-radius: 8px; overflow: hidden; }
.air-sidebyside img { width: 100%; height: 100%; object-fit: cover; display: block; }
.air-busy {
  position: absolute; inset: 0; background: rgba(15, 23, 42, 0.62); backdrop-filter: blur(5px);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  color: #fff; z-index: 5; text-align: center; padding: 20px;
}
.air-spinner {
  width: 34px; height: 34px; border-radius: 50%;
  border: 3px solid rgba(255,255,255,0.28); border-top-color: #34d399;
  animation: airSpin 0.8s linear infinite;
}
@keyframes airSpin { to { transform: rotate(360deg); } }
.air-history {
  display: flex; gap: 8px; overflow-x: auto; padding: 4px 2px;
}
.air-hist-item {
  flex: 0 0 118px; border-radius: 10px; overflow: hidden; cursor: pointer;
  border: 2px solid transparent; background: #fff;
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.air-hist-item:hover { transform: translateY(-2px); }
.air-hist-item.active { border-color: #20897f; }
.air-hist-item img { width: 100%; height: 64px; object-fit: cover; display: block; }
.air-hist-item span {
  display: block; font-size: 10.5px; padding: 3px 5px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; color: #334155; font-weight: 600;
}
.air-ctrl-col {
  display: flex; flex-direction: column; gap: 12px;
  background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 14px; padding: 14px;
}
.air-sec-title { font-size: 12px; font-weight: 700; color: #17375e; margin: 0 0 6px; }
.air-preset-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.air-preset {
  text-align: left; padding: 8px 9px; border-radius: 10px; cursor: pointer;
  border: 1.5px solid #e2e8f0; background: #f8fafc;
  display: flex; flex-direction: column; gap: 4px;
 min-width: 0; white-space: normal; overflow: hidden; box-sizing: border-box; }
.air-preset.active { border-color: #20897f; background: #ecf7f5; }
.air-preset b { font-size: 12px; color: #0f172a; }
.air-preset small { font-size: 10px; color: #64748b; line-height: 1.25; }
.air-swatches { display: flex; gap: 4px; }
.air-swatches i { width: 14px; height: 14px; border-radius: 50%; border: 1px solid rgba(0,0,0,0.12); display: inline-block; }
.air-moods { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.air-mood {
  padding: 6px 4px; border-radius: 9px; border: 1.5px solid #e2e8f0; background: #f8fafc;
  font-size: 11px; font-weight: 600; color: #334155; cursor: pointer; text-align: center;
}
.air-mood.active { border-color: #17375e; background: #eef3fa; color: #17375e; }
.air-input {
  width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 10px;
  padding: 8px 10px; font-size: 12px; font-family: inherit; resize: none; min-height: 54px;
}
.air-primary-btn {
  width: 100%; padding: 11px 14px; border-radius: 11px; border: 0;
  background: linear-gradient(135deg, #17375e, #20897f);
  color: #fff; font-weight: 700; font-size: 13.5px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 6px;
}
.air-primary-btn:disabled { opacity: 0.6; cursor: wait; }
.air-sub-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.air-sec-btn {
  padding: 8px 10px; border-radius: 9px; border: 1px solid #cbd5e1;
  background: #fff; color: #1e293b; font-size: 12px; font-weight: 600; cursor: pointer;
}
.air-sec-btn:hover { background: #f1f5f9; }
.air-sec-btn.accent { border-color: #20897f; color: #165e57; background: #ecf7f5; }
.air-err { font-size: 11.5px; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; padding: 7px 9px; border-radius: 8px; }
`;
  document.head.appendChild(st);
}

export function initAiRenderPlugin(opts: AiRenderPluginOptions) {
  injectStyles();

  const backdrop = document.createElement("div");
  backdrop.className = "air-backdrop";
  backdrop.id = "ai-render-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  let presets: PresetItem[] = DEFAULT_PRESETS;
  let moods: MoodItem[] = DEFAULT_MOODS;
  let selectedPreset = "preserve";
  let selectedMood = "daylight";
  let extraPrompt = "";
  let viewMode: "slider" | "sidebyside" | "after" = "slider";
  let splitPct = 52;
  let beforeDataUrl = "";
  let currentRender: AiRenderRecord | null = null;
  let historyList: AiRenderRecord[] = [];
  let busy = false;
  let errorText = "";

  function captureClean3dSnapshot(): string {
    opts.setViewMode("3d");
    const prevLabels = opts.three.labelsVisible;
    opts.three.setLabelsVisible(false);
    const safetyGrp = opts.three.scene.getObjectByName("safety-overlays");
    const prevSafetyVis = safetyGrp ? safetyGrp.visible : true;
    if (safetyGrp) safetyGrp.visible = false;
    opts.three.renderSettledNow();

    const src = opts.three.renderer.domElement;
    const maxW = 1280;
    const scale = src.width > maxW ? maxW / src.width : 1;
    const c = document.createElement("canvas");
    c.width = Math.max(640, Math.round(src.width * scale));
    c.height = Math.max(360, Math.round(src.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f3efe7";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL("image/jpeg", 0.9);

    if (safetyGrp) safetyGrp.visible = prevSafetyVis;
    opts.three.setLabelsVisible(prevLabels);
    opts.three.renderSettledNow();
    return dataUrl;
  }

  function renderUI() {
    const beforeImg = currentRender?.beforeUrl || beforeDataUrl;
    const afterImg = currentRender?.afterUrl || "";
    const metaLabel = currentRender
      ? `${currentRender.styleLabel} · ${currentRender.lightingLabel} · ${currentRender.model} (${(currentRender.elapsedMs / 1000).toFixed(1)}s${currentRender.cached ? " · 缓存命中" : ""})`
      : "已锁定当前 3D 视口精确几何布局（0.01mm）";

    let stageHtml = "";
    if (!afterImg) {
      stageHtml = `
        <div class="air-compare" style="cursor:default">
          <img src="${beforeImg}" alt="3D 工程视图" />
          <span class="air-tag left">3D 实时工程视图（点击右侧按钮生成照片级大片）</span>
        </div>`;
    } else if (viewMode === "after") {
      stageHtml = `
        <div class="air-compare" style="cursor:default">
          <img src="${afterImg}" alt="AI 照片级写实效果" />
          <span class="air-tag right">AI 照片级写实成图（布局 100% 锁定）</span>
        </div>`;
    } else if (viewMode === "sidebyside") {
      stageHtml = `
        <div class="air-sidebyside">
          <div class="air-sbs-pane">
            <img src="${beforeImg}" alt="3D 视图" />
            <span class="air-tag left">真 3D 工程视图</span>
          </div>
          <div class="air-sbs-pane">
            <img src="${afterImg}" alt="AI 写实图" />
            <span class="air-tag right">AI 照片级写实效果</span>
          </div>
        </div>`;
    } else {
      stageHtml = `
        <div class="air-compare" id="air-compare-box">
          <img src="${beforeImg}" alt="3D 工程视图" />
          <div class="air-after-clip" id="air-after-clip" style="clip-path: inset(0 0 0 ${splitPct}%);">
            <img src="${afterImg}" alt="AI 照片级写实效果" />
          </div>
          <div class="air-divider" id="air-divider" style="left:${splitPct}%;"></div>
          <div class="air-handle" id="air-handle" style="left:${splitPct}%;">◀▶</div>
          <span class="air-tag left">真 3D 工程视图</span>
          <span class="air-tag right">AI 照片级写实效果</span>
        </div>`;
    }

    backdrop.innerHTML = `
      <div class="air-modal" role="dialog" aria-label="AI 照片级写实渲染工作台">
        <div class="air-head">
          <div class="air-head-left">
            <span class="air-kicker">ACTISCAPE PHOTOREAL STUDIO · GEOMETRY-LOCKED RENDERING</span>
            <h2>${svgIcon("sparkle", 17)}AI 照片级写实出图（真 3D 布局 100% 锁定）</h2>
            <p class="air-head-sub">基于当前精确 3D 机位与安全合规布局，一键升级杂志级光影材质，杜绝纯生图工具的比例失真与穿模。</p>
          </div>
          <button type="button" class="air-close" id="air-close" aria-label="关闭">×</button>
        </div>
        <div class="air-body">
          <div class="air-stage-col">
            <div class="air-stage-bar">
              <div class="air-mode-pills">
                <button type="button" data-air-mode="slider" class="${viewMode === "slider" ? "active" : ""}">左右对比滑杆</button>
                <button type="button" data-air-mode="sidebyside" class="${viewMode === "sidebyside" ? "active" : ""}">并排对照</button>
                <button type="button" data-air-mode="after" class="${viewMode === "after" ? "active" : ""}">纯净写实大片</button>
              </div>
              <span class="air-meta-pill">${metaLabel}</span>
            </div>
            <div class="air-canvas-wrap">
              ${stageHtml}
              ${
                busy
                  ? `<div class="air-busy">
                      <div class="air-spinner"></div>
                      <strong>正在以真 3D 布局为约束生成杂志级写实效果图…</strong>
                      <small>保持墙体、门窗与全部家具位置零漂移（通常耗时 5–12 秒）</small>
                    </div>`
                  : ""
              }
            </div>
            ${
              historyList.length
                ? `<div class="air-history" id="air-history">
                    ${historyList
                      .map(
                        (r) => `
                      <div class="air-hist-item ${currentRender?.renderId === r.renderId ? "active" : ""}" data-hist-id="${r.renderId}">
                        <img src="${r.afterUrl}" alt="${r.styleLabel}" />
                        <span>${r.styleLabel}</span>
                      </div>`,
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>

          <div class="air-ctrl-col">
            <div>
              <p class="air-sec-title">1. 选择写实风格预设</p>
              <div class="air-preset-grid">
                ${presets
                  .map(
                    (p) => `
                  <button type="button" class="air-preset ${selectedPreset === p.id ? "active" : ""}" data-preset="${p.id}">
                    <div class="air-swatches">${p.swatches.map((c) => `<i style="background:${c}"></i>`).join("")}</div>
                    <b>${p.label}</b>
                    <small>${p.tagline}</small>
                  </button>`,
                  )
                  .join("")}
              </div>
            </div>

            <div>
              <p class="air-sec-title">2. 光影氛围</p>
              <div class="air-moods">
                ${moods
                  .map(
                    (m) => `
                  <button type="button" class="air-mood ${selectedMood === m.id ? "active" : ""}" data-mood="${m.id}">${m.label}</button>`,
                  )
                  .join("")}
              </div>
            </div>

            <div>
              <p class="air-sec-title">3. 细节补充（可选）</p>
              <textarea class="air-input" id="air-extra" placeholder="例如：窗外加柔和日光、橡木地板纹理更细腻、布艺沙发更蓬松…">${extraPrompt}</textarea>
            </div>

            ${errorText ? `<div class="air-err">${errorText}</div>` : ""}

            <button type="button" class="air-primary-btn" id="air-generate" ${busy ? "disabled" : ""}>
              ${svgIcon("sparkle", 15)}${busy ? "正在写实渲染中…" : "一键生成照片级写实效果图"}
            </button>

            <div class="air-sub-btns">
              <button type="button" class="air-sec-btn" id="air-recapture" ${busy ? "disabled" : ""}>重抓当前 3D 视角</button>
              <button type="button" class="air-sec-btn" id="air-force-regen" ${busy ? "disabled" : ""}>强制重绘新版本</button>
            </div>

            ${
              currentRender
                ? `<div class="air-sub-btns">
                    <button type="button" class="air-sec-btn" id="air-download">下载高清 PNG</button>
                    <button type="button" class="air-sec-btn accent" id="air-to-moodboard">用于物料板与方案书 →</button>
                  </div>`
                : ""
            }
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector("#air-close")?.addEventListener("click", close);
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-mode]").forEach((btn) => {
      btn.onclick = () => {
        viewMode = btn.dataset.airMode as any;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
      btn.onclick = () => {
        selectedPreset = btn.dataset.preset || "preserve";
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-mood]").forEach((btn) => {
      btn.onclick = () => {
        selectedMood = btn.dataset.mood || "daylight";
        renderUI();
      };
    });
    const extraEl = backdrop.querySelector<HTMLTextAreaElement>("#air-extra");
    extraEl?.addEventListener("input", () => {
      extraPrompt = extraEl.value;
    });
    backdrop.querySelector("#air-generate")?.addEventListener("click", () => void triggerRender(false));
    backdrop.querySelector("#air-force-regen")?.addEventListener("click", () => void triggerRender(true));
    backdrop.querySelector("#air-recapture")?.addEventListener("click", () => {
      beforeDataUrl = captureClean3dSnapshot();
      currentRender = null;
      errorText = "";
      renderUI();
    });
    backdrop.querySelector("#air-download")?.addEventListener("click", () => {
      if (!currentRender) return;
      const a = document.createElement("a");
      a.href = currentRender.afterUrl;
      a.download = `actiscape-photoreal-${currentRender.stylePreset}-${currentRender.renderId}.png`;
      a.click();
    });
    backdrop.querySelector("#air-to-moodboard")?.addEventListener("click", () => {
      const heroUrl = currentRender?.afterUrl;
      close();
      if (opts.onOpenMoodboard) {
        opts.onOpenMoodboard(heroUrl);
      } else {
        window.dispatchEvent(
          new CustomEvent("actiscape:open-moodboard", { detail: { heroRenderUrl: heroUrl } }),
        );
      }
    });
    backdrop.querySelectorAll<HTMLElement>("[data-hist-id]").forEach((el) => {
      el.onclick = () => {
        const found = historyList.find((r) => r.renderId === el.dataset.histId);
        if (found) {
          currentRender = found;
          selectedPreset = found.stylePreset;
          selectedMood = found.lightingMood;
          renderUI();
        }
      };
    });

    const box = backdrop.querySelector<HTMLElement>("#air-compare-box");
    const clip = backdrop.querySelector<HTMLElement>("#air-after-clip");
    const divider = backdrop.querySelector<HTMLElement>("#air-divider");
    const handle = backdrop.querySelector<HTMLElement>("#air-handle");
    if (box && clip && divider && handle) {
      let dragging = false;
      const updateFromClientX = (clientX: number) => {
        const rect = box.getBoundingClientRect();
        const pct = Math.max(4, Math.min(96, ((clientX - rect.left) / rect.width) * 100));
        splitPct = pct;
        clip.style.clipPath = `inset(0 0 0 ${pct}%)`;
        divider.style.left = `${pct}%`;
        handle.style.left = `${pct}%`;
      };
      box.addEventListener("pointerdown", (e) => {
        dragging = true;
        box.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      });
      box.addEventListener("pointermove", (e) => {
        if (dragging) updateFromClientX(e.clientX);
      });
      box.addEventListener("pointerup", () => {
        dragging = false;
      });
    }
  }

  async function triggerRender(forceRegenerate: boolean) {
    const proj = opts.getProject();
    if (!proj) {
      opts.notifyMessage("请先打开或生成一个三维空间");
      return;
    }
    if (!beforeDataUrl) beforeDataUrl = captureClean3dSnapshot();
    busy = true;
    errorText = "";
    renderUI();
    try {
      const res = await post<{ render: AiRenderRecord; renders: AiRenderRecord[] }>(
        `/projects/${proj.id}/ai-render`,
        {
          snapshotDataUrl: beforeDataUrl,
          stylePreset: selectedPreset,
          lightingMood: selectedMood,
          extraPrompt,
          forceRegenerate,
        },
      );
      currentRender = res.render;
      historyList = res.renders || [res.render];
      opts.notifyMessage(
        `照片级写实效果图已生成（${res.render.model} · ${(res.render.elapsedMs / 1000).toFixed(1)}s）`,
      );
    } catch (e: any) {
      errorText = e?.message || "写实渲染调用失败，请检查网络连接或 API 额度";
    } finally {
      busy = false;
      renderUI();
    }
  }

  async function open(presetOverride?: string) {
    const proj = opts.getProject();
    if (!proj || (!proj.plan.rooms.length && !proj.plan.walls.length)) {
      opts.notifyMessage("请先打开或构建一个 3D 空间后再生成写实效果图");
      return;
    }
    if (presetOverride) selectedPreset = presetOverride;
    errorText = "";
    beforeDataUrl = captureClean3dSnapshot();
    currentRender = null;
    backdrop.hidden = false;
    renderUI();
    try {
      const data = await api<{ renders: AiRenderRecord[]; status?: { presets?: PresetItem[]; lightingMoods?: MoodItem[] } }>(
        `/projects/${proj.id}/ai-renders`,
      );
      if (data.status?.presets?.length) presets = data.status.presets;
      if (data.status?.lightingMoods?.length) moods = data.status.lightingMoods;
      historyList = data.renders || [];
      if (historyList.length && !presetOverride) {
        currentRender = historyList[0];
      }
      renderUI();
    } catch {
      // Keep defaults silently
    }
  }

  function close() {
    backdrop.hidden = true;
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop && !busy) close();
  });

  window.addEventListener("actiscape:open-ai-render", ((e: CustomEvent) => {
    void open(e.detail?.stylePreset);
  }) as EventListener);

  return {
    open,
    close,
    getLatestRenderUrl: () => currentRender?.afterUrl || historyList[0]?.afterUrl,
    captureClean3dSnapshot,
  };
}
