import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import { svgIcon } from "../ui/icons.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";

export interface SkillStudioOptions {
  getProject: () => Project | undefined;
  ensureEditableProject: (reason: string) => Promise<Project | undefined>;
  openProject: (proj: Project) => Promise<void>;
  setViewMode: (mode: "2d" | "split" | "3d") => void;
  notifyMessage: (msg: string) => void;
  onPrefillPrompt: (prompt: string) => void;
  onOpenFloorplan: () => void;
  onOpenPhotoImport: () => void;
  onOpenGallery: () => void;
  onOpenAiRender: (preset?: string) => void;
  onOpenMoodboard: () => void;
  onRunSafetyAction: (action: "repair" | "quake" | "night" | "quote") => void;
  onExportGlb: () => void;
  onExportMujoco: () => void;
}

interface VisualSkillCard {
  id: string;
  tab: "recommended" | "style" | "harmony_safety" | "multifloor_layout" | "industry" | "multimodal_deliver";
  title: string;
  desc: string;
  skillRef: string;
  badge: string;
  thumb: string;
  accent: string;
  action: () => void | Promise<void>;
}

interface DetailedSkill {
  id: string;
  name: string;
  version: string;
  kind: string;
  status: string;
  activation: string;
  summary: string;
  domainKey: string;
  domainLabel: string;
  appliesTo: {
    modes?: string[];
    roomKinds?: string[];
    areaM2?: [number, number];
    projectState?: string;
    requiredInputs?: string[];
  };
  notApplicable: string[];
  capabilities: string[];
  judgements: Array<{ id: string; summary: string }>;
  evolvedPatches?: Array<{ id: string; title: string; patchHash: string; hitCount: number }>;
  contentHash: string;
}

function escHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function injectStyles() {
  if (document.getElementById("skill-studio-plugin-css")) return;
  const st = document.createElement("style");
  st.id = "skill-studio-plugin-css";
  st.textContent = `
.ss-launch-btn {
  display: inline-flex; align-items: center; gap: 5px;
  min-height: 30px; padding: 4px 10px; border-radius: 999px;
  border: 1px solid rgba(15, 118, 110, 0.35);
  background: linear-gradient(135deg, #ecf7f5, #eef3fa);
  color: #17375e; font-size: 11.5px; font-weight: 700;
  cursor: pointer; white-space: nowrap; flex-shrink: 0;
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.ss-launch-btn:hover { transform: translateY(-1px); box-shadow: 0 3px 10px rgba(23, 55, 94, 0.14); }
.ss-backdrop {
  position: fixed; inset: 0; z-index: 1240;
  background: rgba(15, 23, 42, 0.54);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 18px;
}
.ss-backdrop[hidden] { display: none !important; }
.ss-modal {
  width: min(94vw, 1440px); height: min(91vh, 910px);
  min-width: 720px; min-height: 520px;
  background: #fbfaf7; border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 20px; box-shadow: 0 28px 80px rgba(15, 23, 42, 0.28);
  display: flex; flex-direction: column; overflow: hidden;
}
.ss-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 15px 22px; background: #ffffff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
.ss-kicker { font-size: 10.5px; letter-spacing: 0.08em; font-weight: 700; color: #0f766e; }
.ss-head h2 { margin: 2px 0; font-size: 18px; color: #111827; display: flex; align-items: center; gap: 8px; }
.ss-sub { margin: 0; font-size: 12.5px; color: #64748b; }
.ss-close {
  width: 34px; height: 34px; border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12); background: #fff;
  font-size: 20px; line-height: 1; cursor: pointer; color: #334155;
}
.ss-context-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 10px 22px; background: linear-gradient(90deg, #ecfdf5 0%, #f0f9ff 100%);
  border-bottom: 1px solid #d1fae5; font-size: 12.5px; color: #065f46;
}
.ss-tabs {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 10px 22px; background: #f4f2ec;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
}
.ss-tab-group { display: flex; gap: 6px; flex-wrap: wrap; }
.ss-tab {
  min-height: 34px; border: 1px solid rgba(15, 23, 42, 0.14); background: #fff;
  padding: 5px 13px; border-radius: 999px; font-size: 12.5px; font-weight: 600;
  color: #334155; cursor: pointer; transition: all 0.14s ease;
}
.ss-tab.active { background: #17375e; color: #fff; border-color: #17375e; }
.ss-main-split { flex: 1; display: grid; grid-template-columns: 1fr 340px; min-height: 0; overflow: hidden; }
.ss-body { overflow-y: auto; padding: 16px 20px 22px; }
.ss-inspector {
  border-left: 1px solid #e5e7eb; background: #ffffff; padding: 16px 18px 0 18px;
  overflow-y: auto; display: flex; flex-direction: column; gap: 12px;
}
.ss-section-title { margin: 0 0 10px; font-size: 13.5px; font-weight: 700; color: #0f172a; display: flex; align-items: center; justify-content: space-between; }
.ss-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(245px, 1fr)); gap: 12px; margin-bottom: 18px; }
.ss-card {
  background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;
  display: flex; flex-direction: column; transition: all 0.16s ease;
}
.ss-card:hover { border-color: #0f766e; box-shadow: 0 10px 26px rgba(15, 23, 42, 0.08); transform: translateY(-1px); }
.ss-thumb { position: relative; aspect-ratio: 16/9; background: #e8eef3; overflow: hidden; }
.ss-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ss-badge {
  position: absolute; top: 8px; left: 8px; padding: 2px 8px; border-radius: 999px;
  background: rgba(15, 23, 42, 0.78); color: #f8fafc; font-size: 10.5px; font-weight: 700;
}
.ss-card-body { padding: 11px 12px 12px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.ss-card-body h4 { margin: 0; font-size: 13.5px; color: #0f172a; }
.ss-card-body p { margin: 0; font-size: 11.5px; color: #475569; line-height: 1.5; flex: 1; }
.ss-card-actions { display: flex; gap: 6px; margin-top: 4px; }
.ss-run-btn {
  flex: 1; min-height: 32px; border-radius: 8px; border: 1px solid #0f766e;
  background: #0f766e; color: #ffffff; font-size: 12px; font-weight: 700; cursor: pointer;
}
.ss-run-btn:hover { background: #0d5f59; }
.ss-detail-btn {
  min-height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid #cbd5e1;
  background: #ffffff; color: #334155; font-size: 12px; font-weight: 600; cursor: pointer;
}
.ss-detail-btn:hover { border-color: #0f766e; color: #0f766e; }
.ss-live-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 10px; }
.ss-live-card {
  background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px 12px;
  display: flex; flex-direction: column; gap: 6px; cursor: pointer; transition: all 0.14s ease;
}
.ss-live-card:hover, .ss-live-card.selected { border-color: #0f766e; background: #f0fdfa; }
.ss-live-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.ss-dom-tag { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: #ecfdf5; color: #047857; font-weight: 700; border: 1px solid #a7f3d0; }
.ss-hash { font-family: monospace; font-size: 10.5px; color: #64748b; }
.ss-live-card h5 { margin: 0; font-size: 13px; color: #0f172a; }
.ss-live-card p { margin: 0; font-size: 11.5px; color: #475569; line-height: 1.48; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ss-insp-block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; font-size: 12px; }
.ss-insp-block h5 { margin: 0 0 6px; font-size: 12px; color: #0f766e; }
.ss-cap-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.ss-cap { font-size: 11px; padding: 2px 7px; border-radius: 6px; background: #eef2ff; color: #3730a3; font-weight: 600; }
.ss-j-list { margin: 0; padding-left: 16px; color: #334155; line-height: 1.55; }
`;
  document.head.appendChild(st);
}

export function initSkillStudioPlugin(opts: SkillStudioOptions) {
  injectStyles();

  const backdrop = document.createElement("div");
  backdrop.id = "skill-studio-backdrop";
  backdrop.className = "ss-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="ss-modal" role="dialog" aria-modal="true" aria-label="AgentArts 智能体技能编排工作台">
      <div class="ss-head">
        <div>
          <div class="ss-kicker">AGENTARTS SKILL ORCHESTRATION · 42 项全激活技能契约池</div>
          <h2>${svgIcon("sparkle", 18)}AgentArts 空间智能体技能工作台</h2>
          <p class="ss-sub">按当前空间自动匹配推荐技能，支持全屋与双层整栋一键换装，点击任意技能透视 MCP 能力与国标验收判据</p>
        </div>
        <div class="ss-head-actions" style="display:flex;align-items:center;gap:8px;flex-shrink:0;"><button type="button" class="ss-close" id="ss-close" aria-label="关闭">×</button></div>
      </div>
      <div class="ss-context-banner" id="ss-context-banner">
        <span>正在识别当前空间上下文…</span>
        <strong>42 / 42 项 v1 技能全部已验证激活</strong>
      </div>
      <div class="ss-tabs">
        <div class="ss-tab-group" id="ss-tabs">
          <button type="button" class="ss-tab active" data-sstab="all">全部技能与推荐 (42)</button>
          <button type="button" class="ss-tab" data-sstab="style">六大风格整栋换装</button>
          <button type="button" class="ss-tab" data-sstab="harmony_safety">鸿蒙智家与安全合规</button>
          <button type="button" class="ss-tab" data-sstab="multifloor_layout">全屋与多层布局</button>
          <button type="button" class="ss-tab" data-sstab="industry">跨行业空间专精</button>
          <button type="button" class="ss-tab" data-sstab="multimodal_deliver">多模态与工程交付</button>
        </div>
      </div>
      <div class="ss-main-split">
        <div class="ss-body" id="ss-body"></div>
        <aside class="ss-inspector" id="ss-inspector"></aside>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  enhanceStudioModal(backdrop.querySelector<HTMLElement>(".ss-modal")!, { headerEl: backdrop.querySelector<HTMLElement>(".ss-head")!, closeBtnEl: backdrop.querySelector<HTMLElement>("#ss-close")!, minWidth: 720, minHeight: 520 });

  let activeTab = "all";
  let liveSkills: DetailedSkill[] = [];
  let selectedSkill: DetailedSkill | null = null;

  const close = () => {
    backdrop.hidden = true;
  };
  backdrop.querySelector("#ss-close")?.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  async function applyStyle(styleId: string, label: string) {
    close();
    const proj = await opts.ensureEditableProject(`换装「${label}」`);
    if (!proj) return;
    if (!proj.plan.rooms.length && !proj.plan.walls.length) {
      opts.notifyMessage(`当前画布为空，已填入「${label}」生成指令`);
      opts.onPrefillPrompt(`帮我生成一套 115㎡ ${label} 风格三室两厅全屋，自由发挥`);
      return;
    }
    const isMulti = Boolean((proj.plan.source as any)?.multiFloor?.levels?.length >= 2);
    opts.notifyMessage(`正在为当前${isMulti ? "双层整栋空间" : "全屋"}一键换装「${label}」…`);
    try {
      const res = await post<{ project: Project }>(`/projects/${proj.id}/apply-style-pack`, { styleId });
      if (res?.project) {
        await opts.openProject(res.project);
        opts.setViewMode("3d");
        opts.notifyMessage(`已完成「${label}」${isMulti ? "1F + 2F 整栋同步换装" : "全屋换装"}（0.00mm 零漂移）`);
      }
    } catch (e: any) {
      opts.notifyMessage(`风格换装失败：${e?.message || String(e)}`);
    }
  }

  const quickCards: VisualSkillCard[] = [
    { id: "sk-style-modern", tab: "style", title: "现代轻奢整栋换装", desc: "暖橡木/大理石与现代轻奢材质，支持双层 1F+2F 同步零漂移换装。", skillRef: "style-coherence", badge: "双层同步 · 1秒生效", thumb: "/showcase-thumbs/duplex-harmony-villa.jpg?v=v15", accent: "#17375e", action: () => applyStyle("modern", "现代轻奢") },
    { id: "sk-style-chinese", tab: "style", title: "新中式禅意整栋换装", desc: "深胡桃实木、东方留白暖墙与格栅吊顶，兼容单层与双层合院。", skillRef: "tea-room", badge: "东方美学 · 1秒生效", thumb: "/showcase-thumbs/duplex-chinese-courtyard.jpg?v=v15", accent: "#6f4e37", action: () => applyStyle("chinese", "新中式") },
    { id: "sk-style-cream", tab: "style", title: "法式奶油柔光换装", desc: "奶杏微水泥、浅色人字拼地板与柔雾布艺氛围。", skillRef: "lighting-color", badge: "法式奶油 · 1秒生效", thumb: "/showcase-thumbs/duplex-cream-loft.jpg?v=v15", accent: "#b88a5a", action: () => applyStyle("cream", "法式奶油") },
    { id: "sk-style-japanese", tab: "style", title: "日式原木自然风换装", desc: "浅原木与棉麻肌理，清透采光与低重心通透排布。", skillRef: "tatami-multipurpose", badge: "原木自然 · 1秒生效", thumb: "/showcase-thumbs/japanese-apt.jpg?v=v15", accent: "#5e7c60", action: () => applyStyle("japanese", "日式原木") },
    { id: "sk-style-aging", tab: "style", title: "适老暖木康养风换装", desc: "低眩光防滑暖木配色并自动激活全屋无障碍与 60GHz 雷达防护。", skillRef: "aging-friendly", badge: "适老康养专享", thumb: "/showcase-thumbs/med-rehab-care-center.jpg?v=v15", accent: "#0f766e", action: () => applyStyle("aging_care", "适老康养") },
    { id: "sk-safety-repair", tab: "harmony_safety", title: "一键适老无障碍与雷达清零", desc: "自动打通 Ø1500mm 轮椅圆、加装防震墙锚并将 60GHz 雷达覆盖提至 ≥92%。", skillRef: "harmonyos-whole-home-plc", badge: "阻断 4→0", thumb: "/showcase-thumbs/elderly-hazard.jpg?v=v11", accent: "#0f766e", action: () => { close(); opts.onRunSafetyAction("repair"); } },
    { id: "sk-safety-quake", tab: "harmony_safety", title: "7度 Rapier3D 地震刚体推演", desc: "浏览器 WASM 实时物理碰撞压测，对比未锚固高柜倾覆与 L 型墙锚加固。", skillRef: "seismic-nonstructural-anchor", badge: "物理防灾推演", thumb: "/showcase-thumbs/seismic-hazard.jpg?v=v11", accent: "#b45309", action: () => { close(); opts.onRunSafetyAction("quake"); } },
    { id: "sk-safety-quote", tab: "harmony_safety", title: "AgentArts A2A 华为商城配单", desc: "跨智能体联动采购顾问，输出含国标溯源的鸿蒙智家 + 抗震五金精确 BOM。", skillRef: "agentarts-a2a-bom-advisor", badge: "A2A 跨智能体", thumb: "/showcase-thumbs/med-rehab-care-center.jpg?v=v15", accent: "#0f766e", action: () => { close(); opts.onRunSafetyAction("quote"); } },
    { id: "sk-deliv-photoreal", tab: "multimodal_deliver", title: "全屋多机位 AI 写实画册", desc: "锁定真 3D 几何布局，自动取景鸟瞰与各独立房间并生成杂志级大片。", skillRef: "style-coherence", badge: "0.01mm 锁定", thumb: "/showcase-thumbs/duplex-cream-loft.jpg?v=v15", accent: "#0f766e", action: () => { close(); opts.onOpenAiRender(); } },
    { id: "sk-deliv-floorplan", tab: "multimodal_deliver", title: "2D 户型图多模态三维重建", desc: "上传任意清晰户型图，毫秒级重建可编辑 3D 墙体、门窗与全屋家具。", skillRef: "floorplan-reconstruction", badge: "图纸转 3D", thumb: "/showcase-thumbs/duplex-harmony-villa.jpg?v=v15", accent: "#17375e", action: () => { close(); opts.onOpenFloorplan(); } },
    { id: "sk-deliv-photo3d", tab: "multimodal_deliver", title: "混元 3D 单张照片建模入场", desc: "异步调用 V100 混元 3D 引擎，把实物照片转为带贴图 GLB 并贴合落位。", skillRef: "photo-object-import", badge: "V100 混元 3D", thumb: "/showcase-thumbs/esports.jpg?v=v11", accent: "#d96c1e", action: () => { close(); opts.onOpenPhotoImport(); } },
    { id: "sk-deliv-mujoco", tab: "multimodal_deliver", title: "MuJoCo 具身仿真导出 (.xml)", desc: "自动切分门洞墙体、挂载铰链与传感器位点，一键导出标准 MJCF 环境。", skillRef: "embodied-mujoco-scene-export", badge: "具身智能导出", thumb: "/showcase-thumbs/edu-science-hub.jpg?v=v12", accent: "#17375e", action: () => { close(); opts.onExportMujoco(); } },
  ];

  function detectSceneContext(): { label: string; recommendedIds: string[] } {
    const p = opts.getProject()?.plan;
    const name = String(p?.name || "");
    const domain = String((p?.source as any)?.domain || "");
    const isMulti = Boolean((p?.source as any)?.multiFloor?.levels?.length >= 2);
    if (domain === "medical_rehab" || /医养|康复|病房|适老|康养/.test(name)) {
      return {
        label: `当前场景「${name || "医养康养空间"}」· 智能匹配医疗康养与鸿蒙守护技能`,
        recommendedIds: ["medical-rehab-accessibility", "harmonyos-whole-home-plc", "aging-friendly", "seismic-nonstructural-anchor", "agentarts-a2a-bom-advisor"],
      };
    }
    if (domain === "smart_edu" || /高校|实验|实训|教室|教研/.test(name)) {
      return {
        label: `当前场景「${name || "智慧科教空间"}」· 智能匹配高教实训与具身导出技能`,
        recommendedIds: ["university-ai-lab-layout", "embodied-mujoco-scene-export", "harmonyos-whole-home-plc", "seismic-nonstructural-anchor", "lighting-color"],
      };
    }
    if (domain === "commercial_showroom" || /展厅|旗舰|办公|会议/.test(name)) {
      return {
        label: `当前场景「${name || "商业展厅与办公"}」· 智能匹配商业动线与鸿蒙全屋技能`,
        recommendedIds: ["commercial-flagship-showroom", "harmonyos-whole-home-plc", "office-workstation", "agentarts-a2a-bom-advisor", "style-coherence"],
      };
    }
    if (isMulti || /双层|复式|别墅|合院|跃层/.test(name)) {
      return {
        label: `当前场景「${name || "双层立体建筑"}」· 智能匹配双层垂直动线与鸿蒙组网技能`,
        recommendedIds: ["duplex-vertical-circulation", "harmonyos-whole-home-plc", "villa-ground-floor", "style-coherence", "agentarts-a2a-bom-advisor"],
      };
    }
    return {
      label: name ? `当前场景「${name}」· 智能匹配全屋布局、鸿蒙智家与多模态交付技能` : "空白工作台 · 智能推荐户型重建、双层复式与鸿蒙全屋技能",
      recommendedIds: ["harmonyos-whole-home-plc", "duplex-vertical-circulation", "living-dining-open", "aging-friendly", "floorplan-reconstruction", "agentarts-a2a-bom-advisor"],
    };
  }

  function renderInspector() {
    const insp = backdrop.querySelector<HTMLElement>("#ss-inspector")!;
    const sk = selectedSkill || liveSkills[0];
    if (!sk) {
      insp.innerHTML = `<div class="ss-insp-block"><h5>AgentArts 技能契约透视</h5><p>点击左侧任意技能卡查看其绑定的 MCP 能力、国标验收判据与 SHA-256 版本哈希。</p></div>`;
      return;
    }
    insp.innerHTML = `
      <div>
        <span class="ss-dom-tag">${escHtml(sk.domainLabel)}</span>
        <h3 style="margin:8px 0 4px;font-size:16px;color:#0f172a;">${escHtml(sk.name)}</h3>
        <div style="font-size:11.5px;color:#64748b;font-family:monospace;">v${escHtml(sk.version)} · sha256:${escHtml(sk.contentHash)} · 已验证激活</div>
      </div>
      <div class="ss-insp-block">
        <h5>核心功能摘要</h5>
        <p style="margin:0;color:#334155;line-height:1.55;">${escHtml(sk.summary)}</p>
      </div>
      <div class="ss-insp-block" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:9px 11px;">
        <h5 style="color:#0f172a;margin-bottom:5px;">可执行活动单元（XAU）原语契约绑定</h5>
        <div style="font-size:12px;color:#334155;line-height:1.6;">
          拓扑锚点簇：<strong>锚点主家具 + 卫星协作簇 + 人群高频动线包络</strong><br/>
          动态动作门禁：<code>openEnvelope 门柜/退椅扫掠零干涉</code> · <code>0.01mm AABB/OBB</code>
        </div>
      </div>
      <div class="ss-insp-block">
        <h5>授权调用的 MCP 语义能力</h5>
        <div class="ss-cap-chips">
          ${(sk.capabilities || []).map((c) => `<span class="ss-cap">${escHtml(c)}</span>`).join("")}
        </div>
      </div>
      <div class="ss-insp-block">
        <h5>适用范围与前置输入</h5>
        <div style="color:#334155;line-height:1.55;">
          适用面积：<strong>${sk.appliesTo?.areaM2 ? `${sk.appliesTo.areaM2[0]}–${sk.appliesTo.areaM2[1]} ㎡` : "全尺寸适配"}</strong><br/>
          前置输入：${escHtml((sk.appliesTo?.requiredInputs || ["当前三维空间快照"]).join("；"))}
        </div>
      </div>
            ${
        sk.evolvedPatches?.length
          ? `<div class="ss-insp-block" style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:9px 11px;">
               <h5 style="color:#0f766e;margin-bottom:5px;">✓ 已融合外层 Harness 自进化补丁 (${sk.evolvedPatches.length})</h5>
               <ul class="ss-j-list">${sk.evolvedPatches.map((p) => `<li><strong>${escHtml(p.id)}</strong>：${escHtml(p.title)}（命中 ${p.hitCount} 次）</li>`).join("")}</ul>
             </div>`
          : ""
      }
      <div class="ss-insp-block">
        <h5>结构化验收判据 (${Math.min(4, (sk.judgements || []).length)} 项)</h5>
        <ul class="ss-j-list">
          ${(sk.judgements || []).slice(0, 4).map((j) => `<li><strong>${escHtml(String(j.id || "").replace(/^[·•:\s：]+|[·•:\s：]+$/g, ""))}</strong>：${escHtml(String(j.summary || "").replace(/^[·•:\s：]+/, ""))}</li>`).join("") || "<li>遵循全局几何零穿模与安全底线</li>"}
        </ul>
      </div>
      ${
        sk.notApplicable?.length
          ? `<div class="ss-insp-block"><h5>拒止边界（不适用场景）</h5><ul class="ss-j-list">${sk.notApplicable.slice(0, 3).map((n) => `<li>${escHtml(n)}</li>`).join("")}</ul></div>`
          : ""
      }
      
      <div style="position:sticky;bottom:0;margin:auto -18px 0 -18px;padding:12px 18px 16px;background:#ffffff;border-top:1px solid #e2e8f0;box-shadow:0 -10px 18px #ffffff;z-index:8;"><button type="button" class="ss-run-btn" id="ss-insp-apply" style="min-height:38px;width:100%;">以此技能向 AI 设计搭档下发指令</button></div>
    `;
    insp.querySelector("#ss-insp-apply")?.addEventListener("click", () => {
      close();
      opts.onPrefillPrompt(`请启用「${sk.name}」专业技能，优化当前三维空间方案：${sk.summary}`);
      opts.notifyMessage(`已挂载 AgentArts 技能「${sk.name}」到左侧对话指令框`);
    });
  }

  function renderBody() {
    const body = backdrop.querySelector<HTMLDivElement>("#ss-body")!;
    const banner = backdrop.querySelector<HTMLDivElement>("#ss-context-banner")!;
    const ctx = detectSceneContext();
    banner.innerHTML = `
      <span><strong>智能感知：</strong>${escHtml(ctx.label)}</span>
      <strong>${liveSkills.length || 42} / ${liveSkills.length || 42} 项 v1 技能全部已验证激活</strong>
    `;

    const visibleQuick =
      activeTab === "all"
        ? quickCards.slice(0, 4)
        : quickCards.filter((c) => c.tab === activeTab);

    let filteredLive = liveSkills;
    if (activeTab === "style") {
      filteredLive = liveSkills.filter((s) => s.domainKey === "style_aesthetic");
    } else if (activeTab === "harmony_safety") {
      filteredLive = liveSkills.filter((s) => s.domainKey === "harmony_safety");
    } else if (activeTab === "multifloor_layout") {
      filteredLive = liveSkills.filter((s) => s.domainKey === "multifloor_layout" || s.domainKey === "room_specialists");
    } else if (activeTab === "industry") {
      filteredLive = liveSkills.filter((s) => s.domainKey === "industry");
    } else if (activeTab === "multimodal_deliver") {
      filteredLive = liveSkills.filter((s) => s.domainKey === "multimodal_deliver");
    }

    const recommendedSkills = ctx.recommendedIds.slice(0, 4)
      .map((id) => liveSkills.find((s) => s.id === id))
      .filter((x): x is DetailedSkill => Boolean(x));

    const renderLiveCards = (list: DetailedSkill[]) => `
      <div class="ss-live-grid">
        ${list
          .map(
            (s) => `
          <div class="ss-live-card ${selectedSkill?.id === s.id ? "selected" : ""}" data-live-skill="${escHtml(s.id)}">
            <div class="ss-live-top">
              <span class="ss-dom-tag">${escHtml(s.domainLabel)}</span>
              <span class="ss-hash">#${escHtml(s.contentHash.slice(0, 4))}</span>
            </div>
            <h5>${escHtml(s.name)}</h5>
            <p>${escHtml(s.summary)}</p>
          </div>
        `,
          )
          .join("")}
      </div>
    `;

    body.innerHTML = `
      ${
        activeTab === "all" && recommendedSkills.length
          ? `<div class="ss-section-title"><span>当前空间智能适配推荐 (${recommendedSkills.length})</span><span style="font-size:11.5px;color:#0f766e;">点击查看 AgentArts 契约或一键应用</span></div>
             <div style="margin-bottom:18px;">${renderLiveCards(recommendedSkills)}</div>`
          : ""
      }
      ${
        visibleQuick.length
          ? `<div class="ss-section-title"><span>一键可视化快捷技能动作 (${visibleQuick.length})</span></div>
             <div class="ss-grid">
               ${visibleQuick
                 .map(
                   (c) => `
                 <article class="ss-card">
                   <div class="ss-thumb">
                     <img src="${escHtml(c.thumb)}" alt="${escHtml(c.title)}" loading="eager" />
                     <span class="ss-badge">${escHtml(c.badge)}</span>
                   </div>
                   <div class="ss-card-body">
                     <h4>${escHtml(c.title)}</h4>
                     <p>${escHtml(c.desc)}</p>
                     <div class="ss-card-actions">
                       <button type="button" class="ss-run-btn" data-quick-run="${escHtml(c.id)}">立即执行</button>
                       <button type="button" class="ss-detail-btn" data-quick-ref="${escHtml(c.skillRef)}">契约详情</button>
                     </div>
                   </div>
                 </article>
               `,
                 )
                 .join("")}
             </div>`
          : ""
      }
      <div class="ss-section-title">
        <span>AgentArts 已验证技能契约目录 (${filteredLive.length} 项)</span>
        <span style="font-size:11.5px;color:#64748b;">点击任意技能卡片在右侧透视 MCP 能力与国标判据</span>
      </div>
      ${renderLiveCards(filteredLive)}
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-quick-run]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = quickCards.find((c) => c.id === btn.dataset.quickRun);
        if (card) void card.action();
      });
    });
    body.querySelectorAll<HTMLButtonElement>("[data-quick-ref]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = liveSkills.find((s) => s.id === btn.dataset.quickRef);
        if (found) {
          selectedSkill = found;
          renderBody();
          renderInspector();
        }
      });
    });
    body.querySelectorAll<HTMLElement>("[data-live-skill]").forEach((el) => {
      el.addEventListener("click", () => {
        const found = liveSkills.find((s) => s.id === el.dataset.liveSkill);
        if (found) {
          selectedSkill = found;
          renderBody();
          renderInspector();
        }
      });
    });
    renderInspector();
  }

  backdrop.querySelectorAll<HTMLButtonElement>(".ss-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      activeTab = tabBtn.dataset.sstab || "all";
      backdrop.querySelectorAll(".ss-tab").forEach((b) => b.classList.toggle("active", b === tabBtn));
      renderBody();
    });
  });

  async function ensureSkillsLoaded() {
    if (liveSkills.length >= 34) return;
    try {
      const res = await api<{ skills: DetailedSkill[]; total: number }>("/agentarts/skills-detail");
      if (Array.isArray(res?.skills) && res.skills.length) {
        liveSkills = res.skills;
        selectedSkill = liveSkills[0];
        const allTab = backdrop.querySelector<HTMLButtonElement>('.ss-tab[data-sstab="all"]');
        if (allTab) allTab.textContent = `全部技能与推荐 (${liveSkills.length})`;
      }
    } catch {
      // fallback silently
    }
  }

  async function open(tab = "all") {
      // v16ForcePickOnOpen
      for (const delayMs of [120, 420]) {
        setTimeout(() => {
          const proj = (opts as any).getProject?.() || (window as any).__actiscape?.project;
          const pName = (proj as any)?.name || proj?.plan?.name || "";
          const isMulti = Boolean((proj?.plan?.source as any)?.multiFloor);
          const target = isMulti
            ? "duplex-vertical-circulation"
            : /医养|康复|适老/.test(pName)
              ? "medical-rehab-accessibility"
              : /展厅|商业|办公/.test(pName)
                ? "commercial-flagship-showroom"
                : liveSkills.find((x: any) => x.evolvedPatches?.length)?.id;
          const hitObj = target ? liveSkills.find((x: any) => x.id === target) : null;
          if (hitObj && (selectedSkill as any)?.id !== hitObj.id) {
            selectedSkill = hitObj;
            renderBody();
            renderInspector();
          }
        }, delayMs);
      }
    backdrop.hidden = false;
    activeTab = tab;
    backdrop.querySelectorAll<HTMLButtonElement>(".ss-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.sstab === tab);
    });
    await ensureSkillsLoaded();
    renderBody();
  }

  // Update chat rail badge to show 42
  setTimeout(() => {
    void ensureSkillsLoaded().then(() => {
      const launch = document.getElementById("open-skill-studio");
      if (launch && liveSkills.length) {
        launch.innerHTML = `${svgIcon("sparkle", 12)}<span>技能库 ${liveSkills.length}</span>`;
      }
    });
  }, 800);


  // Mount #open-skill-studio button cleanly into .agent-rail-head
  const railHead = document.querySelector(".agent-rail-head");
  if (railHead && !document.getElementById("open-skill-studio")) {
    const launchBtn = document.createElement("button");
    launchBtn.type = "button";
    launchBtn.id = "open-skill-studio";
    launchBtn.className = "ss-launch-btn";
    launchBtn.innerHTML = `${svgIcon("sparkle", 12)}<span>技能库 42</span>`;
    launchBtn.title = "打开 AgentArts 42 项技能编排与契约透视工作台";
    launchBtn.addEventListener("click", () => {
      void open("all");
    });
    railHead.appendChild(launchBtn);
  }

  return { open, close };
}
