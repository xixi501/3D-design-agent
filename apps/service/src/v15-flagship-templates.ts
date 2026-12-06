import type { SafetyProfile } from "../../../packages/scene-core/src/index.js";

export interface HarmonyDeviceSpec {
  id: string;
  kind: "control_panel_s2" | "plc_host" | "smart_screen_v5" | "sound_x" | "radar_60g" | "smart_curtain" | "magnetic_track_light";
  name: string;
  model: string;
  floor: 1 | 2;
  x: number;
  y: number;
  z: number;
  rot?: number;
  roomName?: string;
}

export interface StairwellSpec {
  x: number;
  y: number;
  w: number;
  d: number;
  direction: "north" | "south" | "east" | "west";
  style: "straight" | "l_turn";
}

export interface ExecutableActivityUnitSpec {
  id: string;
  code: string;
  title: string;
  category: "living" | "eldercare" | "seminar" | "commercial" | "circulation";
  floor?: 1 | 2;
  bounds: { x: number; y: number; w: number; d: number };
  anchorIds?: string[];
  harmonyMode?: "welcome" | "focus" | "cinema" | "night_care" | "away_guard";
  contracts: string[];
  status?: "pass" | "blocked";
  blockedReason?: string;
}

export interface ActivityFlowPathSpec {
  id: string;
  label: string;
  floor?: 1 | 2;
  points: Array<[number, number]>;
  clearanceMm?: number;
  status?: "pass" | "blocked";
}

export interface V15FlagshipTemplateExt {
  id: string;
  name: string;
  tier: "duplex" | "industry" | "edu_lab" | "single" | "suite" | "full_home" | "safety_lab";
  tierLabel: string;
  styleId: string;
  styleLabel: string;
  roomCount: number;
  areaSummary: string;
  highlights: string[];
  domain: "duplex_villa" | "medical_rehab" | "smart_edu" | "commercial_showroom";
  anchorTallCabinets?: boolean;
  safetyProfile?: SafetyProfile;
  spec: Record<string, any>;
  upperSpec?: Record<string, any>;
  levelNames?: [string, string];
  stairwell?: StairwellSpec;
  harmonyDevices: HarmonyDeviceSpec[];
  activityUnits?: ExecutableActivityUnitSpec[];
  activityFlows?: ActivityFlowPathSpec[];
}

export const V15_FLAGSHIP_TEMPLATES: V15FlagshipTemplateExt[] = [
  // 1. 260㎡ 鸿蒙全屋智能双层空中别墅 (Modern Luxury Duplex)
  {
    id: "duplex-harmony-villa",
    name: "演境 · 260㎡ 鸿蒙全屋智能双层空中别墅",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "modern",
    styleLabel: "现代轻奢双层复式",
    roomCount: 7,
    areaSummary: "12.8m × 9.6m × 2 层（245.8㎡ · 72+ 写实精装软装 · 6 大 XAU 可执行活动单元）",
    highlights: [
      "真 3D 双层半高剖切与爆炸轴测：1F/2F 均搭载高精木纹大理石 PBR 地面与写实 GLB 家具",
      "内嵌 6 组可执行活动单元（XAU）与双层人群动线彩带，支持一键全开门柜碰撞检验",
      "预装华为中控屏 S2、PLC 主机、85寸智慧屏、Sound X 阵列与 60GHz 雷达及预置写实画册",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 首层挑高会客与岛台宴会厅", "2F 二层康养主卧套间与全景书房"],
    stairwell: { x: 10200, y: 7400, w: 3200, d: 1900, direction: "west", style: "straight" },
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 900,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "villa-r1", name: "1F 客厅全景康养雷达", x: 3800, y: 3100, z: 2950, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r2", name: "1F 餐厨宴会厅雷达", x: 10000, y: 3100, z: 2950, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r3", name: "1F 玄关智控迎宾雷达", x: 3200, y: 7800, z: 2950, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r4", name: "1F 东侧楼梯过厅补盲雷达", x: 10000, y: 7600, z: 2950, fovDeg: 360, maxRangeMm: 9000 },
      ],
    },
    harmonyDevices: [
      { id: "hv-s2-1f", kind: "control_panel_s2", name: "华为全屋智能中控屏 S2 (1F 玄关)", model: "HarmonyOS S2", floor: 1, x: 2400, y: 6140, z: 1420, rot: 0, roomName: "玄关智控前厅" },
      { id: "hv-plc-1f", kind: "plc_host", name: "华为全屋智能主机 SE (PLC 网关)", model: "PLC Host SE", floor: 1, x: 760, y: 6400, z: 1150, rot: 90, roomName: "玄关智控前厅" },
      { id: "hv-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏 V5 Pro 85英寸", model: "Vision V5 Pro", floor: 1, x: 3800, y: 260, z: 1450, rot: 0, roomName: "挑高智能客厅" },
      { id: "hv-sx-1", kind: "sound_x", name: "华为 Sound X 空间音频 (左声道)", model: "Sound X 2024", floor: 1, x: 1650, y: 520, z: 0, rot: 0, roomName: "挑高智能客厅" },
      { id: "hv-sx-2", kind: "sound_x", name: "华为 Sound X 空间音频 (右声道)", model: "Sound X 2024", floor: 1, x: 5950, y: 520, z: 0, rot: 0, roomName: "挑高智能客厅" },
      { id: "hv-s2-2f", kind: "control_panel_s2", name: "华为智能中控屏 Mini (2F 主卧)", model: "HarmonyOS Mini", floor: 2, x: 6950, y: 2800, z: 1400, rot: 270, roomName: "康养全景主卧" },
      { id: "hv-rad-2f", kind: "radar_60g", name: "华为 60GHz 康养防跌倒雷达 (2F 主卧)", model: "AI 康养传感器", floor: 2, x: 3600, y: 2800, z: 2780, rot: 0, roomName: "康养全景主卧" },
    ],
    activityUnits: [
      {
        id: "xau-viv-01",
        code: "XAU-VIV-01",
        title: "玄关 PLC 迎宾换鞋单元",
        category: "circulation",
        floor: 1,
        bounds: { x: 450, y: 6250, w: 6600, d: 3000 },
        harmonyMode: "welcome",
        contracts: ["双开门扇 90° 零遮挡", "换鞋柜开启包络 ≥600mm PASS", "楼梯起步平台 ≥1350mm"],
        status: "pass",
      },
      {
        id: "xau-viv-02",
        code: "XAU-VIV-02",
        title: "85寸智慧屏会客影音单元",
        category: "living",
        floor: 1,
        bounds: { x: 750, y: 380, w: 6200, d: 5100 },
        harmonyMode: "cinema",
        contracts: ["黄金视距 3.6m 零遮挡", "茶几回游通道 ≥950mm PASS", "电视柜抽屉包络零干涉"],
        status: "pass",
      },
      {
        id: "xau-viv-03",
        code: "XAU-VIV-03",
        title: "社交岛台与六人宴会单元",
        category: "living",
        floor: 1,
        bounds: { x: 7900, y: 400, w: 4500, d: 5200 },
        harmonyMode: "welcome",
        contracts: ["六人退椅包络 ≥800mm PASS", "双门冰箱 90° 开门畅通", "高酒柜 L 型防震墙锚"],
        status: "pass",
      },
      {
        id: "xau-viv-04",
        code: "XAU-VIV-04",
        title: "2F 康养舒眠与起夜守护单元",
        category: "eldercare",
        floor: 2,
        bounds: { x: 650, y: 450, w: 6200, d: 4800 },
        harmonyMode: "night_care",
        contracts: ["60GHz 雷达无盲区全覆盖", "推拉衣柜前净空 ≥900mm", "起夜 2700K 地脚柔光联动"],
        status: "pass",
      },
      {
        id: "xau-viv-05",
        code: "XAU-VIV-05",
        title: "2F 全景研学书房与品茗单元",
        category: "seminar",
        floor: 2,
        bounds: { x: 550, y: 5850, w: 6700, d: 3400 },
        harmonyMode: "focus",
        contracts: ["工学椅退位深 ≥850mm PASS", "满墙书柜承重墙防震锚固", "自然采光面零眩光排布"],
        status: "pass",
      },
      {
        id: "xau-viv-06",
        code: "XAU-VIV-06",
        title: "2F 零高差无障碍主卫衣帽单元",
        category: "eldercare",
        floor: 2,
        bounds: { x: 7450, y: 420, w: 5000, d: 4900 },
        harmonyMode: "night_care",
        contracts: ["轮椅回转净圆 ≥Ø1500mm PASS", "梳妆与步入淋浴零门槛衔接"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-viv-1f",
        label: "1F 归家迎宾 -> 挑高会客 -> 岛台家宴 -> 登楼主动线",
        floor: 1,
        points: [[3300, 9100], [3300, 7400], [5000, 5400], [5600, 3100], [8200, 3100], [8900, 5600], [8200, 7400]],
        clearanceMm: 1050,
        status: "pass",
      },
      {
        id: "flow-viv-2f",
        label: "2F 楼梯到达 -> 全景书房 -> 康养主卧 -> 无障碍主卫动线",
        floor: 2,
        points: [[8200, 7200], [6000, 7200], [5800, 5000], [3800, 4200], [7900, 2700], [10000, 2700]],
        clearanceMm: 1000,
        status: "pass",
      },
    ],
    spec: {
      name: "演境 · 260㎡ 鸿蒙全屋智能双层空中别墅 (1F)",
      height: 3050,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [12800, 0], t: 220, bearing: true, openings: [{ type: "window", from: 8200, to: 11800, sill: 600, head: 2650 }] },
        { a: [12800, 0], b: [12800, 9600], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 4800, sill: 550, head: 2650 }] },
        { a: [0, 9600], b: [12800, 9600], t: 220, bearing: true, openings: [{ type: "double", from: 2600, to: 4000, into: [3300, 8400] }, { type: "window", from: 5200, to: 7400, sill: 700, head: 2600 }] },
        { a: [0, 0], b: [0, 9600], t: 220, bearing: true, openings: [{ type: "window", from: 1100, to: 4900, sill: 450, head: 2700 }] },
        { a: [7600, 0], b: [7600, 6000], t: 140, openings: [{ type: "door", from: 2200, to: 3800, into: [6600, 3000] }] },
        { a: [0, 6000], b: [7600, 6000], t: 140, openings: [{ type: "door", from: 4200, to: 5800, into: [5000, 5000] }] },
      ],
      rooms: [
        { at: [3800, 3000], name: "1F 挑高智能客厅", mat: "oak", wallMat: "latexWhite", ceil: { type: "edge", drop: 140, edgeW: 380, cove: true } },
        { at: [10200, 3000], name: "1F 岛台西厨与宴会厅", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
        { at: [5200, 7800], name: "1F 玄关智控与楼梯厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        // 1F 挑高智能客厅 (15 items)
        { key: "tvCabinet", name: "悬空岩板电视柜", at: [3800, 480], rot: 0, w: 2800 },
        { key: "floorVase", name: "电视柜西侧艺术落地瓶", at: [2080, 480], rot: 0 },
        { key: "bigPlant", name: "客厅北角琴叶榕", at: [680, 680], rot: 0 },
        { key: "displayCabinet", name: "客厅东侧玻璃藏品柜", at: [6920, 920], rot: 270, w: 1200, opt: { wallAnchored: true } },
        { key: "rug", name: "客厅羊毛几何地毯", at: [3800, 3380], rot: 0, w: 3500, d: 2450 },
        { key: "fourSofa", name: "现代轻奢四人主沙发", at: [3800, 4320], rot: 180, w: 3100 },
        { key: "plant", name: "客厅东角散尾葵", at: [6950, 4150], rot: 0 },
        { key: "wallClock", name: "客厅极简金属挂钟", at: [7440, 1800], rot: 270, z: 1850 },
        { key: "coffeeTable", name: "暖灰岩板主茶几", at: [3800, 3050], rot: 0, w: 1400, d: 780 },
        { key: "armchair", name: "设计师休闲单椅 A", at: [1380, 2450], rot: 90 },
        { key: "sideTable", name: "西侧休闲圆几", at: [1380, 3320], rot: 0 },
        { key: "armchair", name: "设计师休闲单椅 B", at: [1380, 4180], rot: 90 },
        { key: "sideTable", name: "主沙发东侧边几", at: [5760, 4680], rot: 0 },
        { key: "floorLamp", name: "客厅钓鱼弧形落地灯", at: [6380, 4720], rot: 0 },
        { key: "airPurifier", name: "鸿蒙智联空气净化器", at: [6950, 5320], rot: 270 },
        { key: "curtain", name: "客厅西窗电动梦幻帘", at: [340, 3000], rot: 90, w: 3600 },
        { key: "wallArt", name: "沙发背景抽象三联画", at: [2200, 5830], rot: 180, z: 1550 },

        // 1F 岛台西厨与宴会厅 (15 items)
        { key: "wineCabinet", name: "恒温玻璃红酒柜", at: [8250, 540], rot: 0, w: 900, opt: { wallAnchored: true } },
        { key: "sideboard", name: "西厨奢石备餐边柜", at: [10150, 500], rot: 0, w: 1600, opt: { wallAnchored: true } },
        { key: "fridgeDouble", name: "嵌入式双开门冰箱", at: [12080, 580], rot: 0, opt: { wallAnchored: true } },
        { key: "kitchenIsland", name: "大理石瀑布社交岛台", at: [10200, 1880], rot: 0, w: 2200, d: 880 },
        { key: "barStool", name: "岛台皮质高脚凳 1", at: [9550, 2580], rot: 180 },
        { key: "barStool", name: "岛台皮质高脚凳 2", at: [10200, 2580], rot: 180 },
        { key: "barStool", name: "岛台皮质高脚凳 3", at: [10850, 2580], rot: 180 },
        { key: "diningTable6", name: "六人奢石宴会餐桌", at: [10200, 4380], rot: 0, w: 2000, d: 960 },
        { key: "armDiningChair", name: "宴会扶手餐椅 1", at: [9550, 3580], rot: 0 },
        { key: "armDiningChair", name: "宴会扶手餐椅 2", at: [10200, 3580], rot: 0 },
        { key: "armDiningChair", name: "宴会扶手餐椅 3", at: [10850, 3580], rot: 0 },
        { key: "armDiningChair", name: "宴会扶手餐椅 4", at: [9550, 5180], rot: 180 },
        { key: "armDiningChair", name: "宴会扶手餐椅 5", at: [10200, 5180], rot: 180 },
        { key: "armDiningChair", name: "宴会扶手餐椅 6", at: [10850, 5180], rot: 180 },
        { key: "curtain", name: "宴会厅东窗柔纱帘", at: [12460, 3000], rot: 270, w: 3200 },
        { key: "bigPlant", name: "宴会厅东南角绿植", at: [12150, 5350], rot: 0 },
        { key: "wallArt", name: "宴会厅艺术挂画", at: [12620, 5100], rot: 270, z: 1600 },

        // 1F 玄关智控与楼梯厅 (7 items)
        { key: "shoeCabinet", name: "玄关通顶收纳鞋柜", at: [620, 7850], rot: 90, w: 1500, opt: { wallAnchored: true } },
        { key: "mirror", name: "玄关全身穿衣镜", at: [160, 6620], rot: 90 },
        { key: "stool", name: "玄关真皮换鞋圆凳", at: [1520, 8820], rot: 0 },
        { key: "bigPlant", name: "入户迎宾天堂鸟", at: [680, 9020], rot: 0 },
        { key: "consoleTable", name: "玄关端景艺术条案", at: [6350, 8920], rot: 180, w: 1400 },
        { key: "armchair", name: "玄关等候休闲椅", at: [4650, 8820], rot: 180 },
        { key: "sideTable", name: "玄关随手置物圆几", at: [5420, 8920], rot: 0 },
        { key: "floorVase", name: "楼梯厅雕塑落地花器", at: [7180, 6480], rot: 0 },
        { key: "plant", name: "南窗阳光绿植", at: [7280, 8950], rot: 0 },
      ],
    },
    upperSpec: {
      name: "演境 · 260㎡ 鸿蒙全屋智能双层空中别墅 (2F)",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [12800, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 5200, sill: 550, head: 2550 }, { type: "window", from: 8600, to: 11400, sill: 900, head: 2500 }] },
        { a: [12800, 0], b: [12800, 9600], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4200, sill: 900, head: 2500 }] },
        { a: [0, 9600], b: [12800, 9600], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5600, sill: 500, head: 2550 }] },
        { a: [0, 0], b: [0, 9600], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4200, sill: 550, head: 2550 }] },
        { a: [7200, 0], b: [7200, 5600], t: 140, openings: [{ type: "door", from: 2200, to: 3200, into: [8200, 2700] }] },
        { a: [0, 5600], b: [12800, 5600], t: 140, openings: [{ type: "door", from: 3200, to: 4200, into: [3700, 4600] }, { type: "door", from: 5400, to: 6400, into: [5900, 6600] }] },
        { a: [7600, 5600], b: [7600, 9600], t: 140, openings: [{ type: "door", from: 6600, to: 7600, into: [6600, 7100] }] },
      ],
      rooms: [
        { at: [3600, 2800], name: "2F 康养全景主卧", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 360, cove: true } },
        { at: [10000, 2800], name: "2F 无障碍主卫与衣帽间", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [3800, 7600], name: "2F 全景书房与茶歇区", mat: "walnut", wallMat: "latexWhite", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [10200, 7600], name: "2F 挑空楼梯过厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
      ],
      furniture: [
        // 2F 康养全景主卧 (11 items)
        { key: "bed18", name: "2F 适老舒眠双人床 1.8m", at: [3400, 1650], rot: 0 },
        { key: "nightstand", name: "主卧智能床头柜左", at: [1850, 720], rot: 0 },
        { key: "nightstand", name: "主卧智能床头柜右", at: [4950, 720], rot: 0 },
        { key: "rug", name: "主卧防滑暖棕羊毛毯", at: [3400, 2250], rot: 0, w: 3000, d: 2400 },
        { key: "cabSlide", name: "主卧通顶推拉衣柜", at: [6520, 1250], rot: 270, w: 2000, opt: { wallAnchored: true } },
        { key: "armchair", name: "窗边康养阅读单椅", at: [1080, 3820], rot: 90 },
        { key: "sideTable", name: "主卧窗边阅读圆几", at: [1080, 4580], rot: 0 },
        { key: "floorLamp", name: "暖光防眩阅读落地灯", at: [1820, 4880], rot: 0 },
        { key: "tvCabinet", name: "主卧床尾视听矮柜", at: [5350, 5080], rot: 180, w: 1500 },
        { key: "bigPlant", name: "主卧东南角绿植", at: [6520, 4880], rot: 0 },
        { key: "curtain", name: "主卧西窗遮光布帘", at: [340, 2800], rot: 90, w: 2600 },

        // 2F 无障碍主卫与衣帽间 (6 items)
        { key: "vanity", name: "无障碍悬浮双盆浴室柜", at: [10150, 520], rot: 0, w: 1500 },
        { key: "toilet", name: "智能适老助起马桶", at: [12050, 2200], rot: 270 },
        { key: "shower", name: "零高差步入淋浴房", at: [11800, 4450], rot: 0, w: 1400, d: 1400 },
        { key: "wardrobe2", name: "衣帽间玻璃饰面衣柜", at: [7780, 1250], rot: 90, w: 1400, opt: { wallAnchored: true } },
        { key: "consoleTable", name: "步入式衣帽梳妆台", at: [8650, 4920], rot: 180, w: 1300 },
        { key: "mirror", name: "衣帽间全身理容镜", at: [7360, 4200], rot: 90 },
        { key: "chair", name: "丝绒梳妆椅", at: [8650, 4120], rot: 0 },

        // 2F 全景书房与茶歇区 (9 items)
        { key: "desk", name: "胡桃木行政研学大书桌", at: [2350, 7650], rot: 0, w: 1800 },
        { key: "ergonomicChair", name: "人体工学书房椅", at: [2350, 8620], rot: 180 },
        { key: "bookshelf", name: "满墙实木藏书架北段", at: [680, 6750], rot: 90, w: 1500, opt: { wallAnchored: true } },
        { key: "bookshelf", name: "满墙实木藏书架南段", at: [680, 8450], rot: 90, w: 1500, opt: { wallAnchored: true } },
        { key: "roundCoffee", name: "阳光品茗原木圆茶几", at: [4650, 7850], rot: 0 },
        { key: "armchair", name: "茶歇客座单椅", at: [4650, 6920], rot: 0 },
        { key: "readingChair", name: "茶歇主宾休闲椅", at: [5550, 7850], rot: 270 },
        { key: "floorLamp", name: "书房护眼漫反射立灯", at: [4850, 6250], rot: 0 },
        { key: "bigPlant", name: "书房南角龟背竹", at: [6780, 8850], rot: 0 },
        { key: "curtain", name: "书房南窗全景柔纱帘", at: [3500, 9260], rot: 180, w: 3600 },

        // 2F 挑空楼梯过厅 (2 items)
        { key: "consoleTable", name: "二层挑空廊端景台", at: [9800, 6050], rot: 0, w: 1300 },
        { key: "plant", name: "二层楼梯口绿植", at: [12150, 6150], rot: 0 },
        { key: "wallArt", name: "二层过厅装饰画", at: [12620, 7600], rot: 270, z: 1550 },
      ],
    },
  },

  // 2. 220㎡ 江南新中式双层茶韵合院 (New Chinese Courtyard Duplex)
  {
    id: "duplex-chinese-courtyard",
    name: "演境 · 220㎡ 江南新中式双层茶韵合院",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "chinese",
    styleLabel: "东方新中式双层合院",
    roomCount: 5,
    areaSummary: "11.6m × 9.0m × 2 层（208.8㎡ · 1F 茶厅博古堂 + 2F 禅意琴书主卧）",
    highlights: [
      "深胡桃实木、东方留白暖墙与格栅吊顶，上下双层折跑木艺楼梯贯通",
      "1F 禅意茶室与家宴堂分而不隔，2F 琴书画斋配胡桃木大案与静谧套卧",
      "内嵌鸿蒙智能灯光色温与 60GHz 静默守护，科技融于东方美学",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 禅意茶室与博古家宴堂", "2F 琴书画斋与禅意主卧套间"],
    stairwell: { x: 9200, y: 6900, w: 3000, d: 1900, direction: "west", style: "l_turn" },
    harmonyDevices: [
      { id: "cn-s2-1f", kind: "control_panel_s2", name: "华为中控屏 S2 (茶厅主墙)", model: "HarmonyOS S2", floor: 1, x: 5400, y: 5600, z: 1420, rot: 0, roomName: "1F 禅意茶韵厅" },
      { id: "cn-plc-1f", kind: "plc_host", name: "华为全屋智能 PLC 主机", model: "PLC Host SE", floor: 1, x: 650, y: 6600, z: 1150, rot: 90, roomName: "1F 禅意茶韵厅" },
      { id: "cn-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏画框模式", model: "Vision V5 Pro", floor: 1, x: 3500, y: 260, z: 1450, rot: 0, roomName: "1F 博古会客厅" },
      { id: "cn-sx-1f", kind: "sound_x", name: "华为 Sound X 禅乐声场", model: "Sound X 2024", floor: 1, x: 9600, y: 800, z: 0, rot: 0, roomName: "1F 禅意茶室" },
      { id: "cn-rad-2f", kind: "radar_60g", name: "2F 主卧 60GHz 守护雷达", model: "AI 康养传感器", floor: 2, x: 3400, y: 2800, z: 2780, rot: 0, roomName: "2F 禅意主卧" },
    ],
    spec: {
      name: "演境 · 220㎡ 江南新中式双层茶韵合院 (1F)",
      height: 3050,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [11600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7400, to: 10600, sill: 600, head: 2550 }] },
        { a: [11600, 0], b: [11600, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4400, sill: 600, head: 2550 }] },
        { a: [0, 9000], b: [11600, 9000], t: 220, bearing: true, openings: [{ type: "double", from: 2400, to: 3800, into: [3100, 7800] }, { type: "window", from: 4800, to: 6800, sill: 700, head: 2500 }] },
        { a: [0, 0], b: [0, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 4400, sill: 600, head: 2550 }] },
        { a: [6800, 0], b: [6800, 5600], t: 140, openings: [{ type: "door", from: 2000, to: 3400, into: [5800, 2700] }] },
        { a: [0, 5600], b: [6800, 5600], t: 140, openings: [{ type: "door", from: 3800, to: 5200, into: [4500, 4600] }] },
      ],
      rooms: [
        { at: [3400, 2800], name: "1F 博古会客厅", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [9200, 2800], name: "1F 禅意茶室与家宴堂", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [4400, 7300], name: "1F 门厅与折跑楼梯间", mat: "marble", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "tvCabinet", name: "胡桃木博古电视柜", at: [3400, 500], rot: 0, w: 2400 },
        { key: "rug", name: "山水肌理羊毛毯", at: [3400, 3200], rot: 0, w: 3000, d: 2200 },
        { key: "fourSofa", name: "新中式实木主沙发", at: [3400, 3600], rot: 180, w: 2800 },
        { key: "coffeeTable", name: "乌金木中式茶几", at: [3400, 2850], rot: 0 },
        { key: "armchair", name: "官帽扶手单椅", at: [1200, 2950], rot: 90 },
        { key: "floorVase", name: "青瓷落地大花瓶", at: [5850, 620], rot: 0 },
        { key: "teaTable", name: "老榆木禅意大茶台", at: [9300, 2000], rot: 0, w: 2000, d: 950 },
        { key: "armchair", name: "主泡太师椅", at: [9300, 1050], rot: 0 },
        { key: "armchair", name: "客座圈椅左", at: [8650, 2950], rot: 180 },
        { key: "armchair", name: "客座圈椅右", at: [9950, 2950], rot: 180 },
        { key: "bookshelf", name: "博古多宝格展示架", at: [11050, 2400], rot: 270, w: 1800, opt: { wallAnchored: true } },
        { key: "diningTable4", name: "胡桃木圆融家宴桌", at: [9200, 4650], rot: 0 },
        { key: "consoleTable", name: "门厅玄关供案", at: [5900, 6100], rot: 0, w: 1500 },
        { key: "bigPlant", name: "迎客罗汉松", at: [1000, 8150], rot: 0 },
      ],
    },
    upperSpec: {
      name: "演境 · 220㎡ 江南新中式双层茶韵合院 (2F)",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [11600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1500, to: 4800, sill: 600, head: 2500 }, { type: "window", from: 7600, to: 10400, sill: 600, head: 2500 }] },
        { a: [11600, 0], b: [11600, 9000], t: 220, bearing: true },
        { a: [0, 9000], b: [11600, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5200, sill: 600, head: 2500 }] },
        { a: [0, 0], b: [0, 9000], t: 220, bearing: true },
        { a: [6600, 0], b: [6600, 5400], t: 140, openings: [{ type: "door", from: 2200, to: 3200, into: [7600, 2700] }] },
        { a: [0, 5400], b: [11600, 5400], t: 140, openings: [{ type: "door", from: 3200, to: 4200, into: [3700, 4400] }, { type: "door", from: 5000, to: 6000, into: [5500, 6400] }] },
      ],
      rooms: [
        { at: [3300, 2700], name: "2F 禅意主卧", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 340, cove: true } },
        { at: [9100, 2700], name: "2F 主卫与衣帽间", mat: "matteTile", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [4400, 7200], name: "2F 琴书画斋", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 340, cove: true } },
      ],
      furniture: [
        { key: "bed18", name: "新中式格栅双人床", at: [3300, 1650], rot: 0 },
        { key: "nightstand", name: "胡桃木床头柜左", at: [1750, 750], rot: 0 },
        { key: "nightstand", name: "胡桃木床头柜右", at: [4850, 750], rot: 0 },
        { key: "cabSlide", name: "实木格栅衣柜", at: [5950, 1300], rot: 270, w: 1900, opt: { wallAnchored: true } },
        { key: "vanity", name: "禅意石材浴室柜", at: [9100, 550], rot: 0 },
        { key: "toilet", name: "智能马桶", at: [10850, 2300], rot: 270 },
        { key: "shower", name: "步入式淋浴间", at: [10650, 4300], rot: 0, w: 1300, d: 1300 },
        { key: "desk", name: "宣纸书法大画案", at: [2400, 7250], rot: 0, w: 2000 },
        { key: "readingChair", name: "书案圈椅", at: [2400, 8250], rot: 180 },
        { key: "bookshelf", name: "藏书博古高柜", at: [750, 7200], rot: 90, w: 2000, opt: { wallAnchored: true } },
        { key: "piano", name: "古典立式钢琴", at: [5400, 8300], rot: 180 },
      ],
    },
  },

  // 3. 145㎡ 法式奶油挑高跃层 Loft 公寓 (French Cream Loft Duplex)
  {
    id: "duplex-cream-loft",
    name: "演境 · 145㎡ 法式奶油挑高跃层 Loft 公寓",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "cream",
    styleLabel: "法式奶油双层跃层",
    roomCount: 4,
    areaSummary: "9.6m × 7.6m × 2 层（145.9㎡ · 1F 奶油沙龙岛台 + 2F 云朵套间与衣帽间）",
    highlights: [
      "奶杏微水泥墙面、法式人字拼地板与奶油弧形沙发，专为年轻精英家庭定制",
      "双层挑高玻璃护栏楼梯联动 1F 开放烘焙岛台与 2F 柔光云朵套卧",
      "支持鸿蒙「影院沉浸 / 归家迎宾」一键调光与多机位奶油风写实大片",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 法式奶油沙龙与烘焙岛台", "2F 云朵主卧套间与化妆衣帽间"],
    stairwell: { x: 7600, y: 5800, w: 2800, d: 1700, direction: "west", style: "straight" },
    harmonyDevices: [
      { id: "cr-s2-1f", kind: "control_panel_s2", name: "华为智能中控屏 S2 (法式玄关)", model: "HarmonyOS S2", floor: 1, x: 5400, y: 4600, z: 1420, rot: 0, roomName: "1F 奶油沙龙厅" },
      { id: "cr-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏壁纸模式", model: "Vision V5 Pro", floor: 1, x: 2800, y: 260, z: 1420, rot: 0, roomName: "1F 奶油沙龙厅" },
      { id: "cr-sx-1f", kind: "sound_x", name: "华为 Sound X 空间音频", model: "Sound X 2024", floor: 1, x: 1200, y: 560, z: 0, rot: 0, roomName: "1F 奶油沙龙厅" },
    ],
    spec: {
      name: "演境 · 145㎡ 法式奶油挑高跃层 Loft (1F)",
      height: 3000,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [9600, 0], t: 200, bearing: true, openings: [{ type: "window", from: 6000, to: 8800, sill: 650, head: 2550 }] },
        { a: [9600, 0], b: [9600, 7600], t: 200, bearing: true, openings: [{ type: "window", from: 1200, to: 4000, sill: 600, head: 2550 }] },
        { a: [0, 7600], b: [9600, 7600], t: 200, bearing: true, openings: [{ type: "door", from: 1400, to: 2400, into: [1900, 6600] }] },
        { a: [0, 0], b: [0, 7600], t: 200, bearing: true, openings: [{ type: "window", from: 1000, to: 4200, sill: 450, head: 2600 }] },
        { a: [5600, 0], b: [5600, 4600], t: 140, openings: [{ type: "door", from: 1600, to: 3200, into: [4600, 2400] }] },
      ],
      rooms: [
        { at: [2800, 3800], name: "1F 法式奶油沙龙客厅", mat: "herring", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 340, cove: true } },
        { at: [7600, 2600], name: "1F 开放烘焙岛台餐厨", mat: "marble", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "tvCabinet", name: "法式弧形奶油电视柜", at: [2800, 480], rot: 0, w: 2200 },
        { key: "rug", name: "羊羔绒柔光地毯", at: [2800, 3100], rot: 0, w: 2800, d: 2100 },
        { key: "sofa", name: "奶油云朵弧形主沙发", at: [2800, 4250], rot: 180, w: 2400 },
        { key: "roundCoffee", name: "奶杏洞石圆茶几", at: [2800, 2750], rot: 0 },
        { key: "armchair", name: "羊羔绒单人休闲椅", at: [1050, 2900], rot: 90 },
        { key: "floorLamp", name: "法式百褶落地灯", at: [4550, 4300], rot: 0 },
        { key: "curtain", name: "电动柔纱梦幻帘", at: [340, 2600], rot: 90, w: 3000 },
        { key: "kitchenIsland", name: "奶油水磨石烘焙岛台", at: [7600, 1550], rot: 0, w: 2100, d: 850 },
        { key: "diningTable4", name: "法式四人早午餐桌", at: [7600, 3650], rot: 0 },
        { key: "fridge", name: "奶油复古双门冰箱", at: [8950, 620], rot: 0, opt: { wallAnchored: true } },
        { key: "bigPlant", name: "奶油陶盆橄榄树", at: [850, 6650], rot: 0 },
      ],
    },
    upperSpec: {
      name: "演境 · 145㎡ 法式奶油挑高跃层 Loft (2F)",
      height: 2850,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [9600, 0], t: 200, bearing: true, openings: [{ type: "window", from: 1200, to: 4400, sill: 550, head: 2450 }] },
        { a: [9600, 0], b: [9600, 7600], t: 200, bearing: true },
        { a: [0, 7600], b: [9600, 7600], t: 200, bearing: true, openings: [{ type: "window", from: 1200, to: 4400, sill: 600, head: 2450 }] },
        { a: [0, 0], b: [0, 7600], t: 200, bearing: true },
        { a: [5600, 0], b: [5600, 7600], t: 140, openings: [{ type: "door", from: 2400, to: 3400, into: [6600, 2900] }] },
      ],
      rooms: [
        { at: [2800, 3800], name: "2F 云朵柔光主卧", mat: "herring", wallMat: "latexWarm", ceil: { type: "edge", drop: 110, edgeW: 320, cove: true } },
        { at: [7600, 3800], name: "2F 步入衣帽与化妆间", mat: "herring", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 280, cove: false } },
      ],
      furniture: [
        { key: "bed18", name: "法式云朵软包床 1.8m", at: [2800, 1750], rot: 0 },
        { key: "nightstand", name: "奶杏床头柜左", at: [1300, 750], rot: 0 },
        { key: "nightstand", name: "奶杏床头柜右", at: [4300, 750], rot: 0 },
        { key: "dayBed", name: "窗边奶油贵妃榻", at: [2800, 6200], rot: 180 },
        { key: "floorLamp", name: "柔雾云朵落地灯", at: [4600, 6200], rot: 0 },
        { key: "cabSlide", name: "法式玻璃门衣柜", at: [8950, 1800], rot: 270, w: 2200, opt: { wallAnchored: true } },
        { key: "dresser", name: "弧形柔光梳妆台", at: [7600, 650], rot: 0, w: 1400 },
        { key: "vanity", name: "主卫双盆浴室柜", at: [7600, 4400], rot: 0 },
      ],
    },
  },

  // 4. 320㎡ 双层智慧医养结合康复照护中心 (Healthcare & Elderly Care Industry Flagship)
  {
    id: "med-rehab-care-center",
    name: "演境 · 320㎡ 双层智慧医养结合康复照护中心",
    tier: "industry",
    tierLabel: "跨行业旗舰",
    styleId: "aging_care",
    styleLabel: "医疗康养双层中心",
    roomCount: 6,
    areaSummary: "14.0m × 10.0m × 2 层（280.0㎡ · 1F 康复大厅与护士站 + 2F 鸿蒙 60GHz 看护病房）",
    highlights: [
      "对标 GB 50763 无障碍国标：全区主通道 ≥1200mm，病房与大厅满足 Ø1500mm 轮椅回转",
      "1F 智慧分诊护士站联动 2F 病房华为 60GHz 跌倒与呼吸监测雷达，构建全院无盲区守护",
      "全院药品高柜与衣柜强制防震墙锚加固，一键生成医疗康养华为商城硬件配单",
    ],
    domain: "medical_rehab",
    anchorTallCabinets: true,
    levelNames: ["1F 无障碍康复训练大厅与智慧护士站", "2F 鸿蒙 60GHz 康养病房与无障碍助浴间"],
    stairwell: { x: 11200, y: 8000, w: 3200, d: 1900, direction: "west", style: "straight" },
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 1000,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "med-r1", name: "1F 步态康复大厅西区雷达", x: 2400, y: 2600, z: 2950, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r2", name: "1F 步态康复大厅东区雷达", x: 6400, y: 2600, z: 2950, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r3", name: "1F 护士中控台与走廊雷达", x: 11200, y: 2600, z: 2950, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r4", name: "1F 无障碍走廊西段补盲雷达", x: 3200, y: 6800, z: 2950, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r5", name: "1F 理疗区与医梯前厅雷达", x: 10200, y: 6800, z: 2950, fovDeg: 360, maxRangeMm: 9500 },
      ],
    },
    activityUnits: [
      { id: "xau-med-01", code: "XAU-MED-01", title: "步态平衡康复训练单元", category: "eldercare", floor: 1, bounds: { x: 800, y: 600, w: 7200, d: 5300 }, harmonyMode: "welcome", contracts: ["轮椅回转净圆 ≥Ø1500mm PASS", "AI 引导大屏视域无遮挡", "60GHz 双雷达全覆盖"], status: "pass" },
      { id: "xau-med-02", code: "XAU-MED-02", title: "鸿蒙总控分诊护士站单元", category: "eldercare", floor: 1, bounds: { x: 9000, y: 600, w: 4600, d: 5200 }, harmonyMode: "focus", contracts: ["分诊台前无障碍通道 ≥1400mm", "药械高柜 L 型防震锚固 PASS"], status: "pass" },
      { id: "xau-med-03", code: "XAU-MED-03", title: "2F 双床 60GHz 看护病房单元", category: "eldercare", floor: 2, bounds: { x: 600, y: 600, w: 6000, d: 5100 }, harmonyMode: "night_care", contracts: ["病床间距 ≥1400mm 担架通行", "呼吸跌倒雷达覆盖率 ≥95%"], status: "pass" },
      { id: "xau-med-04", code: "XAU-MED-04", title: "2F 无障碍助浴护理单元", category: "eldercare", floor: 2, bounds: { x: 600, y: 6450, w: 6200, d: 3100 }, harmonyMode: "night_care", contracts: ["轮椅可探入洗手台 PASS", "助浴区零门槛防滑净空"], status: "pass" },
    ],
    activityFlows: [
      { id: "flow-med-1f", label: "1F 入院无障碍评估 -> 分诊护士站 -> 步态康复大厅流线", floor: 1, points: [[4000, 9200], [5400, 7400], [5400, 5000], [7800, 3000], [10200, 3000]], clearanceMm: 1200, status: "pass" },
      { id: "flow-med-2f", label: "2F 病房起夜 -> 护工走廊 -> 无障碍助浴最短护理流线", floor: 2, points: [[3500, 2800], [3400, 5400], [6400, 6900], [6000, 8000], [3600, 8000]], clearanceMm: 1200, status: "pass" },
    ],
    harmonyDevices: [
      { id: "med-s2-1f", kind: "control_panel_s2", name: "护士站鸿蒙总控屏 S2", model: "HarmonyOS S2", floor: 1, x: 8740, y: 3000, z: 1400, rot: 90, roomName: "1F 智慧分诊护士站" },
      { id: "med-plc-1f", kind: "plc_host", name: "医养院区 PLC 边缘网关", model: "PLC Host SE", floor: 1, x: 13450, y: 1200, z: 1200, rot: 270, roomName: "1F 智慧分诊护士站" },
      { id: "med-tv-1f", kind: "smart_screen_v5", name: "全院 60GHz 跌倒告警看板大屏", model: "Vision V5 Pro", floor: 1, x: 11200, y: 260, z: 1550, rot: 0, roomName: "1F 智慧分诊护士站" },
      { id: "med-s2-2f", kind: "control_panel_s2", name: "2F 病房走廊护工中控屏", model: "HarmonyOS S2", floor: 2, x: 7000, y: 6350, z: 1400, rot: 0, roomName: "2F 1号双床看护病房" },
      { id: "med-rad-2a", kind: "radar_60g", name: "2F 1号病房 60GHz 呼吸跌倒雷达", model: "AI 康养传感器", floor: 2, x: 3500, y: 3100, z: 2780, rot: 0, roomName: "2F 1号双床看护病房" },
      { id: "med-rad-2b", kind: "radar_60g", name: "2F 2号单人房 60GHz 看护雷达", model: "AI 康养传感器", floor: 2, x: 10500, y: 3100, z: 2780, rot: 0, roomName: "2F 2号适老单人房" },
    ],
    spec: {
      name: "演境 · 320㎡ 双层智慧医养结合康复照护中心 (1F)",
      height: 3050,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [14000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 6800, sill: 600, head: 2600 }] },
        { a: [14000, 0], b: [14000, 10000], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4800, sill: 700, head: 2600 }] },
        { a: [0, 10000], b: [14000, 10000], t: 220, bearing: true, openings: [{ type: "double", from: 3200, to: 4800, into: [4000, 8800] }, { type: "window", from: 6000, to: 8400, sill: 650, head: 2600 }] },
        { a: [0, 0], b: [0, 10000], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 5200, sill: 600, head: 2600 }] },
        { a: [8600, 0], b: [8600, 6400], t: 140, openings: [{ type: "door", from: 2200, to: 3800, into: [7500, 3000] }] },
        { a: [0, 6400], b: [8600, 6400], t: 140, openings: [{ type: "door", from: 4600, to: 6200, into: [5400, 5200] }] },
      ],
      rooms: [
        { at: [4300, 3200], name: "1F 无障碍康复训练大厅", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [11300, 3200], name: "1F 智慧分诊与鸿蒙护士站", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [4300, 8200], name: "1F 无障碍评估与家属等候厅", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "yogaMat", name: "康复平衡防滑垫 A", at: [2200, 1800], rot: 0 },
        { key: "yogaMat", name: "康复平衡防滑垫 B", at: [2200, 3600], rot: 0 },
        { key: "bike", name: "适老下肢康复单车", at: [6400, 1600], rot: 270 },
        { key: "armchair", name: "康复歇息扶手椅 1", at: [6600, 4800], rot: 270 },
        { key: "armchair", name: "康复歇息扶手椅 2", at: [1400, 5200], rot: 90 },
        { key: "mobileDisplay", name: "康复动作 AI 引导大屏", at: [4300, 620], rot: 0 },
        { key: "bigPlant", name: "康复大厅绿植", at: [850, 850], rot: 0 },
        { key: "counter", name: "低位无障碍分诊护士台", at: [11200, 2200], rot: 0, w: 2600 },
        { key: "officeChair", name: "护士值班椅 1", at: [10500, 1300], rot: 0 },
        { key: "officeChair", name: "护士值班椅 2", at: [11900, 1300], rot: 0 },
        { key: "fileCabinet", name: "锚固病历与药械柜", at: [13350, 3800], rot: 270, w: 1600, opt: { wallAnchored: true } },
        { key: "airPurifier", name: "医用级空气消毒净化机", at: [9350, 5400], rot: 0 },
        { key: "loveseat", name: "家属等候暖木沙发", at: [1850, 8100], rot: 90 },
        { key: "roundCoffee", name: "圆角防撞等候茶几", at: [3200, 8100], rot: 0 },
        { key: "consoleTable", name: "无障碍换鞋扶手矮柜", at: [6800, 9250], rot: 180, w: 1600, opt: { wallAnchored: true } },
      ],
    },
    upperSpec: {
      name: "演境 · 320㎡ 双层智慧医养结合康复照护中心 (2F)",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [14000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5400, sill: 650, head: 2500 }, { type: "window", from: 8600, to: 12400, sill: 650, head: 2500 }] },
        { a: [14000, 0], b: [14000, 10000], t: 220, bearing: true },
        { a: [0, 10000], b: [14000, 10000], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 5200, sill: 900, head: 2500 }] },
        { a: [0, 0], b: [0, 10000], t: 220, bearing: true },
        { a: [7000, 0], b: [7000, 6200], t: 140 },
        { a: [0, 6200], b: [14000, 6200], t: 140, openings: [{ type: "door", from: 2800, to: 4000, into: [3400, 5100] }, { type: "door", from: 8200, to: 9400, into: [8800, 5100] }] },
        { a: [7200, 6200], b: [7200, 10000], t: 140, openings: [{ type: "door", from: 7400, to: 8600, into: [6000, 8000] }] },
      ],
      rooms: [
        { at: [3500, 3100], name: "2F 1号双床智能看护病房", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [10500, 3100], name: "2F 2号尊享适老单人房", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [3600, 8100], name: "2F 无障碍助浴与护理卫浴", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [10600, 8100], name: "2F 护理走廊与楼梯厅", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "bed15", name: "智能护理病床 1A", at: [1650, 1700], rot: 0 },
        { key: "bed15", name: "智能护理病床 1B", at: [5350, 1700], rot: 0 },
        { key: "nightstand", name: "防眩起夜床头柜 A", at: [3500, 800], rot: 0 },
        { key: "cabSlide", name: "病房锚固衣物储物柜", at: [950, 4800], rot: 90, w: 1800, opt: { wallAnchored: true } },
        { key: "bed18", name: "尊享适老电动护理床", at: [10500, 1700], rot: 0 },
        { key: "nightstand", name: "适老床头柜左", at: [8950, 800], rot: 0 },
        { key: "nightstand", name: "适老床头柜右", at: [12050, 800], rot: 0 },
        { key: "readingChair", name: "家属陪护扶手椅", at: [12550, 4600], rot: 270 },
        { key: "cabSlide", name: "单人房锚固衣柜", at: [7700, 1600], rot: 90, w: 1800, opt: { wallAnchored: true } },
        { key: "vanity", name: "轮椅可探入无障碍洗手台", at: [1450, 6850], rot: 0, w: 1300 },
        { key: "toilet", name: "双侧助力扶手助起马桶", at: [1000, 8800], rot: 90 },
        { key: "shower", name: "无障碍助浴淋浴区", at: [5200, 8750], rot: 0, w: 1600, d: 1600 },
      ],
    },
  },

  // 5. 360㎡ 高校鸿蒙 AI 与具身智能双层创新实训中心 (Higher Education & Embodied AI Flagship)
  {
    id: "edu-ai-embodied-center",
    name: "演境 · 360㎡ 高校鸿蒙 AI 与具身智能双层实训中心",
    tier: "industry",
    tierLabel: "跨行业旗舰",
    styleId: "modern",
    styleLabel: "智慧高教双层实训楼",
    roomCount: 5,
    areaSummary: "15.0m × 10.4m × 2 层（312.0㎡ · 1F 具身机器人实训厅 + 2F 跨学科研讨与导师工坊）",
    highlights: [
      "1F 预留 ≥3.5m×3.5m 具身智能机器人无障碍演练场地，一键导出 MuJoCo MJCF 物理仿真环境",
      "2F 跨学科阶梯研讨厅与导师工坊配备华为智慧屏协同大屏与 5000K 护眼无主灯照明",
      "全面满足高校实训疏散净宽 ≥1400mm 与全部精密仪器高柜防震锚固要求",
    ],
    domain: "smart_edu",
    anchorTallCabinets: true,
    levelNames: ["1F 具身智能仿真大厅与鸿蒙硬件工坊", "2F 跨学科研讨厅与导师科研工坊"],
    stairwell: { x: 12200, y: 8300, w: 3200, d: 1900, direction: "west", style: "straight" },
    activityUnits: [
      { id: "xau-edu-01", code: "XAU-EDU-01", title: "具身机器人 3.5m 演练包络单元", category: "seminar", floor: 1, bounds: { x: 2800, y: 3200, w: 4000, d: 4000 }, harmonyMode: "focus", contracts: ["3.6×3.4m 零障碍实训净区 PASS", "MuJoCo 刚体仿真边界对齐"], status: "pass" },
      { id: "xau-edu-02", code: "XAU-EDU-02", title: "仿真算力工位与主屏教学单元", category: "seminar", floor: 1, bounds: { x: 800, y: 900, w: 7400, d: 2400 }, harmonyMode: "focus", contracts: ["主控讲台与智慧屏视域畅通", "开发椅退椅净深 ≥800mm PASS"], status: "pass" },
      { id: "xau-edu-03", code: "XAU-EDU-03", title: "开源鸿蒙四人工坊联调单元", category: "seminar", floor: 1, bounds: { x: 10200, y: 1200, w: 4300, d: 4200 }, harmonyMode: "focus", contracts: ["四工位退椅包络零碰撞 PASS", "硬件展柜平开门净空 ≥650mm"], status: "pass" },
      { id: "xau-edu-04", code: "XAU-EDU-04", title: "2F 双组围合协作研讨单元", category: "seminar", floor: 2, bounds: { x: 1500, y: 1800, w: 6600, d: 3800 }, harmonyMode: "focus", contracts: ["八人围合退椅包络 ≥850mm PASS", "组间双人回游通道 ≥1100mm"], status: "pass" },
      { id: "xau-edu-05", code: "XAU-EDU-05", title: "2F 智慧屏路演答辩视域单元", category: "seminar", floor: 2, bounds: { x: 2200, y: 260, w: 5000, d: 1500 }, harmonyMode: "welcome", contracts: ["全员 35° 无遮挡投屏视角 PASS", "路演站位净深 ≥1200mm"], status: "pass" },
      { id: "xau-edu-06", code: "XAU-EDU-06", title: "2F 导师科研与茶歇交流单元", category: "seminar", floor: 2, bounds: { x: 9600, y: 1000, w: 4900, d: 5100 }, harmonyMode: "welcome", contracts: ["藏书高柜承重墙防震锚固", "门扇开启 90° 零干涉 PASS"], status: "pass" },
    ],
    activityFlows: [
      { id: "flow-edu-1f", label: "1F 实训大厅入口 -> 主控讲台 -> 具身演练区 -> 鸿蒙创客工坊动线", floor: 1, points: [[4800, 9600], [4800, 7400], [4800, 2400], [8400, 2900], [10800, 2900], [11100, 7300]], clearanceMm: 1400, status: "pass" },
      { id: "flow-edu-2f", label: "2F 围合分组研讨 -> 智慧屏路演答辩 -> 导师工坊互动流线", floor: 2, points: [[4900, 7400], [4700, 5200], [4700, 3400], [4600, 1450], [8200, 3200], [10600, 3200]], clearanceMm: 1150, status: "pass" },
    ],
    harmonyDevices: [
      { id: "edu-s2-1f", kind: "control_panel_s2", name: "实训大厅鸿蒙总控屏 S2", model: "HarmonyOS S2", floor: 1, x: 9450, y: 3000, z: 1450, rot: 270, roomName: "1F 具身智能演练大厅" },
      { id: "edu-plc-1f", kind: "plc_host", name: "教学楼 PLC 智能配电主机", model: "PLC Host SE", floor: 1, x: 14350, y: 1200, z: 1250, rot: 270, roomName: "1F 鸿蒙硬件创客工坊" },
      { id: "edu-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏教学协同主屏", model: "Vision V5 Pro", floor: 1, x: 4800, y: 260, z: 1650, rot: 0, roomName: "1F 具身智能演练大厅" },
      { id: "edu-tv-2f", kind: "smart_screen_v5", name: "2F 研讨厅答辩智慧大屏", model: "Vision V5 Pro", floor: 2, x: 4600, y: 260, z: 1600, rot: 0, roomName: "2F 跨学科研讨厅" },
      { id: "edu-sx-2f", kind: "sound_x", name: "2F 研讨厅空间扩声音箱", model: "Sound X 2024", floor: 2, x: 1400, y: 700, z: 0, rot: 0, roomName: "2F 跨学科研讨厅" },
    ],
    spec: {
      name: "演境 · 360㎡ 高校鸿蒙 AI 与具身智能双层实训中心 (1F)",
      height: 3200,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [15000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 10400, to: 13800, sill: 850, head: 2700 }] },
        { a: [15000, 0], b: [15000, 10400], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 5200, sill: 850, head: 2700 }] },
        { a: [0, 10400], b: [15000, 10400], t: 220, bearing: true, openings: [{ type: "double", from: 4000, to: 5600, into: [4800, 9100] }, { type: "window", from: 6800, to: 9200, sill: 850, head: 2700 }] },
        { a: [0, 0], b: [0, 10400], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 8400, sill: 850, head: 2700 }] },
        { a: [9600, 0], b: [9600, 6200], t: 140, openings: [{ type: "door", from: 2200, to: 3600, into: [8400, 2900] }] },
        { a: [9600, 6200], b: [15000, 6200], t: 140, openings: [{ type: "door", from: 10400, to: 11800, into: [11100, 7300] }] },
      ],
      rooms: [
        { at: [4800, 5200], name: "1F 具身智能仿真与机器人演练大厅", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 90, edgeW: 300, cove: false } },
        { at: [12300, 3100], name: "1F 开源鸿蒙硬件创客工坊", mat: "oak", wallMat: "latexWhite", ceil: { type: "flat", drop: 90, edgeW: 300, cove: false } },
        { at: [12300, 8300], name: "1F 实训楼梯与设备前厅", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 90, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "lectern", name: "AI 实训主控讲台", at: [4800, 1550], rot: 0 },
        { key: "rug", name: "具身机器人演练定位垫区", at: [4800, 5200], rot: 0, w: 3600, d: 3400 },
        { key: "desk", name: "具身仿真开发工位 A1", at: [1650, 3400], rot: 90, w: 1600 },
        { key: "ergonomicChair", name: "开发椅 A1", at: [2550, 3400], rot: 270 },
        { key: "desk", name: "具身仿真开发工位 A2", at: [1650, 6800], rot: 90, w: 1600 },
        { key: "ergonomicChair", name: "开发椅 A2", at: [2550, 6800], rot: 270 },
        { key: "desk", name: "算力监控工作站 B1", at: [7450, 4800], rot: 270, w: 1600 },
        { key: "ergonomicChair", name: "开发椅 B1", at: [6550, 4800], rot: 90 },
        { key: "lockers", name: "机器人模块与传感器储物柜", at: [8850, 7400], rot: 270, w: 1800, opt: { wallAnchored: true } },
        { key: "conferenceTable", name: "鸿蒙开发板联调实验长桌", at: [12300, 3100], rot: 0, w: 2400, d: 1100 },
        { key: "trainingChair", name: "创客工位椅 1", at: [11700, 2100], rot: 0 },
        { key: "trainingChair", name: "创客工位椅 2", at: [12900, 2100], rot: 0 },
        { key: "trainingChair", name: "创客工位椅 3", at: [11700, 4100], rot: 180 },
        { key: "trainingChair", name: "创客工位椅 4", at: [12900, 4100], rot: 180 },
        { key: "displayCabinet", name: "开源鸿蒙硬件教具展柜", at: [14350, 3200], rot: 270, w: 1800, opt: { wallAnchored: true } },
      ],
    },
    upperSpec: {
      name: "演境 · 360㎡ 高校鸿蒙 AI 与具身智能双层实训中心 (2F)",
      height: 2950,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [15000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 10400, to: 13800, sill: 800, head: 2550 }] },
        { a: [15000, 0], b: [15000, 10400], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5200, sill: 800, head: 2550 }] },
        { a: [0, 10400], b: [15000, 10400], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 7800, sill: 700, head: 2550 }] },
        { a: [0, 0], b: [0, 10400], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5400, sill: 800, head: 2550 }] },
        { a: [9200, 0], b: [9200, 6600], t: 140, openings: [{ type: "door", from: 2600, to: 3800, into: [10300, 3200] }] },
        { a: [0, 6600], b: [15000, 6600], t: 140, openings: [{ type: "door", from: 4200, to: 5600, into: [4900, 5400] }, { type: "door", from: 10200, to: 11400, into: [10800, 5400] }] },
      ],
      rooms: [
        { at: [4600, 3300], name: "2F 跨学科研讨与答辩大厅", mat: "oak", wallMat: "latexWhite", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [12100, 3300], name: "2F 导师科研工坊", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [5200, 8500], name: "2F 开放学术咖啡交流廊", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "conferenceTable", name: "跨学科分组研讨大桌 A", at: [3000, 3400], rot: 0, w: 2200, d: 1050 },
        { key: "conferenceTable", name: "跨学科分组研讨大桌 B", at: [6400, 3400], rot: 0, w: 2200, d: 1050 },
        { key: "trainingChair", name: "研讨椅 A1", at: [2500, 2400], rot: 0 },
        { key: "trainingChair", name: "研讨椅 A2", at: [3500, 2400], rot: 0 },
        { key: "trainingChair", name: "研讨椅 A3", at: [2500, 4400], rot: 180 },
        { key: "trainingChair", name: "研讨椅 A4", at: [3500, 4400], rot: 180 },
        { key: "trainingChair", name: "研讨椅 B1", at: [5900, 2400], rot: 0 },
        { key: "trainingChair", name: "研讨椅 B2", at: [6900, 2400], rot: 0 },
        { key: "trainingChair", name: "研讨椅 B3", at: [5900, 4400], rot: 180 },
        { key: "trainingChair", name: "研讨椅 B4", at: [6900, 4400], rot: 180 },
        { key: "lectern", name: "2F 路演答辩讲台", at: [2050, 1150], rot: 0 },
        { key: "bookshelf", name: "学术文献资料墙", at: [750, 3300], rot: 90, w: 2400, opt: { wallAnchored: true } },
        { key: "desk", name: "导师独立科研书桌", at: [12200, 1900], rot: 0, w: 1800 },
        { key: "ergonomicChair", name: "导师工学椅", at: [12200, 2850], rot: 180 },
        { key: "loveseat", name: "学术复盘沙发", at: [12200, 5200], rot: 180 },
        { key: "bookshelf", name: "导师藏书柜", at: [14350, 2600], rot: 270, w: 2000, opt: { wallAnchored: true } },
        { key: "sofa", name: "交流廊休闲沙发", at: [3200, 8750], rot: 180, w: 2400 },
        { key: "coffeeTable", name: "交流廊圆角长几", at: [3200, 7650], rot: 0 },
        { key: "bigPlant", name: "交流廊琴叶榕", at: [1050, 9450], rot: 0 },
      ],
    },
  },

  // 6. 280㎡ 鸿蒙智家旗舰体验展厅与智慧办公空间 (Commercial Showroom & Smart Office Flagship)
  {
    id: "commercial-harmony-flagship",
    name: "演境 · 280㎡ 鸿蒙智家旗舰体验厅与智慧办公空间",
    tier: "industry",
    tierLabel: "跨行业旗舰",
    styleId: "modern",
    styleLabel: "商业展厅与智慧办公",
    roomCount: 4,
    areaSummary: "16.0m × 10.6m（169.6㎡ · 全屋 PLC 沉浸体验舱 + 硬件展陈厅 + 智慧会议 + 研发工位）",
    highlights: [
      "商业零售与智慧办公复合场景：前区沉浸体验鸿蒙五模声光帘，后区无缝协作办公",
      "布设双华为中控屏 S2、双智慧屏 V5 Pro、Sound X 空间音频阵列与三区 60GHz 雷达",
      "支持一键切换「归家迎宾 / 影院沉浸 / 专注办公」现场演示商业级空间转化效果",
    ],
    domain: "commercial_showroom",
    anchorTallCabinets: true,
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 1100,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "com-r1", name: "智家客厅主展区雷达", x: 3600, y: 2600, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r2", name: "影院沉浸声学区雷达", x: 3600, y: 7400, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r3", name: "PLC 研发办公区雷达", x: 11800, y: 7400, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r4", name: "智能会议室西侧雷达", x: 10200, y: 2600, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r5", name: "智能会议室东侧雷达", x: 14000, y: 2600, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r6", name: "协作会议室南侧补盲雷达", x: 4200, y: 8800, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "com-r7", name: "智慧研发区南侧补盲雷达", x: 11800, y: 9200, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
      ],
    },
    activityUnits: [
      { id: "xau-com-01", code: "XAU-COM-01", title: "旗舰接待与 PLC 硬件展陈单元", category: "commercial", floor: 1, bounds: { x: 8400, y: 650, w: 7100, d: 4100 }, harmonyMode: "welcome", contracts: ["环形参观通道 ≥1200mm PASS", "展柜开启扇区零阻挡", "高柜防震墙锚固定"], status: "pass" },
      { id: "xau-com-02", code: "XAU-COM-02", title: "98寸五模声光影院沉浸舱单元", category: "commercial", floor: 1, bounds: { x: 750, y: 400, w: 6600, d: 5100 }, harmonyMode: "cinema", contracts: ["智慧屏背光晕染 + Sound X 对称声场", "电动梦幻帘一键联动 PASS"], status: "pass" },
      { id: "xau-com-03", code: "XAU-COM-03", title: "十人 IdeaHub 远程协作会议单元", category: "seminar", floor: 1, bounds: { x: 900, y: 6600, w: 6400, d: 3400 }, harmonyMode: "focus", contracts: ["六席会议椅退椅包络 ≥850mm PASS", "双门扇开启零碰撞"], status: "pass" },
      { id: "xau-com-04", code: "XAU-COM-04", title: "开放智慧研发工位与门扇避让单元", category: "commercial", floor: 1, bounds: { x: 8600, y: 5800, w: 6900, d: 4200 }, harmonyMode: "focus", contracts: ["注入 EXP-HMS 门扇扫掠避让先验", "工学椅与资料高柜净空 PASS"], status: "pass" },
    ],
    activityFlows: [
      { id: "flow-com-loop", label: "商业旗舰环形体验导览主干流线 (入口 -> 硬件展陈 -> 98寸影院舱 -> 智慧会议 -> 研发区)", floor: 1, points: [[11700, 9800], [11800, 6200], [10200, 4000], [6800, 4000], [4100, 5400], [4100, 6800], [8800, 7200], [11700, 9000]], clearanceMm: 1200, status: "pass" },
    ],
    harmonyDevices: [
      { id: "com-s2-1", kind: "control_panel_s2", name: "旗舰展厅主体验墙中控屏 S2", model: "HarmonyOS S2", floor: 1, x: 7850, y: 2400, z: 1450, rot: 270, roomName: "鸿蒙全屋沉浸体验舱" },
      { id: "com-s2-2", kind: "control_panel_s2", name: "智慧会议室场景控制屏 S2", model: "HarmonyOS S2", floor: 1, x: 7850, y: 8200, z: 1450, rot: 270, roomName: "华为智慧屏协作会议室" },
      { id: "com-plc", kind: "plc_host", name: "商用级全屋 PLC 主机展架", model: "PLC Host Pro", floor: 1, x: 15350, y: 1200, z: 1250, rot: 270, roomName: "PLC 智控与硬件展陈厅" },
      { id: "com-tv-1", kind: "smart_screen_v5", name: "华为智慧屏 V5 Pro 98英寸体验屏", model: "Vision V5 Pro", floor: 1, x: 4000, y: 260, z: 1500, rot: 0, roomName: "鸿蒙全屋沉浸体验舱" },
      { id: "com-tv-2", kind: "smart_screen_v5", name: "华为 IdeaHub / 智慧屏会议巨幕", model: "Vision V5 Pro", floor: 1, x: 380, y: 8300, z: 1500, rot: 90, roomName: "华为智慧屏协作会议室" },
      { id: "com-sx-1", kind: "sound_x", name: "华为 Sound X 影院声场左", model: "Sound X 2024", floor: 1, x: 1850, y: 550, z: 0, rot: 0, roomName: "鸿蒙全屋沉浸体验舱" },
      { id: "com-sx-2", kind: "sound_x", name: "华为 Sound X 影院声场右", model: "Sound X 2024", floor: 1, x: 6150, y: 550, z: 0, rot: 0, roomName: "鸿蒙全屋沉浸体验舱" },
    ],
    spec: {
      name: "演境 · 280㎡ 鸿蒙智家旗舰体验厅与智慧办公空间",
      height: 3200,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [16000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 9200, to: 14600, sill: 450, head: 2800 }] },
        { a: [16000, 0], b: [16000, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 6200, to: 9400, sill: 700, head: 2750 }] },
        { a: [0, 10600], b: [16000, 10600], t: 220, bearing: true, openings: [{ type: "double", from: 10800, to: 12600, into: [11700, 9200] }, { type: "window", from: 1600, to: 6400, sill: 650, head: 2700 }] },
        { a: [0, 0], b: [0, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 4800, sill: 450, head: 2800 }] },
        { a: [8000, 0], b: [8000, 10600], t: 140, openings: [{ type: "door", from: 3200, to: 4800, into: [9200, 4000] }, { type: "door", from: 6600, to: 7800, into: [9100, 7200] }] },
        { a: [0, 6000], b: [8000, 6000], t: 140, openings: [{ type: "door", from: 3400, to: 4800, into: [4100, 7100] }] },
        { a: [8000, 5200], b: [16000, 5200], t: 140, openings: [{ type: "door", from: 11000, to: 12600, into: [11800, 6400] }] },
      ],
      rooms: [
        { at: [4000, 3000], name: "鸿蒙全屋沉浸体验舱", mat: "oak", wallMat: "latexWhite", ceil: { type: "edge", drop: 140, edgeW: 380, cove: true } },
        { at: [12000, 2600], name: "PLC 智控与硬件展陈厅", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
        { at: [4000, 8300], name: "华为智慧屏协作会议室", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
        { at: [12000, 7900], name: "开放智慧办公与研发工位", mat: "oak", wallMat: "latexWhite", ceil: { type: "flat", drop: 90, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "tvCabinet", name: "体验舱全景影音地台", at: [4000, 500], rot: 0, w: 3000 },
        { key: "rug", name: "体验舱质感地毯", at: [4000, 3250], rot: 0, w: 3400, d: 2400 },
        { key: "fourSofa", name: "旗舰体验区四人沙发", at: [4000, 4550], rot: 180, w: 3200 },
        { key: "coffeeTable", name: "智能无线充岩板茶几", at: [4000, 2950], rot: 0 },
        { key: "armchair", name: "体验区设计师单椅", at: [1400, 3050], rot: 90 },
        { key: "floorLamp", name: "鸿蒙联动物联落地灯", at: [6450, 4650], rot: 0 },
        { key: "curtain", name: "体验舱电动开合梦幻帘", at: [360, 3000], rot: 90, w: 3400 },
        { key: "counter", name: "鸿蒙智家旗舰接待台", at: [12000, 1450], rot: 0, w: 2800 },
        { key: "displayCabinet", name: "全屋智能传感器展陈柜 A", at: [15250, 2600], rot: 270, w: 2000, opt: { wallAnchored: true } },
        { key: "collectibleCabinet", name: "PLC 智控模块展示柜 B", at: [8700, 1600], rot: 90, w: 1800, opt: { wallAnchored: true } },
        { key: "roundTable", name: "方案洽谈圆桌", at: [11800, 3700], rot: 0 },
        { key: "chair", name: "洽谈椅 1", at: [11050, 3700], rot: 90 },
        { key: "chair", name: "洽谈椅 2", at: [12550, 3700], rot: 270 },
        { key: "conferenceTable", name: "十人远程协作会议长桌", at: [4200, 8300], rot: 0, w: 3200, d: 1300 },
        { key: "officeChair", name: "会议椅 1", at: [3200, 7250], rot: 0 },
        { key: "officeChair", name: "会议椅 2", at: [4200, 7250], rot: 0 },
        { key: "officeChair", name: "会议椅 3", at: [5200, 7250], rot: 0 },
        { key: "officeChair", name: "会议椅 4", at: [3200, 9350], rot: 180 },
        { key: "officeChair", name: "会议椅 5", at: [4200, 9350], rot: 180 },
        { key: "officeChair", name: "会议椅 6", at: [5200, 9350], rot: 180 },
        { key: "desk", name: "智慧研发工位 1", at: [9800, 7350], rot: 0, w: 1600 },
        { key: "ergonomicChair", name: "研发工学椅 1", at: [9800, 8180], rot: 180 },
        { key: "desk", name: "智慧研发工位 2", at: [13800, 7350], rot: 0, w: 1600 },
        { key: "ergonomicChair", name: "研发工学椅 2", at: [13800, 8180], rot: 180 },
        { key: "fileCabinet", name: "办公资料锚固高柜", at: [15250, 8600], rot: 270, w: 1600, opt: { wallAnchored: true } },
        { key: "bigPlant", name: "旗舰展厅大绿植", at: [8900, 9650], rot: 0 },
      ],
    },
  },
];
