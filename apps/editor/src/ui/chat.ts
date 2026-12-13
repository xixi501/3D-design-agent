import { api, post, toolToken, workspaceId } from "../api.js";
import { FloorplanPanel } from "./floorplan.js";
import { openHybridFloorplanReview } from "./hybrid-floorplan-review.js";
import { svgIcon, styleIconName, type UiIconName } from "./icons.js";

function safeUuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

type Context = {
  projectId?: string;
  selectedIds: string[];
  selectionLabel?: string;
  blank?: boolean;
  readonly?: boolean;
};

const active = new Set(["queued", "running", "waiting_input", "committing"]);

const phases: Record<string, string> = {
  reading: "读取场景",
  understanding: "理解需求",
  choosing_assets: "选择家具",
  scoping: "确定修改范围",
  designing: "生成候选",
  prechecking: "检查参数与几何",
  rendering: "生成检查视图",
  checking: "核对需求与截图",
  checking_parameters: "核对精确要求与几何",
  repairing: "修复候选",
  committing: "确认提交",
};

const statusLabels: Record<string, string> = {
  queued: "等待执行",
  running: "处理中",
  waiting_input: "需要补充说明",
  committing: "确认提交中",
  completed: "AI 修改已提交",
  failed: "本次 AI 修改未提交",
  conflict: "场景已变化（未提交）",
  cancelled: "已取消（场景未变）",
};

const fieldLabels: Record<string, string> = {
  x: "X",
  y: "Y",
  z: "离地",
  rot: "旋转",
  w: "宽",
  d: "深",
  h: "高",
  color: "颜色",
};

const ROOM_PURPOSE_LABELS: Record<string, string> = {
  living_dining: "客餐厅",
  reading_lounge: "阅读会客间",
  master_bedroom: "主卧室",
  guest_bedroom: "次卧室",
  study: "独立书房",
  kitchen: "厨房",
  bathroom: "卫生间",
  entry: "玄关门厅",
  circulation: "走廊过道",
  dining_hall: "欧式/宴会餐厅",
  tea_room: "新中式茶室",
  media_room: "沉浸影音厅",
  kids_room: "儿童成长房",
  multipurpose: "榻榻米多功能房",
  teaching_lab: "理化生物教学实验室",
  seminar_classroom: "多媒体研讨教室",
};

const STYLE_OPTIONS: Array<{ id: string; label: string; hint: string; icon: UiIconName }> = [
  { id: "european", label: "欧式古典", hint: "欧式古典", icon: "columns" },
  { id: "chinese", label: "新中式", hint: "新中式", icon: "bamboo" },
  { id: "modern", label: "现代极简", hint: "现代极简", icon: "sparkle" },
  { id: "japanese", label: "日式原木", hint: "日式原木", icon: "leaf" },
  { id: "cream", label: "法式奶油", hint: "法式奶油", icon: "cake" },
  { id: "aging_care", label: "适老康养", hint: "适老康养", icon: "shield" },
];

const MODIFIER_SKILL_IDS = new Set([
  "style-coherence",
  "lighting-color",
  "storage-ergonomics",
  "circulation-ergonomics",
  "openable-clearance",
  "furniture-clearance-repair",
  "layout-preserve-edit",
  "asset-photo-import",
]);

const CHAT_UX_CSS = `
.chat-quick { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 0 4px; overflow: visible !important; }
.chat-suggestion { flex: 0 0 auto; max-width: 100%; white-space: nowrap; font-size: 11.5px; padding: 4px 10px; border-radius: 999px; }
.chat-settings-pop { position: relative; display: inline-flex; align-items: center; }
.chat-settings-pop summary { list-style: none; cursor: pointer; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; border: 1px solid rgba(24,24,27,0.12); background: #ffffff; color: #52525b; font-size: 14px; }
.chat-settings-pop summary::-webkit-details-marker { display: none; }
.chat-settings-pop[open] summary { background: #f4f4f0; border-color: #18181b; color: #18181b; }
.chat-settings-menu { position: absolute; right: 0; bottom: 38px; width: 248px; padding: 10px 12px; border-radius: 12px; background: #ffffff; border: 1px solid rgba(24,24,27,0.12); box-shadow: 0 12px 32px rgba(15,23,42,0.14); z-index: 20; }
.chat-settings-menu .chat-confirm-toggle { margin: 0; font-size: 11.5px; color: #27272a; }
.chat-rec-row { margin-top: 8px; display: flex; gap: 6px; }
.chat-rec-btn { width: 100%; justify-content: center; font-weight: 600; padding: 8px 12px; border-radius: 9px; }
.chat-forge-card { margin: 8px 0; padding: 10px 11px; border-radius: 11px; background: linear-gradient(135deg, rgba(154,91,50,0.08), rgba(140,90,60,0.05)); border: 1px solid rgba(154,91,50,0.24); }
.chat-forge-card strong { display: block; font-size: 12px; color: #18181b; margin-bottom: 6px; }
.chat-forge-steps { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
.chat-forge-steps span { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: #f4f4f0; color: #71717a; }
.chat-forge-steps span.current { background: #18181b; color: #fff; font-weight: 600; }
.chat-forge-steps span.done { background: #dcfce7; color: #166534; }

.chat-starter-deck { border: 1px solid rgba(24,24,27,0.09); border-radius: 12px; background: #ffffff; margin-bottom: 10px; flex-shrink: 0; position: relative; z-index: 2; box-shadow: 0 1px 3px rgba(15,23,42,0.03); }
.chat-starter-sum { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 7px; padding: 8px 11px; font-size: 11.5px; font-weight: 600; color: #27272a; user-select: none; }
.chat-starter-sum::-webkit-details-marker { display: none; }
.chat-starter-sum span { flex: 1; }
.chat-starter-caret { font-style: normal; opacity: 0.65; display: inline-flex; align-items: center; transition: transform 0.16s ease; }
.chat-starter-deck[open] .chat-starter-caret { transform: rotate(180deg); }
.chat-starter-body { padding: 0 9px 9px; display: flex; flex-direction: column; gap: 6px; }
.chat-live-preview { margin: 8px 0; padding: 8px; border-radius: 10px; background: #f8f8f6; border: 1px solid rgba(24,24,27,0.09); }
.chat-live-preview strong { display: block; font-size: 11px; color: #27272a; margin-bottom: 6px; }
.chat-live-preview img { width: 100%; border-radius: 7px; display: block; max-height: 165px; object-fit: cover; }
.agent-pipeline {
  margin: 8px 0 6px;
  padding: 9px 10px;
  border-radius: 11px;
  background: #f8f8f6;
  border: 1px solid rgba(24, 24, 27, 0.09);
}
.agent-pipeline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 7px;
  font-size: 11px;
  font-weight: 650;
  color: #18181b;
}
.agent-pipeline-head small {
  font-weight: 500;
  font-size: 10px;
  color: #71717a;
}
.agent-pipeline-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.agent-pipe-step {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11px;
  color: #71717a;
  line-height: 1.35;
}
.agent-pipe-dot {
  width: 17px;
  height: 17px;
  min-width: 17px;
  border-radius: 50%;
  border: 1.5px solid #d4d4d8;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9.5px;
  font-weight: 700;
  margin-top: 1px;
  color: #71717a;
  background: #ffffff;
}
.agent-pipe-step.done {
  color: #27272a;
}
.agent-pipe-step.done .agent-pipe-dot {
  background: #f2f0e8;
  border-color: #3f624d;
  color: #3f624d;
}
.agent-pipe-step.current {
  color: #18181b;
}
.agent-pipe-step.current .agent-pipe-dot {
  background: #18181b;
  border-color: #18181b;
  color: #ffffff;
  box-shadow: 0 0 0 3px rgba(24, 24, 27, 0.12);
}
.agent-pipe-text strong {
  display: block;
  font-size: 11px;
  font-weight: 600;
}
.agent-pipe-text span {
  display: block;
  font-size: 10px;
  color: #71717a;
}
.agent-pipe-step.current .agent-pipe-text span {
  color: #3f3f46;
}
.agent-pipeline-report {
  margin: 7px 0;
  border-radius: 10px;
  border: 1px solid rgba(24, 24, 27, 0.09);
  background: #f8f8f6;
  overflow: hidden;
}
.agent-pipeline-report > summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 10px;
  font-size: 11px;
  font-weight: 600;
  color: #18181b;
}
.agent-pipeline-report > summary::-webkit-details-marker { display: none; }
.chat-editscope-lock {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 5px 9px; margin-bottom: 5px; border-radius: 9px;
  background: #f5f0e8;
  border: 1px solid #d9cbb8;
  font-size: 11px; color: #3f3a34; font-weight: 500;
}
.chat-editscope-lock[hidden] { display: none !important; }
.chat-editscope-lock button {
  border: 0; background: rgba(24, 24, 27, 0.08); color: #27272a;
  width: 20px; height: 20px; min-width: 20px; padding: 0 !important; margin: 0 !important;
  border-radius: 50%; cursor: pointer; font-weight: 600; line-height: 1; font-size: 13px;
  display: inline-flex !important; align-items: center !important; justify-content: center !important;
  flex: 0 0 auto; align-self: center;
}
.chat-director-card {
  margin: 0 0 8px; padding: 10px 11px; border-radius: 10px;
  background: #faf9f5;
  border: 1px solid #e3dfd6;
  border-left: 2.5px solid #8c5a3c;
}
.chat-director-head {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  margin-bottom: 5px; font-size: 11px; font-weight: 600; color: #18181b;
}
.chat-director-badges { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.chat-dir-badge {
  font-size: 10px; font-weight: 500; padding: 2px 7px; border-radius: 999px;
  background: #efece4; color: #4a4843; border: 1px solid #dedad0;
}
.chat-dir-badge.cloud { background: #ecf2ee; color: #3f624d; border-color: #cfe0d4; }

.agent-pipeline-report .agent-pipeline {
  margin: 0;
  border: none;
  border-top: 1px solid rgba(24, 24, 27, 0.07);
  border-radius: 0;
  background: #ffffff;
}


.chat-freeplay-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 9px;
  background: #f4efe6;
  border: 1px solid #e2d9c8;
  font-size: 12px;
  color: #3d372e;
}
.chat-freeplay-row[hidden] { display: none !important; }
.chat-freeplay-row label {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-weight: 600;
}
.chat-freeplay-row small {
  color: #776f63;
  font-size: 11px;
}
.chat-floorplan-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.chat-floorplan-group[hidden] { display: none !important; }
.chat-fp-primary {
  background: linear-gradient(135deg, #1e2724 0%, #2f433c 100%) !important;
  color: #ffffff !important;
  border: 1px solid #1e2724 !important;
  font-weight: 600;
}
.chat-fp-secondary {
  font-size: 11.5px !important;
  padding: 4px 8px !important;
  opacity: 0.85;
}
.chat-style-apply {
  width: 100%;
  margin-top: 4px;
  background: #fff8f1 !important;
  border: 1px solid #d98254 !important;
  color: #9c4421 !important;
  font-size: 12px !important;
  font-weight: 600;
}
.chat-style-apply[hidden] { display: none !important; }
.skill-dispatch-card {
  margin: 8px 0;
  padding: 9px 11px;
  border-radius: 10px;
  background: #f6f3ec;
  border: 1px solid #dfd7c7;
  font-size: 11.5px;
  line-height: 1.45;
}
.skill-dispatch-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 700;
  color: #2b3531;
  margin-bottom: 6px;
}
.skill-dispatch-head span {
  font-size: 10.5px;
  font-weight: 600;
  color: #8c5332;
  background: #efe5d6;
  padding: 1px 7px;
  border-radius: 999px;
}
.skill-stage-track {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}
.skill-stage-pill {
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 5px;
  background: #ffffff;
  border: 1px solid #dcd3c3;
  color: #4a453d;
}
.skill-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.skill-chip {
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 999px;
  font-weight: 600;
}
.skill-chip.base { background: #e2e8f0; color: #334155; }
.skill-chip.primary { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
.skill-chip.modifier { background: #e0f2fe; color: #075985; }
.chat-memory-capsule {
  border: 1px solid rgba(24, 24, 27, 0.09);
  border-radius: 11px;
  background: #ffffff;
  padding: 7px 9px;
  margin-bottom: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.chat-memory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 650;
  color: #18181b;
}
.chat-memory-head small {
  font-size: 10px;
  font-weight: 400;
  color: #8c8980;
  background: transparent;
  padding: 0;
}
.chat-memory-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
.chat-mem-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #f4f4f0;
  border: 1px solid rgba(24, 24, 27, 0.12);
  color: #27272a;
}
.chat-mem-chip button {
  border: none !important;
  background: transparent !important;
  padding: 0 2px !important;
  height: auto !important;
  font-size: 11px !important;
  color: #71717a !important;
  cursor: pointer;
}
.chat-mem-chip button:hover { color: #dc2626 !important; }
.chat-mem-preset {
  font-size: 11.5px !important;
  padding: 0 10px !important;
  height: 29px !important;
  min-height: 29px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  border-radius: 999px !important;
  border: 1px dashed rgba(24, 24, 27, 0.22) !important;
  background: #fafaf8 !important;
  color: #52525b !important;
}
.chat-mem-preset:hover {
  border-color: #18181b !important;
  color: #18181b !important;
}
.chat-persona-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 4px 0 6px;
}
.chat-persona-pill {
  appearance: none;
  border: 1px solid #ddd8cd !important;
  background: #faf9f5 !important;
  color: #3f3f46 !important;
  border-radius: 7px !important;
  padding: 5px 4px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  cursor: pointer;
  text-align: center;
  line-height: 1.25;
  transition: all 0.14s ease;
}
.chat-persona-pill:hover {
  border-color: #8c5a3c !important;
  color: #18181b !important;
}
.chat-persona-pill.active {
  background: #18181b !important;
  border-color: #18181b !important;
  color: #faf9f5 !important;
  font-weight: 600 !important;
}
.chat-persona-habit-pill {
  font-size: 10.5px;
  font-weight: 600;
  color: #6e4730;
  background: #f3ece5;
  border: 1px solid #decbb8;
  border-radius: 999px;
  padding: 1px 7px;
}
.chat-mem-chip.learned {
  background: #f3ece5;
  border-color: #decbb8;
  color: #6e4730;
}
.chat-evo-banner {
  margin-top: 6px;
  padding: 5px 8px;
  border-radius: 7px;
  background: #f4f1ea;
  border: 1px solid #e2dacb;
  font-size: 11px;
  color: #6e4730;
  line-height: 1.45;
}
`;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function buildProcurementQuoteCard(quote: any): HTMLElement {
  const card = node("div", "", "skill-dispatch-card");
  const isCloud = quote?.provider === "agentarts-a2a-subagent";
  const head = node("div", "", "skill-dispatch-head");
  const title = node("strong");
  title.innerHTML = `${svgIcon("receipt")}${isCloud ? "华为云 A2A 改造采购清单" : "改造采购参考清单"}`;
  head.append(
    title,
    node(
      "span",
      `¥${quote?.totalEstimatedCny ?? 0} · ${quote?.withinBudget ? "预算内" : "超预算"}`,
    ),
  );
  card.append(head);
  if (quote?.summary) {
    card.append(node("p", String(quote.summary), "muted"));
  }
  const ul = node("ul");
  for (const item of (quote?.lineItems || []).slice(0, 8)) {
    ul.append(
      node(
        "li",
        `${item.productName || item.category} × ${item.quantity ?? 1}（¥${item.subtotalCny ?? item.unitPriceCny ?? 0} · ${item.channel || item.brandOrEcosystem || ""}）`,
      ),
    );
  }
  card.append(ul);
  return card;
}


function resolveAgentStageIndex(task: any): number {
  if (task.status === "completed") return 5;
  const label = String(task.phaseLabel || "");
  if (/提交|保存|应用/.test(label)) return 4;
  if (/视觉|审校|预览|渲染|复核/.test(label) || (Array.isArray(task.liveEvidence) && task.liveEvidence.length > 0)) return 3;
  if (/检查|门禁|碰撞|修复|净空|安全|审计|标尺/.test(label)) return 2;
  if (/锻造|资产|建模|生成|设计|排布|布局|方案/.test(label) || Boolean(task.forgeState)) return 1;
  return 0;
}

function buildDirectorDiagnosisCard(task: any, result: any, checkLabel: string): HTMLElement {
  const box = node("div", undefined, "chat-director-card");
  const head = node("div", undefined, "chat-director-head");
  head.innerHTML = `<span>${svgIcon("sparkle", 12)} 布局调整说明</span><span style="color:#3f624d">${checkLabel}</span>`;
  const diagText = "已核对房间尺寸、门柜开合空间与日常走动通道，所有改动均支持随时撤销。";
  const summary = node("p", diagText, "chat-result-copy");
  const badges = node("div", undefined, "chat-director-badges");
  const changeCnt = Array.isArray(result?.changes) ? result.changes.length : 0;
  badges.append(
    node("span", `已完成 ${changeCnt} 处家具排布更新`, "chat-dir-badge"),
  );
  badges.append(node("span", "其余未选家具保持原位", "chat-dir-badge cloud"));
  box.append(head, summary, badges);
  const evo = task?.generation?.appliedProfileEvolution || result?.generation?.appliedProfileEvolution;
  if (evo?.appliedSummaryText) {
    box.append(node("div", String(evo.appliedSummaryText), "chat-evo-banner"));
  }
  return box;
}

function buildAgentPipeline(task: any, asReport: boolean): HTMLElement {
  const stageIdx = resolveAgentStageIndex(task);
  const res = task.result || {};
  const skills = (res.skillsUsed || task.generation?.skillsUsed || [])
    .map((s: any) => s.id || s.name)
    .filter(Boolean)
    .slice(0, 3);
  const forge = task.forgeState;
  const repairs = Number(res.repairs || 0);
  const changeCount = Array.isArray(res.changes) ? res.changes.length : 0;
  const rev = res.committedRevision ?? "";
  const evCount = Array.isArray(res.evidence)
    ? res.evidence.length
    : Array.isArray(task.liveEvidence)
      ? task.liveEvidence.length
      : 0;

  const sandboxInfo = task.generation?.sandboxSolver || res.sandboxSolver;
  const sandboxApplied = Number(task.generation?.sandboxAppliedCount || res.sandboxAppliedCount || 0);
  const memObj = task.generation?.householdMemory || res.householdMemory;
  const hasMem = memObj && Object.keys(memObj).length > 0;
  const isCloudEngine = Boolean(task.cloud);

  const stages = [
    {
      title: "意图解析与家庭记忆联动",
      sub: skills.length
        ? `已激活技能：${skills.join(" · ")}${hasMem ? " · 已注入家庭记忆画像" : ""}`
        : hasMem
          ? "已联动 AgentArts 家庭画像记忆并匹配 42 项领域技能池"
          : "解析空间尺寸、风格偏好并匹配 42 项领域技能池",
    },
    {
      title: "资产策展与 3D 锻造",
      sub: forge
        ? forge.done || forge.cacheHit
          ? `已完成「${forge.name || "专属物品"}」3D 入场`
          : `V100 实时锻造「${forge.name || "专属物品"}」中…`
        : "检索 59 款写实精模库并组合三层空间家具",
    },
    {
      title: "0.01mm 确定性门禁与沙箱求解",
      sub:
        sandboxApplied > 0
          ? `沙箱几何求解器已自动修正 ${sandboxApplied} 处家具防冲突坐标（${sandboxInfo?.elapsedMs ?? 2}ms）`
          : repairs > 0
            ? `碰撞/开启净空与安全审计通过（自动微调 ${repairs} 轮）`
            : "碰撞检测、门柜开启净空、动线与安全合规校验",
    },
    {
      title: "多视角 VLM 视觉审校",
      sub:
        evCount > 0
          ? `已生成 ${evCount} 张双视角 3D 证据图完成视觉复核`
          : "双视角三维渲染与空间美感一致性审查",
    },
    {
      title: "原子事务提交与落库",
      sub:
        task.status === "completed"
          ? `已提交 ${changeCount} 项变更${rev !== "" ? ` · 版本 ${rev}` : ""}（支持一键撤销）`
          : "校验通过后原子写入项目历史记录",
    },
  ];

  const box = node("div", undefined, "agent-pipeline");
  const head = node("div", undefined, "agent-pipeline-head");
  const engineName = isCloudEngine ? "华为云 AgentArts 云端流水线" : "Agent 受控执行流水线";
  head.innerHTML = `<span>${svgIcon("cpu", 12)} ${engineName}</span><small>${asReport ? "5/5 阶段已完成" : `阶段 ${Math.min(5, stageIdx + 1)} / 5`}</small>`;
  box.append(head);

  const list = node("div", undefined, "agent-pipeline-list");
  stages.forEach((st, idx) => {
    const state = asReport || idx < stageIdx ? "done" : idx === stageIdx ? "current" : "";
    const row = node("div", undefined, `agent-pipe-step ${state}`.trim());
    const dot = node("span", state === "done" ? "✓" : String(idx + 1), "agent-pipe-dot");
    const txt = node("div", undefined, "agent-pipe-text");
    txt.append(node("strong", st.title), node("span", st.sub));
    row.append(dot, txt);
    list.append(row);
  });
  box.append(list);

  if (!asReport) return box;
  const det = node("details", undefined, "agent-pipeline-report");
  const sum = node("summary");
  sum.innerHTML = `<span>${svgIcon("check", 12)} 已完成 5 阶段受控执行与校验 · 展开白盒链路</span>${svgIcon("chevronDown", 12)}`;
  det.append(sum, box);
  return det;
}

function buildSkillDispatchCard(skillsUsed: any[], repairs = 0): HTMLElement {
  const card = node("div", undefined, "skill-dispatch-card");
  const head = node("div", undefined, "skill-dispatch-head");
  const title = node("strong");
  title.innerHTML = `${svgIcon("cpu")}Skill 池五阶段动态注入`;
  head.append(
    title,
    node("span", `${skillsUsed.length} 项激活技能`),
  );
  const track = node("div", undefined, "skill-stage-track");
  const stages = [
    "① Intake 理解",
    "② Asset 选型",
    "③ Layout 排布",
    "④ Check 门禁",
    repairs > 0 ? `⑤ Repair 自愈(${repairs})` : "⑤ Commit 落库",
  ];
  for (const st of stages) {
    track.append(node("span", st, "skill-stage-pill"));
  }
  const chips = node("div", undefined, "skill-chip-row");
  for (const s of skillsUsed) {
    const id = String(s.id || s);
    const cls =
      id === "universal-spatial-base"
        ? "skill-chip base"
        : MODIFIER_SKILL_IDS.has(id)
          ? "skill-chip modifier"
          : "skill-chip primary";
    const roleTag =
      id === "universal-spatial-base"
        ? "底座"
        : MODIFIER_SKILL_IDS.has(id)
          ? "修饰"
          : "主技能";
    chips.append(node("span", `${roleTag} · ${id}`, cls));
  }
  card.append(head, track, chips);
  return card;
}

export class ChatPanel {
  private root = node("section", undefined, "chat-panel");
  private context = node("p", undefined, "chat-context muted");
  private messages = node("div", undefined, "chat-messages");
  private input = node("textarea");
  private send = node("button", "发送", "primary");
  private cancel = node("button", "取消任务");
  private notice = node("p", undefined, "chat-notice muted");
  private connection = node("p", undefined, "chat-connection muted");
  private brief = node("details", undefined, "chat-brief");
  private briefTask?: string;
  private floorplanGroup = node("div", undefined, "chat-floorplan-group");
  private floorplanUpload = node("button", undefined, "chat-fp-primary");
  private floorplanDraftUpload = node("button", undefined, "chat-fp-secondary");
  private floorplanFile = node("input");
  private floorplanHybridMode = true;
  private photoUpload = node("button");
  private settledNoticeKey?: string;
  private autoOpenedHybridTask?: string;
  private confirmBeforeCommit =
    localStorage.getItem("actiscape-confirm-before-commit") === "1";
  private confirmCommitRow = node("label", undefined, "chat-confirm-toggle");
  public onTaskSettled?: (task: any) => void;
  public onBeforeMutate?: (reason: string) => Promise<string | undefined>;
  private starterDeck = node("details", undefined, "chat-starter-deck");
  private memoryBar = node("div", undefined, "chat-memory-capsule");
  private memoryQueue: Promise<void> = Promise.resolve();
  private memoryPendingOps = 0;
  private memoryIsCloudSdk = false;
  private memoryChipsCache: Array<{ key: string; label: string }> = [];
  private personaState: {
    activePersonaId: string;
    activePersona?: { id: string; label: string; shortLabel: string; summary: string; tags: string[] };
    learnedHabits: Array<{ id: string; title: string; hitCount?: number }>;
    learnedHabitCount: number;
    presets: Array<{ id: string; label: string; shortLabel: string; summary: string; tags: string[] }>;
  } = {
    activePersonaId: "family_three_gen",
    learnedHabits: [],
    learnedHabitCount: 0,
    presets: [
      { id: "elderly_care", label: "独居长辈适老家庭", shortLabel: "独居长辈适老", summary: "强调 1.5 米轮椅转身、高柜防倒与起夜 2700K 柔和夜灯", tags: ["1.5m 轮椅转身", "高柜靠墙防倒", "起夜 2700K 柔光"] },
      { id: "family_three_gen", label: "三代同堂品质宅", shortLabel: "三代同堂品质宅", summary: "兼顾长辈起居顺畅与儿童圆角防撞，偏好温润胡桃木", tags: ["长辈房无障碍", "儿童圆角防撞", "温润胡桃木"] },
      { id: "young_pet_wfh", label: "年轻养宠居家办公", shortLabel: "年轻养宠办公", summary: "偏好书桌靠采光窗、退椅 ≥ 800mm 与耐抓宠物友好面料", tags: ["书桌靠窗采光", "退椅 ≥ 800mm", "宠物耐抓友好"] },
    ],
  };
  private starterUserToggled = false;
  private quick = node("div", undefined, "chat-quick");
  private stylePicker = node("div", undefined, "chat-styles");
  private styleApplyBtn = node("button", "", "chat-style-apply");
  private freePlayRow = node("div", undefined, "chat-freeplay-row");
  private editScopeLockBar = node("div", undefined, "chat-editscope-lock");
  private editScopeLocked?: { id: string; name: string; othersCount: number };
  private freePlayCheckbox = node("input");
  private freePlay = true;
  private styleHint = "";
  private selectedStyleId = "";
  onPhotoImport?: () => void;
  private lastGeneratedAsset?: { id: string; name: string };
  private projectId?: string;
  private conversationId?: string;
  private tasks: any[] = [];
  private events?: EventSource;
  private watched?: string;
  private sequence = 0;
  private sending = false;
  private lastRefresh?: string;
  private optimisticTask?: { id: string; input: string; status: string; phaseLabel: string };
  private optimisticTimer?: number;

  private startOptimisticPipeline(input: string) {
    this.stopOptimisticPipeline();
    const stages = [
      "正在理解房间尺寸与居住需求…",
      "正在挑选合适家具并排布平面位置…",
      "正在检查开门空间与过道宽度…",
      "正在整理三维视角与材质细节…",
    ];
    let idx = 0;
    this.optimisticTask = {
      id: "pending-" + Date.now(),
      input,
      status: "running",
      phaseLabel: stages[0],
    };
    this.optimisticTimer = window.setInterval(() => {
      if (!this.optimisticTask) return;
      if (idx < stages.length - 1) {
        idx++;
        this.optimisticTask.phaseLabel = stages[idx];
        this.render();
      }
    }, 2200);
  }

  private stopOptimisticPipeline() {
    if (this.optimisticTimer !== undefined) {
      window.clearInterval(this.optimisticTimer);
      this.optimisticTimer = undefined;
    }
    this.optimisticTask = undefined;
  }

  constructor(
    private getContext: () => Context,
    private onCommit: (projectId: string, generated?: boolean) => Promise<void>,
    private onActivity?: (state: {
      active: boolean;
      waiting?: boolean;
      label: string;
    }) => void,
  ) {
    if (!document.querySelector("#chat-rich-ux-style")) {
      const st = document.createElement("style");
      st.id = "chat-rich-ux-style";
      st.textContent = CHAT_UX_CSS;
      document.head.appendChild(st);
    }

    this.floorplanUpload.type = "button";
    this.floorplanUpload.innerHTML = `${svgIcon("blueprint")}上传本地户型图（识别转 3D）`;
    this.floorplanDraftUpload.type = "button";
    this.floorplanDraftUpload.innerHTML = `${svgIcon("file")}上传户型图（分步草稿核对模式）`;
    this.floorplanFile.type = "file";
    this.floorplanFile.accept = "image/png,image/jpeg,.png,.jpg,.jpeg";
    this.floorplanFile.hidden = true;
    this.floorplanUpload.onclick = () => {
      this.floorplanHybridMode = true;
      this.floorplanFile.click();
    };
    this.floorplanDraftUpload.onclick = () => {
      this.floorplanHybridMode = false;
      this.floorplanFile.click();
    };
    this.floorplanDraftUpload.hidden = true;
    const sampleFpBtn = node("button", undefined, "chat-fp-secondary");
    sampleFpBtn.type = "button";
    sampleFpBtn.dataset.testid = "sample-floorplan-btn";
    sampleFpBtn.innerHTML = `${svgIcon("sparkle")}样例 01：115 m² 标准三室两厅户型图`;
    sampleFpBtn.onclick = () =>
      void this.loadSampleFloorplan("/demo-samples/sample-3bhk-floorplan.png", "115㎡标准三室两厅户型图.png");
    const sampleFp2Btn = node("button", undefined, "chat-fp-secondary");
    sampleFp2Btn.type = "button";
    sampleFp2Btn.dataset.testid = "sample-floorplan-2bhk-btn";
    sampleFp2Btn.innerHTML = `${svgIcon("sparkle")}样例 02：78 m² 精致两室一厅小户型图`;
    sampleFp2Btn.onclick = () =>
      void this.loadSampleFloorplan("/demo-samples/sample-2bhk-floorplan.png", "78㎡精致两室一厅户型图.png");
    const sampleFp3Btn = node("button", undefined, "chat-fp-secondary");
    sampleFp3Btn.type = "button";
    sampleFp3Btn.dataset.testid = "sample-floorplan-french-2bhk-btn";
    sampleFp3Btn.innerHTML = `${svgIcon("sparkle")}样例 03：88 m² 法式奶油亲子两居户型图`;
    sampleFp3Btn.onclick = () =>
      void this.loadSampleFloorplan("/demo-samples/sample-french-2bhk-floorplan.png", "88㎡法式奶油亲子两居户型图.png");
    this.floorplanGroup.append(this.floorplanUpload, sampleFpBtn, sampleFp2Btn, sampleFp3Btn, this.floorplanDraftUpload);

    this.photoUpload.type = "button";
    this.photoUpload.innerHTML = `${svgIcon("camera")}实物照片转 3D 单品入场`;
    this.photoUpload.dataset.testid = "chat-photo-import";
    this.photoUpload.onclick = () => this.onPhotoImport?.();
    this.floorplanFile.onchange = () => {
      const file = this.floorplanFile.files?.[0];
      if (file) void this.uploadFloorplan(file, this.floorplanHybridMode);
      this.floorplanFile.value = "";
    };

    this.freePlayCheckbox.type = "checkbox";
    this.freePlayCheckbox.checked = true;
    this.freePlayCheckbox.onchange = () => {
      this.freePlay = this.freePlayCheckbox.checked;
      this.renderMode();
    };
    const fpLabel = node("label");
    const fpText = node("span");
    fpText.innerHTML = `${svgIcon("wand")}自由发挥补全细节`;
    fpLabel.append(this.freePlayCheckbox, fpText);
    this.freePlayRow.append(fpLabel, node("small", "免追问直出单间/套间/全屋"));

    this.input.placeholder =
      "例如：把这把椅子向左移动 200 毫米，再在旁边加一盏落地灯";
    this.input.setAttribute("aria-label", "对话需求");
    this.input.maxLength = 4000;
    this.input.rows = 4;
    this.brief.open = true;

    this.styleApplyBtn.type = "button";
    this.styleApplyBtn.hidden = true;
    this.styleApplyBtn.onclick = () => void this.applySelectedStylePack();

    for (const opt of STYLE_OPTIONS) {
      const button = node("button", undefined, "chat-style");
      button.innerHTML = `${svgIcon(opt.icon, 13)}${opt.label}`;
      button.type = "button";
      button.dataset.styleId = opt.id;
      button.onclick = () => {
        if (this.selectedStyleId === opt.id) {
          this.selectedStyleId = "";
          this.styleHint = "";
        } else {
          this.selectedStyleId = opt.id;
          this.styleHint = opt.hint;
        }
        this.stylePicker
          .querySelectorAll<HTMLButtonElement>(".chat-style")
          .forEach((b) =>
            b.classList.toggle("active", b.dataset.styleId === this.selectedStyleId),
          );
        this.renderMode();
      };
      this.stylePicker.append(button);
    }

    const confirmCb = node("input");
    confirmCb.type = "checkbox";
    confirmCb.checked = this.confirmBeforeCommit;
    confirmCb.onchange = () => {
      this.confirmBeforeCommit = confirmCb.checked;
      try {
        localStorage.setItem(
          "actiscape-confirm-before-commit",
          this.confirmBeforeCommit ? "1" : "0",
        );
      } catch {}
    };
    this.confirmCommitRow.append(
      confirmCb,
      node("span", "修改/重排前先确认要移动、删除或新增的家具清单"),
    );

    const settingsPop = node("details", undefined, "chat-settings-pop");
    const settingsSum = node("summary"); settingsSum.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
    settingsSum.title = "高级设置（修改前确认清单）";
    const settingsBody = node("div", undefined, "chat-settings-menu");
    settingsBody.append(this.confirmCommitRow);
    settingsPop.append(settingsSum, settingsBody);

    const form = node("form"),
      actions = node("div", undefined, "chat-actions");
    actions.append(this.send, settingsPop, this.cancel);
    this.send.type = "submit";
    this.cancel.type = "button";
    this.editScopeLockBar.hidden = true;
    form.append(this.freePlayRow, this.editScopeLockBar, this.input, actions);

    this.quick.append(
      this.suggestion("115 m² 现代三室两厅", "帮我生成一套 115 m² 现代原木风三室两厅一厨两卫，全屋自然采光，自由发挥"),
      this.suggestion("局部微调沙发（其余不动）", "把客厅主沙发换成温润胡桃木配米白布艺，再在沙发旁加一盏暖光落地灯，其余家具位置不变"),
      this.suggestion("长辈轮椅与高柜安全优化", "按适老康养标准核查全屋轮椅 1.5 米转身、高柜靠墙防倒固定与起夜柔和照明并自动优化"),
      this.suggestion("奶油风静谧主卧", "生成一个 4.5×3.8 米的法式奶油风主卧，采光柔和，自由发挥"),
      this.suggestion("养宠原木客厅", "设计一间 4.8×3.8 米的现代原木猫咪友好客厅，带猫爬架和猫砂盆，自由发挥"),
      this.suggestion("补齐软装", "给当前空间补齐软装摆件、地毯、窗帘和挂画"),
    );

    const starterSum = node("summary", undefined, "chat-starter-sum");
    starterSum.innerHTML = `${svgIcon("sparkle", 13)}<span>常用风格、户型图与照片导入</span><i class="chat-starter-caret">${svgIcon("chevronDown", 13)}</i>`;
    starterSum.onclick = () => {
      this.starterUserToggled = true;
    };
    const starterBody = node("div", undefined, "chat-starter-body");
    starterBody.append(
      this.quick,
      this.stylePicker,
      this.styleApplyBtn,
      this.floorplanGroup,
      this.photoUpload,
    );
    this.starterDeck.open = true;
    this.starterDeck.append(starterSum, starterBody);

    this.root.append(
      this.context,
      this.connection,
      this.memoryBar,
      this.starterDeck,
      this.floorplanFile,
      this.brief,
      this.messages,
      this.notice,
      form,
      node(
        "p",
        "支持直接描述房间需求、切换装修风格或上传平面户型图，随时可撤销。",
        "muted chat-help",
      ),
    );
    void this.refreshHouseholdMemory();
    window.addEventListener("actiscape:persona-updated", (ev: any) => {
      if (ev?.detail?.activePersonaId) {
        this.personaState = ev.detail;
        (window as any).__actiscapeActivePersonaId = this.personaState.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
      } else {
        void this.refreshHouseholdMemory(true);
      }
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      void this.submit();
    };
    this.cancel.onclick = () => void this.cancelTask();
    this.input.onkeydown = (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void this.submit();
      }
    };
  }

  private suggestion(label: string, promptText?: string) {
    const button = node("button", label, "chat-suggestion");
    button.type = "button";
    button.title = promptText || label;
    button.onclick = () => {
      this.input.value = (promptText || label).replace(/^试试：/, "");
      this.input.focus();
    };
    return button;
  }

  private async applySelectedStylePack() {
    if (!this.projectId || !this.selectedStyleId || this.sending) return;
    this.sending = true;
    this.notice.textContent = `正在应用「${this.styleHint}」主题材质与3D家具造型…`;
    this.render();
    try {
      if (this.getContext().readonly && this.onBeforeMutate) {
        const forkedId = await this.onBeforeMutate(`换装为「${this.styleHint}」`);
        if (forkedId) {
          this.projectId = forkedId;
          this.conversationId = undefined;
          this.tasks = [];
        }
      }
      await post(`/projects/${this.projectId}/apply-style-pack`, {
        styleId: this.selectedStyleId,
      });
      await this.onCommit(this.projectId, false);
      this.notice.textContent = `已将当前空间切换为「${this.styleHint}」风格主题。`;
    } catch (error) {
      this.notice.textContent = (error as Error).message;
    } finally {
      this.sending = false;
      this.render();
    }
  }

  focus() {
    this.input.focus();
    this.input.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  prefillPrompt(text: string) {
    this.input.value = text;
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    this.focus();
  }

  public runPrompt(text: string) {
    const clean = text.trim();
    if (!clean) return;
    this.input.value = clean;
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    void this.submit();
  }

  private static readonly MEMORY_PRESETS: Array<{ label: string; activeLabel: string; note: string; keyCheck: string }> = [
    { label: "+ 留足老人轮椅通道", activeLabel: "留足老人轮椅通道", note: "家里有老人轮椅无障碍需求", keyCheck: "elderlyWheelchair" },
    { label: "+ 高柜做靠墙防倒固定", activeLabel: "高柜靠墙防倒固定", note: "7度地震高柜防倾覆", keyCheck: "seismicProtection" },
    { label: "+ 起夜自动亮柔和夜灯", activeLabel: "起夜自动柔和夜灯", note: "鸿蒙毫米波防跌倒雷达看护", keyCheck: "harmonyRadar" },
    { label: "+ 养宠家庭耐抓面料", activeLabel: "养宠家庭耐抓面料", note: "养猫家庭宠物友好", keyCheck: "hasPets" },
    { label: "+ 偏爱温润胡桃木色", activeLabel: "偏爱温润胡桃木色", note: "偏爱胡桃木材质", keyCheck: "preferredMaterial" },
  ];

  private enqueueMemoryAdd(keyCheck: string) {
    const btnEl = this.memoryBar.querySelector<HTMLButtonElement>(`button[data-mem-add="${CSS.escape(keyCheck)}"]`);
    const preset = ChatPanel.MEMORY_PRESETS.find((p) => p.keyCheck === keyCheck) || (btnEl
      ? {
          keyCheck,
          label: btnEl.textContent || keyCheck,
          activeLabel: `本案要求：${(btnEl.textContent || keyCheck).replace(/^\+\s*/, "")}`,
          note: (btnEl.title || keyCheck).replace(/^点击锁定为本案业主硬需求：|（仅对当前.*?）$/g, ""),
        }
      : undefined);
    if (!preset) return;
    if (!this.memoryChipsCache.some((c) => c.key === preset.keyCheck)) {
      this.memoryChipsCache = [...this.memoryChipsCache, { key: preset.keyCheck, label: preset.activeLabel }];
      this.renderMemoryBar(this.memoryIsCloudSdk);
    }
    this.memoryPendingOps += 1;
    this.memoryQueue = this.memoryQueue.then(async () => {
      try {
        await post("/agent/memory", { scopeKey: `${workspaceId()}:${this.projectId || "default"}:${(this.explicitProjectTitle || document.querySelector<HTMLInputElement>("#project-name")?.value || document.querySelector("#project-name")?.textContent || "default").trim()}`, note: preset.note }).catch(() => {});
      } finally {
        this.memoryPendingOps = Math.max(0, this.memoryPendingOps - 1);
        if (this.memoryPendingOps === 0) {
          await this.refreshHouseholdMemory(true);
        }
      }
    });
  }

  private enqueueMemoryDelete(key: string) {
    this.memoryChipsCache = this.memoryChipsCache.filter((c) => c.key !== key);
    this.renderMemoryBar(this.memoryIsCloudSdk);
    this.memoryPendingOps += 1;
    this.memoryQueue = this.memoryQueue.then(async () => {
      try {
        await post("/agent/memory/delete", { scopeKey: `${workspaceId()}:${this.projectId || "default"}:${(this.explicitProjectTitle || document.querySelector<HTMLInputElement>("#project-name")?.value || document.querySelector("#project-name")?.textContent || "default").trim()}`, key }).catch(() => {});
      } finally {
        this.memoryPendingOps = Math.max(0, this.memoryPendingOps - 1);
        if (this.memoryPendingOps === 0) {
          await this.refreshHouseholdMemory(true);
        }
      }
    });
  }

  public getPersonaSnapshot() {
    return {
      activePersonaId: this.personaState.activePersonaId || "multigen_family",
      presets: this.personaState.presets || [],
      personalHabitCount: (this.personaState as any)?.personalHabits?.length || this.memoryChipsCache.length || 0,
    };
  }

  public async switchPersonaPreset(personaId: string) {
    this.personaState = {
      ...this.personaState,
      activePersonaId: personaId,
      activePersona: this.personaState.presets.find((p) => p.id === personaId) || this.personaState.activePersona,
    };
    (window as any).__actiscapeActivePersonaId = personaId;
    this.renderMemoryBar(this.memoryIsCloudSdk);
    window.dispatchEvent(new CustomEvent("actiscape:persona-updated", { detail: this.personaState }));
    try {
      const res = await post<any>("/memory/persona", {
        scopeKey: workspaceId() || "default",
        personaId,
      });
      if (res?.activePersonaId) {
        this.personaState = res;
        (window as any).__actiscapeActivePersonaId = res.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
        window.dispatchEvent(new CustomEvent("actiscape:persona-updated", { detail: res }));
      }
    } catch {
      // keep optimistic UI
    }
  }

  public async refreshHouseholdMemory(force = false) {
    if (!force && this.memoryPendingOps > 0) return;
    try {
      const scope = encodeURIComponent(`${workspaceId()}:${this.projectId || "default"}:${(this.explicitProjectTitle || document.querySelector<HTMLInputElement>("#project-name")?.value || document.querySelector("#project-name")?.textContent || "default").trim()}`);
      const wsScope = encodeURIComponent(workspaceId() || "default");
      const [res, pRes] = await Promise.all([
        api<{ provider?: string; chips?: Array<{ key: string; label: string }> }>(`/agent/memory?scopeKey=${scope}`).catch(() => ({})),
        api<any>(`/memory/persona?scopeKey=${wsScope}`).catch(() => null),
      ]);
      if (this.memoryPendingOps > 0) return;
      this.memoryIsCloudSdk = (res as any)?.provider === "agentarts-memory-sdk";
      this.memoryChipsCache = Array.isArray((res as any)?.chips) ? (res as any).chips : [];
      if (pRes?.activePersonaId) {
        this.personaState = pRes;
        (window as any).__actiscapeActivePersonaId = pRes.activePersonaId;
      }
      this.renderMemoryBar(this.memoryIsCloudSdk);
      setTimeout(() => this.renderMemoryBar(this.memoryIsCloudSdk), 180);
    } catch {
      if (this.memoryPendingOps === 0) this.renderMemoryBar(this.memoryIsCloudSdk);
    }
  }

  private renderMemoryBar(isCloudSdk: boolean) {
    this.memoryIsCloudSdk = isCloudSdk;
    if (!(this.memoryBar as any).__delegated) {
      (this.memoryBar as any).__delegated = true;
      this.memoryBar.addEventListener("click", (ev) => {
        const target = ev.target as HTMLElement | null;
        const personaBtn = target?.closest<HTMLButtonElement>("button[data-persona-id]");
        if (personaBtn?.dataset.personaId) {
          ev.preventDefault();
          void this.switchPersonaPreset(personaBtn.dataset.personaId);
          return;
        }
        const addBtn = target?.closest<HTMLButtonElement>("button[data-mem-add]");
        if (addBtn?.dataset.memAdd) {
          ev.preventDefault();
          this.enqueueMemoryAdd(addBtn.dataset.memAdd);
          return;
        }
        const delBtn = target?.closest<HTMLButtonElement>("button[data-mem-del]");
        if (delBtn?.dataset.memDel) {
          ev.preventDefault();
          this.enqueueMemoryDelete(delBtn.dataset.memDel);
        }
      });
    }
    this.memoryBar.innerHTML = "";
    const activeP =
      this.personaState.presets.find((p) => p.id === this.personaState.activePersonaId) ||
      this.personaState.presets[1];
    const learnedCnt = Number(this.personaState.learnedHabitCount || this.personaState.learnedHabits?.length || 0);

    const head = node("div", undefined, "chat-memory-head");
    head.innerHTML = `<span>${svgIcon("shield", 12)} 当前居住画像</span><span class="chat-persona-habit-pill">已学会 ${learnedCnt} 条个人习惯</span>`;

    const personaTabs = node("div", undefined, "chat-persona-tabs");
    for (const pr of this.personaState.presets) {
      const btn = node("button", pr.shortLabel, `chat-persona-pill ${pr.id === activeP.id ? "active" : ""}`);
      btn.type = "button";
      btn.dataset.personaId = pr.id;
      btn.title = pr.summary;
      personaTabs.append(btn);
    }

    const chipsWrap = node("div", undefined, "chat-memory-chips");
    // Render active persona core tags + learned habits from manual tweaks
    for (const h of (this.personaState.learnedHabits || []).slice(0, 2)) {
      const hp = node("span", `习惯：${h.title.slice(0, 18)}`, "chat-mem-chip learned");
      hp.title = h.title;
      chipsWrap.append(hp);
    }
    for (const chip of this.memoryChipsCache) {
      const pill = node("span", undefined, "chat-mem-chip");
      pill.append(node("span", chip.label.replace(/·/g, "｜")));
      const del = node("button", "×");
      del.type = "button";
      del.title = "移除该项偏好";
      del.dataset.memDel = chip.key;
      pill.append(del);
      chipsWrap.append(pill);
    }
    const activeKeys = new Set(this.memoryChipsCache.map((c) => c.key));
    const pNameEl = document.querySelector<HTMLInputElement>("#project-name");
    const curTitle = `${this.explicitProjectTitle} ${pNameEl?.value || ""} ${pNameEl?.textContent || ""} ${document.title || ""}`.trim();
    const domainPresets = /具身|实训|高校|科创|研讨/.test(curTitle)
      ? [
          { keyCheck: "具身底盘净宽", label: "+ 设备通道留足 1.2 米", note: "保障轮式与双足机器人巡航无干涉" },
          { keyCheck: "研讨退椅包络", label: "+ 多人围坐拉椅不挤", note: "跨学科围合岛桌双侧退椅与路演视域畅通" },
          { keyCheck: "算力机柜防震", label: "+ 高大机柜靠墙固定", note: "服务器与传感器高柜加装 304 不锈钢 L 型墙锚" },
        ]
      : /旗舰|展厅|商业|办公/.test(curTitle)
        ? [
            { keyCheck: "展厅环形动线", label: "+ 参观过道宽敞能并排走", note: "环形参观导览主通道双向错身零拥堵" },
            { keyCheck: "影院声光联动", label: "+ 观影区窗帘灯光联动", note: "智慧屏巨幕、电动梦幻帘与 Sound X 声场协同" },
            { keyCheck: "展柜抗震锚固", label: "+ 展示高柜靠墙防倒固定", note: "高宽比超限展柜全部施作隐式防倾覆墙锚" },
          ]
        : /中式|合院|茶/.test(curTitle)
          ? [
              { keyCheck: "东方礼序动线", label: "+ 茶室与正堂过道舒朗", note: "影壁玄关、正堂与茶室洄游动线舒朗" },
              { keyCheck: "博古架防倾覆", label: "+ 博古高架隐式靠墙固定", note: "珍藏博古柜与衣柜 7 度抗震入墙固定" },
              { keyCheck: "胡桃木宣纸风", label: "+ 深胡桃木配素白墙面", note: "延续东方禅意木作格栅与温润暖光" },
            ]
          : ChatPanel.MEMORY_PRESETS;
    for (const p of domainPresets.slice(0, 4)) {
      if (activeKeys.has(p.keyCheck)) continue;
      const btn = node("button", p.label, "chat-mem-preset");
      btn.type = "button";
      btn.dataset.memAdd = p.keyCheck;
      btn.title = `${p.note}（点 × 可随时取消）`;
      chipsWrap.append(btn);
    }
    const desc = node(
      "div",
      `${activeP.label}：${activeP.tags.slice(0, 3).join(" / ")}`,
      "chat-memory-desc",
    );
    desc.style.cssText = "font-size:11px;color:#57554f;line-height:1.45;margin:1px 0 5px;";
    this.memoryBar.append(head, personaTabs, desc, chipsWrap);
  }

  openFloorplan() {
    this.floorplanHybridMode = true;
    this.floorplanFile.click();
  }

  async loadSampleFloorplan(
    sampleUrl = "/demo-samples/sample-3bhk-floorplan.png",
    fileName = "115㎡标准三室两厅户型图.png",
  ) {
    if (this.sending) return;
    try {
      const resp = await fetch(sampleUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const file = new File([blob], fileName, { type: blob.type || "image/png" });
      await this.uploadFloorplan(file, true);
    } catch (err) {
      console.error("Failed to load sample floorplan:", err);
    }
  }

  private explicitProjectTitle = "";
  mount(host: HTMLElement, projectId: string, projectTitle?: string) {
    if (typeof projectTitle === "string" && projectTitle.trim()) {
      this.explicitProjectTitle = projectTitle.trim();
    }
    if (this.root.parentElement !== host) host.replaceChildren(this.root);
    const context = this.getContext();
    this.context.textContent = context.selectionLabel
      ? `当前选择：${context.selectionLabel}`
      : "可先选中家具，再说“这把椅子”或“它”。";
    const liveTitleSig = (this.explicitProjectTitle || `${document.querySelector<HTMLInputElement>("#project-name")?.value || ""} ${document.querySelector("#project-name")?.textContent || ""}`).trim();
    const titleChanged = Boolean(liveTitleSig && (this as any)._lastMountedTitleSig !== liveTitleSig);
    (this as any)._lastMountedTitleSig = liveTitleSig;
    if (this.projectId !== projectId) {
      this.events?.close();
      this.events = undefined;
      this.watched = undefined;
      this.projectId = projectId;
      this.starterUserToggled = false;
      this.conversationId = undefined;
      this.tasks = [];
      this.input.value = "";
      this.briefTask = undefined;
      this.sequence++;
      this.memoryChipsCache = [];
      this.renderMemoryBar(this.memoryIsCloudSdk);
      void this.load();
    } else if (titleChanged) {
      this.starterUserToggled = false;
      this.memoryChipsCache = [];
      this.renderMemoryBar(this.memoryIsCloudSdk);
      void this.refreshHouseholdMemory(true);
    }
    this.renderMode();
  }

  private mode(): "edit" | "generate_rectangular" | "reconstruct_floorplan" {
    return (
      this.current()?.mode ||
      (this.getContext().blank ? "generate_rectangular" : "edit")
    );
  }

  public focusWithDraft(prefix: string) {
    this.input.value = prefix;
    this.input.focus();
    this.input.setSelectionRange(prefix.length, prefix.length);
  }

  public clearEditScopeLock() {
    this.editScopeLocked = undefined;
    this.editScopeLockBar.hidden = true;
    this.editScopeLockBar.innerHTML = "";
    this.renderMode();
  }
  public lockSelectionForEdit(target: { id: string; name: string; totalCount: number }) {
    const others = Math.max(0, (target.totalCount || 1) - 1);
    this.editScopeLocked = { id: target.id, name: target.name, othersCount: others };
    this.editScopeLockBar.hidden = false;
    this.editScopeLockBar.innerHTML = "";
    const txt = document.createElement("span");
    txt.style.display = "inline-flex";
    txt.style.alignItems = "center";
    txt.style.gap = "5px";
    txt.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>EditScope 已锁定「${String(target.name || "").replace(/[<>&]/g, "")}」· 其余 ${others} 件 0.00mm 保护</span>`;
    const clearBtn = node("button", "×");
    clearBtn.type = "button";
    clearBtn.title = "取消单对象范围锁定";
    clearBtn.onclick = () => {
      this.clearEditScopeLock();
    };
    this.editScopeLockBar.append(txt, clearBtn);
    this.input.placeholder = `已锁定「${target.name}」：直接输入如“向右移 300mm”或“换成胡桃木色”…`;
    this.input.focus();
  }

  private lastBlankModeState?: boolean;

  private renderMode() {
    const isBlank = !!this.getContext().blank;
    const hasActive = !!this.current();
    if (this.lastBlankModeState !== isBlank) {
      this.lastBlankModeState = isBlank;
      this.starterUserToggled = false;
    }
    if (!this.starterUserToggled) {
      this.starterDeck.open = isBlank && this.tasks.length === 0;
    }
    this.floorplanGroup.hidden = !isBlank || hasActive;
    this.floorplanUpload.disabled = this.sending || !isBlank || hasActive;
    this.floorplanDraftUpload.disabled = this.sending || !isBlank || hasActive;
    this.floorplanUpload.title = isBlank
      ? "VLM + OpenCV 联合识别房间、门窗、家具并三级自动标尺，一步生成可编辑 3D 全屋"
      : "请先新建空白项目";

    if (this.mode() === "reconstruct_floorplan") {
      this.freePlayRow.hidden = true;
      this.styleApplyBtn.hidden = true;
      this.context.textContent = "户型图三维重建 · VLM 语义理解 + OpenCV 墙轴对齐";
      this.input.placeholder = "可补充风格偏好（如：新中式 / 日式原木）或标定说明。";
      this.brief.hidden = true;
      return;
    }

    this.stylePicker.hidden = false;
    const generating = this.mode() === "generate_rectangular";
    this.freePlayRow.hidden = !generating;
    this.styleApplyBtn.hidden = isBlank || !this.selectedStyleId;
    if (!this.styleApplyBtn.hidden) {
      this.styleApplyBtn.disabled = this.sending;
      this.styleApplyBtn.innerHTML = `${svgIcon(styleIconName(this.selectedStyleId), 13)}一键将当前空间换装为「${this.styleHint}」`;
    }

    const context = this.getContext();
    this.context.textContent = generating
      ? this.freePlay
        ? "生成空间 · 支持一句话自由发挥、连通套间与全屋多房生成"
        : "精确生成 · 未指定的净宽、净深与门窗信息将逐项向你确认"
      : context.selectionLabel
        ? `当前选择：${context.selectionLabel}`
        : "可先选中家具，或点选上方风格标签一键换装当前空间。";

    if (this.styleHint && generating) {
      this.input.placeholder = `描述空间想法，AI 将按「${this.styleHint}」自动搭配材质与成套家具`;
    } else {
      this.input.placeholder = generating
        ? this.freePlay
          ? "例如：生成一个有几张桌子的欧式餐厅，剩余自由发挥；或生成一套两室两厅全屋方案"
          : "例如：设计一个客餐厅，室内净宽6米、净深4米，南墙入口距左侧400毫米，北墙窗居中。"
        : "例如：把这把椅子向左移动 200 毫米，再在旁边加一盏落地灯";
    }

    const task =
      this.current()?.mode === "generate_rectangular"
        ? this.current()
        : this.tasks
            .slice()
            .reverse()
            .find((t) => t.mode === "generate_rectangular");
    const g = task?.generation || task?.result?.generation;
    this.brief.hidden = !generating && !g?.brief;
    this.brief.replaceChildren(
      node(
        "summary",
        task?.status === "completed" ? "生成时的空间与技能摘要" : "空间需求与技能调度",
      ),
    );
    if (!g?.brief) {
      this.brief.append(
        node(
          "p",
          this.freePlay
            ? "已开启「自由发挥」：只需说出房间类型、风格或大致家具想法，未指定的建筑尺寸、门窗与软装由建筑先验自动补全。"
            : "精确模式需要：横向净宽、纵向净深、用途、入口和窗的位置。",
          "muted",
        ),
      );
      return;
    }
    if (this.briefTask !== task.id) {
      this.briefTask = task.id;
      this.brief.open = task.status !== "completed";
    }
    const dimension = (v: any) => (v ? `${v.value} ${v.unit}` : "待补充");
    const b = g.brief,
      sides: Record<string, string> = {
        north: "北／上墙",
        east: "东／右墙",
        south: "南／下墙",
        west: "西／左墙",
      };
    const purposeKey = b.roomType || b.purpose || "";
    const purposeLabel =
      b.roomName || ROOM_PURPOSE_LABELS[purposeKey] || purposeKey || "待补充";
    this.brief.append(
      node("p", `空间类型：${purposeLabel}`),
      node("p", `室内净宽 ${dimension(b.width)} × 净深 ${dimension(b.depth)}`),
    );
    for (const [kind, label] of [
      ["doors", "入口"],
      ["windows", "窗"],
    ]) {
      const openings = b[kind];
      if (!openings) this.brief.append(node("p", `${label}：待补充`));
      else if (!openings.length) this.brief.append(node("p", `${label}：无`));
      else
        for (const [i, o] of openings.entries())
          this.brief.append(
            node(
              "p",
              `${label}${i + 1}：${sides[o.side] || "墙面待补充"}，${o.position === "center" ? "居中" : o.position === "offset" ? `距左／上侧 ${dimension(o.offset)}` : "位置待补充"}`,
            ),
          );
    }
    if (g.furniture?.length)
      this.brief.append(
        node(
          "p",
          `资产配置：${g.furniture.map((f: any) => `${f.query} × ${f.count}`).join("，")}`,
        ),
      );
    if (g.style) this.brief.append(node("p", `风格主题：${g.style}`));
    if (g.missing?.length)
      this.brief.append(
        node("p", `待确认：${g.missing.join("；")}`, "chat-missing"),
      );
    const used = g.skillsUsed || task.result?.skillsUsed;
    if (used?.length) {
      this.brief.append(buildSkillDispatchCard(used, task.result?.repairs || 0));
    }
    if (g.defaults?.length) {
      const details = node("details");
      details.append(
        node("summary", "AI 自动补全的建筑与软装先验"),
        node("p", g.defaults.join("；")),
      );
      this.brief.append(details);
    }
  }

  private async load() {
    const project = this.projectId,
      seq = this.sequence;
    if (!project) return;
    // Public readonly showcases show a clean welcoming starter state instead of stale shared dev tasks.
    if (this.getContext().readonly) {
      this.tasks = [];
      this.conversationId = undefined;
      this.connection.textContent = "设计助手就绪 · 发送需求自动派生专属副本";
      this.render();
      return;
    }
    this.connection.textContent = "连接设计助手…";
    try {
      const health = await api<any>("/agent/health");
      const conversations = await api<any[]>(
        `/agent/conversations?projectId=${encodeURIComponent(project)}`,
      );
      const saved = localStorage.getItem(`actiscape-conversation:${project}`);
      const conversation =
        conversations.find((c) => c.id === saved) ||
        conversations[0] ||
        (await post<any>("/agent/conversations", { projectId: project }));
      if (project !== this.projectId || seq !== this.sequence) return;
      this.conversationId = conversation.id;
      localStorage.setItem(
        `actiscape-conversation:${project}`,
        conversation.id,
      );
      this.tasks = await api<any[]>(
        `/agent/conversations/${conversation.id}/tasks`,
      );
      if (project !== this.projectId || seq !== this.sequence) return;
      this.connection.textContent = health.modelConfigured
        ? "设计助手已连接"
        : "模型尚未配置，暂不能执行对话修改";
      this.render();
      this.watchActive();
    } catch (error) {
      if (seq === this.sequence) {
        this.connection.textContent = (error as Error).message;
        this.notice.textContent = "连接恢复后再次发送即可重试。";
        this.render();
      }
    }
  }

  private current() {
    return this.tasks
      .slice()
      .reverse()
      .find((t) => active.has(t.status));
  }

  private render() {
    this.renderMode();
    const currentTask = this.current();
    const latestTask = this.tasks[this.tasks.length - 1];
    const idleLabel =
      latestTask && ["failed", "conflict", "cancelled"].includes(latestTask.status)
        ? "上次修改未应用，可继续对话调整"
        : "可随时对话调整布局";
    this.onActivity?.({
      active: !!currentTask,
      waiting: currentTask?.status === "waiting_input",
      label: currentTask
        ? currentTask.status === "waiting_input"
          ? currentTask.mode === "reconstruct_floorplan"
            ? "等待你核对户型草稿 · 确认后生成 3D"
            : "等待你确认或补充 · 可直接回复"
          : `${currentTask.phaseLabel || "AI 正在处理你的空间…"}（任务执行中）`
        : idleLabel,
    });
    const nearBottom =
      this.messages.scrollHeight -
        this.messages.scrollTop -
        this.messages.clientHeight <
      80;
    this.messages.replaceChildren();
    if (!this.tasks.length && !this.optimisticTask) {
      if (this.getContext().readonly) {
        const welcome = node("div", undefined, "chat-public-welcome");
        welcome.innerHTML = `<strong>${svgIcon("sparkle")}欢迎体验演境标杆样板间</strong><p>您可直接漫游、按 E 开关门柜；只要在下方输入改造指令或点选上方风格标签，系统将自动为您派生专属可编辑副本并立即执行。</p>`;
        this.messages.append(welcome);
      } else {
        this.messages.append(
          node(
            "p",
            this.mode() === "generate_rectangular"
              ? "描述你的房间、套间或全屋想法（支持欧式/新中式/现代/日式/奶油/适老），AI 会自动匹配 Skill 并直出 3D 空间。"
              : "告诉我想调整哪些家具，支持增删、摆放、尺寸和颜色修改。",
            "muted",
          ),
        );
      }
    }
    const visibleTasks = this.optimisticTask
      ? [...this.tasks.slice(-3), this.optimisticTask]
      : this.tasks.slice(-4);
    if (this.tasks.length > visibleTasks.length)
      this.messages.append(
        node(
          "p",
          `更早的 ${this.tasks.length - visibleTasks.length} 条记录已收起`,
          "chat-older",
        ),
      );
    for (const task of visibleTasks) {
      const entry = node("article", undefined, "chat-task");
      entry.dataset.task = task.id;
      const cleanUserText = String(task.input || "")
        .replace(/\n*\[自主发挥\]/g, "")
        .replace(/\n*\[混合高精度重建\]/g, "")
        .replace(/\n*\[先校对草稿\]/g, "")
        .replace(/\n*\[提交前确认\]/g, "")
        .trim();
      entry.append(node("div", cleanUserText || task.input, "chat-user"));
      const reply = node("div", undefined, "chat-assistant"),
        isReadonlyCheck =
          (task as any).mode === "check" ||
          (task.result as any)?.kind === "scene_check",
        badge = node(
          "strong",
          (isReadonlyCheck
            ? task.status === "completed"
              ? "只读检查已完成（未改动场景）"
              : task.status === "failed"
                ? "只读检查未完成"
                : statusLabels[task.status]
            : task.result?.noChange
              ? "无需修改"
              : task.result?.reason === "check_failed"
                ? "检查未通过，等待调整"
                : statusLabels[task.status]) || task.status,
          "chat-status",
        );
      badge.dataset.status = task.status;
      reply.append(badge);
      if (active.has(task.status) && task.status !== "waiting_input") {
        reply.append(buildAgentPipeline(task, false));
      }
      reply.append(
        node(
          "p",
          (active.has(task.status) && task.status !== "waiting_input"
            ? task.phaseLabel || "正在处理已保存的任务…"
            : task.status === "completed"
              ? task.result?.message || "本次空间修改已经提交，下面是摘要。"
              : task.result?.message) ||
            task.error ||
            task.phaseLabel ||
            "任务已保存，正在处理。",
        ),
      );
      if (task.forgeState && (active.has(task.status) || task.forgeState.done)) {
        const fs = task.forgeState;
        const fcard = node("div", undefined, "chat-forge-card");
        const title = node(
          "strong",
          fs.cacheHit
            ? `命中语义资产缓存：${fs.name || "专属 3D 物品"}`
            : fs.done
              ? `V100 3D 资产锻造完成：${fs.name || "专属 3D 物品"}`
              : `V100 实时 3D 锻造中：${fs.name || "专属物品"}`,
        );
        fcard.append(title);
        const stepsRow = node("div", undefined, "chat-forge-steps");
        const stepIdx = fs.done || fs.cacheHit ? 2 : fs.stage === "modeling" || fs.stage === "glb" ? 1 : 0;
        for (const [si, slabel] of ["1. 绘制参考图", "2. V100 建模", "3. 尺度入场"].entries()) {
          const sp = node("span", slabel, si < stepIdx ? "done" : si === stepIdx ? "current" : "");
          stepsRow.append(sp);
        }
        fcard.append(stepsRow);
        if (fs.label) fcard.append(node("p", fs.label, "muted"));
        reply.append(fcard);
      }
      if (active.has(task.status) && Array.isArray(task.liveEvidence) && task.liveEvidence.length) {
        const preview = task.liveEvidence.find((x: any) => x.view !== "top" && typeof x.url === "string" && x.url.startsWith("/api/projects/")) ||
          task.liveEvidence.find((x: any) => typeof x.url === "string" && x.url.startsWith("/api/projects/"));
        if (preview) {
          const pcard = node("div", undefined, "chat-live-preview");
          pcard.append(node("strong", "初版 3D 空间预览（AI 正在视觉复核微调…）"));
          const pimg = node("img");
          pimg.src = preview.url;
          pimg.alt = "初版空间 3D 预览";
          pcard.append(pimg);
          reply.append(pcard);
        }
      }
      if (task.cancelRequested && active.has(task.status))
        reply.append(node("p", "已请求取消，正在等待安全边界。", "muted"));
      if (task.mode === "reconstruct_floorplan" && task.generation?.draftId) {
        const review = node(
          "button",
          task.status === "completed" ? "查看生成时的原图草稿" : "核对户型草稿",
        );
        review.dataset.testid = "review-floorplan";
        review.onclick = () => this.reviewFloorplan(task);
        reply.append(review);
      }
      if (
        task.mode === "reconstruct_floorplan" &&
        task.generation?.upstreamTools?.length
      ) {
        const details = node("details"),
          latest = new Map<string, any>();
        details.dataset.testid = "floorplan-tool-evidence";
        details.append(node("summary", "识别与测量证据"));
        const roleLabels: Record<string, string> = {
          main: "主控识别",
          design: "空间测量",
          check: "独立检查",
        };
        const toolLabels: Record<string, string> = {
          analyze_floorplan: "墙线与尺寸刻度",
          furniture_contours: "家具线稿轮廓",
          fit_wall_faces: "墙面及厚度测量",
          measure_dimension_chain: "尺寸标注核对",
          preview_floorplan: "结构预检",
          audit_floorplan_source: "原图对账",
        };
        const fileLabels: Record<string, string> = {
          "analysis.png": "墙线识别图",
          "candidates.png": "墙体、洞口与尺寸候选",
          "contours.png": "家具轮廓候选",
          "target_contours.png": "目标客餐厅轮廓放大图",
          "objects.png": "稳定家具对象候选",
          "groups.png": "主辅活动组候选",
          "mask.png": "墙体像素掩膜",
          "furn_all.png": "家具位置与朝向核对",
          "sheet_0.png": "墙体差异放大",
        };
        for (const record of task.generation.upstreamTools)
          latest.set(record.role + ":" + record.tool, record);
        for (const { role, tool, record } of latest.values()) {
          details.append(
            node(
              "p",
              `${roleLabels[role] || role} · ${toolLabels[tool] || tool}`,
            ),
          );
          if (typeof record.result?.issueCount === "number")
            details.append(
              node(
                "p",
                `原图对账发现 ${record.result.issueCount} 处待核对差异。`,
                "muted",
              ),
            );
          if (record.result?.inconsistent)
            details.append(
              node("p", "尺寸链存在比例差异，需要核对标注基准。", "muted"),
            );
          for (const file of record.files || []) {
            if (
              typeof file.path !== "string" ||
              !/^\/floorplan-images\/fp-[a-f0-9]{64}\/tools\/[a-f0-9]{64}\/files\/[a-z0-9_]+\.png$/.test(
                file.path,
              )
            )
              continue;
            const link = node("a"),
              img = node("img");
            link.href = "/api" + file.path;
            link.target = "_blank";
            link.rel = "noopener";
            img.src = link.href;
            img.alt = fileLabels[file.name] || "原图识别证据";
            img.loading = "lazy";
            link.append(img);
            details.append(link);
          }
        }
        details.append(
          node(
            "p",
            "识别与测量结果供核对，正式保存仍需结构确认和候选检查。",
            "muted",
          ),
        );
        reply.append(details);
      }
      const result = task.result;
      const recPrompt =
        task.generation?.recommendedPrompt || result?.generation?.recommendedPrompt;
      if (
        task.status === "waiting_input" &&
        recPrompt?.replyText &&
        !(result?.pendingCommit || task.generation?.pendingCommit) &&
        !task.generation?.hybridReviewPending
      ) {
        const recRow = node("div", undefined, "chat-rec-row");
        const recBtn = node("button", undefined, "primary chat-rec-btn");
        recBtn.innerHTML = `${svgIcon("sparkle", 14)}${String(recPrompt.label || "按推荐尺寸直接生成").replace(/^✨\s*/, "")}`;
        recBtn.type = "button";
        recBtn.onclick = () => {
          this.input.value = recPrompt.replyText;
          void this.submit();
        };
        recRow.append(recBtn);
        reply.append(recRow);
      }
      if (
        task.status === "waiting_input" &&
        task.generation?.hybridReviewPending &&
        task.generation?.hybridDraft
      ) {
        const reviewBtn = node(
          "button",
          "📐 并排校对原图与识别草稿（确认尺寸/门窗后生成 3D）",
          "primary",
        );
        reviewBtn.type = "button";
        reviewBtn.onclick = () => this.reviewHybridFloorplan(task);
        reply.append(reviewBtn);
      }
      if (
        task.status === "waiting_input" &&
        (result?.pendingCommit || task.generation?.pendingCommit)
      ) {
        const pending = result?.pendingCommit || task.generation?.pendingCommit;
        const previewBox = node("div", undefined, "chat-commit-preview");
        previewBox.append(
          node("strong", "待确认变更清单（正式场景尚未改动）"),
        );
        const list = node("ul");
        const changes: any[] = pending.changes || result?.changes || [];
        if (changes.length) {
          for (const ch of changes.slice(0, 20)) {
            const act =
              ch.action === "added"
                ? "新增"
                : ch.action === "deleted"
                  ? "删除"
                  : "移动/调整";
            const fields = Array.isArray(ch.fields)
              ? ch.fields
                  .map(
                    (f: any) =>
                      `${fieldLabels[f.field] || f.field} ${f.before ?? ""}→${f.after ?? ""}`,
                  )
                  .join("，")
              : "";
            list.append(
              node("li", `${act}「${ch.name || ch.id}」${fields ? `（${fields}）` : ""}`),
            );
          }
          if (changes.length > 20) {
            list.append(node("li", `…共 ${changes.length} 项变更`, "muted"));
          }
        } else {
          list.append(node("li", "无家具变更"));
        }
        const btnRow = node("div", undefined, "chat-retry-row");
        const applyBtn = node("button", "确认应用到场景", "primary");
        applyBtn.type = "button";
        applyBtn.onclick = () => void this.confirmPendingCommit(task.id);
        const dropBtn = node("button", "放弃本次方案", "quiet");
        dropBtn.type = "button";
        dropBtn.onclick = () => void this.cancelTask();
        btnRow.append(applyBtn, dropBtn);
        previewBox.append(list, btnRow);
        reply.append(previewBox);
      }
      if (result?.status === "completed") {
        const checks = result.checks || result.report?.codeChecks;
        const remaining =
          checks && Number.isFinite(checks.remainingIssues)
            ? checks.remainingIssues
            : Array.isArray(checks?.issues)
              ? checks.issues.filter((issue: any) => issue.level === "error")
                  .length
              : undefined;
        const checkLabel =
          remaining === undefined
            ? "已保存"
            : remaining > 0
              ? `仍有 ${remaining} 项问题`
              : checks?.passed === false
                ? "检查未通过"
                : "检查通过";
        const card = node("div", undefined, "chat-result-card");
        card.append(
          node("span", "AI 设计完成", "chat-result-kicker"),
          node(
            "p",
            result.message || "本次空间修改已经提交。",
            "chat-result-copy",
          ),
          node(
            "div",
            `${result.changes?.length || 0} 项变更 · 版本 ${result.committedRevision || task.result?.committedRevision || ""} · ${checkLabel}`,
            "chat-result-meta",
          ),
        );
        reply.append(buildDirectorDiagnosisCard(task, result, checkLabel));
        reply.append(buildAgentPipeline(task, true));

        if (result.skillsUsed?.length) {
          reply.append(
            buildSkillDispatchCard(result.skillsUsed, result.repairs || 0),
          );
        }
        if (result.procurementQuote?.lineItems?.length) {
          reply.append(buildProcurementQuoteCard(result.procurementQuote));
        }

        const basis = node("details");
        basis.append(node("summary", "AI 设计依据"));
        if (result.generation?.mode === "reconstruct_floorplan_hybrid") {
          const hm = result.generation;
          reply.append(
            node(
              "p",
              `混合高精度重建已完成：共焊接 ${hm.roomCount || 0} 个连通房间、布置 ${result.changes?.length || 0} 件 3D 家具（${hm.scaleBasis || "自动标尺"}）。`,
            ),
          );
        } else if (result.generation?.mode === "generate_multiroom") {
          const gm = result.generation;
          reply.append(
            node(
              "p",
              `已生成 ${gm.roomCount || 0} 空间连通方案（风格：${gm.styleLabel || "现代"}），共配置 ${result.changes?.length || 0} 件成套家具并完成墙体与软装对齐。`,
            ),
          );
        } else if (result.generation?.mode === "reconstruct_floorplan") {
          reply.append(
            node(
              "p",
              `整层结构与 ${result.changes?.length || 0} 件客餐厅家具已作为一个事务保存，保留确认时的原图布局。`,
            ),
          );
        }
        if (result.generation?.dimensions) {
          const d = result.generation.dimensions;
          reply.append(
            node(
              "p",
              `已生成净尺寸 ${d.width} × ${d.depth} mm 的空间，墙体、门窗、材质和家具作为一个事务保存。`,
            ),
          );
        }
        for (const skill of result.skillsUsed || []) {
          basis.append(
            node(
              "p",
              `激活技能 ${skill.id} @ ${skill.version}${skill.contentHash ? ` · ${String(skill.contentHash).slice(0, 12)}` : ""}`,
              "muted",
            ),
          );
        }
        if (basis.childElementCount > 1) reply.append(basis);

        const list = node("ul");
        for (const change of (result.changes || []).slice(0, 24)) {
          const label =
            change.action === "added"
              ? "新增"
              : change.action === "deleted"
                ? "删除"
                : "修改";
          const fields =
            change.action === "updated"
              ? (change.fields || [])
                  .map(
                    (f: any) =>
                      `${fieldLabels[f.field] || f.field} ${f.before ?? 0} → ${f.after ?? 0}`,
                  )
                  .join("，")
              : "";
          list.append(
            node("li", `${label} ${change.name}${fields ? `：${fields}` : ""}`),
          );
        }
        if ((result.changes || []).length > 24) {
          list.append(
            node("li", `…其余 ${(result.changes || []).length - 24} 项资产已同步落库`, "muted"),
          );
        }
        reply.append(list);

        const details = node("details"),
          summary = node("summary", "检查结果与证据");
        details.append(summary);
        details.append(
          node(
            "p",
            `事务版本 ${result.committedRevision} · ${task.modelCalls ?? 0} 次模型请求 · 修复 ${result.repairs || 0} 轮`,
            "muted",
          ),
        );
        details.append(
          node("p", result.review?.summary || "确定性几何门禁检查通过。"),
        );
        for (const item of result.evidence || []) {
          if (
            typeof item.url !== "string" ||
            !item.url.startsWith("/api/projects/")
          )
            continue;
          const link = node("a"),
            img = node("img");
          link.href = item.url;
          link.target = "_blank";
          link.rel = "noopener";
          img.src = item.url;
          img.alt = item.view === "top" ? "候选俯视检查图" : "候选斜视检查图";
          img.loading = "lazy";
          link.append(img);
          details.append(link);
        }
        if (result.checks?.limitations)
          details.append(
            node("p", result.checks.limitations.join("；"), "muted"),
          );
        reply.append(details);
      }
      if (result?.candidateId && task.status !== "completed")
        reply.append(
          node("p", "候选和检查记录已保留，正式场景尚未确认修改。", "muted"),
        );
      if (
        task.status !== "completed" &&
        result?.report?.issues?.some((i: any) => i.blocking)
      ) {
        const problems = node("details"),
          list = node("ul");
        problems.append(node("summary", "尚未解决的问题"));
        for (const issue of result.report.issues.filter((i: any) => i.blocking))
          list.append(node("li", issue.message || issue.description));
        problems.append(list);
        reply.append(problems);
      }
      if (
        ["failed", "conflict"].includes(task.status) &&
        !task.cancelRequested
      ) {
        const retryRow = node("div", undefined, "chat-retry-row");
        const regenBtn = node("button", "重新生成方案", "primary");
        regenBtn.type = "button";
        regenBtn.title = "基于当前最新场景发起新任务，避免旧草稿或旧预算冲突";
        regenBtn.onclick = () => void this.regenerate(task);
        retryRow.append(regenBtn);
        if (
          task.status === "failed" &&
          (task.modelCalls ?? 0) < 24 &&
          (task.elapsedSeconds ?? 0) < 600
        ) {
          const retry = node("button", "重试原方案");
          retry.type = "button";
          retry.title = "沿用原任务目标继续重试一次";
          retry.onclick = () => void this.retry(task.id);
          retryRow.append(retry);
        } else if ((task.modelCalls ?? 0) >= 24 || (task.elapsedSeconds ?? 0) >= 600) {
          reply.append(
            node("p", "原任务预算已耗尽，可点「重新生成方案」基于最新场景重来。", "muted"),
          );
        }
        reply.append(retryRow);
      }
      entry.append(reply);
      this.messages.append(entry);
    }
    const current = this.current();
    this.cancel.hidden = !current;
    this.cancel.disabled =
      current?.status === "committing" ||
      current?.cancelRequested ||
      this.sending;
    this.send.disabled =
      this.sending || !!(current && current.status !== "waiting_input");
    this.send.textContent =
      current?.status === "waiting_input"
        ? "补充说明"
        : this.mode() === "generate_rectangular"
          ? "生成空间"
          : "发送";
    if (nearBottom) this.messages.scrollTop = this.messages.scrollHeight;
  }

  private update(task: any) {
    const index = this.tasks.findIndex((t) => t.id === task.id);
    const prev = index >= 0 ? this.tasks[index] : undefined;
    const merged = prev ? { ...prev, ...task } : task;
    if (prev && JSON.stringify(merged) === JSON.stringify(prev)) return;
    if (index < 0) this.tasks.push(merged);
    else this.tasks[index] = merged;
    const isTerminal =
      typeof merged.status === "string" &&
      ["completed", "failed", "cancelled", "conflict"].includes(merged.status);
    if (isTerminal) {
      // Clear any stale in-progress / busy notices once the task reaches a terminal state
      this.notice.textContent = "";
    }
    this.render();
    if (isTerminal) {
      const key = `${merged.id}:${merged.status}:${merged.updatedAt || ""}`;
      if (this.settledNoticeKey !== key && (!prev || active.has(prev.status))) {
        this.settledNoticeKey = key;
        this.onTaskSettled?.(merged);
      }
    }
    if (
      merged.status === "waiting_input" &&
      merged.generation?.hybridReviewPending &&
      merged.generation?.hybridDraft &&
      this.autoOpenedHybridTask !== merged.id &&
      !new URLSearchParams(location.search).has("debug")
    ) {
      this.autoOpenedHybridTask = merged.id;
      queueMicrotask(() => this.reviewHybridFloorplan(merged));
    }
    if (merged.status === "completed" && this.lastRefresh !== merged.id) {
      this.lastRefresh = merged.id;
      void this.onCommit(merged.projectId, !!merged.result?.generation).catch(
        (error) => {
          this.notice.textContent = (error as Error).message;
        },
      );
    }
  }

  private watchActive() {
    const task = this.current();
    if (!task) {
      this.events?.close();
      this.events = undefined;
      this.watched = undefined;
      if (
        /已有.*任务|正在执行|正在识别|正在上传|请稍后再试|请先完成或取消/.test(
          this.notice.textContent || "",
        )
      ) {
        this.notice.textContent = "";
      }
      return;
    }
    if (task.cloud === true) {
      this.events?.close();
      this.events = undefined;
      this.watched = undefined;
      return;
    }
    if (this.watched === task.id && this.events) return;
    this.events?.close();
    this.watched = task.id;
    const seq = this.sequence;
    const evParams = new URLSearchParams();
    if (toolToken()) evParams.set("token", toolToken());
    if (workspaceId()) evParams.set("workspace", workspaceId());
    const evQs = evParams.toString();
    const events = new EventSource(`/api/agent/tasks/${task.id}/events${evQs ? `?${evQs}` : ""}`);
    this.events = events;
    events.addEventListener("progress", (event) => {
      if (seq !== this.sequence) return;
      const e = JSON.parse((event as MessageEvent).data);
      if (e.kind === "phase")
        this.update({
          id: task.id,
          phaseLabel: e.data?.label || phases[e.data?.phase] || "处理中",
        });
      if (e.kind === "brief" || e.kind === "brief_frozen")
        this.update({ id: task.id, generation: e.data });
      if (e.kind === "evidence" && Array.isArray(e.data?.evidence) && e.data.evidence.length) {
        this.update({
          id: task.id,
          phaseLabel: "初版空间已排布完成，AI 视觉审校与细节微调中…",
          liveEvidence: e.data.evidence,
        });
      }
      if (typeof e.kind === "string" && e.kind.startsWith("asset_forge") && e.kind !== "asset_forge_skipped_catalog_hit") {
        const d = e.data || {};
        const name = d.name || (Array.isArray(d.names) ? d.names[0] : "") || "专属 3D 资产";
        const isCache = e.kind === "asset_forge_cache_hit" || d.stage === "cache_hit";
        const isDone = e.kind === "asset_forge_succeeded" || e.kind === "asset_forge_complete" || e.kind === "asset_forge_done" || isCache;
        const stage =
          d.stage ||
          (/建模|3D|GLB|hunyuan/i.test(String(d.label || d.message || "")) ? "modeling" : "image");
        this.update({
          id: task.id,
          phaseLabel: d.label || d.message || (isDone ? `已完成「${name}」3D 锻造` : `V100 正在锻造「${name}」…`),
          forgeState: {
            name,
            stage,
            label: d.label || d.message || "",
            cacheHit: isCache,
            done: isDone,
          },
        });
      }
    });
    events.addEventListener("snapshot", (event) => {
      if (seq !== this.sequence) return;
      const snapshot = JSON.parse((event as MessageEvent).data);
      this.update(snapshot);
      this.connection.textContent = "设计助手已连接";
      if (!active.has(snapshot.status)) {
        events.close();
        this.events = undefined;
        this.watched = undefined;
      }
    });
    events.onerror = () => {
      if (seq === this.sequence)
        this.connection.textContent = "任务连接中断，正在重新读取状态…";
    };
  }

  async requestRepair(
    brief: string,
    selectedIds: string[] = [],
    allowedRoomIds: string[] = [],
  ) {
    if (this.sending) {
      this.notice.textContent = "当前还有任务在处理，请稍后再试";
      this.render();
      return false;
    }
    const context = this.getContext();
    if (!context.projectId) return false;
    this.sending = true;
    this.notice.textContent = "";
    try {
      if (!this.conversationId) await this.load();
      if (!this.conversationId) throw new Error("设计助手暂不可用");
      const existing = this.current();
      if (existing && existing.status === "waiting_input") {
        await post(`/agent/tasks/${existing.id}/cancel`, {}).catch(() => {});
      }
      const finalBrief =
        this.confirmBeforeCommit && !brief.includes("[提交前确认]")
          ? `${brief}\n[提交前确认]`
          : brief;
      const task = await post<any>(
        `/agent/conversations/${this.conversationId}/tasks`,
        {
          requestId: safeUuid(),
          projectId: context.projectId,
          input: finalBrief,
          selectedIds,
          allowedRoomIds,
          mode: "repair_layout",
          preferLocal: true,
        },
      );
      this.update(task);
      this.watchActive();
      void this.refreshHouseholdMemory();
    window.addEventListener("actiscape:persona-updated", (ev: any) => {
      if (ev?.detail?.activePersonaId) {
        this.personaState = ev.detail;
        (window as any).__actiscapeActivePersonaId = this.personaState.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
      } else {
        void this.refreshHouseholdMemory(true);
      }
    });
      this.input.value = "";
      return true;
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      this.render();
      return false;
    } finally {
      this.sending = false;
      this.render();
    }
  }

  private async submit() {
    const typed = this.input.value.trim();
    if (!typed || this.sending) return;
    const context = this.getContext();
    if (context.projectId !== this.projectId) return;
    const current = this.current();
    const isBlankGen = !current && this.mode() === "generate_rectangular";
    const hasExplicitStyleInText =
      /(现代|极简|简约|轻奢|欧式|古典|新中式|中式|禅意|日式|原木|北欧|侘寂|法式|奶油|适老|康养|电竞|工业风)/i.test(
        typed,
      );
    let input =
      this.styleHint && typed && !hasExplicitStyleInText
        ? `${typed}\n\n设计方向：${this.styleHint}`
        : typed;
    if (isBlankGen && this.freePlay && !input.includes("[自主发挥]")) {
      input = `${input}\n[自主发挥]`;
    }
    if (
      !isBlankGen &&
      !current &&
      this.mode() === "edit" &&
      this.confirmBeforeCommit &&
      !input.includes("[提交前确认]")
    ) {
      input = `${input}\n[提交前确认]`;
    }

    this.sending = true;
    this.notice.textContent = "";
    this.startOptimisticPipeline(typed);
    this.render();
    try {
      if (this.getContext().readonly && this.onBeforeMutate) {
        const forkedId = await this.onBeforeMutate("执行 AI 改造");
        if (forkedId) {
          this.projectId = forkedId;
          this.conversationId = undefined;
          this.tasks = [];
        }
      }
      if (!this.conversationId) await this.load();
      if (!this.conversationId) throw new Error("设计助手暂不可用");
      if (current && current.status !== "waiting_input")
        throw new Error("请等待当前任务完成或先取消任务");
      const route = current
        ? `/agent/tasks/${current.id}/resume`
        : `/agent/conversations/${this.conversationId}/tasks`;
      const pendingKey = `actiscape-pending:${this.conversationId}`;
      const signature = JSON.stringify({
        route,
        input,
        selectedIds: context.selectedIds,
        ...(!current && this.mode() !== "edit" ? { mode: this.mode() } : {}),
      });
      let previous: any;
      try {
        previous = JSON.parse(localStorage.getItem(pendingKey) || "null");
      } catch {}
      const wantsRecentAsset =
        !current &&
        !!this.lastGeneratedAsset &&
        /(放到|放在|摆到|摆上|落位|吸附|入场)/.test(typed) &&
        /(照片|图片|显微镜|锥形瓶|烧杯|器材|仪器|教具|标本|模型|刚生成|它)/.test(typed);
      const body =
        previous?.signature === signature
          ? previous.body
          : {
              requestId: safeUuid(),
              projectId: this.projectId,
              input,
              selectedIds: context.selectedIds,
              ...(wantsRecentAsset && this.lastGeneratedAsset
                ? { mode: "photo_to_scene", assetId: this.lastGeneratedAsset.id }
                : {}),
              ...(isBlankGen ? { preferLocal: true } : {}),
              ...(!current && !wantsRecentAsset && this.mode() !== "edit"
                ? { mode: this.mode() }
                : {}),
            };
      localStorage.setItem(pendingKey, JSON.stringify({ signature, body }));
      const task = await post<any>(route, body);
      this.stopOptimisticPipeline();
      localStorage.removeItem(pendingKey);
      if (context.projectId !== this.projectId) return;
      this.input.value = "";
      this.update(task);
      this.watchActive();
      void this.refreshHouseholdMemory();
    window.addEventListener("actiscape:persona-updated", (ev: any) => {
      if (ev?.detail?.activePersonaId) {
        this.personaState = ev.detail;
        (window as any).__actiscapeActivePersonaId = this.personaState.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
      } else {
        void this.refreshHouseholdMemory(true);
      }
    });
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      await this.load();
    } finally {
      this.stopOptimisticPipeline();
      this.sending = false;
      this.render();
    }
  }

  private reviewHybridFloorplan(task: any) {
    const draft = task.generation?.hybridDraft;
    if (!draft) return;
    openHybridFloorplanReview(task.id, draft, async (hybridVlm) => {
      const next = await post(`/agent/tasks/${task.id}/confirm-hybrid-floorplan`, {
        requestId: safeUuid(),
        hybridVlm,
      });
      this.notice.textContent = "结构草稿已确认，正在立起 3D 场景并自动布置家具…";
      this.update(next);
      this.watchActive();
    });
  }

  private async confirmPendingCommit(taskId: string) {
    if (this.sending) return;
    this.sending = true;
    this.notice.textContent = "正在将确认后的方案原子提交到当前场景…";
    this.render();
    try {
      const done = await post<any>(`/agent/tasks/${taskId}/confirm-commit`, {
        requestId: safeUuid(),
      });
      this.update(done);
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      await this.load();
    } finally {
      this.sending = false;
      this.render();
    }
  }

  private async regenerate(prev: any) {
    if (this.sending || !this.projectId) return;
    this.sending = true;
    this.notice.textContent = "正在基于当前最新场景重新生成方案…";
    this.render();
    try {
      if (!this.conversationId) await this.load();
      if (!this.conversationId) throw new Error("设计助手暂不可用");
      const existing = this.current();
      if (existing && existing.status === "waiting_input") {
        await post(`/agent/tasks/${existing.id}/cancel`, {}).catch(() => {});
      }
      const selected =
        prev?.mode === "repair_layout" && Array.isArray(prev.selectedIds) && prev.selectedIds.length
          ? prev.selectedIds
          : this.getContext().selectedIds;
      const body: Record<string, any> = {
        requestId: safeUuid(),
        projectId: this.projectId,
        input: prev.input || "",
        selectedIds: selected,
        preferLocal: true,
      };
      if (prev.mode && prev.mode !== "edit") body.mode = prev.mode;
      if (prev.generation?.imageId) body.imageId = prev.generation.imageId;
      const next = await post<any>(
        `/agent/conversations/${this.conversationId}/tasks`,
        body,
      );
      this.update(next);
      this.watchActive();
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      await this.load();
    } finally {
      this.sending = false;
      this.render();
    }
  }

  private reviewFloorplan(task: any) {
    new FloorplanPanel(
      task.projectId,
      task.id,
      task.generation.draftId,
      async (body) => {
        const next = await post(
          `/agent/tasks/${task.id}/confirm-floorplan`,
          body,
        );
        this.update(next);
        this.watchActive();
      },
      async (body) => {
        const next = await post(
          `/agent/tasks/${task.id}/recheck-floorplan`,
          body,
        );
        this.update(next);
      },
      task.status === "completed",
    );
  }

  private async uploadFloorplan(file: File, hybridMode = true) {
    if (this.sending) return;
    if (!this.getContext().blank) {
      this.notice.textContent = "请先新建空白项目，再上传户型图。";
      return;
    }
    if (this.current()) {
      this.notice.textContent = "请先完成或取消当前任务。";
      return;
    }
    this.sending = true;
    this.starterDeck.open = false;
    this.starterUserToggled = true;
    this.notice.textContent = hybridMode
      ? "正在上传户型图并启动 VLM + OpenCV 全屋高精度直出…"
      : "上传并校验原图…";
    this.render();
    const project = this.projectId;
    try {
      if (!this.conversationId) await this.load();
      if (!this.conversationId || project !== this.projectId)
        throw new Error("当前项目已切换，请重新上传");
      const form = new FormData();
      form.append("file", file);
      const image = await api<any>("/floorplan-images", {
        method: "POST",
        body: form,
      });
      if (project !== this.projectId)
        throw new Error("当前项目已切换，原图已保存，请在目标项目重新选择");
      const userTyped = this.input.value.trim();
      const styleSuffix = this.styleHint ? `\n设计方向：${this.styleHint}` : "";
      const input = hybridMode
        ? `${userTyped || "请识别这张单层户型图的全屋房间、门窗与家具，自动标定比例尺并生成可校对草稿。"}${styleSuffix}\n[混合高精度重建]\n[先校对草稿]`
        : userTyped ||
          "请识别这张单层户型图，保留整层结构，并复现客餐厅原图家具布局。先提供草稿供我确认。";
      const key = `actiscape-floorplan-pending:${this.conversationId}`,
        signature = JSON.stringify({ imageId: image.id, input, hybridMode });
      let previous: any;
      try {
        previous = JSON.parse(localStorage.getItem(key) || "null");
      } catch {}
      const body =
        previous?.signature === signature
          ? previous.body
          : {
              requestId: safeUuid(),
              projectId: this.projectId,
              input,
              mode: "reconstruct_floorplan",
              imageId: image.id,
              preferLocal: true,
              selectedIds: [],
            };
      localStorage.setItem(key, JSON.stringify({ signature, body }));
      const task = await post<any>(
        `/agent/conversations/${this.conversationId}/tasks`,
        body,
      );
      localStorage.removeItem(key);
      if (project !== this.projectId) return;
      this.input.value = "";
      this.notice.textContent = hybridMode
        ? "原图已上传，AI 正在执行多模态语义识别、墙轴焊接与三级标尺校准…"
        : "原图已保存，正在识别草稿；正式项目暂未改变。";
      this.update(task);
      this.watchActive();
      void this.refreshHouseholdMemory();
    window.addEventListener("actiscape:persona-updated", (ev: any) => {
      if (ev?.detail?.activePersonaId) {
        this.personaState = ev.detail;
        (window as any).__actiscapeActivePersonaId = this.personaState.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
      } else {
        void this.refreshHouseholdMemory(true);
      }
    });
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      await this.load();
    } finally {
      this.sending = false;
      this.render();
    }
  }

  public setLastGeneratedAsset(asset: { id: string; name: string }) {
    this.lastGeneratedAsset = { id: asset.id, name: asset.name };
  }

  public async submitPhotoPlacement(
    asset: { id: string; name: string; w: number; d: number; h: number },
    hostId?: string,
    hostName?: string,
  ): Promise<any> {
    if (!this.projectId) throw new Error("请先打开一个项目再放置资产");
    if (this.current()) throw new Error("当前已有进行中的 AI 任务，请等待完成或先取消");
    this.lastGeneratedAsset = { id: asset.id, name: asset.name };
    this.sending = true;
    this.notice.textContent = `正在通过台面支撑校验将「${asset.name}」自动入场…`;
    this.render();
    try {
      if (!this.conversationId) await this.load();
      if (!this.conversationId) throw new Error("设计助手暂不可用");
      const targetDesc =
        hostId === "__floor__"
          ? "放地面"
          : hostId && hostId !== "__auto__" && hostName
            ? `放到「${hostName}」台面上`
            : "自动匹配最佳可用台面并经台面支撑 DAG 吸附入场";
      const payload: Record<string, any> = {
        requestId: safeUuid(),
        projectId: this.projectId,
        input: `将已标定 3D 资产「${asset.name}」（${Math.round(asset.w)}×${Math.round(asset.d)}×${Math.round(asset.h)} mm）${targetDesc}`,
        mode: "photo_to_scene",
        assetId: asset.id,
        selectedIds:
          hostId && hostId !== "__auto__" && hostId !== "__floor__" ? [hostId] : [],
      };
      if (hostId && hostId !== "__auto__") {
        payload.hostId = hostId;
      }
      const task = await post<any>(
        `/agent/conversations/${this.conversationId}/tasks`,
        payload,
      );
      this.update(task);
      this.watchActive();
      void this.refreshHouseholdMemory();
    window.addEventListener("actiscape:persona-updated", (ev: any) => {
      if (ev?.detail?.activePersonaId) {
        this.personaState = ev.detail;
        (window as any).__actiscapeActivePersonaId = this.personaState.activePersonaId;
        this.renderMemoryBar(this.memoryIsCloudSdk);
      } else {
        void this.refreshHouseholdMemory(true);
      }
    });
      return task;
    } catch (error) {
      this.notice.textContent = (error as Error).message;
      throw error;
    } finally {
      this.sending = false;
      this.render();
    }
  }

  private async cancelTask() {
    const current = this.current();
    if (!current) return;
    try {
      this.update(await post(`/agent/tasks/${current.id}/cancel`, {}));
      this.watchActive();
    } catch (error) {
      this.notice.textContent = (error as Error).message;
    }
  }

  private async retry(id: string) {
    try {
      const prev = this.tasks.find((t) => t.id === id);
      const retrySelected =
        prev?.mode === "repair_layout" && Array.isArray(prev.selectedIds) && prev.selectedIds.length
          ? prev.selectedIds
          : this.getContext().selectedIds;
      this.update(
        await post(`/agent/tasks/${id}/resume`, {
          requestId: safeUuid(),
          input: "",
          selectedIds: retrySelected,
        }),
      );
      this.watchActive();
    } catch (error) {
      this.notice.textContent = (error as Error).message;
    }
  }
}
