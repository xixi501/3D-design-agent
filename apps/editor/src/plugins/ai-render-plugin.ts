import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import type { ThreeView, CameraPose } from "../views/three-view.js";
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
  cameraPose: CameraPose;
  isCustomPose?: boolean;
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
      /* Round 2 compact air-side */
.air-side, .air-controls { gap: 8px !important; padding-bottom: 14px !important; overflow-y: auto !important; }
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
        padding: 15px 22px;
        background: #f2efe7;
        border-bottom: 1px solid #e3dfd6;
      }
      .air-modal input[type="checkbox"] { accent-color: #18181b !important; }
      .air-head h2 { font-family: var(--font-serif, "ActiScapeSerif", serif) !important; font-weight: 600 !important; }
      .air-kicker { color: #8c5a3c !important; font-weight: 500 !important; letter-spacing: 0.06em !important; }
      .air-studio-pill { color: #6e4730 !important; }
      .air-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
      .air-kicker { font-size: 11px; letter-spacing: 0.08em; font-weight: 700; color: #18181b; }
      .air-head h2 { margin: 2px 0 0; font-size: 18px; font-weight: 700; color: #18181b; display: flex; align-items: center; gap: 8px; }
      .air-studio-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        background: #f3ece5;
        border: 1px solid #e2d5c6;
        color: #18181b;
        font-size: 12.5px;
        font-weight: 700;
        white-space: nowrap;
        flex-shrink: 0;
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
        color: #18181b;
        background: #f3f1eb;
        border: 1px solid #dcd7cb;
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
        grid-template-columns: repeat(auto-fill, minmax(276px, 1fr));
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
        border-color: rgba(140, 90, 60, 0.45);
      }
      .air-shot-card.is-done {
        border-color: #18181b;
        box-shadow: 0 6px 20px rgba(140, 90, 60, 0.12);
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
      .air-shot-badge.mode-overview { background: rgba(24, 24, 27, 0.82); color: #fff; }
      .air-shot-badge.mode-room { background: rgba(140, 90, 60, 0.86); color: #fff; }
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
      .air-shot-status.done { background: #18181b; color: #fff; }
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
        padding: 10px 12px 4px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .air-shot-check {
        display: flex;
        align-items: flex-start;
        gap: 7px;
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        cursor: pointer;
        min-width: 0;
        flex: 1;
        line-height: 1.35;
      }
      .air-shot-check input {
        margin-top: 2px;
        flex-shrink: 0;
      }
      .air-shot-check span {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .air-shot-custom-tag {
        flex-shrink: 0;
        font-size: 10.5px;
        font-weight: 700;
        color: #0369a1;
        background: #e0f2fe;
        border: 1px solid #bae6fd;
        border-radius: 999px;
        padding: 2px 7px;
        white-space: nowrap;
        line-height: 1.3;
      }
      .air-shot-meta {
        font-size: 11.5px;
        color: #64748b;
        padding: 0 12px 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .air-shot-meta-text {
        min-width: 0;
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .air-shot-dl {
        color: #18181b;
        text-decoration: none;
        font-weight: 600;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .air-shot-dl:hover { text-decoration: underline; }
      .air-shot-actions {
        padding: 0 12px 11px;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .air-shot-act {
        flex: 1;
        min-width: 0;
        border: 1px solid rgba(15, 23, 42, 0.14);
        background: #f8fafc;
        color: #18181b;
        padding: 6px 10px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        text-align: center;
        flex-shrink: 0;
      }
      .air-shot-act:hover:not(:disabled) { background: #18181b; color: #fff; border-color: #18181b; }
      .air-shot-act.primary {
        border-color: rgba(140, 90, 60, 0.35);
        background: #faf9f5;
        color: #18181b;
      }
      .air-shot-act.primary:hover:not(:disabled) {
        background: #18181b;
        color: #fff;
        border-color: #18181b;
      }
      .air-shot-act:disabled { opacity: 0.48; cursor: not-allowed; }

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
        touch-action: none;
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
        border: 2px solid #18181b;
        color: #18181b;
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
      .air-corner-tag.right { right: 12px; background: rgba(140, 90, 60, 0.9); color: #fff; }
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
      .air-hist-item.active { border-color: #18181b; }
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
        color: #18181b;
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
      .air-preset:hover { border-color: rgba(140, 90, 60, 0.45); background: #f3faf8; }
      .air-preset.active { border-color: #18181b; background: #f3f1eb; box-shadow: 0 0 0 1px #18181b; }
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
      .air-mood.active { border-color: #18181b; background: #eff6ff; color: #18181b; }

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
      .air-cam-btn.active { border-color: #18181b; background: #f3f1eb; color: #18181b; }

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
        background: linear-gradient(135deg, #18181b 0%, #18181b 100%) !important;
        color: #ffffff !important;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        opacity: 1 !important;
        box-shadow: 0 8px 22px rgba(140, 90, 60, 0.25);
      }
      .air-primary-btn:hover:not(:disabled),
      #air-generate.air-primary-btn:hover:not(:disabled) {
        background: linear-gradient(135deg, #122c4d 0%, #0b5d56 100%) !important;
        color: #ffffff !important;
        box-shadow: 0 10px 26px rgba(140, 90, 60, 0.34);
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
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .air-sec-btn:hover:not(:disabled) { background: #f8fafc; border-color: rgba(15, 23, 42, 0.28); }
      .air-sec-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .air-sec-btn.accent { border-color: #18181b; color: #18181b; background: #faf9f5; }
      .air-sec-btn.accent:hover { background: #18181b; color: #fff; }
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
        background: linear-gradient(135deg, #18181b 0%, #18181b 100%);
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
        color: #18181b;
        padding: 6px 14px;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .air-aim-confirm:hover { background: #f3f1eb; }
      .air-aim-walk {
        border: 1px solid rgba(255, 255, 255, 0.45);
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        padding: 5px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .air-aim-walk:hover { background: rgba(255, 255, 255, 0.24); }
      .air-aim-walk.active {
        background: #fef3c7;
        border-color: #fde68a;
        color: #92400e;
      }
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
        .air-backdrop { padding: 10px; }
        .air-modal {
          width: calc(100vw - 20px);
          height: calc(100vh - 20px);
          min-width: 0;
          min-height: 0;
          border-radius: 16px;
        }
        .air-body { grid-template-columns: 1fr; grid-template-rows: minmax(260px, 1fr) auto; }
        .air-stage { overflow-y: auto; padding: 12px; }
        .air-compare-wrap { min-height: 240px; }
        .air-side { max-height: 42vh; padding: 12px 14px; border-left: 0; border-top: 1px solid rgba(15, 23, 42, 0.08); }
        .air-aim-pill {
          max-width: calc(100vw - 24px);
          flex-wrap: wrap;
          justify-content: center;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 18px;
          font-size: 12px;
        }
      }
      @media (max-width: 680px) {
        .air-head { padding: 10px 12px; }
        .air-head-left { flex-wrap: wrap; gap: 6px; }
        .air-head h2 { font-size: 15px; }
        .air-album-grid { grid-template-columns: 1fr; }
        .air-actions-row { grid-template-columns: 1fr; }
      }
    
.air-shot-head, .air-shot-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
.air-shot-check { min-width: 0; flex: 1 1 auto; display: inline-flex; align-items: center; gap: 6px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.air-shot-check span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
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
  aimPill.innerHTML = `<span id="air-aim-label">正在自由调整三维视角（支持拖转、缩放或漫游进入房间）</span><button type="button" class="air-aim-walk" id="air-aim-walk" aria-pressed="false" title="切换第一人称漫游（WASD 移动 · 拖动环顾 · Esc 退出）">进入漫游</button><button type="button" class="air-aim-confirm" id="air-aim-capture">✓ 锁定此角度并返回出图</button><button type="button" class="air-aim-cancel" id="air-aim-cancel">取消</button>`;
  document.body.appendChild(aimPill);

  function syncAimWalkBtn() {
    const walkBtn = aimPill.querySelector<HTMLButtonElement>("#air-aim-walk");
    if (!walkBtn) return;
    const isWalking = Boolean(opts.three.walking || document.body.dataset.walking === "true");
    walkBtn.textContent = isWalking ? "退出漫游" : "进入漫游";
    walkBtn.classList.toggle("active", isWalking);
    walkBtn.setAttribute("aria-pressed", isWalking ? "true" : "false");
  }
  const walkAttrObserver = new MutationObserver(() => {
    if (!aimPill.hidden) syncAimWalkBtn();
  });
  walkAttrObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ["data-walking"],
  });
  aimPill.querySelector("#air-aim-walk")?.addEventListener("click", () => {
    opts.setViewMode("3d");
    opts.three.setWalking(!opts.three.walking);
    syncAimWalkBtn();
    if (opts.three.walking) {
      opts.notifyMessage("已进入第一人称漫游：WASD 移动、拖动环顾，调好后直接点「锁定此角度」或「退出漫游」");
    }
  });

  let presets: AiRenderPreset[] = DEFAULT_PRESETS;
  let moods: AiRenderMood[] = DEFAULT_MOODS;
  let selectedPreset = "preserve";
  let selectedMood = "daylight";
  let extraPrompt = "";

  // Unified multi-camera gallery state
  let inspectShotId: string | null = null; // when inspecting a single shot in HD split slider
  let aimingShotId: string | null = null;
  let preAimPose: CameraPose | null = null;
  let lastProjectId = "";
  let lastProjectRevision = -1;
  let minHistoryRevision = -1;
  const staleHistoryIds = new Set<string>();
  const acceptedRenderIds = new Set<string>();

  // Compare / history view state
  let compareMode: "slider" | "side" | "clean" = "slider";
  let sliderPct = 50;
  let zoomScale = 1;
  let currentRender: AiRenderRecord | undefined;
  let previewHistoryRender: AiRenderRecord | undefined;
  let history: AiRenderRecord[] = [];

  // Album state
  let albumShots: AlbumShot[] = [];
  let albumBusy = false;
  let albumDoneCount = 0;
  let albumTotalCount = 0;

  function escHtml(raw: string): string {
    return raw
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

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

  function isRenderValidForCurrentRevision(h: AiRenderRecord): boolean {
    return (
      !staleHistoryIds.has(h.renderId) &&
      (acceptedRenderIds.has(h.renderId) ||
        minHistoryRevision < 0 ||
        typeof h.revision !== "number" ||
        h.revision >= minHistoryRevision)
    );
  }

  function syncHistoryToIdleShots() {
    const curRev = opts.getProject()?.revision;
    const newestFirst = [...history].reverse();
    const norm = (raw?: string) =>
      String(raw || "")
        .replace(/\s*m²/gi, "㎡")
        .replace(/[\s·｜|（）()]+/g, "")
        .trim()
        .toLowerCase();

    const eligible = newestFirst.filter(
      (h) =>
        !/b8be522b2d81fc|73e93d140969c1/.test(String(h.renderId || "") + String(h.afterUrl || "")) &&
        isRenderValidForCurrentRevision(h) &&
        (typeof curRev !== "number" ||
          typeof h.revision !== "number" ||
          h.revision === curRev ||
          String(h.afterUrl || "").includes("/showcase-renders/")) &&
        ((h.stylePreset === selectedPreset && h.lightingMood === selectedMood) ||
          (Boolean(h.cached) && String(h.afterUrl || "").includes("/showcase-renders/"))),
    );

    const usedRenderIds = new Set<string>();
    for (const shot of albumShots) {
      if (shot.status === "done" && shot.render?.renderId) {
        usedRenderIds.add(shot.render.renderId);
      }
    }

    const pick = (pred: (h: AiRenderRecord) => boolean): AiRenderRecord | undefined => {
      const hit = eligible.find((h) => !usedRenderIds.has(h.renderId) && pred(h));
      if (hit) usedRenderIds.add(hit.renderId);
      return hit;
    };

    // Pass 1: Strict exact roomId + exact cameraMode match
    for (const shot of albumShots) {
      if (shot.isCustomPose || shot.status === "done") continue;
      if (shot.cameraMode === "room_interior" && shot.roomId) {
        const m = pick((h) => h.cameraMode === "room_interior" && Boolean(h.roomId) && h.roomId === shot.roomId);
        if (m) {
          shot.render = m;
          shot.status = "done";
        }
      }
    }

    // Pass 2: Strict exact normalized roomName + exact cameraMode match (NO sloppy substring .includes()!)
    for (const shot of albumShots) {
      if (shot.isCustomPose || shot.status === "done") continue;
      if (shot.cameraMode === "room_interior" && shot.roomName) {
        const targetNorm = norm(shot.roomName);
        if (!targetNorm) continue;
        const m = pick(
          (h) => h.cameraMode === "room_interior" && Boolean(h.roomName) && norm(h.roomName) === targetNorm,
        );
        if (m) {
          shot.render = m;
          shot.status = "done";
        }
      } else if (shot.cameraMode === "overview_dollhouse") {
        const m = pick((h) => h.cameraMode === "overview_dollhouse");
        if (m) {
          shot.render = m;
          shot.status = "done";
        }
      }
    }
  }

  function captureAlbumViews(focusRoomId?: string) {
    opts.setViewMode("3d");
    const raw = opts.three.captureRoomAlbumSnapshots(1024);
    if (raw.length === 0) {
      const snap = opts.three.captureCurrentCleanSnapshot(1024);
      const furnNames = (opts.getProject()?.plan.furniture || [])
        .map((f) => f.name)
        .filter(Boolean)
        .slice(0, 12);
      raw.push({
        id: "overview-current",
        label: "全屋当前视角",
        cameraMode: snap.cameraMode,
        cameraPose: snap.cameraPose,
        furnitureNames: furnNames,
        dataUrl: snap.dataUrl,
      });
    }
    albumShots = raw.map((s) => ({
      ...s,
      selected: true,
      status: "idle",
    }));
    syncHistoryToIdleShots();
    if (focusRoomId) {
      const target = albumShots.find((s) => s.roomId === focusRoomId);
      if (target) inspectShotId = target.id;
    }
  }

  function refreshAlbumPreservingCustomPoses(focusRoomId?: string) {
    const prevById = new Map(albumShots.map((s) => [s.id, s]));
    const prevCustomAdded = albumShots.filter((s) => s.id.startsWith("custom-"));
    captureAlbumViews(focusRoomId);

    const hasCustom =
      albumShots.some((s) => prevById.get(s.id)?.isCustomPose) || prevCustomAdded.length > 0;
    if (!hasCustom) return;

    const savedPose = opts.three.getCameraPose();
    try {
      for (const shot of albumShots) {
        const prev = prevById.get(shot.id);
        if (prev?.isCustomPose && prev.cameraPose) {
          opts.three.applyCameraPose(prev.cameraPose);
          const snap = opts.three.captureCurrentCleanSnapshot(1024);
          shot.cameraPose = snap.cameraPose;
          shot.cameraMode = snap.cameraMode;
          shot.dataUrl = snap.dataUrl;
          shot.isCustomPose = true;
          shot.selected = prev.selected;
          shot.render = undefined;
          shot.status = "idle";
          shot.error = undefined;
        }
      }
      for (const custom of prevCustomAdded) {
        opts.three.applyCameraPose(custom.cameraPose);
        const snap = opts.three.captureCurrentCleanSnapshot(1024);
        albumShots.push({
          ...custom,
          cameraPose: snap.cameraPose,
          cameraMode: snap.cameraMode,
          dataUrl: snap.dataUrl,
          render: undefined,
          status: "idle",
          error: undefined,
        });
      }
    } finally {
      opts.three.applyCameraPose(savedPose);
    }
  }

  function enterAimModeForShot(shotId?: string) {
    const targetShot = shotId ? albumShots.find((s) => s.id === shotId) : undefined;
    aimingShotId = targetShot ? targetShot.id : null;
    preAimPose = opts.three.getCameraPose();
    backdrop.hidden = true;
    aimPill.hidden = false;
    document.body.dataset.airAiming = "true";
    opts.setViewMode("3d");
    if (targetShot?.cameraPose) {
      opts.three.applyCameraPose(targetShot.cameraPose);
    }
    const labelEl = aimPill.querySelector<HTMLElement>("#air-aim-label");
    const confirmBtn = aimPill.querySelector<HTMLButtonElement>("#air-aim-capture");
    if (targetShot) {
      if (labelEl) {
        labelEl.textContent = `正在调整「${targetShot.label}」3D 机位（支持拖转/缩放/漫游进房间）`;
      }
      if (confirmBtn) confirmBtn.textContent = "✓ 锁定此角度并返回出图";
      opts.notifyMessage(`已定位到「${targetShot.label}」当前机位，可拖动缩放或点「进入漫游」，调好后点击顶部确认按钮返回！`);
    } else {
      if (labelEl) {
        labelEl.textContent = "正在取景新增自定义 3D 机位（支持拖转/缩放/漫游进房间）";
      }
      if (confirmBtn) confirmBtn.textContent = "✓ 新增此机位并返回画册";
      opts.notifyMessage("请自由拖动/缩放 3D 视角或点「进入漫游」进入房间，调好后点击顶部确认按钮即可添加机位！");
    }
    syncAimWalkBtn();
  }

  async function renderOneAlbumShot(shot: AlbumShot, forceRegenerate = false) {
    const proj = opts.getProject();
    if (!proj) return;
    shot.status = "rendering";
    shot.error = undefined;
    renderUI();
    const callRender = (force: boolean) =>
      post<{ render: AiRenderRecord; renders: AiRenderRecord[] }>(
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
          forceRegenerate: force,
        },
      );
    try {
      let res: { render: AiRenderRecord; renders: AiRenderRecord[] };
      try {
        res = await callRender(forceRegenerate);
      } catch (firstErr: any) {
        const msg = String(firstErr?.message || firstErr || "");
        if (/502|503|504|Failed to fetch|NetworkError|timeout|aborted/i.test(msg)) {
          await new Promise((r) => setTimeout(r, 2600));
          res = await callRender(false);
        } else {
          throw firstErr;
        }
      }
      staleHistoryIds.delete(res.render.renderId);
      acceptedRenderIds.add(res.render.renderId);
      shot.render = res.render;
      shot.status = "done";
      if (Array.isArray(res.renders)) history = res.renders;
      currentRender = res.render;
      if (inspectShotId === shot.id) previewHistoryRender = undefined;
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
    const concurrency = 5;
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

  function getActiveInspectContext(): {
    beforeImg: string;
    afterImg: string;
    metaLabel: string;
    shot?: AlbumShot;
    render?: AiRenderRecord;
  } {
    const shot = inspectShotId ? albumShots.find((s) => s.id === inspectShotId) : undefined;
    if (shot) {
      const r = previewHistoryRender || shot.render;
      return {
        beforeImg: r?.beforeUrl || shot.dataUrl,
        afterImg: r?.afterUrl || "",
        metaLabel: r
          ? `${shot.label} | ${r.styleLabel} | ${r.model} (${(r.elapsedMs / 1000).toFixed(1)}s${r.cached ? " 缓存" : ""})`
          : `${shot.label}（${shot.cameraMode === "overview_dollhouse" ? "俯视剖切视角锁定" : "室内 1.45m 眼平机位锁定"}）`,
        shot,
        render: r,
      };
    }
    const r = previewHistoryRender || currentRender;
    const fallbackShot = albumShots[0];
    return {
      beforeImg: r?.beforeUrl || fallbackShot?.dataUrl || "",
      afterImg: r?.afterUrl || "",
      metaLabel: r
        ? `${r.shotLabel || "空间视角"} | ${r.styleLabel} | ${r.model} (${(r.elapsedMs / 1000).toFixed(1)}s${r.cached ? " 缓存" : ""})`
        : "干净 3D 视口底图",
      shot: fallbackShot,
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
    const activeShot = inspectShotId ? albumShots.find((s) => s.id === inspectShotId) : undefined;
    const isInspectingAlbumShot = Boolean(activeShot);
    const interiorCount = albumShots.filter((s) => s.cameraMode === "room_interior").length;
    const overviewCount = Math.max(0, albumShots.length - interiorCount);
    const summaryLabel =
      interiorCount > 0
        ? `已取景 ${albumShots.length} 个干净机位（${overviewCount} 个鸟瞰 + ${interiorCount} 个室内眼平）`
        : `已取景 ${albumShots.length} 个干净机位（当前空间总览）`;

    let stageContentHtml = "";
    if (!isInspectingAlbumShot) {
      stageContentHtml = `
        <div class="air-stage-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:14px;color:#18181b;">${summaryLabel}</strong>
            <button type="button" class="air-back-btn" id="air-select-all">${selectedShotsCount === albumShots.length ? "取消全选" : "全选全部机位"}</button>
            <button type="button" class="air-back-btn" id="air-add-shot">+ 新增当前视角机位</button>
            <button type="button" class="air-back-btn" id="air-recapture-album">重新扫描全屋机位</button>
          </div>
          <span class="air-meta-pill">${albumBusy ? `正在并发出图 ${albumDoneCount}/${albumTotalCount}…` : `已完成 ${renderedAlbumCount}/${albumShots.length} 张写实大片`}</span>
        </div>
        <div class="air-album-scroll">
          <div class="air-album-tip">
            <span>系统已自动隐藏安全标签与坐标轴，并对独立房间切至 <strong>1.45m 室内人视机位</strong>。点击卡片「调整机位」可进入 3D 视图微调并更新缩略图，确认后可单独或批量生成写实图。</span>
          </div>
          <div class="air-album-grid">
            ${albumShots
              .map((s) => {
                const imgSrc = s.render?.afterUrl || s.dataUrl;
                const badgeCls = s.cameraMode === "overview_dollhouse" ? "mode-overview" : "mode-room";
                const badgeTxt = s.cameraMode === "overview_dollhouse" ? "俯视鸟瞰锁定" : `室内眼平 1.45m${s.areaM2 ? ` ｜ ${s.areaM2} m²` : ""}`;
                const stCls = s.status === "done" ? "done" : s.status === "rendering" ? "rendering" : s.status === "error" ? "error" : "";
                const stTxt =
                  s.status === "done"
                    ? (Number.isFinite(s.render!.elapsedMs) && Number(s.render!.elapsedMs) > 0 ? `已完成 ${(Number(s.render!.elapsedMs) / 1000).toFixed(1)}s` : '已完成')
                    : s.status === "rendering"
                      ? "AI 渲染中…"
                      : s.status === "error"
                        ? "失败重试"
                        : "待出图";
                const _mfLv = (opts.getProject()?.plan?.source as any)?.multiFloor?.levels;
                const allRoomCount = Array.isArray(_mfLv) && _mfLv.length >= 2
                  ? _mfLv.reduce((acc: number, lv: any) => acc + (lv?.plan?.rooms?.length || 0), 0)
                  : ((opts.getProject()?.plan?.rooms || []).length || Math.max(1, albumShots.length - 1));
                const metaFurn =
                  s.cameraMode === "overview_dollhouse"
                    ? escHtml(`覆盖全案 ${allRoomCount} 个功能分区整体建筑布局与动线总览`)
                    : escHtml(s.furnitureNames.slice(0, 3).join("、") || "空间全览");
                return `
                  <div class="air-shot-card ${s.selected ? "is-selected" : ""} ${s.status === "done" ? "is-done" : ""}" data-air-card="${escHtml(s.id)}">
                    <div class="air-shot-thumb" data-air-inspect="${escHtml(s.id)}">
                      <img src="${imgSrc}" alt="${escHtml(s.label)}" />
                      <span class="air-shot-badge ${badgeCls}">${badgeTxt}</span>
                      <span class="air-shot-status ${stCls}">${stTxt}</span>
                      ${s.status === "rendering" ? `<div class="air-shot-rendering-mask"><div class="air-spinner"></div><span>qwen-image-2.0 渲染中…</span></div>` : ""}
                    </div>
                    <div class="air-shot-foot">
                      <label class="air-shot-check">
                        <input type="checkbox" data-air-toggle="${escHtml(s.id)}" ${s.selected ? "checked" : ""} />
                        <span>${escHtml(s.label)}</span>
                      </label>
                      ${s.isCustomPose ? `<span class="air-shot-custom-tag">已调机位</span>` : ""}
                    </div>
                    <div class="air-shot-meta">
                      <span class="air-shot-meta-text" title="${metaFurn}">${metaFurn}</span>
                      ${s.status === "done" && s.render ? `<a class="air-shot-dl" href="${s.render.afterUrl}" download="actiscape-${escHtml(s.id)}.png">下载 PNG</a>` : ""}
                    </div>
                    <div class="air-shot-actions">
                      <button type="button" class="air-shot-act" data-air-aim="${escHtml(s.id)}" ${s.status === "rendering" ? "disabled" : ""}>调整机位</button>
                      <button type="button" class="air-shot-act primary" data-air-one="${escHtml(s.id)}" ${s.status === "rendering" ? "disabled" : ""}>${s.status === "done" ? "对比滑杆" : "单张出图"}</button>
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
            <button type="button" class="air-back-btn" id="air-back-album">← 返回全屋画册 (${albumShots.length} 机位)</button>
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
          <span class="air-meta-pill">${escHtml(ctx.metaLabel)}</span>
        </div>
        ${buildCompareStageHtml(ctx)}
        <div class="air-history" id="air-history">
          ${history
            .slice(0, 10)
            .map(
              (h) => `
                <button type="button" class="air-hist-item ${(previewHistoryRender?.renderId || ctx.render?.renderId) === h.renderId ? "active" : ""}" data-air-hist="${escHtml(h.renderId)}">
                  <img src="${h.afterUrl}" alt="${escHtml(h.shotLabel || h.styleLabel)}" />
                  <span>${escHtml(h.roomName || h.shotLabel || h.styleLabel)}</span>
                </button>
              `,
            )
            .join("")}
        </div>
      `;
    }

    const inspectCtx = isInspectingAlbumShot ? getActiveInspectContext() : undefined;
    const hasDownloadableRender = isInspectingAlbumShot ? Boolean(inspectCtx?.afterImg) : renderedAlbumCount > 0;
    const primaryLabel = !isInspectingAlbumShot
      ? albumBusy
        ? `正在并发生成全屋画册 (${albumDoneCount}/${albumTotalCount})…`
        : `一键生成全屋写实画册（已选 ${selectedShotsCount} 个机位）`
      : activeShot?.status === "rendering"
        ? "qwen-image-2.0 照片级渲染中…"
        : `生成当前机位写实大片`;

    backdrop.innerHTML = `
      <div class="air-modal ${wasMax ? "is-maximized" : ""}" role="dialog" aria-label="AI 照片级写实出图工作室">
        <div class="air-head" id="air-header">
          <div class="air-head-left">
            <div>
              <div class="air-kicker">空间实景光影画册｜与三维墙体家具尺寸严格一致</div>
              <h2>${svgIcon("camera", 18)}各房间实景光影效果图画册</h2>
            </div>
            <span class="air-studio-pill">全屋多机位画册 | ${albumShots.length} 机位</span>
          </div>
          <div class="as-win-controls">
            <button type="button" class="as-win-btn" id="air-close" aria-label="关闭">×</button>
          </div>
        </div>
        <div class="air-body">
          <div class="air-stage">${stageContentHtml}</div>
          <div class="air-side">
            <div>
              <div class="air-sec-title"><span>1. 选择写实风格预设</span><small style="color:#8c5a3c;font-weight:500;">6 套常用材质光影</small></div>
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

            <div>
              <div class="air-sec-title"><span>3. 细节微调补充（可选）</span></div>
              <textarea id="air-extra" class="air-textarea" placeholder="例如：窗外加柔和日光、原木纹理更细腻、布艺沙发更蓬松…">${escHtml(extraPrompt)}</textarea>
            </div>

            <button type="button" class="air-primary-btn" id="air-generate" ${albumBusy || activeShot?.status === "rendering" ? "disabled" : ""}>
              ${svgIcon("sparkle", 16)}<span>${escHtml(primaryLabel)}</span>
            </button>

            <div class="air-actions-row">
              <button type="button" class="air-sec-btn" id="air-recapture">${isInspectingAlbumShot ? "回到三维视图微调角度" : "刷新当前三维画面"}</button>
              <button type="button" class="air-sec-btn" id="air-force-regen" ${albumBusy || activeShot?.status === "rendering" ? "disabled" : ""}>${isInspectingAlbumShot ? "强制重绘此机位" : "强制重绘已选机位"}</button>
              <button type="button" class="air-sec-btn" id="air-download" ${hasDownloadableRender ? "" : "disabled"}>${isInspectingAlbumShot ? "下载当前高清 PNG" : "下载写实大图 PNG"}</button>
              <button type="button" class="air-sec-btn accent" id="air-to-moodboard">打开空间设计方案册</button>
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
    const syncPresetOrMoodSwitch = () => {
      if (!albumBusy) {
        for (const s of albumShots) {
          if (
            s.status !== "rendering" &&
            s.render &&
            (s.render.stylePreset !== selectedPreset || s.render.lightingMood !== selectedMood)
          ) {
            s.render = undefined;
            s.status = "idle";
            s.error = undefined;
          }
        }
        syncHistoryToIdleShots();
      }
      previewHistoryRender = undefined;
      renderUI();
    };
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-preset]").forEach((btn) => {
      btn.onclick = () => {
        selectedPreset = btn.dataset.airPreset || "preserve";
        syncPresetOrMoodSwitch();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-mood]").forEach((btn) => {
      btn.onclick = () => {
        selectedMood = btn.dataset.airMood || "daylight";
        syncPresetOrMoodSwitch();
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
    backdrop.querySelector("#air-add-shot")?.addEventListener("click", () => {
      enterAimModeForShot(undefined);
    });
    backdrop.querySelector("#air-recapture-album")?.addEventListener("click", () => {
      inspectShotId = null;
      previewHistoryRender = undefined;
      captureAlbumViews();
      renderUI();
      opts.notifyMessage(`已重新扫描全部 ${albumShots.length} 个干净 3D 机位`);
    });
    backdrop.querySelector("#air-back-album")?.addEventListener("click", () => {
      inspectShotId = null;
      previewHistoryRender = undefined;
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
        previewHistoryRender = undefined;
        zoomScale = 1;
        renderUI();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-aim]").forEach((btn) => {
      btn.onclick = () => {
        const sid = btn.dataset.airAim;
        if (sid) enterAimModeForShot(sid);
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-air-one]").forEach((btn) => {
      btn.onclick = () => {
        const s = albumShots.find((x) => x.id === btn.dataset.airOne);
        if (!s) return;
        if (s.status === "done" && s.render) {
          inspectShotId = s.id;
          previewHistoryRender = undefined;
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
          previewHistoryRender = found;
          const matched = albumShots.find(
            (s) =>
              (found.roomId && s.roomId === found.roomId) ||
              (!found.roomId && s.cameraMode === (found.cameraMode || "overview_dollhouse")),
          );
          if (matched) {
            inspectShotId = matched.id;
          }
          renderUI();
        }
      };
    });

    // Primary & Action buttons
    backdrop.querySelector("#air-generate")?.addEventListener("click", () => {
      if (activeShot) void renderOneAlbumShot(activeShot, false);
      else void generateAlbum(false);
    });
    backdrop.querySelector("#air-force-regen")?.addEventListener("click", () => {
      if (activeShot) void renderOneAlbumShot(activeShot, true);
      else void generateAlbum(true);
    });
    backdrop.querySelector("#air-recapture")?.addEventListener("click", () => {
      enterAimModeForShot(activeShot?.id);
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
        albumShots[0]?.dataUrl ||
        "";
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
        if (!rect.width) return;
        sliderPct = Math.max(3, Math.min(97, ((clientX - rect.left) / rect.width) * 100));
        const clip = backdrop.querySelector<HTMLElement>("#air-after-clip");
        const div = backdrop.querySelector<HTMLElement>("#air-divider");
        const hdl = backdrop.querySelector<HTMLElement>("#air-handle");
        if (clip) clip.style.clipPath = `inset(0 0 0 ${sliderPct}%)`;
        if (div) div.style.left = `${sliderPct}%`;
        if (hdl) hdl.style.left = `${sliderPct}%`;
      };
      let dragging = false;
      const stopDrag = () => {
        dragging = false;
      };
      cmpBox.onpointerdown = (e) => {
        e.preventDefault();
        dragging = true;
        try {
          cmpBox.setPointerCapture(e.pointerId);
        } catch {}
        updateSlider(e.clientX);
      };
      cmpBox.onpointermove = (e) => {
        if (dragging) updateSlider(e.clientX);
      };
      cmpBox.onpointerup = stopDrag;
      cmpBox.onpointercancel = stopDrag;
      cmpBox.onlostpointercapture = stopDrag;
    }
  }

  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop && !albumBusy) backdrop.hidden = true;
  });
  aimPill.querySelector("#air-aim-capture")?.addEventListener("click", () => {
    aimPill.hidden = true;
    delete document.body.dataset.airAiming;
    const snap = opts.three.captureCurrentCleanSnapshot(1024);
    const target = aimingShotId ? albumShots.find((s) => s.id === aimingShotId) : undefined;
    if (target) {
      target.dataUrl = snap.dataUrl;
      target.cameraPose = snap.cameraPose;
      target.cameraMode = snap.cameraMode;
      target.isCustomPose = true;
      target.render = undefined;
      target.status = "idle";
      target.error = undefined;
      if (inspectShotId === target.id) {
        currentRender = undefined;
        previewHistoryRender = undefined;
      }
      opts.notifyMessage(
        `已更新「${target.label}」3D 机位与预览图（${snap.cameraMode === "room_interior" ? "室内平视视角" : "俯视鸟瞰视角"}），可随时点击单张出图或批量生成`,
      );
    } else {
      const customIdx = albumShots.filter((s) => s.id.startsWith("custom-")).length + 1;
      const proj = opts.getProject();
      const furnNames = (proj?.plan.furniture || [])
        .map((f) => f.name)
        .filter(Boolean)
        .slice(0, 10);
      const newShot: AlbumShot = {
        id: `custom-${Date.now().toString(36)}`,
        label: `自定义视角 ${customIdx}`,
        cameraMode: snap.cameraMode,
        cameraPose: snap.cameraPose,
        isCustomPose: true,
        furnitureNames: furnNames,
        dataUrl: snap.dataUrl,
        selected: true,
        status: "idle",
      };
      albumShots.push(newShot);
      opts.notifyMessage(`已新增自定义机位「${newShot.label}」`);
    }
    if (preAimPose) {
      opts.three.applyCameraPose(preAimPose);
    } else if (opts.three.walking) {
      opts.three.setWalking(false);
    }
    aimingShotId = null;
    preAimPose = null;
    backdrop.hidden = false;
    renderUI();
  });
  aimPill.querySelector("#air-aim-cancel")?.addEventListener("click", () => {
    aimPill.hidden = true;
    delete document.body.dataset.airAiming;
    if (preAimPose) {
      opts.three.applyCameraPose(preAimPose);
    } else if (opts.three.walking) {
      opts.three.setWalking(false);
    }
    aimingShotId = null;
    preAimPose = null;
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
    if (aimingShotId !== null || document.body.dataset.airAiming === "true" || !aimPill.hidden) {
      aimPill.hidden = true;
      delete document.body.dataset.airAiming;
      if (preAimPose) opts.three.applyCameraPose(preAimPose);
      aimingShotId = null;
      preAimPose = null;
    }
    if (opts.three.walking) {
      opts.three.setWalking(false);
    }
    if (initialPreset) selectedPreset = initialPreset;
    await loadPresetsOnce();
    try {
      const res = await api<{ renders: AiRenderRecord[] }>(`/projects/${proj.id}/ai-renders`);
      history = Array.isArray(res?.renders) ? res.renders : [];
    } catch {
      history = [];
    }

    inspectShotId = null;
    previewHistoryRender = undefined;
    zoomScale = 1;
    if (albumShots.length === 0 || lastProjectId !== proj.id) {
      lastProjectId = proj.id;
      lastProjectRevision = proj.revision;
      minHistoryRevision = typeof proj.revision === "number" ? proj.revision : -1;
      staleHistoryIds.clear();
      acceptedRenderIds.clear();
      captureAlbumViews(openOpts?.focusRoomId);
    } else if (lastProjectRevision !== proj.revision) {
      lastProjectRevision = proj.revision;
      minHistoryRevision = proj.revision;
      acceptedRenderIds.clear();
      for (const h of history) staleHistoryIds.add(h.renderId);
      refreshAlbumPreservingCustomPoses(openOpts?.focusRoomId);
    } else {
      syncHistoryToIdleShots();
      if (openOpts?.focusRoomId) {
        const target = albumShots.find((s) => s.roomId === openOpts.focusRoomId);
        if (target) inspectShotId = target.id;
      }
    }
    currentRender = history.find((h) => isRenderValidForCurrentRevision(h));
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
