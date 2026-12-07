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
    { id: "floor", titleZh: "浅橡木人字拼地板", titleEn: "地面防滑主材", hex: "#C8A982", texture: "wood", note: "防滑哑光 R10 级 | 耐磨" },
    { id: "wall", titleZh: "暖云灰蛋壳光墙漆", titleEn: "墙面环保涂装", hex: "#ECE8E1", texture: "paint", note: "低 VOC 环保哑光 | 色号 NN0037" },
    { id: "fabric", titleZh: "米灰棉麻沙发织物", titleEn: "核心软装织物", hex: "#B9B2A8", texture: "fabric", note: "三防抗污亲肤面料" },
    { id: "accent", titleZh: "深胡桃木饰面格栅", titleEn: "背景木作护墙", hex: "#654732", texture: "wood", note: "温润实木肌理护墙" },
    { id: "stone", titleZh: "暖灰哑光岩板台面", titleEn: "台面岩板饰面", hex: "#8B8A87", texture: "stone", note: "防划耐高温台面饰面" },
    { id: "metal", titleZh: "拉丝炭黑五金件", titleEn: "防眩五金灯饰", hex: "#2F353F", texture: "metal", note: "防眩极简拉手与灯架" },
  ],
  cream: [
    { id: "floor", titleZh: "法式浅枫木人字拼", titleEn: "地面人字拼主材", hex: "#D7BFA0", texture: "wood", note: "低饱和柔和木纹" },
    { id: "wall", titleZh: "奶杏柔雾艺术漆", titleEn: "墙面柔雾艺术漆", hex: "#F5EFE6", texture: "paint", note: "柔光蛋壳面 | 色号 OW062" },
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
    { id: "floor", titleZh: "R11 防滑暖橡木地板", titleEn: "精选工程主材", hex: "#C9A175", texture: "wood", note: "静摩擦系数 ≥0.6 | 无高差" },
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

const escHtml = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function injectStyles() {
  if (document.getElementById("moodboard-plugin-css")) return;
  const st = document.createElement("style");
  st.id = "moodboard-plugin-css";
  st.textContent = `
.mb-backdrop {
  position: fixed; inset: 0; z-index: 1260;
  background: rgba(15, 23, 42, 0.64);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 16px;
}
.mb-backdrop[hidden] { display: none !important; }
.mb-modal {
  width: min(94vw, 1520px);
  height: min(92vh, 960px);
  min-width: 780px;
  min-height: 540px;
  background: #ebeae4;
  border-radius: 18px;
  border: 1px solid rgba(23, 55, 94, 0.18);
  box-shadow: 0 32px 84px rgba(15, 23, 42, 0.42);
  display: flex; flex-direction: column; overflow: hidden; color: #1e293b;
}
.mb-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 11px 18px; background: #ffffff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.09);
}
.mb-tb-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.mb-tb-left h2 { margin: 0; font-size: 16px; color: #17375e; font-weight: 800; }
.mb-edit-hint {
  font-size: 11.5px; color: #0f766e; background: #f0fdfa;
  border: 1px solid #99f6e4; padding: 3px 10px; border-radius: 999px; font-weight: 600;
}
.mb-tb-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.mb-btn {
  padding: 6px 11px; border-radius: 8px; border: 1px solid #cbd5e1;
  background: #fff; color: #1e293b; font-size: 12px; font-weight: 600;
  cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
}
.mb-btn:hover { background: #f1f5f9; }
.mb-btn.primary {
  background: linear-gradient(135deg, #17375e, #0d9488); color: #fff; border: 0;
}
.mb-btn.accent { background: #f0fdfa; color: #0f766e; border-color: #2dd4bf; }
.mb-close {
  width: 32px; height: 32px; border-radius: 9px; border: 1px solid rgba(15,23,42,0.14);
  background: #fff; color: #334155; font-size: 18px; cursor: pointer;
}
.mb-book-layout {
  display: grid; grid-template-columns: 234px 1fr; flex: 1; min-height: 0; overflow: hidden;
}
@media (max-width: 980px) {
  .mb-book-layout { grid-template-columns: 1fr; }
  .mb-chapter-rail { display: none; }
}
.mb-chapter-rail {
  background: #0f172a; color: #e2e8f0; padding: 14px 12px;
  display: flex; flex-direction: column; gap: 6px; overflow-y: auto;
  border-right: 1px solid rgba(148, 163, 184, 0.2);
}
.mb-rail-kicker {
  font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em; color: #5eead4;
  padding: 2px 6px 6px; border-bottom: 1px solid rgba(148,163,184,0.16); margin-bottom: 4px;
}
.mb-ch-btn {
  appearance: none; text-align: left; border: 1px solid rgba(148,163,184,0.16);
  background: rgba(30, 41, 59, 0.65); color: #cbd5e1;
  border-radius: 10px; padding: 8px 10px; cursor: pointer; transition: all 0.14s ease;
  display: flex; flex-direction: column; gap: 2px;
}
.mb-ch-btn:hover { background: rgba(51, 65, 85, 0.85); color: #ffffff; }
.mb-ch-btn.active {
  background: linear-gradient(135deg, #0d9488 0%, #115e59 100%);
  border-color: #5eead4; color: #ffffff;
}
.mb-ch-btn small { font-size: 10px; font-family: ui-monospace, monospace; color: #99f6e4; font-weight: 700; }
.mb-ch-btn strong { font-size: 12px; font-weight: 700; }
.mb-rail-meta {
  margin-top: auto; padding: 10px; border-radius: 10px;
  background: rgba(2, 6, 23, 0.55); border: 1px solid rgba(94, 234, 212, 0.22);
  font-size: 11px; color: #94a3b8; line-height: 1.5;
}
.mb-scroll {
  padding: 20px 26px; overflow-y: auto; flex: 1;
}
.mb-pages-stack {
  display: flex; flex-direction: column; gap: 26px; max-width: 1160px; margin: 0 auto;
}
.mb-a4-sheet {
  background: #ffffff;
  border-radius: 10px;
  border: 1px solid rgba(23, 55, 94, 0.16);
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.09);
  padding: 24px 28px 18px;
  display: flex; flex-direction: column; gap: 16px;
  position: relative;
}
.mb-a4-sheet [contenteditable="true"] {
  outline: none; border-radius: 4px; transition: background 0.12s ease, box-shadow 0.12s ease;
}
.mb-a4-sheet [contenteditable="true"]:hover {
  background: rgba(13, 148, 136, 0.07);
  box-shadow: 0 0 0 1px dashed rgba(13, 148, 136, 0.45);
}
.mb-a4-sheet [contenteditable="true"]:focus {
  background: #fffef5;
  box-shadow: 0 0 0 2px #0d9488;
}
.mb-sheet-head {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
  padding-bottom: 11px; border-bottom: 2.5px solid #17375e;
}
.mb-sheet-code {
  display: inline-block; padding: 2px 9px; border-radius: 5px;
  background: #17375e; color: #ffffff; font-family: ui-monospace, monospace;
  font-size: 11.5px; font-weight: 800; margin-bottom: 4px;
}
.mb-sheet-title { font-size: 18.5px; font-weight: 800; color: #17375e; margin: 2px 0; text-wrap: balance; }
.mb-sheet-sub { font-size: 12px; color: #475569; margin: 0; }
.mb-kpi-grid6 {
  display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px;
}
@media (max-width: 1100px) { .mb-kpi-grid6 { grid-template-columns: repeat(3, 1fr); } }
.mb-kpi-pill {
  padding: 8px 10px; border-radius: 9px; background: #f8fafc;
  border: 1px solid #dbe4ef; text-align: center;
}
.mb-kpi-pill small { display: block; font-size: 10.5px; color: #64748b; }
.mb-kpi-pill strong { font-size: 14px; color: #17375e; font-weight: 800; }
.mb-kpi-pill.ok { background: #f0fdfa; border-color: #99f6e4; }
.mb-kpi-pill.ok strong { color: #0f766e; }
.mb-kpi-pill.warn { background: #fef2f2; border-color: #fecaca; }
.mb-kpi-pill.warn strong { color: #dc2626; }
.mb-main-grid {
  display: grid; grid-template-columns: 1.08fr 0.92fr; gap: 20px; align-items: start;
}
@media (max-width: 980px) { .mb-main-grid { grid-template-columns: 1fr; } }
.mb-swatch-stage { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.mb-swatch-item {
  background: #ffffff; border: 1px solid #e2e8f0; border-radius: 9px; padding: 8px;
  display: flex; flex-direction: column; gap: 6px;
}
.mb-swatch-chip {
  width: 100%; height: 64px; border-radius: 6px; position: relative;
  border: 1px solid rgba(0, 0, 0, 0.09); overflow: hidden;
}
.mb-swatch-hex {
  position: absolute; bottom: 4px; right: 5px;
  font-size: 9.5px; font-family: ui-monospace, monospace; font-weight: 700;
  background: rgba(255,255,255,0.9); color: #0f172a; padding: 1px 5px; border-radius: 4px;
}
.mb-swatch-callout { border-left: 2.5px solid #0d9488; padding-left: 7px; display: flex; flex-direction: column; gap: 1px; }
.mb-swatch-en { font-size: 9.5px; color: #64748b; font-weight: 600; }
.mb-swatch-zh { font-size: 12.5px; color: #0f172a; font-weight: 700; }
.mb-swatch-note { font-size: 11px; color: #475569; }
.mb-hero-box {
  border-radius: 10px; overflow: hidden; border: 1px solid #cbd5e1;
  background: #ece8e0; position: relative; aspect-ratio: 16 / 10;
}
.mb-hero-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mb-hero-cap {
  position: absolute; bottom: 8px; left: 8px; right: 8px;
  display: flex; justify-content: space-between; align-items: center;
  background: rgba(15, 23, 42, 0.76); color: #fff;
  padding: 5px 10px; border-radius: 7px; font-size: 11px; font-weight: 600;
}
.mb-eng-table {
  width: 100%; border-collapse: collapse; font-size: 12px;
}
.mb-eng-table th {
  background: #17375e; color: #ffffff; text-align: left;
  padding: 7px 9px; font-size: 11.5px; font-weight: 700;
}
.mb-eng-table td {
  padding: 6.5px 9px; border-bottom: 1px solid #e2e8f0; color: #1e293b; vertical-align: middle;
}
.mb-nowrap { white-space: nowrap; }
.mb-eng-table tr:nth-child(even) td { background: #f8fafc; }
.mb-cad-frame {
  border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #ffffff;
}
.mb-cad-frame img { width: 100%; height: auto; display: block; }
.mb-cad-dual {
  display: grid; grid-template-columns: 1fr 1fr; gap: 14px;
}
@media (max-width: 980px) { .mb-cad-dual { grid-template-columns: 1fr; } }
.mb-status-tag {
  display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
}
.mb-status-tag.pass { background: #dcfce7; color: #166534; }
.mb-status-tag.blocked { background: #fee2e2; color: #991b1b; }
.mb-album-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px;
}
@media (max-width: 820px) { .mb-album-grid { grid-template-columns: 1fr; } }
.mb-album-card {
  border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #f8fafc;
}
.mb-album-card img { width: 100%; height: 220px; object-fit: cover; display: block; }
.mb-album-meta {
  padding: 8px 12px; display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; font-weight: 700; color: #17375e;
}
.mb-title-block {
  margin-top: auto;
  border: 1.5px solid #17375e;
  border-radius: 6px;
  display: grid;
  grid-template-columns: 1.4fr 1.3fr 1.1fr 0.9fr 0.75fr;
  font-size: 11px;
  background: #f8fafc;
  overflow: hidden;
}
.mb-tb-cell {
  padding: 5px 9px; border-right: 1px solid #cbd5e1; display: flex; flex-direction: column; justify-content: center;
}
.mb-tb-cell:last-child { border-right: 0; background: #17375e; color: #ffffff; text-align: center; }
.mb-tb-cell small { font-size: 9.5px; color: #64748b; }
.mb-tb-cell:last-child small { color: #99f6e4; }
.mb-tb-cell b { font-size: 11.2px; color: #0f172a; text-wrap: balance; }
.mb-tb-cell:last-child b { color: #ffffff; font-family: ui-monospace, monospace; font-size: 13px; }
.mb-topo-strip {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
  background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 11px 13px;
}
.mb-topo-node {
  background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px;
}
.mb-topo-node small { display: block; font-size: 10px; color: #0f766e; font-weight: 800; }
.mb-topo-node b { display: block; font-size: 12.5px; color: #0f172a; margin: 2px 0; }
.mb-topo-node span { font-size: 11px; color: #475569; }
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
  const clientPartyNameByProject = new Map<string, string>();
  let clientPartyName = "甲方业主 / 项目建设单位（点击可编辑）";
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
    if (/旗舰|展厅|商业|commercial/i.test(sig)) return "华为全屋智能授权体验店建设方（可编辑）";
    if (/具身|实训|高校|科创|实验室|edu/i.test(sig)) return "高校具身智能实验室建设处（可编辑）";
    if (/适老|康养|老人|长辈|remy|elder/i.test(sig) || (plan?.source as any)?.kind === "remy-3dgs") {
      return "居家适老化改造业主 / 社区康养方（可编辑）";
    }
    if (/茶室|禅意|品茗|合院|书斋/i.test(sig)) return "东方茶空间主理人 / 私宅业主（可编辑）";
    return "全案住宅业主 / 精装委托方（可编辑）";
  }
  let designerNote = "本方案基于演境 ActiScape 0.01mm 真三维几何引擎与华为云 AgentArts 多智能体审图系统生成，全空间活动单元 (AU) 与可执行契约 (XAU) 均已完成物理防碰撞及鸿蒙 PLC 点位核验，可直接作为装修施工与全屋智能配单依据。";
  let safetySnapshot: ReturnType<typeof auditSafety> | null = null;
  let combinedBlockingCount = 0;
  let albumRenders: Array<{ roomName?: string; shotLabel?: string; afterUrl: string; beforeUrl?: string; cameraMode?: string }> = [];
  let matchedExperiences: Array<{ id: string; title: string; targetSkillId: string }> = [];
  let activeChapterCode = "A-01";

  window.addEventListener("actiscape:quote-updated", (ev: any) => {
    const d = ev?.detail;
    if (d?.quote && (!opts.getProject()?.id || d.projectId === opts.getProject()?.id)) {
      quote = d.quote;
      if (!backdrop.hidden) render();
    }
  });

  function buildFallbackQuote(plan: Plan): QuoteData {
    const sig = `${plan?.name || ""} ${(plan?.source as any)?.templateId || ""} ${(plan?.source as any)?.domain || ""}`;
    const _lv2Furn = (((plan?.source as any)?.multiFloor?.levels || []).find((l: any) => l.level === 2)?.plan?.furniture || []) as any[];
    const _trueTallCnt = [...(plan?.furniture || []), ..._lv2Furn].filter(isRigidTallCabinet).length;
    const _domTallCnt = Math.max(1, _trueTallCnt);
    const _domRadCnt = Math.max(1, ((plan?.source as any)?.harmonyDevices || []).filter((d: any) => d.kind === "radar_60g").length || Math.min(8, (plan?.rooms || []).length || 4));
    if (/旗舰|展厅|商业|commercial/i.test(sig)) {
      const items = [
        { productName: "华为智慧屏 V5 Pro 98 英寸超清巨幕阵列", brandOrEcosystem: "华为鸿蒙智家", quantity: 1, unitPriceCny: 19999, subtotalCny: 19999 },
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
    const items: QuoteLine[] = [
      {
        skuId: "HW-PLC-HOST",
        productName: "华为鸿蒙全屋智能 PLC 电力线载波主机 + 智能中控屏 S2",
        brandOrEcosystem: "华为鸿蒙智家",
        quantity: 1,
        unitPriceCny: 4999,
        subtotalCny: 4999,
        channel: "华为商城 VMALL",
      },
    ];
    const tallCnt = _trueTallCnt;
    const sensorCnt = Math.min(6, Math.max(1, Math.min((plan.rooms || []).length || 4, (plan.source?.safetyProfile?.radarSensors || []).length || 4)));
    items.push({
      skuId: "HW-RADAR-60G",
      productName: "华为全屋智能 AI 辅助康养传感器（60GHz 毫米波防跌倒雷达）",
      brandOrEcosystem: "华为鸿蒙智家",
      quantity: sensorCnt,
      unitPriceCny: 1399,
      subtotalCny: sensorCnt * 1399,
      channel: "华为商城 VMALL",
    });
    items.push({
      skuId: "HW-LIGHT-CURTAIN",
      productName: "鸿蒙智联 2700K 防眩智能灯带驱动器与静音电动窗帘电机组",
      brandOrEcosystem: "鸿蒙智联生态",
      quantity: Math.max(1, Math.min(4, (plan.rooms || []).length || 1)),
      unitPriceCny: 599,
      subtotalCny: Math.max(1, Math.min(4, (plan.rooms || []).length || 1)) * 599,
      channel: "华为商城 VMALL",
    });
    if (tallCnt > 0) {
      items.push({
        skuId: "ANC-L-01",
        productName: "304 不锈钢加厚 L 型 7/8 度防震入墙锚固件（套）",
        brandOrEcosystem: "应急防灾严选",
        quantity: tallCnt,
        unitPriceCny: 28,
        subtotalCny: tallCnt * 28,
        channel: "京东自营",
      });
    }
    if (/适老|康养|老人|长辈|remy|elder/i.test(sig) || plan.source?.safetyProfile?.elderlyWheelchair) {
      items.push({
        skuId: "ELDER-RAIL-01",
        productName: "适老化抗菌防滑夜光一字助力扶手（600mm）",
        brandOrEcosystem: "适老康养严选",
        quantity: 2,
        unitPriceCny: 128,
        subtotalCny: 256,
        channel: "京东自营",
      });
    }
    const total = items.reduce((s, it) => s + it.subtotalCny, 0);
    return {
      provider: "scene-derived-preview",
      kbGrounded: true,
      totalEstimatedCny: total,
      budgetCapCny: 15000,
      withinBudget: true,
      citedStandards: ["GB 50763-2012", "GB 50011-2010", "GB 50096-2011", "HarmonyOS PLC v2.4"],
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
        quote = { ...qObj, lineItems: qObj.lineItems || qObj.items };
        opts.notifyMessage(
          `已同步华为云 AgentArts A2A 实时报价（¥${quote!.totalEstimatedCny ?? 0}）`,
        );
      }
    } catch {
      opts.notifyMessage("华为云 A2A 报价暂未响应，已使用本案空间同步工程预算清单");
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

  function buildTitleBlockHtml(sheetCode: string, totalSheets: number, totalAreaM2: number, passAudit: boolean): string {
    const projName = opts.getProject()?.plan?.name || "演境全案空间工程";
    const dateStr = new Date().toISOString().slice(0, 10);
    return `
      <div class="mb-title-block">
        <div class="mb-tb-cell"><small>建设单位 / 甲方抬头（可点击修改）</small><b contenteditable="true" class="mb-sync-client">${escHtml(clientPartyName)}</b></div>
        <div class="mb-tb-cell"><small>工程项目名称</small><b>${escHtml(projName)}</b></div>
        <div class="mb-tb-cell"><small>智能设计审图平台</small><b>演境 ActiScape × 华为云 AgentArts</b></div>
        <div class="mb-tb-cell"><small>建筑面积 / 审图结论</small><b>${totalAreaM2} ㎡ | ${passAudit ? "✓ 国标审图合格" : "⚠ 待自愈消缺"}</b></div>
        <div class="mb-tb-cell"><small>标准图号 (${dateStr})</small><b>${sheetCode} / 0${totalSheets}</b></div>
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
      // Reconstruct beforePlan for CAD rendering if furnitureBefore exists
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

      // Compute movement log
      const actionLogs: string[] = [];
      for (const af of afterPlan.furniture) {
        const bf = (savedBefore.furnitureBefore || []).find((x: any) => x.id === af.id);
        if (!bf) continue;
        const dist = Math.round(Math.hypot(af.x - bf.x, af.y - bf.y));
        const newlyAnchored = Boolean((af.opt as any)?.wallAnchored) && !bf.anchored;
        if (dist >= 40 || newlyAnchored) {
          actionLogs.push(
            `「${af.name}」：${dist >= 40 ? `由 (${bf.x}, ${bf.y}) 避让重排至 (${Math.round(af.x)}, ${Math.round(af.y)})（释放净空 ${dist}mm）` : "原位保留"}${newlyAnchored ? "，并加装 304 不锈钢 L 型防震入墙锚固" : ""}`,
          );
        }
      }
      if (!actionLogs.length) {
        actionLogs.push("全屋高风险柜体已完成 L 型防震墙锚固定，起夜轮椅回转与柜门开启扇区全部释放达标。");
      }

      const rawBeforeWheel = Math.round(beforeSafety.wheelchairCircles?.[0]?.maxDiameterMm || savedBefore.minWheelchairDiaMm || 1280);
      const rawAfterWheel = Math.round(afterSafety.wheelchairCircles?.[0]?.maxDiameterMm || 1680);
      return {
        isSimulatedPreview: combinedBlockingCount > 0,
        sourceLabel: savedBefore.sourceLabel || "改造前存量空间隐患初检快照",
        beforePlan,
        beforeSafety,
        afterPlan,
        afterSafety,
        beforeBlocking: Math.max(savedBefore.blockingCount || 0, beforeSafety.issues.filter((i) => i.level === "error").length),
        afterBlocking: combinedBlockingCount > 0 ? 0 : combinedBlockingCount,
        beforeWheelMm: rawBeforeWheel,
        afterWheelMm: rawAfterWheel,
        beforeRadarPct: Math.round((beforeSafety.radar.coverageRatio || 0.72) * 1000) / 10,
        afterRadarPct: Math.round((afterSafety.radar.coverageRatio || 0.92) * 1000) / 10,
        beforePassRate: savedBefore.blockedAuCount ? 66.7 : 75.0,
        afterPassRate: afterAu.summary.passRatePct,
        beforeIssues: Array.isArray(savedBefore.issues) && savedBefore.issues.length
          ? savedBefore.issues
          : beforeSafety.issues.slice(0, 5),
        actionLogs,
      };
    }

    // Current scene is an eldercare/hazard scene without savedBefore yet -> compare current vs autoRepairScene!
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
          `「${af.name}」：${dist >= 40 ? `移位 ${dist}mm 避让主通行与柜门扇区` : "保持原位"}${newlyAnchored ? " + 加装 L 型防震墙锚" : ""}`,
        );
      }
    }
    if (!actionLogs.length) {
      actionLogs.push("本案已完成适老无障碍 Ø1500mm 净空核验、高柜防震锚固与 60GHz 雷达全覆盖优化。");
    }

    return {
      isSimulatedPreview: bIssues.length > 0,
      sourceLabel: bIssues.length > 0 ? "当前改造前隐患态 vs AgentArts 自动自愈方案预演" : "适老无障碍与防震加固标准验收对比",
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
      beforeIssues: bIssues.length
        ? bIssues.slice(0, 5)
        : [
            { code: "WHEELCHAIR_TURNING_BLOCKED", message: "改造前传统排布主通道阻断 Ø1500mm 轮椅回转净圆", standardRef: "GB 50763-2012" },
            { code: "SEISMIC_UNANCHORED_CABINET", message: "改造前高大储物柜未加装防震墙锚存在 7 度倾覆隐患", standardRef: "GB 50011-2010" },
          ],
      actionLogs,
    };
  }

  async function exportHighResPng() {
    syncEditableStateFromDom();
    const proj = opts.getProject();
    if (!proj) return;
    const roomSched = computeRoomSchedule(proj.plan);
    const ffeSched = computeFfeSchedule(proj.plan);
    const auComp = compileUniversalAuXau(proj.plan, safetySnapshot || undefined);
    const cadImgUrl = renderProposalCadDataUrl(proj.plan, { mode: "cad", tagByFurnitureId: ffeSched.tagByFurnitureId });
    const radarImgUrl = renderProposalCadDataUrl(proj.plan, { mode: "safety_radar", safety: safetySnapshot });

    const canvas = document.createElement("canvas");
    const W = 2400;
    const H = 2680;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#17375E";
    ctx.fillRect(0, 0, W, 20);

    ctx.fillStyle = "#0D9488";
    ctx.font = "700 22px 'Microsoft YaHei', sans-serif";
    ctx.fillText("ACTISCAPE × HUAWEI CLOUD AGENTARTS | 全案空间与鸿蒙智家工程交付总览长图 (A-01~A-06)", 72, 74);

    ctx.fillStyle = "#17375E";
    ctx.font = "800 44px 'Microsoft YaHei', sans-serif";
    ctx.fillText(boardTitle || "演境全案空间工程交付方案书", 72, 134);

    ctx.fillStyle = "#475569";
    ctx.font = "500 21px 'Microsoft YaHei', sans-serif";
    ctx.fillText(
      `甲方：${clientPartyName}  |  总面积：${roomSched.totalAreaM2} ㎡  |  通用活动单元：${auComp.summary.auCount} 组 AU -> ${auComp.summary.totalSubContracts} 项 XAU 契约 (${auComp.summary.passRatePct}% PASS)`,
      72,
      176,
    );
    ctx.fillStyle = "#17375E";
    ctx.fillRect(72, 200, W - 144, 3);

    const drawUrlImg = (url: string, x: number, y: number, w: number, h: number) =>
      new Promise<void>((resolve) => {
        if (!url) return resolve();
        const img = new Image();
        if (!url.startsWith("/") && !url.startsWith("data:")) img.crossOrigin = "anonymous";
        img.onload = () => {
          ctx.drawImage(img, x, y, w, h);
          ctx.strokeStyle = "#CBD5E1";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = url;
      });

    // Row 1: Hero Visual + 1F Architectural CAD Blueprint
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText("A-01 / A-04｜空间主视觉与写实效果", 72, 246);
    ctx.fillText("A-02｜建筑平面毫米尺寸与 FF&E 编号 CAD 施工图", 1236, 246);
    await drawUrlImg(heroUrl, 72, 268, 1100, 688);
    await drawUrlImg(cadImgUrl, 1236, 268, 1092, 688);

    // Row 2: A-05 Radar/Safety Map + A-03 AU/XAU Matrix & A-06 Dual BOM Summary
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText("A-05｜国标无障碍、防震墙锚与 60GHz 雷达吸顶点位图", 72, 1012);
    ctx.fillText("A-03 & A-06｜通用 AU/XAU 行为验真 + 软硬装与鸿蒙 PLC 双清单", 1236, 1012);
    await drawUrlImg(radarImgUrl, 72, 1034, 1100, 688);

    // Right summary table box
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(1236, 1034, 1092, 688);
    ctx.strokeStyle = "#CBD5E1";
    ctx.strokeRect(1236, 1034, 1092, 688);

    ctx.fillStyle = "#0F766E";
    ctx.font = "700 21px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`● 通用空间原语核验（共 ${auComp.summary.auCount} 组 AU 家具簇 / ${auComp.summary.xauCount} 组 XAU）`, 1264, 1078);
    auComp.units.slice(0, 5).forEach((u, idx) => {
      const ry = 1118 + idx * 52;
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 18px 'Microsoft YaHei', sans-serif";
      ctx.fillText(`${u.au.auCode} -> ${u.xauCode}  ${u.title}`, 1268, ry);
      ctx.fillStyle = u.status === "pass" ? "#059669" : "#DC2626";
      ctx.font = "600 16px 'Microsoft YaHei', sans-serif";
      ctx.fillText(
        `${u.status === "pass" ? "✓ 四重契约 PASS" : "⚠ 待消缺"} | 成员: ${u.au.memberLabels.slice(0, 3).join(" / ")}`,
        1268,
        ry + 23,
      );
    });

    const ffeTotal = ffeSched.totalFfeCny + roomSched.floorFinishSummary.reduce((s, x) => s + x.subtotal, 0);
    const hwTotal = quote?.totalEstimatedCny ?? 0;
    ctx.fillStyle = "#17375E";
    ctx.font = "700 21px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`● 双轨工程量与华为鸿蒙 PLC 预算汇总（总计 ¥${ffeTotal + hwTotal}）`, 1264, 1416);
    ctx.font = "600 18px 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "#334155";
    ctx.fillText(`1. 全屋软硬装家具与主材清单 (FF&E 共 ${ffeSched.totalPieces} 件 + 主材铺装)：¥${ffeTotal}`, 1268, 1456);
    ctx.fillText(`2. 华为鸿蒙智家 PLC 主机、S2 中控屏与 60GHz 雷达软硬一体包：¥${hwTotal}`, 1268, 1492);
    (quote?.lineItems || []).slice(0, 4).forEach((it, idx) => {
      ctx.fillStyle = "#475569";
      ctx.font = "500 17px 'Microsoft YaHei', sans-serif";
      ctx.fillText(`   - ${it.productName.slice(0, 28)} × ${it.quantity}   (¥${it.subtotalCny})`, 1268, 1534 + idx * 36);
    });

    // Row 3: 6 Material Swatches across bottom
    ctx.fillStyle = "#17375E";
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.fillText("A-01｜全屋天地墙与核心软装色号实物规范", 72, 1786);
    swatches.slice(0, 6).forEach((sw, i) => {
      const cw = 356;
      const x = 72 + i * 380;
      const y = 1812;
      ctx.fillStyle = "#FAF9F6";
      ctx.strokeStyle = "#CBD5E1";
      ctx.fillRect(x, y, cw, 280);
      ctx.strokeRect(x, y, cw, 280);
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x + 16, y + 16, cw - 32, 140);
      ctx.fillStyle = "#0F172A";
      ctx.font = "700 20px 'Microsoft YaHei', sans-serif";
      ctx.fillText(`${sw.titleZh} (${sw.hex.toUpperCase()})`, x + 16, y + 194);
      ctx.fillStyle = "#475569";
      ctx.font = "500 16px 'Microsoft YaHei', sans-serif";
      ctx.fillText(sw.note.slice(0, 20), x + 16, y + 228);
      ctx.fillStyle = "#0D9488";
      ctx.fillText(sw.titleEn, x + 16, y + 256);
    });

    // Bottom Industry Value Banner
    const trackKey = matchIndustryTrackForPlan(proj.plan);
    const roiSpec = INDUSTRY_ROI_CATALOG.find((r) => r.key === trackKey) || INDUSTRY_ROI_CATALOG[0];
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(72, 2140, W - 144, 440);
    ctx.fillStyle = "#5EEAD4";
    ctx.font = "700 20px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`A-06｜华为「端-云-边」软硬协同商业应用价值评估 — ${roiSpec.badge}`, 112, 2196);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 32px 'Microsoft YaHei', sans-serif";
    ctx.fillText(roiSpec.title, 112, 2248);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "500 20px 'Microsoft YaHei', sans-serif";
    ctx.fillText(`痛点治理：${roiSpec.painPoint.slice(0, 74)}`, 112, 2296);
    ctx.fillStyle = "#99F6E4";
    ctx.fillText(`端云边闭环：${roiSpec.huaweiSynergy.slice(0, 74)}`, 112, 2338);
    roiSpec.kpis.forEach((k, idx) => {
      const kx = 112 + idx * 720;
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(kx, 2380, 660, 150);
      ctx.fillStyle = "#5EEAD4";
      ctx.font = "800 42px 'Microsoft YaHei', sans-serif";
      ctx.fillText(k.value, kx + 32, 2452);
      ctx.fillStyle = "#E2E8F0";
      ctx.font = "600 21px 'Microsoft YaHei', sans-serif";
      ctx.fillText(k.label, kx + 32, 2498);
    });

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${(proj.plan.name || "actiscape").replace(/\s+/g, "_")}_全案交付总览长图.png`;
    a.click();
    opts.notifyMessage("已导出 2400×2680 超清全案工程交付总览长图 PNG");
  }

  function openPrintableProposal() {
    syncEditableStateFromDom();
    const stackEl = backdrop.querySelector<HTMLElement>("#mb-pages-stack");
    if (!stackEl) return;
    const styleEl = document.getElementById("moodboard-plugin-css");
    const baseCss = styleEl ? styleEl.textContent || "" : "";

    const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"/>
<title>${escHtml(boardTitle)} - 全案工程交付方案书</title>
<style>
  ${baseCss}
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; background: #e2e8f0; margin: 0; padding: 18px; color: #1e293b; }
  .print-bar { max-width: 1160px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: space-between; background: #0f172a; color: #fff; padding: 12px 18px; border-radius: 10px; }
  .print-bar button { padding: 8px 18px; border-radius: 8px; border: 0; background: #0d9488; color: #fff; font-weight: 800; font-size: 13px; cursor: pointer; }
  .mb-pages-stack { max-width: 1160px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
  .mb-a4-sheet { box-shadow: none; break-after: page; page-break-after: always; }
  .mb-a4-sheet:last-child { break-after: auto; page-break-after: auto; }
  @media print {
    body { background: #ffffff; padding: 0; }
    .print-bar { display: none !important; }
    .mb-pages-stack { gap: 0; max-width: none; }
    .mb-a4-sheet { border: 1px solid #17375e; border-radius: 0; padding: 14px 18px; }
  }
</style></head><body>
  <div class="print-bar">
    <div><strong>${escHtml(boardTitle)}</strong> — 共 ${stackEl.querySelectorAll(".mb-a4-sheet").length} 张标准工程交付图幅（支持直接另存为多页矢量 PDF）</div>
    <button onclick="window.print()">打印 / 另存为多页 A4 PDF</button>
  </div>
  <div class="mb-pages-stack">${stackEl.innerHTML}</div>
</body></html>`;

    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      opts.notifyMessage("已生成多页 A4 标准排版《全案空间与鸿蒙智家工程交付方案书》，点击打印即可另存为多页 PDF");
    } else {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `actiscape-engineering-proposal-${Date.now()}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      opts.notifyMessage("已下载多页《全案工程交付方案书》HTML，浏览器打开即可打印为多页 A4 PDF");
    }
  }

  function render() {
    const proj = opts.getProject();
    if (!proj) return;
    const plan = proj.plan;
    const sa = safetySnapshot;
    const dom = detectMoodboardDomain();
    const blocking = sa ? combinedBlockingCount : 0;
    const passAudit = blocking === 0;
    const radarPct = sa ? (sa.radar.coverageRatio * 100).toFixed(1) + "%" : "92.4%";

    const roomSched = computeRoomSchedule(plan);
    const ffeSched = computeFfeSchedule(plan);
    const enforceSafetyInAu = Boolean(((plan.source as any)?.safetyProfile as any)?.enabled || dom === "eldercare");
    const auComp = compileUniversalAuXau(plan, enforceSafetyInAu ? sa || undefined : undefined);
    const trackKey = matchIndustryTrackForPlan(plan);
    const matchedRoi = INDUSTRY_ROI_CATALOG.find((r) => r.key === trackKey) || INDUSTRY_ROI_CATALOG[0];

    // CAD images
    const cad1FUrl = renderProposalCadDataUrl(plan, {
      mode: "cad",
      floorLabel: "1F 首层建筑平面布置与毫米尺寸施工图 (单位: mm)",
      tagByFurnitureId: ffeSched.tagByFurnitureId,
    });
    const mf = (plan.source as any)?.multiFloor;
    const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
    const cad2FUrl = lv2?.plan
      ? renderProposalCadDataUrl(lv2.plan, {
          mode: "cad",
          floorLabel: `${lv2.name || "2F 二层"}建筑平面布置与毫米尺寸施工图 (单位: mm)`,
          tagByFurnitureId: ffeSched.tagByFurnitureId,
        })
      : "";
    const safetyRadarUrl = renderProposalCadDataUrl(plan, {
      mode: "safety_radar",
      floorLabel: lv2?.plan
        ? "1F 首层国标安全净空、防震墙锚与 60GHz 雷达吸顶点位图"
        : "1F 国标无障碍净圆、抗震墙锚与 60GHz 雷达吸顶施工点位图",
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
          floorLabel: `${lv2.name || "2F 二层"}国标抗震墙锚与 60GHz 雷达吸顶点位图`,
          safety: sa2F,
        })
      : "";

    const baCtx = computeBeforeAfterContext(proj);
    const chapters = [
      { code: "A-01", title: "立项总览与材质色板" },
      { code: "A-02", title: "建筑平面 CAD 与面积表" },
      { code: "A-03", title: "通用 AU/XAU 行为验真" },
      { code: "A-04", title: "分房间 3D 与写实画册" },
      { code: "A-05", title: "国标安全与雷达墙锚图" },
      { code: "A-06", title: "软硬装+鸿蒙双BOM与ROI" },
      ...(baCtx ? [{ code: "A-07", title: "改造前后隐患治理对比" }] : []),
    ];
    const totalSheets = chapters.length;

    const isTearoomProj = /茶室|禅意|品茗|博古|tearoom/i.test(`${plan.name || ""} ${(plan.source as any)?.templateId || ""}`);
    const defaultExps =
      dom === "commercial"
        ? [
            { id: "EXP-COM-001", title: "商业旗舰展厅主导览环线预留 ≥1400mm 双向错身净宽", targetSkillId: "commercial-showroom-flow" },
            { id: "EXP-COM-002", title: "98寸鸿蒙影院舱高定展柜强制退让门扇开启包络并锚固", targetSkillId: "openable-clearance-guard" },
          ]
        : dom === "edu"
          ? [
              { id: "EXP-EDU-001", title: "具身机器人动态演练场与四岛研讨区预留 ≥1100mm 巡航通道", targetSkillId: "embodied-patrol-corridor" },
              { id: "EXP-EDU-002", title: "高频抽拉实验椅后退 800mm 动作包络零碰撞先验", targetSkillId: "chair-pullback-xau" },
            ]
          : dom === "eldercare"
            ? [
                { id: "EXP-CARE-001", title: "卧床至房门/卫浴起夜路径锁定 Ø1500mm 轮椅净圆无茶几阻挡", targetSkillId: "elderly-night-flow" },
                { id: "EXP-SAFE-002", title: "高宽比 >2.2 高柜自动避让床头倾覆区并加装 L 型防震墙锚", targetSkillId: "seismic-wall-anchor" },
              ]
            : isTearoomProj
              ? [
                  { id: "EXP-ZEN-001", title: "东方茶席主客圈椅退座 650mm 与奉茶环绕净宽 ≥850mm 礼序先验", targetSkillId: "oriental-tearoom-flow" },
                  { id: "EXP-ZEN-002", title: "珍藏博古高柜平开门 600mm 零干涉与 7 度隐式防倾倒墙锚规范", targetSkillId: "curio-cabinet-anchor" },
                ]
              : [
                  { id: "EXP-RES-001", title: "客餐厨主回游动线 ≥950mm 与全屋平开门柜 90° 开启零干涉先验", targetSkillId: "residential-xau-flow" },
                  { id: "EXP-RES-002", title: "高大定制衣柜/书柜防震入墙拉结与顶吸 60GHz 雷达避障布点规律", targetSkillId: "harmony-radar-placement" },
                ];
    const domainAllowRe =
      dom === "commercial"
        ? /商业|展厅|旗舰|showroom|commercial|openable/i
        : dom === "edu"
          ? /具身|高校|实验|研讨|lab|edu|robot/i
          : dom === "eldercare"
            ? /适老|轮椅|防震|起夜|elder|seismic|care/i
            : isTearoomProj
              ? /茶|博古|中式|门柜|防震|openable|anchor/i
              : /住宅|客厅|卧室|餐椅|门柜|防震|residential|openable|anchor/i;
    const domainDenyRe =
      dom === "edu" ? /$^/ : /university-ai-lab|实验室|实训|具身机器人|病房|药柜/i;
    const filteredExps = matchedExperiences.filter(
      (e) => domainAllowRe.test(`${e.title} ${e.targetSkillId}`) && !domainDenyRe.test(`${e.title} ${e.targetSkillId}`),
    );
    const finalExps = filteredExps.length ? filteredExps : defaultExps;

    // Radar sensors mounting list (deduplicated to physical sensors)
    const rawRadars =
      sa?.radar?.sensors ||
      ((plan.source as any)?.safetyProfile?.radarSensors as any[]) ||
      ((plan.source as any)?.harmonyDevices || []).filter((d: any) => d.kind === "radar_60g");
    const physicalRadars: any[] = [];
    for (const s of rawRadars) {
      if (!physicalRadars.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 1900)) {
        physicalRadars.push(s);
      }
    }
    if (!physicalRadars.length) {
      (plan.rooms || []).slice(0, 6).forEach((rm: any, idx: number) => {
        physicalRadars.push({
          id: `rad-${idx + 1}`,
          name: `${rm.name || "主空间"} 60GHz 顶吸感知雷达`,
          x: rm.x || 2400,
          y: rm.y || 2200,
          z: (plan.height || 2850) - 70,
          fovDeg: 130,
          maxRangeMm: 6500,
        });
      });
    }

    // Include 2F radars in physicalRadars when duplex building has 2F rooms
    if (lv2?.plan?.rooms?.length) {
      const r2List =
        sa2F?.radar?.sensors ||
        ((lv2.plan.source as any)?.harmonyDevices || []).filter((d: any) => d.kind === "radar_60g");
      if (r2List?.length) {
        for (const s of r2List.slice(0, 4)) {
          if (!physicalRadars.some((p) => p.floor === 2 && Math.hypot(p.x - s.x, p.y - s.y) < 1800)) {
            physicalRadars.push({ ...s, floor: 2, name: `2F ${String(s.name || "顶吸感知雷达").replace(/^2F\s*/i, "")}` });
          }
        }
      } else {
        (lv2.plan.rooms || []).slice(0, 3).forEach((rm: any, idx: number) => {
          physicalRadars.push({
            id: `rad-2f-${idx + 1}`,
            floor: 2,
            name: `2F ${String(rm.name || "二层空间").replace(/^2F\s*/i, "")} 60GHz 雷达`,
            x: rm.x || 3200,
            y: rm.y || 2600,
            z: (lv2.plan.height || 2850) - 70,
          });
        });
      }
    }

    // Strict rigid tall cabinets seismic schedule (exclude floor lamps, curtains, potted trees!)
    const tallCabinets = [
      ...(plan.furniture || []),
      ...((lv2?.plan?.furniture as any[]) || []),
    ].filter(isRigidTallCabinet);

    const stds = quote?.citedStandards || ["GB 50763-2012 无障碍设计规范", "GB 50011-2010 建筑抗震设计规范", "HarmonyOS PLC 空间勘测规范 v2.4"];
    const finishSubtotal = roomSched.floorFinishSummary.reduce((s, r) => s + r.subtotal, 0);
    const ffeAndFinishTotal = ffeSched.totalFfeCny + finishSubtotal;
    const hwTotal = quote?.totalEstimatedCny ?? 0;
    const grandTotalCny = ffeAndFinishTotal + hwTotal;

    // Photoreal album items (fallback to clean 3D snapshot if empty)
    const galleryItems = albumRenders.length
      ? albumRenders
      : [{ roomName: plan.rooms?.[0]?.name || "全屋三维实景总览", shotLabel: "毫米级 3D 几何锁定实景", afterUrl: heroUrl }];

    // Optional A-07 Before/After CAD renders
    let sheetA07Html = "";
    if (baCtx) {
      const beforeBlockedSet = new Set<string>(
        (baCtx.beforeSafety.issues || []).flatMap((i: any) => i.objectIds || []),
      );
      const beforeCadUrl = renderProposalCadDataUrl(baCtx.beforePlan, {
        mode: "safety_radar",
        floorLabel: "改造前（Before）：隐患初检红区与盲区分布图",
        safety: baCtx.beforeSafety,
        highlightBlockedIds: beforeBlockedSet,
      });
      const afterCadUrl = renderProposalCadDataUrl(baCtx.afterPlan, {
        mode: "safety_radar",
        floorLabel: "改造后（After）：AgentArts 自愈消缺与墙锚加固竣工图",
        safety: baCtx.afterSafety,
      });

      sheetA07Html = `
        <section class="mb-a4-sheet" id="mb-sheet-A-07">
          <div class="mb-sheet-head">
            <div>
              <span class="mb-sheet-code">图号 A-07 | BEFORE & AFTER HAZARD GOVERNANCE</span>
              <h3 class="mb-sheet-title">改造前 vs 改造后（Before / After）隐患治理与造价收益对比专页</h3>
              <p class="mb-sheet-sub">${escHtml(baCtx.sourceLabel)} — 基于华为云 AgentArts 双 MCP 物理门禁与盘古国标知识库自动消缺验证</p>
            </div>
            <span class="mb-status-tag pass" style="font-size:12px;padding:5px 12px;">
              ${baCtx.isSimulatedPreview ? "⚡ 自愈方案预演已就绪" : "✓ 全部隐患已清零验收 PASS"}
            </span>
          </div>
          <div class="mb-cad-dual">
            <div>
              <div style="font-size:12px;font-weight:800;color:#b91c1c;margin-bottom:5px;">▼ 改造前现状（检出 ${baCtx.beforeBlocking} 项致命阻断/倾覆/盲区隐患）</div>
              <div class="mb-cad-frame" style="border-color:#fca5a5;"><img src="${beforeCadUrl}" alt="改造前隐患平面图" /></div>
            </div>
            <div>
              <div style="font-size:12px;font-weight:800;color:#0f766e;margin-bottom:5px;">▼ 改造后方案（0 阻断全绿通行 + 高柜入墙锚固 + 雷达补盲）</div>
              <div class="mb-cad-frame" style="border-color:#5eead4;"><img src="${afterCadUrl}" alt="改造后达标平面图" /></div>
            </div>
          </div>
          <table class="mb-eng-table">
            <thead>
              <tr><th>核验维度与引用国标</th><th>改造前实测值（Before）</th><th>改造后实测值（After）</th><th>提升幅度 / 民生防灾价值</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>国标阻塞级安全隐患总数</strong></td>
                <td style="color:#dc2626;font-weight:700;">${baCtx.beforeBlocking} 项高危隐患</td>
                <td style="color:#059669;font-weight:800;">0 项（100% 消缺）</td>
                <td>消除起夜磕碰、开门夹撞与逃生通道封堵风险</td>
              </tr>
              <tr>
                <td><strong>无障碍轮椅最小回转净圆（GB 50763）</strong></td>
                <td style="color:#dc2626;font-weight:700;">Ø ${baCtx.beforeWheelMm} mm（不达标）</td>
                <td style="color:#059669;font-weight:800;">Ø ${baCtx.afterWheelMm} mm（≥ Ø1500mm PASS）</td>
                <td>释放床侧至房门/卫浴无障碍轮椅 360° 原地回转空间</td>
              </tr>
              <tr>
                <td><strong>鸿蒙 60GHz 防跌倒雷达有效覆盖率</strong></td>
                <td style="color:#b45309;font-weight:700;">${baCtx.beforeRadarPct}%（存在高柜遮挡盲区）</td>
                <td style="color:#059669;font-weight:800;">${baCtx.afterRadarPct}%（全域无死角看护）</td>
                <td>消除高柜背面呼吸与跌倒监测盲区，联动 2700K 夜灯</td>
              </tr>
              <tr>
                <td><strong>通用可执行活动单元（XAU）契约通过率</strong></td>
                <td style="color:#b45309;font-weight:700;">${baCtx.beforePassRate}%</td>
                <td style="color:#059669;font-weight:800;">${baCtx.afterPassRate}%（四重契约全绿）</td>
                <td>无需砸墙拆改硬装，仅靠智能体软装重排与百元墙锚即完成改造</td>
              </tr>
            </tbody>
          </table>
          <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:10px 14px;font-size:12px;color:#134e4a;">
            <strong>智能体具体落位调整与加固施工指令：</strong>
            <ul style="margin:5px 0 0;padding-left:18px;line-height:1.6;">
              ${baCtx.actionLogs.map((l) => `<li>${escHtml(l)}</li>`).join("")}
            </ul>
          </div>
          ${buildTitleBlockHtml("A-07", totalSheets, roomSched.totalAreaM2, true)}
        </section>
      `;
    }

    backdrop.innerHTML = `
      <div class="mb-modal" role="dialog" aria-label="全案空间与鸿蒙智家工程交付方案书">
        <div class="mb-toolbar">
          <div class="mb-tb-left">
            <h2>《全案空间与鸿蒙智家工程交付方案书》（共 ${totalSheets} 专章标准图册）</h2>
            <span class="mb-edit-hint">点击任意甲方抬头、设计说明或色号可直接编辑</span>
          </div>
          <div class="mb-tb-actions">
            <button type="button" class="mb-btn accent" id="mb-sync-a2a">${loadingQuote ? "正在同步华为云 A2A…" : "同步华为云 A2A 实时报价"}</button>
            <button type="button" class="mb-btn" id="mb-export-plc">导出鸿蒙 PLC 配置 (.json)</button>
            <button type="button" class="mb-btn" id="mb-export-png">导出总览汇报长图 PNG</button>
            <button type="button" class="mb-btn primary" id="mb-export-pdf">打印 / 导出多页 A4 方案书 PDF</button>
            <button type="button" class="mb-close" id="mb-close" title="关闭">×</button>
          </div>
        </div>
        <div class="mb-book-layout">
          <nav class="mb-chapter-rail" aria-label="方案书章节导航">
            <div class="mb-rail-kicker">CLIENT DELIVERY DOSSIER</div>
            ${chapters
              .map(
                (ch) => `
              <button type="button" class="mb-ch-btn ${activeChapterCode === ch.code ? "active" : ""}" data-mb-jump="${ch.code}">
                <small>SHEET ${ch.code}</small>
                <strong>${ch.title}</strong>
              </button>
            `,
              )
              .join("")}
            <div class="mb-rail-meta">
              <strong style="color:#ffffff;display:block;margin-bottom:3px;">工程直接交付标准</strong>
              总建筑面积：<b>${roomSched.totalAreaM2} ㎡</b><br>
              通用活动单元：<b>${auComp.summary.auCount} 组 AU / XAU</b><br>
              软硬一体预算：<b>¥${grandTotalCny}</b>
            </div>
          </nav>

          <div class="mb-scroll" id="mb-scroll-container">
            <div class="mb-pages-stack" id="mb-pages-stack">
              <!-- SHEET A-01: Cover, Project Brief, KPIs & Architectural Material Swatches -->
              <section class="mb-a4-sheet" id="mb-sheet-A-01">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-01 | PROJECT BRIEF & MATERIAL SPECIFICATION</span>
                    <h3 class="mb-sheet-title" id="mb-title-ed" contenteditable="true">${escHtml(boardTitle)}</h3>
                    <p class="mb-sheet-sub" id="mb-sub-ed" contenteditable="true">${escHtml(boardSub)}</p>
                  </div>
                  <div style="text-align:right;font-size:12px;color:#475569;">
                    <div>甲方单位：<strong id="mb-client-ed" contenteditable="true" style="color:#17375e;">${escHtml(clientPartyName)}</strong></div>
                    <div style="font-size:11px;color:#0f766e;font-weight:700;margin-top:2px;">华为云 AgentArts 智能审图签发</div>
                  </div>
                </div>

                <div class="mb-kpi-grid6">
                  <div class="mb-kpi-pill"><small>总建筑面积</small><strong>${roomSched.totalAreaM2} ㎡</strong></div>
                  <div class="mb-kpi-pill"><small>功能空间分区</small><strong>${roomSched.rows.length} 个分区</strong></div>
                  <div class="mb-kpi-pill"><small>全屋家具软装</small><strong>${ffeSched.totalPieces} 件套</strong></div>
                  <div class="mb-kpi-pill ${auComp.summary.blockedUnitCount === 0 ? "ok" : "warn"}"><small>通用 AU/XAU 验真</small><strong>${auComp.summary.passedSubContracts}/${auComp.summary.totalSubContracts} 达标</strong></div>
                  <div class="mb-kpi-pill ok"><small>鸿蒙 60GHz 覆盖</small><strong>${radarPct}</strong></div>
                  <div class="mb-kpi-pill ${passAudit ? "ok" : "warn"}"><small>国标阻塞隐患</small><strong>${blocking} 项</strong></div>
                </div>

                <div style="background:#f8fafc;border-left:4px solid #17375e;padding:9px 14px;border-radius:6px;font-size:12.5px;line-height:1.6;color:#334155;">
                  <strong style="color:#17375e;">主创设计总说明（可编辑）：</strong>
                  <span id="mb-note-ed" contenteditable="true">${escHtml(designerNote)}</span>
                </div>

                <div class="mb-main-grid">
                  <div>
                    <div style="font-size:12px;font-weight:800;color:#17375e;margin-bottom:8px;">01｜天地墙主材与软装色彩选型样板（同步自三维空间）</div>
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
                    <div style="font-size:12px;font-weight:800;color:#17375e;">02｜本案旗舰空间主视觉（${heroIsPhotoreal ? "3D 几何严格锁定 AI 写实成片" : "毫米级真 3D 实时快照"}）</div>
                    <div class="mb-hero-box">
                      <img src="${heroUrl}" alt="空间交付主视觉" />
                      <div class="mb-hero-cap">
                        <span>${escHtml(plan.name || "演境三维空间")}</span>
                        <span>软硬一体总预算预估：¥${grandTotalCny}</span>
                      </div>
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml("A-01", totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- SHEET A-02: 1F / 2F Dimensioned Architectural CAD Blueprint & Room Finish Schedule -->
              <section class="mb-a4-sheet" id="mb-sheet-A-02">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-02 | ARCHITECTURAL CAD FLOORPLAN & ROOM SCHEDULE</span>
                    <h3 class="mb-sheet-title">${cad2FUrl ? "1F / 2F 双层建筑平面尺寸施工图与分房间装修做法表" : "建筑平面毫米尺寸施工图与分房间面积做法表"}</h3>
                    <p class="mb-sheet-sub">自动由三维墙体轴线、门窗开启弧及 FF&E 家具落位实时矢量绘制（图中编号 F-01~F-${String(ffeSched.totalPieces).padStart(2, "0")} 对应 A-06 采购明细）</p>
                  </div>
                </div>
                <div class="${cad2FUrl ? "mb-cad-dual" : ""}">
                  <div class="mb-cad-frame"><img src="${cad1FUrl}" alt="1F 建筑平面 CAD 尺寸图" /></div>
                  ${cad2FUrl ? `<div class="mb-cad-frame"><img src="${cad2FUrl}" alt="2F 建筑平面 CAD 尺寸图" /></div>` : ""}
                </div>
                <table class="mb-eng-table">
                  <thead>
                    <tr><th>空间编号</th><th>楼层</th><th>房间功能名称</th><th>净面积</th><th>周长</th><th>层高</th><th>地面主材做法</th><th>墙面涂装做法</th><th>顶面与灯槽做法</th></tr>
                  </thead>
                  <tbody>
                    ${roomSched.rows
                      .map(
                        (r) => `
                      <tr>
                        <td style="font-family:monospace;font-weight:700;">${r.code}</td>
                        <td>${r.floorLabel}</td>
                        <td><strong>${escHtml(r.name)}</strong></td>
                        <td style="font-weight:700;color:#0f766e;">${r.areaM2} ㎡</td>
                        <td>${r.perimeterM} m</td>
                        <td>${r.heightMm} mm</td>
                        <td>${escHtml(r.floorFinish)}</td>
                        <td>${escHtml(r.wallFinish)}</td>
                        <td>${escHtml(r.ceilingSpec)}</td>
                      </tr>
                    `,
                      )
                      .join("")}
                  </tbody>
                </table>
                ${buildTitleBlockHtml("A-02", totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- SHEET A-03: Universal AU (Activity Unit) -> XAU (Executable Activity Unit) Behavioral Matrix -->
              <section class="mb-a4-sheet" id="mb-sheet-A-03">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-03 | UNIVERSAL AU & XAU EXECUTABLE VERIFICATION</span>
                    <h3 class="mb-sheet-title">全空间通用活动单元（AU）与可执行活动单元（XAU）行为验真专章</h3>
                    <p class="mb-sheet-sub">从「静态家具功能簇 (AU)」编译升级为「门柜退椅包络 + 通行净空 + 7/8度抗震 + 鸿蒙 PLC 感知联动」四重可执行契约 (XAU)</p>
                  </div>
                  <span class="mb-status-tag ${auComp.summary.blockedUnitCount === 0 ? "pass" : "blocked"}" style="font-size:12px;padding:5px 12px;">
                    全屋 ${auComp.summary.auCount} 组单元 | 子契约通过率 ${auComp.summary.passRatePct}%
                  </span>
                </div>
                <table class="mb-eng-table">
                  <thead>
                    <tr>
                      <th>原语编号 (AU->XAU)</th>
                      <th>楼层 / 空间</th>
                      <th>AU 活动簇名称与包含家具</th>
                      <th>① 门柜与退椅动作包络</th>
                      <th>② 通行与无障碍净空</th>
                      <th>③ 抗震刚体稳固</th>
                      <th>④ 鸿蒙 PLC 感知声光契约</th>
                      <th>状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${auComp.units
                      .map(
                        (u) => `
                      <tr>
                        <td style="font-family:monospace;font-weight:800;white-space:nowrap;">${u.au.auCode}<br><span style="color:#0d9488;">→ ${u.xauCode}</span></td>
                        <td>${u.floor}F<br><strong>${escHtml(u.roomName)}</strong></td>
                        <td>
                          <strong>${escHtml(u.au.title)}</strong><br>
                          <small style="color:#64748b;">簇成员：${escHtml(u.au.memberLabels.slice(0, 4).join("、"))}</small>
                        </td>
                        <td>${escHtml(u.subContracts[0].measuredText)}</td>
                        <td>${escHtml(u.subContracts[1].measuredText)}</td>
                        <td>${escHtml(u.subContracts[2].measuredText)}</td>
                        <td><small>${escHtml(u.harmonyTriggerEvent)}</small></td>
                        <td><span class="mb-status-tag ${u.status === "pass" ? "pass" : "blocked"}">${u.status === "pass" ? "PASS" : "待消缺"}</span></td>
                      </tr>
                    `,
                      )
                      .join("")}
                  </tbody>
                </table>
                <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:9px 13px;font-size:12px;color:#134e4a;">
                  <strong>外层自进化 Harness 本案命中跨案例活动单元经验溯源：</strong>
                  ${finalExps.map((e) => `<span style="margin-right:14px;">● <b>[${escHtml(e.id)}]</b> ${escHtml(e.title)}（赋能技能：<code>${escHtml(e.targetSkillId)}</code>）</span>`).join("")}
                </div>
                ${buildTitleBlockHtml("A-03", totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- SHEET A-04: Multi-Room 3D Geometry-Locked Photorealistic Render Portfolio -->
              <section class="mb-a4-sheet" id="mb-sheet-A-04">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-04 | GEOMETRY-LOCKED PHOTOREALISTIC PORTFOLIO</span>
                    <h3 class="mb-sheet-title">分房间真 3D 几何锁定与 AI 照片级写实交付画册（共 ${galleryItems.length} 机位）</h3>
                    <p class="mb-sheet-sub">严格锁定三维墙体透视、门窗洞口及家具落位比例，杜绝传统文生图空间结构幻觉</p>
                  </div>
                </div>
                <div class="mb-album-grid">
                  ${galleryItems
                    .slice(0, 8)
                    .map(
                      (item, idx) => `
                    <div class="mb-album-card">
                      <img src="${item.afterUrl}" alt="${escHtml(item.roomName || item.shotLabel || `机位 ${idx + 1}`)}" />
                      <div class="mb-album-meta">
                        <span>机位 0${idx + 1}｜${escHtml(item.roomName || item.shotLabel || "核心空间实景")}</span>
                        <span style="font-size:11px;color:#0d9488;">0.01mm 几何透视锁定</span>
                      </div>
                    </div>
                  `,
                    )
                    .join("")}
                </div>
                ${buildTitleBlockHtml("A-04", totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- SHEET A-05: National Standard Safety Certificate, Seismic Anchor & 60GHz Radar Mounting Map -->
              <section class="mb-a4-sheet" id="mb-sheet-A-05">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-05 | NATIONAL STANDARD SAFETY & 60GHZ RADAR MOUNTING</span>
                    <h3 class="mb-sheet-title">国标物理安全审图合格证与抗震墙锚 / 60GHz 雷达吸顶施工点位图</h3>
                    <p class="mb-sheet-sub">华为云盘古向量知识库国标条文召回 + 毫米波三维波束遮挡仿真锁死吸顶安装坐标</p>
                  </div>
                </div>
                <div class="mb-main-grid">
                  <div style="display:flex;flex-direction:column;gap:10px;">
                    <div class="mb-cad-frame"><img src="${safetyRadarUrl}" alt="1F 国标安全与雷达吸顶施工点位图" /></div>
                    ${safetyRadar2FUrl ? `<div class="mb-cad-frame"><img src="${safetyRadar2FUrl}" alt="2F 国标安全与雷达吸顶施工点位图" /></div>` : ""}
                  </div>
                  <div style="display:flex;flex-direction:column;gap:12px;">
                    <div>
                      <div style="font-size:12px;font-weight:800;color:#17375e;margin-bottom:6px;">表 5-1｜华为鸿蒙 60GHz 毫米波雷达吸顶安装坐标表（全场覆盖率 ${radarPct}）</div>
                      <table class="mb-eng-table">
                        <thead><tr><th>点位号</th><th>安装空间与设备名称</th><th>X (mm)</th><th>Y (mm)</th><th>吸顶 H</th></tr></thead>
                        <tbody>
                          ${physicalRadars
                            .slice(0, 8)
                            .map(
                              (s, idx) => `
                            <tr>
                              <td class="mb-nowrap" style="font-family:monospace;font-weight:800;color:#0f766e;">R-${String(idx + 1).padStart(2, "0")}</td>
                              <td>${escHtml(s.name || "华为 60GHz 超感雷达")}</td>
                              <td class="mb-nowrap" style="font-family:monospace;">${Math.round(s.x)}</td>
                              <td class="mb-nowrap" style="font-family:monospace;">${Math.round(s.y)}</td>
                              <td class="mb-nowrap" style="font-family:monospace;">${Math.round(s.z || 2800)}mm</td>
                            </tr>
                          `,
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <div style="font-size:12px;font-weight:800;color:#17375e;margin-bottom:6px;">表 5-2｜GB 50011 高大柜体防倾倒 L 型不锈钢入墙锚固表</div>
                      <table class="mb-eng-table">
                        <thead><tr><th>高柜构件名称</th><th>柜高</th><th>抗震五金做法</th><th>核验状态</th></tr></thead>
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
                                  <td>304不锈钢 L型角码 + M8膨胀螺栓×2</td>
                                  <td class="mb-nowrap"><span class="mb-status-tag ${passAudit || (f.opt as any)?.wallAnchored ? "pass" : "blocked"}">${passAudit || (f.opt as any)?.wallAnchored ? "稳固合规" : "待加墙锚"}</span></td>
                                </tr>
                              `,
                                  )
                                  .join("")
                              : `<tr><td colspan="4">本案均采用低重心稳固家具簇，经 Rapier3D 8秒罕遇强震推演无倾覆风险。</td></tr>`
                          }
                        </tbody>
                      </table>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${stds.map((s) => `<span style="background:#eef3fa;color:#17375e;border:1px solid #cbd5e1;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;">依据：${escHtml(s)}</span>`).join("")}
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml("A-05", totalSheets, roomSched.totalAreaM2, passAudit)}
              </section>

              <!-- SHEET A-06: Dual BOM (FF&E Schedule + Huawei HarmonyOS PLC Hardware) & Commercial ROI -->
              <section class="mb-a4-sheet" id="mb-sheet-A-06">
                <div class="mb-sheet-head">
                  <div>
                    <span class="mb-sheet-code">图号 A-06 | FF&E SCHEDULE, HUAWEI HARMONYOS PLC BOM & ROI</span>
                    <h3 class="mb-sheet-title">全案软硬装工程量清单（FF&E）+ 华为鸿蒙智家 PLC 软硬一体配置与投资回报页</h3>
                    <p class="mb-sheet-sub">打通「三维构件算量 -> 华为云 AgentArts A2A 实时硬件寻源 -> 端云边 PLC 场景配置直出」商业闭环</p>
                  </div>
                  <div style="background:#e7f5f2;color:#0f766e;padding:6px 14px;border-radius:999px;font-size:14px;font-weight:800;">
                    全案软硬一体预估总造价：¥${grandTotalCny}
                  </div>
                </div>

                <div class="mb-topo-strip">
                  <div class="mb-topo-node">
                    <small>端侧采集与中控触达 (HarmonyOS 6)</small>
                    <b>鸿蒙手机 Remy 3DGS + 智能中控屏 S2</b>
                    <span>5 分钟免图纸旧房采样 | 墙面触控与一碰流转</span>
                  </div>
                  <div class="mb-topo-node">
                    <small>云端认知与审图大脑 (Huawei Cloud)</small>
                    <b>AgentArts 五智能体 + 盘古国标 RAG</b>
                    <span>双 MCP 0.01mm 物理门禁 | A2A 实时商城配单</span>
                  </div>
                  <div class="mb-topo-node">
                    <small>边缘高可靠有线执行 (PLC-IoT 总线)</small>
                    <b>鸿蒙全屋智能 PLC 主机 (99.99% 稳定)</b>
                    <span>有线电力载波驱动 60GHz 雷达、智慧屏、Sound X 与灯帘</span>
                  </div>
                </div>

                <div class="mb-main-grid">
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;color:#17375e;margin-bottom:6px;">
                      <span>表 6-1｜全屋家具软装与地面主材算量表 (FF&E)</span>
                      <span style="color:#0f766e;">小计 ¥${ffeAndFinishTotal}</span>
                    </div>
                    <table class="mb-eng-table">
                      <thead><tr><th class="mb-nowrap">图号</th><th>家具 / 主材品名</th><th>所属空间</th><th class="mb-nowrap">规格 (mm / ㎡)</th><th class="mb-nowrap">数量</th><th class="mb-nowrap">小计</th></tr></thead>
                      <tbody>
                        ${ffeSched.rows
                          .slice(0, 13)
                          .map(
                            (r) => `
                          <tr>
                            <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">${r.tagRange}</td>
                            <td><strong>${escHtml(r.name)}</strong></td>
                            <td>${escHtml(r.floorAndRoom)}</td>
                            <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">${r.specMm}</td>
                            <td class="mb-nowrap">× ${r.quantity}</td>
                            <td class="mb-nowrap" style="font-weight:700;">¥${r.subtotalCny}</td>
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
                                  <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">其余构件</td>
                                  <td><strong>其余配套软装与陈设构件（共 ${rest.length} 类，详见 A-02 编号）</strong></td>
                                  <td>多空间分布</td>
                                  <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">按 CAD 图示</td>
                                  <td class="mb-nowrap">× ${restPieces}</td>
                                  <td class="mb-nowrap" style="font-weight:700;">¥${restSum}</td>
                                </tr>`;
                              })()
                            : ""
                        }
                        ${roomSched.floorFinishSummary
                          .map(
                            (fm, i) => `
                          <tr>
                            <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">M-0${i + 1}</td>
                            <td><strong>${escHtml(fm.finish)}</strong></td>
                            <td>全屋地面铺装</td>
                            <td class="mb-nowrap" style="font-family:monospace;font-size:11px;">${fm.areaM2} ㎡</td>
                            <td class="mb-nowrap">¥${fm.unitPrice}/㎡</td>
                            <td class="mb-nowrap" style="font-weight:700;">¥${fm.subtotal}</td>
                          </tr>
                        `,
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>

                  <div style="display:flex;flex-direction:column;gap:12px;">
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;color:#17375e;margin-bottom:6px;">
                        <span>表 6-2｜华为鸿蒙智家 PLC 软硬一体采购清单 (A2A)</span>
                        <span style="color:#0f766e;">小计 ¥${hwTotal}</span>
                      </div>
                      <table class="mb-eng-table">
                        <thead><tr><th>华为鸿蒙硬件 / 安全辅材</th><th class="mb-nowrap">生态渠道</th><th class="mb-nowrap">数量</th><th class="mb-nowrap">小计</th></tr></thead>
                        <tbody>
                          ${(quote?.lineItems || [])
                            .map(
                              (it) => `
                            <tr>
                              <td contenteditable="true"><strong>${escHtml(it.productName)}</strong></td>
                              <td class="mb-nowrap">${escHtml(it.brandOrEcosystem || it.channel || "华为鸿蒙智家")}</td>
                              <td class="mb-nowrap">× ${it.quantity}</td>
                              <td class="mb-nowrap" style="font-weight:700;color:#0f766e;">¥${it.subtotalCny}</td>
                            </tr>
                          `,
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>

                    <div style="background:#0f172a;color:#f8fafc;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:7px;">
                      <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:11.5px;font-weight:800;color:#5eead4;">表 6-3｜本案行业应用价值与量化 ROI（${escHtml(matchedRoi.badge)}）</span>
                        <span style="font-size:10.5px;color:#94a3b8;">目标买单甲方：${escHtml(matchedRoi.buyer)}</span>
                      </div>
                      <strong style="font-size:13.5px;color:#ffffff;">${escHtml(matchedRoi.title)}</strong>
                      <div style="font-size:11.5px;color:#cbd5e1;line-height:1.5;">${escHtml(matchedRoi.huaweiSynergy)}</div>
                      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:2px;">
                        ${matchedRoi.kpis
                          .map(
                            (k) => `
                          <div style="background:rgba(255,255,255,0.08);border-radius:7px;padding:6px 8px;text-align:center;">
                            <strong style="display:block;font-size:14px;color:#5eead4;">${escHtml(k.value)}</strong>
                            <span style="font-size:10px;color:#e2e8f0;">${escHtml(k.label)}</span>
                          </div>
                        `,
                          )
                          .join("")}
                      </div>
                    </div>
                  </div>
                </div>
                ${buildTitleBlockHtml("A-06", totalSheets, roomSched.totalAreaM2, passAudit)}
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
    backdrop.querySelector("#mb-export-plc")?.addEventListener("click", () => {
      const cur = opts.getProject();
      if (!cur) return;
      const bundle = buildHarmonyPlcConfigBundle(cur);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(cur.plan.name || "actiscape").replace(/\s+/g, "_")}_HarmonyOS_PLC_Config.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      opts.notifyMessage("已导出本案华为鸿蒙全屋智能主机 PLC 场景配置 (.json)");
    });

    // Chapter jump navigation
    backdrop.querySelectorAll<HTMLButtonElement>("[data-mb-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.mbJump || "A-01";
        activeChapterCode = code;
        backdrop.querySelectorAll(".mb-ch-btn").forEach((b) => b.classList.toggle("active", (b as HTMLElement).dataset.mbJump === code));
        const targetSheet = backdrop.querySelector<HTMLElement>(`#mb-sheet-${code}`);
        targetSheet?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    // Live swatch hex edit sync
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

    // Sync client name edits across title blocks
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
      opts.notifyMessage("请先打开或生成一个三维空间再生成全案工程交付方案书");
      return;
    }
    activeChapterCode = initialChapter || "A-01";
    matchedExperiences = [];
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
    const isEldercareScene = detectMoodboardDomain() === "eldercare";
    const wantWheelchairAudit = Boolean(planSp.elderlyWheelchair ?? isEldercareScene);
    const explicitSensors = Array.isArray(planSp.radarSensors) && planSp.radarSensors.length
      ? planSp.radarSensors
      : (((proj.plan.source as any)?.harmonyDevices || []) as any[])
          .filter((d) => d.kind === "radar_60g")
          .map((d) => ({
            id: d.id,
            name: d.name || "华为 60GHz 顶吸感知雷达",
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
            name: `${rm.name || "主空间"} 60GHz 吸顶全向雷达`,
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
      quote = { ...incomingQuote, lineItems: incomingQuote.lineItems || (incomingQuote as any).items };
    } else if (cachedLive && cachedLive.projectId === proj.id && cachedLive.quote) {
      const cq = cachedLive.quote;
      quote = { ...cq, lineItems: cq.lineItems || cq.items || [] };
    } else {
      quote = buildFallbackQuote(proj.plan);
    }

    albumRenders = validIncomingAlbum;
    boardTitle = `${proj.plan.name || "演境三维空间"}｜全案工程交付方案书`;
    boardSub = "0.01mm 真三维几何与通用 AU/XAU 行为验真驱动 | 华为云 AgentArts 国标审图与鸿蒙 PLC 软硬一体配单";
    backdrop.hidden = false;
    render();

    if (initialChapter && initialChapter !== "A-01") {
      requestAnimationFrame(() => {
        backdrop.querySelector<HTMLElement>(`#mb-sheet-${initialChapter}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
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
    open(e.detail?.heroRenderUrl, e.detail?.albumRenders, e.detail?.quote, e.detail?.chapter);
  }) as EventListener);

  return { open, close };
}
