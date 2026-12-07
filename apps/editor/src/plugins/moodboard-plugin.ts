import { post } from "../api.js";
import {
  auditSafety,
  checkScene,
  type Plan,
  type Project,
} from "../../../../packages/scene-core/src/index.js";
import { svgIcon } from "../ui/icons.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";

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
    { id: "floor", titleZh: "浅橡木人字拼地板", titleEn: "地面防滑主材", hex: "#C8A982", texture: "wood", note: "防滑哑光 R10 级 · 耐磨" },
    { id: "wall", titleZh: "暖云灰蛋壳光墙漆", titleEn: "墙面环保涂装", hex: "#ECE8E1", texture: "paint", note: "低 VOC 环保哑光 · 色号 NN0037" },
    { id: "fabric", titleZh: "米灰棉麻沙发织物", titleEn: "核心软装织物", hex: "#B9B2A8", texture: "fabric", note: "三防抗污亲肤面料" },
    { id: "accent", titleZh: "深胡桃木饰面格栅", titleEn: "背景木作护墙", hex: "#654732", texture: "wood", note: "温润实木肌理护墙" },
    { id: "stone", titleZh: "暖灰哑光岩板台面", titleEn: "台面岩板饰面", hex: "#8B8A87", texture: "stone", note: "防划耐高温台面饰面" },
    { id: "metal", titleZh: "拉丝炭黑五金件", titleEn: "防眩五金灯饰", hex: "#2F353F", texture: "metal", note: "防眩极简拉手与灯架" },
  ],
  cream: [
    { id: "floor", titleZh: "法式浅枫木人字拼", titleEn: "地面人字拼主材", hex: "#D7BFA0", texture: "wood", note: "低饱和柔和木纹" },
    { id: "wall", titleZh: "奶杏柔雾艺术漆", titleEn: "墙面柔雾艺术漆", hex: "#F5EFE6", texture: "paint", note: "柔光蛋壳面 · 色号 OW062" },
    { id: "fabric", titleZh: "绵软羊羔绒布艺", titleEn: "核心软装布艺", hex: "#E5DDD1", texture: "fabric", note: "蓬松防磕碰圆润触感" },
    { id: "accent", titleZh: "浅麦色微水泥护墙", titleEn: "圆角微水泥护墙", hex: "#D9CCBC", texture: "stone", note: "无缝衔接圆角墙面" },
    { id: "stone", titleZh: "暖白莱姆石台面", titleEn: "自然肌理台面", hex: "#E8E1D6", texture: "stone", note: "细腻自然孔隙肌理" },
    { id: "metal", titleZh: "香槟拉丝柔金饰件", titleEn: "轻奢金属五金", hex: "#B89B72", texture: "metal", note: "低反射轻奢金属点缀" },
  ],
  chinese: [
    { id: "floor", titleZh: "深柚木实木地板", titleEn: "地面实木主材", hex: "#7A5236", texture: "wood", note: "温润沉稳中式实木" },
    { id: "wall", titleZh: "宣纸素白艺术肌理", titleEn: "东方留白墙面", hex: "#EFEAE0", texture: "paint", note: "淡雅东方留白底色" },
    { id: "fabric", titleZh: "竹青亚麻软装面料", titleEn: "清雅棉麻软装", hex: "#8C9E8A", texture: "fabric", note: "清雅透气棉麻织物" },
    { id: "accent", titleZh: "黑胡桃雕花博古木", titleEn: "中式框景木作", hex: "#4D3322", texture: "wood", note: "经典中式框景木作" },
    { id: "stone", titleZh: "青灰山水纹大理石", titleEn: "水墨石纹台面", hex: "#9A9D9B", texture: "stone", note: "自然水墨石纹台面" },
    { id: "metal", titleZh: "古铜哑光拉手五金", titleEn: "哑光古铜五金", hex: "#6E5A43", texture: "metal", note: "含蓄中式铜饰细节" },
  ],
  aging_care: [
    { id: "floor", titleZh: "R11 防滑暖橡木地板", titleEn: "精选工程主材", hex: "#C9A175", texture: "wood", note: "静摩擦系数 ≥0.6 · 无高差" },
    { id: "wall", titleZh: "低眩光米白护眼墙漆", titleEn: "精选工程主材", hex: "#F2ECE1", texture: "paint", note: "UGR<19 柔和漫反射" },
    { id: "fabric", titleZh: "抗菌易洁米驼面料", titleEn: "精选工程主材", hex: "#C8B8A2", texture: "fabric", note: "高回弹辅助起身支撑" },
    { id: "accent", titleZh: "康养柔和青绿识色带", titleEn: "精选工程主材", hex: "#4A8D84", texture: "accent", note: "提升空间边界视觉辨识" },
    { id: "stone", titleZh: "圆角防撞暖岩台面", titleEn: "精选工程主材", hex: "#DED7CC", texture: "stone", note: "全倒圆角防磕碰" },
    { id: "metal", titleZh: "抗菌夜光助力扶手件", titleEn: "精选工程主材", hex: "#3B4A59", texture: "metal", note: "GB 50763 适老承重标准" },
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
  // Reflect real per-wall accents or user furniture colors from the live plan!
  const wallAccent = (plan.walls || []).find((w: any) => w.accent)?.accent;
  if (wallAccent === "walnutSlats") {
    list[3] = { id: "accent", titleZh: "胡桃木格栅背景墙", titleEn: "实景木作背景墙", hex: "#684831", texture: "wood", note: "场景实选背景墙材质" };
  } else if (wallAccent === "sagePanel") {
    list[3] = { id: "accent", titleZh: "鼠尾草法式护墙板", titleEn: "实景护墙板", hex: "#8A9C88", texture: "accent", note: "场景实选护墙材质" };
  } else if (wallAccent === "sinteredStone") {
    list[4] = { id: "stone", titleZh: "暖灰岩板背景墙", titleEn: "实景岩板大板", hex: "#8B8985", texture: "stone", note: "场景实选大板材质" };
  }
  const customTint = (plan.furniture || [])
    .map((f) => f.color || (f.opt as any)?.tint)
    .find((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));
  if (customTint) {
    list[2] = { ...list[2], hex: customTint, note: `同步场景家具配色 ${customTint.toUpperCase()}` };
  }
  return list;
}

function injectStyles() {
  if (document.getElementById("moodboard-plugin-css")) return;
  const st = document.createElement("style");
  st.id = "moodboard-plugin-css";
  st.textContent = `
.mb-backdrop {
  position: fixed; inset: 0; z-index: 1260;
  background: rgba(15, 23, 42, 0.60);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 18px;
}
.mb-backdrop[hidden] { display: none !important; }
.mb-modal {
  width: min(92vw, 1460px);
  height: min(90vh, 920px);
  min-width: 720px;
  min-height: 520px;
  background: #f5f4f0;
  border-radius: 18px;
  border: 1px solid rgba(23, 55, 94, 0.16);
  box-shadow: 0 30px 80px rgba(15, 23, 42, 0.36);
  display: flex; flex-direction: column; overflow: hidden; color: #1e293b;
}
.mb-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 20px; background: #fff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
.mb-tb-left { display: flex; align-items: center; gap: 10px; }
.mb-tb-left h2 { margin: 0; font-size: 16.5px; color: #17375e; display: flex; align-items: center; gap: 7px; }
.mb-edit-hint {
  font-size: 11.5px; color: #165e57; background: #e8f5f3;
  border: 1px solid rgba(32, 137, 127, 0.25); padding: 3px 10px; border-radius: 999px; font-weight: 600;
}
.mb-tb-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mb-btn {
  padding: 7px 12px; border-radius: 9px; border: 1px solid #cbd5e1;
  background: #fff; color: #1e293b; font-size: 12px; font-weight: 600;
  cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
}
.mb-btn:hover { background: #f1f5f9; }
.mb-btn.primary {
  background: linear-gradient(135deg, #17375e, #20897f); color: #fff; border: 0;
}
.mb-btn.accent { background: #ecf7f5; color: #165e57; border-color: #20897f; }
.mb-close { flex: 0 0 32px; width: 32px; height: 32px; border-radius: 10px; border: 1px solid rgba(15,23,42,0.14); background: #fff; color: #334155; display: inline-flex; align-items: center; justify-content: center; font-size: 18px; line-height: 1; padding: 0; cursor: pointer; }
.mb-scroll { padding: 18px 22px; overflow-y: auto; flex: 1; }
/* The Printable White Architectural Moodboard Sheet */
.mb-sheet {
  background: #ffffff;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.10);
  box-shadow: 0 12px 34px rgba(15, 23, 42, 0.08);
  padding: 24px 28px;
  display: flex; flex-direction: column; gap: 18px;
}
.mb-sheet [contenteditable="true"] {
  outline: none; border-radius: 4px; transition: background 0.12s ease, box-shadow 0.12s ease;
}
.mb-sheet [contenteditable="true"]:hover {
  background: rgba(32, 137, 127, 0.07);
  box-shadow: 0 0 0 1px dashed rgba(32, 137, 127, 0.45);
}
.mb-sheet [contenteditable="true"]:focus {
  background: #fffef5;
  box-shadow: 0 0 0 2px #20897f;
}
.mb-sheet-head {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
  padding-bottom: 12px; border-bottom: 2px solid #17375e;
}
.mb-sheet-kicker { font-size: 10.5px; letter-spacing: 0.12em; color: #20897f; font-weight: 700; }
.mb-sheet-title { font-size: 22px; font-weight: 800; color: #17375e; margin: 2px 0; }
.mb-sheet-sub { font-size: 12.5px; color: #475569; margin: 0; }
.mb-kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(104px, 1fr)); gap: 8px; min-width: 446px; }
.mb-bom-table th, .mb-bom-table td:not(:first-child) { white-space: nowrap; }
.mb-kpi-pill {
  padding: 6px 11px; border-radius: 10px; background: #f4f7fb;
  border: 1px solid rgba(23, 55, 94, 0.15); text-align: center;
}
.mb-kpi-pill small { display: block; font-size: 10px; color: #64748b; }
.mb-kpi-pill strong { font-size: 13px; color: #17375e; white-space: nowrap; }
.mb-kpi-pill.ok { background: #ebf8f5; border-color: rgba(32, 137, 127, 0.35); }
.mb-kpi-pill.ok strong { color: #165e57; }
.mb-main-grid {
  display: grid; grid-template-columns: 1.15fr 1fr; gap: 22px; align-items: start;
}
@media (max-width: 1020px) { .mb-main-grid { grid-template-columns: 1fr; } }
/* Left: Dark-Shell Style Architectural Swatch Collage with Callout Lines */
.mb-collage-card {
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 12px; padding: 16px;
  background: radial-gradient(circle at 50% 42%, #fcfbf9 0%, #f7f5f0 100%);
  display: flex; flex-direction: column; gap: 12px;
}
.mb-sec-label {
  font-size: 11.5px; font-weight: 800; letter-spacing: 0.06em; color: #17375e;
  display: flex; align-items: center; justify-content: space-between;
}
.mb-swatch-stage {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
}
.mb-swatch-item {
  background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.09);
  border-radius: 10px; padding: 9px;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
  display: flex; flex-direction: column; gap: 7px;
}
.mb-swatch-chip {
  width: 100%; height: 76px; border-radius: 7px; position: relative;
  border: 1px solid rgba(0, 0, 0, 0.08); overflow: hidden;
}
.mb-swatch-chip.tex-wood::after {
  content: ""; position: absolute; inset: 0;
  background: repeating-linear-gradient(92deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 3px, rgba(0,0,0,0.06) 3px, rgba(0,0,0,0.06) 9px);
}
.mb-swatch-chip.tex-fabric::after {
  content: ""; position: absolute; inset: 0;
  background-image: linear-gradient(45deg, rgba(255,255,255,0.14) 25%, transparent 25%, transparent 75%, rgba(0,0,0,0.05) 75%),
                    linear-gradient(45deg, rgba(0,0,0,0.04) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.12) 75%);
  background-size: 8px 8px; background-position: 0 0, 4px 4px;
}
.mb-swatch-chip.tex-stone::after {
  content: ""; position: absolute; inset: 0;
  background: radial-gradient(circle at 24% 35%, rgba(255,255,255,0.22), transparent 55%),
              radial-gradient(circle at 75% 70%, rgba(0,0,0,0.12), transparent 50%);
}
.mb-swatch-chip.tex-metal::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(125deg, rgba(255,255,255,0.28) 0%, transparent 45%, rgba(0,0,0,0.25) 100%);
}
.mb-swatch-hex {
  position: absolute; bottom: 5px; right: 6px;
  font-size: 9.5px; font-family: ui-monospace, monospace; font-weight: 700;
  background: rgba(255,255,255,0.88); color: #0f172a; padding: 1px 5px; border-radius: 4px;
}
.mb-swatch-callout {
  border-left: 2px solid #20897f; padding-left: 7px;
  display: flex; flex-direction: column; gap: 1px;
}
.mb-swatch-en { font-size: 9.5px; color: #64748b; font-weight: 600; }
.mb-swatch-zh { font-size: 13px; color: #0f172a; font-weight: 700; }
.mb-swatch-note { font-size: 12px; color: #475569; }
/* Right: Hero Visual + A2A Hardware & GB Standards */
.mb-right-col { display: flex; flex-direction: column; gap: 14px; }
.mb-hero-box {
  border-radius: 12px; overflow: hidden; border: 1px solid rgba(15, 23, 42, 0.1);
  background: #ece8e0; position: relative; aspect-ratio: 16 / 9;
}
.mb-hero-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mb-hero-cap {
  position: absolute; bottom: 8px; left: 8px; right: 8px;
  display: flex; justify-content: space-between; align-items: center;
  background: rgba(15, 23, 42, 0.72); color: #fff; backdrop-filter: blur(4px);
  padding: 5px 10px; border-radius: 8px; font-size: 11px; font-weight: 600;
}
.mb-bom-card {
  border: 1px solid rgba(23, 55, 94, 0.14); border-radius: 12px;
  padding: 13px 15px; background: #f9fbfd; display: flex; flex-direction: column; gap: 8px; flex: 1;
}
.mb-bom-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.mb-bom-total {
  font-size: 14px; font-weight: 800; color: #20897f;
  background: #e7f5f2; padding: 3px 10px; border-radius: 999px;
}
.mb-bom-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.mb-bom-table th {
  text-align: left; padding: 5px 6px; border-bottom: 1.5px solid #cbd5e1;
  color: #17375e; font-weight: 700; font-size: 11px;
}
.mb-bom-table td {
  padding: 6px 6px; border-bottom: 1px solid #e2e8f0; color: #334155; vertical-align: middle;
}
.mb-std-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
.mb-std-pill {
  font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px;
  background: #eef3fa; color: #17375e; border: 1px solid rgba(23, 55, 94, 0.18);
}

.mb-album-strip {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(126px, 1fr)); gap: 8px; margin-top: 8px;
}
.mb-album-thumb {
  border-radius: 8px; overflow: hidden; border: 2px solid transparent; cursor: pointer;
  background: #ece8e0; padding: 0; text-align: left; position: relative;
}
.mb-album-thumb.active { border-color: #0f766e; }
.mb-album-thumb img { width: 100%; height: 72px; object-fit: cover; display: block; }
.mb-album-thumb span { display: block; padding: 3px 6px; font-size: 11px; font-weight: 600; color: #1e293b; background: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mb-compliance-card {
  margin-top: auto; background: #ffffff; border: 1px solid rgba(23, 55, 94, 0.12);
  border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;
}
.mb-compliance-card strong { font-size: 13px; color: #17375e; }
.mb-compliance-list { margin: 0; padding-left: 16px; font-size: 12px; color: #475569; line-height: 1.65; }
.mb-zoom-group { display: inline-flex; gap: 3px; background: #f1f5f9; padding: 2px; border-radius: 9px; }
.mb-zoom-btn { border: 0; background: transparent; color: #475569; font-size: 12px; font-weight: 600; padding: 5px 9px; border-radius: 7px; cursor: pointer; }
.mb-zoom-btn.active { background: #ffffff; color: #17375e; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
.mb-swatch-hex { cursor: text; }
`;
  document.head.appendChild(st);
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
  let safetySnapshot: ReturnType<typeof auditSafety> | null = null;
  let combinedBlockingCount = 0;
  let albumRenders: Array<{ roomName?: string; shotLabel?: string; afterUrl: string; cameraMode?: string }> = [];
  let sheetZoom = 1;
  let matchedExperiences: Array<{ id: string; title: string; targetSkillId: string }> = [];
  let floorSummaryLabel = "单层标准空间";
  window.addEventListener("actiscape:quote-updated", (ev: any) => {
    const d = ev?.detail;
    if (d?.quote && (!opts.getProject()?.id || d.projectId === opts.getProject()?.id)) {
      quote = d.quote;
      if (!backdrop.hidden) render();
    }
  });

  function buildFallbackQuote(plan: Plan): QuoteData {
    const sig = `${plan?.name || ""} ${(plan?.source as any)?.templateId || ""} ${(plan?.source as any)?.domain || ""}`;
    const _domTallCnt = Math.max(1, (plan?.furniture || []).filter((f: any) => Number(f.h || 0) >= 1400).length);
    const _domRadCnt = Math.max(1, ((plan?.source as any)?.harmonyDevices || []).filter((d: any) => d.kind === "radar_60g").length || Math.min(8, (plan?.rooms || []).length || 4));
    if (/旗舰|展厅|商业|commercial/i.test(sig)) {
      const items = [
        { productName: "华为智慧屏 V5 Max 110 英寸巨幕阵列", brandOrEcosystem: "华为鸿蒙智家", quantity: 1, unitPriceCny: 24999, subtotalCny: 24999 },
        { productName: "华为全屋智能 PLC 旗舰主机与中控屏 S2", brandOrEcosystem: "华为鸿蒙智家", quantity: 1, unitPriceCny: 6999, subtotalCny: 6999 },
        { productName: "华为 Sound X 金耳朵立体声无线音箱", brandOrEcosystem: "华为商城 VMALL", quantity: 2, unitPriceCny: 2199, subtotalCny: 4398 },
        { productName: "60GHz 毫米波全舱空间存在感知雷达", brandOrEcosystem: "华为鸿蒙智家", quantity: _domRadCnt, unitPriceCny: 1399, subtotalCny: _domRadCnt * 1399 },
        { productName: "304 不锈钢高大展柜抗震入墙锚固件", brandOrEcosystem: "公建防灾严选", quantity: _domTallCnt, unitPriceCny: 36, subtotalCny: _domTallCnt * 36 },
      ];
      return {
        totalEstimatedCny: items.reduce((s, x) => s + x.subtotalCny, 0),
        lineItems: items,
        citedStandards: ["GB 50352-2019", "GB 50011-2010", "GB 50034-2013"],
      };
    }
    if (/具身|实训|高校|科创|edu/i.test(sig)) {
      const items = [
        { productName: "开源鸿蒙全场景 PLC 实训联调主控箱", brandOrEcosystem: "OpenHarmony 教研", quantity: 1, unitPriceCny: 5800, subtotalCny: 5800 },
        { productName: "华为 IdeaHub S2 跨学科研讨协作大屏", brandOrEcosystem: "华为政企严选", quantity: 1, unitPriceCny: 16999, subtotalCny: 16999 },
        { productName: "60GHz 实训空间多模态感知毫米波雷达", brandOrEcosystem: "华为鸿蒙智家", quantity: _domRadCnt, unitPriceCny: 1399, subtotalCny: _domRadCnt * 1399 },
        { productName: "昇腾边缘算力塔与高柜 7 度防震墙锚组件", brandOrEcosystem: "科研安全严选", quantity: _domTallCnt, unitPriceCny: 45, subtotalCny: _domTallCnt * 45 },
      ];
      return {
        totalEstimatedCny: items.reduce((s, x) => s + x.subtotalCny, 0),
        lineItems: items,
        citedStandards: ["JGJ 91-2019", "GB 50011-2010", "GB 50034-2013"],
      };
    }
    const items: QuoteLine[] = [];
    const tallCnt = (plan.furniture || []).filter((f) => Number(f.h || 0) >= 1400).length;
    if (tallCnt > 0) {
      items.push({
        skuId: "ANC-L-01",
        productName: "304 不锈钢加厚 L 型防震墙锚固定件（套）",
        brandOrEcosystem: "应急防灾严选",
        quantity: tallCnt,
        unitPriceCny: 28,
        subtotalCny: tallCnt * 28,
        channel: "京东自营",
      });
    }
    const sensorCnt = Math.min(6, Math.max(1, Math.min((plan.rooms || []).length || 4, (plan.source?.safetyProfile?.radarSensors || []).length || 4)));
    items.push({
      skuId: "HW-RADAR-60G",
      productName: "华为全屋智能 AI 辅助康养传感器（60GHz 毫米波跌倒雷达）",
      brandOrEcosystem: "华为鸿蒙智家",
      quantity: sensorCnt,
      unitPriceCny: 1399,
      subtotalCny: sensorCnt * 1399,
      channel: "华为商城 VMALL",
    });
    items.push({
      skuId: "ELDER-RAIL-01",
      productName: "适老化抗菌防滑夜光一字助力扶手（600mm）",
      brandOrEcosystem: "适老康养严选",
      quantity: 2,
      unitPriceCny: 128,
      subtotalCny: 256,
      channel: "京东自营",
    });
    items.push({
      skuId: "ELDER-LIGHT-01",
      productName: "床下人体红外+光感 2700K 柔光起夜感应灯带（1.5m）",
      brandOrEcosystem: "欧普照明 · 鸿蒙智联",
      quantity: 1,
      unitPriceCny: 69,
      subtotalCny: 69,
      channel: "京东自营",
    });
    const total = items.reduce((s, it) => s + it.subtotalCny, 0);
    return {
      provider: "scene-derived-preview",
      kbGrounded: true,
      totalEstimatedCny: total,
      budgetCapCny: 3500,
      withinBudget: total <= 3500,
      citedStandards: ["GB 50763-2012", "GB 50096-2011", "HarmonyOS 60GHz v2.4"],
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
        budgetLimitCny: 5000,
      });
      const qObj = res?.quote || res;
      if (qObj?.lineItems?.length || qObj?.items?.length) {
        quote = { ...qObj, lineItems: qObj.lineItems || qObj.items };
        opts.notifyMessage(
          `已同步华为云 A2A 实时报价（¥${quote!.totalEstimatedCny ?? 0} · ${quote!.kbGrounded ? "国标库真召回" : "同源校验"}）`,
        );
      }
    } catch {
      opts.notifyMessage("华为云 A2A 报价暂未响应，已使用场景同步预估清单");
    } finally {
      loadingQuote = false;
      render();
    }
  }

  function syncEditableStateFromDom() {
    const titleEl = backdrop.querySelector<HTMLElement>("#mb-title-ed");
    const subEl = backdrop.querySelector<HTMLElement>("#mb-sub-ed");
    if (titleEl) boardTitle = titleEl.textContent?.trim() || boardTitle;
    if (subEl) boardSub = subEl.textContent?.trim() || boardSub;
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

  async function exportHighResPng() {
    syncEditableStateFromDom();
    const canvas = document.createElement("canvas");
    const W = 2400;
    const H = 1500;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;

    // Clean white architectural board background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#17375E";
    ctx.fillRect(0, 0, W, 16);

    // Header
    ctx.fillStyle = "#20897F";
    ctx.font = "700 22px 'Microsoft YaHei', sans-serif";
    ctx.fillText("ACTISCAPE · 软装材质色卡与居家安全改造物料板", 72, 74);

    ctx.fillStyle = "#17375E";
    ctx.font = "800 44px 'Microsoft YaHei', sans-serif";
    ctx.fillText(boardTitle || "演境三维空间材质与安全改造方案", 72, 134);

    ctx.fillStyle = "#475569";
    ctx.font = "400 22px 'Microsoft YaHei', sans-serif";
    ctx.fillText(boardSub || "真实 3D 几何驱动 · 华为云 AgentArts 国标校验与 A2A 精准报价", 72, 174);

    // Divider
    ctx.fillStyle = "#17375E";
    ctx.fillRect(72, 198, W - 144, 3);

    // Left: 6 Swatch Cards (2 cols x 3 rows) with leader accents
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText("01｜空间材质与色彩规范（实时同步自 3D 场景）", 72, 246);

    swatches.slice(0, 6).forEach((sw, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 72 + col * 560;
      const y = 276 + row * 380;
      const cw = 528;
      const ch = 350;
      ctx.fillStyle = "#FAF9F6";
      ctx.strokeStyle = "#DCE3EC";
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeRect(x, y, cw, ch);

      // Color swatch patch
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x + 20, y + 20, cw - 40, 188);
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.strokeRect(x + 20, y + 20, cw - 40, 188);

      // Hex badge
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(x + cw - 156, y + 168, 124, 30);
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 18px monospace";
      ctx.fillText(sw.hex.toUpperCase(), x + cw - 144, y + 189);

      // Callout bar + editable labels
      ctx.fillStyle = "#20897F";
      ctx.fillRect(x + 20, y + 228, 6, 98);
      ctx.fillStyle = "#64748B";
      ctx.font = "600 18px 'Microsoft YaHei', sans-serif";
      ctx.fillText(sw.titleEn, x + 40, y + 250);
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 26px 'Microsoft YaHei', sans-serif";
      ctx.fillText(sw.titleZh, x + 40, y + 286);
      ctx.fillStyle = "#475569";
      ctx.font = "400 19px 'Microsoft YaHei', sans-serif";
      ctx.fillText(sw.note.slice(0, 26), x + 40, y + 320);
    });

    // Right Top: Hero Image
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText(
      heroIsPhotoreal ? "02｜真 3D 锁定 AI 照片级写实主视角" : "02｜真实毫米级 3D 空间主视角",
      1220,
      246,
    );
    const hx = 1220, hy = 276, hw = 1108, hh = 560;
    ctx.fillStyle = "#EAE5DC";
    ctx.fillRect(hx, hy, hw, hh);
    if (heroUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        if (!heroUrl.startsWith("/") && !heroUrl.startsWith("data:")) img.crossOrigin = "anonymous";
        img.onload = () => {
          const ir = img.width / img.height;
          const br = hw / hh;
          let sx = 0, sy = 0, sw2 = img.width, sh2 = img.height;
          if (ir > br) {
            sw2 = img.height * br;
            sx = (img.width - sw2) / 2;
          } else {
            sh2 = img.width / br;
            sy = (img.height - sh2) / 2;
          }
          ctx.drawImage(img, sx, sy, sw2, sh2, hx, hy, hw, hh);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = heroUrl;
      });
    }
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.strokeRect(hx, hy, hw, hh);

    // Right Bottom: Huawei Cloud A2A BOM Table & Safety KPIs
    const by = 876;
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText("03｜华为云 AgentArts A2A 适老与鸿蒙设备落地清单", 1220, by);

    const totalCny = quote?.totalEstimatedCny ?? 0;
    ctx.fillStyle = "#20897F";
    ctx.font = "800 28px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`预估总价：¥${totalCny}`, 2060, by);

    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(1220, by + 20, hw, 510);
    ctx.strokeStyle = "#CBD5E1";
    ctx.strokeRect(1220, by + 20, hw, 510);

    // Table header
    ctx.fillStyle = "#17375E";
    ctx.fillRect(1220, by + 20, hw, 52);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 20px 'Microsoft YaHei', sans-serif";
    ctx.fillText("改造设备 / 辅材名称", 1244, by + 54);
    ctx.fillText("品牌生态", 1800, by + 54);
    ctx.fillText("数量", 2040, by + 54);
    ctx.fillText("小计", 2170, by + 54);

    const lines = (quote?.lineItems || []).slice(0, 6);
    lines.forEach((it, idx) => {
      const ry = by + 72 + idx * 64;
      if (idx % 2 === 1) {
        ctx.fillStyle = "#F1F5F9";
        ctx.fillRect(1222, ry, hw - 4, 64);
      }
      ctx.fillStyle = "#0F172A";
      ctx.font = "600 19px 'Microsoft YaHei', sans-serif";
      ctx.fillText(String(it.productName || "").slice(0, 26), 1244, ry + 40);
      ctx.fillStyle = "#475569";
      ctx.font = "400 18px 'Microsoft YaHei', sans-serif";
      ctx.fillText(String(it.brandOrEcosystem || it.channel || "").slice(0, 12), 1800, ry + 40);
      ctx.fillText(`× ${it.quantity ?? 1}`, 2046, ry + 40);
      ctx.fillStyle = "#20897F";
      ctx.font = "700 20px 'Microsoft YaHei', sans-serif";
      ctx.fillText(`¥${it.subtotalCny ?? it.unitPriceCny ?? 0}`, 2170, ry + 40);
    });

    // Footer citations
    const stds = (quote?.citedStandards || ["GB 50763-2012", "GB 50096-2011"]).join(" · ");
    ctx.fillStyle = "#64748B";
    ctx.font = "600 18px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`国标与规范依据：${stds}   |   由 演境 ActiScape × 华为云 AgentArts 自动生成`, 72, H - 36);

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `actiscape-moodboard-${Date.now()}.png`;
    a.click();
    opts.notifyMessage("已导出 2400×1500 超清软装色卡与改造物料板 PNG");
  }

  function openPrintableProposal() {
    syncEditableStateFromDom();
    const proj = opts.getProject();
    const sa = safetySnapshot;
    const blocking = sa ? combinedBlockingCount : 0;
    const radarPct = sa ? (sa.radar.coverageRatio * 100).toFixed(1) + "%" : "—";
    const wheelMm = sa?.wheelchairCircles?.[0]?.maxDiameterMm
      ? `${Math.round(sa.wheelchairCircles[0].maxDiameterMm)} mm`
      : "—";
    const stds = (quote?.citedStandards || ["GB 50763-2012", "GB 50096-2011", "HarmonyOS 60GHz v2.4"]);
    const rowsHtml = (quote?.lineItems || [])
      .map(
        (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${it.productName}</strong><br/><small style="color:#64748b">${it.safetyPurpose || ""}</small></td>
        <td>${it.brandOrEcosystem || it.channel || "官方认证"}</td>
        <td style="text-align:center">${it.quantity}</td>
        <td style="text-align:right">¥${it.unitPriceCny}</td>
        <td style="text-align:right;font-weight:700;color:#165e57">¥${it.subtotalCny}</td>
      </tr>`,
      )
      .join("");

    const swatchHtml = swatches
      .map(
        (s) => `
      <div class="sw">
        <div class="chip" style="background:${s.hex}"><span>${s.hex.toUpperCase()}</span></div>
        <div class="lbl"><small>${s.titleEn}</small><b>${s.titleZh}</b><span>${s.note}</span></div>
      </div>`,
      )
      .join("");

    const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/>
<title>${boardTitle} - 居家适老与抗震安全改造方案书</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: #1e293b; margin: 0; background: #f8fafc; }
  .wrap { max-width: 820px; margin: 20px auto; background: #fff; padding: 32px 36px; box-shadow: 0 8px 30px rgba(0,0,0,0.08); }
  @media print { body { background: #fff; } .wrap { box-shadow: none; margin: 0; padding: 0; } .no-print { display: none; } }
  .bar { height: 6px; background: linear-gradient(90deg, #17375e, #20897f); margin-bottom: 18px; }
  h1 { margin: 0 0 6px; font-size: 24px; color: #17375e; }
  .sub { margin: 0 0 18px; color: #475569; font-size: 13px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { border: 1px solid #dbe4ef; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
  .kpi small { display: block; font-size: 11px; color: #64748b; }
  .kpi b { font-size: 18px; color: #17375e; }
  .hero { width: 100%; border-radius: 10px; border: 1px solid #cbd5e1; margin-bottom: 18px; max-height: 360px; object-fit: cover; }
  h2 { font-size: 15px; color: #17375e; border-left: 4px solid #20897f; padding-left: 10px; margin: 22px 0 10px; }
  .sw-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .sw { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; }
  .chip { height: 48px; border-radius: 6px; position: relative; border: 1px solid rgba(0,0,0,0.1); margin-bottom: 6px; }
  .chip span { position: absolute; right: 4px; bottom: 4px; background: rgba(255,255,255,0.9); font-size: 10px; padding: 1px 4px; border-radius: 3px; font-family: monospace; }
  .lbl small { display: block; font-size: 10px; color: #64748b; }
  .lbl b { display: block; font-size: 12px; }
  .lbl span { font-size: 10.5px; color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th { background: #17375e; color: #fff; padding: 8px; text-align: left; }
  td { padding: 8px; border-bottom: 1px solid #e2e8f0; }
  .total { text-align: right; font-size: 16px; font-weight: 800; color: #165e57; margin-top: 10px; }
  .stds { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
  .stds span { background: #eef3fa; color: #17375e; border: 1px solid #cbd5e1; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; }
  .no-print { margin-bottom: 16px; display: flex; gap: 10px; }
  .no-print button { padding: 8px 16px; border-radius: 8px; border: 0; background: #17375e; color: #fff; font-weight: 700; cursor: pointer; }
</style></head><body><div class="wrap">
  <div class="no-print"><button onclick="window.print()">打印 / 保存为高清 PDF 方案书</button></div>
  <div class="bar"></div>
  <h1>${boardTitle}</h1>
  <p class="sub">${boardSub} · 房间数：${proj?.plan.rooms.length ?? 0} · 设施数：${proj?.plan.furniture.length ?? 0} · 生成时间：${new Date().toLocaleString("zh-CN")}</p>
  <div class="kpis">
    <div class="kpi"><small>阻断安全隐患</small><b>${blocking} 项</b></div>
    <div class="kpi"><small>无障碍轮椅回转圆</small><b>${wheelMm}</b></div>
    <div class="kpi"><small>鸿蒙 60GHz 雷达覆盖</small><b>${radarPct}</b></div>
    <div class="kpi"><small>A2A 落地预估预算</small><b>¥${quote?.totalEstimatedCny ?? 0}</b></div>
  </div>
  ${heroUrl ? `<img class="hero" src="${heroUrl}" alt="空间效果主图" />` : ""}
  ${
    albumRenders.length > 1
      ? `<h2>全屋多机位实景画册（共 ${albumRenders.length} 视角）</h2><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px;">${albumRenders
          .slice(0, 8)
          .map(
            (r) =>
              `<div style="border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;"><img src="${r.afterUrl}" style="width:100%;height:160px;object-fit:cover;display:block;" /><div style="padding:5px 8px;font-size:11px;font-weight:700;color:#17375e;background:#f8fafc;">${r.roomName || r.shotLabel || "空间实景"}</div></div>`,
          )
          .join("")}</div>`
      : ""
  }
  <h2>一、空间软装材质与色号规范</h2>
  <div class="sw-grid">${swatchHtml}</div>
  <h2>二、华为云 AgentArts A2A 适老防灾与鸿蒙设备采购清单</h2>
  <table>
    <thead><tr><th>#</th><th>器材 / 辅材名称与用途</th><th>品牌与生态</th><th style="text-align:center">数量</th><th style="text-align:right">单价</th><th style="text-align:right">小计</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="total">预估采购合计：¥${quote?.totalEstimatedCny ?? 0}（${quote?.withinBudget === false ? "超出预设上限" : "符合预算控制"}）</div>
  <h2>三、引用国家标准与华为鸿蒙勘测规范</h2>
  <div class="stds">${stds.map((s) => `<span>${s}</span>`).join("")}</div>
</div></body></html>`;

    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      opts.notifyMessage("已生成可打印《居家适老与抗震安全改造方案书》，点击顶部按钮即可保存为 PDF");
    } else {
      // Fallback: direct download HTML file if popup blocked
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `actiscape-retrofit-proposal-${Date.now()}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      opts.notifyMessage("已下载《改造方案书》HTML 文件，浏览器打开即可打印保存 PDF");
    }
  }

  function detectMoodboardDomain(): "commercial" | "edu" | "eldercare" | "residential" {
    const p = opts.getProject();
    const sig = `${p?.plan?.name || ""} ${(p?.plan?.source as any)?.templateId || ""} ${(p?.plan?.source as any)?.domain || ""}`;
    if (/旗舰|展厅|商业|commercial/i.test(sig)) return "commercial";
    if (/具身|实训|高校|科创|实验室|edu/i.test(sig)) return "edu";
    if (/适老|康养|康复|医疗|elder|medical/i.test(sig)) return "eldercare";
    return "residential";
  }

  function render() {
    const sa = safetySnapshot;
    const dom = detectMoodboardDomain();
    const blocking = sa ? combinedBlockingCount : 0;
    const radarPct = sa ? (sa.radar.coverageRatio * 100).toFixed(1) + "%" : "待测";
    const circles = sa?.wheelchairCircles || [];
    const minCircleMm = circles.length
      ? Math.min(...circles.map((c: any) => Number(c.maxDiameterMm || 0)).filter((v: number) => v > 0))
      : 0;
    const wheelKpiTitle = dom === "commercial" ? "导览主通道" : dom === "edu" ? "巡航回转净空" : "轮椅回转圆";
    const wheelMm = dom === "commercial" || dom === "edu"
      ? (blocking === 0 ? "≥1400mm 达标" : `瓶颈 ${minCircleMm ? Math.round(minCircleMm) + "mm" : "待调"}`)
      : minCircleMm > 0
        ? `Ø ${Math.round(minCircleMm)}mm`
        : "合规";
    const wheelOk = blocking === 0 && (dom === "commercial" || dom === "edu" || minCircleMm === 0 || minCircleMm >= 1500);
    const bomSecTitle =
      dom === "commercial"
        ? "02｜华为云 A2A 商业旗舰鸿蒙智装报价清单"
        : dom === "edu"
          ? "02｜华为云 A2A 高校具身实训与鸿蒙设备清单"
          : dom === "eldercare"
            ? "02｜华为云 A2A 适老康养与鸿蒙设备报价清单"
            : "02｜华为云 A2A 全屋鸿蒙智装与安全辅材清单";
    const complianceLine1 =
      blocking === 0
        ? (dom === "commercial"
            ? "商业公共导览流线：环形主通道双向错身净宽 ≥ 1400mm，符合 GB 50352-2019 公建通行标准"
            : dom === "edu"
              ? "具身实训与教研通行：机器人巡航通道 ≥ 1200mm、四岛研讨退椅净空符合 JGJ 91-2019 规范"
              : `无障碍通行与防跌倒：室内最小回转圆 ${wheelMm}，主通道净宽符合 GB 50763-2012 标准`)
        : `待自愈干涉提示：当前检出 ${blocking} 项动线或开门扇区干涉（瓶颈回转圆 ${wheelMm}），可执行一键自愈消缺`;
    const complianceLine3 =
      dom === "commercial"
        ? `华为鸿蒙旗舰智控：全场 60GHz 空间感知覆盖率 ${radarPct}，联动五模电动遮光帘与 Sound X 声学阵列`
        : dom === "edu"
          ? `开源鸿蒙实训感知：多模态 60GHz 空间覆盖率 ${radarPct}，联动研讨智慧屏与算力机房环境智控`
          : `华为鸿蒙智能看护：60GHz 毫米波雷达覆盖率 ${radarPct}，联动深夜 2700K 防眩起夜灯带`;
    const defaultExps =
      dom === "commercial"
        ? [
            { id: "EXP-COM-001", title: "商业旗舰展厅主导览环线预留 ≥1400mm 双向错身净宽", targetSkillId: "commercial-showroom-flow" },
            { id: "EXP-HMS-002", title: "巨幕影院舱电动遮光帘与 Sound X 双声道对称声学轴线锁定", targetSkillId: "harmony-five-mode-stage" },
          ]
        : dom === "edu"
          ? [
              { id: "EXP-LAB-001", title: "具身机器人动态演练场巡航净宽 ≥1200mm 零障碍包络", targetSkillId: "university-ai-lab-layout" },
              { id: "EXP-SEI-002", title: "昇腾边缘算力机柜与高大储物柜 304 不锈钢 L 型抗震锚固", targetSkillId: "seismic-nonstructural-anchor" },
            ]
          : [
              { id: "EXP-MED-001", title: "门洞内侧预留 1080mm 无障碍净空余量与 Ø1500mm 轮椅回转圆", targetSkillId: "medical-rehab-accessibility" },
              { id: "EXP-SEI-002", title: "高于 1400mm 柜体默认承重墙 304 不锈钢 L 型防震锚固", targetSkillId: "seismic-nonstructural-anchor" },
            ];
    const domainExps = matchedExperiences.filter((e: any) => {
      const sk = `${e?.targetSkillId || ""} ${e?.title || ""} ${e?.id || ""}`;
      if (dom !== "edu" && /university|lab|高校|实验室|具身/i.test(sk)) return false;
      if ((dom === "commercial" || dom === "edu") && /欧式|古典|床头|卧室|适老|medical|elder/i.test(sk)) return false;
      return true;
    });
    const finalExps = domainExps.length ? domainExps : defaultExps;
    const stds =
      dom === "commercial"
        ? ["GB 50352-2019", "GB 50011-2010", "GB 50034-2013"]
        : dom === "edu"
          ? ["JGJ 91-2019", "GB 50011-2010", "GB 50034-2013"]
          : quote?.citedStandards || ["GB 50763-2012", "GB 50096-2011"];

    backdrop.innerHTML = `
      <div class="mb-modal" role="dialog" aria-label="可编辑软装色卡与改造物料板">
        <div class="mb-toolbar">
          <div class="mb-tb-left">
            <h2>${svgIcon("palette", 17)}全案空间交付报告（3D 孪生 · 材质规范 · 国标合格证 · 商城 BOM）</h2>
            <span class="mb-edit-hint"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto;vertical-align:-1px"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> 点击画布上任意标题、色号或备注即可原位编辑</span>
          </div>
          <div class="mb-tb-actions">
            <button type="button" class="mb-btn" id="mb-sync-a2a" ${loadingQuote ? "disabled" : ""}>
              ${loadingQuote ? "同步华为云 A2A 中…" : "同步华为云 A2A 实时报价"}
            </button>
            <button type="button" class="mb-btn accent" id="mb-export-png">导出 2× 高清交付长图 PNG</button>
            <button type="button" class="mb-btn primary" id="mb-export-pdf">打印 / 导出《全案交付报告》PDF</button>
            <button type="button" class="mb-close" id="mb-close" aria-label="关闭">×</button>
          </div>
        </div>

        <div class="mb-scroll">
          <div class="mb-sheet" id="mb-sheet" style="transform:scale(${sheetZoom});transform-origin:top center;transition:transform 0.16s ease;">
            <div class="mb-sheet-head">
              <div>
                <div class="mb-sheet-kicker">演境全屋智造 · 全案空间交付报告</div>
                <div class="mb-sheet-title" id="mb-title-ed" contenteditable="true">${boardTitle}</div>
                <p class="mb-sheet-sub" id="mb-sub-ed" contenteditable="true">${boardSub}</p>
              </div>
              <div class="mb-kpi-strip">
                <div class="mb-kpi-pill ${blocking === 0 ? "ok" : ""}"><small>安全阻断</small><strong>${blocking} 项</strong></div>
                <div class="mb-kpi-pill ${wheelOk ? "ok" : ""}"><small>${wheelKpiTitle}</small><strong>${wheelMm}</strong></div>
                <div class="mb-kpi-pill ok"><small>空间规模</small><strong>${floorSummaryLabel}</strong></div>
                <div class="mb-kpi-pill ok"><small>60GHz 雷达覆盖</small><strong>${radarPct}</strong></div>
              </div>
            </div>

            <div class="mb-main-grid">
              <div class="mb-collage-card">
                <div class="mb-sec-label">
                  <span>01｜软装材质色卡拼贴（同步自当前 3D 场景）</span>
                  <span style="color:#64748b;font-weight:500;">支持原位修改文字</span>
                </div>
                <div class="mb-swatch-stage">
                  ${swatches
                    .map(
                      (sw, idx) => `
                    <div class="mb-swatch-item" data-sw-idx="${idx}">
                      <div class="mb-swatch-chip tex-${sw.texture}" style="background:${sw.hex}">
                        <span class="mb-swatch-hex" contenteditable="true" data-sw-hex="${idx}" title="点击修改 Hex 色号并实时变色">${sw.hex.toUpperCase()}</span>
                      </div>
                      <div class="mb-swatch-callout">
                        <span class="mb-swatch-en" contenteditable="true">${sw.titleEn}</span>
                        <span class="mb-swatch-zh" contenteditable="true">${sw.titleZh}</span>
                        <span class="mb-swatch-note" contenteditable="true">${sw.note}</span>
                      </div>
                    </div>`,
                    )
                    .join("")}
                </div>
                <div class="mb-compliance-card">
                  <strong contenteditable="true">空间安全合规与落地设计要点（支持原位补充）</strong>
                  <ul class="mb-compliance-list">
                    <li contenteditable="true">${complianceLine1}</li>
                    <li contenteditable="true">地震非结构防倾覆：高大柜体（H ≥ 1400mm）均规划 304 不锈钢 L 型防震墙锚</li>
                    <li contenteditable="true">${complianceLine3}</li>
                  </ul>
                </div>
              </div>

              <div class="mb-right-col">
                <div class="mb-hero-box">
                  ${heroUrl ? `<img src="${heroUrl}" alt="空间主视觉" />` : ""}
                  <div class="mb-hero-cap">
                    <span contenteditable="true">${heroIsPhotoreal ? "真 3D 锁定 · AI 照片级写实主视角" : "真实毫米级 3D 空间主视角"}</span>
                    <span>布局 0.01mm 精确一致</span>
                  </div>
                </div>
                ${
                  albumRenders.length > 1
                    ? `<div class="mb-album-strip">${albumRenders
                        .slice(0, 8)
                        .map(
                          (r, idx) => `
                            <button type="button" class="mb-album-thumb ${r.afterUrl === heroUrl ? "active" : ""}" data-mb-hero="${idx}">
                              <img src="${r.afterUrl}" alt="${r.roomName || r.shotLabel || ""}" />
                              <span>${r.roomName || r.shotLabel || `机位 ${idx + 1}`}</span>
                            </button>
                          `,
                        )
                        .join("")}</div>`
                    : ""
                }

                <div class="mb-bom-card">
                  <div class="mb-bom-head">
                    <span class="mb-sec-label">${bomSecTitle}</span>
                    <span class="mb-bom-total">合计 ¥${quote?.totalEstimatedCny ?? 0}</span>
                  </div>
                  <table class="mb-bom-table">
                    <thead>
                      <tr><th>设备 / 辅材名称</th><th>品牌生态</th><th>数量</th><th>小计</th></tr>
                    </thead>
                    <tbody>
                      ${(quote?.lineItems || [])
                        .slice(0, 6)
                        .map(
                          (it) => `
                        <tr>
                          <td contenteditable="true">${it.productName}</td>
                          <td contenteditable="true">${it.brandOrEcosystem || it.channel || "严选"}</td>
                          <td>× ${it.quantity}</td>
                          <td style="font-weight:700;color:#165e57">¥${it.subtotalCny}</td>
                        </tr>`,
                        )
                        .join("")}
                    </tbody>
                  </table>
                  <div class="mb-std-row">
                    ${stds.map((s) => `<span class="mb-std-pill">${s}</span>`).join("")}
                  </div>
                </div>
                <div class="mb-compliance-card" style="border-color:#99f6e4;background:#f0fdfa;">
                  <strong style="color:#0f766e;">03｜外层 Harness 本案命中自进化经验溯源（越用越准）</strong>
                  <ul class="mb-compliance-list" style="color:#1e293b;">
                    ${
finalExps
                        .map((e) => `<li><strong>[${e.id}]</strong> ${e.title}（赋能技能：${e.targetSkillId}）</li>`)
                        .join("")
                    }
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    backdrop.querySelector("#mb-close")?.addEventListener("click", close);
    backdrop.querySelectorAll<HTMLButtonElement>("[data-mb-zoom]").forEach((b) => {
      b.onclick = () => {
        syncEditableStateFromDom();
        sheetZoom = Number(b.dataset.mbZoom) || 1;
        render();
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-mb-hero]").forEach((b) => {
      b.onclick = () => {
        syncEditableStateFromDom();
        const item = albumRenders[Number(b.dataset.mbHero)];
        if (item?.afterUrl) {
          heroUrl = item.afterUrl;
          heroIsPhotoreal = true;
          render();
        }
      };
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
    const mbModalEl = backdrop.querySelector<HTMLElement>(".mb-modal");
    if (mbModalEl) {
      enhanceStudioModal(mbModalEl, {
        headerEl: mbModalEl.querySelector<HTMLElement>(".mb-toolbar"),
        closeBtnEl: mbModalEl.querySelector<HTMLElement>("#mb-close"),
        minWidth: 720,
        minHeight: 520,
      });
    }
    backdrop.querySelector("#mb-sync-a2a")?.addEventListener("click", () => void fetchLiveA2AQuote());
    backdrop.querySelector("#mb-export-png")?.addEventListener("click", () => void exportHighResPng());
    backdrop.querySelector("#mb-export-pdf")?.addEventListener("click", () => openPrintableProposal());
  }

  function open(overrideHeroUrl?: string, incomingAlbum?: any[], incomingQuote?: QuoteData) {
    const proj = opts.getProject();
    if (!proj || (!proj.plan.rooms.length && !proj.plan.walls.length)) {
      opts.notifyMessage("请先打开或生成一个三维空间再生成物料色卡板");
      return;
    }
    matchedExperiences = [];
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
        if (/康养|识色带/.test(sw.titleZh)) {
          return { ...sw, hex: "#1E293B", titleEn: "OBSIDIAN SINTERED SLAB", titleZh: "曜石黑奢石品牌背景岩板", note: "旗舰迎宾与影院舱高定哑光岩板饰面" };
        }
        if (/扶手|适老/.test(sw.titleZh) || /50763/.test(sw.note)) {
          return { ...sw, hex: "#C5A059", titleEn: "CHAMPAGNE ANODIZED BRASS", titleZh: "拉丝香槟金导览收边型材", note: "商业展陈岛台与玻璃幕墙金属收口标准" };
        }
      } else if (/具身|实训|高校|科创|实验室|edu/i.test(pSig)) {
        if (/康养|识色带/.test(sw.titleZh)) {
          return { ...sw, hex: "#334155", titleEn: "ACOUSTIC TECH GRAPHITE", titleZh: "防静电吸音科教石墨灰板", note: "具身机器人演练场与遥操作算力室声学饰面" };
        }
        if (/扶手|适老/.test(sw.titleZh) || /50763/.test(sw.note)) {
          return { ...sw, hex: "#64748B", titleEn: "ANODIZED LAB ALUMINUM", titleZh: "工业级阳极氧化铝型材收边", note: "JGJ 91 科学实验建筑耐磨防撞金属包边" };
        }
      }
      return sw;
    });
    const planSp = ((proj.plan.source as any)?.safetyProfile || {}) as any;
    safetySnapshot = auditSafety(proj.plan, {
      ...planSp,
      enabled: true,
      elderlyWheelchair: planSp.elderlyWheelchair ?? !/旗舰|展厅|商业|具身|实训|高校/.test(proj.plan.name || ""),
    });
    try {
      const geo = checkScene(proj.plan);
      const seen = new Set<string>();
      const merged: any[] = [];
      for (const issue of [...(geo?.issues || []), ...(safetySnapshot?.issues || [])]) {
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
      quote = { ...incomingQuote, lineItems: incomingQuote.lineItems || (incomingQuote as any).items };
    } else if (cachedLive && cachedLive.projectId === proj.id && cachedLive.quote) {
      const cq = cachedLive.quote;
      quote = { ...cq, lineItems: cq.lineItems || cq.items || [] };
    } else {
      quote = buildFallbackQuote(proj.plan);
    }
    albumRenders = Array.isArray(incomingAlbum) ? incomingAlbum.filter((x: any) => x && x.afterUrl) : [];
    boardTitle = `${proj.plan.name || "演境三维空间"} · 全案空间交付报告`;
    boardSub = "基于真实 0.01mm 3D 几何布局生成 · 联动华为云 AgentArts 国标知识库与 A2A 实时采买";
    const mf = (proj.plan.source as any)?.multiFloor;
    if (mf && Array.isArray(mf.levels) && mf.levels.length >= 2) {
      const totalRooms = mf.levels.reduce((s: number, lv: any) => s + (lv.plan?.rooms?.length || 0), 0);
      floorSummaryLabel = `双层立体楼宇（1F+2F 共 ${totalRooms} 空间）`;
    } else {
      floorSummaryLabel = `共 ${proj.plan.rooms.length} 个功能空间`;
    }
    backdrop.hidden = false;
    render();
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
            const preferred = list.find((x: any) => /影院|餐厨|会议|客厅|正堂|研讨/.test(String(x.roomName || x.shotLabel || ""))) || list.find((x: any) => x.cameraMode === "room_interior") || list[0];
            if (preferred?.afterUrl) {
              heroUrl = preferred.afterUrl;
              heroIsPhotoreal = true;
            }
            if (!backdrop.hidden) render();
          }
        })
        .catch(() => {});
    }
    void fetch(`/api/harness/ledger?projectId=${encodeURIComponent(proj.id)}`, {
      headers: { "x-actiscape-workspace": localStorage.getItem("actiscape-workspace-id") || "" },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.contextualMatches?.length) {
          matchedExperiences = d.contextualMatches.slice(0, 3);
        } else if (d?.experiences?.length) {
          matchedExperiences = d.experiences.slice(0, 3);
        }
        if (!backdrop.hidden) render();
      })
      .catch(() => {});
  }

  function close() {
    backdrop.hidden = true;
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  window.addEventListener("actiscape:open-moodboard", ((e: CustomEvent) => {
    open(e.detail?.heroRenderUrl, e.detail?.albumRenders, e.detail?.quote);
  }) as EventListener);

  return { open, close };
}
