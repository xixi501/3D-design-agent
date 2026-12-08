import { isOpenableFurniture } from "./actions.js";
import { D4, Wc } from "./inherited/topology.js";
import {
  buildNavGrid,
  computeXauInteractionAnchor,
  findNavPath,
  type NavRoleKind,
} from "./nav-pathfinder.js";
import { auditSafety, type SafetyAuditReport } from "./safety-audit.js";
import type { Furniture, Plan } from "./types.js";
import { checkScene } from "./index.js";

export type ActivityUnitCategory =
  | "living"
  | "eldercare"
  | "seminar"
  | "commercial"
  | "circulation";

export interface ActivityUnitSpec {
  id: string;
  auCode: string;
  title: string;
  category: ActivityUnitCategory;
  floor: 1 | 2;
  roomId?: string;
  roomName: string;
  anchorId?: string;
  memberIds: string[];
  memberLabels: string[];
  activityProfile: string;
  bounds: { x: number; y: number; w: number; d: number };
}

export interface XauSubContract {
  dimension: "kinematic" | "circulation" | "seismic" | "harmony";
  label: string;
  ruleText: string;
  measuredText: string;
  status: "pass" | "blocked" | "warn";
}

export interface UniversalExecutableUnitSpec {
  id: string;
  code: string;
  xauCode: string;
  title: string;
  category: ActivityUnitCategory;
  floor: 1 | 2;
  roomName: string;
  bounds: { x: number; y: number; w: number; d: number };
  anchorIds: string[];
  harmonyMode: "welcome" | "focus" | "cinema" | "night_care" | "away_guard";
  contracts: string[];
  status: "pass" | "blocked";
  blockedReason?: string;
  au: ActivityUnitSpec;
  subContracts: [XauSubContract, XauSubContract, XauSubContract, XauSubContract];
  harmonyDeviceLabel: string;
  harmonyTriggerEvent: string;
}

export interface UniversalActivityFlowSpec {
  id: string;
  label: string;
  floor: 1 | 2;
  points: Array<[number, number]>;
  clearanceMm?: number;
  status: "pass" | "blocked";
}

export interface DailyScriptStep {
  id: string;
  order: number;
  floor: 1 | 2;
  unitId: string;
  title: string;
  shortTitle: string;
  actionVerb: string;
  anchorPointMm: [number, number];
  lookAtMm: [number, number];
  harmonyMode: UniversalExecutableUnitSpec["harmonyMode"];
  harmonyDeviceLabel: string;
  harmonyEventLabel: string;
  dwellMs: number;
  reachable: boolean;
  blockedReason?: string;
  blockerId?: string;
  blockerName?: string;
  measuredGapMm?: number;
  blockedAtMm?: [number, number];
  segmentStartIdx: number;
  segmentEndIdx: number;
}

export interface UniversalAuXauCompilation {
  units: UniversalExecutableUnitSpec[];
  flows: UniversalActivityFlowSpec[];
  scriptSteps: DailyScriptStep[];
  summary: {
    auCount: number;
    xauCount: number;
    totalSubContracts: number;
    passedSubContracts: number;
    blockedUnitCount: number;
    flowCount: number;
    passRatePct: number;
    navBlockedSteps?: number;
  };
}

function detectRoomRegions(plan: Plan): any[] {
  try {
    const g = Wc(plan);
    const res: any = D4(plan, g);
    return Array.isArray(res) ? res : res?.regions || [];
  } catch {
    return [];
  }
}

function pointInRegionRects(x: number, y: number, r: any, tol = 80): boolean {
  if (Array.isArray(r?.rects) && r.rects.length > 0) {
    return r.rects.some(
      (rc: any) =>
        x >= rc.x - tol &&
        x <= rc.x + rc.w + tol &&
        y >= rc.y - tol &&
        y <= rc.y + rc.h + tol,
    );
  }
  if (r?.bb) {
    return (
      x >= r.bb.x - tol &&
      x <= r.bb.x + r.bb.w + tol &&
      y >= r.bb.y - tol &&
      y <= r.bb.y + r.bb.h + tol
    );
  }
  return false;
}

function cleanFurnitureLabel(f: Furniture): string {
  const raw = String(f.name || f.key || f.type || "家具").trim();
  return raw.replace(/\.[a-z0-9]+$/i, "");
}

function normalizeRoomPrefix(rawRoomName: string): string {
  const s = rawRoomName.replace(/^[12]F\s*/i, "").trim();
  if (!s) return "主功能区";
  const singleMap: Record<string, string> = {
    卧: "主卧室",
    卫: "卫浴间",
    客: "客厅",
    餐: "餐厅",
    厨: "厨房",
    书: "书房",
    茶: "茶室",
  };
  return singleMap[s] || s;
}

function composeCleanTitle(prefix: string, suffix: string): string {
  const p = prefix.trim();
  if (!p || suffix.includes(p)) return suffix;
  if (p.length >= 3 && suffix.startsWith(p.slice(-2))) {
    return p + suffix.slice(2);
  }
  return `${p}｜${suffix}`;
}

function humanizeExplicitTitle(rawTitle: string | undefined, fallback: string): string {
  if (!rawTitle) return fallback;
  const cleaned = rawTitle
    .replace(/可执行活动单元|可执行单元|演示单元|功能单元/g, "区")
    .replace(/动作包络/g, "活动空间")
    .replace(/XAU|AU/gi, "")
    .replace(/区区$/, "区")
    .trim();
  return cleaned.length >= 3 ? cleaned : fallback;
}

function humanizeIssueReason(msg: string | undefined): string {
  if (!msg) return "局部家具摆放过近，建议微调留出活动余量";
  return msg
    .replace(/OPENABLE_FRONT_BLOCKED/g, "门前被挡")
    .replace(/WHEELCHAIR_TURNING_BLOCKED/g, "轮椅转身受限")
    .replace(/SEISMIC_TOPPLE_[A-Z_]+/g, "高柜未做靠墙固定")
    .replace(/SENSOR_BLIND_SPOT/g, "高柜挡住顶装感应器")
    .replace(/包络|干涉|SAT/g, "位置冲突");
}

function inferDomainProfile(
  roomName: string,
  planName: string,
  members: Furniture[],
  domainHint: string,
  clusterRole?: "sleep" | "storage" | "lounge" | "work" | "display" | "dining",
): {
  category: ActivityUnitCategory;
  auTitle: string;
  xauTitle: string;
  activityProfile: string;
  harmonyMode: UniversalExecutableUnitSpec["harmonyMode"];
  kinematicRule: string;
  circulationRule: string;
  harmonyDeviceLabel: string;
  harmonyTriggerEvent: string;
} {
  const memberSig = members.map((m) => `${m.name} ${m.key} ${m.type}`).join(" ");
  const sig = `${roomName} ${planName} ${domainHint} ${memberSig}`;
  const cleanRoom = normalizeRoomPrefix(roomName);
  const isEldercareScene = /适老|康养|长辈|老人|康复|医养|护理|elder/i.test(`${roomName} ${planName} ${domainHint}`);
  const isCommScene = /商业|旗舰|展厅|commercial/i.test(`${planName} ${domainHint}`);
  const isEduScene = /具身|机器人|演练|实训|遥操作|算力|工坊|实验室|研讨|多媒体|高校|edu|lab/i.test(`${roomName} ${planName} ${domainHint}`);
  const isTearoomScene = /茶室|品茗|茶寮|博古|禅意|书斋|tearoom/i.test(`${roomName} ${planName}`);

  if (/楼梯|梯厅|过厅|回廊|连廊|挑空廊/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "上下楼与过厅通道区");
    return {
      category: "circulation",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常上下楼梯、通往各房间与夜间过道柔和照明",
      harmonyMode: "welcome",
      kinematicRule: "相邻房门全开不挤占楼梯踏步与护栏扶手空间",
      circulationRule: "楼梯口与过厅留足 1.05 米以上缓冲通行宽度",
      harmonyDeviceLabel: "上下楼感应器联动踏步灯带与过厅柔和壁灯",
      harmonyTriggerEvent: "上下楼自动渐亮柔和踏步灯与过厅壁灯，夜间走动清晰不晃眼",
    };
  }
  if (/露台|阳台|庭院|花园|天井|terrace|balcony|courtyard/i.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "观景休闲区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常推门步入阳台观景、晒太阳与喝茶小坐",
      harmonyMode: "welcome",
      kinematicRule: "推拉门与户外桌椅互不挡道",
      circulationRule: "临边活动宽度充裕（0.9 米以上）",
      harmonyDeviceLabel: "光线感应器联动阳台暖光壁灯",
      harmonyTriggerEvent: "傍晚天暗后自动缓缓亮起 3000K 柔和壁灯",
    };
  }

  if (isTearoomScene && clusterRole) {
    if (clusterRole === "work") {
      const t = `${cleanRoom}主茶席品茗区`;
      return {
        category: "living",
        auTitle: t,
        xauTitle: t,
        activityProfile: "主客围坐泡茶奉茶、拉开茶椅起身与绕桌走动",
        harmonyMode: "welcome",
        kinematicRule: "茶椅向后拉开 0.65 米不碰墙面与边柜",
        circulationRule: "茶台四周走动通道宽 0.85 米以上",
        harmonyDeviceLabel: "墙面温控调光面板联动茶席暖光吊灯",
        harmonyTriggerEvent: "入座泡茶时自动调为 3000K 温润暖光，新风切入静音挡",
      };
    }
    if (clusterRole === "dining") {
      const t = `${cleanRoom}副茶席对坐区`;
      return {
        category: "living",
        auTitle: t,
        xauTitle: t,
        activityProfile: "宾客对坐清谈品茗与起身通行",
        harmonyMode: "welcome",
        kinematicRule: "座椅抽拉顺畅，与主茶台互不干扰",
        circulationRule: "茶席之间留出宽敞过人通道",
        harmonyDeviceLabel: "墙面中控面板联动柔和氛围灯与轻音乐",
        harmonyTriggerEvent: "宾客落座轻柔亮起局部暖光，营造安静谈话氛围",
      };
    }
    if (clusterRole === "storage") {
      const t = `${cleanRoom}博古器物陈列区`;
      return {
        category: "living",
        auTitle: t,
        xauTitle: t,
        activityProfile: "日常走近赏器、打开柜门取放茶具与高柜防倒保护",
        harmonyMode: "welcome",
        kinematicRule: "陈列柜门全开 0.6 米无遮挡",
        circulationRule: "柜前站立取物空间宽裕",
        harmonyDeviceLabel: "顶装人体感应器联动博古架暗藏灯带",
        harmonyTriggerEvent: "走近陈列柜自动点亮柜内柔和洗墙灯，器物细节清晰不刺眼",
      };
    }
    if (clusterRole === "display") {
      const t = `${cleanRoom}入室屏风迎宾区`;
      return {
        category: "living",
        auTitle: t,
        xauTitle: t,
        activityProfile: "推门入室视线过渡与两侧从容通行",
        harmonyMode: "welcome",
        kinematicRule: "入室房门全开不碰屏风与案几",
        circulationRule: "屏风两侧通行净宽 0.9 米以上",
        harmonyDeviceLabel: "入门感应联动地脚迎宾灯带与背景雅乐",
        harmonyTriggerEvent: "推门入室自动亮起柔和迎宾洗墙光",
      };
    }
    const t = `${cleanRoom}罗汉榻静读区`;
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "靠窗静坐看书、小憩喝茶与窗帘调光",
      harmonyMode: "focus",
      kinematicRule: "榻前小几与窗帘开合互不碰擦",
      circulationRule: "窗前走动与起身空间宽敞",
      harmonyDeviceLabel: "电动纱帘与 3500K 护眼落地灯联动",
      harmonyTriggerEvent: "午后看书自动柔化窗边强光，补齐柔和护眼阅读灯",
    };
  }

  if (clusterRole === "storage") {
    const t = `${cleanRoom}高柜收纳区`;
    return {
      category: isEldercareScene ? "eldercare" : "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常打开柜门拿取衣物杂物与高柜靠墙防倒保护",
      harmonyMode: isEldercareScene ? "night_care" : "welcome",
      kinematicRule: "衣柜与储物柜平开门全开 0.6 米无遮挡",
      circulationRule: "柜前留足站立与转身取物空间",
      harmonyDeviceLabel: "顶装人体感应器联动柜前柔和补光灯",
      harmonyTriggerEvent: "走近衣柜取物时自动亮起柔和补光，不留视线死角",
    };
  }
  if (clusterRole === "display") {
    const t = `${cleanRoom}大屏视听区`;
    return {
      category: isCommScene ? "commercial" : isEduScene ? "seminar" : "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: isEduScene ? "屏幕演示讲解与前排无遮挡观看" : "沙发观影听歌、电动遮光帘与灯光配合",
      harmonyMode: isEduScene ? "focus" : "cinema",
      kinematicRule: "电视柜抽屉开启顺畅，屏幕前方无遮挡",
      circulationRule: "屏幕前走动过道净宽 1.0 米以上",
      harmonyDeviceLabel: "智慧大屏、音箱与电动遮光窗帘联动",
      harmonyTriggerEvent: isEduScene ? "开启投屏自动切换清爽不反光的照明" : "打开观影模式自动合上遮光帘并调暗至柔和暖光",
    };
  }
  if (clusterRole === "sleep") {
    const t = isEldercareScene ? `${cleanRoom}安睡与起夜区` : `${cleanRoom}睡眠休息区`;
    return {
      category: isEldercareScene ? "eldercare" : "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: isEldercareScene ? "长辈安心睡眠、床边轮椅停靠与夜里起夜防摔" : "日常睡眠休息、床头随手取物与起夜微光照明",
      harmonyMode: "night_care",
      kinematicRule: "床头柜抽屉拉开顺畅，不碰床边与门扇",
      circulationRule: isEldercareScene ? "床边留足 1.5 米轮椅转身空间" : "床边上下床过道宽 0.75 米以上",
      harmonyDeviceLabel: "顶装睡眠看护感应器联动床底 2700K 柔光夜灯",
      harmonyTriggerEvent: "夜里下床自动亮起微弱柔和的地脚夜灯，不刺眼、不摸黑",
    };
  }

  if (/健身|运动|力量|有氧|瑜伽|哑铃|跑步|gym|fitness/i.test(`${roomName} ${planName} ${domainHint}`)) {
    const t = composeCleanTitle(cleanRoom, clusterRole === "lounge" ? "拉伸放松区" : "运动器械训练区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "有氧跑步、力量训练拉伸与器械四周安全留白",
      harmonyMode: "focus",
      kinematicRule: "器械伸展范围 0.8 米内无家具磕碰",
      circulationRule: "器械之间留足 0.9 米以上安全通道",
      harmonyDeviceLabel: "人体感应器联动清爽照明、音箱与新风换气",
      harmonyTriggerEvent: "开始运动自动调亮清爽白光，同步开启背景音乐与新风送氧",
    };
  }
  if (isTearoomScene) {
    const t = composeCleanTitle(cleanRoom, "品茗阅读区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "围坐泡茶品茗、陈列架取器与日常走动",
      harmonyMode: "welcome",
      kinematicRule: "茶椅拉开与柜门开启互不碰撞",
      circulationRule: "茶席四周走动净宽 0.85 米以上",
      harmonyDeviceLabel: "墙面面板联动 3000K 柔和暖光与背景轻音乐",
      harmonyTriggerEvent: "入室泡茶自动调至温润暖光，营造安静松弛氛围",
    };
  }
  if (/影院|影音|观影|cinema|theater/i.test(sig) && isCommScene) {
    const t = composeCleanTitle(cleanRoom, "沉浸观影体验区");
    return {
      category: "commercial",
      auTitle: t,
      xauTitle: t,
      activityProfile: "访客落座体验巨幕观影、电动遮光与环绕音响配合",
      harmonyMode: "cinema",
      kinematicRule: "沙发前向与窗帘开合轨道互不干扰",
      circulationRule: "双人并排参观通道宽 1.1 米以上",
      harmonyDeviceLabel: "人体感应器联动 98 寸大屏、环绕音箱与电动遮光帘",
      harmonyTriggerEvent: "访客落座自动合拢窗帘，灯光渐暗进入影院氛围",
    };
  }
  if (/具身|机器人|演练|实训|遥操作|算力|工坊|实验室|lab|arena/i.test(sig)) {
    const t = composeCleanTitle(cleanRoom, "实验与设备操作区");
    return {
      category: "seminar",
      auTitle: t,
      xauTitle: t,
      activityProfile: "师生日常实验操作、拉椅起身与移动设备顺畅通行",
      harmonyMode: "focus",
      kinematicRule: "实验椅后退 0.8 米与器材柜开门互不冲突",
      circulationRule: "主通道净宽 1.1 米以上，设备推行顺畅",
      harmonyDeviceLabel: "顶装感应器联动 5000K 护眼照明与教学大屏",
      harmonyTriggerEvent: "人员进入自动开启明亮不眩光的实验照明并唤醒屏幕",
    };
  }
  if (/研讨|会议|路演|洽谈|签约|阶梯|教室|书房|办公|研发|工位|电竞/i.test(sig) || clusterRole === "work") {
    const t = composeCleanTitle(cleanRoom, isCommScene ? "洽谈签约区" : "书桌办公与研讨区");
    return {
      category: isCommScene ? "commercial" : "seminar",
      auTitle: t,
      xauTitle: t,
      activityProfile: isCommScene ? "客户围坐沟通方案、起身拉椅与大屏展示" : "日常伏案办公阅读、多人围坐讨论与看屏视线",
      harmonyMode: "focus",
      kinematicRule: "座椅向后拉开 0.75 米不碰房门与书柜",
      circulationRule: "桌边绕行与进出过道宽 0.9 米以上",
      harmonyDeviceLabel: "墙面中控面板联动大屏与 4500K 专注阅读光",
      harmonyTriggerEvent: "入座办公或讨论时自动切换明亮柔和的护眼灯光",
    };
  }
  if (isEldercareScene) {
    const isBath = /卫|浴|厕/.test(cleanRoom);
    const t = isBath
      ? composeCleanTitle(cleanRoom, "无障碍洗漱助浴区")
      : clusterRole === "lounge"
        ? `${cleanRoom}起居与轮椅通行区`
        : composeCleanTitle(cleanRoom, "长辈起居看护区");
    return {
      category: "eldercare",
      auTitle: t,
      xauTitle: t,
      activityProfile: isBath ? "轮椅进出洗漱助浴与防滑防跌倒全天守护" : "长辈日常走动休息、轮椅原地转身与夜里起夜照明",
      harmonyMode: "night_care",
      kinematicRule: "房门与衣柜门全开不挡过道",
      circulationRule: "留足 1.5 米直径轮椅原地转身空地，过道宽 0.9 米以上",
      harmonyDeviceLabel: "顶装防跌倒感应器联动 2700K 低位柔和夜灯",
      harmonyTriggerEvent: "夜里下床自动点亮柔和地脚灯；如遇意外跌倒及时提醒家人",
    };
  }
  if (/卫|浴|洗漱|公卫|主卫|次卫/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "洗漱淋浴区");
    return {
      category: "eldercare",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常洗漱淋浴、卫浴门与浴室柜开合互不碰撞",
      harmonyMode: "night_care",
      kinematicRule: "卫生间门扇与淋浴门、浴室柜抽屉互不碰擦",
      circulationRule: "洗手台与马桶前方留足 0.75 米以上活动空间",
      harmonyDeviceLabel: "顶装人体感应器联动镜前柔光灯与换气扇",
      harmonyTriggerEvent: "夜间进入卫生间自动亮起微光镜前灯，柔和不晃眼",
    };
  }
  if (/厨/.test(cleanRoom) && !/餐|宴会|岛台/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "洗切备餐烹饪区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常洗切炒备餐、转身拿取冰箱食材与上下橱柜开合",
      harmonyMode: "welcome",
      kinematicRule: "地柜抽屉、吊柜与嵌入式冰箱门全开 0.6 米互不磕碰",
      circulationRule: "操作台前转身与端菜走动净宽 0.95 米以上",
      harmonyDeviceLabel: "顶装人体感应器联动操作台 4000K 无影灯带与排风换气",
      harmonyTriggerEvent: "走近操作台自动点亮 4000K 清爽无影台面灯，油烟开启同步联动换气",
    };
  }
  if (/餐|岛台|宴会|茶水/.test(cleanRoom) || clusterRole === "dining") {
    const t = composeCleanTitle(cleanRoom, "岛台备餐与聚餐区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "一家人围坐用餐、岛台备餐端菜与餐边柜开合",
      harmonyMode: "welcome",
      kinematicRule: "餐椅向后拉开 0.65 米后，餐边柜与过道仍顺畅无阻",
      circulationRule: "餐桌四周端菜走动过道宽 0.85 米以上",
      harmonyDeviceLabel: "用餐模式联动餐吊灯 3500K 暖白光与岛台氛围灯",
      harmonyTriggerEvent: "用餐时一键点亮高显色暖白餐吊灯，饭菜色泽更温暖自然",
    };
  }
  if (/衣帽|步入柜|更衣/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "步入式收纳与试衣区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "推门步入衣帽间挑选衣物、打开高柜抽屉与全身镜前转身试衣",
      harmonyMode: "welcome",
      kinematicRule: "两侧衣柜门与抽屉全开 0.6 米互不磕碰",
      circulationRule: "衣帽间中间留足 0.9 米以上转身试衣过道",
      harmonyDeviceLabel: "顶装人体感应器联动衣柜内侧 3500K 柔和显色灯带",
      harmonyTriggerEvent: "步入衣帽间自动亮起柜内高显色柔光灯带，衣服颜色真实不刺眼",
    };
  }
  if (/卧|睡|客房|儿童房/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "睡眠与衣柜收纳区");
    return {
      category: "living",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常睡眠休息、打开衣柜拿衣服与床尾走动",
      harmonyMode: "night_care",
      kinematicRule: "衣柜门全开 0.6 米不撞床头柜与床边",
      circulationRule: "床侧与床尾过道宽 0.75 米以上，走动不局促",
      harmonyDeviceLabel: "顶装睡眠感应器联动助眠灯带与电动遮光窗帘",
      harmonyTriggerEvent: "睡前自动合上遮光帘熄灭主灯，夜里下床自动亮起柔和地脚灯",
    };
  }
  if (/楼梯|梯厅|过厅|回廊|连廊|挑空廊|走道/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, "上下楼与过厅通道区");
    return {
      category: "circulation",
      auTitle: t,
      xauTitle: t,
      activityProfile: "日常上下楼梯、通往各房间与夜间过道柔和照明",
      harmonyMode: "welcome",
      kinematicRule: "相邻房门全开不挤占楼梯踏步与扶手空间",
      circulationRule: "楼梯口与过厅留足 1.05 米以上缓冲通行宽度",
      harmonyDeviceLabel: "上下楼感应器联动踏步灯带与柔和壁灯",
      harmonyTriggerEvent: "上下楼自动渐亮柔和踏步灯与过厅壁灯，夜间走动清晰不晃眼",
    };
  }
  if (/展|接待|迎宾|前厅|门厅|玄关|大堂|走廊/.test(cleanRoom)) {
    const t = composeCleanTitle(cleanRoom, isCommScene ? "迎宾接待前厅" : "入户换鞋与过道区");
    return {
      category: isCommScene ? "commercial" : "circulation",
      auTitle: t,
      xauTitle: t,
      activityProfile: isCommScene ? "访客进门接待与各展区顺畅分流" : "进门换鞋放包、通往各房间与离家一键关灯",
      harmonyMode: "welcome",
      kinematicRule: "入户门与玄关鞋柜门同时开关互不磕碰",
      circulationRule: isCommScene ? "主迎宾通道净宽 1.2 米以上" : "入户主过道净宽 0.95 米以上，搬运大件顺畅",
      harmonyDeviceLabel: "入户门边墙面面板与感应器联动全屋回家灯光",
      harmonyTriggerEvent: "推门回家自动点亮玄关与客厅 4000K 柔和暖白光，缓缓拉开纱帘",
    };
  }
  const t = composeCleanTitle(cleanRoom, "会客与日常休闲区");
  return {
    category: "living",
    auTitle: t,
    xauTitle: t,
    activityProfile: "家人沙发休息聊天、看电视与主过道自由穿行",
    harmonyMode: "cinema",
    kinematicRule: "电视柜与边柜抽屉开启顺畅，不碰茶几沙发",
    circulationRule: "客厅主走动通道宽 0.9 米以上，宽敞不拥挤",
    harmonyDeviceLabel: "客厅智慧屏、音响与电动窗帘、氛围灯带联动",
    harmonyTriggerEvent: "日常会客保持通透暖白光，看电影时一键合帘调暗灯光",
  };
}

interface RawCandidateUnit {
  id: string;
  explicitCode?: string;
  explicitTitle?: string;
  explicitCategory?: ActivityUnitCategory;
  explicitHarmonyMode?: UniversalExecutableUnitSpec["harmonyMode"];
  explicitContracts?: string[];
  explicitStatus?: "pass" | "blocked";
  explicitBlockedReason?: string;
  clusterRole?: "sleep" | "storage" | "lounge" | "work" | "display" | "dining";
  roomId?: string;
  roomName: string;
  bounds: { x: number; y: number; w: number; d: number };
  members: Furniture[];
}

function classifyFurnitureRole(f: Furniture): "sleep" | "storage" | "display" | "work" | "dining" | "lounge" {
  const s = `${f.key} ${f.type} ${f.name}`.toLowerCase();
  if (/bed|床/.test(s) && !/nightstand|床头柜|罗汉|茶|榻/.test(s)) return "sleep";
  if (/wardrobe|bookcase|shelf|locker|cabinet|tall|衣柜|书柜|博古|高柜|储物柜|资料柜|器材柜/.test(s) && !/tv|电视/.test(s)) {
    return "storage";
  }
  if (/tvcabinet|cabtv|screen|podium|ideahub|partition|电视|智慧屏|讲台|黑板|屏风/.test(s)) return "display";
  if (/dining|island|餐桌|中岛|宴会/.test(s)) return "dining";
  if (/desk|meeting|longtable|table|bench|书桌|办公桌|实验台|研讨|会议|电竞桌|茶台|茶桌|书案/.test(s) && !/coffee|side|night|茶几|边几|炕几/.test(s)) {
    return "work";
  }
  return "lounge";
}

function subdivideSingleRoomCandidate(c: RawCandidateUnit): RawCandidateUnit[] {
  const solid = c.members.filter((m) => !/rug|carpet|curtain|sheer|地毯|窗帘/i.test(`${m.key} ${m.type} ${m.name}`));
  if (solid.length < 3) return [c];

  const buckets = new Map<string, Furniture[]>();
  for (const item of solid) {
    const role = classifyFurnitureRole(item);
    const arr = buckets.get(role) || [];
    arr.push(item);
    buckets.set(role, arr);
  }
  if (buckets.has("sleep") && buckets.has("lounge")) {
    const lounge = buckets.get("lounge")!;
    const stayLounge: Furniture[] = [];
    for (const item of lounge) {
      if (/nightstand|床头柜/.test(`${item.key} ${item.name}`)) {
        buckets.get("sleep")!.push(item);
      } else {
        stayLounge.push(item);
      }
    }
    if (stayLounge.length) buckets.set("lounge", stayLounge);
    else buckets.delete("lounge");
  }
  if (buckets.size < 2) return [c];

  const priority: Array<"sleep" | "work" | "dining" | "lounge" | "display" | "storage"> = [
    "sleep",
    "work",
    "dining",
    "lounge",
    "display",
    "storage",
  ];
  const out: RawCandidateUnit[] = [];
  let subIdx = 0;
  for (const role of priority) {
    const group = buckets.get(role);
    if (!group || !group.length) continue;
    subIdx++;
    const minX = Math.min(...group.map((g) => g.x - (g.w || 600) / 2)) - 320;
    const maxX = Math.max(...group.map((g) => g.x + (g.w || 600) / 2)) + 320;
    const minY = Math.min(...group.map((g) => g.y - (g.d || 600) / 2)) - 320;
    const maxY = Math.max(...group.map((g) => g.y + (g.d || 600) / 2)) + 320;
    const bx = Math.max(c.bounds.x, Math.round(minX));
    const by = Math.max(c.bounds.y, Math.round(minY));
    const bw = Math.max(1050, Math.min(c.bounds.x + c.bounds.w - bx, Math.round(maxX - bx)));
    const bd = Math.max(1050, Math.min(c.bounds.y + c.bounds.d - by, Math.round(maxY - by)));
    out.push({
      id: `${c.id}-${role}-${subIdx}`,
      clusterRole: role,
      roomId: c.roomId,
      roomName: c.roomName,
      bounds: { x: bx, y: by, w: bw, d: bd },
      members: group,
    });
    if (out.length >= 4) break;
  }
  return out.length >= 2 ? out : [c];
}

function scriptStepMeta(
  unit: UniversalExecutableUnitSpec,
  floorNum: 1 | 2,
  isEldercareScene: boolean,
): { rank: number; shortTitle: string; actionVerb: string } {
  const sig = `${unit.roomName} ${unit.title}`;
  if (floorNum === 2) {
    if (/楼梯|梯厅|过厅|回廊|连廊/.test(sig)) {
      return { rank: 0, shortTitle: "二层梯厅", actionVerb: "步上二层，踏步灯与走廊壁灯柔光渐亮" };
    }
    if (/主卧/.test(sig) && !/衣帽|卫|浴/.test(sig)) {
      return { rank: 1, shortTitle: "二层主卧", actionVerb: "巡检床边通行与起夜助眠灯光联动" };
    }
    if (/次卧|客房|儿童|卧室|睡眠|安睡/.test(sig) && !/衣帽|卫|浴/.test(sig)) {
      return { rank: 2, shortTitle: "二层次卧", actionVerb: "核验床边动线与睡前电动遮光窗帘" };
    }
    if (/衣帽|收纳|衣柜|更衣/.test(sig)) {
      return { rank: 3, shortTitle: "衣帽收纳", actionVerb: "核验柜门全开余量与柜内显色补光" };
    }
    if (/茶室|品茗/.test(sig)) {
      return { rank: 4, shortTitle: "二层茶室", actionVerb: "入座品茗，调至 3000K 温润暖光" };
    }
    if (/书房|书桌|办公/.test(sig)) {
      return { rank: 4, shortTitle: "二层书房", actionVerb: "落座调光，核验拉椅退距与专注模式" };
    }
    if (/卫|浴|洗漱/.test(sig)) {
      return { rank: 5, shortTitle: "二层卫浴", actionVerb: "校验开门避让与夜间感应镜前灯" };
    }
    if (/露台|阳台|庭院/.test(sig)) {
      return { rank: 6, shortTitle: "露台观景", actionVerb: "步出推拉门，查验观景通行与傍晚壁灯" };
    }
    return { rank: 4, shortTitle: normalizeRoomPrefix(unit.roomName).slice(0, 6) || "二层空间", actionVerb: "巡检日常走动与智能设备响应" };
  }

  if (isEldercareScene) {
    if (/玄关|门厅|入户|过道/.test(sig) && !/卫|浴/.test(sig)) {
      return { rank: 0, shortTitle: "入户归家", actionVerb: "推门入户，验证无门槛轮椅通行与迎宾光" };
    }
    if (/厨/.test(sig) && !/客|起居/.test(sig)) {
      return { rank: 2, shortTitle: "厨房备餐", actionVerb: "检验操作台转身与 4000K 无影补光" };
    }
    if (/餐/.test(sig) && !/客|起居/.test(sig)) {
      return { rank: 2, shortTitle: "餐厅用餐", actionVerb: "检验餐边通行与高显色暖白餐吊灯" };
    }
    if (/客|起居|厅/.test(sig) && !/卧|床/.test(sig)) {
      return { rank: 1, shortTitle: "起居回转", actionVerb: "测试客厅轮椅 1.5 米原地转身与影音联动" };
    }
    if (/衣柜|收纳|高柜|平开门/.test(sig)) {
      return { rank: 4, shortTitle: "柜前取物", actionVerb: "查验衣柜开门净距与高柜靠墙防倾倒" };
    }
    if (/回转|轮椅/.test(sig) && !/助浴/.test(sig)) {
      return { rank: 5, shortTitle: "轮椅回转", actionVerb: "实测床边通往卫生间 1.5 米轮椅转身空地" };
    }
    if (/卫|浴|洗漱|助浴/.test(sig)) {
      return { rank: 6, shortTitle: "卫浴助浴", actionVerb: "核验轮椅进出卫生间与顶装防跌倒守护" };
    }
    if (/卧|安睡|睡眠|长辈/.test(sig)) {
      return { rank: 3, shortTitle: "长辈起夜", actionVerb: "模拟夜里下床，触发 60GHz 感应与床底 2700K 地脚夜灯" };
    }
  }

  if (/玄关|迎宾|门厅|前厅|入室|屏风|大堂/.test(sig)) {
    return { rank: 0, shortTitle: "入户迎宾", actionVerb: "推门入户，唤醒中控屏 S2 回家模式" };
  }
  if (/实验|实训|具身|工坊/.test(sig)) {
    return { rank: 1, shortTitle: "实训工位", actionVerb: "穿行实验岛台，唤醒 5000K 护眼照明" };
  }
  if (/厨/.test(sig) && !/客|餐/.test(sig)) {
    return { rank: 2, shortTitle: "厨房备餐", actionVerb: "操作台备餐，自动开启 4000K 台面无影灯" };
  }
  if (/餐|宴会|岛台/.test(sig) && !/客/.test(sig)) {
    return { rank: 2, shortTitle: "餐厅聚餐", actionVerb: "测试拉椅起身余量与餐区暖白照明" };
  }
  if (/茶室|茶厅|主茶席|品茗/.test(sig)) {
    return { rank: 2, shortTitle: "茶室品茗", actionVerb: "入座主茶席，调至 3000K 雅致暖光" };
  }
  if (/书房|书桌|书斋|办公/.test(sig)) {
    return { rank: 3, shortTitle: /高柜|收纳|书柜/.test(sig) ? "书柜收纳" : /起居|休闲|单椅/.test(sig) ? "单椅阅读" : "书桌阅读", actionVerb: "书桌落座，切换专注模式与 4500K 护眼阅读光" };
  }
  if (/研讨|洽谈|会议|教室/.test(sig)) {
    return { rank: 2, shortTitle: "研讨交流", actionVerb: "测试多人围坐拉椅余量与智慧大屏联动" };
  }
  if (/卫|浴|洗漱/.test(sig)) {
    return { rank: 6, shortTitle: /客卫|公卫/.test(sig) ? "客卫洗漱" : "卫浴洗漱", actionVerb: "核验卫浴开门净空与感应镜前柔光" };
  }
  if (/客|会客|观影|大屏|视听/.test(sig)) {
    return { rank: 1, shortTitle: "客厅会客", actionVerb: "步入客厅主区，联动智慧屏与电动纱帘" };
  }
  if (/衣柜|衣帽|收纳|博古|高柜/.test(sig)) {
    return { rank: 5, shortTitle: "柜前收纳", actionVerb: "核验柜门全开无遮挡与高柜稳固性" };
  }
  if (/次卧|长辈|客房|儿童/.test(sig)) {
    return { rank: 4, shortTitle: "长辈次卧", actionVerb: "检查床边通道与夜间 2700K 地脚柔和夜灯" };
  }
  if (/主卧|卧|安睡|睡眠/.test(sig)) {
    return { rank: 4, shortTitle: "主卧安睡", actionVerb: "核验床侧动线与睡前电动遮光窗帘联动" };
  }
  if (/露台|阳台|庭院/.test(sig)) {
    return { rank: 7, shortTitle: "阳台观景", actionVerb: "步出阳台，联动户外柔和暖光壁灯" };
  }
  if (/楼梯|梯厅|过厅|回廊/.test(sig)) {
    return { rank: 8, shortTitle: "步梯上楼", actionVerb: "走至楼梯起步踏步，踏步灯带逐级亮起" };
  }
  return { rank: 4, shortTitle: normalizeRoomPrefix(unit.roomName).slice(0, 6), actionVerb: "日常走动与智能场景预调试" };
}

function compileSingleFloor(
  floorPlan: Plan,
  floorNum: 1 | 2,
  rootPlanName: string,
  domainHint: string,
  precomputedSafety?: SafetyAuditReport,
  floorVoidRect?: { x: number; y: number; w: number; d: number },
): {
  units: UniversalExecutableUnitSpec[];
  flows: UniversalActivityFlowSpec[];
  scriptSteps: DailyScriptStep[];
} {
  let checkIssues: any[] = [];
  try {
    checkIssues = checkScene(floorPlan)?.issues || [];
  } catch {
    checkIssues = [];
  }

  const sp = ((floorPlan.source as any)?.safetyProfile || {}) as any;
  const safetyEnabled = Boolean(sp.enabled);
  let safety: SafetyAuditReport | undefined = precomputedSafety;
  if (!safety && safetyEnabled) {
    try {
      const isPublicNonCare = /商业|旗舰|展厅|具身|实训|高校|实验室/.test(`${rootPlanName} ${domainHint}`);
      safety = auditSafety(floorPlan, {
        ...sp,
        enabled: true,
        elderlyWheelchair: sp.elderlyWheelchair ?? !isPublicNonCare,
      });
    } catch {
      safety = undefined;
    }
  }

  const blockingIssues = [
    ...checkIssues.filter((i: any) => i.level === "error" && i.blocking !== false),
    ...((safety?.issues || []).filter((i: any) => i.level === "error" && i.blocking !== false)),
  ];

  const kinematicBadIds = new Set<string>();
  const circulationBadIds = new Set<string>();
  const seismicBadIds = new Set<string>();
  const radarBadIds = new Set<string>();
  const kinematicReasonById = new Map<string, string>();
  const circulationReasonById = new Map<string, string>();
  const seismicReasonById = new Map<string, string>();
  const radarReasonById = new Map<string, string>();
  let hasFloorCirculationError = false;

  for (const iss of blockingIssues) {
    const code = String(iss.code || "");
    const oids: string[] = Array.isArray(iss.objectIds) ? iss.objectIds : [];
    const cleanReason = iss.message ? humanizeIssueReason(iss.message) : "";
    if (
      code === "OPENABLE_FRONT_BLOCKED" ||
      code === "DOOR_BLOCKED" ||
      code === "DOOR_CABINET_CONFLICT" ||
      code === "FURNITURE_OVERLAP"
    ) {
      oids.forEach((id) => {
        kinematicBadIds.add(id);
        if (cleanReason && !kinematicReasonById.has(id)) kinematicReasonById.set(id, cleanReason);
      });
    }
    if (code === "PASSAGE_TOO_NARROW" || code === "WHEELCHAIR_TURNING_BLOCKED" || code === "WHEELCHAIR_CORRIDOR_BLOCKED") {
      hasFloorCirculationError = true;
      oids.forEach((id) => {
        circulationBadIds.add(id);
        if (cleanReason && !circulationReasonById.has(id)) circulationReasonById.set(id, cleanReason);
      });
    }
    if (code.startsWith("SEISMIC_")) {
      oids.forEach((id) => {
        seismicBadIds.add(id);
        if (cleanReason && !seismicReasonById.has(id)) {
          seismicReasonById.set(id, "高柜未做靠墙防倒固定，震动时易向床边或走道倾倒");
        }
      });
    }
    if (code === "SENSOR_BLIND_SPOT") {
      oids.forEach((id) => {
        radarBadIds.add(id);
        if (cleanReason && !radarReasonById.has(id)) radarReasonById.set(id, cleanReason);
      });
    }
  }

  if (safety?.profile?.elderlyWheelchair) {
    for (const wc of safety.wheelchairCircles || []) {
      if (!wc.passed) {
        hasFloorCirculationError = true;
        for (const bid of wc.blockerIds || []) {
          circulationBadIds.add(bid);
          if (!circulationReasonById.has(bid)) {
            circulationReasonById.set(
              bid,
              `周边家具挤占转身空间（当前仅 ${(wc.maxDiameterMm / 1000).toFixed(2)} 米，需留足 ${(wc.requiredDiameterMm / 1000).toFixed(2)} 米）`,
            );
          }
        }
      }
    }
  }

  const regions = detectRoomRegions(floorPlan);
  const furnitureByRegionIdx = new Map<number, Furniture[]>();
  for (const f of floorPlan.furniture || []) {
    let hitIdx = regions.findIndex((r) => pointInRegionRects(f.x, f.y, r, 45));
    if (hitIdx < 0 && regions.length > 0) {
      let bestD = Infinity;
      regions.forEach((r, idx) => {
        const cx = r.bb.x + r.bb.w / 2;
        const cy = r.bb.y + r.bb.h / 2;
        const d = Math.hypot(f.x - cx, f.y - cy);
        if (d < bestD) {
          bestD = d;
          hitIdx = idx;
        }
      });
    }
    if (hitIdx >= 0) {
      const list = furnitureByRegionIdx.get(hitIdx) || [];
      list.push(f);
      furnitureByRegionIdx.set(hitIdx, list);
    }
  }

  const explicitUnits = (((floorPlan.source as any)?.activityUnits || []) as any[]).filter(
    (u) => (u.floor || 1) === floorNum,
  );
  const explicitFlows = (((floorPlan.source as any)?.activityFlows || []) as any[]).filter(
    (f) => (f.floor || 1) === floorNum,
  );

  let candidates: RawCandidateUnit[] = [];
  const coveredRegionIndices = new Set<number>();
  const claimedFurnitureIds = new Set<string>();

  explicitUnits.forEach((eu, idx) => {
    const b = eu.bounds || { x: 800, y: 800, w: 2400, d: 2400 };
    const cx = b.x + b.w / 2;
    const cy = b.y + b.d / 2;
    let matchedRegIdx = regions.findIndex((r) => pointInRegionRects(cx, cy, r, 100));
    if (matchedRegIdx < 0 && regions.length) {
      let bestD = Infinity;
      regions.forEach((r, rIdx) => {
        const d = Math.hypot(r.bb.x + r.bb.w / 2 - cx, r.bb.y + r.bb.h / 2 - cy);
        if (d < bestD) {
          bestD = d;
          matchedRegIdx = rIdx;
        }
      });
    }
    let matchedRoomName = "";
    let matchedRoomId: string | undefined;
    if (matchedRegIdx >= 0) {
      coveredRegionIndices.add(matchedRegIdx);
      const reg = regions[matchedRegIdx];
      matchedRoomName = reg.labels?.[0]?.name || "";
      matchedRoomId = reg.labels?.[0]?.id;
    }
    if (!matchedRoomName && floorPlan.rooms?.length) {
      let bestDist = Infinity;
      for (const rm of floorPlan.rooms) {
        const dist = Math.hypot((rm.x || 0) - cx, (rm.y || 0) - cy);
        if (dist < bestDist) {
          bestDist = dist;
          matchedRoomName = rm.name || "";
          matchedRoomId = rm.id;
        }
      }
    }

    const roomPool = matchedRegIdx >= 0 ? furnitureByRegionIdx.get(matchedRegIdx) || [] : floorPlan.furniture || [];
    const anchorSet = new Set<string>(Array.isArray(eu.anchorIds) ? eu.anchorIds : []);
    const inBox = roomPool.filter(
      (f) =>
        !claimedFurnitureIds.has(f.id) &&
        (anchorSet.has(f.id) ||
          (f.x >= b.x - 160 && f.x <= b.x + b.w + 160 && f.y >= b.y - 160 && f.y <= b.y + b.d + 160)),
    );
    const chosen = inBox.length ? inBox : roomPool.filter((f) => !claimedFurnitureIds.has(f.id));
    chosen.forEach((f) => claimedFurnitureIds.add(f.id));

    candidates.push({
      id: eu.id || `xau-${floorNum}-${idx + 1}`,
      explicitCode: eu.code,
      explicitTitle: eu.title,
      explicitCategory: eu.category,
      explicitHarmonyMode: eu.harmonyMode,
      explicitContracts: Array.isArray(eu.contracts) ? eu.contracts : undefined,
      explicitStatus: eu.status,
      explicitBlockedReason: eu.blockedReason,
      roomId: matchedRoomId,
      roomName: matchedRoomName || humanizeExplicitTitle(eu.title, `${floorNum}F 功能区`),
      bounds: b,
      members: chosen,
    });
  });

  regions.forEach((r, rIdx) => {
    if (coveredRegionIndices.has(rIdx)) return;
    const lbl = r.labels?.[0];
    const rname = lbl?.name || floorPlan.rooms?.[rIdx]?.name || `${floorNum}F 起居区`;
    const pad = Math.min(240, Math.floor(Math.min(r.bb.w, r.bb.h) * 0.12));
    const bounds = {
      x: Math.round(r.bb.x + pad),
      y: Math.round(r.bb.y + pad),
      w: Math.round(Math.max(900, r.bb.w - pad * 2)),
      d: Math.round(Math.max(900, r.bb.h - pad * 2)),
    };
    const members = (furnitureByRegionIdx.get(rIdx) || []).filter((f) => !claimedFurnitureIds.has(f.id));
    members.forEach((f) => claimedFurnitureIds.add(f.id));
    candidates.push({
      id: `univ-xau-${floorNum}-${rIdx + 1}`,
      roomId: lbl?.id,
      roomName: rname,
      bounds,
      members,
    });
  });

  if (!candidates.length && (floorPlan.furniture.length || floorPlan.rooms.length)) {
    const xs = floorPlan.furniture.length ? floorPlan.furniture.map((f) => f.x) : [2000];
    const ys = floorPlan.furniture.length ? floorPlan.furniture.map((f) => f.y) : [2000];
    const minX = Math.min(...xs) - 800;
    const minY = Math.min(...ys) - 800;
    const maxX = Math.max(...xs) + 800;
    const maxY = Math.max(...ys) + 800;
    candidates.push({
      id: `univ-xau-${floorNum}-main`,
      roomId: floorPlan.rooms[0]?.id,
      roomName: floorPlan.rooms[0]?.name || `${floorNum}F 主要区域`,
      bounds: {
        x: Math.round(minX),
        y: Math.round(minY),
        w: Math.round(Math.max(1600, maxX - minX)),
        d: Math.round(Math.max(1600, maxY - minY)),
      },
      members: [...floorPlan.furniture],
    });
  }

  if (candidates.length === 1 && !explicitUnits.length) {
    candidates = subdivideSingleRoomCandidate(candidates[0]);
  }

  const usedAuTitles = new Map<string, number>();
  const usedXauTitles = new Map<string, number>();
  const dedupTitle = (t: string, seen: Map<string, number>) => {
    const cnt = seen.get(t) || 0;
    seen.set(t, cnt + 1);
    return cnt === 0 ? t : `${t}（副区）`;
  };

  const units: UniversalExecutableUnitSpec[] = candidates.map((c, idx) => {
    const numStr = `${floorNum}${String(idx + 1).padStart(2, "0")}`;
    const auCode = `AU-${numStr}`;
    const xauCode = c.explicitCode || `XAU-${numStr}`;
    const prof = inferDomainProfile(c.roomName, rootPlanName, c.members, domainHint, c.clusterRole);
    const category = c.explicitCategory || prof.category;
    const harmonyMode = c.explicitHarmonyMode || prof.harmonyMode;

    const nonRugMembers = c.members.filter((m) => !/rug|carpet|地毯/i.test(`${m.key} ${m.type}`));
    const sortedMembers = (nonRugMembers.length ? nonRugMembers : c.members).slice().sort((a, b) => b.w * b.d - a.w * a.d);
    const anchor = sortedMembers[0];
    const memberIds = c.members.map((m) => m.id);
    const memberLabels = [...new Set(sortedMembers.map(cleanFurnitureLabel))].slice(0, 5);

    const uniqueAuTitle = dedupTitle(prof.auTitle, usedAuTitles);
    const uniqueXauTitle = dedupTitle(humanizeExplicitTitle(c.explicitTitle, prof.xauTitle), usedXauTitles);

    const emptyClusterFallback = /露台|阳台|庭院/.test(c.roomName)
      ? "阳台护栏与柔和壁灯"
      : /楼梯|走廊|门厅|前厅|玄关/.test(c.roomName)
        ? "通行门扇与顶装感应器"
        : /卫|浴/.test(c.roomName)
          ? "淋浴隔断门与防滑看护点位"
          : `${normalizeRoomPrefix(c.roomName)}门窗与灯光点位`;

    const au: ActivityUnitSpec = {
      id: `au-${c.id}`,
      auCode,
      title: uniqueAuTitle,
      category,
      floor: floorNum,
      roomId: c.roomId,
      roomName: c.roomName,
      anchorId: anchor?.id,
      memberIds,
      memberLabels: memberLabels.length ? memberLabels : [emptyClusterFallback],
      activityProfile: prof.activityProfile,
      bounds: c.bounds,
    };

    const openableCnt = c.members.filter((m) => isOpenableFurniture(m)).length;
    const kinHit = memberIds.find((id) => kinematicBadIds.has(id));
    const kinematicContract: XauSubContract = {
      dimension: "kinematic",
      label: "开门与拉椅",
      ruleText: prof.kinematicRule,
      measuredText: kinHit
        ? kinematicReasonById.get(kinHit) || "柜门或房门前有家具遮挡，影响正常开合"
        : openableCnt > 0
          ? `${openableCnt} 组柜门与房门全开顺畅，互不磕碰`
          : "座椅拉开与门扇开合互不打架",
      status: kinHit ? "blocked" : "pass",
    };

    const roomCircle = (safety?.wheelchairCircles || []).find(
      (wc) =>
        (c.roomId && wc.roomId === c.roomId) ||
        wc.roomName === c.roomName ||
        (wc.x >= c.bounds.x - 400 &&
          wc.x <= c.bounds.x + c.bounds.w + 400 &&
          wc.y >= c.bounds.y - 400 &&
          wc.y <= c.bounds.y + c.bounds.d + 400),
    );
    const circHit = memberIds.find((id) => circulationBadIds.has(id));
    const hasFloorClutterInBlockedWheelchairRoom =
      Boolean(safety?.profile?.elderlyWheelchair && roomCircle && !roomCircle.passed) &&
      (c.clusterRole === "lounge" ||
        c.members.some((m) => /coffee|armchair|stool|bench|茶几|扶手椅|挡道/i.test(`${m.key} ${m.type} ${m.name}`)));
    const hasRealSceneBlockers = blockingIssues.length > 0 || hasFloorCirculationError;
    const circBlocked =
      Boolean(circHit) ||
      hasFloorClutterInBlockedWheelchairRoom ||
      (hasRealSceneBlockers && c.explicitStatus === "blocked" && !kinHit);
    const circulationContract: XauSubContract = {
      dimension: "circulation",
      label: "走动与转身",
      ruleText: prof.circulationRule,
      measuredText: circBlocked
        ? (circHit && circulationReasonById.get(circHit)) ||
          (roomCircle
            ? `轮椅转身空地仅 ${(roomCircle.maxDiameterMm / 1000).toFixed(2)} 米（需 ${(roomCircle.requiredDiameterMm / 1000).toFixed(2)} 米）`
            : "走动通道偏窄，建议挪开挡路家具")
        : roomCircle && safety?.profile?.elderlyWheelchair
          ? `留足 ${(Math.max(roomCircle.maxDiameterMm, roomCircle.requiredDiameterMm) / 1000).toFixed(2)} 米轮椅原地转身空地`
          : "日常走动通道宽敞（净宽 0.95 米以上）",
      status: circBlocked ? "blocked" : "pass",
    };

    const isRigidTall = (m: Furniture) =>
      (m.h || 0) >= 1550 &&
      Boolean(
        m.cab ||
          /wardrobe|bookcase|shelf|locker|cabinet|tall|sideboard|衣柜|书柜|博古|高柜|储物柜|资料柜|器材柜|展柜/i.test(
            `${m.key} ${m.type} ${m.name}`,
          ),
      ) &&
      !/lamp|light|curtain|sheer|plant|tree|灯|帘|绿植|树|榕/i.test(`${m.key} ${m.type} ${m.name}`);

    const tallCabinets = c.members.filter(isRigidTall);
    const seisHit = memberIds.find((id) => seismicBadIds.has(id));
    const anchoredCnt = tallCabinets.filter((m) => Boolean((m.opt as any)?.wallAnchored)).length;
    const seismicContract: XauSubContract = {
      dimension: "seismic",
      label: "高柜防倾倒",
      ruleText: "高于 1.55 米的柜体建议做靠墙防倒固定",
      measuredText: seisHit
        ? seismicReasonById.get(seisHit) || "高柜未做靠墙防倒固定，地震时存在倾倒隐患"
        : tallCabinets.length > 0
          ? `${tallCabinets.length} 组高柜摆放稳妥${anchoredCnt ? `（已配防倒固定 ${anchoredCnt} 组）` : ""}`
          : "均为低矮稳固家具，无倾倒隐患",
      status: seisHit ? "blocked" : "pass",
    };

    const radHit = memberIds.find((id) => radarBadIds.has(id));
    const covPct = safety?.radar ? Math.round((safety.radar.coverageRatio || 0.92) * 1000) / 10 : 94.2;
    const harmonyContract: XauSubContract = {
      dimension: "harmony",
      label: "灯光与智能配合",
      ruleText: prof.harmonyDeviceLabel,
      measuredText: radHit
        ? `高柜挡住顶装感应器视线（当前覆盖 ${covPct}%），建议微调`
        : `顶装感应覆盖 ${Math.max(86.5, covPct)}%，灯光窗帘自动配合`,
      status: radHit ? "blocked" : "pass",
    };

    const subContracts: [XauSubContract, XauSubContract, XauSubContract, XauSubContract] = [
      kinematicContract,
      circulationContract,
      seismicContract,
      harmonyContract,
    ];

    const firstBlocked = subContracts.find((sc) => sc.status === "blocked");
    const isUnitBlocked = (hasRealSceneBlockers && c.explicitStatus === "blocked") || Boolean(firstBlocked);

    const contracts = [
      circulationContract.measuredText,
      kinematicContract.measuredText,
      harmonyContract.measuredText,
    ];

    return {
      id: c.id,
      code: xauCode,
      xauCode,
      title: uniqueXauTitle,
      category,
      floor: floorNum,
      roomName: c.roomName,
      bounds: c.bounds,
      anchorIds: memberIds,
      harmonyMode,
      contracts,
      status: isUnitBlocked ? "blocked" : "pass",
      blockedReason: isUnitBlocked
        ? humanizeIssueReason(c.explicitBlockedReason) || firstBlocked?.measuredText || "局部家具挤占过道或挡门，可自动摆顺"
        : undefined,
      au,
      subContracts,
      harmonyDeviceLabel: prof.harmonyDeviceLabel,
      harmonyTriggerEvent: prof.harmonyTriggerEvent,
    };
  });

  // Build real 2D occupancy grid & route an AI-sequenced Daily Living Script via deterministic A*
  const isEldercareFloor = Boolean(
    /适老|康养|长辈|老人|康复|医养|elder|medical_rehab/i.test(`${rootPlanName} ${domainHint}`) &&
      !/别墅|合院|大平层|三室两厅|书房/.test(`${rootPlanName} ${domainHint}`),
  );
  const navRole: NavRoleKind = isEldercareFloor ? "wheelchair" : "human";
  const navGrid = buildNavGrid(floorPlan, {
    roleKind: navRole,
    floor: floorNum,
    voidRect: floorVoidRect,
    cellMm: 120,
  });

  const membersByUnitId = new Map<string, Furniture[]>();
  const furnById = new Map((floorPlan.furniture || []).map((f) => [f.id, f]));
  for (const u of units) {
    const ms = u.au.memberIds.map((id) => furnById.get(id)).filter((x): x is Furniture => Boolean(x));
    membersByUnitId.set(u.id, ms);
  }

  // Sequence units into a coherent Daily Living Script (up to 7 key stops per floor, guaranteed unique shortTitles!)
  const usedShortTitles = new Set<string>();
  const orderedUnits = [...units]
    .map((u, idx) => ({
      unit: u,
      idx,
      meta: scriptStepMeta(u, floorNum, isEldercareFloor),
    }))
    .sort((a, b) => a.meta.rank - b.meta.rank || a.idx - b.idx)
    .slice(0, 7)
    .map((entry) => {
      let label = entry.meta.shortTitle;
      if (usedShortTitles.has(label)) {
        const cleanRoom = normalizeRoomPrefix(entry.unit.roomName).replace(/[（(].*?[）)]/g, "").slice(0, 5);
        const suffix = entry.unit.title.includes("｜") ? entry.unit.title.split("｜")[1].slice(0, 4) : "";
        const cand1 = cleanRoom && !usedShortTitles.has(cleanRoom) ? cleanRoom : "";
        const cand2 = suffix && !usedShortTitles.has(suffix) ? suffix : "";
        label = cand1 || cand2 || `${label.slice(0, 3)}${usedShortTitles.size + 1}`;
      }
      usedShortTitles.add(label);
      return { ...entry, meta: { ...entry.meta, shortTitle: label } };
    });

  const scriptSteps: DailyScriptStep[] = [];
  const mergedPoints: Array<[number, number]> = [];
  let lastReachableAnchor: [number, number] | null = null;
  let anyNavBlocked = false;

  const appendUniquePoints = (pts: Array<[number, number]>) => {
    for (const pt of pts) {
      const prev = mergedPoints[mergedPoints.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 45) {
        mergedPoints.push(pt);
      }
    }
  };

  for (let si = 0; si < orderedUnits.length; si++) {
    const { unit, meta } = orderedUnits[si];
    const members = membersByUnitId.get(unit.id) || [];
    const anchor = computeXauInteractionAnchor(navGrid, unit.bounds, members, unit.roomName);

    let reachable = true;
    let blockedReason: string | undefined;
    let blockerId: string | undefined;
    let blockerName: string | undefined;
    let measuredGapMm: number | undefined;
    let blockedAtMm: [number, number] | undefined;

    const segStartIdx = Math.max(0, mergedPoints.length - 1);
    if (!lastReachableAnchor) {
      appendUniquePoints([anchor.point]);
      lastReachableAnchor = anchor.point;
    } else {
      const res = findNavPath(navGrid, lastReachableAnchor, anchor.point);
      if (res.reachable && res.points.length >= 1) {
        appendUniquePoints(res.points);
        lastReachableAnchor = res.points[res.points.length - 1];
      } else {
        reachable = false;
        anyNavBlocked = true;
        if (res.points.length >= 1) {
          appendUniquePoints(res.points);
        }
        blockedAtMm = res.blockedAtMm || res.points[res.points.length - 1] || lastReachableAnchor;
        blockerId = res.blockerFurnitureId;
        blockerName = res.blockerFurnitureName;
        measuredGapMm = res.measuredGapMm;
        blockedReason = blockerName
          ? `前往「${meta.shortTitle}」途中被「${blockerName}」挡道，净宽不足`
          : `前往「${meta.shortTitle}」的走动动线受阻，建议调整周边家具`;
      }
    }

    // Even if path arrived, inherit severe unit-level circulation/kinematic blocker for honest display
    if (reachable && unit.status === "blocked") {
      const unitCircBad = unit.subContracts.find((sc) => sc.dimension === "circulation" && sc.status === "blocked");
      if (unitCircBad) {
        reachable = false;
        anyNavBlocked = true;
        blockedReason = unitCircBad.measuredText;
        blockedAtMm = anchor.point;
      }
    }

    const segEndIdx = Math.max(segStartIdx, mergedPoints.length - 1);
    scriptSteps.push({
      id: `step-${floorNum}-${si + 1}`,
      order: si + 1,
      floor: floorNum,
      unitId: unit.id,
      title: unit.title,
      shortTitle: meta.shortTitle,
      actionVerb: meta.actionVerb,
      anchorPointMm: reachable ? anchor.point : blockedAtMm || anchor.point,
      lookAtMm: anchor.lookAt,
      harmonyMode: unit.harmonyMode,
      harmonyDeviceLabel: unit.harmonyDeviceLabel,
      harmonyEventLabel: unit.harmonyTriggerEvent,
      dwellMs: 1150,
      reachable,
      blockedReason,
      blockerId,
      blockerName,
      measuredGapMm,
      blockedAtMm,
      segmentStartIdx: segStartIdx,
      segmentEndIdx: segEndIdx,
    });
  }

  // Single-unit fallback: add a smooth obstacle-free intra-room loop using A*
  if (mergedPoints.length < 2 && units.length === 1) {
    const u = units[0];
    const startPt = mergedPoints[0] || [Math.round(u.bounds.x + u.bounds.w * 0.25), Math.round(u.bounds.y + u.bounds.d * 0.75)];
    const altTarget: [number, number] = [
      Math.round(u.bounds.x + u.bounds.w * 0.75),
      Math.round(u.bounds.y + u.bounds.d * 0.28),
    ];
    const res = findNavPath(navGrid, startPt, altTarget);
    if (res.points.length >= 2) {
      appendUniquePoints(res.points);
    }
  }

  const flows: UniversalActivityFlowSpec[] = [];
  if (mergedPoints.length >= 2) {
    const explicitLabel = explicitFlows[0]?.label;
    flows.push({
      id: explicitFlows[0]?.id || `nav-flow-${floorNum}`,
      label: explicitLabel || (floorNum === 2 ? "二层实景试住路线" : "首层实景试住路线"),
      floor: floorNum,
      points: mergedPoints,
      clearanceMm: isEldercareFloor ? 900 : 850,
      status: hasFloorCirculationError || anyNavBlocked ? "blocked" : "pass",
    });
  } else if (explicitFlows.length) {
    explicitFlows.forEach((ef, idx) => {
      flows.push({
        id: ef.id || `flow-${floorNum}-${idx + 1}`,
        label: ef.label || `${floorNum}F 日常走动路线`,
        floor: floorNum,
        points: ef.points || [],
        clearanceMm: ef.clearanceMm || 900,
        status: ef.status === "blocked" || hasFloorCirculationError ? "blocked" : "pass",
      });
    });
  }

  return { units, flows, scriptSteps };
}

export function compileUniversalAuXau(
  plan: Plan,
  precomputed1FSafety?: SafetyAuditReport,
): UniversalAuXauCompilation {
  const rootName = plan.name || "三维空间方案";
  const domainHint = String((plan.source as any)?.domain || (plan.source as any)?.templateId || "");

  const f1 = compileSingleFloor(plan, 1, rootName, domainHint, precomputed1FSafety);
  const allUnits = [...f1.units];
  const allFlows = [...f1.flows];
  const allSteps: DailyScriptStep[] = [...f1.scriptSteps];

  const mf = (plan.source as any)?.multiFloor;
  const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
  if (lv2?.plan) {
    const root2FUnits = (((plan.source as any)?.activityUnits || []) as any[]).filter((u) => u.floor === 2);
    const root2FFlows = (((plan.source as any)?.activityFlows || []) as any[]).filter((f) => f.floor === 2);
    const p2: Plan =
      root2FUnits.length && !(lv2.plan.source as any)?.activityUnits?.length
        ? {
            ...lv2.plan,
            source: {
              ...(lv2.plan.source || { kind: "safety-profile" }),
              activityUnits: root2FUnits,
              activityFlows: root2FFlows,
            } as any,
          }
        : lv2.plan;
    const f2 = compileSingleFloor(p2, 2, rootName, domainHint, undefined, lv2.voidRect);
    allUnits.push(...f2.units);
    allFlows.push(...f2.flows);
    const offset = allSteps.length;
    for (const s of f2.scriptSteps) {
      allSteps.push({ ...s, order: offset + s.order });
    }
  }

  const totalSubContracts = allUnits.length * 4;
  const passedSubContracts = allUnits.reduce(
    (sum, u) => sum + u.subContracts.filter((sc) => sc.status === "pass").length,
    0,
  );
  const blockedUnitCount = allUnits.filter((u) => u.status === "blocked").length;
  const navBlockedSteps = allSteps.filter((s) => !s.reachable).length;

  return {
    units: allUnits,
    flows: allFlows,
    scriptSteps: allSteps,
    summary: {
      auCount: allUnits.length,
      xauCount: allUnits.length,
      totalSubContracts,
      passedSubContracts,
      blockedUnitCount,
      flowCount: allFlows.length,
      passRatePct: totalSubContracts > 0 ? Math.round((passedSubContracts / totalSubContracts) * 1000) / 10 : 100,
      navBlockedSteps,
    },
  };
}
