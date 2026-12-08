import {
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
    schemaVersion: "harmonyos.plc.actiscape.v1.9",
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

const PLC_DRAWER_CSS = `
#harmony-plc-drawer {
  position: absolute;
  top: 66px;
  right: 16px;
  width: min(396px, calc(100% - 32px));
  max-height: calc(100% - 216px);
  z-index: 38;
  background: rgba(250, 249, 245, 0.97);
  backdrop-filter: blur(18px);
  border: 1px solid rgba(24, 24, 27, 0.11);
  border-radius: 14px;
  box-shadow: 0 22px 54px rgba(24, 24, 27, 0.18);
  color: #18181b;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-size: 12px;
}
#harmony-plc-drawer[hidden],
body.is-landing-hero #harmony-plc-drawer,
#viewport[data-mode="2d"] #harmony-plc-drawer {
  display: none !important;
}
.hpd-head {
  padding: 13px 16px;
  background: #f2efe7;
  border-bottom: 1px solid #e3dfd6;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.hpd-head strong {
  font-size: 15px; color: #18181b; display: block; font-weight: 600;
  font-family: var(--font-serif, "ActiScapeSerif", serif);
}
.hpd-head small { font-size: 11px; color: #8c5a3c; font-weight: 500; letter-spacing: 0.04em; display: block; margin-bottom: 2px; }
.hpd-close {
  border: 1px solid #d6d1c6; background: #ffffff;
  color: #3f3f46; width: 28px; height: 28px; border-radius: 7px; cursor: pointer; font-size: 15px;
}
.hpd-close:hover { background: #efece4; color: #18181b; }
.hpd-tabs {
  display: grid; grid-template-columns: 1fr 1fr; padding: 7px 12px; gap: 6px;
  background: #f6f4ee; border-bottom: 1px solid #e6e2d8;
}
.hpd-tab {
  padding: 6px 8px; border-radius: 7px; border: 1px solid #ddd8cd;
  background: #ffffff; color: #3f3f46; font-size: 12px; font-weight: 500; cursor: pointer;
}
.hpd-tab.active {
  background: #18181b; border-color: #18181b; color: #faf9f5; font-weight: 600;
}
.hpd-scroll { padding: 13px 15px 15px; overflow-y: auto; display: flex; flex-direction: column; gap: 11px; }
.hpd-topo {
  border: 1px solid #e3dfd6; border-radius: 10px; padding: 9px 10px;
  background: #ffffff; display: flex; flex-direction: column; gap: 6px;
}
.hpd-tier {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 9px; border-radius: 7px; background: #faf9f5;
  border-left: 2.5px solid #8c5a3c;
}
.hpd-tier.cloud { border-left-color: #3f624d; }
.hpd-tier.edge { border-left-color: #6e4730; }
.hpd-tier b { font-size: 11.5px; color: #18181b; font-weight: 600; }
.hpd-tier span { font-size: 11px; color: #6e6d68; }
.hpd-tier > span { white-space: nowrap; flex-shrink: 0; }
.hpd-events { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.hpd-ev-btn {
  text-align: left; padding: 8px 10px; border-radius: 9px;
  border: 1px solid #ddd8cd; background: #ffffff;
  color: #18181b; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: all 0.14s ease;
}
.hpd-ev-btn:hover, .hpd-ev-btn.active {
  border-color: #8c5a3c; background: #f3ece5; color: #18181b;
}
.hpd-ev-btn small { display: block; font-size: 10.5px; color: #6e6d68; font-weight: 400; margin-top: 3px; line-height: 1.4; }
.hpd-tech-details {
  border: 1px solid #e3dfd6; border-radius: 8px; background: #f5f3ed; padding: 6px 10px;
}
.hpd-tech-details > summary {
  cursor: pointer; font-size: 11px; color: #6e6d68; font-weight: 500; user-select: none;
}
.hpd-console {
  margin: 7px 0 2px;
  background: #faf9f5; border: 1px solid #e3dfd6; border-radius: 6px;
  padding: 8px 10px; font-family: ui-monospace, Consolas, monospace; font-size: 10.5px;
  color: #3f3f46; max-height: 110px; overflow-y: auto; white-space: pre-wrap; line-height: 1.45;
}
.hpd-actions { display: flex; gap: 8px; }
.hpd-act-btn {
  flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #18181b;
  background: #18181b; color: #faf9f5; font-weight: 500; font-size: 11.5px; cursor: pointer;
}
.hpd-act-btn:hover { background: #8c5a3c; border-color: #8c5a3c; }
.hpd-act-btn.sec {
  background: #ffffff; border-color: #d6d1c6; color: #27272a;
}
.hpd-act-btn.sec:hover { background: #efece4; color: #18181b; border-color: #18181b; }
.hpd-roi-card {
  border: 1px solid #e3dfd6; border-radius: 10px; padding: 11px 12px;
  background: #ffffff; display: flex; flex-direction: column; gap: 6px;
}
.hpd-roi-card.matched {
  border-color: #cbbba8; background: #fdfbf7;
}
.hpd-roi-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 4px; }
.hpd-roi-kpi {
  background: #f4f2ec; border: 1px solid #e6e2d8; border-radius: 7px; padding: 6px 6px; text-align: center;
}
.hpd-roi-kpi strong { display: block; font-size: 11.5px; color: #6e4730; font-weight: 600; }
.hpd-roi-kpi span { font-size: 9.5px; color: #6e6d68; }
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
  (document.getElementById("viewport") || document.body).appendChild(drawer);

  let activeTab: "plc" | "roi" = "plc";
  let lastLogJson = "";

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
      { id: "fall_emergency", title: "卫生间跌倒及时提醒", sub: "感应到异常跌倒，立即亮灯并通知家人手机", mode: "night_care" as HarmonySceneMode, alert: true },
      { id: "home_cinema", title: "客厅周末观影暗场", sub: "电动窗帘自动合拢，配合柔和背光与音响", mode: "cinema" as HarmonySceneMode, alert: false },
      { id: "home_welcome", title: "推门回家温暖亮灯", sub: "玄关与客厅暖白灯光渐亮，新风提前换气", mode: "welcome" as HarmonySceneMode, alert: false },
    ];
  }

  function render() {
    if (drawer.hidden) return;
    const proj = opts.getProject();
    const plan = proj?.plan;
    const track = matchIndustryTrackForPlan(plan);
    const ctrl = (window as any).__actiscapeHarmonyDevices;
    const devs = (ctrl?.getDevices?.() || (plan?.source as any)?.harmonyDevices || []) as any[];
    const radarCnt = Math.max(1, devs.filter((d) => d.kind === "radar_60g").length || ((plan?.source as any)?.safetyProfile?.radarSensors?.length ? 1 : 2));
    const screenCnt = devs.filter((d) => d.kind === "smart_screen_v5").length || 1;
    const soundCnt = devs.filter((d) => d.kind === "sound_x").length || 1;
    const compiled = plan ? compileUniversalAuXau(plan) : null;
    const events = getDomainEvents(track);

    if (!lastLogJson && proj) {
      const sampleUnit = compiled?.units?.[0];
      lastLogJson = JSON.stringify(
        {
          bus: "HarmonyOS-PLC-IoT (Powerline)",
          sensor: "HarmonyOS_60GHz_Radar",
          zone: sampleUnit?.au.title || "主生活区",
          chain: sampleUnit?.harmonyDeviceLabel || "顶装感应器 -> 全屋主机 -> 柔和灯带",
          latencyMs: 14,
          status: "READY",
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
          <small>装前空间级预调试 ｜ 端-边-云协同</small>
          <strong>华为智家与康养空间预调试</strong>
        </div>
        <button type="button" class="hpd-close" id="hpd-close-btn" title="收起面板">×</button>
      </div>
      <div class="hpd-tabs">
        <button type="button" class="hpd-tab ${activeTab === "plc" ? "active" : ""}" data-hpd-tab="plc">空间预调试与联动体验</button>
        <button type="button" class="hpd-tab ${activeTab === "roi" ? "active" : ""}" data-hpd-tab="roi">康养与装前省心价值</button>
      </div>
      <div class="hpd-scroll">
        ${
          activeTab === "plc"
            ? `
          <div class="hpd-topo">
            <div class="hpd-tier">
              <div><b>端侧感知与交互</b><br><span>Remy 实景扫描 / 中控屏 S2 / 60GHz AI 辅助康养传感器</span></div>
              <span style="color:#3f624d;font-weight:600;">已就绪</span>
            </div>
            <div class="hpd-tier edge">
              <div><b>边侧稳定主机（14ms 本地联动，断网可用）</b><br><span>华为全屋 PLC 主机 ｜ 康养感应 ×${radarCnt} ｜ 智慧屏 ×${screenCnt} ｜ 音响 ×${soundCnt}</span></div>
              <span style="color:#6e4730;font-weight:600;">零盲区</span>
            </div>
            <div class="hpd-tier cloud">
              <div><b>云侧空间规划与剧本预调试</b><br><span>华为云 AgentArts 已编排 ${compiled?.scriptSteps.length || 4} 步生活剧本与 ${compiled?.summary.xauCount || 3} 个功能区</span></div>
              <span style="color:#3f624d;font-weight:600;">已核对</span>
            </div>
          </div>
          <div style="font-size:11.5px;font-weight:600;color:#3f3f46;">点击下方典型场景（含长辈起夜与卫生间跌倒看护），实时在三维中触发全屋设备联动：</div>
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
            <summary>查看设备联动指令明细（供水电与智能安装师核对）</summary>
            <pre class="hpd-console" id="hpd-console">${lastLogJson}</pre>
          </details>
          <div class="hpd-actions">
            <button type="button" class="hpd-act-btn sec" id="hpd-export-json">导出水电点位清单</button>
            <button type="button" class="hpd-act-btn" id="hpd-open-book">打开设计方案册</button>
          </div>
        `
            : `
          ${orderedRoi
            .map(
              (item) => `
            <div class="hpd-roi-card ${item.key === track ? "matched" : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:10.5px;font-weight:600;color:#8c5a3c;">${item.badge}${item.key === track ? " ｜ 当前空间适用" : ""}</span>
                <span style="font-size:10.5px;color:#78756e;">适用：${item.buyer}</span>
              </div>
              <strong style="font-size:13px;color:#18181b;font-weight:600;">${item.title}</strong>
              <div style="font-size:11.5px;color:#57554f;line-height:1.55;"><b>平时容易踩的坑：</b>${item.painPoint}</div>
              <div style="font-size:11.5px;color:#3f624d;line-height:1.55;"><b>这套方案怎么解决：</b>${item.huaweiSynergy}</div>
              <div class="hpd-roi-kpis">
                ${item.kpis.map((k) => `<div class="hpd-roi-kpi"><strong>${k.value}</strong><span>${k.label}</span></div>`).join("")}
              </div>
            </div>
          `,
            )
            .join("")}
          <div class="hpd-actions">
            <button type="button" class="hpd-act-btn" id="hpd-open-book-roi">在《空间设计方案册》第六章查看完整预算单 →</button>
          </div>
        `
        }
      </div>
    `;

    drawer.querySelector("#hpd-close-btn")?.addEventListener("click", () => {
      drawer.hidden = true;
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
        (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(isAlert ? "#a63a2b" : "#8c5a3c", isAlert);

        const curProj = opts.getProject();
        const comp = curProj?.plan ? compileUniversalAuXau(curProj.plan) : null;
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
            ? "已模拟跌倒感应提醒：房间柔和亮灯并向家人手机发送提醒。"
            : `已切换至「${b.textContent?.trim().split("\n")[0] || mode}」灯光与窗帘场景`,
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
      a.download = `${(cur.plan.name || "actiscape").replace(/\s+/g, "_")}_SmartHome_Config.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      opts.notifyMessage("已导出全屋智能场景安装配置文件 (.json)");
    });
    drawer.querySelector("#hpd-open-book")?.addEventListener("click", () => opts.openProposalBook("A-06"));
    drawer.querySelector("#hpd-open-book-roi")?.addEventListener("click", () => opts.openProposalBook("A-06"));
  }

  const ensureClearRightSpace = () => {
    const wb = document.getElementById("workbench");
    if (wb && !wb.classList.contains("right-collapsed")) {
      wb.classList.add("right-collapsed");
      document.getElementById("toggle-right-rail")?.classList.remove("active");
      window.dispatchEvent(new Event("resize"));
    }
  };
  return {
    open: (tab: "plc" | "roi" = "plc") => {
      activeTab = tab;
      ensureClearRightSpace();
      drawer.hidden = false;
      render();
    },
    toggle: (tab: "plc" | "roi" = "plc") => {
      if (!drawer.hidden && activeTab === tab) {
        drawer.hidden = true;
      } else {
        activeTab = tab;
        ensureClearRightSpace();
        drawer.hidden = false;
        render();
      }
    },
    refresh: () => {
      lastLogJson = "";
      if (!drawer.hidden) render();
    },
    close: () => {
      drawer.hidden = true;
    },
  };
}
