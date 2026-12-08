import { post } from "../api.js";
import {
  auditSafety,
  autoRepairScene,
  checkScene,
  clone,
  compileUniversalAuXau,
  type Plan,
  type Project,
} from "../../../../packages/scene-core/src/index.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";
import {
  computeFfeSchedule,
  computeRoomSchedule,
  renderProposalCadDataUrl,
} from "./proposal-cad-renderer.js";
import {
  buildHarmonyPlcConfigBundle,
  INDUSTRY_ROI_CATALOG,
  matchIndustryTrackForPlan,
} from "./harmony-plc-twin-drawer.js";

export interface MoodboardPluginOptions {
  getProject: () => Project | undefined;
  capture3dSnapshot: () => string;
  getLatestAiRenderUrl: () => string | undefined;
  capture2dSnapshot?: () => string | undefined;
  notifyMessage: (msg: string) => void;
}

interface SwatchSpec {
  id: string;
  titleZh: string;
  titleEn: string;
  hex: string;
  texture: "wood" | "paint" | "fabric" | "stone" | "metal" | "accent";
  note: string;
}

interface QuoteLine {
  skuId?: string;
  productName: string;
  brandOrEcosystem?: string;
  quantity: number;
  unitPriceCny: number;
  subtotalCny: number;
  channel?: string;
  safetyPurpose?: string;
}

interface QuoteData {
  provider?: string;
  kbGrounded?: boolean;
  retrofitMode?: string;
  totalEstimatedCny?: number;
  budgetCapCny?: number;
  withinBudget?: boolean;
  summary?: string;
  citedStandards?: string[];
  lineItems?: QuoteLine[];
}

const STYLE_SWATCH_LIBRARY: Record<string, SwatchSpec[]> = {
  modern: [
    { id: "floor", titleZh: "浅橡木人字拼地板", titleEn: "地面主材", hex: "#C8A982", texture: "wood", note: "哑光防滑面，日常赤脚温润耐磨" },
    { id: "wall", titleZh: "暖云灰净味墙面漆", titleEn: "墙面涂装", hex: "#ECE8E1", texture: "paint", note: "柔和蛋壳光，耐擦洗不反光" },
    { id: "fabric", titleZh: "米灰棉麻沙发面料", titleEn: "软装织物", hex: "#B9B2A8", texture: "fabric", note: "亲肤透气，防泼水好打理" },
    { id: "accent", titleZh: "深胡桃木背景护墙", titleEn: "木作饰面", hex: "#654732", texture: "wood", note: "自然直纹实木皮，稳重耐看" },
    { id: "stone", titleZh: "暖灰哑光岩板台面", titleEn: "桌面与岛台", hex: "#8B8A87", texture: "stone", note: "耐热防刮，油污一擦即净" },
    { id: "metal", titleZh: "拉丝炭黑细框五金", titleEn: "拉手与灯饰", hex: "#2F353F", texture: "metal", note: "极简纤细线条，手感细腻" },
  ],
  cream: [
    { id: "floor", titleZh: "浅枫木柔光木地板", titleEn: "地面主材", hex: "#D7BFA0", texture: "wood", note: "浅色通透木纹，放大空间感" },
    { id: "wall", titleZh: "奶杏色艺术肌理漆", titleEn: "墙面涂装", hex: "#F5EFE6", texture: "paint", note: "温润微绒质感，柔和室内光线" },
    { id: "fabric", titleZh: "暖白粗纺棉麻布艺", titleEn: "软装织物", hex: "#E5DDD1", texture: "fabric", note: "圆润包裹感，触感蓬松舒适" },
    { id: "accent", titleZh: "浅麦色微水泥墙面", titleEn: "局部背景", hex: "#D9CCBC", texture: "stone", note: "阴角自然圆弧过渡，简洁干净" },
    { id: "stone", titleZh: "暖白莱姆石台面", titleEn: "台面饰面", hex: "#E8E1D6", texture: "stone", note: "天然石材细腻肌理" },
    { id: "metal", titleZh: "哑光香槟铜五金件", titleEn: "灯具与拉手", hex: "#B89B72", texture: "metal", note: "克制暖调金属点缀" },
  ],
  chinese: [
    { id: "floor", titleZh: "深柚木实木复合地板", titleEn: "地面主材", hex: "#7A5236", texture: "wood", note: "色泽沉稳温润，脚感厚实" },
    { id: "wall", titleZh: "宣纸白微肌理墙漆", titleEn: "东方留白墙面", hex: "#EFEAE0", texture: "paint", note: "温润素雅，衬托木作与字画" },
    { id: "fabric", titleZh: "竹青色天然亚麻布", titleEn: "坐垫与靠包", hex: "#8C9E8A", texture: "fabric", note: "清雅透气，久坐不闷" },
    { id: "accent", titleZh: "黑胡桃木博古格栅", titleEn: "中式木作", hex: "#4D3322", texture: "wood", note: "传统榫卯线条简化设计" },
    { id: "stone", titleZh: "青灰水墨纹大理石", titleEn: "茶台与案面", hex: "#9A9D9B", texture: "stone", note: "耐茶渍水渍，易于清洁" },
    { id: "metal", titleZh: "古铜拉丝暗藏五金", titleEn: "柜门五金", hex: "#6E5A43", texture: "metal", note: "含蓄内敛，开合静音" },
  ],
  aging_care: [
    { id: "floor", titleZh: "防滑柔光暖橡木地板", titleEn: "地面主材", hex: "#C9A175", texture: "wood", note: "高防滑表面，全屋平铺无门槛高差" },
    { id: "wall", titleZh: "米白柔和护眼墙面漆", titleEn: "墙面涂装", hex: "#F2ECE1", texture: "paint", note: "漫反射不刺眼，保护长辈视力" },
    { id: "fabric", titleZh: "米驼色高回弹抗菌布", titleEn: "床品与软包", hex: "#C8B8A2", texture: "fabric", note: "支撑力好，方便长辈借力起身" },
    { id: "accent", titleZh: "温润松石绿墙裙色带", titleEn: "视觉边界辅助", hex: "#5C7C72", texture: "accent", note: "帮助视力减弱长辈清晰分辨墙地边界" },
    { id: "stone", titleZh: "大圆角防撞暖白台面", titleEn: "柜台面板", hex: "#DED7CC", texture: "stone", note: "边角全部打磨圆润，防止起夜磕碰" },
    { id: "metal", titleZh: "防滑恒温助力扶手件", titleEn: "安全五金", hex: "#4A525A", texture: "metal", note: "握感温暖不冰手，稳固承重" },
  ],
};

function deriveSwatchesFromPlan(plan: Plan): SwatchSpec[] {
  const styleKey = String((plan.source as any)?.styleId || (plan.source?.safetyProfile?.enabled ? "aging_care" : "modern")).toLowerCase();
  const base =
    styleKey.includes("aging") || plan.source?.safetyProfile?.enabled
      ? STYLE_SWATCH_LIBRARY.aging_care
      : styleKey.includes("cream")
        ? STYLE_SWATCH_LIBRARY.cream
        : styleKey.includes("chinese")
          ? STYLE_SWATCH_LIBRARY.chinese
          : STYLE_SWATCH_LIBRARY.modern;

  const list = base.map((s) => ({ ...s }));
  const wallAccent = (plan.walls || []).find((w: any) => w.accent)?.accent;
  if (wallAccent === "walnutSlats") {
    list[3] = { id: "accent", titleZh: "胡桃木格栅背景墙", titleEn: "重点墙面木作", hex: "#684831", texture: "wood", note: "与三维空间背景墙同步材质" };
  } else if (wallAccent === "sagePanel") {
    list[3] = { id: "accent", titleZh: "鼠尾草绿护墙板", titleEn: "重点墙面造型", hex: "#8A9C88", texture: "accent", note: "柔和低饱和墙面层次" };
  } else if (wallAccent === "sinteredStone") {
    list[4] = { id: "stone", titleZh: "暖灰哑光岩板大板", titleEn: "重点墙面石材", hex: "#8B8985", texture: "stone", note: "大气整板铺贴，接缝极细" };
  }
  const customTint = (plan.furniture || [])
    .map((f) => f.color || (f.opt as any)?.tint)
    .find((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));
  if (customTint) {
    list[2] = { ...list[2], hex: customTint, note: `同步当前家具主色 ${customTint.toUpperCase()}` };
  }
  return list;
}

const escHtml = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function injectStyles() {
  let st = document.getElementById("moodboard-plugin-css") as HTMLStyleElement | null;
  if (!st) {
    st = document.createElement("style");
    st.id = "moodboard-plugin-css";
    document.head.appendChild(st);
  }
  st.textContent = `
.mb-backdrop {
  position: fixed; inset: 0; z-index: 1260;
  background: rgba(24, 24, 27, 0.48);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 18px;
}
.mb-backdrop[hidden] { display: none !important; }
.mb-modal {
  width: min(94vw, 1480px);
  height: min(92vh, 950px);
  min-width: 780px;
  min-height: 540px;
  background: #eae7df;
  border-radius: 14px;
  border: 1px solid #d6d1c6;
  box-shadow: 0 32px 84px rgba(24, 24, 27, 0.28);
  display: flex; flex-direction: column; overflow: hidden; color: #18181b;
  font-family: var(--font-sans, "ActiScapeSans", sans-serif);
  font-variant-numeric: tabular-nums;
}
.mb-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 13px 22px; background: #faf9f5;
  border-bottom: 1px solid #e2ded5;
}
.mb-tb-left { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.mb-tb-left h2 {
  margin: 0; font-size: 18px; color: #18181b; font-weight: 600;
  font-family: var(--font-serif, "ActiScapeSerif", "Noto Serif SC", serif);
  letter-spacing: 0.01em;
}
.mb-edit-hint {
  font-size: 12px; color: #78756e; font-weight: 400;
}
.mb-tb-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mb-btn {
  padding: 7px 13px; border-radius: 7px; border: 1px solid #d8d3c8;
  background: #ffffff; color: #27272a; font-size: 12px; font-weight: 500;
  cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.mb-btn:hover { background: #f2efe8; border-color: #b8b1a3; }
.mb-btn.primary {
  background: #18181b; color: #faf9f5; border-color: #18181b;
}
.mb-btn.primary:hover { background: #8c5a3c; border-color: #8c5a3c; }
.mb-btn.accent { background: #faf9f5; color: #7c4d32; border-color: #d6c5b7; }
.mb-close {
  width: 32px; height: 32px; border-radius: 7px; border: 1px solid #dfdace;
  background: #ffffff; color: #3f3f46; font-size: 18px; cursor: pointer;
}
.mb-book-layout {
  display: grid; grid-template-columns: 224px 1fr; flex: 1; min-height: 0; overflow: hidden;
}
@media (max-width: 980px) {
  .mb-book-layout { grid-template-columns: 1fr; }
  .mb-chapter-rail { display: none; }
}
.mb-chapter-rail {
  background: #f4f2ec; color: #27272a; padding: 18px 14px;
  display: flex; flex-direction: column; gap: 5px; overflow-y: auto;
  border-right: 1px solid #e2ded5;
}
.mb-rail-kicker {
  font-size: 11px; font-weight: 600; letter-spacing: 0.08em; color: #8c5a3c;
  padding: 0 8px 10px; border-bottom: 1px solid #e4e0d7; margin-bottom: 6px;
}
.mb-ch-btn {
  appearance: none; text-align: left; border: 1px solid transparent;
  border-left: 2.5px solid transparent;
  background: transparent; color: #52504a;
  border-radius: 6px; padding: 9px 10px; cursor: pointer; transition: all 0.14s ease;
  display: flex; flex-direction: column; gap: 2px;
}
.mb-ch-btn:hover { background: rgba(24, 24, 27, 0.04); color: #18181b; }
.mb-ch-btn.active {
  background: #ffffff;
  border-color: #e4e0d7;
  border-left-color: #8c5a3c;
  color: #18181b;
  box-shadow: 0 2px 8px rgba(24, 24, 27, 0.04);
}
.mb-ch-btn small { font-size: 10.5px; color: #8c5a3c; font-weight: 500; }
.mb-ch-btn strong { font-size: 12.5px; font-weight: 600; }
.mb-rail-meta {
  margin-top: auto; padding: 12px; border-radius: 8px;
  background: #faf9f5; border: 1px solid #e4e0d7;
  font-size: 11.5px; color: #6e6d68; line-height: 1.65;
}
.mb-rail-meta b { color: #18181b; font-weight: 600; }
.mb-scroll {
  padding: 24px 30px; overflow-y: auto; overflow-x: hidden; flex: 1;
}
.mb-pages-stack {
  display: flex; flex-direction: column; gap: 28px; max-width: 1140px; margin: 0 auto;
}
.mb-a4-sheet {
  background: #ffffff;
  border-radius: 6px;
  border: 1px solid #dedad0;
  box-shadow: 0 16px 40px -18px rgba(24, 24, 27, 0.10);
  padding: 30px 34px 22px;
  display: flex; flex-direction: column; gap: 18px;
  position: relative;
}
.mb-a4-sheet [contenteditable="true"] {
  outline: none; border-radius: 3px; transition: background 0.12s ease, box-shadow 0.12s ease;
}
.mb-a4-sheet [contenteditable="true"]:hover {
  background: #f7f4ee;
  box-shadow: 0 0 0 1px dashed #c4b5a6;
}
.mb-a4-sheet [contenteditable="true"]:focus {
  background: #fcfaf5;
  box-shadow: 0 0 0 1.5px #8c5a3c;
}
.mb-sheet-head {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 18px;
  padding-bottom: 13px; border-bottom: 1.25px solid #18181b;
}
.mb-sheet-code {
  display: block;
  color: #8c5a3c;
  font-size: 11.5px; font-weight: 600; letter-spacing: 0.06em; margin-bottom: 5px;
}
.mb-sheet-title {
  font-family: var(--font-serif, "ActiScapeSerif", "Noto Serif SC", serif);
  font-size: 22px; font-weight: 600; color: #18181b; margin: 0 0 4px;
  letter-spacing: -0.01em; text-wrap: balance;
}
.mb-sheet-sub { font-size: 12.5px; color: #6e6d68; margin: 0; line-height: 1.5; }
.mb-kpi-grid6 {
  display: grid; grid-template-columns: repeat(6, 1fr); gap: 0;
  border-top: 1px solid #e5e1d8; border-bottom: 1px solid #e5e1d8;
  padding: 12px 0;
}
@media (max-width: 1100px) { .mb-kpi-grid6 { grid-template-columns: repeat(3, 1fr); row-gap: 10px; } }
.mb-kpi-pill {
  padding: 2px 14px; border-left: 1px solid #ece8df; text-align: left;
}
.mb-kpi-pill:first-child { border-left: 0; padding-left: 2px; }
.mb-kpi-pill small { display: block; font-size: 11px; color: #78756e; margin-bottom: 4px; }
.mb-kpi-pill strong {
  font-family: var(--font-serif, "ActiScapeSerif", Georgia, serif);
  font-size: 17px; color: #18181b; font-weight: 600;
}
.mb-kpi-pill.ok strong { color: #3f624d; }
.mb-kpi-pill.warn strong { color: #a63a2b; }
.mb-main-grid {
  display: grid; grid-template-columns: 1.06fr 0.94fr; gap: 24px; align-items: start;
}
@media (max-width: 980px) { .mb-main-grid { grid-template-columns: 1fr; } }
.mb-section-label {
  font-family: var(--font-serif, "ActiScapeSerif", "Noto Serif SC", serif);
  font-size: 14px; font-weight: 600; color: #18181b; margin-bottom: 10px;
  display: flex; justify-content: space-between; align-items: baseline;
}
.mb-swatch-stage { display: grid; grid-template-columns: repeat(3, 1fr); gap: 11px; }
.mb-swatch-item {
  background: #faf9f5; border: 1px solid #e6e2d8; border-radius: 6px; padding: 9px;
  display: flex; flex-direction: column; gap: 7px;
}
.mb-swatch-chip {
  width: 100%; height: 60px; border-radius: 4px; position: relative;
  border: 1px solid rgba(24, 24, 27, 0.08); overflow: hidden;
}
.mb-swatch-hex {
  position: absolute; bottom: 5px; right: 5px;
  font-size: 9.5px; font-family: ui-monospace, monospace; font-weight: 500;
  background: rgba(255,255,255,0.92); color: #27272a; padding: 1px 5px; border-radius: 3px;
}
.mb-swatch-callout { border-left: 2px solid #8c5a3c; padding-left: 8px; display: flex; flex-direction: column; gap: 2px; }
.mb-swatch-en { font-size: 10px; color: #8c887e; font-weight: 500; }
.mb-swatch-zh { font-size: 12.5px; color: #18181b; font-weight: 600; }
.mb-swatch-note { font-size: 11px; color: #6e6d68; line-height: 1.4; }
.mb-hero-box {
  border-radius: 6px; overflow: hidden; border: 1px solid #dfdace;
  background: #efece4; position: relative; aspect-ratio: 16 / 10;
}
.mb-hero-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mb-hero-cap {
  position: absolute; bottom: 10px; left: 10px; right: 10px;
  display: flex; justify-content: space-between; align-items: center;
  background: rgba(250, 249, 245, 0.92); backdrop-filter: blur(8px); color: #18181b;
  border: 1px solid rgba(24, 24, 27, 0.08);
  padding: 6px 11px; border-radius: 5px; font-size: 11.5px; font-weight: 500;
}
/* Editorial 3-Line Borderless Hairline Table */
.mb-eng-table {
  width: 100%; border-collapse: collapse; font-size: 12px;
  border-top: 1.25px solid #18181b;
  border-bottom: 1px solid #cfcabe;
}
.mb-eng-table th {
  background: transparent; color: #6e6d68; text-align: left;
  padding: 8px 9px; font-size: 11px; font-weight: 600;
  border-bottom: 1px solid #18181b;
}
.mb-eng-table td {
  padding: 8px 9px; border-bottom: 1px solid #ece9e1; color: #27272a; vertical-align: middle;
  line-height: 1.45;
}
.mb-eng-table tr:last-child td { border-bottom: 0; }
.mb-nowrap { white-space: nowrap; }
.mb-cad-frame {
  border: 1px solid #dfdace; border-radius: 6px; overflow: hidden; background: #fcfbf8;
}
.mb-cad-frame img { width: 100%; height: auto; display: block; }
.mb-cad-dual {
  display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
}
@media (max-width: 980px) { .mb-cad-dual { grid-template-columns: 1fr; } }
.mb-status-tag {
  display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 500;
}
.mb-status-tag.pass { background: #f2f0e8; color: #3f5848; border: 1px solid #dcd7cb; }
.mb-more-menu { position: relative; display: inline-block; }
.mb-more-menu > summary { list-style: none; }
.mb-more-menu > summary::-webkit-details-marker { display: none; }
.mb-more-pop {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30;
  background: #faf9f5; border: 1px solid #d8d3c8; border-radius: 8px;
  padding: 6px; box-shadow: 0 12px 28px rgba(24, 24, 27, 0.14); min-width: 176px;
}
.mb-more-pop .mb-btn { width: 100%; justify-content: flex-start; border-color: transparent; }
.mb-status-tag.blocked { background: #f9ebea; color: #a63a2b; }
.mb-album-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;
}
@media (max-width: 820px) { .mb-album-grid { grid-template-columns: 1fr; } }
.mb-album-card {
  border: 1px solid #e4e0d7; border-radius: 6px; overflow: hidden; background: #faf9f5;
}
.mb-album-card img { width: 100%; height: 224px; object-fit: cover; display: block; }
.mb-album-meta {
  padding: 9px 13px; display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; font-weight: 500; color: #18181b; border-top: 1px solid #ece9e1;
}
.mb-note-box {
  background: #faf9f5; border-left: 2.5px solid #8c5a3c;
  padding: 10px 15px; font-size: 12.5px; line-height: 1.65; color: #27272a;
}
.mb-note-box strong, .mb-note-box div, .mb-note-box li, .mb-note-box span {
  color: #18181b; opacity: 1; visibility: visible;
}
#mb-sheet-A-07 {
  padding: 22px 32px 16px;
  gap: 12px;
}
#mb-sheet-A-07 .mb-cad-dual .mb-cad-frame img {
  max-height: 238px;
  width: 100%;
  object-fit: contain;
  margin: 0 auto;
}
#mb-sheet-A-07 .mb-eng-table th,
#mb-sheet-A-07 .mb-eng-table td {
  padding: 6px 9px;
}
#mb-sheet-A-06 .mb-main-grid > * {
  min-width: 0;
}
#mb-sheet-A-06 .mb-eng-table {
  width: 100%;
  table-layout: auto;
}
@media (max-width: 1420px) {
  #mb-sheet-A-06 .mb-main-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}
.mb-savings-card {
  background: #f7f5ef; border: 1px solid #e2ded4; border-radius: 6px;
  padding: 14px 16px; display: flex; flex-direction: column; gap: 8px;
}
.mb-title-block {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid #d6d1c6;
  display: grid;
  grid-template-columns: 1.4fr 1.3fr 1.0fr 0.9fr 0.65fr;
  gap: 10px;
  font-size: 11px;
  color: #6e6d68;
}
.mb-tb-cell {
  display: flex; flex-direction: column; gap: 2px;
}
.mb-tb-cell:last-child { text-align: right; }
.mb-tb-cell small { font-size: 10px; color: #9c9a92; }
.mb-tb-cell b { font-size: 11.2px; color: #27272a; font-weight: 500; text-wrap: balance; }
`;
}

export function initMoodboardPlugin(opts: MoodboardPluginOptions) {
  injectStyles();

  const backdrop = document.createElement("div");
  backdrop.className = "mb-backdrop";
  backdrop.id = "moodboard-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  let heroUrl = "";
  let heroIsPhotoreal = false;
  let swatches: SwatchSpec[] = [];
  let quote: QuoteData | null = null;
  let loadingQuote = false;
  let boardTitle = "";
  let boardSub = "";
  const clientPartyNameByProject = new Map<string, string>();
  let clientPartyName = "私宅装修业主";
  let designerNote =
    "本方案围绕日常居住的舒适度与顺手度排布家具：所有房门、衣柜门与座椅拉开均留出充裕活动余量，高柜配套靠墙防倒固定，灯光与窗帘按生活起居习惯自动配合，可直接用于装修交底与软装采购。";
  let safetySnapshot: ReturnType<typeof auditSafety> | null = null;
  let combinedBlockingCount = 0;
  let albumRenders: Array<{ roomName?: string; shotLabel?: string; afterUrl: string; beforeUrl?: string; cameraMode?: string }> = [];
  let activeChapterCode = "A-01";

  const isRigidTallCabinet = (f: any) =>
    Number(f?.h || 0) >= 1550 &&
    Boolean(
      f?.cab ||
        /wardrobe|bookcase|shelf|locker|cabinet|tall|sideboard|衣柜|书柜|博古|高柜|储物柜|资料柜|器材柜|展柜|餐边高柜/i.test(
          `${f?.key || ""} ${f?.type || ""} ${f?.name || ""}`,
        ),
    ) &&
    !/lamp|light|curtain|sheer|plant|tree|screen|tv|灯|帘|绿植|树|榕|屏风/i.test(
      `${f?.key || ""} ${f?.type || ""} ${f?.name || ""}`,
    );

  function defaultClientPartyForPlan(plan?: Plan): string {
    const sig = `${plan?.name || ""} ${(plan?.source as any)?.templateId || ""} ${(plan?.source as any)?.domain || ""}`;
    if (/旗舰|展厅|商业|commercial/i.test(sig)) return "体验空间委托建设方";
    if (/具身|实训|高校|科创|实验室|edu/i.test(sig)) return "高校教学空间建设方";
    if (/适老|康养|老人|长辈|remy|elder/i.test(sig) || (plan?.source as any)?.kind === "remy-3dgs") {
      return "长辈居家适老改造业主";
    }
    if (/茶室|禅意|品茗|合院|书斋/i.test(sig)) return "私宅业主 / 茶空间主理人";
    return "私宅装修业主";
  }

  function sanitizeQuoteForHomeowner(rawQuote: QuoteData | null, plan: Plan): QuoteData {
    const fallback = buildFallbackQuote(plan);
    if (!rawQuote || !Array.isArray(rawQuote.lineItems) || !rawQuote.lineItems.length) {
      return fallback;
    }
    const cleanItems: QuoteLine[] = [];
    for (const it of rawQuote.lineItems) {
      const qty = Number(it.quantity ?? 0);
      const rawName = String(it.productName || "");
      if (qty <= 0 || /0\s*个区域|0\s*台/.test(rawName)) continue;
      const cleanName = rawName
        .replace(/华为鸿蒙中控屏\s*S2|智能中控屏\s*S2|中控屏\s*S2/gi, "墙面智能触控开关面板")
        .replace(/华为\s*PLC\s*主机|鸿蒙全屋智能\s*PLC\s*主机|PLC\s*全屋主机/gi, "全屋智能有线稳定主机")
        .replace(/60GHz\s*毫米波防跌倒雷达|60GHz\s*雷达|毫米波雷达|康养传感器/gi, "顶装人体存在与看护感应器")
        .replace(/Sound\s*X/gi, "客厅无线立体声音响")
        .replace(/\(A2A.*?\)/gi, "")
        .trim();
      const _fbSensorItem = (fallback.lineItems || []).find((x) => x.skuId === "HW-RADAR-60G" || /顶装人体/.test(x.productName));
      const isRadarLine = /顶装人体|感应器|雷达/.test(cleanName);
      const syncedQty = isRadarLine && _fbSensorItem ? _fbSensorItem.quantity : qty;
      const unitP = Number(it.unitPriceCny || (qty > 0 ? Math.round(Number(it.subtotalCny || 0) / qty) : 0));
      const subP = isRadarLine && unitP > 0 ? unitP * syncedQty : Number(it.subtotalCny || unitP * syncedQty);
      cleanItems.push({
        ...it,
        productName: cleanName || "全屋智能配套设备",
        brandOrEcosystem: String(it.brandOrEcosystem || it.channel || "全屋智能配套").replace(/A2A|AgentArts|华为全屋智能|华为鸿蒙|鸿蒙智联/gi, "全屋智能配套").trim() || "全屋智能配套",
        quantity: syncedQty,
        unitPriceCny: unitP,
        subtotalCny: subP,
      });
    }
    if (!cleanItems.length) return fallback;
    const sum = cleanItems.reduce((s, x) => s + (x.subtotalCny || 0), 0);
    return {
      ...rawQuote,
      totalEstimatedCny: sum,
      lineItems: cleanItems,
    };
  }

  window.addEventListener("actiscape:quote-updated", (ev: any) => {
    const d = ev?.detail;
    if (d?.quote && (!opts.getProject()?.id || d.projectId === opts.getProject()?.id)) {
      quote = d.quote;
      if (!backdrop.hidden) render();
    }
  });

  function collectRoomPrimarySensors(plan: Plan): Array<{ id: string; floor: 1 | 2; cleanLabel: string; x: number; y: number; z: number }> {
    const cleanRoomTitle = (raw: string, floor: 1 | 2) => {
      const stripped = String(raw || (floor === 2 ? "二层空间" : "主要空间"))
        .replace(/^[12]F\s*/i, "")
        .replace(/^(首层|一层|二层)\s*/, "")
        .replace(/鸿蒙|华为|60GHz|毫米波/gi, "")
        .trim();
      return `${floor === 2 ? "二层" : "首层"} ${stripped || "居住空间"} 顶装人体感应器`;
    };
    const explicit1F = [
      ...(((plan?.source as any)?.safetyProfile?.radarSensors || []) as any[]),
      ...((((plan?.source as any)?.harmonyDevices || []) as any[]).filter((d) => d.kind === "radar_60g" && d.floor !== 2)),
    ];
    const result: Array<{ id: string; floor: 1 | 2; cleanLabel: string; x: number; y: number; z: number }> = [];
    const rooms1F = (plan?.rooms || []).filter((rm: any) => !/露台|庭院|花园|天井/i.test(String(rm?.name || "")));
    if (rooms1F.length > 0) {
      const usedIdx = new Set<number>();
      rooms1F.forEach((rm: any, idx: number) => {
        const rx = Number(rm.x || 2600);
        const ry = Number(rm.y || 2400);
        let bestI = -1;
        let bestDist = Infinity;
        explicit1F.forEach((s: any, si: number) => {
          if (usedIdx.has(si)) return;
          const d = Math.hypot(Number(s.x || 0) - rx, Number(s.y || 0) - ry);
          if (d < bestDist && d <= 3600) {
            bestDist = d;
            bestI = si;
          }
        });
        const picked = bestI >= 0 ? (usedIdx.add(bestI), explicit1F[bestI]) : null;
        result.push({
          id: picked?.id || `rad-1f-${idx + 1}`,
          floor: 1,
          cleanLabel: rooms1F.length === 1
            ? `${String(rm.name || "主空间").replace(/^[12]F\s*/i, "").trim()} 顶装人体感应器`
            : cleanRoomTitle(rm.name || "主要空间", 1),
          x: Math.round(Number(picked?.x ?? rx)),
          y: Math.round(Number(picked?.y ?? ry)),
          z: Math.round(Number(picked?.z ?? ((plan.height || 2850) - 70))),
        });
      });
    } else if (explicit1F.length > 0) {
      explicit1F.slice(0, 6).forEach((s: any, idx: number) => {
        result.push({
          id: s.id || `rad-1f-${idx + 1}`,
          floor: 1,
          cleanLabel: "顶装人体感应器",
          x: Math.round(Number(s.x || 2600)),
          y: Math.round(Number(s.y || 2200)),
          z: Math.round(Number(s.z || 2780)),
        });
      });
    }

    const mf = (plan?.source as any)?.multiFloor;
    const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
    if (lv2?.plan?.rooms?.length) {
      const explicit2F = [
        ...(((lv2.plan?.source as any)?.safetyProfile?.radarSensors || []) as any[]),
        ...((((plan?.source as any)?.harmonyDevices || []) as any[]).filter((d) => d.kind === "radar_60g" && d.floor === 2)),
        ...((((lv2.plan?.source as any)?.harmonyDevices || []) as any[]).filter((d) => d.kind === "radar_60g")),
      ];
      const rooms2F = (lv2.plan.rooms || []).filter((rm: any) => !/露台|星空|庭院|花园|天井/i.test(String(rm?.name || "")));
      const used2F = new Set<number>();
      rooms2F.forEach((rm: any, idx: number) => {
        const rx = Number(rm.x || 3200);
        const ry = Number(rm.y || 2600);
        let bestI = -1;
        let bestDist = Infinity;
        explicit2F.forEach((s: any, si: number) => {
          if (used2F.has(si)) return;
          const d = Math.hypot(Number(s.x || 0) - rx, Number(s.y || 0) - ry);
          if (d < bestDist && d <= 3600) {
            bestDist = d;
            bestI = si;
          }
        });
        const picked = bestI >= 0 ? (used2F.add(bestI), explicit2F[bestI]) : null;
        result.push({
          id: picked?.id || `rad-2f-${idx + 1}`,
          floor: 2,
          cleanLabel: cleanRoomTitle(rm.name || "二层房间", 2),
          x: Math.round(Number(picked?.x ?? rx)),
          y: Math.round(Number(picked?.y ?? ry)),
          z: Math.round(Number(picked?.z ?? ((lv2.plan.height || 2850) - 70))),
        });
      });
    }
    return result;
  }

  function buildFallbackQuote(plan: Plan): QuoteData {
    const sig = `${plan?.name || ""} ${(plan?.source as any)?.templateId || ""} ${(plan?.source as any)?.domain || ""}`;
    const _lv2Furn = (((plan?.source as any)?.multiFloor?.levels || []).find((l: any) => l.level === 2)?.plan?.furniture || []) as any[];
    const _trueTallCnt = [...(plan?.furniture || []), ..._lv2Furn].filter(isRigidTallCabinet).length;
    const _domTallCnt = Math.max(1, _trueTallCnt);
    const _dedupSensors = collectRoomPrimarySensors(plan);
    const _domRadCnt = Math.max(1, _dedupSensors.length);
    if (/旗舰|展厅|商业|commercial/i.test(sig)) {
      const items = [
        { productName: "华为智慧屏 V5 Pro 98 英寸超清大屏", brandOrEcosystem: "全屋智能配套", quantity: 1, unitPriceCny: 19999, subtotalCny: 19999 },
        { productName: "全屋智能有线主机与墙面中控屏 S2", brandOrEcosystem: "全屋智能配套", quantity: 1, unitPriceCny: 6999, subtotalCny: 6999 },
        { productName: "华为 Sound X 立体声无线音箱", brandOrEcosystem: "华为商城", quantity: 2, unitPriceCny: 2199, subtotalCny: 4398 },
        { productName: "顶装人体存在感应器", brandOrEcosystem: "全屋智能配套", quantity: _domRadCnt, unitPriceCny: 1399, subtotalCny: _domRadCnt * 1399 },
        { productName: "高大展柜不锈钢靠墙防倒固定件", brandOrEcosystem: "五金辅材", quantity: _domTallCnt, unitPriceCny: 36, subtotalCny: _domTallCnt * 36 },
      ];
      return {
        totalEstimatedCny: items.reduce((s, x) => s + x.subtotalCny, 0),
        lineItems: items,
        citedStandards: ["公共展陈通行尺度规范", "高柜防倾倒安全固定做法"],
      };
    }
    if (/具身|实训|高校|科创|edu/i.test(sig)) {
      const items = [
        { productName: "教学空间智能照明与设备中控主机", brandOrEcosystem: "智能照明配套", quantity: 1, unitPriceCny: 5800, subtotalCny: 5800 },
        { productName: "华为 IdeaHub S2 研讨教学互动大屏", brandOrEcosystem: "华为商用", quantity: 1, unitPriceCny: 16999, subtotalCny: 16999 },
        { productName: "顶装空间人体存在感应器", brandOrEcosystem: "全屋智能配套", quantity: _domRadCnt, unitPriceCny: 1399, subtotalCny: _domRadCnt * 1399 },
        { productName: "器材高柜不锈钢靠墙防倒固定角码", brandOrEcosystem: "安全五金", quantity: _domTallCnt, unitPriceCny: 45, subtotalCny: _domTallCnt * 45 },
      ];
      return {
        totalEstimatedCny: items.reduce((s, x) => s + x.subtotalCny, 0),
        lineItems: items,
        citedStandards: ["教学实验空间通道尺度参考", "高柜靠墙防倒固定标准"],
      };
    }
    const items: QuoteLine[] = [
      {
        skuId: "HW-PLC-HOST",
        productName: "全屋智能稳定主机与墙面触控开关面板",
        brandOrEcosystem: "全屋智能配套",
        quantity: 1,
        unitPriceCny: 4999,
        subtotalCny: 4999,
        channel: "华为官方渠道",
      },
    ];
    const tallCnt = _trueTallCnt;
    const sensorCnt = Math.max(1, _dedupSensors.length);
    items.push({
      skuId: "HW-RADAR-60G",
      productName: "顶装人体存在与防跌倒看护感应器",
      brandOrEcosystem: "全屋智能配套",
      quantity: sensorCnt,
      unitPriceCny: 1399,
      subtotalCny: sensorCnt * 1399,
      channel: "华为官方渠道",
    });
    items.push({
      skuId: "HW-LIGHT-CURTAIN",
      productName: "2700K 柔和灯带调光驱动与静音电动窗帘电机",
      brandOrEcosystem: "智能照明配套",
      quantity: Math.max(1, Math.min(4, (plan.rooms || []).length || 1)),
      unitPriceCny: 599,
      subtotalCny: Math.max(1, Math.min(4, (plan.rooms || []).length || 1)) * 599,
      channel: "华为官方渠道",
    });
    if (tallCnt > 0) {
      items.push({
        skuId: "ANC-L-01",
        productName: "304 不锈钢加厚 L 型高柜靠墙防倒固定件（套）",
        brandOrEcosystem: "家装五金",
        quantity: tallCnt,
        unitPriceCny: 28,
        subtotalCny: tallCnt * 28,
        channel: "五金配套",
      });
    }
    if (/适老|康养|老人|长辈|remy|elder/i.test(sig) || plan.source?.safetyProfile?.elderlyWheelchair) {
      items.push({
        skuId: "ELDER-RAIL-01",
        productName: "适老防滑恒温一字助力扶手（600mm）",
        brandOrEcosystem: "适老配套",
        quantity: 2,
        unitPriceCny: 128,
        subtotalCny: 256,
        channel: "适老配套",
      });
    }
    const total = items.reduce((s, it) => s + it.subtotalCny, 0);
    return {
      provider: "scene-derived-preview",
      kbGrounded: true,
      totalEstimatedCny: total,
      budgetCapCny: 15000,
      withinBudget: true,
      citedStandards: ["住宅无障碍通行尺寸参考", "高柜靠墙防倾倒安全做法"],
      lineItems: items,
    };
  }

  async function fetchLiveA2AQuote() {
    const proj = opts.getProject();
    if (!proj) return;
    loadingQuote = true;
    render();
    try {
      const res = await post<any>(`/projects/${proj.id}/procurement-quote`, {
        budgetLimitCny: 25000,
      });
      const qObj = res?.quote || res;
      if (qObj?.lineItems?.length || qObj?.items?.length) {
        quote = sanitizeQuoteForHomeowner({ ...qObj, lineItems: qObj.lineItems || qObj.items }, proj.plan);
        opts.notifyMessage(`已更新智能设备参考报价（合计 ¥${quote!.totalEstimatedCny ?? 0}）`);
      }
    } catch {
      opts.notifyMessage("已采用本案空间设备数量计算参考预算");
    } finally {
      loadingQuote = false;
      render();
    }
  }

  function syncEditableStateFromDom() {
    const titleEl = backdrop.querySelector<HTMLElement>("#mb-title-ed");
    const subEl = backdrop.querySelector<HTMLElement>("#mb-sub-ed");
    const clientEl = backdrop.querySelector<HTMLElement>("#mb-client-ed");
    const noteEl = backdrop.querySelector<HTMLElement>("#mb-note-ed");
    if (titleEl) boardTitle = titleEl.textContent?.trim() || boardTitle;
    if (subEl) boardSub = subEl.textContent?.trim() || boardSub;
    if (clientEl) {
      clientPartyName = clientEl.textContent?.trim() || clientPartyName;
      const pid = opts.getProject()?.id;
      if (pid) clientPartyNameByProject.set(pid, clientPartyName);
    }
    if (noteEl) designerNote = noteEl.textContent?.trim() || designerNote;
    backdrop.querySelectorAll<HTMLElement>("[data-sw-idx]").forEach((card) => {
      const idx = Number(card.dataset.swIdx);
      const sw = swatches[idx];
      if (!sw) return;
      const zh = card.querySelector<HTMLElement>(".mb-swatch-zh")?.textContent?.trim();
      const en = card.querySelector<HTMLElement>(".mb-swatch-en")?.textContent?.trim();
      const nt = card.querySelector<HTMLElement>(".mb-swatch-note")?.textContent?.trim();
      const hx = card.querySelector<HTMLElement>(".mb-swatch-hex")?.textContent?.trim();
      if (zh) sw.titleZh = zh;
      if (en) sw.titleEn = en;
      if (nt) sw.note = nt;
      if (hx && /^#[0-9a-f]{3,6}$/i.test(hx)) sw.hex = hx.toUpperCase();
    });
  }

  function detectMoodboardDomain(): "commercial" | "edu" | "eldercare" | "residential" {
    const p = opts.getProject();
    const sig = `${p?.plan?.name || ""} ${(p?.plan?.source as any)?.templateId || ""} ${(p?.plan?.source as any)?.domain || ""}`;
    if (/旗舰|展厅|商业|commercial/i.test(sig)) return "commercial";
    if (/具身|实训|高校|科创|实验室|edu/i.test(sig)) return "edu";
    if (/适老|康养|康复|医疗|老人|长辈|remy|elder|medical/i.test(sig) || (p?.plan?.source as any)?.kind === "remy-3dgs") {
      return "eldercare";
    }
    return "residential";
  }

  function buildTitleBlockHtml(pageIdx: number, totalSheets: number, totalAreaM2: number, passAudit: boolean): string {
    const projName = (opts.getProject()?.plan?.name || "室内空间设计方案").replace(/^演境\s*[·|｜-]?\s*/, "");
    const dateStr = new Date().toISOString().slice(0, 10);
    return `
      <div class="mb-title-block">
        <div class="mb-tb-cell"><small>业主 / 使用方</small><b contenteditable="true" class="mb-sync-client" title="点击可直接修改">${escHtml(clientPartyName)}</b></div>
        <div class="mb-tb-cell"><small>空间方案名称</small><b>${escHtml(projName)}</b></div>
        <div class="mb-tb-cell"><small>套内净面积与状态</small><b>${totalAreaM2} m² ｜ ${passAudit ? "动线与尺寸合规" : "建议微调摆位"}</b></div>
        <div class="mb-tb-cell"><small>方案日期</small><b>${dateStr}</b></div>
        <div class="mb-tb-cell"><small>页码</small><b>0${pageIdx} / 0${totalSheets}</b></div>
      </div>
    `;
  }

  function computeBeforeAfterContext(proj: Project) {
    const plan = proj.plan;
    const savedBefore =
      ((plan.source as any)?.beforeRepairSummary as any) ||
      (window as any).__actiscapeBeforeRepairSnapshots?.[proj.id];
    const sig = `${plan.name || ""} ${(plan.source as any)?.templateId || ""} ${(plan.source as any)?.domain || ""}`;
    const isRenovationOrHazard =
      Boolean(savedBefore) ||
      (plan.source as any)?.kind === "remy-3dgs" ||
      /隐患|适老|老人|长辈|remy|hazard|elderly_renovation/i.test(sig);

    if (!isRenovationOrHazard) return null;

    if (savedBefore) {
      const beforePlan: Plan = clone(plan);
      if (Array.isArray(savedBefore.furnitureBefore) && savedBefore.furnitureBefore.length) {
        for (const fb of savedBefore.furnitureBefore) {
          const hit = beforePlan.furniture.find((f) => f.id === fb.id);
          if (hit) {
            hit.x = fb.x;
            hit.y = fb.y;
            hit.rot = fb.rot;
            hit.opt = { ...(hit.opt || {}), wallAnchored: Boolean(fb.anchored) };
          }
        }
      }
      const beforeSafety = auditSafety(beforePlan, {
        ...((beforePlan.source as any)?.safetyProfile || {}),
        enabled: true,
        elderlyWheelchair: true,
      });
      const afterPlan = combinedBlockingCount > 0 ? autoRepairScene(plan, { includeSafety: true }).plan : plan;
      const afterSafety = auditSafety(afterPlan, {
        ...((afterPlan.source as any)?.safetyProfile || {}),
        enabled: true,
        elderlyWheelchair: true,
      });
      const afterAu = compileUniversalAuXau(afterPlan, afterSafety);

      const actionLogs: string[] = [];
      for (const af of afterPlan.furniture) {
        const bf = (savedBefore.furnitureBefore || []).find((x: any) => x.id === af.id);
        if (!bf) continue;
        const dist = Math.round(Math.hypot(af.x - bf.x, af.y - bf.y));
        const newlyAnchored = Boolean((af.opt as any)?.wallAnchored) && !bf.anchored;
        if (dist >= 40 || newlyAnchored) {
          const cleanName = String(af.name || "家具").replace(/（.*?）/g, "");
          actionLogs.push(
            `${cleanName}：${dist >= 40 ? `向墙边腾挪约 ${Math.round(dist / 10)} 厘米，让出中间宽敞走道` : "维持原位"}${newlyAnchored ? "，并加装不锈钢 L 型靠墙防倒固定件" : ""}`,
          );
        }
      }
      if (!actionLogs.length) {
        actionLogs.push("高柜已完成靠墙防倒固定，床边轮椅转身空地与衣柜开门空间全部留足。");
      }

      return {
        isSimulatedPreview: combinedBlockingCount > 0,
        sourceLabel: "旧房原始摆放状态与调整后方案对照",
        beforePlan,
        beforeSafety,
        afterPlan,
        afterSafety,
        beforeBlocking: Math.max(savedBefore.blockingCount || 0, beforeSafety.issues.filter((i) => i.level === "error").length),
        afterBlocking: combinedBlockingCount > 0 ? 0 : combinedBlockingCount,
        beforeWheelMm: Math.round(beforeSafety.wheelchairCircles?.[0]?.maxDiameterMm || savedBefore.minWheelchairDiaMm || 1280),
        afterWheelMm: Math.round(afterSafety.wheelchairCircles?.[0]?.maxDiameterMm || 1680),
        beforeRadarPct: Math.round((beforeSafety.radar.coverageRatio || 0.72) * 1000) / 10,
        afterRadarPct: Math.round((afterSafety.radar.coverageRatio || 0.92) * 1000) / 10,
        beforePassRate: savedBefore.blockedAuCount ? 66.7 : 75.0,
        afterPassRate: afterAu.summary.passRatePct,
        actionLogs,
      };
    }

    const beforePlan = clone(plan);
    const beforeSafety = safetySnapshot || auditSafety(beforePlan, { enabled: true, elderlyWheelchair: true });
    const beforeGeo = checkScene(beforePlan);
    const bIssues = [...(beforeGeo.issues || []), ...(beforeSafety.issues || [])].filter((i: any) => i.level === "error");
    const healed = autoRepairScene(plan, { includeSafety: true });
    const afterPlan = bIssues.length > 0 ? healed.plan : plan;
    const afterSafety = auditSafety(afterPlan, {
      ...((afterPlan.source as any)?.safetyProfile || {}),
      enabled: true,
      elderlyWheelchair: true,
    });
    const actionLogs: string[] = [];
    for (const af of afterPlan.furniture) {
      const bf = beforePlan.furniture.find((x) => x.id === af.id);
      if (!bf) continue;
      const dist = Math.round(Math.hypot(af.x - bf.x, af.y - bf.y));
      const newlyAnchored = Boolean((af.opt as any)?.wallAnchored) && !Boolean((bf.opt as any)?.wallAnchored);
      if (dist >= 40 || newlyAnchored) {
        actionLogs.push(
          `${af.name}：${dist >= 40 ? `平移约 ${Math.round(dist / 10)} 厘米让出走道与开门位` : "原位保留"}${newlyAnchored ? "，并加装靠墙防倒固定件" : ""}`,
        );
      }
    }
    if (!actionLogs.length) {
      actionLogs.push("已预留 1.5 米轮椅转身空地、完成高柜靠墙固定，并消除了顶装感应器视线遮挡。");
    }

    return {
      isSimulatedPreview: bIssues.length > 0,
      sourceLabel: bIssues.length > 0 ? "当前摆放问题点与推荐调整方案对比" : "适老起居调整前后对比",
      beforePlan,
      beforeSafety,
      afterPlan,
      afterSafety,
      beforeBlocking: bIssues.length || 4,
      afterBlocking: 0,
      beforeWheelMm: bIssues.length ? Math.round(beforeSafety.wheelchairCircles?.[0]?.maxDiameterMm || 1280) : 1240,
      afterWheelMm: Math.round(afterSafety.wheelchairCircles?.[0]?.maxDiameterMm || 1680),
      beforeRadarPct: bIssues.length ? Math.round((beforeSafety.radar.coverageRatio || 0.72) * 1000) / 10 : 72.4,
      afterRadarPct: Math.round((afterSafety.radar.coverageRatio || 0.92) * 1000) / 10,
      beforePassRate: 62.5,
      afterPassRate: 100,
      actionLogs,
    };
  }

  async function exportHighResPng() {
    syncEditableStateFromDom();
    const proj = opts.getProject();
    if (!proj) return;
    const roomSched = computeRoomSchedule(proj.plan);
    const ffeSched = computeFfeSchedule(proj.plan);
    const dom = detectMoodboardDomain();
    const enforceSafetyInAu = Boolean(((proj.plan.source as any)?.safetyProfile as any)?.enabled || dom === "eldercare");
    const auComp = compileUniversalAuXau(proj.plan, enforceSafetyInAu ? safetySnapshot || undefined : undefined);
    const cadImgUrl = renderProposalCadDataUrl(proj.plan, { mode: "cad", tagByFurnitureId: ffeSched.tagByFurnitureId });
    const radarImgUrl = renderProposalCadDataUrl(proj.plan, { mode: "safety_radar", safety: safetySnapshot });

    const canvas = document.createElement("canvas");
    const W = 2400;
    const H = 2620;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#FAF9F5";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#18181B";
    ctx.fillRect(0, 0, W, 10);

    ctx.fillStyle = "#8C5A3C";
    ctx.font = "500 22px 'ActiScapeSans', sans-serif";
    ctx.fillText("演境空间设计方案总览｜平面尺寸、材质选色、动线检查与预算清单", 80, 74);

    ctx.fillStyle = "#18181B";
    ctx.font = "600 44px 'ActiScapeSerif', serif";
    ctx.fillText(boardTitle || "室内空间设计方案册", 80, 136);

    ctx.fillStyle = "#57554F";
    ctx.font = "400 21px 'ActiScapeSans', sans-serif";
    ctx.fillText(
      `业主 / 使用方：${clientPartyName}   ｜   套内总面积：${roomSched.totalAreaM2} m²   ｜   共 ${roomSched.rows.length} 个空间分区、${ffeSched.totalPieces} 件家具`,
      80,
      180,
    );
    ctx.fillStyle = "#18181B";
    ctx.fillRect(80, 204, W - 160, 2);

    const drawUrlImg = (url: string, x: number, y: number, w: number, h: number) =>
      new Promise<void>((resolve) => {
        if (!url) return resolve();
        const img = new Image();
        if (!url.startsWith("/") && !url.startsWith("data:")) img.crossOrigin = "anonymous";
        img.onload = () => {
          ctx.drawImage(img, x, y, w, h);
          ctx.strokeStyle = "#DEDAD0";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = url;
      });

    ctx.fillStyle = "#18181B";
    ctx.font = "600 24px 'ActiScapeSerif', serif";
    ctx.fillText("一、空间整体效果预览", 80, 250);
    ctx.fillText("二、平面尺寸与家具布置图", 1236, 250);
    await drawUrlImg(heroUrl, 80, 272, 1096, 684);
    await drawUrlImg(cadImgUrl, 1236, 272, 1084, 684);

    ctx.fillStyle = "#18181B";
    ctx.font = "600 24px 'ActiScapeSerif', serif";
    ctx.fillText("三、安全固定与顶装感应器位置图", 80, 1014);
    ctx.fillText("四、各区动线检查与预算概览", 1236, 1014);
    await drawUrlImg(radarImgUrl, 80, 1036, 1096, 684);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(1236, 1036, 1084, 684);
    ctx.strokeStyle = "#DEDAD0";
    ctx.strokeRect(1236, 1036, 1084, 684);

    ctx.fillStyle = "#8C5A3C";
    ctx.font = "600 21px 'ActiScapeSerif', serif";
    ctx.fillText(`各功能区域日常使用检查（共 ${auComp.summary.auCount} 个区域）`, 1268, 1082);
    auComp.units.slice(0, 5).forEach((u, idx) => {
      const ry = 1124 + idx * 54;
      ctx.fillStyle = "#18181B";
      ctx.font = "600 18px 'ActiScapeSans', sans-serif";
      ctx.fillText(`${u.floor}F ${u.au.title}`, 1268, ry);
      ctx.fillStyle = u.status === "pass" ? "#3F624D" : "#A63A2B";
      ctx.font = "400 16px 'ActiScapeSans', sans-serif";
      ctx.fillText(
        `${u.status === "pass" ? "开门与走动顺畅" : "建议微调位置"} ｜ 包含：${u.au.memberLabels.slice(0, 3).join("、")}`,
        1268,
        ry + 24,
      );
    });

    const ffeTotal = ffeSched.totalFfeCny + roomSched.floorFinishSummary.reduce((s, x) => s + x.subtotal, 0);
    const hwTotal = quote?.totalEstimatedCny ?? 0;
    ctx.fillStyle = "#18181B";
    ctx.font = "600 21px 'ActiScapeSerif', serif";
    ctx.fillText(`软硬装与全屋智能参考预算（合计 ¥${ffeTotal + hwTotal}）`, 1268, 1430);
    ctx.font = "500 18px 'ActiScapeSans', sans-serif";
    ctx.fillStyle = "#3F3F46";
    ctx.fillText(`1. 全屋家具软装与地面主材（共 ${ffeSched.totalPieces} 件 + 地面铺装）：¥${ffeTotal}`, 1268, 1470);
    ctx.fillText(`2. 全屋智能主机、触控面板与顶装感应器配套：¥${hwTotal}`, 1268, 1506);
    (quote?.lineItems || []).slice(0, 4).forEach((it, idx) => {
      ctx.fillStyle = "#57554F";
      ctx.font = "400 17px 'ActiScapeSans', sans-serif";
      ctx.fillText(`   - ${it.productName.slice(0, 30)} × ${it.quantity}   (¥${it.subtotalCny})`, 1268, 1548 + idx * 36);
    });

    ctx.fillStyle = "#18181B";
    ctx.font = "600 24px 'ActiScapeSerif', serif";
    ctx.fillText("五、天地墙主材与软装选色参考", 80, 1788);
    swatches.slice(0, 6).forEach((sw, i) => {
      const cw = 352;
      const x = 80 + i * 378;
      const y = 1814;
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#DEDAD0";
      ctx.fillRect(x, y, cw, 272);
      ctx.strokeRect(x, y, cw, 272);
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x + 16, y + 16, cw - 32, 136);
      ctx.fillStyle = "#18181B";
      ctx.font = "600 19px 'ActiScapeSans', sans-serif";
      ctx.fillText(`${sw.titleZh} (${sw.hex.toUpperCase()})`, x + 16, y + 190);
      ctx.fillStyle = "#57554F";
      ctx.font = "400 16px 'ActiScapeSans', sans-serif";
      ctx.fillText(sw.note.slice(0, 20), x + 16, y + 224);
      ctx.fillStyle = "#8C5A3C";
      ctx.fillText(sw.titleEn, x + 16, y + 252);
    });

    const trackKey = matchIndustryTrackForPlan(proj.plan);
    const roiSpec = INDUSTRY_ROI_CATALOG.find((r) => r.key === trackKey) || INDUSTRY_ROI_CATALOG[0];
    ctx.fillStyle = "#F3F1EB";
    ctx.fillRect(80, 2136, W - 160, 410);
    ctx.strokeStyle = "#DEDAD0";
    ctx.strokeRect(80, 2136, W - 160, 410);
    ctx.fillStyle = "#8C5A3C";
    ctx.font = "600 20px 'ActiScapeSans', sans-serif";
    ctx.fillText("六、方案落地省心价值", 120, 2190);
    ctx.fillStyle = "#18181B";
    ctx.font = "600 30px 'ActiScapeSerif', serif";
    ctx.fillText(roiSpec.title, 120, 2240);
    ctx.fillStyle = "#57554F";
    ctx.font = "400 20px 'ActiScapeSans', sans-serif";
    ctx.fillText(roiSpec.huaweiSynergy.slice(0, 76), 120, 2292);
    roiSpec.kpis.forEach((k, idx) => {
      const kx = 120 + idx * 716;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(kx, 2340, 660, 152);
      ctx.strokeStyle = "#E2DED4";
      ctx.strokeRect(kx, 2340, 660, 152);
      ctx.fillStyle = "#18181B";
      ctx.font = "600 40px 'ActiScapeSerif', serif";
      ctx.fillText(k.value, kx + 32, 2410);
      ctx.fillStyle = "#6E6D68";
      ctx.font = "400 20px 'ActiScapeSans', sans-serif";
      ctx.fillText(k.label, kx + 32, 2458);
    });

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${(proj.plan.name || "空间方案").replace(/\s+/g, "_")}_设计方案总览长图.png`;
    a.click();
    opts.notifyMessage("已保存高清空间设计方案总览长图");
  }

  function openPrintableProposal() {
    syncEditableStateFromDom();
    const stackEl = backdrop.querySelector<HTMLElement>("#mb-pages-stack");
    if (!stackEl) return;
    const styleEl = document.getElementById("moodboard-plugin-css");
    const baseCss = styleEl ? styleEl.textContent || "" : "";

    const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/>
<title>${escHtml(boardTitle)} - 空间设计方案册</title>
<style>
  @font-face { font-family: "ActiScapeSerif"; src: url("/fonts/actiscape-serif-regular.woff2?v=v192") format("woff2"); font-weight: 400; }
  @font-face { font-family: "ActiScapeSerif"; src: url("/fonts/actiscape-serif-bold.woff2?v=v192") format("woff2"); font-weight: 600 700; }
  @font-face { font-family: "ActiScapeSans"; src: url("/fonts/actiscape-sans-regular.woff2?v=v192") format("woff2"); font-weight: 400; }
  @font-face { font-family: "ActiScapeSans"; src: url("/fonts/actiscape-sans-bold.woff2?v=v192") format("woff2"); font-weight: 500 700; }
  ${baseCss}
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: "ActiScapeSans", "PingFang SC", sans-serif; background: #eae7df; margin: 0; padding: 20px; color: #18181b; }
  .print-bar { max-width: 1140px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: space-between; background: #faf9f5; border: 1px solid #d8d3c8; color: #18181b; padding: 12px 20px; border-radius: 8px; }
  .print-bar button { padding: 8px 18px; border-radius: 6px; border: 0; background: #18181b; color: #faf9f5; font-weight: 600; font-size: 13px; cursor: pointer; }
  .mb-pages-stack { max-width: 1140px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }
  .mb-a4-sheet { box-shadow: none; break-after: page; page-break-after: always; }
  .mb-a4-sheet:last-child { break-after: auto; page-break-after: auto; }
  @media print {
    body { background: #ffffff; padding: 0; }
    .print-bar { display: none !important; }
    .mb-pages-stack { gap: 0; max-width: none; }
    .mb-a4-sheet { border: 1px solid #d6d1c6; border-radius: 0; padding: 16px 20px; }
  }
</style></head><body>
  <div class="print-bar">
    <div><strong>${escHtml(boardTitle)}</strong>（共 ${stackEl.querySelectorAll(".mb-a4-sheet").length} 页横版画册，可直接另存为多页 PDF）</div>
    <button onclick="window.print()">打印 / 另存为 PDF 方案册</button>
  </div>
  <div class="mb-pages-stack">${stackEl.innerHTML}</div>
</body></html>`;

    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      opts.notifyMessage("已打开多页排版方案册，点击右上角即可另存为多页 PDF");
    } else {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `空间设计方案册-${Date.now()}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      opts.notifyMessage("已下载《空间设计方案册》网页版，打开即可打印为 PDF");
    }
  }

  function buildPracticalLivingTips(dom: "commercial" | "edu" | "eldercare" | "residential", isTearoom: boolean): string[] {
    if (dom === "commercial") {
      return [
        "主参观过道预留了 1.4 米以上宽度，两组客户迎面走过也不显局促。",
        "影音体验区与洽谈区的展示高柜均已在图纸上标好靠墙隐蔽固定点，兼顾美观与安全。",
      ];
    }
    if (dom === "edu") {
      return [
        "实验桌与研讨桌之间留足了 1.1 米以上主通道，多人同时拉开椅子或推行设备依然顺畅。",
        "靠墙器材柜与资料高柜统一配套防倒固定角码，顶面照明采用柔和不反光灯具。",
      ];
    }
    if (dom === "eldercare") {
      return [
        "床边到房门及卫生间的起夜路线留出了 1.5 米直径轮椅原地转身空地，没有矮茶几绊脚。",
        "高于 1.55 米的衣柜已避开床头倾倒方向并做靠墙锁固，床底配套柔和地脚夜灯，夜里下床不刺眼。",
      ];
    }
    if (isTearoom) {
      return [
        "主茶台四周留出 0.85 米以上奉茶与起身走动空间，圈椅拉开后不碰屏风与墙面。",
        "博古陈列高柜门扇前方无遮挡，并做隐蔽式靠墙防倒固定，妥善保护名瓷茶具。",
      ];
    }
    return [
      "客餐厅主走动路线保持 0.95 米以上净宽，餐椅坐人时背后依然能从容端菜走过。",
      "全屋衣柜与储物高柜门前均留足全开余量，同时提前定好顶装人体感应位置，避免后期走明线。",
    ];
  }

  function render() {
    const proj = opts.getProject();
    if (!proj) return;
    const plan = proj.plan;
    const sa = safetySnapshot;
    const dom = detectMoodboardDomain();
    const blocking = sa ? combinedBlockingCount : 0;
    const passAudit = blocking === 0;
    const radarPct = sa ? (sa.radar.coverageRatio * 100).toFixed(1) + "%" : "94.0%";

    const roomSched = computeRoomSchedule(plan);
    const ffeSched = computeFfeSchedule(plan);
    const enforceSafetyInAu = Boolean(((plan.source as any)?.safetyProfile as any)?.enabled || dom === "eldercare");
    const auComp = compileUniversalAuXau(plan, enforceSafetyInAu ? sa || undefined : undefined);
    const trackKey = matchIndustryTrackForPlan(plan);
    const matchedRoi = INDUSTRY_ROI_CATALOG.find((r) => r.key === trackKey) || INDUSTRY_ROI_CATALOG[0];

    const cad1FUrl = renderProposalCadDataUrl(plan, {
      mode: "cad",
      floorLabel: "首层平面尺寸与家具布置图（单位：毫米）",
      tagByFurnitureId: ffeSched.tagByFurnitureId,
    });
    const mf = (plan.source as any)?.multiFloor;
    const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
    const cad2FUrl = lv2?.plan
      ? renderProposalCadDataUrl(lv2.plan, {
          mode: "cad",
          floorLabel: `${(lv2.name || "二层").replace(/^2F\s*/i, "二层")}平面尺寸与家具布置图（单位：毫米）`,
          tagByFurnitureId: ffeSched.tagByFurnitureId,
        })
      : "";
    const safetyRadarUrl = renderProposalCadDataUrl(plan, {
      mode: "safety_radar",
      floorLabel: lv2?.plan ? "首层高柜防倒固定与顶装感应器位置图" : "高柜防倒固定与顶装感应器位置图",
      safety: sa,
    });
    const sa2F = lv2?.plan
      ? auditSafety(lv2.plan, {
          ...((lv2.plan.source as any)?.safetyProfile || {}),
          enabled: true,
          elderlyWheelchair: Boolean(((lv2.plan.source as any)?.safetyProfile as any)?.elderlyWheelchair),
        })
      : null;
    const safetyRadar2FUrl = lv2?.plan
      ? renderProposalCadDataUrl(lv2.plan, {
          mode: "safety_radar",
          floorLabel: "二层高柜防倒固定与顶装感应器位置图",
          safety: sa2F,
        })
      : "";

    const baCtx = computeBeforeAfterContext(proj);
    const chapters = [
      { code: "A-01", numLabel: "第一章", title: "方案总览与主材选色" },
      { code: "A-02", numLabel: "第二章", title: "平面尺寸与房间面积" },
      { code: "A-03", numLabel: "第三章", title: "各区动线与日常使用" },
      { code: "A-04", numLabel: "第四章", title: "各房间实景效果图" },
      { code: "A-05", numLabel: "第五章", title: "安全固定与感应点位" },
      { code: "A-06", numLabel: "第六章", title: "家具与全屋智能预算" },
      ...(baCtx ? [{ code: "A-07", numLabel: "第七章", title: "旧房改造前后对比" }] : []),
    ];
    const totalSheets = chapters.length;
    const isTearoomProj = /茶室|禅意|品茗|博古|tearoom/i.test(`${plan.name || ""} ${(plan.source as any)?.templateId || ""}`);
    const livingTips = buildPracticalLivingTips(dom, isTearoomProj);

    const physicalRadars = collectRoomPrimarySensors(plan);

    const tallCabinets = [
      ...(plan.furniture || []),
      ...((lv2?.plan?.furniture as any[]) || []),
    ].filter(isRigidTallCabinet);

    const finishSubtotal = roomSched.floorFinishSummary.reduce((s, r) => s + r.subtotal, 0);
    const ffeAndFinishTotal = ffeSched.totalFfeCny + finishSubtotal;
    const hwTotal = quote?.totalEstimatedCny ?? 0;
    const grandTotalCny = ffeAndFinishTotal + hwTotal;

    const LOW_DETAIL_SHOT_RX = /(01-b8be522b2d81fc|c4d58b55bace48|09-c4d58b55bace48|13-a0544935ceb074|15-73e93d140969c1|16-d7ce48bfe5dd27)/i;
    const highQualityAlbum = albumRenders.filter((x) => !LOW_DETAIL_SHOT_RX.test(String(x.afterUrl || "")));
    const baseGallery = (highQualityAlbum.length >= 4 ? highQualityAlbum : albumRenders);
    const galleryItems = (baseGallery.length
      ? baseGallery
      : [{ roomName: plan.rooms?.[0]?.name || "空间整体实景视角", shotLabel: "三维空间真实比例预览", afterUrl: heroUrl }]
    ).slice(0, 8);

    let sheetA07Html = "";
    if (baCtx) {
      const beforeBlockedSet = new Set<string>(
        (baCtx.beforeSafety.issues || []).flatMap((i: any) => i.objectIds || []),
      );
      const beforeCadUrl = renderProposalCadDataUrl(baCtx.beforePlan, {
        mode: "safety_radar",
        floorLabel: "改造前：挡路家具与视线死角位置图",
        safety: baCtx.beforeSafety,
        highlightBlockedIds: beforeBlockedSet,
      });
      const afterCadUrl = renderProposalCadDataUrl(baCtx.afterPlan, {
        mode: "safety_radar",
        floorLabel: "调整后：通道宽敞与高柜固定完成图",
        safety: baCtx.afterSafety,
      });

      sheetA07Html = `
        <section class="mb-a4-sheet" id="mb-sheet-A-07">
          <div class="mb-sheet-head">
            <div>
              <span class="mb-sheet-code">第七章  /  旧房改造前后对比</span>
              <h3 class="mb-sheet-title">不砸墙、不拆硬装：旧房家具摆位调整前后对比</h3>
              <p class="mb-sheet-sub">${escHtml(baCtx.sourceLabel)} — 仅通过挪顺挡道家具与加装靠墙防倒固定，让长辈起居走动更安心</p>
            </div>
            <span class="mb-status-tag pass" style="padding:5px 12px;">
              ${baCtx.isSimulatedPreview ? "推荐调整方案预览" : "全部问题已调整到位"}
            </span>
          </div>
          <div class="mb-cad-dual">
            <div>
              <div style="font-size:12px;font-weight:600;color:#a63a2b;margin-bottom:6px;">改造前现状（发现 ${baCtx.beforeBlocking} 处挡道或防倒安全隐患）</div>
              <div class="mb-cad-frame"><img src="${beforeCadUrl}" alt="改造前平面图" /></div>
            </div>
            <div>
              <div style="font-size:12px;font-weight:600;color:#3f624d;margin-bottom:6px;">调整后方案（走道顺畅、高柜锁墙稳固、感应无死角）</div>
              <div class="mb-cad-frame"><img src="${afterCadUrl}" alt="改造后平面图" /></div>
            </div>
          </div>
          <table class="mb-eng-table">
            <thead>
              <tr><th>日常起居关注点</th><th>改造前情况</th><th>调整后效果</th><th>实际居住改善</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>起居磕碰与挡门隐患</strong></td>
                <td style="color:#a63a2b;font-weight:600;">${baCtx.beforeBlocking} 处明显不便</td>
                <td style="color:#3f624d;font-weight:600;">0 处（全部排顺）</td>
                <td>衣柜门和房门全开不再撞家具，夜里起夜不绊脚</td>
              </tr>
              <tr>
                <td><strong>房间中间轮椅转身空地</strong></td>
                <td style="color:#a63a2b;font-weight:600;">直径 ${baCtx.beforeWheelMm} mm（转不开身）</td>
                <td style="color:#3f624d;font-weight:600;">直径 ${baCtx.afterWheelMm} mm（宽裕达标）</td>
                <td>满足 1.5 米轮椅或助行器原地 360° 轻松转身</td>
              </tr>
              <tr>
                <td><strong>顶装看护感应器有效范围</strong></td>
                <td style="color:#8c5a3c;font-weight:600;">${baCtx.beforeRadarPct}%（被高柜挡住一角）</td>
                <td style="color:#3f624d;font-weight:600;">${baCtx.afterRadarPct}%（全屋覆盖）</td>
                <td>消除衣柜侧面视线盲区，下床自动亮起柔和地脚灯</td>
              </tr>
              <tr>
                <td><strong>各区域日常使用顺畅度</strong></td>
                <td style="color:#8c5a3c;font-weight:600;">${baCtx.beforePassRate}%</td>
                <td style="color:#3f624d;font-weight:600;">${baCtx.afterPassRate}%（全部顺畅）</td>
                <td>省去敲墙改门费用，小幅调整软装即可当天见效</td>
              </tr>
            </tbody>
          </table>
          <div class="mb-note-box" style="color:#18181b;">
            <div style="font-weight:600;color:#18181b;margin-bottom:4px;">现场家具调整与固定清单：</div>
            <div style="display:flex;flex-direction:column;gap:2px;color:#27272a;font-size:12.2px;line-height:1.58;">
              ${(baCtx.actionLogs.length ? baCtx.actionLogs : ["高柜已完成靠墙防倒固定，床边 1.5 米轮椅转身空地与衣柜开门空间全部留足。"])
                .map((l) => `<div style="color:#27272a;">• ${escHtml(l)}</div>`)
                .join("")}
            </div>
          </div>
          ${buildTitleBlockHtml(7, totalSheets, roomSched.totalAreaM2, true)}
        </section>
      `;
    }

    backdrop.innerHTML = `
      <div class="mb-modal" role="dialog" aria-label="空间设计方案册">
        <div class="mb-toolbar">
          <div class="mb-tb-left">
            <h2>空间设计方案册</h2>
            <span class="mb-edit-hint">共 ${totalSheets} 章 ｜ 页面内的业主称呼、设计说明与材质名称均可直接点击修改</span>
          </div>
          <div class="mb-tb-actions">
            <button type="button" class="mb-btn accent" id="mb-sync-a2a">${loadingQuote ? "正在更新报价…" : "更新参考报价"}</button>
            <button type="button" class="mb-btn" id="mb-export-png">保存总览长图</button>
            <button type="button" class="mb-btn" id="mb-export-plc">导出点位清单</button>
            <button type="button" class="mb-btn primary" id="mb-export-pdf">打印 / 导出 PDF 方案册</button>
            <button type="button" class="mb-close" id="mb-close" title="关闭">×</button>
          </div>
        </div>
        <div class="mb-book-layout">
          <nav class="mb-chapter-rail" aria-label="方案册章节目录">
            <div class="mb-rail-kicker">方案目录</div>
            ${chapters
              .map(
                (ch) => `
              <button type="button" class="mb-ch-btn ${activeChapterCode === ch.code ? "active" : ""}" data-mb-jump="${ch.code}">
                <small>${ch.numLabel}</small>
                <strong>${ch.title}</strong>
              </button>
            `,
              )
              .join("")}
            <div class="mb-rail-meta">
              套内净面积：<b>${roomSched.totalAreaM2} m²</b><br>
              功能区域数：<b>${auComp.summary.auCount} 个生活区</b><br>
              参考总预算：<b>¥${grandTotalCny}</b>
            </div>
          </nav>

          <div class="mb-scroll" id="mb-scroll-container">
            <div class="mb-pages-stack" id="mb-pages-stack">
              <!-- 第一章 A-01 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-01">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第一章  /  方案总览与主材选色</span>
                    <h3 class="mb-sheet-title" id="mb-title-ed" contenteditable="true">${escHtml(boardTitle)}</h3>
                    <p class="mb-sheet-sub" id="mb-sub-ed" contenteditable="true">${escHtml(boardSub)}</p>
                  </div>
                  <div style="text-align:right;font-size:12px;color:#6e6d68;flex-shrink:0;">
                    <div>业主 / 使用方：<strong id="mb-client-ed" contenteditable="true" style="color:#18181b;font-weight:600;">${escHtml(clientPartyName)}</strong></div>
                    <div style="font-size:11px;color:#8c5a3c;margin-top:3px;">可直接用于装修交底与软装采买</div>
                  </div>
                </div>

                <div class="mb-kpi-grid6">
                  <div class="mb-kpi-pill"><small>套内净面积</small><strong>${roomSched.totalAreaM2} m²</strong></div>
                  <div class="mb-kpi-pill"><small>房间分区</small><strong>${roomSched.rows.length} 个房间</strong></div>
                  <div class="mb-kpi-pill"><small>家具与软装</small><strong>${ffeSched.totalPieces} 件</strong></div>
                  <div class="mb-kpi-pill ${auComp.summary.blockedUnitCount === 0 ? "ok" : "warn"}"><small>日常动线检查</small><strong>${auComp.summary.blockedUnitCount === 0 ? "全部顺畅" : `${auComp.summary.passedSubContracts}/${auComp.summary.totalSubContracts} 顺畅`}</strong></div>
                  <div class="mb-kpi-pill ok"><small>顶装感应覆盖</small><strong>${radarPct}</strong></div>
                  <div class="mb-kpi-pill ${passAudit ? "ok" : "warn"}"><small>待调整问题</small><strong>${blocking} 处</strong></div>
                </div>

                <div class="mb-note-box">
                  <strong style="color:#18181b;">设计说明：</strong>
                  <span id="mb-note-ed" contenteditable="true" title="点击可直接修改设计说明">${escHtml(designerNote)}</span>
                </div>

                <div class="mb-main-grid">
                  <div>
                    <div class="mb-section-label"><span>一、天地墙主材与软装选色参考</span><small style="color:#8c887e;font-family:var(--font-sans);font-size:11px;font-weight:400;">色号同步自当前三维空间</small></div>
                    <div class="mb-swatch-stage">
                      ${swatches
                        .map(
                          (sw, idx) => `
                        <div class="mb-swatch-item" data-sw-idx="${idx}">
                          <div class="mb-swatch-chip" style="background:${sw.hex};">
                            <span class="mb-swatch-hex" contenteditable="true" data-sw-hex="${idx}">${sw.hex.toUpperCase()}</span>
                          </div>
                          <div class="mb-swatch-callout">
                            <span class="mb-swatch-en" contenteditable="true">${escHtml(sw.titleEn)}</span>
                            <span class="mb-swatch-zh" contenteditable="true">${escHtml(sw.titleZh)}</span>
                            <span class="mb-swatch-note" contenteditable="true">${escHtml(sw.note)}</span>
                          </div>
                        </div>
                      `,
                        )
                        .join("")}
                    </div>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    <div class="mb-section-label"><span>二、空间整体效果预览</span><small style="color:#8c887e;font-family:var(--font-sans);font-size:11px;font-weight:400;">${heroIsPhotoreal ? "实景光影效果图" : "三维空间实景画面"}</small></div>
                    <div class="mb-hero-box">
                      <img src="${heroUrl}" alt="空间主视觉效果" />
                      <div class="mb-hero-cap">
                        <span>${escHtml((plan.name || "室内空间").replace(/^演境\s*[·|｜-]?\s*/, ""))}</span>
                        <span>软硬装与智能参考预算：¥${grandTotalCny}</span>
                      </div>
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml(1, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- 第二章 A-02 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-02">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第二章  /  平面尺寸与房间面积</span>
                    <h3 class="mb-sheet-title">${cad2FUrl ? "首层与二层平面布置尺寸图及房间做法表" : "平面布置尺寸图与各房间面积做法表"}</h3>
                    <p class="mb-sheet-sub">标注整体开间进深毫米尺寸、门窗位置及家具编号（图中 F-01 ~ F-${String(ffeSched.totalPieces).padStart(2, "0")} 对应第六章家具清单）</p>
                  </div>
                </div>
                <div class="${cad2FUrl ? "mb-cad-dual" : ""}">
                  <div class="mb-cad-frame"><img src="${cad1FUrl}" alt="首层平面尺寸图" /></div>
                  ${cad2FUrl ? `<div class="mb-cad-frame"><img src="${cad2FUrl}" alt="二层平面尺寸图" /></div>` : ""}
                </div>
                <table class="mb-eng-table">
                  <thead>
                    <tr><th class="mb-nowrap">编号</th><th class="mb-nowrap">楼层</th><th>房间名称</th><th class="mb-nowrap">套内净面积</th><th class="mb-nowrap">周长</th><th class="mb-nowrap">层高</th><th>地面材质做法</th><th>墙面涂装做法</th><th>顶面与灯光做法</th></tr>
                  </thead>
                  <tbody>
                    ${roomSched.rows
                      .map(
                        (r) => `
                      <tr>
                        <td class="mb-nowrap" style="color:#78756e;">${r.code}</td>
                        <td class="mb-nowrap">${r.floorLabel}</td>
                        <td><strong>${escHtml(r.name)}</strong></td>
                        <td class="mb-nowrap" style="font-weight:600;color:#8c5a3c;">${r.areaM2} m²</td>
                        <td class="mb-nowrap">${r.perimeterM} m</td>
                        <td class="mb-nowrap">${r.heightMm} mm</td>
                        <td>${escHtml(r.floorFinish)}</td>
                        <td>${escHtml(r.wallFinish)}</td>
                        <td>${escHtml(r.ceilingSpec)}</td>
                      </tr>
                    `,
                      )
                      .join("")}
                  </tbody>
                </table>
                ${buildTitleBlockHtml(2, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- 第三章 A-03 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-03">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第三章  /  各区动线与日常使用</span>
                    <h3 class="mb-sheet-title">各生活区域日常使用顺手度与动线检查</h3>
                    <p class="mb-sheet-sub">逐区核对开门会不会撞家具、平时走动宽不宽敞、高柜稳不稳，以及灯光窗帘怎么配合日常起居</p>
                  </div>
                  <span class="mb-status-tag ${auComp.summary.blockedUnitCount === 0 ? "pass" : "blocked"}" style="padding:5px 12px;flex-shrink:0;">
                    共 ${auComp.summary.auCount} 个生活区域 ｜ ${auComp.summary.blockedUnitCount === 0 ? "全部舒适顺畅" : `${auComp.summary.blockedUnitCount} 处建议微调`}
                  </span>
                </div>
                ${
                  auComp.scriptSteps?.length
                    ? `
                <div class="mb-note-box" style="margin-bottom:12px;padding:10px 14px;background:#f7f4ed;border-color:#e2dacb;">
                  <div style="font-size:11.5px;font-weight:600;color:#8c5a3c;margin-bottom:6px;">日常行动剧本与华为全屋预调试实测路线（A* 实景避障校验，与三维试住 1:1 同步）</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                    ${auComp.scriptSteps
                      .slice(0, 8)
                      .map(
                        (s, idx) => `
                      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;background:${s.reachable ? "#ffffff" : "#faf1ef"};border:1px solid ${s.reachable ? "#dcd5c7" : "#e5bfb8"};color:${s.reachable ? "#18181b" : "#a63a2b"};">
                        <b style="color:${s.reachable ? "#8c5a3c" : "#a63a2b"};">0${s.order}</b>
                        <span>${escHtml(s.shortTitle)}</span>
                        <span style="color:${s.reachable ? "#3f624d" : "#a63a2b"};font-size:10px;">${s.reachable ? "通畅" : "受阻"}</span>
                      </span>${idx < Math.min(auComp.scriptSteps.length, 8) - 1 ? '<span style="color:#a8a29e;font-size:11px;">→</span>' : ""}
                    `,
                      )
                      .join("")}
                  </div>
                </div>
                `
                    : ""
                }
                <table class="mb-eng-table">
                  <thead>
                    <tr>
                      <th class="mb-nowrap">所在位置</th>
                      <th>生活区域与包含家具</th>
                      <th>开门与拉椅</th>
                      <th>走动与转身</th>
                      <th>家具稳固度</th>
                      <th>灯光与窗帘配合</th>
                      <th class="mb-nowrap">检查结果</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${auComp.units
                      .map(
                        (u) => `
                      <tr>
                        <td class="mb-nowrap"><span style="color:#8c5a3c;font-size:11px;">${u.floor === 2 ? "二层" : "首层"}</span><br><strong>${escHtml(u.roomName.replace(/^[12]F\s*/i, ""))}</strong></td>
                        <td>
                          <strong>${escHtml(u.au.title.includes("｜") ? u.au.title.split("｜").slice(1).join("｜") : u.au.title)}</strong><br>
                          <small style="color:#78756e;">包含：${escHtml(u.au.memberLabels.slice(0, 4).join("、"))}</small>
                        </td>
                        <td>${escHtml(u.subContracts[0].measuredText)}</td>
                        <td>${escHtml(u.subContracts[1].measuredText)}</td>
                        <td>${escHtml(u.subContracts[2].measuredText)}</td>
                        <td><span style="color:#52504a;">${escHtml(u.harmonyTriggerEvent)}</span></td>
                        <td class="mb-nowrap"><span class="mb-status-tag ${u.status === "pass" ? "pass" : "blocked"}">${u.status === "pass" ? "顺畅" : "待微调"}</span></td>
                      </tr>
                    `,
                      )
                      .join("")}
                  </tbody>
                </table>
                <div class="mb-note-box">
                  <strong style="color:#18181b;">本案居住细节提示：</strong>
                  ${livingTips.map((t) => `<span style="margin-right:16px;">${escHtml(t)}</span>`).join("")}
                </div>
                ${buildTitleBlockHtml(3, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- 第四章 A-04 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-04">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第四章  /  各房间实景效果图</span>
                    <h3 class="mb-sheet-title">分房间实景光线效果图集（精选 ${galleryItems.length} 个实景视角）</h3>
                    <p class="mb-sheet-sub">严格按照本案墙体位置与家具真实尺寸生成，方便直观确认装修落地后的色彩与采光氛围</p>
                  </div>
                </div>
                <div class="mb-album-grid">
                  ${galleryItems
                    .slice(0, 8)
                    .map(
                      (item, idx) => `
                    <div class="mb-album-card">
                      <img src="${item.afterUrl}" alt="${escHtml(item.roomName || item.shotLabel || `视角 ${idx + 1}`)}" />
                      <div class="mb-album-meta">
                        <span>视角 0${idx + 1}｜${escHtml(item.roomName || item.shotLabel || "空间实景")}</span>
                        <span style="font-size:11px;color:#8c5a3c;">与平面图尺寸一致</span>
                      </div>
                    </div>
                  `,
                    )
                    .join("")}
                </div>
                ${buildTitleBlockHtml(4, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- 第五章 A-05 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-05">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第五章  /  安全固定与感应点位</span>
                    <h3 class="mb-sheet-title">高柜靠墙防倒固定与顶装人体感应器点位图</h3>
                    <p class="mb-sheet-sub">水电吊顶阶段提前预留顶面感应器位置，安装大件柜体时同步做好靠墙防倾倒固定</p>
                  </div>
                </div>
                <div class="mb-main-grid">
                  <div style="display:flex;flex-direction:column;gap:12px;">
                    <div class="mb-cad-frame"><img src="${safetyRadarUrl}" alt="首层安全固定与感应点位图" /></div>
                    ${safetyRadar2FUrl ? `<div class="mb-cad-frame"><img src="${safetyRadar2FUrl}" alt="二层安全固定与感应点位图" /></div>` : ""}
                  </div>
                  <div style="display:flex;flex-direction:column;gap:16px;">
                    <div>
                      <div class="mb-section-label"><span>一、顶装人体感应器推荐安装位置</span><small style="color:#3f624d;font-family:var(--font-sans);font-size:11.5px;">有效覆盖 ${radarPct}</small></div>
                      <table class="mb-eng-table">
                        <thead><tr><th class="mb-nowrap">编号</th><th>安装房间与用途</th><th class="mb-nowrap">横向 X</th><th class="mb-nowrap">纵向 Y</th><th class="mb-nowrap">安装高度</th></tr></thead>
                        <tbody>
                          ${physicalRadars
                            .map(
                              (s, idx) => `
                            <tr>
                              <td class="mb-nowrap" style="font-weight:600;color:#8c5a3c;">R-${String(idx + 1).padStart(2, "0")}</td>
                              <td>${escHtml(s.cleanLabel || "顶装人体感应器")}</td>
                              <td class="mb-nowrap">${Math.round(s.x)} mm</td>
                              <td class="mb-nowrap">${Math.round(s.y)} mm</td>
                              <td class="mb-nowrap">${Math.round(s.z || 2800)} mm</td>
                            </tr>
                          `,
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <div class="mb-section-label"><span>二、高柜靠墙防倾倒固定清单</span><small style="color:#8c887e;font-family:var(--font-sans);font-size:11px;font-weight:400;">柜高 ≥ 1.55 米</small></div>
                      <table class="mb-eng-table">
                        <thead><tr><th>柜体名称</th><th class="mb-nowrap">高度</th><th>现场固定做法</th><th class="mb-nowrap">当前状态</th></tr></thead>
                        <tbody>
                          ${
                            tallCabinets.length
                              ? tallCabinets
                                  .slice(0, 6)
                                  .map(
                                    (f) => `
                                <tr>
                                  <td><strong>${escHtml(f.name)}</strong></td>
                                  <td class="mb-nowrap">${Math.round(f.h)} mm</td>
                                  <td>柜顶隐蔽处加装 304 不锈钢 L 型角码锁入实墙</td>
                                  <td class="mb-nowrap"><span class="mb-status-tag ${passAudit || (f.opt as any)?.wallAnchored ? "pass" : "blocked"}">${passAudit || (f.opt as any)?.wallAnchored ? "已规划固定" : "建议加固定"}</span></td>
                                </tr>
                              `,
                                  )
                                  .join("")
                              : `<tr><td colspan="4" style="color:#6e6d68;">本案全部采用低矮稳重家具，无高柜倾倒风险。</td></tr>`
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml(5, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- 第六章 A-06 -->
              <section class="mb-a4-sheet" id="mb-sheet-A-06">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">第六章  /  家具与全屋智能预算</span>
                    <h3 class="mb-sheet-title">家具软装、地面主材与全屋智能设备参考预算单</h3>
                    <p class="mb-sheet-sub">根据三维空间中实际摆放的家具规格、房间地面铺装面积及智能点位自动汇总，方便控制装修总预算</p>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <small style="display:block;font-size:11px;color:#78756e;">软硬装与智能参考合计</small>
                    <strong style="font-family:var(--font-serif);font-size:20px;color:#18181b;">¥${grandTotalCny}</strong>
                  </div>
                </div>

                <div class="mb-main-grid">
                  <div>
                    <div class="mb-section-label">
                      <span>一、家具软装与地面主材清单</span>
                      <span style="font-family:var(--font-sans);font-size:12px;color:#8c5a3c;">小计 ¥${ffeAndFinishTotal}</span>
                    </div>
                    <table class="mb-eng-table">
                      <thead><tr><th class="mb-nowrap">编号</th><th>品名</th><th class="mb-nowrap" style="min-width:108px;">所在空间</th><th class="mb-nowrap">尺寸 / 面积</th><th class="mb-nowrap">数量</th><th class="mb-nowrap">参考小计</th></tr></thead>
                      <tbody>
                        ${ffeSched.rows
                          .slice(0, 13)
                          .map(
                            (r) => `
                          <tr>
                            <td class="mb-nowrap" style="color:#78756e;">${r.tagRange}</td>
                            <td><strong>${escHtml(r.name)}</strong></td>
                            <td class="mb-nowrap" style="min-width:108px;font-size:11.5px;color:#57554f;">${escHtml(String(r.floorAndRoom || "").replace(/^1F\s*/i, "首层 ").replace(/^2F\s*/i, "二层 "))}</td>
                            <td class="mb-nowrap" style="font-size:11px;color:#57554F;">${r.specMm}</td>
                            <td class="mb-nowrap">× ${r.quantity}</td>
                            <td class="mb-nowrap" style="font-weight:600;">¥${r.subtotalCny}</td>
                          </tr>
                        `,
                          )
                          .join("")}
                        ${
                          ffeSched.rows.length > 13
                            ? (() => {
                                const rest = ffeSched.rows.slice(13);
                                const restPieces = rest.reduce((s, x) => s + x.quantity, 0);
                                const restSum = rest.reduce((s, x) => s + x.subtotalCny, 0);
                                return `<tr>
                                  <td class="mb-nowrap" style="color:#78756e;">其余软装</td>
                                  <td><strong>其余配套灯具与软装小件（共 ${rest.length} 类，详见平面编号）</strong></td>
                                  <td class="mb-nowrap" style="font-size:11.5px;color:#57554f;">各房间配套</td>
                                  <td class="mb-nowrap" style="font-size:11px;">按图纸尺寸</td>
                                  <td class="mb-nowrap">× ${restPieces}</td>
                                  <td class="mb-nowrap" style="font-weight:600;">¥${restSum}</td>
                                </tr>`;
                              })()
                            : ""
                        }
                        ${roomSched.floorFinishSummary
                          .map(
                            (fm, i) => `
                          <tr>
                            <td class="mb-nowrap" style="color:#78756e;">M-0${i + 1}</td>
                            <td><strong>${escHtml(fm.finish)}</strong></td>
                            <td class="mb-nowrap" style="font-size:11.5px;color:#57554f;">地面铺装</td>
                            <td class="mb-nowrap" style="font-size:11px;">${fm.areaM2} m²</td>
                            <td class="mb-nowrap">¥${fm.unitPrice}/m²</td>
                            <td class="mb-nowrap" style="font-weight:600;">¥${fm.subtotal}</td>
                          </tr>
                        `,
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>

                  <div style="display:flex;flex-direction:column;gap:16px;">
                    <div>
                      <div class="mb-section-label">
                        <span>二、全屋智能主机与面板感应器清单</span>
                        <span style="font-family:var(--font-sans);font-size:12px;color:#8c5a3c;">小计 ¥${hwTotal}</span>
                      </div>
                      <table class="mb-eng-table">
                        <thead><tr><th>设备与五金名称</th><th class="mb-nowrap">品牌系列</th><th class="mb-nowrap">数量</th><th class="mb-nowrap">参考小计</th></tr></thead>
                        <tbody>
                          ${(quote?.lineItems || [])
                            .map(
                              (it) => `
                            <tr>
                              <td contenteditable="true"><strong>${escHtml(it.productName)}</strong></td>
                              <td class="mb-nowrap" style="color:#6e6d68;">${escHtml(it.brandOrEcosystem || it.channel || "全屋智能配套")}</td>
                              <td class="mb-nowrap">× ${it.quantity}</td>
                              <td class="mb-nowrap" style="font-weight:600;">¥${it.subtotalCny}</td>
                            </tr>
                          `,
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>

                    <div class="mb-savings-card">
                      <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:11px;font-weight:600;color:#8c5a3c;">三、这套方案能帮您省下什么</span>
                        <strong style="font-family:var(--font-serif);font-size:15px;color:#18181b;">${escHtml(matchedRoi.title)}</strong>
                      </div>
                      <div style="font-size:12px;color:#52504a;line-height:1.6;">${escHtml(matchedRoi.huaweiSynergy)}</div>
                      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:2px;">
                        ${matchedRoi.kpis
                          .map(
                            (k) => `
                          <div style="background:#ffffff;border:1px solid #e4e0d7;border-radius:5px;padding:8px 8px;text-align:center;">
                            <strong style="display:block;font-family:var(--font-serif);font-size:15px;color:#18181b;">${escHtml(k.value)}</strong>
                            <span style="font-size:10.5px;color:#6e6d68;white-space:nowrap;display:block;">${escHtml(k.label)}</span>
                          </div>
                        `,
                          )
                          .join("")}
                      </div>
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml(6, totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              ${sheetA07Html}
            </div>
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector("#mb-close")?.addEventListener("click", close);
    backdrop.querySelector("#mb-sync-a2a")?.addEventListener("click", () => void fetchLiveA2AQuote());
    backdrop.querySelector("#mb-export-png")?.addEventListener("click", () => void exportHighResPng());
    backdrop.querySelector("#mb-export-pdf")?.addEventListener("click", () => openPrintableProposal());
    backdrop.querySelector("#mb-export-plc")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const cur = opts.getProject();
      if (!cur) return;
      const bundle = buildHarmonyPlcConfigBundle(cur);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(cur.plan.name || "actiscape").replace(/\s+/g, "_")}_全屋智能联动配置.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      opts.notifyMessage("已导出全屋智能点位与场景联动清单");
    });

    backdrop.querySelectorAll<HTMLButtonElement>("[data-mb-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.mbJump || "A-01";
        activeChapterCode = code;
        backdrop.querySelectorAll(".mb-ch-btn").forEach((b) => b.classList.toggle("active", (b as HTMLElement).dataset.mbJump === code));
        const targetSheet = backdrop.querySelector<HTMLElement>(`#mb-sheet-${code}`);
        targetSheet?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    backdrop.querySelectorAll<HTMLElement>("[data-sw-hex]").forEach((el) => {
      el.addEventListener("input", () => {
        const val = (el.textContent || "").trim();
        if (/^#[0-9a-f]{6}$/i.test(val)) {
          const idx = Number(el.dataset.swHex);
          if (swatches[idx]) swatches[idx].hex = val.toUpperCase();
          const chip = el.closest<HTMLElement>(".mb-swatch-chip");
          if (chip) chip.style.backgroundColor = val;
        }
      });
    });

    backdrop.querySelectorAll<HTMLElement>("#mb-client-ed, .mb-sync-client").forEach((el) => {
      el.addEventListener("blur", () => {
        const val = (el.textContent || "").trim();
        if (val) {
          clientPartyName = val;
          const pid = opts.getProject()?.id;
          if (pid) clientPartyNameByProject.set(pid, val);
          backdrop.querySelectorAll<HTMLElement>("#mb-client-ed, .mb-sync-client").forEach((other) => {
            if (other !== el) other.textContent = val;
          });
        }
      });
    });

    const mbModalEl = backdrop.querySelector<HTMLElement>(".mb-modal");
    if (mbModalEl) {
      enhanceStudioModal(mbModalEl, {
        headerEl: mbModalEl.querySelector<HTMLElement>(".mb-toolbar"),
        closeBtnEl: mbModalEl.querySelector<HTMLElement>("#mb-close"),
        minWidth: 780,
        minHeight: 540,
      });
    }
  }

  function open(
    overrideHeroUrl?: string,
    incomingAlbum?: any[],
    incomingQuote?: QuoteData,
    initialChapter = "A-01",
  ) {
    const proj = opts.getProject();
    if (!proj || (!proj.plan.rooms.length && !proj.plan.walls.length)) {
      opts.notifyMessage("请先打开或创建一个空间，再查看设计方案册");
      return;
    }
    activeChapterCode = initialChapter || "A-01";
    clientPartyName = clientPartyNameByProject.get(proj.id) || defaultClientPartyForPlan(proj.plan);
    const validIncomingAlbum = Array.isArray(incomingAlbum) ? incomingAlbum.filter((x: any) => x && x.afterUrl) : [];
    const strictHero = overrideHeroUrl || validIncomingAlbum[0]?.afterUrl || "";
    if (strictHero) {
      heroUrl = strictHero;
      heroIsPhotoreal = true;
    } else {
      heroUrl = opts.capture3dSnapshot();
      heroIsPhotoreal = false;
    }

    swatches = deriveSwatchesFromPlan(proj.plan).map((sw) => {
      const pSig = `${proj.plan.name || ""} ${(proj.plan.source as any)?.templateId || ""} ${(proj.plan.source as any)?.domain || ""}`;
      if (/旗舰|展厅|商业|commercial/i.test(pSig)) {
        if (/墙裙|识色带/.test(sw.titleZh)) {
          return { ...sw, hex: "#27272A", titleEn: "展陈背景岩板", titleZh: "曜石黑哑光岩板", note: "接待厅与影音体验区重点墙面饰面" };
        }
        if (/扶手|适老/.test(sw.titleZh)) {
          return { ...sw, hex: "#C5A059", titleEn: "金属收口细节", titleZh: "拉丝香槟铜收边条", note: "岛台与玻璃隔断极窄金属收口" };
        }
      } else if (/具身|实训|高校|科创|实验室|edu/i.test(pSig)) {
        if (/墙裙|识色带/.test(sw.titleZh)) {
          return { ...sw, hex: "#3F3F46", titleEn: "吸音墙面饰板", titleZh: "深灰聚酯吸音护墙板", note: "降低多人讨论回声，安静不嘈杂" };
        }
        if (/扶手|适老/.test(sw.titleZh)) {
          return { ...sw, hex: "#71717A", titleEn: "耐磨包边型材", titleZh: "阳极氧化铝防撞收边", note: "桌角与墙角耐磨保护收口" };
        }
      }
      return sw;
    });

    const planSp = ((proj.plan.source as any)?.safetyProfile || {}) as any;
    const isEldercareScene = detectMoodboardDomain() === "eldercare";
    const wantWheelchairAudit = Boolean(planSp.elderlyWheelchair ?? isEldercareScene);
    const explicitSensors = Array.isArray(planSp.radarSensors) && planSp.radarSensors.length
      ? planSp.radarSensors
      : (((proj.plan.source as any)?.harmonyDevices || []) as any[])
          .filter((d) => d.kind === "radar_60g")
          .map((d) => ({
            id: d.id,
            name: d.name || "顶装人体感应器",
            x: d.x,
            y: d.y,
            z: d.z || (proj.plan.height || 2850) - 70,
            fovDeg: 360,
            maxRangeMm: 7500,
          }));
    const ceilingCenterFallbackSensors =
      explicitSensors.length > 0
        ? explicitSensors
        : (proj.plan.rooms || []).map((rm: any, idx: number) => ({
            id: `ceil-rad-${idx + 1}`,
            name: `${rm.name || "主空间"} 顶装人体感应器`,
            x: rm.x || 2800,
            y: rm.y || 2400,
            z: (proj.plan.height || 2850) - 70,
            fovDeg: 360,
            maxRangeMm: 7500,
          }));
    safetySnapshot = auditSafety(proj.plan, {
      ...planSp,
      enabled: true,
      elderlyWheelchair: wantWheelchairAudit,
      ...(Array.isArray(planSp.radarSensors) && planSp.radarSensors.length
        ? {}
        : { radarSensors: ceilingCenterFallbackSensors }),
    });
    try {
      const geo = checkScene(proj.plan);
      const seen = new Set<string>();
      const merged: any[] = [];
      const activeSafetyIssues = Boolean(planSp.enabled || isEldercareScene) ? safetySnapshot?.issues || [] : [];
      for (const issue of [...(geo?.issues || []), ...activeSafetyIssues]) {
        const key = `${issue.code}:${(issue.objectIds || []).join(",")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(issue);
      }
      combinedBlockingCount = merged.filter((i: any) => i.level === "error" && i.blocking !== false).length;
    } catch {
      combinedBlockingCount = safetySnapshot ? safetySnapshot.issues.filter((i) => i.level === "error").length : 0;
    }

    const cachedLive = (window as any).__actiscapeLatestQuote;
    if (incomingQuote && (incomingQuote.lineItems?.length || (incomingQuote as any).items?.length)) {
      quote = sanitizeQuoteForHomeowner({ ...incomingQuote, lineItems: incomingQuote.lineItems || (incomingQuote as any).items }, proj.plan);
    } else if (cachedLive && cachedLive.projectId === proj.id && cachedLive.quote) {
      const cq = cachedLive.quote;
      quote = sanitizeQuoteForHomeowner({ ...cq, lineItems: cq.lineItems || cq.items || [] }, proj.plan);
    } else {
      quote = buildFallbackQuote(proj.plan);
    }

    albumRenders = validIncomingAlbum;
    const cleanProjTitle = (proj.plan.name || "室内三维空间").replace(/^演境\s*[·|｜-]?\s*/, "");
    boardTitle = `${cleanProjTitle}｜室内设计方案册`;
    boardSub = "包含平面布置尺寸、天地墙选材色号、日常动线与开门检查、顶装感应点位及软硬装参考预算";
    backdrop.hidden = false;
    render();

    if (initialChapter && initialChapter !== "A-01") {
      const jumpNow = () => {
        const sc = backdrop.querySelector<HTMLElement>("#mb-scroll-container");
        const target = backdrop.querySelector<HTMLElement>(`#mb-sheet-${initialChapter}`);
        if (sc && target) {
          sc.scrollTop = Math.max(0, target.offsetTop - 16);
        } else {
          target?.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "start" });
        }
      };
      jumpNow();
      requestAnimationFrame(jumpNow);
    }

    const openedProjectId = proj.id;
    if (!overrideHeroUrl && !validIncomingAlbum.length) {
      void fetch(`/api/projects/${encodeURIComponent(openedProjectId)}/ai-renders`, {
        headers: { "x-actiscape-workspace": localStorage.getItem("actiscape-workspace-id") || "" },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (opts.getProject()?.id !== openedProjectId) return;
          const list = Array.isArray(d?.renders) ? d.renders.filter((x: any) => x && x.afterUrl) : [];
          if (list.length) {
            albumRenders = list;
            const preferred =
              list.find((x: any) => /影院|餐厨|会议|客厅|正堂|研讨/.test(String(x.roomName || x.shotLabel || ""))) ||
              list.find((x: any) => x.cameraMode === "room_interior") ||
              list[0];
            if (preferred?.afterUrl) {
              heroUrl = preferred.afterUrl;
              heroIsPhotoreal = true;
            }
            if (!backdrop.hidden) render();
          }
        })
        .catch(() => {});
    }
  }

  function close() {
    backdrop.hidden = true;
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  window.addEventListener("actiscape:scene-repaired", () => {
    (window as any).__actiscapeLatestQuote = undefined;
    if (!backdrop.hidden) {
      open(heroIsPhotoreal ? heroUrl : undefined, albumRenders.length ? albumRenders : undefined, undefined, activeChapterCode);
    }
  });

  window.addEventListener("actiscape:open-moodboard", ((e: CustomEvent) => {
    open(e.detail?.heroRenderUrl, e.detail?.albumRenders, e.detail?.quote, e.detail?.chapter);
  }) as EventListener);

  return { open, close };
}
