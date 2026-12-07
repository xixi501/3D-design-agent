import {
  auditSafety,
  compileUniversalAuXau,
  type Plan,
  type Project,
} from "../../../../packages/scene-core/src/index.js";
import type { HarmonySceneMode } from "./harmony-devices-3d.js";

export interface HarmonyPlcTwinDrawerOptions {
  getProject: () => Project | undefined;
  setHarmonyMode: (mode: HarmonySceneMode) => void;
  openProposalBook: (chapter?: string) => void;
  notifyMessage: (msg: string) => void;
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
    key: "store",
    badge: "商业零售 B2B2C",
    title: "华为鸿蒙智家线下旗舰店极速导购签单",
    buyer: "华为全屋智能授权体验店 / 商业展陈集成商",
    painPoint: "传统进店咨询需设计师上门量房、画 CAD、排雷达点位再渲染效果图，耗时 3-5 天导致高意向客户流失；人工排布 60GHz 雷达易受高柜遮挡产生高达 28% 现场盲区返工。",
    huaweiSynergy: "AgentArts 秒级出全案 + 60GHz 雷达三维波束仿真锁死吸顶坐标 + 五模物理声光当场沉浸体验 + A2A 实时生成鸿蒙 PLC 主机与子设备配置单。",
    kpis: [
      { value: "3天 -> 3分钟", label: "门店全案交付周期 (-98%)" },
      { value: "28% -> 0%", label: "雷达盲区现场拆改返工率" },
      { value: "2.4x", label: "进店客户当场签单转化提升" },
    ],
  },
  {
    key: "eldercare",
    badge: "民生康养与政府补贴",
    title: "存量老旧小区居家适老化与防震看护改造",
    buyer: "独居长辈家庭 / 民政社区适老改造工程服务商",
    painPoint: "90% 老旧住宅缺失几十年前的 CAD 户型图，入户人工测绘评估成本高；老人夜间摸黑起夜跌倒、轮椅转不开身、地震老衣柜倾覆砸床是三大居家致命隐患。",
    huaweiSynergy: "鸿蒙 6 手机 Remy 5 分钟单房 3DGS 采样 -> AgentArts 净高切片转刚体 3D -> 自动揪出四大隐患并一键自愈 -> 鸿蒙 60GHz 防跌倒雷达 + 2700K 夜灯 PLC 守护。",
    kpis: [
      { value: "-90%", label: "单户无图纸入户评估与设计成本" },
      { value: "100%", label: "GB 50763 无障碍与抗震条文核验" },
      { value: "<15ms", label: "60GHz 离床/跌倒 PLC 本地联动响应" },
    ],
  },
  {
    key: "embodied_edu",
    badge: "智慧教研与 Sim-to-Real",
    title: "高校跨学科研讨室与具身智能实训中心建设",
    buyer: "高校基建与实验室管理处 / 具身智能科研团队",
    painPoint: "多组围合研讨退椅碰撞、投屏视线遮挡难以事前检验；具身智能机器人实训场既需要满足 1100mm 物理巡航净空，又缺低成本的 1:1 室内刚体仿真数字孪生环境。",
    huaweiSynergy: "通用 AU -> XAU 一次性核验多人退椅包络与机器人巡航通道；鸿蒙 IdeaHub 与 5000K 护眼照明 PLC 联动；一键直出 MuJoCo / GLB 物理仿真资产赋能机器人训练。",
    kpis: [
      { value: "≥1100mm", label: "具身机器人全向无碰撞巡航验真" },
      { value: "1:1 直出", label: "MuJoCo 刚体仿真与施工图同源交付" },
      { value: "-85%", label: "实验室改扩建排布试错损耗" },
    ],
  },
  {
    key: "residential",
    badge: "AI 工业提效整装",
    title: "精装住宅与双层大宅零返工软硬一体交付",
    buyer: "家装业主 / 全案室内设计事务所 / 精装地产商",
    painPoint: "传统效果图好看却不讲物理尺寸（柜门打不开、餐椅拉不出），家装行业平均存在 25%-30% 的软硬装尺寸打架现场拆改损耗，设计与智能家居施工两张皮。",
    huaweiSynergy: "双 MCP 0.01mm 物理门禁实现「设计即审图、出图即算量」，直出 CAD 尺寸图、FF&E 家具算量表与可直接烧录下发的 HarmonyOS PLC 场景配置 JSON。",
    kpis: [
      { value: "0 穿模碰撞", label: "全屋门柜 90° 开合与动线物理保底" },
      { value: "¥8,500+", label: "单案平均规避现场拆改隐性损失" },
      { value: "6+1 专章", label: "甲方签字级多页工程方案书直出" },
    ],
  },
];

export function matchIndustryTrackForPlan(plan?: Plan): IndustryRoiSpec["key"] {
  const sig = `${plan?.name || ""} ${(plan?.source as any)?.domain || ""} ${(plan?.source as any)?.templateId || ""}`;
  if (/商业|旗舰|展厅|commercial/i.test(sig)) return "store";
  if (/具身|实训|高校|研讨|实验室|科教|edu|lab/i.test(sig)) return "embodied_edu";
  if (/适老|康养|长辈|老人|医养|康复|remy|elder/i.test(sig) || (plan?.source as any)?.kind === "remy-3dgs") {
    return "eldercare";
  }
  return "residential";
}

export function buildHarmonyPlcConfigBundle(proj: Project) {
  const plan = proj.plan;
  const compiled = compileUniversalAuXau(plan);
  const ctrl = (window as any).__actiscapeHarmonyDevices;
  const devices = (ctrl?.getDevices?.() || (plan.source as any)?.harmonyDevices || []) as any[];
  return {
    schemaVersion: "harmonyos.plc.actiscape.v1.8",
    exportedAt: new Date().toISOString(),
    projectId: proj.id,
    projectName: plan.name,
    cloudBrain: {
      platform: "Huawei Cloud AgentArts (5-Agent Neuro-Symbolic Runtime)",
      knowledgeBase: "Pangu Vector RAG (actiscape-safety-standards, 42 clauses)",
      gatekeeperMcp: "actiscape-scene-gatekeeper (0.01mm SAT + XAU kinematic sweep)",
    },
    edgePlcNetwork: {
      protocol: "HarmonyOS PLC-IoT (IEEE 1901.1 Powerline Carrier, 99.99% reliability)",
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
  };
}

const PLC_DRAWER_CSS = `
#harmony-plc-drawer {
  position: fixed;
  top: 116px;
  right: 18px;
  width: min(408px, calc(100vw - 36px));
  max-height: calc(100vh - 210px);
  z-index: 49;
  background: rgba(15, 23, 42, 0.95);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(45, 212, 191, 0.44);
  border-radius: 16px;
  box-shadow: 0 22px 54px rgba(2, 6, 23, 0.65);
  color: #f8fafc;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-size: 12px;
  pointer-events: auto;
}
#harmony-plc-drawer[hidden],
body.is-landing-hero #harmony-plc-drawer {
  display: none !important;
}
.hpd-head {
  padding: 11px 14px;
  background: linear-gradient(135deg, rgba(13, 148, 136, 0.32), rgba(15, 23, 42, 0.9));
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.hpd-head strong { font-size: 13.5px; color: #ffffff; display: block; }
.hpd-head small { font-size: 10.5px; color: #5eead4; font-weight: 700; letter-spacing: 0.05em; }
.hpd-close {
  border: 1px solid rgba(148,163,184,0.3); background: rgba(30,41,59,0.7);
  color: #e2e8f0; width: 26px; height: 26px; border-radius: 7px; cursor: pointer; font-size: 15px;
}
.hpd-tabs {
  display: grid; grid-template-columns: 1fr 1fr; padding: 6px 10px; gap: 6px;
  background: rgba(2, 6, 23, 0.45); border-bottom: 1px solid rgba(148,163,184,0.14);
}
.hpd-tab {
  padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(148,163,184,0.22);
  background: rgba(30,41,59,0.65); color: #cbd5e1; font-size: 11.5px; font-weight: 700; cursor: pointer;
}
.hpd-tab.active {
  background: linear-gradient(135deg, #0d9488, #0f766e); border-color: #5eead4; color: #ffffff;
}
.hpd-scroll { padding: 11px 20px 12px 13px; overflow-y: auto; scrollbar-gutter: stable; display: flex; flex-direction: column; gap: 10px; }
.hpd-topo {
  border: 1px solid rgba(56, 189, 248, 0.28); border-radius: 11px; padding: 10px;
  background: rgba(2, 6, 23, 0.55); display: flex; flex-direction: column; gap: 7px;
}
.hpd-tier {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 9px; border-radius: 8px; background: rgba(30, 41, 59, 0.78);
  border-left: 3px solid #14b8a6;
}
.hpd-tier.cloud { border-left-color: #38bdf8; }
.hpd-tier.edge { border-left-color: #f59e0b; }
.hpd-tier b { font-size: 11.5px; color: #f8fafc; }
.hpd-tier span { font-size: 11px; color: #94a3b8; }
.hpd-events { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
.hpd-ev-btn {
  text-align: left; padding: 7px 9px; border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.28); background: rgba(30, 41, 59, 0.85);
  color: #f1f5f9; font-size: 11.2px; font-weight: 600; line-height: 1.34;
  word-break: break-word; overflow-wrap: anywhere; cursor: pointer; transition: all 0.14s ease;
}
.hpd-ev-btn:hover, .hpd-ev-btn.active {
  border-color: #5eead4; background: rgba(13, 148, 136, 0.34); color: #ffffff;
}
.hpd-ev-btn small { display: block; font-size: 10px; color: #99f6e4; font-weight: 500; margin-top: 3px; line-height: 1.35; }
.hpd-console {
  background: #020617; border: 1px solid rgba(45, 212, 191, 0.28); border-radius: 9px;
  padding: 7px 10px; font-family: ui-monospace, Consolas, monospace; font-size: 10.5px;
  color: #5eead4; max-height: 98px; overflow-y: auto; white-space: pre-wrap; line-height: 1.42;
}
.hpd-actions { display: flex; gap: 7px; }
.hpd-act-btn {
  flex: 1; padding: 7px 10px; border-radius: 9px; border: 1px solid rgba(94,234,212,0.4);
  background: #0d9488; color: #fff; font-weight: 700; font-size: 11.5px; cursor: pointer;
}
.hpd-act-btn.sec {
  background: rgba(30,41,59,0.9); border-color: rgba(125,211,252,0.4); color: #bae6fd;
}
.hpd-roi-card {
  border: 1px solid rgba(148,163,184,0.22); border-radius: 11px; padding: 10px 11px;
  background: rgba(30, 41, 59, 0.65); display: flex; flex-direction: column; gap: 6px;
}
.hpd-roi-card.matched {
  border-color: #2dd4bf; background: linear-gradient(180deg, rgba(13,148,136,0.24), rgba(15,23,42,0.85));
}
.hpd-roi-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-top: 3px; }
.hpd-roi-kpi {
  background: rgba(2,6,23,0.55); border-radius: 7px; padding: 5px 6px; text-align: center;
}
.hpd-roi-kpi strong { display: block; font-size: 12px; color: #5eead4; }
.hpd-roi-kpi span { font-size: 9.5px; color: #cbd5e1; }
`;

export function initHarmonyPlcTwinDrawer(opts: HarmonyPlcTwinDrawerOptions) {
  if (!document.getElementById("harmony-plc-drawer-css")) {
    const st = document.createElement("style");
    st.id = "harmony-plc-drawer-css";
    st.textContent = PLC_DRAWER_CSS;
    document.head.appendChild(st);
  }

  const drawer = document.createElement("aside");
  drawer.id = "harmony-plc-drawer";
  drawer.hidden = true;
  document.body.appendChild(drawer);

  let activeTab: "plc" | "roi" = "plc";
  let lastLogJson = "";

  function collapseRightRailForDrawer() {
    const wb = document.getElementById("workbench");
    if (wb && !wb.classList.contains("right-collapsed")) {
      wb.classList.add("right-collapsed");
      document.getElementById("toggle-right-rail")?.classList.add("active");
      window.dispatchEvent(new Event("resize"));
    }
  }

  function syncPlcDrawerBounds() {
    if (drawer.hidden) return;
    const vp = document.getElementById("viewport");
    if (vp?.dataset.mode === "2d") {
      drawer.style.display = "none";
      return;
    }
    drawer.style.display = "flex";
    const rightRail = document.getElementById("context-panel");
    const toolbar = document.querySelector<HTMLElement>(".stage-toolbar");
    const guide = document.getElementById("workflow-guide-strip");
    const remyBar = document.getElementById("remy-stage-bar");

    let rightOffset = 18;
    if (rightRail) {
      const rr = rightRail.getBoundingClientRect();
      if (rr.width > 20 && rr.left < window.innerWidth - 20) {
        rightOffset = Math.max(18, Math.round(window.innerWidth - rr.left + 14));
      }
    }
    let topOffset = 114;
    if (toolbar) {
      const tr = toolbar.getBoundingClientRect();
      if (tr.height > 0) topOffset = Math.max(topOffset, Math.round(tr.bottom + 8));
    }
    if (guide && !guide.hidden) {
      const gr = guide.getBoundingClientRect();
      if (gr.height > 0 && gr.bottom > 40) topOffset = Math.max(topOffset, Math.round(gr.bottom + 8));
    }
    if (remyBar && !remyBar.hidden && remyBar.style.display !== "none") {
      const br = remyBar.getBoundingClientRect();
      if (br.height > 0 && br.bottom > 60) topOffset = Math.max(topOffset, Math.round(br.bottom + 10));
    }
    let bottomLimit = window.innerHeight - 48;
    const twinDock = document.getElementById("twin-stage-dock");
    if (twinDock) {
      const dr = twinDock.getBoundingClientRect();
      const drawerW = Math.min(408, window.innerWidth - 36);
      const drawerRightX = window.innerWidth - rightOffset;
      const drawerLeftX = drawerRightX - drawerW;
      const horizOverlaps = dr.width > 20 && dr.height > 20 && dr.right > drawerLeftX - 10 && dr.left < drawerRightX + 10;
      if (horizOverlaps && dr.top > topOffset + 180) {
        bottomLimit = Math.min(bottomLimit, Math.round(dr.top - 12));
      }
    }
    drawer.style.top = `${topOffset}px`;
    drawer.style.right = `${rightOffset}px`;
    drawer.style.maxHeight = `${Math.max(220, bottomLimit - topOffset)}px`;
  }

  window.addEventListener("resize", syncPlcDrawerBounds);
  window.addEventListener("actiscape:remy-bar-layout", syncPlcDrawerBounds);
  const wbNode = document.getElementById("workbench");
  if (wbNode) {
    new MutationObserver(() => {
      syncPlcDrawerBounds();
      setTimeout(syncPlcDrawerBounds, 90);
    }).observe(wbNode, { attributes: true, attributeFilter: ["class", "style"] });
  }
  const vpNode = document.getElementById("viewport");
  if (vpNode) {
    new MutationObserver(syncPlcDrawerBounds).observe(vpNode, { attributes: true, attributeFilter: ["data-mode"] });
  }
  const attachTwinDockObserver = () => {
    const td = document.getElementById("twin-stage-dock");
    if (!td) return;
    new MutationObserver(() => {
      syncPlcDrawerBounds();
      setTimeout(syncPlcDrawerBounds, 60);
    }).observe(td, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(syncPlcDrawerBounds).observe(td);
    }
  };
  setTimeout(attachTwinDockObserver, 120);

  function getDomainEvents(track: IndustryRoiSpec["key"], plan?: Plan) {
    const sig = `${plan?.name || ""} ${(plan?.source as any)?.templateId || ""}`;
    if (track === "store") {
      return [
        { id: "vip_cinema", title: "VIP 步入 98寸影院体验舱", sub: "60GHz 感知 -> 遮光帘合拢 + Sound X", mode: "cinema" as HarmonySceneMode, alert: false },
        { id: "store_welcome", title: "旗舰展厅迎宾导览声光", sub: "S2 中控屏 -> 4000K 全舱迎宾光效", mode: "welcome" as HarmonySceneMode, alert: false },
        { id: "ideahub_sign", title: "签约室大屏方案协同投屏", sub: "PLC 总线 -> 5000K 专注会审照明", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "store_guard", title: "闭店离场全域节能布防", sub: "全舱雷达守卫 | 待机节电 28%", mode: "away_guard" as HarmonySceneMode, alert: false },
      ];
    }
    if (track === "embodied_edu") {
      return [
        { id: "robot_patrol", title: "具身机器人驶入演练实训区", sub: "60GHz 追踪 -> 5000K 高显色无影照明", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "seminar_cast", title: "多组围合研讨白板投屏", sub: "S2 面板 -> IdeaHub 协同大屏唤醒", mode: "welcome" as HarmonySceneMode, alert: false },
        { id: "demo_theater", title: "科研成果沉浸路演暗场", sub: "PLC 调光 15% + 空间音频扩声", mode: "cinema" as HarmonySceneMode, alert: false },
        { id: "lab_guard", title: "实验室夜间无人安全值守", sub: "算力高柜与全向毫米波静默安防", mode: "away_guard" as HarmonySceneMode, alert: false },
      ];
    }
    if (/茶室|品茗|禅意|书斋|tearoom/i.test(sig)) {
      return [
        { id: "tea_welcome", title: "主客入席东方烹茶雅集", sub: "S2 中控屏 -> 3000K 宣纸暖光 + 古琴雅乐", mode: "welcome" as HarmonySceneMode, alert: false },
        { id: "curio_wash", title: "驻足博古架赏器重点补光", sub: "60GHz 感知 -> 博古格暗藏高显色洗墙光", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "zen_reading", title: "罗汉榻静思阅读竹帘调光", sub: "PLC 总线 -> 电动纱帘柔化日光 + 护眼灯", mode: "cinema" as HarmonySceneMode, alert: false },
        { id: "tea_guard", title: "离席静默恒温恒湿护器", sub: "珍藏茶器木作防潮新风 + 雷达布防", mode: "away_guard" as HarmonySceneMode, alert: false },
      ];
    }
    if (track === "eldercare") {
      return [
        { id: "night_wakeup", title: "夜间 02:15 长辈离床起夜", sub: "60GHz 捕获 -> 2700K 床底柔光渐亮 15%", mode: "night_care" as HarmonySceneMode, alert: false },
        { id: "fall_emergency", title: "卧室/通道异常跌倒告警", sub: "姿态雷达 -> PLC 11ms 上报 S2 与家属端", mode: "night_care" as HarmonySceneMode, alert: true },
        { id: "wardrobe_light", title: "走近高衣柜感应防眩补光", sub: "PLC 照明驱动 -> 3500K 柜前柔和取衣光", mode: "focus" as HarmonySceneMode, alert: false },
        { id: "morning_wake", title: "清晨 07:00 柔和唤醒通风", sub: "电动纱帘缓开 35% + 新风微正压换气", mode: "welcome" as HarmonySceneMode, alert: false },
      ];
    }
    return [
      { id: "home_welcome", title: "推门归家全屋 PLC 迎宾", sub: "4000K 暖白渐亮 + 梦幻帘开启 + 新风预调", mode: "welcome" as HarmonySceneMode, alert: false },
      { id: "home_cinema", title: "客厅 4K 巨幕影院沉浸联动", sub: "电动遮光帘闭合 + 2800K 灯带 + Sound X", mode: "cinema" as HarmonySceneMode, alert: false },
      { id: "night_care_home", title: "深夜起夜毫米波柔光循迹", sub: "60GHz 感知 -> 15% 地脚柔光零摸黑导引", mode: "night_care" as HarmonySceneMode, alert: false },
      { id: "away_guard_home", title: "离家一键全域节能与安防", sub: "全屋灯具待机断电 + 60GHz 雷达布防", mode: "away_guard" as HarmonySceneMode, alert: false },
    ];
  }

  function render() {
    if (drawer.hidden) return;
    const proj = opts.getProject();
    const plan = proj?.plan;
    const track = matchIndustryTrackForPlan(plan);
    const ctrl = (window as any).__actiscapeHarmonyDevices;
    const devs = (ctrl?.getDevices?.() || (plan?.source as any)?.harmonyDevices || []) as any[];
    const radarCnt = Math.max(
      1,
      devs.filter((d) => d.kind === "radar_60g").length ||
        ((plan?.source as any)?.safetyProfile?.radarSensors?.length || 0) ||
        Math.min(6, plan?.rooms?.length || 1),
    );
    const screenCnt = devs.filter((d) => d.kind === "smart_screen_v5").length;
    const s2Cnt = Math.max(1, devs.filter((d) => d.kind === "control_panel_s2").length || 1);
    const soundCnt = Math.max(1, devs.filter((d) => d.kind === "sound_x").length || 1);
    const edgeMountText =
      screenCnt > 0
        ? `挂载 60GHz 雷达×${radarCnt} | 智慧屏×${screenCnt} | Sound X×${soundCnt}`
        : `挂载 60GHz 雷达×${radarCnt} | S2 中控屏×${s2Cnt} | Sound X×${soundCnt}`;
    const compiled = plan ? compileUniversalAuXau(plan) : null;
    const events = getDomainEvents(track, plan);

    if (!lastLogJson && proj) {
      const sampleUnit = compiled?.units?.[0];
      lastLogJson = JSON.stringify(
        {
          bus: "HarmonyOS-PLC-IoT (99.99% Powerline)",
          activeXau: sampleUnit?.xauCode || "XAU-101",
          boundAuCluster: sampleUnit?.au.title || "主空间活动簇",
          chain: sampleUnit?.harmonyDeviceLabel || "60GHz 雷达 -> PLC 主机 -> 2700K 柔光灯带",
          downlinkLatencyMs: 14,
          status: "READY_FOR_ACTUATION",
        },
        null,
        2,
      );
    }

    const orderedRoi = [
      ...INDUSTRY_ROI_CATALOG.filter((r) => r.key === track),
      ...INDUSTRY_ROI_CATALOG.filter((r) => r.key !== track),
    ];

    drawer.innerHTML = `
      <div class="hpd-head">
        <div>
          <small>HUAWEI CLOUD-EDGE-DEVICE SYNERGY</small>
          <strong>华为「端-云-边」软硬联动与行业价值台</strong>
        </div>
        <button type="button" class="hpd-close" id="hpd-close-btn" title="收起面板">×</button>
      </div>
      <div class="hpd-tabs">
        <button type="button" class="hpd-tab ${activeTab === "plc" ? "active" : ""}" data-hpd-tab="plc">⚡ 鸿蒙 PLC 实时软硬闭环</button>
        <button type="button" class="hpd-tab ${activeTab === "roi" ? "active" : ""}" data-hpd-tab="roi">📈 四大行业量化应用价值</button>
      </div>
      <div class="hpd-scroll">
        ${
          activeTab === "plc"
            ? `
          <div class="hpd-topo">
            <div class="hpd-tier">
              <div><b>端侧感知与触达</b><br><span>鸿蒙 6 手机 Remy 3DGS + 智能中控屏 S2</span></div>
              <span style="color:#5eead4;font-weight:700;">在线</span>
            </div>
            <div class="hpd-tier cloud">
              <div><b>云侧空间认知大脑</b><br><span>华为云 AgentArts + 盘古 RAG + ${compiled?.summary.xauCount || 3} 组 XAU</span></div>
              <span style="color:#7dd3fc;font-weight:700;">已验真</span>
            </div>
            <div class="hpd-tier edge">
              <div><b>边侧鸿蒙 PLC 有线主机</b><br><span>${edgeMountText}</span></div>
              <span style="color:#fcd34d;font-weight:700;">14ms 闭环</span>
            </div>
          </div>
          <div style="font-size:11.5px;font-weight:700;color:#cbd5e1;">点击触发 3D 传感器 -> PLC 总线 -> 物理声光演出：</div>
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
          <div style="font-size:11px;color:#94a3b8;display:flex;justify-content:space-between;">
            <span>HarmonyOS PLC 硬件下发指令报文</span>
            <span style="color:#5eead4;">IEEE 1901.1 电力载波</span>
          </div>
          <pre class="hpd-console" id="hpd-console">${lastLogJson}</pre>
          <div class="hpd-actions">
            <button type="button" class="hpd-act-btn" id="hpd-export-json">⬇ 导出鸿蒙 PLC 配置 (.json)</button>
            <button type="button" class="hpd-act-btn sec" id="hpd-open-book">📄 打开全案交付方案书</button>
          </div>
        `
            : `
          ${orderedRoi
            .map(
              (item) => `
            <div class="hpd-roi-card ${item.key === track ? "matched" : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:10.5px;font-weight:800;color:#5eead4;">${item.badge}${item.key === track ? " | 当前场景匹配赛道" : ""}</span>
                <span style="font-size:10px;color:#94a3b8;">买单方：${item.buyer}</span>
              </div>
              <strong style="font-size:13px;color:#ffffff;">${item.title}</strong>
              <div style="font-size:11.2px;color:#cbd5e1;line-height:1.48;"><b>行业痛点：</b>${item.painPoint}</div>
              <div style="font-size:11.2px;color:#99f6e4;line-height:1.48;"><b>华为软硬解法：</b>${item.huaweiSynergy}</div>
              <div class="hpd-roi-kpis">
                ${item.kpis.map((k) => `<div class="hpd-roi-kpi"><strong>${k.value}</strong><span>${k.label}</span></div>`).join("")}
              </div>
            </div>
          `,
            )
            .join("")}
          <div class="hpd-actions">
            <button type="button" class="hpd-act-btn" id="hpd-open-book-roi">📄 在《全案交付方案书 A-06》查看完整商业测算 →</button>
          </div>
        `
        }
      </div>
    `;

    drawer.querySelector("#hpd-close-btn")?.addEventListener("click", () => {
      drawer.hidden = true;
      window.dispatchEvent(new CustomEvent("actiscape:plc-drawer-visibility", { detail: { open: false } }));
    });
    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        activeTab = (b.dataset.hpdTab as "plc" | "roi") || "plc";
        render();
      });
    });
    drawer.querySelectorAll<HTMLButtonElement>("[data-hpd-ev]").forEach((b) => {
      b.addEventListener("click", () => {
        const evId = b.dataset.hpdEv || "";
        const mode = (b.dataset.hpdMode as HarmonySceneMode) || "welcome";
        const isAlert = b.dataset.hpdAlert === "1";
        opts.setHarmonyMode(mode);
        // Trigger 3D glowing PLC signal packet pulse from 60GHz radar -> PLC Host -> actuators!
        (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(isAlert ? "#ef4444" : "#2dd4bf", isAlert);

        const curProj = opts.getProject();
        const comp = curProj?.plan ? compileUniversalAuXau(curProj.plan) : null;
        const matchedUnit = comp?.units?.find((u) => u.harmonyMode === mode) || comp?.units?.[0];
        lastLogJson = JSON.stringify(
          {
            event: evId,
            timestamp: new Date().toISOString(),
            xauContract: matchedUnit?.xauCode || "XAU-101",
            sensorTrigger: isAlert ? "HarmonyOS_60GHz_Radar [FALL_POSTURE_ALERT]" : "HarmonyOS_60GHz_Radar [PRESENCE_DETECTED]",
            plcBusRoute: "Sensor -> HUAWEI_PLC_Host -> S2_Panel & DALI_Drivers",
            actuationMode: mode,
            emergencyNotify: isAlert ? "ACTIVE (S2 Panel + Family HarmonyOS Push)" : "NONE",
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
            ? "🚨 已触发 3D 60GHz 雷达跌倒告警脉冲 -> 鸿蒙 PLC 主机毫秒级联动 S2 中控屏与应急照明！"
            : `⚡ 已沿鸿蒙 PLC 电力线总线下发「${b.textContent?.trim().split("\n")[0] || mode}」软硬闭环指令`,
        );
      });
    });
    drawer.querySelector("#hpd-export-json")?.addEventListener("click", () => {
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
      opts.notifyMessage("已导出可直接用于华为鸿蒙全屋智能主机的 PLC 场景联动配置包 (.json)");
    });
    drawer.querySelector("#hpd-open-book")?.addEventListener("click", () => opts.openProposalBook("A-06"));
    drawer.querySelector("#hpd-open-book-roi")?.addEventListener("click", () => opts.openProposalBook("A-06"));
  }

  return {
    open: (tab: "plc" | "roi" = "plc") => {
      activeTab = tab;
      collapseRightRailForDrawer();
      drawer.hidden = false;
      render();
      syncPlcDrawerBounds();
      setTimeout(syncPlcDrawerBounds, 70);
      window.dispatchEvent(new CustomEvent("actiscape:plc-drawer-visibility", { detail: { open: true } }));
    },
    toggle: (tab: "plc" | "roi" = "plc") => {
      if (!drawer.hidden && activeTab === tab) {
        drawer.hidden = true;
        window.dispatchEvent(new CustomEvent("actiscape:plc-drawer-visibility", { detail: { open: false } }));
      } else {
        activeTab = tab;
        collapseRightRailForDrawer();
        drawer.hidden = false;
        render();
        syncPlcDrawerBounds();
        setTimeout(syncPlcDrawerBounds, 70);
        window.dispatchEvent(new CustomEvent("actiscape:plc-drawer-visibility", { detail: { open: true } }));
      }
    },
    refresh: () => {
      lastLogJson = "";
      if (!drawer.hidden) {
        render();
        syncPlcDrawerBounds();
      }
    },
    close: () => {
      drawer.hidden = true;
      window.dispatchEvent(new CustomEvent("actiscape:plc-drawer-visibility", { detail: { open: false } }));
    },
  };
}
