import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";
import { svgIcon } from "../ui/icons.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";

export type AiRenderCameraMode = "overview_dollhouse" | "room_interior";

export interface AiRenderRecord {
  renderId: string;
  projectId: string;
  revision: number;
  createdAt: string;
  stylePreset: string;
  styleLabel: string;
  lightingMood: string;
  lightingLabel: string;
  cameraMode?: AiRenderCameraMode;
  roomId?: string;
  roomName?: string;
  shotLabel?: string;
  albumId?: string;
  extraPrompt: string;
  provider: string;
  model: string;
  elapsedMs: number;
  cached: boolean;
  beforeUrl: string;
  afterUrl: string;
  promptUsed: string;
}

export interface AlbumShot {
  id: string;
  label: string;
  roomId?: string;
  roomName?: string;
  cameraMode: AiRenderCameraMode;
  furnitureNames: string[];
  dataUrl: string;
  areaM2?: number;
  selected: boolean;
  status: "idle" | "rendering" | "done" | "error";
  error?: string;
  render?: AiRenderRecord;
}

export interface AiRenderPreset {
  id: string;
  label: string;
  tagline: string;
  swatches: [string, string, string];
}

export interface AiRenderMood {
  id: string;
  label: string;
}

export interface AiRenderPluginOptions {
  getProject: () => Project | undefined;
  three: ThreeView;
  setViewMode: (mode: "2d" | "split" | "3d") => void;
  notifyMessage: (msg: string) => void;
  onOpenMoodboard?: (heroUrl?: string, albumRenders?: AiRenderRecord[]) => void;
}

const DEFAULT_PRESETS: AiRenderPreset[] = [
  { id: "preserve", label: "忠实增强原风格", tagline: "保留原有配色材质，升级杂志光影", swatches: ["#ece6dc", "#c8a982", "#353942"] },
  { id: "modern_luxury", label: "现代轻奢杂志风", tagline: "暖灰岩板 · 哑光胡桃木 · 金属细节", swatches: ["#dcd6cd", "#6f4e37", "#2c3440"] },
  { id: "cream_french", label: "法式奶油柔光风", tagline: "奶杏微水泥 · 羔羊毛布艺 · 阳光感", swatches: ["#f5efe6", "#dfc8b0", "#b89b7c"] },
  { id: "chinese_zen", label: "新中式禅意雅居", tagline: "深胡桃实木 · 宣纸素白 · 东方留白", swatches: ["#efe9df", "#5c3d28", "#8c9e8a"] },
  { id: "japanese_wood", label: "日式原木自然光", tagline: "白橡木纹 · 亚麻织物 · 清透日光", swatches: ["#f4f0e8", "#cfa97e", "#98a496"] },
  { id: "aging_care_warm", label: "适老暖木康养风", tagline: "防眩暖木 · 防滑哑光 · 温馨无障碍", swatches: ["#f2eadf", "#c99f72", "#6fa89b"] },
];

const DEFAULT_MOODS: AiRenderMood[] = [
  { id: "daylight", label: "自然晴日柔光" },
  { id: "warm_evening", label: "傍晚 3000K 暖居" },
  { id: "night_sleep_2700k", label: "深夜 2700K 起夜" },
];

export function initAiRenderPlugin(opts: AiRenderPluginOptions) {
  if (!document.getElementById("ai-render-studio-style")) {
    const style = document.createElement("style");
    style.id = "ai-render-studio-style";
    style.textContent = `
      .air-backdrop {
        position: fixed;
        inset: 0;
        z-index: 120;
        background: rgba(15, 23, 42, 0.52);
        backdrop-filter: blur(10px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
      }
      .air-backdrop[hidden] { display: none !important; }
      .air-modal {
        width: min(92vw, 1460px);
        height: min(90vh, 920px);
        min-width: 720px;
        min-height: 520px;
        background: #fbfaf7;
        border: 1px solid rgba(15, 23, 42, 0.12);
        border-radius: 20px;
        box-shadow: 0 28px 80px rgba(15, 23, 42, 0.28);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        color: #18181b;
      }
      .air-head {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 14px 20px;
        background: #ffffff;
        border-bottom: 1px solid rgba(15, 23, 42, 0.08);
      }
      .air-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
      .air-kicker { font-size: 11px; letter-spacing: 0.08em; font-weight: 700; color: #0f766e; }
      .air-head h2 { margin: 2px 0 0; font-size: 18px; font-weight: 700; color: #17375e; display: flex; align-items: center; gap: 8px; }
      .air-mode-switch {
        display: inline-flex;
        padding: 3px;
        background: #f1efe9;
        border-radius: 11px;
        gap: 4px;
        flex-shrink: 0;
      }
      .air-mode-btn {
        border: 0;
        background: transparent;
        color: #475569;
        padding: 7px 14px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      .air-mode-btn.active {
        background: #17375e;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(23, 55, 94, 0.2);
      }
      .air-body {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: minmax(0, 1fr) 390px;
      }
      .air-stage {
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        padding: 16px 18px;
        gap: 12px;
        background: #f5f2eb;
        overflow: hidden;
      }
      .air-stage-bar {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .air-tabs {
        display: inline-flex;
        gap: 4px;
        padding: 3px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.06);
      }
      .air-tab {
        border: 0;
        background: transparent;
        color: #475569;
        font-size: 12.5px;
        font-weight: 600;
        padding: 6px 12px;
        border-radius: 8px;
        cursor: pointer;
      }
      .air-tab.active {
        background: #ffffff;
        color: #0f172a;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.1);
      }
      .air-meta-pill {
        font-size: 12px;
        font-weight: 600;
        color: #0f766e;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        padding: 5px 11px;
        border-radius: 999px;
      }
      .air-back-btn {
        border: 1px solid rgba(15, 23, 42, 0.14);
        background: #ffffff;
        color: #1e293b;
        padding: 6px 12px;
        border-radius: 9px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .air-back-btn:hover { background: #f8fafc; }

      /* Album Grid View */
      .air-album-scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-right: 4px;
      }
      .air-album-tip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: #ffffff;
        border: 1px solid rgba(15, 23, 42, 0.08);
        border-radius: 12px;
        padding: 10px 14px;
        margin-bottom: 12px;
        font-size: 12.5px;
        color: #334155;
      }
      .air-album-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 14px;
      }
      .air-shot-card {
        background: #ffffff;
        border: 1.5px solid rgba(15, 23, 42, 0.09);
        border-radius: 14px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
      }
      .air-shot-card.is-selected {
        border-color: rgba(15, 118, 110, 0.45);
      }
      .air-shot-card.is-done {
        border-color: #0f766e;
        box-shadow: 0 6px 20px rgba(15, 118, 110, 0.12);
      }
      .air-shot-card:hover { transform: translateY(-1px); box-shadow: 0 8px 22px rgba(15, 23, 42, 0.09); }
      .air-shot-thumb {
        position: relative;
        aspect-ratio: 16 / 10;
        background: #ebe6dd;
        overflow: hidden;
        cursor: pointer;
      }
      .air-shot-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .air-shot-badge {
        position: absolute;
        left: 8px;
        top: 8px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        backdrop-filter: blur(6px);
      }
      .air-shot-badge.mode-overview { background: rgba(23, 55, 94, 0.84); color: #fff; }
      .air-shot-badge.mode-room { background: rgba(15, 118, 110, 0.86); color: #fff; }
      .air-shot-status {
        position: absolute;
        right: 8px;
        top: 8px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        background: rgba(255, 255, 255, 0.92);
        color: #334155;
      }
      .air-shot-status.done { background: #0f766e; color: #fff; }
      .air-shot-status.rendering { background: #d97706; color: #fff; }
      .air-shot-status.error { background: #dc2626; color: #fff; }
      .air-shot-rendering-mask {
        position: absolute;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: #fff;
        font-size: 12.5px;
        font-weight: 600;
      }
      .air-shot-foot {
        padding: 10px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .air-shot-check {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        cursor: pointer;
        min-width: 0;
      }
      .air-shot-check span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .air-shot-meta {
        font-size: 11.5px;
        color: #64748b;
        padding: 0 12px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .air-shot-act {
        border: 1px solid rgba(15, 23, 42, 0.14);
        background: #f8fafc;
        color: #17375e;
        padding: 4px 10px;
        border-radius: 7px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
      }
      .air-shot-act:hover { background: #17375e; color: #fff; border-color: #17375e; }

      /* Single Compare / Split Slider Stage */
      .air-compare-wrap {
        flex: 1;
        min-height: 0;
        position: relative;
        border-radius: 14px;
        overflow: hidden;
        background: #e9e4da;
        border: 1px solid rgba(15, 23, 42, 0.1);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .air-compare {
        position: relative;
        width: 100%;
        height: 100%;
        user-select: none;
        cursor: ew-resize;
        overflow: hidden;
      }
      .air-compare img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        background: #f2eee6;
        pointer-events: none;
        transition: transform 0.15s ease;
      }
      .air-after-clip { position: absolute; inset: 0; overflow: hidden; }
      .air-divider {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2.5px;
        background: #ffffff;
        box-shadow: 0 0 14px rgba(15, 23, 42, 0.45);
        pointer-events: none;
      }
      .air-handle {
        position: absolute;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: #ffffff;
        border: 2px solid #0f766e;
        color: #0f766e;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        font-weight: 800;
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.25);
        pointer-events: none;
      }
      .air-corner-tag {
        position: absolute;
        top: 12px;
        padding: 5px 12px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
        pointer-events: none;
      }
      .air-corner-tag.left { left: 12px; background: rgba(15, 23, 42, 0.72); color: #fff; }
      .air-corner-tag.right { right: 12px; background: rgba(15, 118, 110, 0.9); color: #fff; }
      .air-side-grid {
        width: 100%;
        height: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        padding: 10px;
        box-sizing: border-box;
      }
      .air-side-pane {
        position: relative;
        border-radius: 10px;
        overflow: hidden;
        background: #ebe6dd;
      }
      .air-side-pane img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .air-empty-hint {
        position: absolute;
        bottom: 14px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(23, 55, 94, 0.88);
        color: #ffffff;
        padding: 7px 16px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 600;
        pointer-events: none;
        white-space: nowrap;
      }
      .air-history {
        flex: 0 0 auto;
        display: flex;
        gap: 10px;
        overflow-x: auto;
        padding-bottom: 2px;
      }
      .air-hist-item {
        flex: 0 0 116px;
        border-radius: 10px;
        border: 2px solid transparent;
        background: #fff;
        overflow: hidden;
        cursor: pointer;
        padding: 0;
        text-align: left;
      }
      .air-hist-item.active { border-color: #0f766e; }
      .air-hist-item img { width: 100%; height: 64px; object-fit: cover; display: block; }
      .air-hist-item span { display: block; padding: 4px 6px; font-size: 11px; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      /* Right Control Sidebar — spacious 390px! */
      .air-side {
        min-height: 0;
        overflow-y: auto;
        padding: 16px 18px;
        background: #ffffff;
        border-left: 1px solid rgba(15, 23, 42, 0.08);
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .air-sec-title {
        font-size: 13px;
        font-weight: 700;
        color: #17375e;
        margin-bottom: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .air-presets {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .air-preset {
        border: 1.5px solid rgba(15, 23, 42, 0.1);
        background: #faf9f6;
        border-radius: 11px;
        padding: 9px 10px;
        text-align: left;
        cursor: pointer;
        min-width: 0;
        white-space: normal;
        transition: all 0.15s ease;
      }
      .air-preset:hover { border-color: rgba(15, 118, 110, 0.45); background: #f3faf8; }
      .air-preset.active { border-color: #0f766e; background: #ecfdf5; box-shadow: 0 0 0 1px #0f766e; }
      .air-swatches { display: flex; gap: 4px; margin-bottom: 5px; }
      .air-swatches i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(0,0,0,0.12); display: inline-block; }
      .air-preset-name { font-size: 12.5px; font-weight: 700; color: #0f172a; display: block; }
      .air-preset-tag { font-size: 11.5px; color: #64748b; line-height: 1.4; margin-top: 2px; display: block; }

      .air-moods { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
      .air-mood {
        border: 1.5px solid rgba(15, 23, 42, 0.12);
        background: #fff;
        color: #334155;
        border-radius: 9px;
        padding: 8px 4px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .air-mood.active { border-color: #17375e; background: #eff6ff; color: #17375e; }

      .air-cam-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .air-cam-btn {
        border: 1.5px solid rgba(15, 23, 42, 0.12);
        background: #fff;
        color: #334155;
        border-radius: 9px;
        padding: 7px 8px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .air-cam-btn.active { border-color: #0f766e; background: #ecfdf5; color: #0f766e; }

      .air-textarea {
        width: 100%;
        box-sizing: border-box;
        min-height: 62px;
        border: 1.5px solid rgba(15, 23, 42, 0.14);
        border-radius: 10px;
        padding: 9px 11px;
        font-size: 12.5px;
        resize: vertical;
        background: #fff;
        color: #0f172a;
      }
      .air-primary-btn,
      #air-generate.air-primary-btn {
        width: 100%;
        border: 0 !important;
        border-radius: 12px;
        padding: 12px 16px;
        background: linear-gradient(135deg, #17375e 0%, #0f766e 100%) !important;
        color: #ffffff !important;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        opacity: 1 !important;
        box-shadow: 0 8px 22px rgba(15, 118, 110, 0.25);
      }
      .air-primary-btn:hover:not(:disabled),
      #air-generate.air-primary-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #122c4d 0%, #0b5d56 100%) !important;
        color: #ffffff !important;
        box-shadow: 0 10px 26px rgba(15, 118, 110, 0.34);
      }
      .air-primary-btn:disabled,
      #air-generate.air-primary-btn:disabled {
        background: linear-gradient(135deg, #355270 0%, #246a64 100%) !important;
        color: #ffffff !important;
        opacity: 0.9 !important;
        cursor: wait;
      }
      .air-actions-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .air-sec-btn {
        border: 1.5px solid rgba(15, 23, 42, 0.14);
        background: #ffffff;
        color: #1e293b;
        border-radius: 10px;
        padding: 9px 10px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .air-sec-btn:hover { background: #f8fafc; border-color: rgba(15, 23, 42, 0.28); }
      .air-sec-btn.accent { border-color: #0f766e; color: #0f766e; background: #f0fdfa; }
      .air-sec-btn.accent:hover { background: #0f766e; color: #fff; }
      .air-spinner {
        width: 24px;
        height: 24px;
        border: 3px solid rgba(255, 255, 255, 0.35);
        border-top-color: #ffffff;
        border-radius: 50%;
        animation: air-spin 0.8s linear infinite;
      }
      @keyframes air-spin { to { transform: rotate(360deg); } }
      .air-compare-wrap { min-height: 380px; }
      .air-aim-pill {
        position: fixed;
        top: 66px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 130;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 16px;
        border-radius: 999px;
        background: linear-gradient(135deg, #17375e 0%, #0f766e 100%);
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.34);
        border: 1px solid rgba(255, 255, 255, 0.24);
      }
      .air-aim-pill[hidden] { display: none !important; }
      .air-aim-confirm {
        border: 0;
        border-radius: 999px;
        background: #ffffff;
        color: #0f766e;
        padding: 6px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .air-aim-confirm:hover { background: #ecfdf5; }
      .air-aim-cancel {
        border: 1px solid rgba(255,255,255,0.45);
        border-radius: 999px;
        background: transparent;
        color: #ffffff;
        padding: 5px 11px;
        font-size: 12px;
        cursor: pointer;
      }
      @media (max-width: 1024px) {
        .air-body { grid-template-columns: 1fr; grid-template-rows: 1fr auto; }
        .air-side { max-height: 44vh; border-left: 0; border-top: 1px solid rgba(15, 23, 42, 0.08); }
      }
    `;
    document.head.appendChild(style);
  }

  const backdrop = document.createElement("div");
  backdrop.className = "air-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);
  const aimPill = document.createElement("div");
  aimPill.className = "air-aim-pill";
  aimPill.id = "air-aim-pill";
  aimPill.hidden = true;
  aimPill.innerHTML = `<span>📷 正在自由调整 3D 视口机位（支持拖转/缩放/漫游进房间）</span><button type="button" class="air-aim-confirm" id="air-aim-capture">✓ 锁定此角度并返回出图</button><button type="button" class="air-aim-cancel" id="air-aim-cancel">取消</button>`;
  document.body.appendChild(aimPill);

  let presets: AiRenderPreset[] = DEFAULT_PRESETS;
  let moods: AiRenderMood[] = DEFAULT_MOODS;
  let selectedPreset = "preserve";
  let selectedMood = "daylight";
  let extraPrompt = "";

  // Studio view modes: "album" (multi-angle overview + every room) or "single" (current free view)
  let studioMode: "album" | "single" = "album";
  let inspectShotId: string | null = null; // when inspecting a single shot in HD split slider inside album mode

  // Single view state
  let beforeDataUrl = "";
  let singleCameraMode: AiRenderCameraMode = "overview_dollhouse";
  let compareMode: "slider" | "side" | "clean" = "slider";
  let sliderPct = 50;
  let zoomScale = 1;
  let currentRender: AiRenderRecord | undefined;
  let history: AiRenderRecord[] = [];
  let singleBusy = false;

  // Album state
  let albumShots: AlbumShot[] = [];
  let albumBusy = false;
  let albumDoneCount = 0;
  let albumTotalCount = 0;

  let presetsLoaded = false;
  async function loadPresetsOnce() {
    if (presetsLoaded) return;
    presetsLoaded = true;
    try {
      const res = await api<{ presets?: AiRenderPreset[]; lightingMoods?: AiRenderMood[] }>("/ai-render/presets");
      if (Array.isArray(res?.presets) && res.presets.length) presets = res.presets;
      if (Array.isArray(res?.lightingMoods) && res.lightingMoods.length) moods = res.lightingMoods;
    } catch {
      // Fallback to defaults
    }
  }

  function captureSingleView() {
    opts.setViewMode("3d");
    const snap = opts.three.captureCleanSnapshot({ maxWidth: 1280 });
    beforeDataUrl = snap.dataUrl;
    singleCameraMode = snap.cameraMode;
  }

  function captureAlbumViews(focusRoomId?: string) {
    opts.setViewMode("3d");
    const raw = opts.three.captureRoomAlbumSnapshots(1024);
    albumShots = raw.map((s) => ({
      ...s,
      selected: true,
      status: "idle",
    }));
    // Attach any already-rendered history records matching roomId/cameraMode + style
    for (const shot of albumShots) {
      const match = history.find(
        (h) =>
          h.stylePreset === selectedPreset &&
          h.lightingMood === selectedMood &&
          ((shot.roomId && h.roomId === shot.roomId) ||
            (!shot.roomId && h.cameraMode === "overview_dollhouse")),
      );
      if (match) {
        shot.render = match;
        shot.status = "done";
      }
    }
    if (focusRoomId) {
      const target = albumShots.find((s) => s.roomId === focusRoomId);
      if (target) inspectShotId = target.id;
    }
  }

  async function renderOneAlbumShot(shot: AlbumShot, forceRegenerate = false) {
    const proj = opts.getProject();
    if (!proj) return;
    shot.status = "rendering";
    shot.error = undefined;
    renderUI();
    try {
      const res = await post<{ render: AiRenderRecord; renders: AiRenderRecord[] }>(
        `/projects/${proj.id}/ai-render`,
        {
          snapshotDataUrl: shot.dataUrl,
          stylePreset: selectedPreset,
          lightingMood: selectedMood,
          cameraMode: shot.cameraMode,
          roomId: shot.roomId,
          roomName: shot.roomName,
          shotLabel: shot.label,
          roomFurnitureNames: shot.furnitureNames,
          extraPrompt,
          forceRegenerate,
        },
      );
      shot.render = res.render;
      shot.status = "done";
      if (Array.isArray(res.renders)) history = res.renders;
      currentRender = res.render;
    } catch (err: any) {
      shot.status = "error";
      shot.error = err?.message || "生成失败";
    } finally {
      renderUI();
    }
  }

  async function generateAlbum(forceRegenerate = false) {
    const proj = opts.getProject();
    if (!proj || albumBusy) return;
    const targets = albumShots.filter((s) => s.selected);
    if (!targets.length) {
      opts.notifyMessage("请先勾选至少一个机位再生成");
      return;
    }
    albumBusy = true;
    albumDoneCount = 0;
    albumTotalCount = targets.length;
    renderUI();

    // Concurrency pool = 3 so 6-room full-home album renders smoothly in ~16-22s
    const concurrency = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < targets.length) {
        const shot = targets[cursor++];
        await renderOneAlbumShot(shot, forceRegenerate);
        albumDoneCount++;
        renderUI();
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
    albumBusy = false;
    renderUI();
    const okCount = targets.filter((s) => s.status === "done").length;
    opts.notifyMessage(`全屋多机位写实画册完成：成功生成 ${okCount}/${targets.length} 张照片级大片！`);
  }

  async function generateSingle(forceRegenerate = false) {
    const proj = opts.getProject();
    if (!proj || singleBusy) return;
    if (!beforeDataUrl) captureSingleView();
    singleBusy = true;
    renderUI();
    try {
      const res = await post<{ render: AiRenderRecord; renders: AiRenderRecord[] }>(
        `/projects/${proj.id}/ai-render`,
        {
          snapshotDataUrl: beforeDataUrl,
          stylePreset: selectedPreset,
          lightingMood: selectedMood,
          cameraMode: singleCameraMode,
          shotLabel: singleCameraMode === "overview_dollhouse" ? "全屋鸟瞰剖切" : "室内人视写实",
          extraPrompt,
          forceRegenerate,
        },
      );
      currentRender = res.render;
      if (Array.isArray(res.renders)) history = res.renders;
      opts.notifyMessage(
        `AI 写实出图完成（${res.render.model}，${(res.render.elapsedMs / 1000).toFixed(1)}s）`,
      );
    } catch (err: any) {
      opts.notifyMessage(err?.message || "AI 写实出图失败");
    } finally {
      singleBusy = false;
      renderUI();
    }
  }

  function getActiveInspectContext(): {
    beforeImg: string;
    afterImg: string;
    metaLabel: string;
    shot?: AlbumShot;
    render?: AiRenderRecord;
  } {
    if (studioMode === "album" && inspectShotId) {
      const shot = albumShots.find((s) => s.id === inspectShotId);
      if (shot) {
        const r = shot.render;
        return {
          beforeImg: r?.beforeUrl || shot.dataUrl,
          afterImg: r?.afterUrl || "",
          metaLabel: r
            ? `${shot.label} · ${r.styleLabel} · ${r.model} (${(r.elapsedMs / 1000).toFixed(1)}s${r.cached ? " 缓存" : ""})`
            : `${shot.label}（${shot.cameraMode === "overview_dollhouse" ? "俯视剖切视角锁定" : "室内 1.45m 眼平机位锁定"}）`,
          shot,
          render: r,
        };
      }
    }
    const r = currentRender;
    return {
      beforeImg: r?.beforeUrl || beforeDataUrl,
      afterImg: r?.afterUrl || "",
      metaLabel: r
        ? `${r.shotLabel || "自由视角"} · ${r.styleLabel} · ${r.model} (${(r.elapsedMs / 1000).toFixed(1)}s${r.cached ? " 缓存" : ""})`
        : `当前 3D 视口干净底图（${singleCameraMode === "overview_dollhouse" ? "俯视鸟瞰模式锁定" : "室内平视模式锁定"}）`,
      render: r,
    };
  }

  function buildCompareStageHtml(ctx: ReturnType<typeof getActiveInspectContext>): string {
    const imgStyle = `transform: scale(${zoomScale});`;
    if (!ctx.afterImg) {
      const modeTip =
        compareMode === "slider"
          ? "当前模式：左右对比滑杆（点击右侧生成后可拖动对比）"
          : compareMode === "side"
            ? "当前模式：左右并排对照（点击右侧生成后并排呈现）"
            : "当前模式：纯净写实大片（点击右侧生成后全屏赏析）";
      return `
        <div class="air-compare-wrap">
          <div class="air-compare" style="cursor:default">
            <img src="${ctx.beforeImg}" alt="3D 干净工程底图" style="${imgStyle}" />
            <span class="air-corner-tag left">干净 3D 工程底图（零标签/零坐标轴）</span>
            <div class="air-empty-hint">${modeTip}</div>
          </div>
        </div>
      `;
    }
    if (compareMode === "side") {
      return `
        <div class="air-compare-wrap">
          <div class="air-side-grid">
            <div class="air-side-pane">
              <img src="${ctx.beforeImg}" alt="真 3D 工程底图" />
              <span class="air-corner-tag left">真 3D 工程视图</span>
            </div>
            <div class="air-side-pane">
              <img src="${ctx.afterImg}" alt="AI 照片级写实效果" />
              <span class="air-corner-tag right">AI 照片级写实效果</span>
            </div>
          </div>
        </div>
      `;
    }
    if (compareMode === "clean") {
      return `
        <div class="air-compare-wrap">
          <div class="air-compare" style="cursor:default">
            <img src="${ctx.afterImg}" alt="AI 照片级写实大片" style="${imgStyle}" />
            <span class="air-corner-tag right">AI 照片级写实大片</span>
          </div>
        </div>
      `;
    }
    return `
      <div class="air-compare-wrap">
        <div class="air-compare" id="air-compare-box">
          <img src="${ctx.beforeImg}" alt="真 3D 工程视图" style="${imgStyle}" />
          <div class="air-after-clip" id="air-after-clip" style="clip-path: inset(0 0 0 ${sliderPct}%);">
            <img src="${ctx.afterImg}" alt="AI 照片级写实效果" style="${imgStyle}" />
          </div>
          <div class="air-divider" id="air-divider" style="left:${sliderPct}%;"></div>
          <div class="air-handle" id="air-handle" style="left:${sliderPct}%;">◀▶</div>
          <span class="air-corner-tag left">真 3D 工程视图</span>
          <span class="air-corner-tag right">AI 照片级写实效果</span>
        </div>
      </div>
    `;
  }

  function renderUI() {
    const existingModal = backdrop.querySelector<HTMLElement>(".air-modal");
    const wasMax = existingModal?.classList.contains("is-maximized") || false;
    const savedStyle = existingModal
      ? {
          position: existingModal.style.position,
          left: existingModal.style.left,
          top: existingModal.style.top,
          width: existingModal.style.width,
          height: existingModal.style.height,
          maxWidth: existingModal.style.maxWidth,
          maxHeight: existingModal.style.maxHeight,
          margin: existingModal.style.margin,
        }
      : null;

    const selectedShotsCount = albumShots.filter((s) => s.selected).length;
    const renderedAlbumCount = albumShots.filter((s) => s.status === "done" && s.render).length;
    const isInspectingAlbumShot = studioMode === "album" && Boolean(inspectShotId);

    let stageContentHtml = "";
    if (studioMode === "album" && !isInspectingAlbumShot) {
      stageContentHtml = `
        <div class="air-stage-bar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="font-size:14px;color:#17375e;">已自动取景 ${albumShots.length} 个干净机位（全屋鸟瞰 + ${Math.max(0, albumShots.length - 1)} 个房间室内眼平）</strong>
            <button type="button" class="air-back-btn" id="air-select-all">${selectedShotsCount === albumShots.length ? "取消全选" : "全选全部机位"}</button>
            <button type="button" class="air-back-btn" id="air-recapture-album">重新扫描全屋机位</button>
          </div>
          <span class="air-meta-pill">${albumBusy ? `正在并发出图 ${albumDoneCount}/${albumTotalCount}…` : `已完成 ${renderedAlbumCount}/${albumShots.length} 张写实大片`}</span>
        </div>
        <div class="air-album-scroll">
          <div class="air-album-tip">
            <span>系统已自动隐藏所有安全标签与坐标轴，并对每个独立房间切至 <strong>1.45m 室内人视机位（含完整墙体与天花板）</strong>，杜绝俯视图乱画平视图。点击任意卡片可进入全屏对比滑杆。</span>
          </div>
          <div class="air-album-grid">
            ${albumShots
              .map((s) => {
                const imgSrc = s.render?.afterUrl || s.dataUrl;
                const badgeCls = s.cameraMode === "overview_dollhouse" ? "mode-overview" : "mode-room";
                const badgeTxt = s.cameraMode === "overview_dollhouse" ? "俯视鸟瞰锁定" : `室内眼平 1.45m${s.areaM2 ? ` · ${s.areaM2}㎡` : ""}`;
                const stCls = s.status === "done" ? "done" : s.status === "rendering" ? "rendering" : s.status === "error" ? "error" : "";
                const stTxt =
                  s.status === "done"
                    ? `已完成 ${(s.render!.elapsedMs / 1000).toFixed(1)}s`
                    : s.status === "rendering"
                      ? "AI 渲染中…"
                      : s.status === "error"
                        ? "失败重试"
                        : "待出图";
                return `
                  <div class="air-shot-card ${s.selected ? "is-selected" : ""} ${s.status === "done" ? "is-done" : ""}">
                    <div class="air-shot-thumb" data-air-inspect="${s.id}">
                      <img src="${imgSrc}" alt="${s.label}" />
                      <span class="air-shot-badge ${badgeCls}">${badgeTxt}</span>
                      <span class="air-shot-status ${stCls}">${stTxt}</span>
                      ${s.status === "rendering" ? `<div class="air-shot-rendering-mask"><div class="air-spinner"></div><span>qwen-image-2.0 渲染中…</span></div>` : ""}
                    </div>
                    <div class="air-shot-foot">
                      <label class="air-shot-check">
                        <input type="checkbox" data-air-toggle="${s.id}" ${s.selected ? "checked" : ""} />
                        <span>${s.label}</span>
                      </label>
                      <button type="button" class="air-shot-act" data-air-one="${s.id}" ${s.status === "rendering" ? "disabled" : ""}>${s.status === "done" ? "对比滑杆" : "单张出图"}</button>
                    </div>
                    <div class="air-shot-meta">
                      <span>${s.furnitureNames.slice(0, 3).join("、") || "空间全览"}</span>
                      ${s.status === "done" ? `<a href="${s.render!.afterUrl}" download="actiscape-${s.id}.png" style="color:#0f766e;text-decoration:none;font-weight:600;">下载 PNG</a>` : ""}
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    } else {
      const ctx = getActiveInspectContext();
      stageContentHtml = `
        <div class="air-stage-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${isInspectingAlbumShot ? `<button type="button" class="air-back-btn" id="air-back-album">← 返回全屋画册 (${albumShots.length} 机位)</button>` : ""}
            <div class="air-tabs">
              <button type="button" class="air-tab ${compareMode === "slider" ? "active" : ""}" data-air-cmp="slider">左右对比滑杆</button>
              <button type="button" class="air-tab ${compareMode === "side" ? "active" : ""}" data-air-cmp="side">并排对照</button>
              <button type="button" class="air-tab ${compareMode === "clean" ? "active" : ""}" data-air-cmp="clean">纯净写实大片</button>
            </div>
            <div class="air-tabs">
              <button type="button" class="air-tab ${zoomScale === 1 ? "active" : ""}" data-air-zoom="1">适应</button>
              <button type="button" class="air-tab ${zoomScale === 1.35 ? "active" : ""}" data-air-zoom="1.35">135%</button>
              <button type="button" class="air-tab ${zoomScale === 1.75 ? "active" : ""}" data-air-zoom="1.75">175%</button>
            </div>
          </div>
          <span class="air-meta-pill">${ctx.metaLabel}</span>
        </div>
        ${buildCompareStageHtml(ctx)}
        <div class="air-history" id="air-history">
          ${history
            .slice(0, 10)
            .map(
              (h) => `
                <button type="button" class="air-hist-item ${currentRender?.renderId === h.renderId ? "active" : ""}" data-air-hist="${h.renderId}">
                  <img src="${h.afterUrl}" alt="${h.shotLabel || h.styleLabel}" />
                  <span>${h.roomName || h.shotLabel || h.styleLabel}</span>
                </button>
              `,
            )
            .join("")}
        </div>
      `;
    }

    const activeShot = isInspectingAlbumShot ? albumShots.find((s) => s.id === inspectShotId) : undefined;
    const primaryLabel =
      studioMode === "album" && !isInspectingAlbumShot
        ? albumBusy
          ? `正在并发生成全屋画册 (${albumDoneCount}/${albumTotalCount})…`
          : `一键生成全屋写实画册（已选 ${selectedShotsCount} 个机位）`
        : singleBusy || activeShot?.status === "rendering"
          ? "qwen-image-2.0 照片级渲染中…"
          : activeShot
            ? `生成「${activeShot.label}」写实大片`
            : "一键生成当前视角照片级写实图";

    backdrop.innerHTML = `
      <div class="air-modal ${wasMax ? "is-maximized" : ""}" role="dialog" aria-label="AI 照片级写实出图工作室">
        <div class="air-head" id="air-header">
          <div class="air-head-left">
            <div>
              <div class="air-kicker">ACTISCAPE PHOTOREAL STUDIO · MULTI-ANGLE GEOMETRY-LOCKED RENDERING</div>
              <h2>${svgIcon("camera", 18)}AI 全屋多机位写实出图工作室</h2>
            </div>
            <div class="air-mode-switch">
              <button type="button" class="air-mode-btn ${studioMode === "album" ? "active" : ""}" data-air-studio="album">全屋多机位画册 (${albumShots.length})</button>
              <button type="button" class="air-mode-btn ${studioMode === "single" ? "active" : ""}" data-air-studio="single">当前自由视角单图</button>
            </div>
          </div>
          <div class="as-win-controls">
            <button type="button" class="as-win-btn" id="air-close" aria-label="关闭">×</button>
          </div>
        </div>
        <div class="air-body">
          <div class="air-stage">${stageContentHtml}</div>
          <div class="air-side">
            <div>
              <div class="air-sec-title"><span>1. 选择写实风格预设</span><small style="color:#64748b;font-weight:500;">6 大精选材质光照</small></div>
              <div class="air-presets">
                ${presets
                  .map(
                    (p) => `
                      <button type="button" class="air-preset ${selectedPreset === p.id ? "active" : ""}" data-air-preset="${p.id}">
                        <span class="air-swatches">${p.swatches.map((c) => `<i style="background:${c}"></i>`).join("")}</span>
                        <span class="air-preset-name">${p.label}</span>
                        <span class="air-preset-tag">${p.tagline}</span>
                      </button>
                    `,
                  )
                  .join("")}
              </div>
            </div>

            <div>
              <div class="air-sec-title"><span>2. 光影氛围</span></div>
              <div class="air-moods">
                ${moods
                  .map(
                    (m) => `
                      <button type="button" class="air-mood ${selectedMood === m.id ? "active" : ""}" data-air-mood="${m.id}">${m.label.replace("起夜联动", "起夜")}</button>
                    `,
                  )
                  .join("")}
              </div>
            </div>

            ${
              studioMode === "single"
                ? `
              <div>
                <div class="air-sec-title"><span>3. 视角约束协议（防机位跑偏）</span></div>
                <div class="air-cam-toggle">
                  <button type="button" class="air-cam-btn ${singleCameraMode === "overview_dollhouse" ? "active" : ""}" data-air-cam="overview_dollhouse">俯视鸟瞰剖切锁定</button>
                  <button type="button" class="air-cam-btn ${singleCameraMode === "room_interior" ? "active" : ""}" data-air-cam="room_interior">室内平视摄影锁定</button>
                </div>
              </div>
            `
                : ""
            }

            <div>
              <div class="air-sec-title"><span>${studioMode === "single" ? "4" : "3"}. 细节微调补充（可选）</span></div>
              <textarea id="air-extra" class="air-textarea" placeholder="例如：窗外加柔和日光、原木纹理更细腻、布艺沙发更蓬松…">${extraPrompt}</textarea>
            </div>

            <button type="button" class="air-primary-btn" id="air-generate" ${albumBusy || singleBusy ? "disabled" : ""}>
              ${svgIcon("sparkle", 16)}<span>${primaryLabel}</span>
            </button>

            <div class="air-actions-row">
              <button type="button" class="air-sec-btn" id="air-recapture">${studioMode === "album" ? "去 3D 自由调角度 →" : "去 3D 自由调角度 →"}</button>
              <button type="button" class="air-sec-btn" id="air-force-regen">强制重绘新版本</button>
              <button type="button" class="air-sec-btn" id="air-download">下载当前高清 PNG</button>
              <button type="button" class="air-sec-btn accent" id="air-to-moodboard">导入物料板与方案书 →</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const modalEl = backdrop.querySelector<HTMLElement>(".air-modal")!;
    modalEl.addEventListener("click", (ev) => ev.stopPropagation());
    if (!wasMax && savedStyle && savedStyle.position === "fixed") {
      Object.assign(modalEl.style, savedStyle);
    }
    enhanceStudioModal(modalEl, {
      headerEl: backdrop.querySelector<HTMLElement>("#air-header"),
      closeBtnEl: backdrop.querySelector<HTMLElement>("#air-close"),
      minWidth: 760,
      minHeight: 540,
    });

    // Event wiring
    backdrop.querySelector("#air-close")?.addEventListener("click", () => {
      backdrop.hidden = true;
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-studio]").forEach((btn) => {
      btn.onclick = () => {
        studioMode = btn.dataset.airStudio as "album" | "single";
        inspectShotId = null;
        if (studioMode === "single" && !beforeDataUrl) captureSingleView();
        if (studioMode === "album" && !albumShots.length) captureAlbumViews();
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-preset]").forEach((btn) => {
      btn.onclick = () => {
        selectedPreset = btn.dataset.airPreset || "preserve";
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-mood]").forEach((btn) => {
      btn.onclick = () => {
        selectedMood = btn.dataset.airMood || "daylight";
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-cam]").forEach((btn) => {
      btn.onclick = () => {
        singleCameraMode = btn.dataset.airCam as AiRenderCameraMode;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-cmp]").forEach((btn) => {
      btn.onclick = () => {
        compareMode = btn.dataset.airCmp as any;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-zoom]").forEach((btn) => {
      btn.onclick = () => {
        zoomScale = Number(btn.dataset.airZoom) || 1;
        renderUI();
      };
    });
    backdrop.querySelector<HTMLTextAreaElement>("#air-extra")?.addEventListener("input", (e) => {
      extraPrompt = (e.target as HTMLTextAreaElement).value;
    });

    // Album interactions
    backdrop.querySelector("#air-select-all")?.addEventListener("click", () => {
      const allSel = albumShots.every((s) => s.selected);
      albumShots.forEach((s) => (s.selected = !allSel));
      renderUI();
    });
    backdrop.querySelector("#air-recapture-album")?.addEventListener("click", () => {
      captureAlbumViews();
      renderUI();
      opts.notifyMessage(`已重新扫描全部 ${albumShots.length} 个干净 3D 机位`);
    });
    backdrop.querySelector("#air-back-album")?.addEventListener("click", () => {
      inspectShotId = null;
      zoomScale = 1;
      renderUI();
    });
    backdrop.querySelectorAll<HTMLInputElement>("[data-air-toggle]").forEach((cb) => {
      cb.onchange = () => {
        const s = albumShots.find((x) => x.id === cb.dataset.airToggle);
        if (s) s.selected = cb.checked;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLElement>("[data-air-inspect]").forEach((el) => {
      el.onclick = () => {
        inspectShotId = el.dataset.airInspect || null;
        zoomScale = 1;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-one]").forEach((btn) => {
      btn.onclick = () => {
        const s = albumShots.find((x) => x.id === btn.dataset.airOne);
        if (!s) return;
        if (s.status === "done" && s.render) {
          inspectShotId = s.id;
          renderUI();
        } else {
          void renderOneAlbumShot(s, false);
        }
      };
    });

    // History strip
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-hist]").forEach((btn) => {
      btn.onclick = () => {
        const found = history.find((h) => h.renderId === btn.dataset.airHist);
        if (found) {
          currentRender = found;
          studioMode = "single";
          inspectShotId = null;
          renderUI();
        }
      };
    });

    // Primary & Action buttons
    backdrop.querySelector("#air-generate")?.addEventListener("click", () => {
      if (studioMode === "album") {
        if (activeShot) void renderOneAlbumShot(activeShot, false);
        else void generateAlbum(false);
      } else {
        void generateSingle(false);
      }
    });
    backdrop.querySelector("#air-force-regen")?.addEventListener("click", () => {
      if (studioMode === "album") {
        if (activeShot) void renderOneAlbumShot(activeShot, true);
        else void generateAlbum(true);
      } else {
        void generateSingle(true);
      }
    });
    backdrop.querySelector("#air-recapture")?.addEventListener("click", () => {
      backdrop.hidden = true;
      aimPill.hidden = false;
      document.body.dataset.airAiming = "true";
      opts.setViewMode("3d");
      opts.notifyMessage("请自由拖动/缩放 3D 视角或点「漫游」进入房间，调好后点击顶部绿色按钮即可回图！");
    });
    backdrop.querySelector("#air-download")?.addEventListener("click", () => {
      const ctx = getActiveInspectContext();
      const url = ctx.afterImg || albumShots.find((s) => s.render?.afterUrl)?.render?.afterUrl;
      if (!url) {
        opts.notifyMessage("请先生成至少一张写实效果图");
        return;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = `actiscape-photoreal-${Date.now()}.png`;
      a.click();
    });
    backdrop.querySelector("#air-to-moodboard")?.addEventListener("click", () => {
      const doneRenders = albumShots.map((s) => s.render).filter((r): r is AiRenderRecord => Boolean(r));
      const allRenders = doneRenders.length ? doneRenders : currentRender ? [currentRender] : history.slice(0, 6);
      const heroUrl =
        getActiveInspectContext().afterImg ||
        allRenders.find((r) => r.cameraMode === "room_interior")?.afterUrl ||
        allRenders[0]?.afterUrl ||
        beforeDataUrl;
      backdrop.hidden = true;
      if (opts.onOpenMoodboard) {
        opts.onOpenMoodboard(heroUrl, allRenders);
      } else {
        window.dispatchEvent(
          new CustomEvent("actiscape:open-moodboard", {
            detail: { heroRenderUrl: heroUrl, albumRenders: allRenders },
          }),
        );
      }
    });

    // Split slider dragging
    const cmpBox = backdrop.querySelector<HTMLElement>("#air-compare-box");
    if (cmpBox) {
      const updateSlider = (clientX: number) => {
        const rect = cmpBox.getBoundingClientRect();
        sliderPct = Math.max(3, Math.min(97, ((clientX - rect.left) / rect.width) * 100));
        const clip = backdrop.querySelector<HTMLElement>("#air-after-clip");
        const div = backdrop.querySelector<HTMLElement>("#air-divider");
        const hdl = backdrop.querySelector<HTMLElement>("#air-handle");
        if (clip) clip.style.clipPath = `inset(0 0 0 ${sliderPct}%)`;
        if (div) div.style.left = `${sliderPct}%`;
        if (hdl) hdl.style.left = `${sliderPct}%`;
      };
      let dragging = false;
      cmpBox.onpointerdown = (e) => {
        dragging = true;
        cmpBox.setPointerCapture(e.pointerId);
        updateSlider(e.clientX);
      };
      cmpBox.onpointermove = (e) => {
        if (dragging) updateSlider(e.clientX);
      };
      cmpBox.onpointerup = () => {
        dragging = false;
      };
    }
  }

  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop && !albumBusy && !singleBusy) backdrop.hidden = true;
  });
  aimPill.querySelector("#air-aim-capture")?.addEventListener("click", () => {
    aimPill.hidden = true;
    delete document.body.dataset.airAiming;
    studioMode = "single";
    inspectShotId = null;
    currentRender = undefined;
    captureSingleView();
    backdrop.hidden = false;
    renderUI();
    opts.notifyMessage(`已锁定自定义 3D 机位（${singleCameraMode === "room_interior" ? "室内平视摄影模式" : "俯视鸟瞰剖切模式"}）`);
  });
  aimPill.querySelector("#air-aim-cancel")?.addEventListener("click", () => {
    aimPill.hidden = true;
    delete document.body.dataset.airAiming;
    backdrop.hidden = false;
  });

  async function open(
    initialPreset?: string,
    openOpts?: { mode?: "album" | "single"; focusRoomId?: string },
  ) {
    const proj = opts.getProject();
    if (!proj) {
      opts.notifyMessage("请先打开或生成一个三维空间再出图");
      return;
    }
    if (initialPreset) selectedPreset = initialPreset;
    await loadPresetsOnce();
    try {
      const res = await api<{ renders: AiRenderRecord[] }>(`/projects/${proj.id}/ai-renders`);
      history = Array.isArray(res?.renders) ? res.renders : [];
      currentRender = history[0];
    } catch {
      history = [];
    }

    const roomCount = (proj.plan.rooms || []).length;
    studioMode = openOpts?.mode || (roomCount >= 1 ? "album" : "single");
    inspectShotId = null;
    zoomScale = 1;
    captureSingleView();
    captureAlbumViews(openOpts?.focusRoomId);
    backdrop.hidden = false;
    renderUI();
  }

  window.addEventListener("actiscape:open-ai-render", (ev: any) => {
    const detail = ev?.detail || {};
    void open(detail.preset, { mode: detail.mode, focusRoomId: detail.focusRoomId });
  });

  return {
    open,
    captureClean3dSnapshot: () => opts.three.captureCleanSnapshot({ maxWidth: 1280 }).dataUrl,
    getLatestRenderUrl: () => currentRender?.afterUrl || history[0]?.afterUrl || "",
    getAlbumRenders: () => {
      const done = albumShots.map((s) => s.render).filter((r): r is AiRenderRecord => Boolean(r));
      return done.length ? done : history.slice(0, 8);
    },
  };
}
