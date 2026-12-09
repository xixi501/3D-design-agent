function sanitizeGalleryCopy(raw: string): string {
  return String(raw || "")
    .replace(/^演境\s*[·|｜-]?\s*/g, "")
    .replace(/鸿蒙全屋智能\s*/g, "").replace(/鸿蒙康养/g, "适老舒适").replace(/鸿蒙毫米波看护|鸿蒙毫米波/g, "顶装人体感应").replace(/全高柜墙锚|防震墙锚|防倾倒墙锚|墙锚/g, "高柜靠墙固定")
    .replace(/㎡/g, " m²")
    .replace(/67\.5\s*m²/g, "68 m²")
    .replace(/12\s*大建筑分区\s*\|\s*客厅真挑空\s*\+\s*24\s*m²\s*二层玻璃护栏露台/g, "14 个生活空间 ｜ 客厅挑空 + 17.2 m² 二层观景露台")
    .replace(/与双层雅集游园\s*(?:XAU|日常走动)\s*活动流线/g, "与双层合院游园走动路线")
    .replace(/obsidianStone/g, "曜石黑岩板")
    .replace(/sagePanel/g, "鼠尾草绿护墙")
    .replace(/walnutSlats/g, "胡桃木格栅")
    .replace(/sinteredStone/g, "暖灰岩板")
    .replace(/microcement/g, "微水泥")
    .replace(/V100\s*精模|高精度 PBR 资产/g, "精细三维家具")
    .replace(/日常走动与推门自动推门巡检流线|XAU\s*数字人自动推门巡检流线|XAU\s*动态走位流线/g, "日常走动与开门路线")
    .replace(/3D\s*轮椅数字人实地巡检拉出毫米激光碰撞卡尺/g, "1.5 米轮椅转身与通道尺寸模拟")
    .replace(/3D\s*轮椅长者数字体|3D\s*轮椅数字人实地巡检/g, "1.5 米轮椅转身模拟")
    .replace(/一键自愈|秒级自愈|自动自愈/g, "一键摆顺家具")
    .replace(/（四重隐患待自愈）|（待自愈）/g, "")
    .replace(/未锚固/g, "未固定")
    .replace(/防震锚固|防震墙锚|防倾倒墙锚/g, "靠墙防倒固定")
    .replace(/XAU\s*数字人|XAU/g, "日常走动")
    .replace(/无缝对接华为云\s*AgentArts\s*多智能体工程实训/g, "支持多人研讨与设备通道尺寸核对")
    .replace(/安全自愈靶场/g, "起居安全改造样板")
    .replace(/双重物理门禁/g, "开门与过道尺寸检查")
    .replace(/60GHz\s*毫米波\s*雷达|60GHz\s*雷达|顶装感应\s*雷达|60GHz\s*毫米波|60GHz/g, "顶装人体感应器")
    .replace(/\s+m²/g, " m²")
    .replace(/·/g, " / ");
}
import { enhanceStudioModal } from "../ui/window-chrome.js";
import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import { svgIcon, styleIconName, stripLeadingEmoji } from "../ui/icons.js";

export interface SceneGalleryHostBridge {
  getProject: () => Project | undefined;
  ensureEditableProject?: (reason?: string) => Promise<Project | undefined>;
  openProject: (project: Project) => Promise<void>;
  setViewMode: (mode: string) => void;
  notifyMessage: (msg: string) => void;
}

interface TemplateMeta {
  id: string;
  name: string;
  tier: "duplex" | "industry" | "edu_lab" | "single" | "suite" | "full_home" | "safety_lab";
  tierLabel: string;
  styleId: string;
  styleLabel: string;
  roomCount: number;
  areaSummary: string;
  highlights: string[];
}

interface StylePackMeta {
  id: string;
  label: string;
  description?: string;
}

const GALLERY_CSS = `
#scene-gallery-btn {
  background: #18181b;
  color: #ffffff;
  border: 1px solid #18181b;
  font-weight: 600;
  border-radius: 9px;
  padding: 5px 11px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(24, 24, 27, 0.14);
  transition: background 0.15s ease, transform 0.15s ease;
}
#scene-gallery-btn:hover {
  background: #9a5b32;
  border-color: #9a5b32;
  transform: translateY(-0.5px);
}
#scene-gallery-btn.active {
  outline: 2px solid #f59e0b;
}
.sg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(15, 23, 42, 0.56);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.sg-backdrop[hidden] {
  display: none !important;
}
.sg-modal {
  width: min(92vw, 1380px);
  height: min(90vh, 900px);
  min-width: 680px;
  min-height: 480px;
  overflow-y: auto;
  background: #fbf9f5;
  color: #1e2724;
  border: 1px solid #dfd7c9;
  border-radius: 16px;
  padding: 20px 22px;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.32);
}
.sg-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e6dfd3;
  margin-bottom: 14px;
}
.sg-head h2 {
  margin: 2px 0 4px;
  font-size: 19px;
}
.sg-kicker {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #9c5b3b;
  font-weight: 700;
}
.sg-sub {
  margin: 0;
  font-size: 12.5px;
  color: #6b665d;
}
.sg-close {
  background: #efeae0;
  border: 1px solid #dcd3c4;
  border-radius: 8px;
  font-size: 16px;
  padding: 4px 10px;
  cursor: pointer;
}
.sg-style-bar {
  background: #f3eee4;
  border: 1px solid #e2d9c8;
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.sg-style-bar strong {
  font-size: 12.5px;
  color: #3d362d;
  margin-right: 4px;
}
.sg-style-pill {
  background: #ffffff;
  border: 1px solid #d6ccb9;
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.14s ease;
}
.sg-style-pill:hover {
  border-color: #b8613c;
  color: #9c4421;
  background: #fffaf5;
}
.sg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 14px;
}
.sg-tab {
  background: #f1ece2;
  border: 1px solid #dcd3c2;
  border-radius: 999px;
  padding: 5px 13px;
  font-size: 12.5px;
  cursor: pointer;
  color: #4f4a41;
}
.sg-tab.active {
  background: #1e2724;
  color: #ffffff;
  border-color: #1e2724;
  font-weight: 600;
}
.sg-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin: 4px 0 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid #e6dfd3;
}
.sg-section-head h3 {
  margin: 0;
  font-family: var(--font-serif, "ActiScapeSerif", serif);
  font-size: 15px;
  font-weight: 600;
  color: #18181b;
}
.sg-section-head span {
  font-size: 11.5px;
  color: #8c5a3c;
}
.sg-card.is-gold-master {
  border-color: #d6c5b0;
  box-shadow: 0 6px 20px rgba(140, 90, 60, 0.08);
}
.sg-badge.gold-master {
  background: #8c5a3c;
  border-color: #8c5a3c;
  color: #faf9f5;
  font-weight: 600;
}
.sg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(285px, 1fr));
  gap: 12px;
}
.sg-card {
  background: #ffffff;
  border: 1px solid #e4dccd;
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}
.sg-card:hover {
  border-color: #b8613c;
  box-shadow: 0 12px 28px rgba(30, 39, 36, 0.12);
  transform: translateY(-2px);
}
.sg-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: linear-gradient(135deg, #f3efe7 0%, #e7dfd1 100%);
  overflow: hidden;
}
.sg-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.32s ease;
}
.sg-card:hover .sg-cover img {
  transform: scale(1.045);
}
.sg-cover-top {
  position: absolute;
  top: 8px;
  left: 8px;
  right: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}
.sg-cover-area {
  display: block;
  font-size: 11.5px;
  color: #8c5a3c;
  font-weight: 500;
  margin: 0 0 6px;
  line-height: 1.4;
}
.sg-card-body {
  padding: 12px 13px 13px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex: 1;
  gap: 10px;
}
.sg-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.sg-badge {
  font-size: 10.5px;
  padding: 2px 8px;
  backdrop-filter: blur(8px);
  border-radius: 999px;
  background: rgba(250, 249, 245, 0.94);
  border: 1px solid rgba(24, 24, 27, 0.12);
  color: #27272a;
  font-weight: 500;
}
.sg-head h2 { font-family: var(--font-serif, "ActiScapeSerif", serif); font-weight: 600; color: #18181b; }
.sg-card h3 { font-family: var(--font-serif, "ActiScapeSerif", serif); font-weight: 600; color: #18181b; }
.sg-card h3 {
  margin: 0 0 4px;
  font-size: 14.5px;
  line-height: 1.35;
}
.sg-area {
  font-size: 12px;
  color: #777064;
  margin: 0 0 6px;
}
.sg-highlights {
  margin: 0;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.55;
  color: #475569;
  line-height: 1.5;
}
.sg-open-btn {
  width: 100%;
  background: #1e2724;
  color: #ffffff;
  border: none;
  border-radius: 9px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.sg-open-btn:hover {
  background: #b8613c;
}
.sg-open-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
`;

const FALLBACK_STYLES: StylePackMeta[] = [
  { id: "european", label: "欧式古典" },
  { id: "chinese", label: "新中式" },
  { id: "modern", label: "现代极简" },
  { id: "japanese", label: "日式原木" },
  { id: "cream", label: "法式奶油" },
  { id: "aging_care", label: "适老康养" },
];

export function initSceneGalleryPlugin(host: SceneGalleryHostBridge) {
  if (!document.querySelector("#scene-gallery-style")) {
    const style = document.createElement("style");
    style.id = "scene-gallery-style";
    style.textContent = GALLERY_CSS;
    document.head.appendChild(style);
  }

  const barActions = document.querySelector(".bar-actions");
  const triggerBtn = document.createElement("button");
  triggerBtn.id = "scene-gallery-btn";
  triggerBtn.type = "button";
  triggerBtn.innerHTML = `${svgIcon("grid", 13)}<span>空间样板</span>`;
  triggerBtn.title = "一键体验精品单间、连通套间、单层复杂全屋及六大风格换装";
  if (barActions) {
    barActions.insertBefore(triggerBtn, barActions.firstChild);
  }

  const backdrop = document.createElement("div");
  backdrop.className = "sg-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  let templates: TemplateMeta[] = [];
  let styles: StylePackMeta[] = FALLBACK_STYLES;
  let activeTier = "all";
  let busy = false;

  async function ensureLoaded() {
    if (templates.length) return;
    try {
      const [tplRes, styleRes] = await Promise.all([
        api<{ templates: TemplateMeta[] }>("/templates"),
        api<{ stylePacks?: StylePackMeta[]; styles?: StylePackMeta[] }>("/style-packs").catch(() => ({
          stylePacks: FALLBACK_STYLES,
        })),
      ]);
      templates = tplRes.templates || [];
      const rawStyles: StylePackMeta[] =
        (styleRes as any).stylePacks || (styleRes as any).styles || [];
      if (rawStyles.length) {
        styles = rawStyles.map((s) => ({
          id: s.id,
          label: stripLeadingEmoji(s.label),
        }));
      }
    } catch (err) {
      host.notifyMessage(`加载样板画廊失败：${(err as Error).message}`);
    }
  }

  async function applyStyleToCurrent(styleId: string, label: string) {
    let cur = host.getProject();
    if (!cur || !cur.plan.rooms.length) {
      host.notifyMessage("请先打开或生成一个有房间的空间，再一键套用风格主题");
      return;
    }
    if (busy) return;
    busy = true;
    render();
    try {
      if (host.ensureEditableProject) {
        const editable = await host.ensureEditableProject(`换装为「${label}」`);
        if (editable) cur = editable;
      }
      const res = await post<{ project: Project }>(
        `/projects/${cur.id}/apply-style-pack`,
        { styleId },
      );
      await host.openProject(res.project);
      host.setViewMode("3d");
      backdrop.hidden = true;
      triggerBtn.classList.remove("active");
      host.notifyMessage(`已将当前空间一键换装为「${label}」主题（墙地材质 + 吊顶灯槽 + 3D家具造型）`);
    } catch (err) {
      host.notifyMessage(`风格换装失败：${(err as Error).message}`);
    } finally {
      busy = false;
      render();
    }
  }

  async function postWithRetry<T>(url: string, body: unknown, retries = 2): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await post<T>(url, body);
      } catch (err) {
        lastErr = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 320 * (attempt + 1)));
        }
      }
    }
    throw lastErr;
  }

  async function launchTemplate(tpl: TemplateMeta) {
    if (busy) return;
    busy = true;
    const remyBar = document.getElementById("remy-stage-bar");
    if (remyBar) remyBar.hidden = true;
    render();
    try {
      document.querySelector<HTMLDialogElement>("#dialog")?.close();
      const created = await postWithRetry<Project>("/projects", {});
      const res = await postWithRetry<{ project: Project }>(
        `/projects/${created.id}/apply-template`,
        { templateId: tpl.id },
      );
      backdrop.hidden = true;
      triggerBtn.classList.remove("active");
      host.setViewMode("3d");
      await host.openProject(res.project);
      host.setViewMode("3d");
      const pPlan = res.project.plan;
      const lv2Plan = ((pPlan.source as any)?.multiFloor?.levels || []).find((l: any) => l.level === 2)?.plan;
      const totalRoomCnt = (pPlan.rooms?.length || 0) + (lv2Plan?.rooms?.length || 0) || tpl.roomCount;
      const totalFurnCnt = (pPlan.furniture?.length || 0) + (lv2Plan?.furniture?.length || 0);
      host.notifyMessage(
        `已载入「${sanitizeGalleryCopy(tpl.name)}」（共 ${totalRoomCnt} 个空间 / ${totalFurnCnt} 件家具）`,
      );
    } catch (err) {
      host.notifyMessage(`载入样板失败：${(err as Error).message}`);
    } finally {
      busy = false;
      render();
    }
  }

  function render() {
    const cur = host.getProject();
    const hasRooms = !!cur?.plan.rooms.length;
    const TEMPLATE_THUMB: Record<string, string> = {
      "duplex-harmony-villa": "/showcase-thumbs/duplex-harmony-villa.jpg?v=v15",
      "duplex-chinese-courtyard": "/showcase-thumbs/duplex-chinese-courtyard.jpg?v=v15",
      "duplex-cream-loft": "/showcase-thumbs/duplex-cream-loft.jpg?v=v15",
      "med-rehab-care-center": "/showcase-thumbs/med-rehab-care-center.jpg?v=v15",
      "edu-ai-embodied-center": "/showcase-thumbs/edu-ai-embodied-center.jpg?v=v15",
      "commercial-harmony-flagship": "/showcase-thumbs/commercial-harmony-flagship.jpg?v=v15",
      "chinese-song-3bhk": "/showcase-thumbs/chinese-song-3bhk.jpg?v=v23",
      "french-cream-2bhk": "/showcase-thumbs/french-cream-2bhk.jpg?v=v23",
      "bespoke-asset-gallery": "/showcase-thumbs/bespoke-asset-gallery.jpg?v=v23",
      "modern-3bhk-fullhome": "/showcase-thumbs/luxury-home.jpg?v=v11",
      "modern-esports-studio": "/showcase-thumbs/esports.jpg?v=v11",
      "elderly-master-suite": "/showcase-thumbs/elderly-suite.jpg?v=v11",
      "cream-media-lounge": "/showcase-thumbs/cream-media.jpg?v=v11",
      "chinese-zen-tearoom": "/showcase-thumbs/chinese-tea.jpg?v=v11",
      "youth-studio-suite": "/showcase-thumbs/japanese-apt.jpg?v=v11",
      "modern-home-gym": "/showcase-thumbs/gym.jpg?v=v11",
      "euro-banquet-dining": "/showcase-thumbs/euro-banquet.jpg?v=v11",
      "elderly-care-hazard": "/showcase-thumbs/elderly-hazard.jpg?v=v11",
      "seismic-bedroom-hazard": "/showcase-thumbs/seismic-hazard.jpg?v=v11",
      "edu-science-hub": "/showcase-thumbs/edu-science-hub.jpg?v=v12",
      "edu-wisdom-atelier": "/showcase-thumbs/edu-wisdom-atelier.jpg?v=v12",
      "bio-chem-teaching-lab": "/showcase-thumbs/lab-bio.jpg?v=v11",
      "multimedia-seminar-room": "/showcase-thumbs/classroom.jpg?v=v11",
    };
    const GOLD_MASTER_IDS = [
      "duplex-harmony-villa",
      "chinese-song-3bhk",
      "french-cream-2bhk",
      "bespoke-asset-gallery",
      "modern-3bhk-fullhome",
      "elderly-care-hazard",
      "duplex-chinese-courtyard",
      "edu-ai-embodied-center",
    ];
    const GOLD_MASTER_SET = new Set(GOLD_MASTER_IDS);
    const TEMPLATE_ORDER = [
      ...GOLD_MASTER_IDS,
      "duplex-cream-loft",
      "elderly-master-suite",
      "chinese-zen-tearoom",
      "cream-media-lounge",
      "youth-studio-suite",
      "euro-banquet-dining",
      "modern-home-gym",
      "modern-esports-studio",
      "seismic-bedroom-hazard",
      "commercial-harmony-flagship",
      "med-rehab-care-center",
      "edu-science-hub",
      "edu-wisdom-atelier",
      "multimedia-seminar-room",
      "bio-chem-teaching-lab",
    ];
    const rankOf = (id: string) => {
      const idx = TEMPLATE_ORDER.indexOf(id);
      return idx === -1 ? 99 : idx;
    };
    const tiers: Array<[string, string]> = [
      ["all", `全部空间 (${templates.length})`],
      ["flagship", `八大王牌样板 (${GOLD_MASTER_IDS.length})`],
      ["duplex", "双层别墅与合院"],
      ["full_home", "多居室全屋"],
      ["suite", "舒适套间"],
      ["single", "书房茶室与单间"],
      ["safety_lab", "适老与安全改造"],
      ["industry", "展厅与医养空间"],
      ["edu_lab", "研讨与教学空间"],
    ];
    const sorted = [...templates].sort((a, b) => rankOf(a.id) - rankOf(b.id));
    const filtered =
      activeTier === "all"
        ? sorted
        : activeTier === "flagship"
          ? sorted.filter((t) => GOLD_MASTER_SET.has(t.id))
          : sorted.filter((t) => t.tier === activeTier);

    const renderCard = (t: TemplateMeta) => {
      const isGold = GOLD_MASTER_SET.has(t.id);
      return `
            <article class="sg-card ${isGold ? "is-gold-master" : ""}">
              <div class="sg-cover">
                ${TEMPLATE_THUMB[t.id] ? `<img src="${TEMPLATE_THUMB[t.id]}" alt="${t.name}" loading="eager" onerror="this.remove()" />` : ""}
                <div class="sg-cover-top">
                  <span class="sg-badge ${isGold ? "gold-master" : `tier-${t.tier}`}">${isGold ? "王牌样板" : t.tierLabel}</span>
                  <span class="sg-badge">${svgIcon(styleIconName(t.styleId), 12)}${stripLeadingEmoji(t.styleLabel)}</span>
                </div>
              </div>
              <div class="sg-card-body">
                <div>
                  <h3>${sanitizeGalleryCopy(t.name)}</h3>
                  <span class="sg-cover-area">${sanitizeGalleryCopy(t.areaSummary)}</span>
                  <ul class="sg-highlights">
                    ${(t.highlights || []).slice(0, 3).map((h) => `<li>${sanitizeGalleryCopy(h)}</li>`).join("")}
                  </ul>
                </div>
                <button type="button" class="sg-open-btn" data-tpl-id="${t.id}" ${
                  busy ? "disabled" : ""
                }>${busy ? "正在构建 3D 空间…" : `${svgIcon("sparkle", 13)}新建并打开此样板`}</button>
              </div>
            </article>
          `;
    };
    const goldList = filtered.filter((t) => GOLD_MASTER_SET.has(t.id));
    const otherList = filtered.filter((t) => !GOLD_MASTER_SET.has(t.id));
    const gridHtml =
      activeTier === "all" && goldList.length > 0 && otherList.length > 0
        ? `
          <div class="sg-section-head">
            <h3>八大王牌精修样板间（覆盖文生 3D / 户型图 / 多视角图生 3D 全路径）</h3>
            <span>均已实测 A* 避障试住、华为全屋空间预调试与实景效果图册</span>
          </div>
          <div class="sg-grid" style="margin-bottom:20px;">${goldList.map(renderCard).join("")}</div>
          <div class="sg-section-head">
            <h3>更多精选空间样板（${otherList.length} 套）</h3>
            <span>按单间、套间与行业场景分类，支持一键风格换装</span>
          </div>
          <div class="sg-grid">${otherList.map(renderCard).join("")}</div>
        `
        : `<div class="sg-grid">${filtered.map(renderCard).join("")}</div>`;

    backdrop.innerHTML = `
      <div class="sg-modal" role="dialog" aria-label="精品样板与多房画廊">
        <div class="sg-head">
          <div>
            <div class="sg-kicker" style="text-transform:none;letter-spacing:0.06em;font-weight:500;">精选三维空间样板库</div>
            <h2>空间样板与风格换装</h2>
            <p class="sg-sub">涵盖双层挑空别墅、宋韵新中式三居、法式奶油亲子两居、多视角软装定制展厅与适老卧室等 ${templates.length} 套真实尺寸空间，打开即可自由调整布局并导出设计方案册。</p>
          </div>
          <div class="sg-head-actions" style="display:flex;align-items:center;gap:8px;flex-shrink:0;"><button type="button" class="sg-close" aria-label="关闭">×</button></div>
        </div>
        <div class="sg-style-bar" ${!hasRooms || document.body.classList.contains("is-landing-hero") ? "style=\"display:none\"" : ""}>
          <strong>${svgIcon("palette")}当前空间一键换装：</strong>
          ${styles
            .map(
              (s) =>
                `<button type="button" class="sg-style-pill" data-style-id="${s.id}" ${
                  !hasRooms || busy ? "disabled" : ""
                } title="${
                  hasRooms
                    ? "将当前打开项目的地面、墙面、吊顶与3D家具造型切换为此风格"
                    : "请先打开一个非空空间"
                }">${svgIcon(styleIconName(s.id), 13)}${stripLeadingEmoji(s.label)}</button>`,
            )
            .join("")}
        </div>
        <div class="sg-tabs">
          ${tiers
            .map(
              ([id, label]) =>
                `<button type="button" class="sg-tab ${
                  activeTier === id ? "active" : ""
                }" data-tier="${id}">${label}</button>`,
            )
            .join("")}
        </div>
        ${gridHtml}
      </div>
    `;

    backdrop.querySelector<HTMLButtonElement>(".sg-close")!.onclick = () => {
      backdrop.hidden = true;
      triggerBtn.classList.remove("active");
    };
    const sgModalEl = backdrop.querySelector<HTMLElement>(".sg-modal");
    if (sgModalEl) {
      enhanceStudioModal(sgModalEl, {
        headerEl: sgModalEl.querySelector<HTMLElement>(".sg-head"),
        closeBtnEl: sgModalEl.querySelector<HTMLElement>(".sg-close"),
        minWidth: 680,
        minHeight: 480,
      });
    }
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        backdrop.hidden = true;
        triggerBtn.classList.remove("active");
      }
    };
    backdrop.querySelectorAll<HTMLButtonElement>("[data-tier]").forEach((btn) => {
      btn.onclick = () => {
        activeTier = btn.dataset.tier || "all";
        render();
      };
    });
    backdrop
      .querySelectorAll<HTMLButtonElement>("[data-style-id]")
      .forEach((btn) => {
        btn.onclick = () => {
          const id = btn.dataset.styleId!;
          const found = styles.find((s) => s.id === id);
          void applyStyleToCurrent(id, found?.label || id);
        };
      });
    backdrop
      .querySelectorAll<HTMLButtonElement>("[data-tpl-id]")
      .forEach((btn) => {
        btn.onclick = () => {
          const tpl = templates.find((t) => t.id === btn.dataset.tplId);
          if (tpl) void launchTemplate(tpl);
        };
      });
  }

  async function toggleGallery(forceOpen?: boolean) {
    const nextOpen = forceOpen !== undefined ? forceOpen : backdrop.hidden;
    if (!nextOpen) {
      backdrop.hidden = true;
      triggerBtn.classList.remove("active");
      return;
    }
    backdrop.hidden = false;
    triggerBtn.classList.add("active");
    await ensureLoaded();
    render();
  }

  triggerBtn.onclick = () => void toggleGallery();

  const emptyExampleBtn = document.querySelector<HTMLButtonElement>("#empty-example");
  if (emptyExampleBtn) {
    emptyExampleBtn.onclick = (e) => {
      e.preventDefault();
      void toggleGallery(true);
    };
  }

  return { open: () => toggleGallery(true) };
}
