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

export interface VoidCutoutSpec {
  x: number;
  y: number;
  w: number;
  d: number;
  label?: string;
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
  voidRect?: VoidCutoutSpec;
  harmonyDevices: HarmonyDeviceSpec[];
  activityUnits?: ExecutableActivityUnitSpec[];
  activityFlows?: ActivityFlowPathSpec[];
}

export const V15_FLAGSHIP_TEMPLATES: V15FlagshipTemplateExt[] = [
  // =========================================================================
  // 1. 265 m² L型退台挑空鸿蒙全屋智能双层空中别墅 (12 Architectural Zones: 7 on 1F + 5 on 2F)
  // =========================================================================
  {
    id: "duplex-harmony-villa",
    name: "265 m² 退台挑空双层别墅",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "modern",
    styleLabel: "现代轻奢 L 型退台复式",
    roomCount: 14,
    areaSummary: "14.4m × 10.8m L型错落双层（265 m² ｜ 14 个生活空间 ｜ 客厅挑空 + 17.2 m² 二层观景露台）",
    highlights: [
      "非方盒 L 型退台双层建筑：含独立玄关、封闭 L 型中厨、瀑布岛台宴会厅、客厅吹拔挑空、长辈房、四分离主卫与星空大露台",
      "室内中轴严苛对位：岩板与胡桃木格栅背景墙、挑空主吊灯、成套烟机灶具双门冰箱与独立浴缸全精度建模",
      "首层与二层动线顺畅衔接，全屋灯光、电动窗帘、智慧大屏与顶装人体感应器自然配合",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 首层挑空会客 / 中西双厨 / 长辈套房 (7区)", "2F 二层主卧套间 / 书房衣帽间 / 观景露台 (7区)"],
    stairwell: { x: 9200, y: 8800, w: 2600, d: 1700, direction: "west", style: "straight" },
    voidRect: { x: 650, y: 650, w: 4200, d: 4000, label: "客厅挑空吹拔" },
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 900,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "villa-r1a", name: "1F 挑空客厅北侧顶装人体感应器", x: 2000, y: 1650, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "villa-r1b", name: "1F 挑空客厅南侧顶装人体感应器", x: 4600, y: 5150, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "villa-r2a", name: "1F 岛台西厨感知顶装人体感应器", x: 7400, y: 1200, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "villa-r2b", name: "1F 宴会餐厅感知顶装人体感应器", x: 9950, y: 5550, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "villa-r3", name: "1F 中厨燃气安防顶装人体感应器", x: 12200, y: 2450, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r4", name: "1F 干湿客卫顶装人体感应器", x: 12200, y: 5950, z: 3100, fovDeg: 360, maxRangeMm: 8500 },
        { id: "villa-r5a", name: "1F 长辈房西侧睡眠顶装人体感应器", x: 1650, y: 7800, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r5b", name: "1F 长辈房东侧起夜顶装人体感应器", x: 3950, y: 9200, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r6", name: "1F 入户玄关迎宾顶装人体感应器", x: 6400, y: 8400, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r7", name: "1F 北向楼梯厅顶装人体感应器", x: 9200, y: 7600, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r8", name: "1F 客厅西南角顶装人体感应器", x: 850, y: 5600, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r9", name: "1F 西厨北角顶装人体感应器", x: 7400, y: 3200, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r10", name: "1F 客卫南侧顶装人体感应器", x: 12400, y: 7100, z: 3100, fovDeg: 360, maxRangeMm: 8500 },
        { id: "villa-r11", name: "1F 长辈房南窗顶装人体感应器", x: 3200, y: 10200, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r12", name: "1F 客厅西北角顶装人体感应器", x: 650, y: 1500, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r13", name: "1F 长辈房西南角顶装人体感应器", x: 850, y: 9850, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "villa-r14", name: "1F 中厨东侧顶装人体感应器", x: 13550, y: 1200, z: 3100, fovDeg: 360, maxRangeMm: 8500 },
        { id: "villa-r15", name: "1F 客卫东侧顶装人体感应器", x: 13550, y: 6150, z: 3100, fovDeg: 360, maxRangeMm: 8500 },
      ],
    },
    harmonyDevices: [
      { id: "hv-s2-1f", kind: "control_panel_s2", name: "华为智能中控屏 S2 (1F 玄关)", model: "HarmonyOS S2", floor: 1, x: 5360, y: 7400, z: 1420, rot: 270, roomName: "1F 入户迎宾玄关厅" },
      { id: "hv-plc-1f", kind: "plc_host", name: "华为全屋智能主机 SE (PLC 网关)", model: "PLC Host SE", floor: 1, x: 7450, y: 9800, z: 1250, rot: 90, roomName: "1F 入户迎宾玄关厅" },
      { id: "hv-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏 V5 Pro 98英寸", model: "Vision V5 Pro", floor: 1, x: 3200, y: 220, z: 1450, rot: 0, roomName: "1F 挑空影音主客厅" },
      { id: "hv-sx-1", kind: "sound_x", name: "华为 Sound X 空间音频 (左声道)", model: "Sound X 2024", floor: 1, x: 1650, y: 480, z: 0, rot: 0, roomName: "1F 挑空影音主客厅" },
      { id: "hv-sx-2", kind: "sound_x", name: "华为 Sound X 空间音频 (右声道)", model: "Sound X 2024", floor: 1, x: 4750, y: 480, z: 0, rot: 0, roomName: "1F 挑空影音主客厅" },
      { id: "hv-rad-elder", kind: "radar_60g", name: "顶装人体感应器 (1F 长辈房)", model: "AI 康养传感器", floor: 1, x: 2600, y: 8400, z: 2980, rot: 0, roomName: "1F 长辈康养套房卧" },
      { id: "hv-s2-2f", kind: "control_panel_s2", name: "华为智能中控屏 Mini (2F 主卧)", model: "HarmonyOS Mini", floor: 2, x: 6560, y: 3900, z: 1400, rot: 270, roomName: "2F 康养全景主卧" },
      { id: "hv-tv-2f", kind: "smart_screen_v5", name: "华为智慧屏 S5 75英寸 (2F 主卧)", model: "Vision S5", floor: 2, x: 10980, y: 2100, z: 1420, rot: 90, roomName: "2F 康养全景主卧" },
      { id: "hv-rad-2f", kind: "radar_60g", name: "顶装人体感应器 (2F 四分离主卫)", model: "AI 康养传感器", floor: 2, x: 12800, y: 5600, z: 2780, rot: 0, roomName: "2F 四分离奢享主卫" },
    ],
    activityUnits: [
      {
        id: "xau-viv-01",
        code: "XAU-VIV-01",
        title: "入户玄关 PLC 迎宾换鞋单元",
        category: "circulation",
        floor: 1,
        bounds: { x: 5400, y: 6600, w: 2000, d: 3800 },
        harmonyMode: "welcome",
        contracts: ["双开门扇 90° 零干涉", "换鞋长凳+玄关柜净空 ≥1050mm", "PLC 归家迎宾灯帘联动"],
        status: "pass",
      },
      {
        id: "xau-viv-02",
        code: "XAU-VIV-02",
        title: "挑空客厅 98寸影院会客单元",
        category: "living",
        floor: 1,
        bounds: { x: 600, y: 450, w: 5300, d: 5400 },
        harmonyMode: "cinema",
        contracts: ["五点中轴对称视距 3.8m", "茶几沙发回游净宽 ≥900mm", "挑空吹拔双层声场通透"],
        status: "pass",
      },
      {
        id: "xau-viv-03",
        code: "XAU-VIV-03",
        title: "瀑布岛台与中西双厨家宴单元",
        category: "living",
        floor: 1,
        bounds: { x: 6700, y: 500, w: 7200, d: 5400 },
        harmonyMode: "welcome",
        contracts: ["中厨推拉玻璃门隔油烟", "六人宴会退椅净空 ≥850mm", "法式四门冰箱开门零阻挡"],
        status: "pass",
      },
      {
        id: "xau-viv-04",
        code: "XAU-VIV-04",
        title: "首层长辈康养无障碍起夜单元",
        category: "eldercare",
        floor: 1,
        bounds: { x: 450, y: 6700, w: 4400, d: 3700 },
        harmonyMode: "night_care",
        contracts: ["Ø1500mm 轮椅回转达标", "顶装睡眠感应全覆盖", "免爬楼首层静谧安置"],
        status: "pass",
      },
      {
        id: "xau-viv-05",
        code: "XAU-VIV-05",
        title: "2F 奢享主卧衣帽与四分离卫浴单元",
        category: "eldercare",
        floor: 2,
        bounds: { x: 6650, y: 450, w: 7400, d: 6800 },
        harmonyMode: "night_care",
        contracts: ["主卧-衣帽-主卫洄游动线", "独立浴缸+步入淋浴干湿分离", "双台盆早晚洗漱零冲突"],
        status: "pass",
      },
      {
        id: "xau-viv-06",
        code: "XAU-VIV-06",
        title: "2F 云端书房与退台星空露台单元",
        category: "seminar",
        floor: 2,
        bounds: { x: 400, y: 6600, w: 6900, d: 3900 },
        harmonyMode: "focus",
        contracts: ["5000K 国AA读写护眼光", "书房直通南向玻璃栏杆大露台", "高书柜 L 型防震墙锚"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-viv-1f",
        label: "1F 入户迎宾 -> 挑空客厅 -> 岛台西厨 -> 封闭中厨 -> 长辈卧房 -> 登楼梯厅",
        floor: 1,
        points: [
          [6400, 9900],
          [6400, 7400],
          [6400, 5600],
          [3200, 5600],
          [3200, 3400],
          [6400, 3400],
          [8600, 3100],
          [11600, 2200],
          [8600, 5400],
          [4200, 7600],
          [8200, 7600],
          [10200, 8800],
        ],
        clearanceMm: 950,
        status: "pass",
      },
      {
        id: "flow-viv-2f",
        label: "2F 楼梯平台 -> 挑空玻璃观景廊 -> 主卧套间 -> 步入衣帽间 -> 云端书房 -> 星空露台",
        floor: 2,
        points: [
          [8000, 7200],
          [5800, 6000],
          [5800, 4650],
          [8800, 4650],
          [12200, 2200],
          [8800, 4650],
          [5800, 7200],
          [3400, 7400],
          [3800, 9600],
        ],
        clearanceMm: 950,
        status: "pass",
      },
    ],
    spec: {
      name: "265 m² 鸿蒙全屋智能双层空中别墅",
      height: 3150,
      phase: "renovate",
      autoElec: false,
      walls: [
        // North exterior walls (split by room so accents stay strictly per-room)
        { a: [0, 0], b: [6400, 0], t: 220, bearing: true, accent: "sinteredStone" },
        { a: [6400, 0], b: [10800, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7300, to: 9900, sill: 650, head: 2750 }] },
        { a: [10800, 0], b: [14400, 0], t: 220, bearing: true },
        // L-shaped East & SE notch exterior walls
        { a: [14400, 0], b: [14400, 4200], t: 220, bearing: true, openings: [{ type: "window", from: 3250, to: 3950, sill: 1250, head: 2500 }] },
        { a: [14400, 4200], b: [14400, 7600], t: 220, bearing: true },
        { a: [14400, 7600], b: [10800, 7600], t: 220, bearing: true, openings: [{ type: "window", from: 11500, to: 12600, sill: 1250, head: 2500 }] },
        { a: [10800, 7600], b: [10800, 10800], t: 220, bearing: true },
        // South exterior walls
        { a: [7600, 10800], b: [10800, 10800], t: 220, bearing: true, openings: [{ type: "window", from: 8300, to: 10100, sill: 750, head: 2650 }] },
        { a: [5200, 10800], b: [7600, 10800], t: 220, bearing: true, openings: [{ type: "double", from: 5800, to: 7000, into: [6400, 9600] }] },
        { a: [0, 10800], b: [5200, 10800], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 3800, sill: 600, head: 2650 }] },
        // West exterior walls
        { a: [0, 6400], b: [0, 10800], t: 220, bearing: true },
        { a: [0, 0], b: [0, 6400], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 5200, sill: 350, head: 2800 }] },
        // Interior partitions
        { a: [6400, 0], b: [6400, 6400], t: 160, openings: [{ type: "sliding", from: 2200, to: 4400 }] },
        { a: [10800, 0], b: [10800, 4200], t: 160, openings: [{ type: "sliding", from: 1500, to: 2900 }] },
        { a: [10800, 4200], b: [14400, 4200], t: 160 },
        { a: [10800, 4200], b: [10800, 7600], t: 160, openings: [{ type: "door", from: 5300, to: 6200, into: [11700, 5750] }] },
        { a: [0, 6400], b: [5200, 6400], t: 180, accent: "walnutSlats" },
        { a: [5200, 6400], b: [7600, 6400], t: 160, openings: [{ type: "sliding", from: 5750, to: 7050 }] },
        { a: [7600, 6400], b: [10800, 6400], t: 160, openings: [{ type: "sliding", from: 9450, to: 10550 }] },
        { a: [5200, 6400], b: [5200, 10800], t: 160, openings: [{ type: "door", from: 7050, to: 7950, into: [4300, 7500] }] },
        { a: [7600, 6400], b: [7600, 10800], t: 160, openings: [{ type: "sliding", from: 7050, to: 8150 }] },
      ],
      rooms: [
        { at: [3200, 3200], name: "1F 挑空影音主客厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [8600, 3200], name: "1F 社交岛台与宴会厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 320, cove: true } },
        { at: [12600, 2100], name: "1F 封闭式 L 型中厨", mat: "matteTile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
        { at: [12600, 5900], name: "1F 干湿分离客卫", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
        { at: [2600, 8600], name: "1F 长辈康养套房卧", mat: "softOak", wallMat: "latexWarm", ceil: { type: "edge", drop: 100, edgeW: 300, cove: true } },
        { at: [6400, 8600], name: "1F 入户迎宾玄关厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 280, cove: true } },
        { at: [9200, 7400], name: "1F 北向阳光折跑梯厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "none" } },
      ],
      furniture: [
        // Zone 1: Double-height Living Room (strictly co-axial along x = 3200)
        { key: "cabTV", name: "悬空岩板电视柜", at: [3200, 360], rot: 0, w: 2600, d: 420, h: 420 },
        { key: "rug", name: "客厅比利时剑麻地毯", at: [3200, 2950], rot: 0, w: 3800, d: 2800 },
        { key: "coffeeTable", name: "客厅奢石主茶几", at: [3200, 2850], rot: 0, w: 1350, d: 700, h: 390 },
        { key: "fourSofa", name: "意式模块羽绒主沙发", at: [3200, 4450], rot: 180, w: 3000, d: 1020, h: 820 },
        { key: "armchair", name: "西侧扶手单椅", at: [1150, 2900], rot: 270 },
        { key: "armchair", name: "东侧扶手单椅", at: [5050, 1650], rot: 45 },
        { key: "sideTable", name: "沙发东侧边几", at: [5050, 4450], rot: 0 },
        { key: "floorLamp", name: "客厅艺术亚麻落地灯", at: [1150, 4650], rot: 0 },
        { key: "chandelier", name: "挑空水晶艺术主吊灯", at: [3200, 2850], z: 2450, rot: 0, w: 1200, d: 1200, h: 650, placement: "ceiling" },
        { key: "curtain", name: "客厅西幕墙电动纱帘", at: [220, 3200], rot: 270, w: 3800 },
        { key: "bigPlant", name: "客厅琴叶榕景观树", at: [850, 780], rot: 0 },
        { key: "floorVase", name: "电视墙艺术落地陶瓶", at: [5450, 520], rot: 0 },

        // Zone 2: Waterfall Island & 8-Seat Banquet Dining (co-axial along x = 8600)
        { key: "kitchenIsland", name: "雅士白瀑布岩板社交岛台", at: [8800, 1350], rot: 0, w: 2000, d: 850, h: 900 },
        { key: "barStool", name: "岛台皮质高脚凳左", at: [8350, 2050], rot: 180 },
        { key: "barStool", name: "岛台皮质高脚凳右", at: [9250, 2050], rot: 180 },
        { key: "longTable", name: "六人奢石宴会餐桌", at: [8400, 4250], rot: 0, w: 1900, d: 900, h: 750 },
        { key: "chair", name: "宴会餐椅 N1", at: [7900, 3520], rot: 0 },
        { key: "chair", name: "宴会餐椅 N2", at: [8900, 3520], rot: 0 },
        { key: "chair", name: "宴会餐椅 S1", at: [7900, 4980], rot: 180 },
        { key: "chair", name: "宴会餐椅 S2", at: [8900, 4980], rot: 180 },
        { key: "wineCabinet", name: "奢石备餐恒温酒柜", at: [6740, 950], rot: 270, w: 1000, d: 420, h: 2050 },
        { key: "chandelier", name: "宴会厅悬浮艺术吊灯", at: [8600, 4450], z: 2250, rot: 0, w: 1050, d: 1050, h: 520, placement: "ceiling" },
        { key: "curtain", name: "西厨北窗电动梦幻帘", at: [8600, 200], rot: 0, w: 2600 },

        // Zone 3: Enclosed Chinese L-Kitchen
        { key: "counter", name: "中厨岩板双灶洗切主台", at: [12550, 440], rot: 0, w: 2500, d: 600, h: 880 },
        { key: "hood", name: "中厨大吸力玻璃烟机", at: [11950, 380], z: 1680, rot: 0, w: 900, d: 500, h: 540 },
        { key: "cabWall", name: "中厨储物吊柜", at: [11040, 3450], z: 1720, rot: 270, w: 960, d: 340, h: 680 },
        { key: "tallOven", name: "嵌入式微蒸烤高柜", at: [13960, 1750], rot: 90, w: 620, d: 600, h: 2150 },
        { key: "fridgeFrench", name: "法式四门嵌入式冰吧冰箱", at: [13920, 2750], rot: 90, w: 860, d: 700, h: 1900 },

        // Zone 4: Dry-Wet Guest Bathroom
        { key: "vanity", name: "客卫岩板台盆柜", at: [12250, 4580], rot: 0, w: 1100, d: 500, h: 850 },
        { key: "mirrorCabinet", name: "客卫智能除雾镜柜", at: [12250, 4360], z: 1250, rot: 0, w: 1050, d: 150, h: 700 },
        { key: "toilet", name: "客卫一体智能马桶", at: [13920, 5450], rot: 90 },
        { key: "shower", name: "客卫极窄黑框步入淋浴房", at: [13780, 6960], rot: 180, w: 1000, d: 1000, h: 2000 },

        // Zone 5: 1F Elder Care Suite Bedroom (co-axial along x = 2500)
        { key: "bed18", name: "长辈护脊适老双人床", at: [2500, 7650], rot: 0 },
        { key: "nightstand", name: "长辈房左床头柜", at: [1320, 6820], rot: 0 },
        { key: "nightstand", name: "长辈房右床头柜", at: [3680, 6820], rot: 0 },
        { key: "cabSlide", name: "长辈房静音推拉衣柜", at: [460, 9200], rot: 270, w: 1800, d: 600, h: 2400 },
        { key: "readingChair", name: "南窗阳光阅读单椅", at: [1850, 9850], rot: 180 },
        { key: "curtain", name: "长辈房南向遮光窗帘", at: [2500, 10600], rot: 180, w: 2800 },

        // Zone 6: Grand Entrance Foyer
        { key: "shoeCabinet", name: "玄关迎宾鞋柜", at: [5500, 8850], rot: 270, w: 1050, d: 350, h: 1000 },
        { key: "entryBench", name: "玄关羔羊毛换鞋长凳", at: [7280, 9150], rot: 90, w: 1000, d: 350, h: 450 },
        { key: "consoleTable", name: "端景艺术条案", at: [8650, 6750], rot: 0, w: 1050, d: 340, h: 800 },
        { key: "doormat", name: "入户防滑迎宾地垫", at: [6400, 10250], rot: 0, w: 1100, d: 650 },
      ],
    },
    upperSpec: {
      name: "2F 二层奢享主卧四分离套间与退台星空大露台",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        // North exterior walls
        { a: [0, 0], b: [6400, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4600, sill: 400, head: 2550 }] },
        { a: [6400, 0], b: [11200, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7500, to: 10300, sill: 550, head: 2550 }] },
        { a: [11200, 0], b: [14400, 0], t: 220, bearing: true },
        // East & SE notch exterior walls
        { a: [14400, 0], b: [14400, 3600], t: 220, bearing: true, openings: [{ type: "window", from: 1000, to: 2600, sill: 850, head: 2450 }] },
        { a: [14400, 3600], b: [14400, 7600], t: 220, bearing: true, openings: [{ type: "window", from: 4800, to: 6400, sill: 950, head: 2450 }] },
        { a: [14400, 7600], b: [10800, 7600], t: 220, bearing: true },
        { a: [10800, 7600], b: [10800, 10800], t: 220, bearing: true },
        { a: [7600, 10800], b: [10800, 10800], t: 220, bearing: true, openings: [{ type: "window", from: 8300, to: 10100, sill: 850, head: 2450 }] },
        // Recessed South Sky-Terrace Tempered-Glass Balustrades!
        { a: [0, 10800], b: [7600, 10800], t: 120, balustrade: true, h: 1080 },
        { a: [0, 8400], b: [0, 10800], t: 120, balustrade: true, h: 1080 },
        { a: [7600, 8400], b: [7600, 10800], t: 180, openings: [{ type: "sliding", from: 9000, to: 10200 }] },
        // West indoor exterior walls
        { a: [0, 6400], b: [0, 8400], t: 220, bearing: true, openings: [{ type: "window", from: 6800, to: 8000, sill: 750, head: 2450 }] },
        { a: [0, 0], b: [0, 6400], t: 220, bearing: true },
        // Interior 2F partitions
        { a: [6400, 0], b: [6400, 5600], t: 180, accent: "walnutSlats", openings: [{ type: "door", from: 4300, to: 5250, into: [7400, 4750] }] },
        { a: [6400, 5600], b: [11200, 5600], t: 160 },
        { a: [6400, 5600], b: [6400, 8400], t: 160, openings: [{ type: "sliding", from: 6650, to: 7850 }] },
        { a: [11200, 0], b: [11200, 3600], t: 160, openings: [{ type: "sliding", from: 1200, to: 2400 }] },
        { a: [11200, 3600], b: [14400, 3600], t: 160 },
        { a: [11200, 3600], b: [11200, 7600], t: 160, openings: [{ type: "door", from: 4200, to: 5100, into: [12100, 4650] }] },
        { a: [0, 6400], b: [6400, 6400], t: 160, openings: [{ type: "sliding", from: 4900, to: 6100 }] },
        { a: [0, 8400], b: [7600, 8400], t: 200, openings: [{ type: "sliding", from: 4650, to: 6050 }] },
      ],
      rooms: [
        { at: [5900, 3200], name: "2F 挑空玻璃观景回廊", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [8600, 7000], name: "2F 楼梯艺术过厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [8800, 2600], name: "2F 康养全景主卧", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 320, cove: true } },
        { at: [12800, 1800], name: "2F 步入式衣帽间", mat: "herring", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 240, cove: true } },
        { at: [12800, 5600], name: "2F 四分离奢享主卫", mat: "marble", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
        { at: [3200, 7400], name: "2F 全景云端书房", mat: "walnut", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 260, cove: true } },
        { at: [3800, 9600], name: "2F 南向退台星空大露台", mat: "terrace", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        // 2F Master Suite (co-axial along y = 2100, headboard on walnutSlats x = 6400)
        { key: "kingBed", name: "主卧意式真皮大床", at: [7700, 2100], rot: 270 },
        { key: "nightstand", name: "床头柜左", at: [6760, 740], rot: 270 },
        { key: "nightstand", name: "床头柜右", at: [6760, 3460], rot: 270 },
        { key: "rug", name: "主卧羊毛静谧地毯", at: [8350, 2100], rot: 90, w: 2800, d: 2400 },
        { key: "cabTV", name: "视听矮柜", at: [10820, 2100], rot: 90, w: 2000, d: 400, h: 420 },
        { key: "chandelier", name: "主卧环形柔光吊灯", at: [8800, 2100], z: 2200, rot: 0, w: 960, d: 960, h: 480, placement: "ceiling" },
        { key: "curtain", name: "主卧北向全景电动窗帘", at: [8900, 200], rot: 0, w: 2800 },

        // 2F Walk-in Closet
        { key: "cabWardrobe", name: "衣帽间高定玻璃衣柜", at: [12800, 420], rot: 0, w: 2300, d: 600, h: 2500 },
        { key: "island", name: "衣帽间中岛首饰台", at: [12800, 1800], rot: 0, w: 1200, d: 580, h: 880 },
        { key: "dresser", name: "梳妆台", at: [12650, 3220], rot: 180, w: 1100, d: 450, h: 750 },
        { key: "stool", name: "梳妆圆凳", at: [12650, 2620], rot: 0 },
        { key: "mirror", name: "衣帽间全身穿衣镜", at: [14120, 2950], rot: 90 },

        // 2F 4-Piece Master Bathroom (Double Vanity + Freestanding Tub + Walk-In Shower + Smart Toilet)
        { key: "doubleVanity", name: "主卫双盆奢石浴室柜", at: [12650, 3960], rot: 0, w: 1400, d: 540, h: 850 },
        { key: "mirrorCabinet", name: "主卫双联智能美妆镜柜", at: [12650, 3740], z: 1250, rot: 0, w: 1350, d: 150, h: 700 },
        { key: "freeTub", name: "主卫独立鹅卵石浸泡浴缸", at: [13720, 5450], rot: 90, w: 1650, d: 780, h: 620 },
        { key: "toilet", name: "主卫智能感应一体马桶", at: [11680, 6850], rot: 270 },
        { key: "shower", name: "主卫零高差黑框淋浴房", at: [13760, 6960], rot: 180, w: 1000, d: 1000, h: 2000 },

        // 2F Cloud Study
        { key: "bookshelf", name: "书房通顶藏书架 A", at: [1450, 6680], rot: 0, w: 1100, d: 360, h: 2150 },
        { key: "bookshelf", name: "书房通顶藏书架 B", at: [2650, 6680], rot: 0, w: 1100, d: 360, h: 2150 },
        { key: "officeDesk", name: "行政研学大书桌", at: [2050, 7650], rot: 180, w: 1600, d: 720, h: 750 },
        { key: "ergonomicChair", name: "人体工学研学椅", at: [2050, 7080], rot: 0 },
        { key: "consoleTable", name: "挑空廊端景台", at: [5950, 2200], rot: 90, w: 1100, d: 340, h: 800 },

        // 2F Recessed South Sky Terrace (Open-air teak deck + glass balustrades)
        { key: "parasol", name: "星空露台遮阳伞休闲组", at: [2000, 9650], rot: 0, w: 2000, d: 1850, h: 2350 },
        { key: "sunLounger", name: "露台观景休闲躺椅", at: [6250, 9850], rot: 90 },
        { key: "bigPlant", name: "露台罗汉松景观盆栽左", at: [620, 9000], rot: 0 },
        { key: "bigPlant", name: "露台橄榄树景观盆栽右", at: [6950, 10200], rot: 0 },
      ],
    },
  },

  // =========================================================================
  // 2. 240 m² 新中式 L 型合院双层禅意雅墅 (9 Architectural Zones: 5 on 1F + 4 on 2F)
  // =========================================================================
  {
    id: "duplex-chinese-courtyard",
    name: "演境 · 240 m² 新中式 L 型合院竹影双层雅墅",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "chinese",
    styleLabel: "新中式合院复式",
    roomCount: 9,
    areaSummary: "13.6m × 10.2m L型合院双层（240 m² | 9大礼序分区 | 影壁门厅+正堂茶室+二层观竹退台）",
    highlights: [
      "东方合院 L 型非方盒建筑：东北角内退竹影合院，1F 影壁门厅、博古正堂、水墨茶室、家宴中厨、客卫五区礼序分明",
      "乌金胡桃木格栅背景墙与中式博古架、罗汉床、茶台官帽椅严格中轴对称，2F 设禅意主卧、泡池主卫、琴书画斋与观竹露台",
      "预置中式暖光氛围照明、墙面智能面板与双层合院游园走动路线",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 首层影壁门厅与正堂茶宴层 (5区)", "2F 二层东方主卧书斋与观竹退台层 (4区)"],
    stairwell: { x: 11600, y: 8800, w: 2600, d: 1700, direction: "west", style: "straight" },
    harmonyDevices: [
      { id: "cn-s2-1f", kind: "control_panel_s2", name: "华为中控屏 S2 (影壁玄关)", model: "HarmonyOS S2", floor: 1, x: 5250, y: 8200, z: 1400, rot: 90, roomName: "1F 影壁迎宾门厅" },
      { id: "cn-plc-1f", kind: "plc_host", name: "华为全屋智能主机 (PLC)", model: "PLC Host", floor: 1, x: 7450, y: 9800, z: 1200, rot: 180, roomName: "1F 影壁迎宾门厅" },
      { id: "cn-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏 V5 85寸 (正堂)", model: "Vision V5", floor: 1, x: 3100, y: 220, z: 1420, rot: 0, roomName: "1F 博古正堂客厅" },
      { id: "cn-sx-1f", kind: "sound_x", name: "华为 Sound X 琉璃金", model: "Sound X", floor: 1, x: 1550, y: 480, z: 0, rot: 0, roomName: "1F 博古正堂客厅" },
      { id: "cn-rad-2f", kind: "radar_60g", name: "顶装人体感应器 (2F 主卧)", model: "AI 康养传感器", floor: 2, x: 3100, y: 2800, z: 2780, rot: 0, roomName: "2F 东方禅意主卧" },
    ],
    activityFlows: [
      {
        id: "flow-cn-1f",
        label: "1F 影壁门厅 -> 博古正堂 -> 水墨茶室 -> 团圆膳厅 -> 登楼梯厅",
        floor: 1,
        points: [[6400, 9400], [6400, 7200], [3100, 4800], [3100, 7800], [8200, 5200], [11600, 8800]],
        clearanceMm: 950,
        status: "pass",
      },
      {
        id: "flow-cn-2f",
        label: "2F 梯厅 -> 琴书画斋 -> 东方禅意主卧 -> 观竹退台露台",
        floor: 2,
        points: [[9600, 7600], [8200, 5200], [3100, 4200], [3100, 8800]],
        clearanceMm: 950,
        status: "pass",
      },
    ],
    spec: {
      name: "1F 首层新中式合院正堂茶宴层",
      height: 3100,
      phase: "renovate",
      autoElec: false,
      walls: [
        // L-shaped outer walls (NE bamboo courtyard cut out at x: 10200..13600, y: 0..3800)
        { a: [0, 0], b: [6200, 0], t: 220, bearing: true, accent: "walnutSlats" },
        { a: [6200, 0], b: [10200, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7000, to: 9400, sill: 650, head: 2650 }] },
        { a: [10200, 0], b: [10200, 3800], t: 220, bearing: true, openings: [{ type: "window", from: 1000, to: 2800, sill: 650, head: 2650 }] },
        { a: [10200, 3800], b: [13600, 3800], t: 220, bearing: true },
        { a: [13600, 3800], b: [13600, 7000], t: 220, bearing: true, openings: [{ type: "window", from: 4100, to: 4850, sill: 1250, head: 2500 }] },
        { a: [13600, 7000], b: [13600, 10200], t: 220, bearing: true, openings: [{ type: "window", from: 7800, to: 9400, sill: 950, head: 2500 }] },
        { a: [8000, 10200], b: [13600, 10200], t: 220, bearing: true },
        { a: [5000, 10200], b: [8000, 10200], t: 220, bearing: true, openings: [{ type: "double", from: 5800, to: 7200, into: [6500, 9000] }] },
        { a: [0, 10200], b: [5000, 10200], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 3800, sill: 550, head: 2600 }] },
        { a: [0, 6000], b: [0, 10200], t: 220, bearing: true },
        { a: [0, 0], b: [0, 6000], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 4800, sill: 450, head: 2650 }] },
        // Interior partitions
        { a: [6200, 0], b: [6200, 6400], t: 160, openings: [{ type: "sliding", from: 2200, to: 4400 }] },
        { a: [0, 6000], b: [5000, 6000], t: 160, openings: [{ type: "sliding", from: 1700, to: 3500 }] },
        { a: [5000, 6000], b: [5000, 10200], t: 160, openings: [{ type: "door", from: 8450, to: 9350, into: [4100, 8900] }] },
        { a: [5000, 6400], b: [8000, 6400], t: 160, openings: [{ type: "sliding", from: 5850, to: 6750 }] },
        { a: [8000, 6400], b: [13600, 6400], t: 160, openings: [{ type: "sliding", from: 8600, to: 10200 }] },
        { a: [8000, 6400], b: [8000, 10200], t: 160, openings: [{ type: "door", from: 8850, to: 9750, into: [8900, 9300] }] },
      ],
      rooms: [
        { at: [3100, 3000], name: "1F 博古正堂客厅", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [2500, 8100], name: "1F 水墨禅意茶室", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 300, cove: true } },
        { at: [6500, 8300], name: "1F 影壁迎宾门厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 280, cove: true } },
        { at: [8600, 3400], name: "1F 家宴膳厅与中厨", mat: "matteTile", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 280, cove: true } },
        { at: [10800, 8300], name: "1F 客卫与折跑楼梯厅", mat: "tile", wallMat: "latexWarm", ceil: { type: "none" } },
      ],
      furniture: [
        // Main Hall (co-axial x = 3100)
        { key: "tvCabinet", name: "乌金木正堂地柜", at: [3100, 380], rot: 0, w: 2200, d: 420, h: 460 },
        { key: "rug", name: "水墨远山手工毯", at: [3100, 2850], rot: 0, w: 3400, d: 2500 },
        { key: "coffeeTable", name: "新中式方正大茶几", at: [3100, 2800], rot: 0 },
        { key: "fourSofa", name: "新中式紫檀布艺主沙发", at: [3100, 4300], rot: 180 },
        { key: "armchair", name: "正堂左圈椅", at: [1150, 2850], rot: 270 },
        { key: "armchair", name: "正堂右圈椅", at: [5050, 2850], rot: 90 },
        { key: "displayCabinet", name: "正堂珍玩博古架", at: [5650, 520], rot: 0 },
        { key: "chandelier", name: "正堂羊皮宫灯吊灯", at: [3100, 2850], z: 2300, rot: 0, w: 1050, d: 1050, h: 550, placement: "ceiling" },
        { key: "curtain", name: "正堂西窗棉麻纱帘", at: [220, 3000], rot: 270, w: 3400 },
        // Tea Room
        { key: "teaTable", name: "宋式胡桃木大茶台", at: [2400, 8000], rot: 0 },
        { key: "armDiningChair", name: "主泡官帽椅", at: [2400, 7150], rot: 0 },
        { key: "chair", name: "品茗客椅左", at: [1850, 8820], rot: 180 },
        { key: "chair", name: "品茗客椅右", at: [2950, 8820], rot: 180 },
        { key: "dayBed", name: "禅意罗汉卧榻", at: [620, 8100], rot: 270 },
        // Foyer
        { key: "consoleTable", name: "影壁迎宾端景案", at: [5400, 7250], rot: 270, w: 1000, d: 340, h: 800 },
        { key: "shoeCabinet", name: "门厅格栅鞋柜", at: [7620, 7650], rot: 90, w: 1050, d: 350, h: 1000 },
        // Banquet & Kitchen
        { key: "roundTable", name: "合院十人团圆圆桌", at: [8200, 2450], rot: 0, w: 1450, d: 1450, h: 750 },
        { key: "chair", name: "团圆餐椅北", at: [8200, 1420], rot: 0 },
        { key: "chair", name: "团圆餐椅南", at: [8200, 3480], rot: 180 },
        { key: "chair", name: "团圆餐椅西", at: [7170, 2450], rot: 270 },
        { key: "chair", name: "团圆餐椅东", at: [9230, 2450], rot: 90 },
        { key: "counter", name: "中厨双灶洗切橱柜", at: [11900, 4250], rot: 0, w: 2400, d: 600, h: 880 },
        { key: "hood", name: "中式深腔油烟机", at: [11350, 4180], z: 1680, rot: 0 },
        { key: "cabWall", name: "中厨实木格栅吊柜", at: [12450, 4050], z: 1650, rot: 0, w: 1200, d: 350, h: 720, placement: "wall" },
        { key: "fridgeDouble", name: "嵌入式对开门冰箱", at: [13120, 5450], rot: 90 },
        // Guest Washroom & Stair Hall
        { key: "vanity", name: "客卫青石洗手台", at: [9200, 9720], rot: 180 },
        { key: "toilet", name: "客卫智能马桶", at: [8420, 9650], rot: 180 },
      ],
    },
    upperSpec: {
      name: "2F 二层东方禅意主卧与观竹退台层",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [6200, 0], t: 220, bearing: true, accent: "walnutSlats" },
        { a: [6200, 0], b: [10200, 0], t: 220, bearing: true },
        { a: [10200, 0], b: [10200, 3800], t: 220, bearing: true, openings: [{ type: "window", from: 450, to: 1150, sill: 1250, head: 2450 }] },
        { a: [10200, 3800], b: [13600, 3800], t: 220, bearing: true },
        { a: [13600, 3800], b: [13600, 10200], t: 220, bearing: true, openings: [{ type: "window", from: 5000, to: 6800, sill: 850, head: 2450 }] },
        { a: [6200, 10200], b: [13600, 10200], t: 220, bearing: true },
        // South bamboo sky terrace glass balustrade!
        { a: [0, 10200], b: [6200, 10200], t: 120, balustrade: true, h: 1080 },
        { a: [0, 7200], b: [0, 10200], t: 120, balustrade: true, h: 1080 },
        { a: [0, 0], b: [0, 7200], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 4800, sill: 550, head: 2500 }] },
        // Interior 2F walls
        { a: [6200, 0], b: [6200, 7200], t: 160, openings: [{ type: "door", from: 5400, to: 6350, into: [5200, 5850] }] },
        { a: [6200, 7200], b: [6200, 10200], t: 180, openings: [{ type: "sliding", from: 8000, to: 9400 }] },
        { a: [0, 7200], b: [6200, 7200], t: 200, openings: [{ type: "sliding", from: 2000, to: 4200 }] },
        { a: [6200, 3800], b: [10200, 3800], t: 160, openings: [{ type: "door", from: 6550, to: 7450, into: [7000, 2900] }] },
      ],
      rooms: [
        { at: [3100, 3600], name: "2F 东方禅意主卧", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 300, cove: true } },
        { at: [8200, 1900], name: "2F 泡池主卫与衣帽厅", mat: "marble", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
        { at: [9600, 6800], name: "2F 琴书画斋与梯厅", mat: "walnut", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 260, cove: true } },
        { at: [3100, 8700], name: "2F 观景竹影退台露台", mat: "terrace", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        { key: "bed18", name: "东方格栅实木主床", at: [3100, 1350], rot: 0 },
        { key: "nightstand", name: "主卧左床头柜", at: [1920, 520], rot: 0 },
        { key: "nightstand", name: "主卧右床头柜", at: [4280, 520], rot: 0 },
        { key: "rug", name: "主卧素雅剑麻毯", at: [3100, 2000], rot: 0, w: 2800, d: 2200 },
        { key: "cabSlide", name: "主卧胡桃木衣柜", at: [5760, 2400], rot: 90, w: 2000, d: 600, h: 2450 },
        { key: "tvCabinet", name: "主卧端景电视柜", at: [3100, 6720], rot: 180 },
        // Master Bath
        { key: "doubleVanity", name: "主卫双盆洗手台", at: [7500, 440], rot: 0 },
        { key: "freeTub", name: "主卫观景独立浴缸", at: [9450, 1850], rot: 90 },
        { key: "toilet", name: "主卫智能马桶", at: [9650, 3150], rot: 90 },
        // Study
        { key: "desk", name: "书斋紫檀画案", at: [8400, 5400], rot: 0, w: 1600, d: 720, h: 760 },
        { key: "armDiningChair", name: "书斋太师椅", at: [8400, 6220], rot: 180 },
        { key: "bookshelf", name: "书斋博古藏书架", at: [9150, 4180], rot: 0, w: 1300, d: 350, h: 2150 },
        // Bamboo Sky Terrace
        { key: "outdoorSet", name: "露台观竹茶席组", at: [2400, 8750], rot: 0 },
        { key: "bigPlant", name: "露台翠竹景观左", at: [650, 9550], rot: 0 },
        { key: "bigPlant", name: "露台迎客松景观右", at: [5450, 9550], rot: 0 },
      ],
    },
  },

  // =========================================================================
  // 3. 210 m² 法式奶油挑空艺术跃层大宅 (8 Architectural Zones: 4 on 1F + 4 on 2F)
  // =========================================================================
  {
    id: "duplex-cream-loft",
    name: "演境 · 210 m² 法式奶油挑空艺术跃层花园大宅",
    tier: "duplex",
    tierLabel: "双层立体建筑",
    styleId: "cream",
    styleLabel: "法式奶油挑空跃层",
    roomCount: 8,
    areaSummary: "12.8m × 9.8m 挑空退台跃层（210 m² | 8大法式分区 | 鼠尾草绿护墙板+挑空沙龙+花园露台）",
    highlights: [
      "法式艺术挑空跃层：1F 法式护墙玄关、吹拔奶油沙龙客厅、瀑布岛台餐厨、精致客卫；2F 挑空画廊、法式主卧、鹅卵石浴缸主卫与阳光花园露台",
      "全屋搭载法式线条护墙板（法式鼠尾草护墙）、圆润羊羔绒弧形沙发、立式钢琴、抛物线钓鱼灯与双层柔光纱帘",
      "内置四种居家柔和光影场景，首层与二层日常走动及门柜开合均顺畅宽裕",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    levelNames: ["1F 首层法式挑空沙龙与瀑布岛台餐厨 (4区)", "2F 二层法式主卧美妆浴缸套间与花园露台 (4区)"],
    stairwell: { x: 10600, y: 8400, w: 2500, d: 1650, direction: "west", style: "straight" },
    voidRect: { x: 700, y: 700, w: 4200, d: 4000, label: "法式沙龙挑空" },
    harmonyDevices: [
      { id: "cr-s2-1f", kind: "control_panel_s2", name: "华为中控屏 S2 (法式玄关)", model: "HarmonyOS S2", floor: 1, x: 5850, y: 7200, z: 1400, rot: 270, roomName: "1F 法式护墙玄关厅" },
      { id: "cr-plc-1f", kind: "plc_host", name: "华为全屋智能主机 (PLC)", model: "PLC Host", floor: 1, x: 8250, y: 9400, z: 1200, rot: 180, roomName: "1F 法式护墙玄关厅" },
      { id: "cr-tv-1f", kind: "smart_screen_v5", name: "华为智慧屏 V5 艺术画框模式", model: "Vision V5", floor: 1, x: 3000, y: 220, z: 1420, rot: 0, roomName: "1F 挑空奶油沙龙主厅" },
      { id: "cr-sx-1f", kind: "sound_x", name: "华为 Sound X 凝霜白", model: "Sound X", floor: 1, x: 1450, y: 480, z: 0, rot: 0, roomName: "1F 挑空奶油沙龙主厅" },
    ],
    activityFlows: [
      {
        id: "flow-cr-1f",
        label: "1F 法式玄关 -> 挑空奶油沙龙 -> 瀑布岛台餐厨 -> 登楼梯厅",
        floor: 1,
        points: [[7100, 9100], [7100, 6800], [3200, 4800], [8800, 3600], [10600, 8400]],
        clearanceMm: 950,
        status: "pass",
      },
      {
        id: "flow-cr-2f",
        label: "2F 艺术画廊廊桥 -> 法式柔光主卧 -> 鹅卵石浴缸主卫 -> 花园露台",
        floor: 2,
        points: [[8600, 7400], [5400, 5600], [8200, 3200], [11400, 2600], [3600, 8400]],
        clearanceMm: 950,
        status: "pass",
      },
    ],
    spec: {
      name: "1F 首层法式挑空奶油沙龙与岛台餐厨",
      height: 3100,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [6000, 0], t: 220, bearing: true, accent: "sagePanel" },
        { a: [6000, 0], b: [12800, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7600, to: 11200, sill: 650, head: 2650 }] },
        { a: [12800, 0], b: [12800, 6200], t: 220, bearing: true },
        { a: [12800, 6200], b: [12800, 9800], t: 220, bearing: true, openings: [{ type: "window", from: 7200, to: 8800, sill: 950, head: 2500 }] },
        { a: [8600, 9800], b: [12800, 9800], t: 220, bearing: true },
        { a: [5600, 9800], b: [8600, 9800], t: 220, bearing: true, openings: [{ type: "double", from: 6400, to: 7800, into: [7100, 8600] }] },
        { a: [0, 9800], b: [5600, 9800], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 4400, sill: 500, head: 2650 }] },
        { a: [0, 0], b: [0, 9800], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 5200, sill: 400, head: 2700 }] },
        // Interior walls
        { a: [6000, 0], b: [6000, 6200], t: 160, openings: [{ type: "sliding", from: 2000, to: 4400 }] },
        { a: [5600, 6200], b: [8600, 6200], t: 160, openings: [{ type: "sliding", from: 6300, to: 7900 }] },
        { a: [8600, 6200], b: [12800, 6200], t: 160, openings: [{ type: "sliding", from: 9200, to: 10800 }] },
        { a: [5600, 6200], b: [5600, 9800], t: 160, openings: [{ type: "sliding", from: 7200, to: 8600 }] },
        { a: [8600, 6200], b: [8600, 9800], t: 160, openings: [{ type: "door", from: 7000, to: 7950, into: [9500, 7450] }] },
      ],
      rooms: [
        { at: [3000, 4800], name: "1F 挑空奶油沙龙主厅", mat: "herring", wallMat: "wallpaper", ceil: { type: "edge", drop: 130, edgeW: 340, cove: true } },
        { at: [9400, 3100], name: "1F 瀑布岛台西厨与餐厅", mat: "herring", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 300, cove: true } },
        { at: [7100, 8000], name: "1F 法式护墙玄关厅", mat: "marble", wallMat: "wallpaper", ceil: { type: "edge", drop: 110, edgeW: 260, cove: true } },
        { at: [10700, 7400], name: "1F 精致客卫与旋转梯厅", mat: "tile", wallMat: "latexWarm", ceil: { type: "none" } },
      ],
      furniture: [
        { key: "tvCabinet", name: "法式奶油圆角电视柜", at: [3000, 380], rot: 0 },
        { key: "roundRug", name: "羊羔绒奶油圆毯", at: [3000, 2900], rot: 0, w: 2600, d: 2600 },
        { key: "roundCoffee", name: "洞石子母圆茶几", at: [3000, 2850], rot: 0 },
        { key: "curvedSofa", name: "法式云朵弧形主沙发", at: [3000, 4450], rot: 180 },
        { key: "piano", name: "法式白色立式钢琴", at: [620, 7800], rot: 270 },
        { key: "stool", name: "琴凳", at: [1320, 7800], rot: 90 },
        { key: "readingChair", name: "南窗法式单椅", at: [4200, 8200], rot: 180 },
        { key: "arcLamp", name: "黄铜钓鱼落地灯", at: [1250, 4450], rot: 225 },
        { key: "chandelier", name: "沙龙花瓣水晶主吊灯", at: [3000, 2850], z: 2350, rot: 0, w: 1100, d: 1100, h: 580, placement: "ceiling" },
        { key: "curtain", name: "沙龙西窗柔光纱帘", at: [200, 3300], rot: 270, w: 3600 },
        // Island & Dining
        { key: "kitchenIsland", name: "奶油岩板瀑布中岛", at: [8400, 1750], rot: 0, w: 2000, d: 880, h: 900 },
        { key: "ovalTable", name: "法式椭圆餐桌", at: [8800, 4450], rot: 0, w: 2100, d: 1000, h: 750 },
        { key: "armDiningChair", name: "贝壳餐椅 N1", at: [8250, 3650], rot: 0 },
        { key: "armDiningChair", name: "贝壳餐椅 N2", at: [9350, 3650], rot: 0 },
        { key: "armDiningChair", name: "贝壳餐椅 S1", at: [8250, 5250], rot: 180 },
        { key: "armDiningChair", name: "贝壳餐椅 S2", at: [9350, 5250], rot: 180 },
        { key: "counter", name: "西厨一字岩板橱柜", at: [12350, 2200], rot: 90, w: 2400, d: 600, h: 880 },
        { key: "fridgeFrench", name: "嵌入式奶油白四门冰箱", at: [12320, 4250], rot: 90 },
        // Foyer
        { key: "cabShoe", name: "法式拱门玄关鞋柜", at: [5950, 8800], rot: 270, w: 1300, d: 380, h: 2250 },
        { key: "entryBench", name: "羊羔绒换鞋长凳", at: [8250, 8600], rot: 90 },
      ],
    },
    upperSpec: {
      name: "2F 二层法式主卧美妆浴缸套间与花园露台",
      height: 2850,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [6000, 0], t: 220, bearing: true },
        { a: [6000, 0], b: [10000, 0], t: 220, bearing: true, accent: "sagePanel" },
        { a: [10000, 0], b: [12800, 0], t: 220, bearing: true, openings: [{ type: "window", from: 10800, to: 12200, sill: 850, head: 2400 }] },
        { a: [12800, 0], b: [12800, 9800], t: 220, bearing: true, openings: [{ type: "window", from: 2200, to: 4400, sill: 850, head: 2400 }] },
        { a: [6800, 9800], b: [12800, 9800], t: 220, bearing: true },
        // South French Garden Terrace balustrades!
        { a: [0, 9800], b: [6800, 9800], t: 120, balustrade: true, h: 1080 },
        { a: [0, 6800], b: [0, 9800], t: 120, balustrade: true, h: 1080 },
        { a: [0, 0], b: [0, 6800], t: 220, bearing: true },
        // Interior 2F walls
        { a: [6000, 0], b: [6000, 6800], t: 160, openings: [{ type: "door", from: 5200, to: 6150, into: [6900, 5650] }] },
        { a: [10000, 0], b: [10000, 6200], t: 160, openings: [{ type: "sliding", from: 2400, to: 3800 }] },
        { a: [6000, 6200], b: [12800, 6200], t: 160, openings: [{ type: "sliding", from: 7600, to: 9000 }] },
        { a: [0, 6800], b: [6800, 6800], t: 200, openings: [{ type: "sliding", from: 4800, to: 6300 }] },
        { a: [6800, 6800], b: [6800, 9800], t: 180, openings: [{ type: "sliding", from: 7600, to: 9000 }] },
      ],
      rooms: [
        { at: [5450, 5400], name: "2F 挑空艺术画廊回廊", mat: "herring", wallMat: "wallpaper", ceil: { type: "none" } },
        { at: [8000, 3100], name: "2F 法式柔光主卧", mat: "herring", wallMat: "wallpaper", ceil: { type: "edge", drop: 110, edgeW: 300, cove: true } },
        { at: [11400, 3100], name: "2F 美妆衣帽与浴缸主卫", mat: "marble", wallMat: "wallTile", ceil: { type: "flat", drop: 90, edgeW: 240, cove: false } },
        { at: [3400, 8300], name: "2F 南向法式花园露台", mat: "terrace", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        { key: "kingBed", name: "法式泡芙软包大床", at: [8000, 1400], rot: 0 },
        { key: "nightstand", name: "法式圆角床头柜左", at: [6720, 540], rot: 0 },
        { key: "nightstand", name: "法式圆角床头柜右", at: [9280, 540], rot: 0 },
        { key: "dresser", name: "法式美妆梳妆台", at: [8000, 5750], rot: 180 },
        { key: "stool", name: "羊羔绒化妆圆凳", at: [8000, 5150], rot: 0 },
        // Bath & Closet
        { key: "doubleVanity", name: "主卫法式双盆台盆柜", at: [11400, 520], rot: 0, w: 1300, d: 520, h: 850 },
        { key: "freeTub", name: "独立鹅卵石艺术浴缸", at: [12150, 2650], rot: 90, w: 1600, d: 760, h: 620 },
        { key: "shower", name: "主卫玻璃步入淋浴房", at: [12180, 5550], rot: 180, w: 960, d: 960, h: 2000 },
        { key: "toilet", name: "主卫智能马桶", at: [10480, 5550], rot: 270 },
        // Garden Terrace
        { key: "parasol", name: "法式露台下午茶伞座", at: [2600, 8300], rot: 0 },
        { key: "sunLounger", name: "花园日光躺椅", at: [5200, 8400], rot: 90 },
        { key: "bigPlant", name: "露台绣球花丛左", at: [650, 9150], rot: 0 },
        { key: "bigPlant", name: "露台柠檬树右", at: [6150, 9150], rot: 0 },
      ],
    },
  },

  // =========================================================================
  // 4. 320 m² 鸿蒙智慧医养与无障碍康复中心 (10 Architectural Zones: 6 on 1F + 4 on 2F)
  // =========================================================================
  {
    id: "med-rehab-care-center",
    name: "演境 · 320 m² 鸿蒙智慧医养与无障碍康复中心",
    tier: "industry",
    tierLabel: "跨行业医养工程",
    styleId: "aging_care",
    styleLabel: "医疗康养无障碍",
    roomCount: 10,
    areaSummary: "15.2m × 10.6m 双层退台院区（320 m² | 10大医养分区 | 全院 1.5m 无障碍回转与3D轮椅动态巡检）",
    highlights: [
      "医疗建筑级 10 分区：1F 迎宾分诊护士总站、步态器械康复大厅、独立理疗评估室、智慧药房、无障碍示范公卫与医用梯厅",
      "2F 设双床智能看护病房、尊享适老单人套间、零高差助浴中心及南向阳光复健大露台，马桶与淋浴房全配防滑助力扶手",
      "支持沿全院走廊与房间实地核验 1.5 米轮椅 360° 原地转身与房门无障碍通行",
    ],
    domain: "medical_rehab",
    anchorTallCabinets: true,
    levelNames: ["1F 首层分诊护士总站与器械步态康复层 (6区)", "2F 二层智能看护病房与阳光复健露台层 (4区)"],
    stairwell: { x: 13200, y: 9000, w: 2600, d: 1700, direction: "west", style: "straight" },
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 1200,
      seismicIntensity: 8,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "med-r1a", name: "1F 分诊大厅西顶装人体感应器", x: 1400, y: 8600, z: 3180, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r1b", name: "1F 分诊大厅东顶装人体感应器", x: 4800, y: 7200, z: 3180, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r2a", name: "1F 步态康复西顶装人体感应器", x: 2200, y: 3600, z: 3180, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r2b", name: "1F 器械康复东顶装人体感应器", x: 5200, y: 4200, z: 3180, fovDeg: 360, maxRangeMm: 9500 },
        { id: "med-r3", name: "1F 理疗评估室顶装人体感应器", x: 9600, y: 2400, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
        { id: "med-r4", name: "1F 药房冷链库顶装人体感应器", x: 13200, y: 4200, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
        { id: "med-r5", name: "1F 无障碍公卫顶装人体感应器", x: 8600, y: 7600, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
        { id: "med-r6", name: "1F 医用梯厅顶装人体感应器", x: 13000, y: 7400, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
        { id: "med-r7", name: "1F 步态跑台前顶装人体感应器", x: 2400, y: 650, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
        { id: "med-r8", name: "1F 理疗室南侧顶装人体感应器", x: 9600, y: 4600, z: 3180, fovDeg: 360, maxRangeMm: 9000 },
      ],
    },
    harmonyDevices: [
      { id: "med-s2-1f", kind: "control_panel_s2", name: "护士总站鸿蒙总控屏 S2", model: "HarmonyOS Med", floor: 1, x: 2600, y: 6900, z: 1250, rot: 0, roomName: "1F 无障碍迎宾分诊大厅" },
      { id: "med-plc-1f", kind: "plc_host", name: "院区级 PLC 物联网网关", model: "PLC Med Host", floor: 1, x: 420, y: 7200, z: 1350, rot: 270, roomName: "1F 无障碍迎宾分诊大厅" },
      { id: "med-tv-1f", kind: "smart_screen_v5", name: "华为 IdeaHub 康复指导大屏", model: "IdeaHub S2", floor: 1, x: 3800, y: 240, z: 1500, rot: 0, roomName: "1F 步态与器械康复大厅" },
      { id: "med-rad-2f", kind: "radar_60g", name: "病房 顶装人体感应器", model: "AI 医疗看护顶装人体感应器", floor: 2, x: 3600, y: 2800, z: 2850, rot: 0, roomName: "2F 一号双床智能看护病房" },
    ],
    activityFlows: [
      {
        id: "flow-med-1f",
        label: "1F 轮椅无障碍巡检：分诊护士站 -> 器械步态康复厅 -> 理疗评估室 -> 无障碍公卫 -> 医用梯厅",
        floor: 1,
        points: [[2800, 9600], [2800, 7800], [3800, 4200], [9600, 4200], [8800, 7600], [12200, 7600]],
        clearanceMm: 1200,
        status: "pass",
      },
      {
        id: "flow-med-2f",
        label: "2F 病房无障碍巡检：梯厅 -> 双床看护病房 -> 尊享单人病房 -> 零高差助浴间 -> 阳光复健露台",
        floor: 2,
        points: [[11800, 7200], [8800, 4600], [3800, 4600], [13200, 3200], [4200, 8800]],
        clearanceMm: 1200,
        status: "pass",
      },
    ],
    spec: {
      name: "1F 首层无障碍分诊护士站与步态康复层",
      height: 3250,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [7600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1800, to: 5800, sill: 700, head: 2700 }] },
        { a: [7600, 0], b: [11600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 8600, to: 10600, sill: 850, head: 2650 }] },
        { a: [11600, 0], b: [15200, 0], t: 220, bearing: true, openings: [{ type: "window", from: 12600, to: 14200, sill: 950, head: 2600 }] },
        { a: [15200, 0], b: [15200, 5600], t: 220, bearing: true },
        { a: [15200, 5600], b: [15200, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 7000, to: 8800, sill: 950, head: 2600 }] },
        { a: [10800, 10600], b: [15200, 10600], t: 220, bearing: true },
        { a: [6400, 10600], b: [10800, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 7600, to: 9600, sill: 1100, head: 2550 }] },
        { a: [0, 10600], b: [6400, 10600], t: 220, bearing: true, openings: [{ type: "double", from: 2200, to: 4200, into: [3200, 9200] }] },
        { a: [0, 5600], b: [0, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 6800, to: 9200, sill: 650, head: 2650 }] },
        { a: [0, 0], b: [0, 5600], t: 220, bearing: true },
        // Interior accessible partitions (1200mm+ wide sliding/double openings)
        { a: [7600, 0], b: [7600, 5600], t: 160, openings: [{ type: "sliding", from: 3600, to: 5000 }] },
        { a: [11600, 0], b: [11600, 5600], t: 160, openings: [{ type: "sliding", from: 3600, to: 4900 }] },
        { a: [0, 5600], b: [6400, 5600], t: 160, openings: [{ type: "sliding", from: 2400, to: 4400 }] },
        { a: [6400, 5600], b: [10800, 5600], t: 160, openings: [{ type: "sliding", from: 7800, to: 9200 }] },
        { a: [10800, 5600], b: [15200, 5600], t: 160, openings: [{ type: "sliding", from: 11600, to: 13200 }] },
        { a: [6400, 5600], b: [6400, 10600], t: 160, openings: [{ type: "sliding", from: 6600, to: 8000 }] },
        { a: [10800, 5600], b: [10800, 10600], t: 160, openings: [{ type: "sliding", from: 6600, to: 8000 }] },
      ],
      rooms: [
        { at: [3800, 2800], name: "1F 步态与器械康复大厅", mat: "gymRubber", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 300, cove: true } },
        { at: [9600, 2800], name: "1F 物理理疗评估室", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 260, cove: true } },
        { at: [13400, 2800], name: "1F 智慧药房与冷链库", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 240, cove: false } },
        { at: [3200, 8100], name: "1F 无障碍迎宾分诊大厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 320, cove: true } },
        { at: [8600, 8100], name: "1F 无障碍示范公卫", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 240, cove: false } },
        { at: [13000, 7400], name: "1F 医用无障碍梯厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "none" } },
      ],
      furniture: [
        // Rehab Gym Hall
        { key: "treadmill", name: "减重步态康复跑台 A", at: [1650, 1650], rot: 0 },
        { key: "treadmill", name: "减重步态康复跑台 B", at: [3150, 1650], rot: 0 },
        { key: "bike", name: "下肢等速康复单车", at: [5650, 1550], rot: 0 },
        { key: "weightBench", name: "上肢肌力康复训练台", at: [5850, 3200], rot: 90 },
        { key: "dumbbellRack", name: "康复配重器械架", at: [6950, 1800], rot: 90 },
        // Therapy Room
        { key: "bed12", name: "物理理疗评估诊疗床", at: [9600, 1450], rot: 0 },
        { key: "officeDesk", name: "康复医师评估工作台", at: [9600, 3450], rot: 180 },
        { key: "ergonomicChair", name: "医师工作椅", at: [9600, 2820], rot: 0 },
        // Smart Pharmacy
        { key: "lockers", name: "智能分拣药械高柜 A", at: [13400, 440], rot: 0, w: 1600, d: 450, h: 2050 },
        { key: "fridgeDouble", name: "医用恒温冷链药柜", at: [14720, 2200], rot: 90 },
        { key: "counter", name: "药剂核对发药台", at: [13400, 2600], rot: 180, w: 1600, d: 600, h: 880 },
        // Reception & Triage Nurse Station
        { key: "reception", name: "智慧分诊圆弧格栅护士站", at: [2400, 7200], rot: 0, w: 2400, d: 780, h: 1080 },
        { key: "officeSofa", name: "无障碍候诊陪护沙发", at: [5250, 8600], rot: 90 },
        // Accessible Demo Restroom
        { key: "toilet", name: "无障碍双侧扶手智能马桶", at: [7050, 9950], rot: 180, opt: { elderlyCare: true } },
        { key: "vanity", name: "轮椅容膝无障碍洗手台", at: [8800, 10050], rot: 180 },
        { key: "shower", name: "无障碍折凳助浴淋浴间", at: [10150, 9900], rot: 180, w: 1050, d: 1050, h: 2000, opt: { elderlyCare: true } },
      ],
    },
    upperSpec: {
      name: "2F 二层智能看护病房与阳光复健露台层",
      source: { kind: "safety-profile", safetyProfile: { enabled: true, elderlyWheelchair: true, wheelchairDiameterMm: 1500, accessibleCorridorMm: 1100, seismicIntensity: 8, radarCheck: true, minRadarCoverageRatio: 0.85, radarSensors: [ { id: "med2-r1a", name: "2F 一号病房西顶装人体感应器", x: 1800, y: 3800, z: 2920, fovDeg: 360, maxRangeMm: 9000 }, { id: "med2-r1b", name: "2F 一号病房东顶装人体感应器", x: 5200, y: 3800, z: 2920, fovDeg: 360, maxRangeMm: 9000 }, { id: "med2-r2a", name: "2F 二号套间北顶装人体感应器", x: 9200, y: 3600, z: 2920, fovDeg: 360, maxRangeMm: 9000 }, { id: "med2-r2b", name: "2F 二号套间南顶装人体感应器", x: 9200, y: 5600, z: 2920, fovDeg: 360, maxRangeMm: 9000 }, { id: "med2-r3", name: "2F 无障碍助浴中心顶装人体感应器", x: 13200, y: 3400, z: 2920, fovDeg: 360, maxRangeMm: 9000 }, { id: "med2-r4a", name: "2F 复健露台西顶装人体感应器", x: 2400, y: 8600, z: 2920, fovDeg: 360, maxRangeMm: 9500 }, { id: "med2-r4b", name: "2F 复健露台东顶装人体感应器", x: 7400, y: 8600, z: 2920, fovDeg: 360, maxRangeMm: 9500 }, { id: "med2-r5", name: "2F 东侧梯厅顶装人体感应器", x: 12400, y: 8400, z: 2920, fovDeg: 360, maxRangeMm: 9000 } ] } },
      height: 3000,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [6800, 0], t: 220, bearing: true, accent: "walnutSlats", openings: [{ type: "window", from: 2000, to: 5000, sill: 750, head: 2550 }] },
        { a: [6800, 0], b: [11600, 0], t: 220, bearing: true, accent: "sagePanel", openings: [{ type: "window", from: 8000, to: 10400, sill: 750, head: 2550 }] },
        { a: [11600, 0], b: [15200, 0], t: 220, bearing: true },
        { a: [15200, 0], b: [15200, 10600], t: 220, bearing: true, openings: [{ type: "window", from: 2000, to: 4200, sill: 950, head: 2500 }] },
        { a: [9600, 10600], b: [15200, 10600], t: 220, bearing: true },
        // South Sunshine Rehab Terrace Glass Balustrade!
        { a: [0, 10600], b: [9600, 10600], t: 120, balustrade: true, h: 1100 },
        { a: [0, 6800], b: [0, 10600], t: 120, balustrade: true, h: 1100 },
        { a: [0, 0], b: [0, 6800], t: 220, bearing: true },
        // Interior 2F walls
        { a: [6800, 0], b: [6800, 6800], t: 160, openings: [{ type: "sliding", from: 4800, to: 6200 }] },
        { a: [11600, 0], b: [11600, 6800], t: 160, openings: [{ type: "sliding", from: 4800, to: 6200 }] },
        { a: [0, 6800], b: [9600, 6800], t: 200, openings: [{ type: "sliding", from: 2600, to: 5200 }] },
        { a: [9600, 6800], b: [15200, 6800], t: 160, openings: [{ type: "sliding", from: 10200, to: 11600 }] },
        { a: [9600, 6800], b: [9600, 10600], t: 180, openings: [{ type: "sliding", from: 7800, to: 9400 }] },
      ],
      rooms: [
        { at: [3400, 3400], name: "2F 一号双床智能看护病房", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 280, cove: true } },
        { at: [9200, 3400], name: "2F 二号尊享适老单人套间", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 280, cove: true } },
        { at: [13400, 3400], name: "2F 零高差无障碍助浴中心", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 240, cove: false } },
        { at: [4800, 8700], name: "2F 阳光康养复健大露台", mat: "terrace", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        // Ward 1 (Twin care beds with generous >=1500mm wheelchair aisle)
        { key: "bed12", name: "一号电动护理床 A", at: [1650, 1400], rot: 0 },
        { key: "nightstand", name: "床头呼叫医疗柜 A", at: [2650, 520], rot: 0 },
        { key: "bed12", name: "二号电动护理床 B", at: [4850, 1400], rot: 0 },
        { key: "nightstand", name: "床头呼叫医疗柜 B", at: [5850, 520], rot: 0 },
        { key: "cabSlide", name: "病房圆角储物衣柜", at: [520, 4600], rot: 270, w: 1600, d: 580, h: 2250 },
        // Ward 2 (VIP Single Elder Suite)
        { key: "bed18", name: "尊享适老护脊双人床", at: [9200, 1450], rot: 0 },
        { key: "nightstand", name: "适老床头柜左", at: [7980, 520], rot: 0 },
        { key: "nightstand", name: "适老床头柜右", at: [10420, 520], rot: 0 },
        { key: "readingChair", name: "陪护康养扶手椅", at: [7850, 4200], rot: 0 },
        // Accessible Bathing Center
        { key: "doubleVanity", name: "无障碍双位助洗台", at: [13400, 520], rot: 0 },
        { key: "freeTub", name: "恒温坐式助浴泡澡缸", at: [14550, 2600], rot: 90 },
        { key: "toilet", name: "适老双扶手智能马桶", at: [14650, 4600], rot: 90, opt: { elderlyCare: true } },
        // Sunshine Rehab Terrace
        { key: "parasol", name: "阳光复健园艺伞座", at: [3200, 8800], rot: 0 },
        { key: "outdoorSet", name: "家属探视户外茶座", at: [6800, 8800], rot: 0 },
        { key: "bigPlant", name: "康养疗愈绿植左", at: [750, 9850], rot: 0 },
        { key: "bigPlant", name: "康养疗愈绿植右", at: [8850, 9850], rot: 0 },
      ],
    },
  },

  // =========================================================================
  // 5. 360 m² 高校具身智能与开源鸿蒙实训中心 (9 Architectural Zones: 5 on 1F + 4 on 2F)
  // =========================================================================
  {
    id: "edu-ai-embodied-center",
    name: "演境 · 360 m² 高校具身智能与开源鸿蒙创新实训中心",
    tier: "edu_lab",
    tierLabel: "高校科研实训",
    styleId: "modern",
    styleLabel: "现代科创教研空间",
    roomCount: 9,
    areaSummary: "15.6m × 10.8m L型双层科创楼（360 m² | 9大教研分区 | 机器人演练场+四岛研讨厅+路演露台）",
    highlights: [
      "高校新工科 9 分区真建筑：1F 科创展厅门廊、具身机器人动态演练场、多机遥操作算力控制室、开源鸿蒙创客工坊与精密传感器库",
      "2F 设四岛围合跨学科研讨大厅（带智能升降讲台与双联黑板）、玻璃隔断导师科研室、学术咖啡交流廊及南向路演露台",
      "支持多人分组研讨、移动设备巡行通道核验与器材高柜安全固定规划",
    ],
    domain: "smart_edu",
    anchorTallCabinets: true,
    levelNames: ["1F 首层具身机器人演练场与鸿蒙硬件工坊 (5区)", "2F 二层四岛跨学科研讨厅与路演露台层 (4区)"],
    stairwell: { x: 13600, y: 9000, w: 2600, d: 1700, direction: "west", style: "straight" },
    harmonyDevices: [
      { id: "edu-s2-1f", kind: "control_panel_s2", name: "实训中心总控屏 S2", model: "HarmonyOS Edu", floor: 1, x: 4200, y: 7400, z: 1420, rot: 0, roomName: "1F 科创迎宾与成果展厅" },
      { id: "edu-plc-1f", kind: "plc_host", name: "开源鸿蒙 PLC 实训网关", model: "OpenHarmony PLC", floor: 1, x: 10200, y: 5800, z: 1300, rot: 180, roomName: "1F 开源鸿蒙硬件创客工坊" },
      { id: "edu-tv-1f", kind: "smart_screen_v5", name: "华为 IdeaHub 具身仿真数字大屏", model: "IdeaHub Pro", floor: 1, x: 4200, y: 240, z: 1550, rot: 0, roomName: "1F 具身机器人动态演练场" },
      { id: "edu-tv-2f", kind: "smart_screen_v5", name: "2F 研讨大厅双联路演屏", model: "IdeaHub Board", floor: 2, x: 4600, y: 240, z: 1550, rot: 0, roomName: "2F 四岛围合跨学科研讨大厅" },
    ],
    activityFlows: [
      {
        id: "flow-edu-1f",
        label: "1F 具身机器人自主巡检：科创门厅 -> 机器人演练场 -> 遥操作算力室 -> 鸿蒙创客工坊 -> 登楼梯厅",
        floor: 1,
        points: [[2400, 9600], [2400, 7800], [4200, 3800], [10600, 2800], [9200, 8200], [13200, 9000]],
        clearanceMm: 1100,
        status: "pass",
      },
      {
        id: "flow-edu-2f",
        label: "2F 教研路演流线：梯厅 -> 学术咖啡廊 -> 四岛研讨大厅 -> 导师科研室 -> 路演露台",
        floor: 2,
        points: [[11800, 7600], [11400, 5200], [4800, 3600], [12800, 2400], [4600, 9200]],
        clearanceMm: 1050,
        status: "pass",
      },
    ],
    spec: {
      name: "1F 首层具身机器人演练场与鸿蒙创客工坊",
      height: 3300,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [8400, 0], t: 220, bearing: true, accent: "obsidianStone" },
        { a: [8400, 0], b: [12400, 0], t: 220, bearing: true, openings: [{ type: "window", from: 9200, to: 11600, sill: 850, head: 2650 }] },
        { a: [12400, 0], b: [15600, 0], t: 220, bearing: true },
        { a: [15600, 0], b: [15600, 6200], t: 220, bearing: true, openings: [{ type: "window", from: 1800, to: 4200, sill: 950, head: 2600 }] },
        { a: [15600, 6200], b: [15600, 10800], t: 220, bearing: true },
        { a: [5600, 10800], b: [15600, 10800], t: 220, bearing: true, openings: [{ type: "window", from: 7200, to: 10600, sill: 800, head: 2650 }] },
        // Stepped SW innovation plaza entrance
        { a: [5600, 9800], b: [5600, 10800], t: 220, bearing: true },
        { a: [0, 9800], b: [5600, 9800], t: 220, bearing: true, openings: [{ type: "double", from: 2900, to: 4500, into: [3700, 8600] }] },
        { a: [0, 6200], b: [0, 9800], t: 220, bearing: true },
        { a: [0, 0], b: [0, 6200], t: 220, bearing: true, openings: [{ type: "window", from: 1400, to: 4800, sill: 600, head: 2700 }] },
        // Interior partitions
        { a: [8400, 0], b: [8400, 6200], t: 160, openings: [{ type: "sliding", from: 2200, to: 4000 }] },
        { a: [12400, 0], b: [12400, 6200], t: 160, openings: [{ type: "door", from: 4400, to: 5350, into: [13400, 4850] }] },
        { a: [0, 6200], b: [5600, 6200], t: 160, openings: [{ type: "sliding", from: 3400, to: 4800 }] },
        { a: [5600, 6200], b: [12000, 6200], t: 160, openings: [{ type: "sliding", from: 7800, to: 9800 }] },
        { a: [12000, 6200], b: [15600, 6200], t: 160, openings: [{ type: "sliding", from: 12600, to: 14200 }] },
        { a: [5600, 6200], b: [5600, 9800], t: 160, openings: [{ type: "sliding", from: 7200, to: 8800 }] },
        { a: [12000, 6200], b: [12000, 10800], t: 160, openings: [{ type: "sliding", from: 9100, to: 10300 }] },
      ],
      rooms: [
        { at: [4200, 3100], name: "1F 具身机器人动态演练场", mat: "gymRubber", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 300, cove: true } },
        { at: [10400, 3100], name: "1F 多机遥操作算力控制室", mat: "darkWood", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 260, cove: true } },
        { at: [14000, 3100], name: "1F 精密传感器与电池库", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "none" } },
        { at: [2800, 8000], name: "1F 科创迎宾与成果展厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 300, cove: true } },
        { at: [8800, 8500], name: "1F 开源鸿蒙硬件创客工坊", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 280, cove: true } },
        { at: [13800, 8500], name: "1F 科创折跑楼梯前厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "none" } },
      ],
      furniture: [
        // Embodied Robot Arena + Operator Stations
        { key: "deskBench2", name: "开发工位 A1", at: [1800, 1450], rot: 90 },
        { key: "ergonomicChair", name: "调试椅 A1", at: [1050, 1450], rot: 270 },
        { key: "deskBench2", name: "开发工位 A2", at: [1800, 3850], rot: 90 },
        { key: "ergonomicChair", name: "调试椅 A2", at: [1050, 3850], rot: 270 },
        { key: "acousticPanel", name: "演练场吸音木格栅 A", at: [2600, 80], z: 950, rot: 0 },
        { key: "acousticPanel", name: "演练场吸音木格栅 B", at: [5800, 80], z: 950, rot: 0 },
        // Teleop Compute Room
        { key: "gamingDesk", name: "监控工作站 B1", at: [11650, 2100], rot: 90 },
        { key: "ergonomicChair", name: "遥操作座椅 B1", at: [10850, 2100], rot: 270 },
        { key: "gamingDesk", name: "监控工作站 B2", at: [11650, 4150], rot: 90 },
        { key: "ergonomicChair", name: "遥操作座椅 B2", at: [10850, 4150], rot: 270 },
        { key: "pcTower", name: "昇腾边缘算力塔 1", at: [11850, 1100], rot: 90 },
        { key: "pcTower", name: "昇腾边缘算力塔 2", at: [11850, 5150], rot: 90 },
        // Sensor Vault
        { key: "lockers", name: "激光扫描与传感器储物高柜", at: [14000, 450], rot: 0, w: 1800, d: 450, h: 2050 },
        { key: "storageShelf", name: "机器人关节模组货架", at: [15050, 2800], rot: 90 },
        // Innovation Lobby
        { key: "reception", name: "科创中心迎宾导览台", at: [1550, 8000], rot: 270, w: 1800, d: 700, h: 1050 },
        { key: "collectibleCabinet", name: "获奖机器人样机展柜", at: [520, 7800], rot: 270 },
        // OpenHarmony Hardware Maker Lab
        { key: "longTable", name: "联调实验长桌", at: [8800, 8400], rot: 0, w: 2400, d: 1000, h: 750 },
        { key: "chair", name: "创客工位椅 1", at: [8100, 7580], rot: 0 },
        { key: "chair", name: "创客工位椅 2", at: [9500, 7580], rot: 0 },
        { key: "chair", name: "创客工位椅 3", at: [8100, 9220], rot: 180 },
        { key: "chair", name: "创客工位椅 4", at: [9500, 9220], rot: 180 },
        { key: "workbench", name: "示波器焊接工具台", at: [11450, 7350], rot: 90, w: 1500, d: 620, h: 1750 },
      ],
    },
    upperSpec: {
      name: "2F 二层四岛跨学科研讨厅与路演露台层",
      height: 3050,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [10400, 0], t: 220, bearing: true, accent: "walnutSlats", openings: [{ type: "window", from: 2200, to: 8200, sill: 750, head: 2600 }] },
        { a: [10400, 0], b: [15600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 11600, to: 14400, sill: 750, head: 2600 }] },
        { a: [15600, 0], b: [15600, 10800], t: 220, bearing: true },
        { a: [10400, 10800], b: [15600, 10800], t: 220, bearing: true },
        // South Roadshow Sky Terrace Glass Balustrade!
        { a: [0, 10800], b: [10400, 10800], t: 120, balustrade: true, h: 1080 },
        { a: [0, 7400], b: [0, 10800], t: 120, balustrade: true, h: 1080 },
        { a: [0, 0], b: [0, 7400], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 5600, sill: 650, head: 2600 }] },
        // Interior 2F walls
        { a: [10400, 0], b: [10400, 4400], t: 160, openings: [{ type: "sliding", from: 1600, to: 3000 }] },
        { a: [10400, 4400], b: [15600, 4400], t: 160, openings: [{ type: "door", from: 11400, to: 12350, into: [11900, 3400] }] },
        { a: [10400, 4400], b: [10400, 7400], t: 160, openings: [{ type: "sliding", from: 5000, to: 6800 }] },
        { a: [10400, 7400], b: [10400, 10800], t: 180, openings: [{ type: "sliding", from: 8200, to: 9800 }] },
        { a: [0, 7400], b: [10400, 7400], t: 200, openings: [{ type: "sliding", from: 3600, to: 6800 }] },
      ],
      rooms: [
        { at: [5200, 3700], name: "2F 四岛围合跨学科研讨大厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 300, cove: true } },
        { at: [13000, 2200], name: "2F 玻璃隔断导师科研室", mat: "walnut", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 260, cove: true } },
        { at: [13000, 6200], name: "2F 学术咖啡茶水交流廊", mat: "herring", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [5200, 9100], name: "2F 南向户外路演交流露台", mat: "terrace", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        // Roadshow Podium & 4 Co-axial Seminar Islands
        { key: "lectern", name: "智能升降路演讲台", at: [1150, 3700], rot: 270 },
        { key: "diningTable6", name: "分组研讨大桌 A", at: [3900, 2100], rot: 0 },
        { key: "trainingChair", name: "研讨椅 A1", at: [3450, 1360], rot: 0 },
        { key: "trainingChair", name: "研讨椅 A2", at: [4350, 1360], rot: 0 },
        { key: "trainingChair", name: "研讨椅 A3", at: [3450, 2840], rot: 180 },
        { key: "trainingChair", name: "研讨椅 A4", at: [4350, 2840], rot: 180 },

        { key: "diningTable6", name: "分组研讨大桌 B", at: [7500, 2100], rot: 0 },
        { key: "trainingChair", name: "研讨椅 B1", at: [7050, 1360], rot: 0 },
        { key: "trainingChair", name: "研讨椅 B2", at: [7950, 1360], rot: 0 },
        { key: "trainingChair", name: "研讨椅 B3", at: [7050, 2840], rot: 180 },
        { key: "trainingChair", name: "研讨椅 B4", at: [7950, 2840], rot: 180 },

        { key: "diningTable6", name: "分组研讨大桌 C", at: [3900, 5200], rot: 0 },
        { key: "trainingChair", name: "研讨椅 C1", at: [3450, 4460], rot: 0 },
        { key: "trainingChair", name: "研讨椅 C2", at: [4350, 4460], rot: 0 },
        { key: "trainingChair", name: "研讨椅 C3", at: [3450, 5940], rot: 180 },
        { key: "trainingChair", name: "研讨椅 C4", at: [4350, 5940], rot: 180 },

        { key: "diningTable6", name: "分组研讨大桌 D", at: [7500, 5200], rot: 0 },
        { key: "trainingChair", name: "研讨椅 D1", at: [7050, 4460], rot: 0 },
        { key: "trainingChair", name: "研讨椅 D2", at: [7950, 4460], rot: 0 },
        { key: "trainingChair", name: "研讨椅 D3", at: [7050, 5940], rot: 180 },
        { key: "trainingChair", name: "研讨椅 D4", at: [7950, 5940], rot: 180 },

        // Mentor Research Office
        { key: "officeDesk", name: "独立科研书桌", at: [13000, 1850], rot: 180 },
        { key: "ergonomicChair", name: "导师人体工学椅", at: [13000, 1180], rot: 0 },
        { key: "bookshelf", name: "科研文献书柜", at: [15050, 2100], rot: 90, w: 1600, d: 360, h: 2150 },

        // Academic Coffee Lounge
        { key: "pantryCounter", name: "学术茶水咖啡吧台", at: [14950, 5850], rot: 90, w: 1800, d: 600, h: 880 },
        { key: "coffeeMachine", name: "学术廊意式咖啡机", at: [14950, 5450], z: 880, rot: 90, w: 360, d: 340, h: 380, placement: "surface" },
        { key: "roundMeeting", name: "咖啡圆桌", at: [12400, 5900], rot: 0 },

        // South Roadshow Sky Terrace
        { key: "outdoorSet", name: "露台学术沙龙桌椅 A", at: [3200, 9100], rot: 0 },
        { key: "outdoorSet", name: "露台学术沙龙桌椅 B", at: [7200, 9100], rot: 0 },
        { key: "bigPlant", name: "露台常春绿植左", at: [750, 10050], rot: 0 },
        { key: "bigPlant", name: "露台常春绿植右", at: [9650, 10050], rot: 0 },
      ],
    },
  },

  // =========================================================================
  // 6. 280 m² 华为鸿蒙智家街角商业旗舰展厅 (7 Architectural Zones, L-Shaped 3.5m High Showroom)
  // =========================================================================
  {
    id: "commercial-harmony-flagship",
    name: "演境 · 280 m² 华为鸿蒙智家街角商业旗舰体验展厅",
    tier: "industry",
    tierLabel: "商业空间旗舰",
    styleId: "european",
    styleLabel: "黑曜奢石商业旗舰",
    roomCount: 7,
    areaSummary: "15.4m × 11.2m L型街角高挑展厅（280 m² | 7大商业体验舱 | 迎宾厅+影院舱+餐厨舱+康养舱+会议签约）",
    highlights: [
      "非方盒 L 型街角商业展厅：含玻璃幕墙迎宾接待前厅、98寸全屋影院沉浸舱、智慧餐厨 PLC 体验舱、适老康养样板舱、十人远程会议室、VIP 签约室与研发工位区",
      "黑曜石奢石品牌背景墙（曜石黑奢石）配圆弧木格栅总控迎宾台、瀑布岩板岛台与全套高精陈列软装",
      "一键切换「归家迎宾 / 专注研学 / 影院沉浸 / 适老起夜 / 离家布防」五模，全场窗帘、Sound X 声波环与灯光同步物理级演出",
    ],
    domain: "commercial_showroom",
    anchorTallCabinets: true,
    harmonyDevices: [
      { id: "com-s2-main", kind: "control_panel_s2", name: "展厅旗舰中控屏 S2 阵列", model: "HarmonyOS S2 Pro", floor: 1, x: 2800, y: 7450, z: 1450, rot: 0, roomName: "玻璃幕墙迎宾接待前厅" },
      { id: "com-plc-main", kind: "plc_host", name: "全屋智能 PLC 透明展示主机", model: "PLC Flagship Host", floor: 1, x: 420, y: 8200, z: 1450, rot: 270, roomName: "玻璃幕墙迎宾接待前厅" },
      { id: "com-tv-cinema", kind: "smart_screen_v5", name: "华为智慧屏 V5 Pro 98英寸", model: "Vision V5 Pro 98", floor: 1, x: 2900, y: 240, z: 1550, rot: 0, roomName: "98寸全屋影院沉浸体验舱" },
      { id: "com-sx-l", kind: "sound_x", name: "华为 Sound X 金耳朵左声道", model: "Sound X 2024", floor: 1, x: 1350, y: 520, z: 0, rot: 0, roomName: "98寸全屋影院沉浸体验舱" },
      { id: "com-sx-r", kind: "sound_x", name: "华为 Sound X 金耳朵右声道", model: "Sound X 2024", floor: 1, x: 4450, y: 520, z: 0, rot: 0, roomName: "98寸全屋影院沉浸体验舱" },
      { id: "com-rad-care", kind: "radar_60g", name: "顶装人体感应器", model: "AI 康养传感器", floor: 1, x: 13500, y: 5400, z: 3350, rot: 0, roomName: "鸿蒙适老康养样板舱" },
      { id: "com-rad-cinema", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 2900, y: 3300, z: 3350, rot: 0, roomName: "98寸全屋影院沉浸体验舱" },
      { id: "com-rad-kitchen", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 8700, y: 3300, z: 3350, rot: 0, roomName: "智慧餐厨 PLC 联动体验舱" },
      { id: "com-rad-lobby", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 2900, y: 8900, z: 3350, rot: 0, roomName: "玻璃幕墙迎宾接待前厅" },
      { id: "com-rad-meet", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 7800, y: 8900, z: 3350, rot: 0, roomName: "IdeaHub 远程协作会议室" },
      { id: "com-rad-vip", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 11200, y: 9100, z: 3350, rot: 0, roomName: "VIP 尊享签约洽谈室" },
      { id: "com-rad-rd", kind: "radar_60g", name: "顶装人体感应器", model: "AI 空间传感器", floor: 1, x: 14000, y: 9100, z: 3350, rot: 0, roomName: "后区全屋方案研发工位区" },
    ],
    activityUnits: [
      {
        id: "xau-com-01",
        code: "XAU-COM-01",
        title: "玻璃幕墙迎宾与 PLC 拓扑沙盘单元",
        category: "commercial",
        floor: 1,
        bounds: { x: 450, y: 6900, w: 4800, d: 3900 },
        harmonyMode: "welcome",
        contracts: ["双人并排导览净宽 ≥1400mm", "迎宾台驻留区无遮挡"],
        status: "pass",
      },
      {
        id: "xau-com-02",
        code: "XAU-COM-02",
        title: "98寸巨幕影院声光沉浸演示单元",
        category: "commercial",
        floor: 1,
        bounds: { x: 450, y: 450, w: 4900, d: 5600 },
        harmonyMode: "cinema",
        contracts: ["电动遮光帘 900ms 同步闭合", "Sound X 双声道对称声场"],
        status: "pass",
      },
      {
        id: "xau-com-03",
        code: "XAU-COM-03",
        title: "智慧餐厨岛台与冷链联动体验单元",
        category: "commercial",
        floor: 1,
        bounds: { x: 6150, y: 450, w: 5000, d: 5600 },
        harmonyMode: "welcome",
        contracts: ["瀑布岛台回游通道 ≥1100mm", "意式咖啡吧与餐边联动"],
        status: "pass",
      },
      {
        id: "xau-com-04",
        code: "XAU-COM-04",
        title: "适老康养样板舱与 VIP 签约会议单元",
        category: "eldercare",
        floor: 1,
        bounds: { x: 6150, y: 6900, w: 8800, d: 3900 },
        harmonyMode: "night_care",
        contracts: ["顶装人体感应覆盖无死角", "十人会议退椅净空达标"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-com-1f",
        label: "商业旗舰店黄金导览环线：迎宾前厅 -> 影院沉浸舱 -> 智慧餐厨舱 -> 适老样板舱 -> 远程会议厅 -> VIP 签约室",
        floor: 1,
        points: [
          [2800, 10200],
          [2800, 8600],
          [2900, 5200],
          [8600, 5200],
          [13400, 5800],
          [13400, 8800],
          [8200, 8800],
        ],
        clearanceMm: 1200,
        status: "pass",
      },
    ],
    spec: {
      name: "华为鸿蒙智家 L 型街角商业旗舰体验展厅",
      height: 3500,
      phase: "renovate",
      autoElec: false,
      walls: [
        // L-shaped outer shell (NE service plaza cut out at x: 11600..15400, y: 0..3800)
        { a: [0, 0], b: [5800, 0], t: 220, bearing: true, accent: "obsidianStone" },
        { a: [5800, 0], b: [11600, 0], t: 220, bearing: true, accent: "walnutSlats", openings: [{ type: "window", from: 7400, to: 10200, sill: 950, head: 2850 }] },
        { a: [11600, 0], b: [11600, 3800], t: 220, bearing: true },
        { a: [11600, 3800], b: [15400, 3800], t: 220, bearing: true, openings: [{ type: "window", from: 12400, to: 14600, sill: 850, head: 2800 }] },
        { a: [15400, 3800], b: [15400, 7000], t: 220, bearing: true },
        { a: [15400, 7000], b: [15400, 11200], t: 220, bearing: true, openings: [{ type: "window", from: 8000, to: 10000, sill: 850, head: 2800 }] },
        { a: [12600, 11200], b: [15400, 11200], t: 220, bearing: true },
        { a: [9800, 11200], b: [12600, 11200], t: 220, bearing: true },
        { a: [5800, 11200], b: [9800, 11200], t: 220, bearing: true, openings: [{ type: "window", from: 6800, to: 8800, sill: 600, head: 2900 }] },
        { a: [0, 11200], b: [5800, 11200], t: 220, bearing: true, openings: [{ type: "double", from: 2100, to: 3700, into: [2900, 9600] }] },
        { a: [0, 6600], b: [0, 11200], t: 220, bearing: true, openings: [{ type: "window", from: 7400, to: 10200, sill: 450, head: 2900 }] },
        { a: [0, 0], b: [0, 6600], t: 220, bearing: true, openings: [{ type: "window", from: 1600, to: 5000, sill: 500, head: 2850 }] },
        // Interior partitions
        { a: [5800, 0], b: [5800, 6600], t: 160, openings: [{ type: "sliding", from: 4600, to: 6000 }] },
        { a: [11600, 3800], b: [11600, 7000], t: 160, openings: [{ type: "sliding", from: 5000, to: 6300 }] },
        { a: [0, 6600], b: [5800, 6600], t: 160, openings: [{ type: "sliding", from: 3800, to: 5200 }] },
        { a: [5800, 6600], b: [9800, 6600], t: 160, openings: [{ type: "sliding", from: 7200, to: 8600 }] },
        { a: [9800, 6600], b: [11600, 6600], t: 160, openings: [{ type: "sliding", from: 10200, to: 11200 }] },
        { a: [11600, 7000], b: [12600, 7000], t: 160 },
        { a: [12600, 7000], b: [15400, 7000], t: 160, openings: [{ type: "sliding", from: 13400, to: 14600 }] },
        { a: [5800, 6600], b: [5800, 11200], t: 160, openings: [{ type: "sliding", from: 9400, to: 10600 }] },
        { a: [9800, 6600], b: [9800, 11200], t: 160 },
        { a: [12600, 7000], b: [12600, 11200], t: 160 },
      ],
      rooms: [
        { at: [2900, 3300], name: "98寸全屋影院沉浸体验舱", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 150, edgeW: 380, cove: true } },
        { at: [8700, 3300], name: "智慧餐厨 PLC 联动体验舱", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 130, edgeW: 340, cove: true } },
        { at: [13500, 5400], name: "鸿蒙适老康养样板舱", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 280, cove: true } },
        { at: [2900, 8900], name: "玻璃幕墙迎宾接待前厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [7800, 8900], name: "IdeaHub 远程协作会议室", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 280, cove: true } },
        { at: [11200, 9100], name: "VIP 尊享签约洽谈室", mat: "herring", wallMat: "wallpaper", ceil: { type: "flat", drop: 100, edgeW: 240, cove: true } },
        { at: [14000, 9100], name: "后区全屋方案研发工位区", mat: "oak", wallMat: "latexWhite", ceil: { type: "none" } },
      ],
      furniture: [
        // Pod 1: 98-inch Cinema Pod (co-axial x = 2900)
        { key: "cabTV", name: "影院舱黑曜岩板电视柜", at: [2900, 380], rot: 0, w: 2600, d: 420, h: 420 },
        { key: "rug", name: "影院舱吸音羊毛地毯", at: [2900, 2900], rot: 0, w: 3600, d: 2600 },
        { key: "coffeeTable", name: "无线充岩板茶几", at: [2900, 2850], rot: 0 },
        { key: "theaterSofa", name: "头等舱电动影院沙发", at: [2900, 4450], rot: 180 },
        { key: "curtain", name: "影院舱西幕墙电动遮光帘", at: [220, 3300], rot: 270, w: 3600 },

        // Pod 2: Smart Kitchen & Dining Pod
        { key: "kitchenIsland", name: "PLC 升降插座瀑布中岛", at: [8600, 2150], rot: 0, w: 2100, d: 880, h: 900 },
        { key: "barStool", name: "体验吧椅左", at: [8100, 2900], rot: 180 },
        { key: "barStool", name: "体验吧椅右", at: [9100, 2900], rot: 180 },
        { key: "counter", name: "智能烟灶联动一字橱柜", at: [11120, 2000], rot: 90, w: 2400, d: 580, h: 880 },
        { key: "fridgeFrench", name: "鸿蒙智联四门冰箱", at: [6320, 1450], rot: 270 },
        { key: "diningTable6", name: "智慧餐叙六人桌", at: [8600, 4550], rot: 0 },
        { key: "chair", name: "展厅餐椅 1", at: [8100, 3800], rot: 0 },
        { key: "chair", name: "展厅餐椅 2", at: [9100, 3800], rot: 0 },

        // Pod 3: Eldercare Smart Pod
        { key: "bed15", name: "适老智能起夜演示床", at: [14150, 5200], rot: 90 },
        { key: "nightstand", name: "一键呼叫适老床头柜", at: [14880, 4050], rot: 90 },

        // Pod 4: Storefront Welcome Hall
        { key: "reception", name: "旗舰接待台", at: [1950, 7750], rot: 0, w: 2200, d: 760, h: 1080 },
        { key: "curtain", name: "迎宾厅西侧梦幻电动帘", at: [220, 8800], rot: 270, w: 2800 },
        { key: "bigPlant", name: "门店迎宾琴叶榕", at: [4850, 7350], rot: 0 },

        // Pod 5: IdeaHub Boardroom (4000mm wide room -> ample clearance around table & chairs)
        { key: "longTable", name: "远程协作会议长桌", at: [7800, 8950], rot: 90, w: 2100, d: 900, h: 750 },
        { key: "ergonomicChair", name: "会议座椅 W1", at: [7020, 8450], rot: 270 },
        { key: "ergonomicChair", name: "会议座椅 W2", at: [7020, 9450], rot: 270 },
        { key: "ergonomicChair", name: "会议座椅 E1", at: [8580, 8450], rot: 90 },
        { key: "ergonomicChair", name: "会议座椅 E2", at: [8580, 9450], rot: 90 },

        // Pod 6: VIP Signing Room (2800mm wide, door at north y=6600)
        { key: "roundMeeting", name: "方案洽谈圆桌", at: [11200, 9350], rot: 0, w: 920, d: 920, h: 750 },
        { key: "chair", name: "VIP 签约椅北", at: [11200, 8520], rot: 0 },
        { key: "chair", name: "VIP 签约椅南", at: [11200, 10180], rot: 180 },

        // Pod 7: R&D Designer Workstations
        { key: "officeDesk", name: "智慧研发工位 1", at: [14000, 8850], rot: 0, w: 1400, d: 680, h: 750 },
        { key: "ergonomicChair", name: "设计师工学椅 1", at: [14000, 9620], rot: 180 },
        { key: "lockers", name: "全屋样板色卡资料柜", at: [14000, 10780], rot: 180, w: 1400, d: 440, h: 1950 },
      ],
    },
  },
];
