import {
  auditSafety,
  compileUniversalAuXau,
  type Plan,
  type Project,
} from "../../../../packages/scene-core/src/index.js";
import { HARMONY_SCENE_MODES, type HarmonySceneMode } from "./harmony-devices-3d.js";
import type { SeismicDrillStatus } from "../physics/rapier-world.js";

export interface PersonaPresetLite {
  id: string;
  label: string;
  summary?: string;
  rules?: string[];
}

export interface PersonaStateLite {
  activePersonaId: string;
  presets: PersonaPresetLite[];
  personalHabitCount?: number;
}

export interface SmartHomeHubSnapshot {
  deviceCount: number;
  radarCount: number;
  radarCoveragePct: number | null;
  radarOk: boolean;
  blockedUnitCount: number;
  issueCount: number;
  needsAttention: boolean;
  badgeText: string;
  compiled: ReturnType<typeof compileUniversalAuXau>;
}

export interface HarmonyPlcTwinDrawerOptions {
  getProject: () => Project | undefined;
  setHarmonyMode: (mode: HarmonySceneMode) => void;
  openProposalBook: (chapter?: string) => void;
  notifyMessage: (msg: string) => void;
  getSafetyPlugin?: () => any;
  getXauOverlay?: () => any;
  focusUnit?: (unitId: string, floor?: number) => void;
  triggerAutoRepair?: () => Promise<void>;
  getPersonaState?: () => PersonaStateLite;
  setPersonaPreset?: (personaId: string) => Promise<void>;
  onExitHub?: () => void;
  onOpenHub?: () => void;
}

interface IndustryRoiSpec {
  key: "store" | "eldercare" | "embodied_edu" | "residential";
  badge: string;
  title: string;
  buyer: string;
  painPoint: string;
  huaweiSynergy: string;
  kpis: Array<{ value: string; label: string }>;
}

export const INDUSTRY_ROI_CATALOG: IndustryRoiSpec[] = [
  {
    key: "residential",
    badge: "新房与双层住宅装修",
    title: "定方案阶段算准开门与走道，买家具不踩尺寸坑",
    buyer: "新房装修业主与住宅设计师",
    painPoint: "装修最怕效果图好看，等家具买回家才发现衣柜门撞床头柜、餐椅拉开过不了人，或者木工做完柜子才发现挡了开关和顶面感应器，返工既费钱又闹心。",
    huaweiSynergy: "在买家具和走水电前，先把全屋每扇门柜的开合余量与过道宽度逐一核对，同步定好开关面板、电动窗帘与顶装感应器位置，一次性生成施工交底图册。",
    kpis: [
      { value: "门柜不打架", label: "全屋开门拉椅尺寸核准" },
      { value: "免后期返工", label: "水电吊顶前定准感应位" },
      { value: "一册拿走", label: "尺寸色卡与预算单齐备" },
    ],
  },
  {
    key: "eldercare",
    badge: "父母老房适老改造",
    title: "老卧室免找旧图纸，不动硬装让起居起夜更安心",
    buyer: "为长辈改造住房的家庭业主",
    painPoint: "老小区往往找不到几十年前的户型图；父母卧室里旧茶几挡道、轮椅转不开身、老衣柜没固定，加上夜里摸黑找开关去卫生间，很容易磕碰摔倒。",
    huaweiSynergy: "用手机绕房间拍一圈即可生成三维房间，不砸墙不拆地，只把挡道家具调顺、为高柜加装靠墙防倒固定，并配好下床自动亮起的低位柔和夜灯。",
    kpis: [
      { value: "免找旧图纸", label: "手机扫描直接生成三维" },
      { value: "1.5米转身", label: "床边轮椅转身宽裕顺畅" },
      { value: "起夜柔光", label: "下床自动亮柔和地脚灯" },
    ],
  },
  {
    key: "store",
    badge: "全屋灯光与软装选配",
    title: "白天采光与夜晚观影氛围先在三维房间里看清",
    buyer: "注重居住氛围的业主与设计顾问",
    painPoint: "只看平面图很难想象家里装完灯带、挂上窗帘后的真实明暗感受；人工估测顶装感应器位置也常被高衣柜挡住一角，住进去才发现感应失灵。",
    huaweiSynergy: "直接在三维房间里切换回家亮灯、阅读办公、周末观影与夜间起夜四种生活光线，直观检查高柜有没有挡住顶装感应器，设备清单按房间自动配齐。",
    kpis: [
      { value: "所见即所得", label: "提前预览四种日常灯光氛围" },
      { value: "避开高柜挡光", label: "提前排清顶装感应器安装位" },
      { value: "预算透明", label: "家具软装与智能设备分项列明" },
    ],
  },
  {
    key: "embodied_edu",
    badge: "书房茶室与多功能空间",
    title: "独立书房、茶室与多人交流空间的舒展尺度规划",
    buyer: "书房茶室定制业主与工作室主理人",
    painPoint: "书房、茶室或工作室摆满桌椅书柜后，常常出现拉开椅子碰身后书柜、高大博古架未做防倾倒固定、长时间阅读看屏灯光反光刺眼等问题。",
    huaweiSynergy: "精准留出桌后 0.85 米以上抽拉起身余量与主通道宽度，高柜统一标定隐蔽式靠墙固定点，并配合柔和不反光的阅读与品茗照明。",
    kpis: [
      { value: "0.85米以上", label: "桌椅抽拉与起身绕行宽裕净空" },
      { value: "高柜稳固", label: "书柜博古架隐蔽靠墙防倒保护" },
      { value: "柔和护眼", label: "阅读办公与品茗灯光自然切换" },
    ],
  },
];

const ELDERLY_RULES = {
  label: "独居长辈适老",
  tagline: "安全看护与起夜照明设为全屋最高优先级",
  rules: [
    "夜里下床自动点亮床底 2700K 低位柔和地脚灯，避免摸黑晃眼",
    "卫生间与主卧顶装 60GHz 感应器全天候值守，跌倒 11ms 推送家人手机",
    "全屋过道净宽 >= 0.9 米、床边与独卫强制保留 1.5 米轮椅转身空地",
    "高于 1.55 米衣柜与书柜全部强制靠墙防倒固定，消除震动隐患",
  ],
};
const YOUNG_PET_RULES = {
  label: "年轻养宠办公",
  tagline: "高效专注照明、影音氛围与宠物活动空间并重",
  rules: [
    "入座书桌自动切换 4500K 清爽护眼专注光，拉椅留足 0.85 米余量",
    "离家节能模式保留玄关安防与宠物区自动换气循环",
    "观影暗场模式自动合帘调暗灯光并联动客厅环绕音响",
    "家具优先耐抓面料与底部悬空扫地机通行高度预留",
  ],
};
const PERSONA_AUTOMATION_RULES: Record<string, { label: string; tagline: string; rules: string[] }> = {
  elderly_care: ELDERLY_RULES,
  elderly_solo: ELDERLY_RULES,
  multigen_family: {
    label: "三代同堂品质宅",
    tagline: "兼顾客厅会客仪式感、儿童防撞与长辈房无障碍",
    rules: [
      "推门入户联动中控屏 S2 渐亮玄关与客厅 4000K 暖白迎宾光",
      "周末观影一键合拢电动遮光帘、调暗至 2800K 背光并唤醒音响",
      "长辈次卧独立启用夜间起夜地脚灯与无障碍通道校验",
      "全屋高柜靠墙防倒固定，客餐厅餐椅拉开 0.65 米不挡端菜通道",
    ],
  },
  young_pet_wfh: YOUNG_PET_RULES,
  young_pet: YOUNG_PET_RULES,
};

export function matchIndustryTrackForPlan(plan?: Plan): IndustryRoiSpec["key"] {
  const sig = `${plan?.name || ""} ${(plan?.source as any)?.domain || ""} ${(plan?.source as any)?.templateId || ""}`;
  if (/商业|旗舰|展厅|commercial/i.test(sig)) return "store";
  if (/具身|实训|高校|研讨|实验室|科教|edu|lab/i.test(sig)) return "embodied_edu";
  if (/适老|康养|长辈|老人|医养|康复|remy|elder/i.test(sig) || (plan?.source as any)?.kind === "remy-3dgs") {
    return "eldercare";
  }
  return "residential";
}

const _hubAuCache = new WeakMap<Plan, { sig: string; compiled: ReturnType<typeof compileUniversalAuXau> }>();
function getCachedUniversalAuXau(plan: Plan): ReturnType<typeof compileUniversalAuXau> {
  const sig = `${plan.furniture?.length || 0}:${plan.rooms?.length || 0}:${(plan.source as any)?.harmonyDevices?.length || 0}:${(plan.source as any)?.safetyProfile?.radarSensors?.length || 0}`;
  const hit = _hubAuCache.get(plan);
  if (hit && hit.sig === sig) return hit.compiled;
  const compiled = getCachedUniversalAuXau(plan);
  _hubAuCache.set(plan, { sig, compiled });
  return compiled;
}

export function computeSmartHomeHubSnapshot(plan: Plan, lastAudit?: any): SmartHomeHubSnapshot {
  const compiled = getCachedUniversalAuXau(plan);
  const planDevs1F = ((plan.source as any)?.harmonyDevices || []) as any[];
  const lv2Plan = ((plan.source as any)?.multiFloor?.levels || []).find((l: any) => l.level === 2)?.plan;
  const planDevs2F = ((lv2Plan?.source as any)?.harmonyDevices || []) as any[];
  const allPlanDevs = [...planDevs1F, ...planDevs2F];

  const isManaged = Boolean((plan.source as any)?.harmonyDevicesManaged);
  const radarUninstalled = Boolean((plan.source as any)?.safetyProfile?.radarUninstalled);
  const lv2Rooms = (lv2Plan?.rooms || []) as any[];
  const totalRooms = Math.max(1, (plan.rooms?.length || 0) + lv2Rooms.length);
  const radarInDevs = allPlanDevs.filter((d) => d.kind === "radar_60g").length;
  const radarInProfile =
    ((plan.source as any)?.safetyProfile?.radarSensors || []).length +
    ((lv2Plan?.source as any)?.safetyProfile?.radarSensors || []).length;
  const radarCount = isManaged
    ? radarInDevs
    : radarUninstalled
      ? 0
      : Math.max(1, radarInDevs || radarInProfile || Math.min(totalRooms, 2));
  const deviceCount = isManaged
    ? allPlanDevs.length
    : Math.max(allPlanDevs.length + Math.max(0, totalRooms - radarCount), radarCount + totalRooms + 2);

  let ratio: number | null =
    radarCount === 0 && (isManaged || radarUninstalled)
      ? 0
      : typeof lastAudit?.safetyAudit?.radar?.coverageRatio === "number"
        ? lastAudit.safetyAudit.radar.coverageRatio
        : null;
  if (ratio === null && ((plan.source as any)?.safetyProfile?.enabled || isManaged) && (plan.furniture?.length || 0) <= 24) {
    try {
      const localAud = auditSafety(plan, (plan.source as any).safetyProfile);
      if (typeof localAud?.radar?.coverageRatio === "number") {
        ratio = localAud.radar.coverageRatio;
      }
    } catch {
      ratio = null;
    }
  }
  const unanchoredTallCnt = (plan.furniture || []).filter(
    (f) =>
      Number(f.h || 0) >= 1400 &&
      Number(f.h || 0) / Math.max(1, Math.min(Number(f.w || 500), Number(f.d || 500))) >= 2.0 &&
      !/plant|lamp|curtain|art|mirror|column|pillar|door|window/i.test(`${f.key || ""} ${f.type || ""}`) &&
      !(f.opt as any)?.wallAnchored,
  ).length;
  const missingNightCare =
    isManaged &&
    (!allPlanDevs.some((d) => d.kind === "control_panel_s2" || d.kind === "plc_host") ||
      !allPlanDevs.some((d) => d.kind === "sound_x" || d.kind === "magnetic_track_light"));

  const radarCoveragePct = ratio !== null ? Math.round(ratio * 1000) / 10 : null;
  const radarOk = radarCount > 0 && (radarCoveragePct === null ? true : radarCoveragePct >= 85);
  const blockedUnitCount = compiled.units.filter((u) => u.status === "blocked").length;
  const radarDeficit = radarOk ? 0 : 1;
  const issueCount =
    blockedUnitCount +
    radarDeficit +
    (unanchoredTallCnt > 0 ? 1 : 0) +
    (missingNightCare ? 1 : 0);
  const needsAttention = issueCount > 0 || !radarOk;
  const badgeText = needsAttention
    ? `${Math.max(1, issueCount)} 项风险待防护`
    : `已就绪 | ${deviceCount} 台`;

  return {
    deviceCount,
    radarCount,
    radarCoveragePct,
    radarOk,
    blockedUnitCount,
    issueCount,
    needsAttention,
    badgeText,
    compiled,
  };
}

export function buildHarmonyPlcConfigBundle(proj: Project) {
  const plan = proj.plan;
  const compiled = getCachedUniversalAuXau(plan);
  const ctrl = (window as any).__actiscapeHarmonyDevices;
  const devices = (ctrl?.getDevices?.() || (plan.source as any)?.harmonyDevices || []) as any[];
  return {
    schemaVersion: "harmonyos.plc.actiscape.v2.1",
    exportedAt: new Date().toISOString(),
    projectId: proj.id,
    projectName: plan.name,
    cloudBrain: {
      platform: "Huawei Cloud AgentArts",
      knowledgeBase: "actiscape-safety-standards",
      gatekeeperMcp: "actiscape-scene-gatekeeper",
    },
    edgePlcNetwork: {
      protocol: "HarmonyOS PLC-IoT (IEEE 1901.1 Powerline Carrier)",
      localFallbackLatencyMs: 14,
      hostController: devices.find((d) => d.kind === "plc_host") || {
        id: "plc-host-main",
        model: "HUAWEI Whole-House Smart Host (PLC)",
      },
      mountedDevices: devices.map((d) => ({
        deviceId: d.id,
        kind: d.kind,
        name: d.name,
        model: d.model,
        floor: d.floor || 1,
        installCoordMm: { x: Math.round(d.x), y: Math.round(d.y), z: Math.round(d.z) },
      })),
    },
    executableSpaceRules: compiled.units.map((u) => ({
      xauCode: u.xauCode,
      auCode: u.au.auCode,
      roomName: u.roomName,
      floor: u.floor,
      furnitureCluster: u.au.memberLabels,
      defaultHarmonyMode: u.harmonyMode,
      sensorToActuatorChain: u.harmonyDeviceLabel,
      triggerCondition: u.harmonyTriggerEvent,
      safetyPrecheckStatus: u.status,
    })),
    dailyLivingScript: compiled.scriptSteps.map((s) => ({
      order: s.order,
      floor: s.floor,
      title: s.shortTitle,
      action: s.actionVerb,
      harmonyMode: s.harmonyMode,
      harmonyEvent: s.harmonyEventLabel,
      anchorCoordMm: { x: s.anchorPointMm[0], y: s.anchorPointMm[1] },
      reachable: s.reachable,
    })),
  };
}

const escHtml = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const PLC_DRAWER_CSS = `
#harmony-plc-drawer {
  position: fixed;
  top: 66px;
  right: 14px;
  bottom: 36px;
  width: var(--hub-panel-w, clamp(392px, 37vw, 476px));
  z-index: 66;
  background: #faf9f5;
  border: 1px solid #dfd9ce;
  border-radius: 14px;
  box-shadow: 0 22px 54px -18px rgba(24, 24, 27, 0.16);
  color: #18181b;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-size: 12px;
  font-family: var(--font-sans, "ActiScapeSans", sans-serif);
  font-variant-numeric: tabular-nums;
}
#harmony-plc-drawer[hidden],
body.is-landing-hero #harmony-plc-drawer,
#viewport[data-mode="2d"] #harmony-plc-drawer {
  display: none !important;
}
.hpd-head {
  padding: 13px 16px 11px;
  background: #f4f2ec;
  border-bottom: 1px solid #e4dfd5;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
}
.hpd-head small {
  display: block;
  font-size: 10.5px;
  color: #8c5a3c;
  font-weight: 600;
  letter-spacing: 0.06em;
  margin-bottom: 3px;
}
.hpd-head strong {
  display: block;
  font-size: 16px;
  color: #18181b;
  font-weight: 600;
  font-family: var(--font-serif, "ActiScapeSerif", serif);
  letter-spacing: 0.01em;
}
.hpd-head-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 5px;
  font-size: 11px;
  color: #57554f;
}
.hpd-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #3f624d;
  display: inline-block;
  box-shadow: 0 0 0 3px rgba(63, 98, 77, 0.16);
  flex-shrink: 0;
}
.hpd-persona-tag {
  padding: 1px 8px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #dcd6ca;
  color: #6e4730;
  font-size: 10.5px;
  font-weight: 600;
}
.hpd-close {
  border: 1px solid #d6d1c6;
  background: #ffffff;
  color: #3f3f46;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}
.hpd-close:hover { background: #18181b; border-color: #18181b; color: #faf9f5; }

.hpd-health-strip {
  padding: 10px 15px;
  background: #faf9f5;
  border-bottom: 1px solid #e6e2d8;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}
.hpd-kpi-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
.hpd-kpi-card {
  background: #ffffff;
  border: 1px solid #e5e0d6;
  border-radius: 9px;
  padding: 7px 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hpd-kpi-card span {
  font-size: 10.5px;
  color: #6e6d68;
}
.hpd-kpi-card strong {
  font-size: 13.5px;
  font-weight: 600;
  color: #18181b;
}
.hpd-kpi-card strong.ok { color: #3f624d; }
.hpd-kpi-card strong.warn { color: #a63a2b; }

.hpd-heal-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 9px;
  background: #faf1ef;
  border: 1px solid #e5bfb8;
  color: #8a2e22;
  font-size: 11.5px;
}
.hpd-heal-btn {
  appearance: none;
  border: 1px solid #a63a2b;
  background: #a63a2b;
  color: #faf9f5;
  border-radius: 7px;
  padding: 5px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.hpd-heal-btn:hover { background: #8c2e21; }
.hpd-heal-btn:disabled { opacity: 0.6; cursor: wait; }

.hpd-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 7px 14px;
  gap: 6px;
  background: #f4f2ec;
  border-bottom: 1px solid #e5e0d6;
  flex-shrink: 0;
}
.hpd-tab {
  padding: 6px 6px;
  border-radius: 8px;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #3f3f46;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s ease;
  white-space: nowrap;
}
.hpd-tab:hover { border-color: #8c5a3c; color: #18181b; }
.hpd-tab.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
  font-weight: 600;
}

.hpd-scroll {
  padding: 13px 15px 16px;
  overflow-y: auto;
  overflow-x: hidden;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hpd-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.hpd-sec-head strong {
  font-size: 12.5px;
  font-weight: 600;
  color: #18181b;
}
.hpd-sec-head small {
  font-size: 11px;
  color: #78756e;
}

.hpd-mode-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}
.hpd-mode-btn {
  appearance: none;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #27272a;
  border-radius: 8px;
  padding: 7px 4px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
  transition: all 0.14s ease;
}
.hpd-mode-btn:hover { border-color: #8c5a3c; background: #f5f0e8; }
.hpd-mode-btn.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
  font-weight: 600;
}
.hpd-mode-readout {
  padding: 6px 10px;
  border-radius: 8px;
  background: #f3f0e9;
  border: 1px solid #e2dcd0;
  color: #3f5848;
  font-size: 11px;
  font-weight: 500;
}

.hpd-live-script {
  padding: 9px 11px;
  border-radius: 10px;
  background: #f7f1e8;
  border: 1px solid #e1d2bf;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.hpd-live-script small {
  font-size: 10.5px;
  color: #8c5a3c;
  font-weight: 600;
}
.hpd-live-script b {
  font-size: 12px;
  color: #18181b;
  font-weight: 600;
}
.hpd-live-script span {
  font-size: 11px;
  color: #57554f;
  line-height: 1.45;
}

.hpd-floor-pills {
  display: inline-flex;
  gap: 4px;
}
.hpd-floor-pill {
  appearance: none;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #57554f;
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 10.5px;
  cursor: pointer;
}
.hpd-floor-pill.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
}

.hpd-room-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.hpd-room-card {
  appearance: none;
  text-align: left;
  padding: 9px 10px;
  border-radius: 10px;
  border: 1px solid #e3ded4;
  background: #ffffff;
  color: #18181b;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: all 0.14s ease;
}
.hpd-room-card:hover { border-color: #8c5a3c; background: #fbf8f3; }
.hpd-room-card.active {
  border-color: #8c5a3c;
  background: #f6efe6;
  box-shadow: 0 4px 14px -6px rgba(140, 90, 60, 0.25);
}
.hpd-room-card.blocked {
  border-color: #e4c1ba;
  background: #fcf5f3;
}
.hpd-room-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.hpd-room-top b {
  font-size: 12px;
  font-weight: 600;
  color: #18181b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hpd-room-status {
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  color: #3f624d;
}
.hpd-room-card.blocked .hpd-room-status { color: #a63a2b; }
.hpd-room-meta {
  font-size: 10.5px;
  color: #6e6d68;
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.hpd-topo {
  border: 1px solid #e3dfd6;
  border-radius: 10px;
  padding: 9px 10px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hpd-tier {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 7px;
  background: #faf9f5;
  border-left: 2.5px solid #8c5a3c;
}
.hpd-tier.cloud { border-left-color: #3f624d; }
.hpd-tier.edge { border-left-color: #6e4730; }
.hpd-tier b { font-size: 11.5px; color: #18181b; font-weight: 600; }
.hpd-tier span { font-size: 10.5px; color: #6e6d68; }
.hpd-tier > span { white-space: nowrap; flex-shrink: 0; }

.hpd-events {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.hpd-ev-btn {
  text-align: left;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid #ddd8cd;
  background: #ffffff;
  color: #18181b;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
  line-height: 1.35;
}
.hpd-ev-btn:hover, .hpd-ev-btn.active {
  border-color: #8c5a3c;
  background: #f3ece5;
  color: #18181b;
}
.hpd-ev-btn small {
  display: block;
  font-size: 10.5px;
  color: #6e6d68;
  font-weight: 400;
  margin-top: 3px;
  line-height: 1.38;
}

.hpd-box {
  background: #ffffff;
  border: 1px solid #e3ded4;
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hpd-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.hpd-mini-btn {
  appearance: none;
  border: 1px solid #d8d3c8;
  background: #faf9f5;
  color: #27272a;
  border-radius: 7px;
  padding: 5px 10px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.hpd-mini-btn:hover { border-color: #8c5a3c; background: #f3ece5; color: #18181b; }
.hpd-mini-btn.active, .hpd-mini-btn.primary {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
}
.hpd-mini-btn.primary:hover { background: #8c5a3c; border-color: #8c5a3c; }
.hpd-pga-canvas {
  width: 100%;
  height: 40px;
  border-radius: 7px;
  border: 1px solid #e4dfd5;
  background: #faf9f5;
  display: block;
}

.hpd-issue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hpd-issue-item {
  appearance: none;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #e6c6bf;
  background: #fcf4f2;
  color: #18181b;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hpd-issue-item:hover { border-color: #a63a2b; }
.hpd-issue-item b { font-size: 11.5px; color: #8a2e22; }
.hpd-issue-item span { font-size: 11px; color: #57554f; line-height: 1.4; }

.hpd-persona-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.hpd-persona-btn {
  appearance: none;
  border: 1px solid #ddd8cd;
  background: #faf9f5;
  color: #27272a;
  border-radius: 8px;
  padding: 7px 6px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
}
.hpd-persona-btn:hover { border-color: #8c5a3c; color: #18181b; }
.hpd-persona-btn.active {
  background: #18181b;
  border-color: #18181b;
  color: #faf9f5;
  font-weight: 600;
}
.hpd-rule-list {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: #3f3f46;
  line-height: 1.48;
}

.hpd-tech-details {
  border: 1px solid #e3dfd6;
  border-radius: 8px;
  background: #f5f3ed;
  padding: 6px 10px;
}
.hpd-tech-details > summary {
  cursor: pointer;
  font-size: 11px;
  color: #6e6d68;
  font-weight: 500;
  user-select: none;
}
.hpd-console {
  margin: 7px 0 2px;
  background: #faf9f5;
  border: 1px solid #e3dfd6;
  border-radius: 6px;
  padding: 8px 10px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 10.5px;
  color: #3f3f46;
  max-height: 120px;
  overflow-y: auto;
  white-space: pre-wrap;
  line-height: 1.45;
}

.hpd-foot {
  padding: 10px 15px 12px;
  background: #f4f2ec;
  border-top: 1px solid #e4dfd5;
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
.hpd-act-btn {
  flex: 1;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #18181b;
  background: #18181b;
  color: #faf9f5;
  font-weight: 600;
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}
.hpd-act-btn:hover { background: #8c5a3c; border-color: #8c5a3c; }
.hpd-act-btn.sec {
  background: #ffffff;
  border-color: #d6d1c6;
  color: #27272a;
  font-weight: 500;
}
.hpd-act-btn.sec:hover { background: #efece4; color: #18181b; border-color: #18181b; }

.hpd-roi-card {
  border: 1px solid #e3dfd6;
  border-radius: 10px;
  padding: 10px 12px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.hpd-roi-card.matched {
  border-color: #cbbba8;
  background: #fdfbf7;
}
.hpd-roi-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 4px; }
.hpd-roi-kpi {
  background: #f4f2ec;
  border: 1px solid #e6e2d8;
  border-radius: 7px;
  padding: 5px 6px;
  text-align: center;
}
.hpd-roi-kpi strong { display: block; font-size: 11px; color: #6e4730; font-weight: 600; }
.hpd-roi-kpi span { font-size: 9.5px; color: #6e6d68; }
`;

export function initHarmonyPlcTwinDrawer(opts: HarmonyPlcTwinDrawerOptions) {
  let stEl = document.getElementById("harmony-plc-drawer-css") as HTMLStyleElement | null;
  if (!stEl) {
    stEl = document.createElement("style");
    stEl.id = "harmony-plc-drawer-css";
    document.head.appendChild(stEl);
  }
  stEl.textContent = PLC_DRAWER_CSS;

  const drawer = document.createElement("aside");
  drawer.id = "harmony-plc-drawer";
  drawer.hidden = true;
  document.body.appendChild(drawer);

  let activeTab: "plc" | "care" | "roi" = "plc";
  let activeMode: HarmonySceneMode = "welcome";
  let activeRoomUnitId = "";
  let activeFloorFilter: 0 | 1 | 2 = 0;
  let radarVisible = false;
  let quakeIntensity: 6 | 7 | 8 = 7;
  let quakeStatusText = "7 度设防 ｜ 待测试";
  let lastLogJson = "";
  let liveScriptBanner = {
    stepTitle: "等待试住触发",
    deviceLabel: "中控屏 S2 与全屋 PLC 主机已就绪",
    eventLabel: "点击下方行动剧本站点或「开始试住」，中控屏将随走动实时联动全屋设备",
  };
  const pgaSamples: Array<{ g: number; alert: boolean }> = [];

  function drawHubPgaCanvas() {
    const canvas = drawer.querySelector<HTMLCanvasElement>("#hpd-pga-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#e4dfd5";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    if (!pgaSamples.length) return;
    ctx.beginPath();
    const maxPts = 90;
    const slice = pgaSamples.slice(-maxPts);
    slice.forEach((pt, idx) => {
      const x = (idx / Math.max(1, maxPts - 1)) * w;
      const y = h / 2 - Math.max(-1, Math.min(1, pt.g / 0.55)) * (h * 0.42);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = slice.some((p) => p.alert) ? "#a63a2b" : "#8c5a3c";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  window.addEventListener("actiscape:script-step-trigger", (ev: any) => {
    const step = ev?.detail?.step;
    if (!step) return;
    activeRoomUnitId = step.unitId || "";
    if (step.harmonyMode) activeMode = step.harmonyMode;
    liveScriptBanner = {
      stepTitle: `第 ${step.order} 站：${step.shortTitle}（${step.floor}F）`,
      deviceLabel: step.harmonyDeviceLabel || "华为全屋 PLC 主机联动",
      eventLabel: step.harmonyEventLabel || step.actionVerb || "",
    };
    if (!drawer.hidden && activeTab === "plc") {
      const box = drawer.querySelector("#hpd-live-script-card");
      if (box) {
        box.innerHTML = `
          <small>试住实况同步 ｜ ${escHtml(liveScriptBanner.stepTitle)}</small>
          <b>${escHtml(liveScriptBanner.deviceLabel)}</b>
          <span>${escHtml(liveScriptBanner.eventLabel)}</span>
        `;
      }
      drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-room-unit]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.hpdRoomUnit === activeRoomUnitId);
      });
      drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-scene-mode]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.hpdSceneMode === activeMode);
      });
      const cfg = HARMONY_SCENE_MODES[activeMode];
      const rd = drawer.querySelector("#hpd-mode-readout");
      if (rd && cfg) {
        rd.textContent = `窗帘打开 ${Math.round(cfg.curtainOpenRatio * 100)}% ｜ ${cfg.kelvin} 灯光 ｜ ${cfg.soundWaves ? "背景音乐轻柔播放" : "全屋安静待机"}`;
      }
    }
  });

  window.addEventListener("actiscape:persona-updated", () => {
    if (!drawer.hidden) render();
  });

  function getDomainEvents(track: IndustryRoiSpec["key"]) {
    if (track === "store") {
      return [
        { id: "vip_cinema", title: "顾客步入观影体验区", sub: "窗帘缓缓合拢，灯光调暗并开启音响", mode: "cinema" as HarmonySceneMode, alert: false },
        { id: "store_welcome", title: "展厅迎宾暖光模式", sub: "全厅 4000K 自然暖白光柔和点亮", mode: "welcome" as HarmonySceneMode, alert: false },
        { id: "ideahub_sign", title: "洽谈区投屏沟通方案", sub: "切换清爽明亮照明，看清图纸与样板色卡", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "store_guard", title: "闭店离场自动节能", sub: "关闭非必要照明与屏幕，保持安静值守", mode: "away_guard" as HarmonySceneMode, alert: false },
      ];
    }
    if (track === "embodied_edu") {
      return [
        { id: "robot_patrol", title: "实训区开启明亮无影光", sub: "5000K 清爽护眼照明，方便观察设备走位", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "seminar_cast", title: "小组研讨投屏交流", sub: "唤醒研讨大屏，保持桌面柔和明亮光线", mode: "welcome" as HarmonySceneMode, alert: false },
        { id: "demo_theater", title: "成果汇报暗场投影", sub: "调低顶灯亮度并配合扩声音响", mode: "cinema" as HarmonySceneMode, alert: false },
        { id: "lab_guard", title: "夜间闭馆安全节能", sub: "关闭工位照明，保留机柜与通道安防感应", mode: "away_guard" as HarmonySceneMode, alert: false },
      ];
    }
    return [
      { id: "night_wakeup", title: "夜里长辈下床起夜", sub: "感应起身，自动亮起低位柔和夜灯不刺眼", mode: "night_care" as HarmonySceneMode, alert: false },
      { id: "fall_emergency", title: "卫生间跌倒及时提醒", sub: "感应异常跌倒，立即亮灯并通知家人手机", mode: "night_care" as HarmonySceneMode, alert: true },
      { id: "home_cinema", title: "客厅周末观影暗场", sub: "电动窗帘自动合拢，配合柔和背光与音响", mode: "cinema" as HarmonySceneMode, alert: false },
      { id: "home_welcome", title: "推门回家温暖亮灯", sub: "玄关与客厅暖白灯光渐亮，新风提前换气", mode: "welcome" as HarmonySceneMode, alert: false },
    ];
  }

  function render() {
    if (drawer.hidden) return;
    const proj = opts.getProject();
    const plan = proj?.plan;
    if (!plan) return;

    const safetyPlugin = opts.getSafetyPlugin?.();
    const lastAudit = safetyPlugin?.getLastAudit?.();
    const snap = computeSmartHomeHubSnapshot(plan, lastAudit);
    const compiled = snap.compiled;
    const track = matchIndustryTrackForPlan(plan);
    const events = getDomainEvents(track);
    const ctrl = (window as any).__actiscapeHarmonyDevices;
    const devs = (ctrl?.getDevices?.() || (plan.source as any)?.harmonyDevices || []) as any[];
    const screenCnt = devs.filter((d) => d.kind === "smart_screen_v5").length || 1;
    const soundCnt = devs.filter((d) => d.kind === "sound_x").length || 1;

    const personaSnap = opts.getPersonaState?.() || {
      activePersonaId: (window as any).__actiscapeActivePersonaId || "multigen_family",
      presets: [
        { id: "elderly_solo", label: "独居长辈适老" },
        { id: "multigen_family", label: "三代同堂品质宅" },
        { id: "young_pet_wfh", label: "年轻养宠办公" },
      ],
      personalHabitCount: 0,
    };
    const activePersonaId = personaSnap.activePersonaId || "multigen_family";
    const activePersonaDef = PERSONA_AUTOMATION_RULES[activePersonaId] || PERSONA_AUTOMATION_RULES.multigen_family;

    if (!lastLogJson && proj) {
      const sampleUnit = compiled.units[0];
      lastLogJson = JSON.stringify(
        {
          bus: "HarmonyOS-PLC-IoT (Powerline)",
          sensor: "HarmonyOS_60GHz_Radar",
          zone: sampleUnit?.title || sampleUnit?.au.title || "主生活区",
          chain: sampleUnit?.harmonyDeviceLabel || "顶装感应器 -> 全屋主机 -> 柔和灯带",
          latencyMs: 14,
          status: snap.needsAttention ? "NEEDS_SPATIAL_ADAPTATION" : "READY",
        },
        null,
        2,
      );
    }

    const has2F = compiled.units.some((u) => u.floor === 2);
    const visibleUnits = compiled.units.filter((u) => activeFloorFilter === 0 || u.floor === activeFloorFilter);
    const roomNameCounts = new Map<string, number>();
    for (const u of visibleUnits) {
      roomNameCounts.set(u.roomName, (roomNameCounts.get(u.roomName) || 0) + 1);
    }
    const stepShortByUnitId = new Map<string, string>();
    for (const st of compiled.scriptSteps) {
      if (st.unitId && !stepShortByUnitId.has(st.unitId)) stepShortByUnitId.set(st.unitId, st.shortTitle);
    }
    const displayRoomCardTitle = (u: (typeof visibleUnits)[number]) => {
      if ((roomNameCounts.get(u.roomName) || 0) <= 1) return u.roomName;
      const short = stepShortByUnitId.get(u.id);
      if (short) return `${u.roomName.replace(/^适老康养/, "")} ｜ ${short}`;
      return u.title.slice(0, 12);
    };
    const blockedUnits = compiled.units.filter((u) => u.status === "blocked");
    const cfg = HARMONY_SCENE_MODES[activeMode] || HARMONY_SCENE_MODES.welcome;
    const orderedRoi = [
      ...INDUSTRY_ROI_CATALOG.filter((r) => r.key === track),
      ...INDUSTRY_ROI_CATALOG.filter((r) => r.key !== track),
    ];

    drawer.innerHTML = `
      <div class="hpd-head">
        <div style="min-width:0;">
          <small>HUAWEI HARMONYOS ｜ 装前空间数字孪生中控</small>
          <strong>华为全屋智家中控屏 S2</strong>
          <div class="hpd-head-sub">
            <span class="hpd-pulse-dot" aria-hidden="true"></span>
            <span>PLC 电力线 14ms 在线</span>
            <span class="hpd-persona-tag">${escHtml(activePersonaDef.label)}</span>
          </div>
        </div>
        <button type="button" class="hpd-close" id="hpd-close-btn" title="返回空间搭建">返回搭建</button>
      </div>

      ${(() => {
        const isManaged = Boolean((proj.plan.source as any)?.harmonyDevicesManaged);
        const rawDevs: any[] = Array.isArray((proj.plan.source as any)?.harmonyDevices)
          ? (proj.plan.source as any).harmonyDevices
          : isManaged
            ? []
            : devs;
        const tallCabs = (proj.plan.furniture || []).filter(
          (f: any) =>
            Number(f.h || 0) >= 1400 &&
            Number(f.h || 0) / Math.max(1, Math.min(Number(f.w || 500), Number(f.d || 500))) >= 2.0 &&
            !/plant|lamp|curtain|art|mirror|column|pillar|door|window/i.test(`${f.key || ""} ${f.type || ""}`),
        );
        const unanchoredCabs = tallCabs.filter((f: any) => !(f.opt as any)?.wallAnchored);
        const hasRadarDev = isManaged ? rawDevs.some((d) => d.kind === "radar_60g") : snap.radarCount > 0;
        const hasNightKit = isManaged
          ? rawDevs.some((d) => d.kind === "control_panel_s2" || d.kind === "plc_host") &&
            rawDevs.some((d) => d.kind === "sound_x" || d.kind === "magnetic_track_light")
          : true;
        const covNum = snap.radarCoveragePct ?? (hasRadarDev ? 92 : 0);
        let curRiskScore = 0;
        if (!hasRadarDev || covNum === 0) curRiskScore += 35;
        else if (covNum < 85) curRiskScore += 22;
        if (unanchoredCabs.length > 0) curRiskScore += Math.min(35, unanchoredCabs.length * 20);
        if (!hasNightKit) curRiskScore += 20;
        if (snap.blockedUnitCount > 0) curRiskScore += Math.min(25, snap.blockedUnitCount * 15);
        curRiskScore = Math.min(100, curRiskScore);
        const riskTag = curRiskScore >= 50 ? "高风险" : curRiskScore >= 20 ? "中风险" : "安全达标";
        const rDelta = opts.getSafetyPlugin?.()?.getRiskDelta?.();
        const showDelta = rDelta && rDelta.before && rDelta.after && rDelta.after.riskScore < rDelta.before.riskScore;
        const recItems: Array<{ title: string; desc: string; act: string; label: string }> = [];
        if (!hasRadarDev || covNum < 85) {
          recItems.push({
            title: !hasRadarDev ? "缺失 60GHz 顶装跌倒看护雷达" : `顶装雷达覆盖不足（${covNum.toFixed(1)}%）`,
            desc: !hasRadarDev ? "覆盖率 0.0%，独居起夜跌倒无实时预警" : "高柜遮挡导致监护盲区，建议采纳推荐点位",
            act: "install_radar",
            label: "采纳安装雷达",
          });
        }
        if (unanchoredCabs.length > 0) {
          recItems.push({
            title: `${unanchoredCabs.length} 件高柜未做靠墙防倒固定`,
            desc: `${unanchoredCabs.map((f: any) => f.name).slice(0, 2).join("、")} 在 7 度地震下有倾倒风险`,
            act: "install_anchors",
            label: "采纳加装墙锚",
          });
        }
        if (!hasNightKit) {
          recItems.push({
            title: "缺少起夜柔光与床头语音呼救联动",
            desc: "建议安装华为 PLC 主机、中控屏 S2、2700K 起夜灯带与床头 Sound X",
            act: "install_night_kit",
            label: "采纳安装套件",
          });
        }
        const devLabelMap: Record<string, string> = {
          radar_60g: "60GHz 跌倒看护雷达",
          plc_host: "华为全屋 PLC 主机",
          control_panel_s2: "中控屏 S2",
          sound_x: "床头 Sound X 音箱",
          smart_curtain: "静音电动窗帘",
          magnetic_track_light: "2700K 起夜感应灯带",
          smart_screen_v5: "华为智慧屏 V5",
        };
        return `
      <div class="hpd-health-strip" style="max-height:46vh;overflow-y:auto;">
        <div class="hpd-kpi-row">
          <div class="hpd-kpi-card">
            <span>综合安全风险</span>
            <strong class="${curRiskScore === 0 ? "ok" : "warn"}">${curRiskScore} 分 (${riskTag})</strong>
          </div>
          <div class="hpd-kpi-card">
            <span>60GHz 感应覆盖</span>
            <strong class="${snap.radarOk ? "ok" : "warn"}">${hasRadarDev ? `${covNum.toFixed(1)}%` : "0.0%"}</strong>
          </div>
          <div class="hpd-kpi-card">
            <span>智家设备 / 防倒</span>
            <strong class="${unanchoredCabs.length === 0 && snap.deviceCount > 0 ? "ok" : "warn"}">${snap.deviceCount} 台 | ${unanchoredCabs.length === 0 ? "已防倒" : `${unanchoredCabs.length} 柜未固定`}</strong>
          </div>
        </div>
        <div class="hpd-btn-row" style="margin-top:8px;gap:6px;">
          <button type="button" class="hpd-mini-btn" id="hpd-strip-all" style="flex:1;border-color:#d9b8ae;color:#8c3423;background:#fdf6f4;">拆除智家与防倒（模拟裸房测风险）</button>
          <button type="button" class="hpd-mini-btn primary" id="hpd-install-all" style="flex:1;">按推荐一键安装与加固</button>
        </div>
        ${
          showDelta
            ? `
          <div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#eef7f1;border:1px solid #b7d8c2;color:#234d34;font-size:11.5px;line-height:1.5;">
            <b>安装前后量化风险对比（风险已显著降低）：</b><br>
            综合风险 <b>${rDelta.before.riskScore} → ${rDelta.after.riskScore} 分</b> ｜ 感应覆盖 <b>${rDelta.before.radarCoveragePct}% → ${rDelta.after.radarCoveragePct}%</b> ｜ 未固定高柜 <b>${rDelta.before.unanchoredTallCount} → ${rDelta.after.unanchoredTallCount} 件</b>
          </div>
        `
            : ""
        }
        ${
          recItems.length
            ? `
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:5px;">
            ${recItems
              .map(
                (rc) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:#fff8f5;border:1px solid #ecc6bc;">
                <div style="min-width:0;">
                  <div style="font-size:11.5px;font-weight:600;color:#8c3423;">⚠ ${escHtml(rc.title)}</div>
                  <div style="font-size:10.5px;color:#6e5a54;">${escHtml(rc.desc)}</div>
                </div>
                <button type="button" class="hpd-mini-btn primary" data-hpd-rec-act="${rc.act}" style="flex-shrink:0;padding:4px 9px;font-size:11px;">${rc.label}</button>
              </div>
            `,
              )
              .join("")}
          </div>
        `
            : ""
        }
        <details class="hpd-tech-details" style="margin-top:7px;" ${rawDevs.length === 0 ? "" : ""}>
          <summary style="font-size:11px;">查看或单独拆除已装设备（当前 ${rawDevs.length} 台设备${tallCabs.length ? ` | ${tallCabs.length - unanchoredCabs.length}/${tallCabs.length} 件高柜已锚固` : ""}）</summary>
          <div style="display:flex;flex-direction:column;gap:4px;margin-top:6px;">
            ${
              rawDevs.length
                ? rawDevs
                    .map(
                      (d) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:7px;background:#faf9f5;border:1px solid rgba(24,24,27,0.08);font-size:11px;">
                  <span><b>${escHtml(d.name || devLabelMap[d.kind] || d.kind)}</b> <small style="color:#78756e;">(${escHtml(d.model || d.kind)})</small></span>
                  <button type="button" class="hpd-mini-btn" data-hpd-remove-dev="${escHtml(d.id || "")}" data-hpd-remove-kind="${escHtml(d.kind || "")}" style="padding:2px 8px;font-size:10.5px;color:#8c3423;border-color:#e2c4bc;">拆除</button>
                </div>
              `,
                    )
                    .join("")
                : `<div style="font-size:11px;color:#8c3423;padding:4px 6px;">当前为未装智家设备的毛坯/裸房状态，可点击上方「采纳安装」或「一键安装与加固」实时对比降险效果。</div>`
            }
            ${
              tallCabs.length
                ? `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:7px;background:#faf9f5;border:1px solid rgba(24,24,27,0.08);font-size:11px;">
                <span><b>高柜 L 型防震墙锚（${tallCabs.length - unanchoredCabs.length}/${tallCabs.length} 件已加固）</b></span>
                <button type="button" class="hpd-mini-btn" id="hpd-toggle-anchors-btn" style="padding:2px 8px;font-size:10.5px;${unanchoredCabs.length === 0 ? "color:#8c3423;border-color:#e2c4bc;" : "color:#234d34;border-color:#b7d8c2;"}">${unanchoredCabs.length === 0 ? "拆除墙锚" : "加装墙锚"}</button>
              </div>
            `
                : ""
            }
          </div>
        </details>
        ${
          snap.blockedUnitCount > 0
            ? `
          <div class="hpd-heal-banner">
            <span>发现 ${snap.blockedUnitCount} 处高柜遮挡或过道冲突，影响设备感应与通行</span>
            <button type="button" class="hpd-heal-btn" id="hpd-auto-repair">一键适配空间与设备</button>
          </div>
        `
            : ""
        }
      </div>
        `;
      })()}

      <div class="hpd-tabs">
        <button type="button" class="hpd-tab ${activeTab === "plc" ? "active" : ""}" data-hpd-tab="plc">全屋智控</button>
        <button type="button" class="hpd-tab ${activeTab === "care" ? "active" : ""}" data-hpd-tab="care">康养与体检</button>
        <button type="button" class="hpd-tab ${activeTab === "roi" ? "active" : ""}" data-hpd-tab="roi">画像与交付</button>
      </div>

      <div class="hpd-scroll">
        ${
          activeTab === "plc"
            ? `
          <div class="hpd-sec-head">
            <strong>全屋情景一键联动</strong>
            <small>灯光 / 电动窗帘 / 音响同步响应</small>
          </div>
          <div class="hpd-mode-strip">
            <button type="button" class="hpd-mode-btn ${activeMode === "welcome" ? "active" : ""}" data-hpd-scene-mode="welcome">回家亮灯</button>
            <button type="button" class="hpd-mode-btn ${activeMode === "focus" ? "active" : ""}" data-hpd-scene-mode="focus">阅读办公</button>
            <button type="button" class="hpd-mode-btn ${activeMode === "cinema" ? "active" : ""}" data-hpd-scene-mode="cinema">观影暗场</button>
            <button type="button" class="hpd-mode-btn ${activeMode === "night_care" ? "active" : ""}" data-hpd-scene-mode="night_care">起夜柔光</button>
            <button type="button" class="hpd-mode-btn ${activeMode === "away_guard" ? "active" : ""}" data-hpd-scene-mode="away_guard">离家节能</button>
          </div>
          <div class="hpd-mode-readout" id="hpd-mode-readout">
            窗帘打开 ${Math.round(cfg.curtainOpenRatio * 100)}% ｜ ${cfg.kelvin} 灯光 ｜ ${cfg.soundWaves ? "背景音乐轻柔播放" : "全屋安静待机"}
          </div>

          <div class="hpd-live-script" id="hpd-live-script-card">
            <small>试住实况同步 ｜ ${escHtml(liveScriptBanner.stepTitle)}</small>
            <b>${escHtml(liveScriptBanner.deviceLabel)}</b>
            <span>${escHtml(liveScriptBanner.eventLabel)}</span>
          </div>

          <div class="hpd-sec-head">
            <strong>分房间智控与飞镜定位（${visibleUnits.length} 区）</strong>
            ${
              has2F
                ? `
              <div class="hpd-floor-pills">
                <button type="button" class="hpd-floor-pill ${activeFloorFilter === 0 ? "active" : ""}" data-hpd-floor="0">全部</button>
                <button type="button" class="hpd-floor-pill ${activeFloorFilter === 1 ? "active" : ""}" data-hpd-floor="1">1F</button>
                <button type="button" class="hpd-floor-pill ${activeFloorFilter === 2 ? "active" : ""}" data-hpd-floor="2">2F</button>
              </div>
            `
                : `<small>点击房间卡片飞镜聚焦</small>`
            }
          </div>
          <div class="hpd-room-grid">
            ${visibleUnits
              .map(
                (u) => `
              <button type="button" class="hpd-room-card ${u.status === "blocked" ? "blocked" : ""} ${activeRoomUnitId === u.id ? "active" : ""}" data-hpd-room-unit="${escHtml(u.id)}" data-hpd-room-floor="${u.floor}">
                <div class="hpd-room-top">
                  <b>${escHtml(displayRoomCardTitle(u))}</b>
                  <span class="hpd-room-status">${u.floor}F ｜ ${u.status === "blocked" ? "待适配" : "顺畅"}</span>
                </div>
                <div class="hpd-room-meta">${escHtml(u.harmonyDeviceLabel)}</div>
              </button>
            `,
              )
              .join("")}
          </div>

          <div class="hpd-sec-head">
            <strong>康养与典型场景实时触发</strong>
            <small>点击立刻在三维中发信联动</small>
          </div>
          <div class="hpd-events">
            ${events
              .map(
                (ev) => `
              <button type="button" class="hpd-ev-btn" data-hpd-ev="${ev.id}" data-hpd-mode="${ev.mode}" data-hpd-alert="${ev.alert ? "1" : "0"}">
                ${ev.title}
                <small>${ev.sub}</small>
              </button>
            `,
              )
              .join("")}
          </div>

          <details class="hpd-tech-details">
            <summary>查看端边云 PLC 装前联动指令明细（供水电与安装师核对）</summary>
            <div class="hpd-topo" style="margin-top:8px;">
              <div class="hpd-tier">
                <div><b>端侧感知</b><br><span>中控屏 S2 / 60GHz AI 康养感应 ×${snap.radarCount}</span></div>
                <span style="color:#3f624d;font-weight:600;">已就绪</span>
              </div>
              <div class="hpd-tier edge">
                <div><b>边侧 PLC 主机</b><br><span>14ms 本地稳定联动 ｜ 智慧屏 ×${screenCnt} ｜ 音响 ×${soundCnt}</span></div>
                <span style="color:#6e4730;font-weight:600;">${snap.radarOk ? "零盲区" : "待调优"}</span>
              </div>
              <div class="hpd-tier cloud">
                <div><b>云侧剧本规划</b><br><span>AgentArts 已编排 ${compiled.scriptSteps.length} 步行动剧本</span></div>
                <span style="color:#3f624d;font-weight:600;">已核对</span>
              </div>
            </div>
            <pre class="hpd-console" id="hpd-console">${escHtml(lastLogJson)}</pre>
          </details>
        `
            : activeTab === "care"
              ? `
          <div class="hpd-box">
            <div class="hpd-sec-head">
              <strong>60GHz 顶装感应覆盖与康养波束</strong>
              <small>${snap.radarCoveragePct !== null ? `当前覆盖 ${snap.radarCoveragePct.toFixed(1)}%` : "实时测算就绪"}</small>
            </div>
            <div class="hpd-btn-row">
              <button type="button" class="hpd-mini-btn ${radarVisible ? "active" : ""}" id="hpd-toggle-radar">${radarVisible ? "隐藏感应覆盖圈" : "显示 60GHz 感应覆盖圈"}</button>
              <button type="button" class="hpd-mini-btn" id="hpd-rescan-radar">重新测算覆盖</button>
              <button type="button" class="hpd-mini-btn" id="hpd-night-strip">模拟夜间起夜亮柔光</button>
            </div>
            <div style="font-size:11px;color:#6e6d68;">开启波束后，可直接拖动三维天花板上的圆形感应器微调安装点位，实时避开高柜遮挡。</div>
          </div>

          <div class="hpd-box">
            <div class="hpd-sec-head">
              <strong>7 度抗震稳固物理演练</strong>
              <small id="hpd-quake-status">${escHtml(quakeStatusText)}</small>
            </div>
            <div class="hpd-btn-row">
              <button type="button" class="hpd-mini-btn ${quakeIntensity === 6 ? "active" : ""}" data-hpd-int="6">6度</button>
              <button type="button" class="hpd-mini-btn ${quakeIntensity === 7 ? "active" : ""}" data-hpd-int="7">7度</button>
              <button type="button" class="hpd-mini-btn ${quakeIntensity === 8 ? "active" : ""}" data-hpd-int="8">8度</button>
              <button type="button" class="hpd-mini-btn primary" id="hpd-quake-run">发起 8 秒抗震测试</button>
              <button type="button" class="hpd-mini-btn" id="hpd-quake-reset">复位家具</button>
            </div>
            <canvas id="hpd-pga-canvas" class="hpd-pga-canvas" width="320" height="40"></canvas>
          </div>

          <div class="hpd-sec-head">
            <strong>空间与设备适配隐患清单（${blockedUnits.length} 项）</strong>
            <small>${blockedUnits.length ? "点击定位至对应房间" : "全屋体检达标"}</small>
          </div>
          ${
            blockedUnits.length
              ? `
            <div class="hpd-issue-list">
              ${blockedUnits
                .map((u) => {
                  const reasons = u.subContracts
                    .filter((sc) => sc.status === "blocked")
                    .map((sc) => `${sc.label}：${sc.measuredText}`)
                    .join("；");
                  return `
                    <button type="button" class="hpd-issue-item" data-hpd-room-unit="${escHtml(u.id)}" data-hpd-room-floor="${u.floor}">
                      <b>${escHtml(u.roomName)}（${u.floor}F）｜ ${escHtml(u.title)}</b>
                      <span>${escHtml(reasons || "过道或门柜开启余量不足，建议自动摆顺")}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          `
              : `
            <div class="hpd-box" style="border-color:#c9dacd;background:#f4faf5;color:#2f543d;">
              <strong>全屋过道净宽、门柜开合、高柜防倒与感应覆盖全部达标</strong>
              <span style="font-size:11px;">可直接切换至「画像与交付」导出水电点位配置或进入 03 交付方案册。</span>
            </div>
          `
          }
        `
              : `
          <div class="hpd-box">
            <div class="hpd-sec-head">
              <strong>当前居住画像与中控自动化铁律</strong>
              <small>已沉淀 ${personaSnap.personalHabitCount || 0} 条个人习惯</small>
            </div>
            <div class="hpd-persona-grid">
              ${(personaSnap.presets || []).map(
                (p) => `
                <button type="button" class="hpd-persona-btn ${p.id === activePersonaId ? "active" : ""}" data-hpd-persona="${escHtml(p.id)}">${escHtml(p.label)}</button>
              `,
              ).join("")}
            </div>
            <div style="font-size:11px;color:#6e4730;font-weight:500;">${escHtml(activePersonaDef.tagline)}</div>
            <ul class="hpd-rule-list">
              ${activePersonaDef.rules.map((r) => `<li>${escHtml(r)}</li>`).join("")}
            </ul>
          </div>

          <div class="hpd-sec-head">
            <strong>装前空间级预调试省心价值</strong>
            <small>按当前户型自动置顶匹配场景</small>
          </div>
          ${orderedRoi
            .map(
              (item) => `
            <div class="hpd-roi-card ${item.key === track ? "matched" : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:10.5px;font-weight:600;color:#8c5a3c;">${item.badge}${item.key === track ? " ｜ 当前空间适用" : ""}</span>
                <span style="font-size:10.5px;color:#78756e;">适用：${item.buyer}</span>
              </div>
              <strong style="font-size:12.5px;color:#18181b;font-weight:600;">${item.title}</strong>
              <div style="font-size:11px;color:#57554f;line-height:1.5;"><b>容易踩的坑：</b>${item.painPoint}</div>
              <div style="font-size:11px;color:#3f624d;line-height:1.5;"><b>中控预调试方案：</b>${item.huaweiSynergy}</div>
              <div class="hpd-roi-kpis">
                ${item.kpis.map((k) => `<div class="hpd-roi-kpi"><strong>${k.value}</strong><span>${k.label}</span></div>`).join("")}
              </div>
            </div>
          `,
            )
            .join("")}
        `
        }
      </div>

      <div class="hpd-foot">
        <button type="button" class="hpd-act-btn sec" id="hpd-export-json">导出水电点位 .json</button>
        <button type="button" class="hpd-act-btn" id="hpd-open-book-roi">进入 03 交付方案册 →</button>
      </div>
    `;

    bindEvents();
    if (activeTab === "care") drawHubPgaCanvas();
  }

  function bindEvents() {
    drawer.querySelector("#hpd-close-btn")?.addEventListener("click", () => {
      drawer.hidden = true;
      opts.onExitHub?.();
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        activeTab = (b.dataset.hpdTab as "plc" | "care" | "roi") || "plc";
        render();
      });
    });

    drawer.querySelector<HTMLButtonElement>("#hpd-auto-repair")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = "正在适配空间与设备…";
      try {
        if (opts.triggerAutoRepair) {
          await opts.triggerAutoRepair();
        } else {
          await opts.getSafetyPlugin?.()?.triggerAutoRepairFromDock?.();
        }
        render();
      } finally {
        btn.disabled = false;
      }
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-scene-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = (btn.dataset.hpdSceneMode as HarmonySceneMode) || "welcome";
        activeMode = mode;
        opts.setHarmonyMode(mode);
        if (mode !== "away_guard" && !radarVisible) {
          opts.getSafetyPlugin?.()?.overlay?.hide?.();
        }
        drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-scene-mode]").forEach((x) => x.classList.toggle("active", x === btn));
        const cfg = HARMONY_SCENE_MODES[mode];
        const rd = drawer.querySelector("#hpd-mode-readout");
        if (rd && cfg) {
          rd.textContent = `窗帘打开 ${Math.round(cfg.curtainOpenRatio * 100)}% ｜ ${cfg.kelvin} 灯光 ｜ ${cfg.soundWaves ? "背景音乐轻柔播放" : "全屋安静待机"}`;
        }
        opts.notifyMessage(`华为全屋已切换至「${btn.textContent?.trim() || mode}」情景模式`);
      });
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-floor]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFloorFilter = Number(btn.dataset.hpdFloor || 0) as 0 | 1 | 2;
        render();
      });
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-room-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.dataset.hpdRoomUnit || "";
        const fl = Number(btn.dataset.hpdRoomFloor || 1);
        activeRoomUnitId = uid;
        opts.focusUnit?.(uid, fl);
        drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-room-unit]").forEach((x) => {
          x.classList.toggle("active", x.dataset.hpdRoomUnit === uid);
        });
      });
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-ev]").forEach((b) => {
      b.addEventListener("click", () => {
        const evId = b.dataset.hpdEv || "";
        const mode = (b.dataset.hpdMode as HarmonySceneMode) || "welcome";
        const isAlert = b.dataset.hpdAlert === "1";
        activeMode = mode;
        opts.setHarmonyMode(mode);
        (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(isAlert ? "#a63a2b" : "#8c5a3c", isAlert);

        const curProj = opts.getProject();
        const comp = curProj?.plan ? getCachedUniversalAuXau(curProj.plan) : null;
        const matchedUnit =
          (isAlert
            ? comp?.units?.find((u) => /卫|浴|助浴/.test(`${u.roomName || ""} ${u.title || ""} ${u.au?.title || ""}`))
            : undefined) ||
          comp?.units?.find((u) => u.harmonyMode === mode) ||
          comp?.units?.[0];

        lastLogJson = JSON.stringify(
          {
            event: evId,
            timestamp: new Date().toISOString(),
            zone: matchedUnit?.title || matchedUnit?.au.title || "主生活区",
            sensorTrigger: isAlert ? "HarmonyOS_60GHz_Radar [FALL_POSTURE_ALERT]" : "HarmonyOS_60GHz_Radar [PRESENCE_DETECTED]",
            plcBusRoute: "Sensor -> HUAWEI_PLC_Host -> S2_Panel & DALI_Drivers",
            actuationMode: mode,
            latencyMs: isAlert ? 11 : 14,
          },
          null,
          2,
        );
        const consoleEl = drawer.querySelector("#hpd-console");
        if (consoleEl) consoleEl.textContent = lastLogJson;
        drawer.querySelectorAll(".hpd-ev-btn").forEach((el) => el.classList.remove("active"));
        b.classList.add("active");
        opts.notifyMessage(
          isAlert
            ? "已模拟卫生间跌倒提醒：助浴独卫柔和亮灯并向家人手机推送告警。"
            : `已触发「${b.textContent?.trim().split("\n")[0] || mode}」全屋设备联动`,
        );
      });
    });

    // V24.3: Interactive Clear / Remove / Recommended-Install Risk Demo Controls (instant feedback + error handling)
    const runSmartAction = async (
      btn: HTMLButtonElement,
      busyText: string,
      fn: () => Promise<void>,
    ) => {
      const origText = btn.textContent || "";
      btn.disabled = true;
      btn.textContent = busyText;
      try {
        await fn();
        render();
      } catch (err: any) {
        opts.notifyMessage(`操作失败：${err?.message || "网络超时，请重试"}`);
        btn.textContent = origText;
      } finally {
        btn.disabled = false;
      }
    };

    drawer.querySelector<HTMLButtonElement>("#hpd-strip-all")?.addEventListener("click", (e) => {
      void runSmartAction(e.currentTarget as HTMLButtonElement, "正在拆除设备…", async () => {
        await opts.getSafetyPlugin?.()?.manageSmartDevices?.({ action: "clear_all" });
        radarVisible = true;
      });
    });
    drawer.querySelector<HTMLButtonElement>("#hpd-install-all")?.addEventListener("click", (e) => {
      void runSmartAction(e.currentTarget as HTMLButtonElement, "正在计算最优布点并安装…", async () => {
        await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
          action: "install_recommended",
          includeAnchors: true,
        });
        radarVisible = true;
        opts.getSafetyPlugin?.()?.overlay?.show?.();
      });
    });
    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-rec-act]").forEach((b) => {
      b.addEventListener("click", () => {
        const act = b.dataset.hpdRecAct;
        void runSmartAction(b, "安装中…", async () => {
          if (act === "install_radar") {
            await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
              action: "install_recommended",
              kinds: ["radar_60g"],
              includeAnchors: false,
            });
            radarVisible = true;
            opts.getSafetyPlugin?.()?.overlay?.show?.();
          } else if (act === "install_anchors") {
            await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
              action: "toggle_anchors",
              anchored: true,
            });
          } else if (act === "install_night_kit") {
            await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
              action: "install_recommended",
              kinds: ["plc_host", "control_panel_s2", "sound_x", "magnetic_track_light", "smart_curtain"],
              includeAnchors: false,
            });
          }
        });
      });
    });
    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-remove-dev]").forEach((b) => {
      b.addEventListener("click", () => {
        const devId = b.dataset.hpdRemoveDev || "";
        const devKind = b.dataset.hpdRemoveKind || "";
        void runSmartAction(b, "拆除中…", async () => {
          await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
            action: "remove_device",
            ...(devId ? { deviceId: devId } : {}),
            ...(devKind ? { kind: devKind } : {}),
          });
        });
      });
    });
    drawer.querySelector<HTMLButtonElement>("#hpd-toggle-anchors-btn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      const curProj = opts.getProject();
      const anyUnanchored = (curProj?.plan?.furniture || []).some(
        (f: any) =>
          Number(f.h || 0) >= 1400 &&
          Number(f.h || 0) / Math.max(1, Math.min(Number(f.w || 500), Number(f.d || 500))) >= 2.0 &&
          !(f.opt as any)?.wallAnchored,
      );
      void runSmartAction(btn, anyUnanchored ? "加固中…" : "拆除中…", async () => {
        await opts.getSafetyPlugin?.()?.manageSmartDevices?.({
          action: "toggle_anchors",
          anchored: anyUnanchored,
        });
      });
    });

    // Tab 2: Radar & Seismic controls consolidated cleanly into S2 Hub
    drawer.querySelector("#hpd-toggle-radar")?.addEventListener("click", async () => {
      const sp = opts.getSafetyPlugin?.();
      radarVisible = !radarVisible;
      if (radarVisible) {
        sp?.overlay?.show?.();
        await sp?.runAudit?.();
      } else {
        sp?.overlay?.hide?.();
      }
      render();
    });

    drawer.querySelector("#hpd-rescan-radar")?.addEventListener("click", async () => {
      const sp = opts.getSafetyPlugin?.();
      radarVisible = true;
      sp?.overlay?.show?.();
      await sp?.runAudit?.();
      render();
      opts.notifyMessage("已完成全屋 60GHz 顶装感应覆盖重算");
    });

    drawer.querySelector("#hpd-night-strip")?.addEventListener("click", (e) => {
      opts.getSafetyPlugin?.()?.toggleNightRiseFromDock?.();
      (e.currentTarget as HTMLElement).classList.toggle("active");
      opts.notifyMessage("已切换长辈夜间起夜 2700K 低位柔和灯带模拟");
    });

    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-int]").forEach((b) => {
      b.addEventListener("click", () => {
        quakeIntensity = Number(b.dataset.hpdInt || 7) as 6 | 7 | 8;
        quakeStatusText = `${quakeIntensity} 度设防 ｜ 待测试`;
        render();
      });
    });

    drawer.querySelector("#hpd-quake-run")?.addEventListener("click", async () => {
      pgaSamples.length = 0;
      let lastEvLen = 0;
      const statusEl = drawer.querySelector("#hpd-quake-status");
      await opts.getSafetyPlugin?.()?.startSeismicFromDock?.(
        quakeIntensity,
        1.0,
        (st: SeismicDrillStatus) => {
          const hasAlert = st.events.length > lastEvLen && st.events.slice(lastEvLen).some((e) => e.kind !== "anchored_safe");
          lastEvLen = st.events.length;
          pgaSamples.push({ g: st.waveAccelG, alert: hasAlert });
          drawHubPgaCanvas();
          const toppled = st.events.filter((e) => e.kind.startsWith("toppled")).length;
          quakeStatusText = st.finished
            ? toppled > 0
              ? `演练结束 ｜ ${toppled} 组高柜发生倾倒`
              : "演练结束 ｜ 全屋高柜稳固无倾倒"
            : `t=${st.elapsedSec.toFixed(1)}s ｜ 瞬时 ${st.waveAccelG.toFixed(2)}g`;
          if (statusEl) statusEl.textContent = quakeStatusText;
        },
      );
    });

    drawer.querySelector("#hpd-quake-reset")?.addEventListener("click", () => {
      opts.getSafetyPlugin?.()?.resetSeismicFromDock?.();
      pgaSamples.length = 0;
      quakeStatusText = "已将全部家具恢复原位";
      drawHubPgaCanvas();
      const statusEl = drawer.querySelector("#hpd-quake-status");
      if (statusEl) statusEl.textContent = quakeStatusText;
    });

    // Tab 3: Persona switcher
    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-persona]").forEach((b) => {
      b.addEventListener("click", async () => {
        const pid = b.dataset.hpdPersona || "";
        if (!pid) return;
        await opts.setPersonaPreset?.(pid);
        render();
        opts.notifyMessage(`中控屏已切换为「${PERSONA_AUTOMATION_RULES[pid]?.label || pid}」全屋规则`);
      });
    });

    // Footer actions
    drawer.querySelector("#hpd-export-json")?.addEventListener("click", () => {
      const cur = opts.getProject();
      if (!cur) return;
      const bundle = buildHarmonyPlcConfigBundle(cur);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(cur.plan.name || "actiscape").replace(/\s+/g, "_")}_SmartHome_Config.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      opts.notifyMessage("已导出华为全屋智能水电点位与 PLC 配置文件 (.json)");
    });

    drawer.querySelector("#hpd-open-book-roi")?.addEventListener("click", () => {
      opts.openProposalBook("A-06");
    });
  }

  return {
    open: (tab: "plc" | "care" | "roi" = "plc") => {
      activeTab = tab;
      drawer.hidden = false;
      opts.onOpenHub?.();
      render();
    },
    toggle: (tab: "plc" | "care" | "roi" = "plc") => {
      if (!drawer.hidden && activeTab === tab) {
        drawer.hidden = true;
        opts.onExitHub?.();
      } else {
        activeTab = tab;
        drawer.hidden = false;
        opts.onOpenHub?.();
        render();
      }
    },
    refresh: () => {
      lastLogJson = "";
      activeFloorFilter = 0;
      const proj = opts.getProject();
      if (proj?.plan) {
        const comp = getCachedUniversalAuXau(proj.plan);
        const firstStep = comp.scriptSteps[0];
        if (firstStep) {
          liveScriptBanner = {
            stepTitle: `首站就绪：${firstStep.shortTitle}（${firstStep.floor}F）`,
            deviceLabel: firstStep.harmonyDeviceLabel,
            eventLabel: firstStep.harmonyEventLabel,
          };
        }
      }
      if (!drawer.hidden) render();
    },
    close: () => {
      if (!drawer.hidden) {
        drawer.hidden = true;
      }
    },
    isOpen: () => !drawer.hidden,
  };
}
