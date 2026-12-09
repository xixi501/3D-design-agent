import type { V15FlagshipTemplateExt } from "./v15-flagship-templates.js";

/**
 * V23 Flagship Showcase Templates covering Text-to-3D, 2D Floorplan-to-3D, and Multi-View Image-to-3D paths.
 */
export const V23_FLAGSHIP_TEMPLATES: V15FlagshipTemplateExt[] = [
  // =========================================================================
  // 1. 118 m² 宋韵新中式康养三居 (Text-to-3D Path Flagship, 6 Zones, 13.2m x 9.0m)
  // =========================================================================
  {
    id: "chinese-song-3bhk",
    name: "118 m² 宋韵新中式康养三居",
    tier: "full_home",
    tierLabel: "多居室全屋旗舰",
    styleId: "chinese",
    styleLabel: "宋韵新中式康养",
    roomCount: 6,
    areaSummary: "13.2m × 9.0m 居中横厅三居（118.8 m² ｜ 6 大空间 ｜ 禅意茶室书房 + 长辈康养套房 + 全屋无障碍动线）",
    highlights: [
      "自然语言一键生成六空间大宅拓扑：居中横厅客餐厅零浪费过道，直接串联主卧、长辈次卧、明式禅意茶室、明厨与干湿卫浴",
      "内嵌 V100 多视角实测精模：明式黄花梨禅意圈椅与宋韵青瓷牡丹刻花梅瓶，呈现真实博物馆级胡桃木与釉面 PBR 质感",
      "全屋 60GHz 顶装人体感应零死角覆盖 + 国标 Ø1500mm 轮椅回转净空 + 全高柜靠墙防倾倒固定",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 900,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.9,
      radarSensors: [
        { id: "song-r1", name: "宋韵主卧康养顶装感应器", x: 2200, y: 2200, z: 2920, fovDeg: 360, maxRangeMm: 9000 },
        { id: "song-r2", name: "长辈次卧起夜顶装感应器", x: 2200, y: 6700, z: 2920, fovDeg: 360, maxRangeMm: 9000 },
        { id: "song-r3", name: "禅意茶室书房顶装感应器", x: 7000, y: 1600, z: 2920, fovDeg: 360, maxRangeMm: 9000 },
        { id: "song-r4", name: "宋韵横厅主客厅顶装感应器", x: 6600, y: 5400, z: 2920, fovDeg: 360, maxRangeMm: 9500 },
        { id: "song-r5", name: "宋韵宴会餐厅顶装感应器", x: 7600, y: 7400, z: 2920, fovDeg: 360, maxRangeMm: 9500 },
        { id: "song-r6", name: "明厨安防顶装感应器", x: 11400, y: 2300, z: 2920, fovDeg: 360, maxRangeMm: 8500 },
        { id: "song-r7", name: "适老卫浴跌倒看护感应器", x: 11400, y: 6800, z: 2920, fovDeg: 360, maxRangeMm: 8500 },
      ],
    },
    harmonyDevices: [
      { id: "song-s2", kind: "control_panel_s2", name: "华为智能中控屏 S2 (入户横厅)", model: "HarmonyOS S2", floor: 1, x: 9420, y: 7400, z: 1400, rot: 90, roomName: "宋韵横厅客餐厅" },
      { id: "song-plc", kind: "plc_host", name: "华为全屋智能主机 SE (PLC 网关)", model: "PLC Host SE", floor: 1, x: 4580, y: 8100, z: 1250, rot: 270, roomName: "宋韵横厅客餐厅" },
      { id: "song-tv", kind: "smart_screen_v5", name: "华为智慧屏 V5 85英寸", model: "Vision V5", floor: 1, x: 4580, y: 6900, z: 1420, rot: 270, roomName: "宋韵横厅客餐厅" },
      { id: "song-sx", kind: "sound_x", name: "华为 Sound X 空间音频", model: "Sound X 2024", floor: 1, x: 4880, y: 5900, z: 0, rot: 270, roomName: "宋韵横厅客餐厅" },
      { id: "song-rad-1", kind: "radar_60g", name: "顶装人体感应器 (主卧)", model: "AI 康养传感器", floor: 1, x: 2200, y: 2200, z: 2920, rot: 0, roomName: "宋韵主卧康养套间" },
      { id: "song-rad-2", kind: "radar_60g", name: "顶装人体感应器 (长辈次卧)", model: "AI 康养传感器", floor: 1, x: 2200, y: 6700, z: 2920, rot: 0, roomName: "雅集长辈次卧" },
      { id: "song-rad-3", kind: "radar_60g", name: "顶装人体感应器 (适老卫浴)", model: "AI 康养传感器", floor: 1, x: 11400, y: 6800, z: 2920, rot: 0, roomName: "干湿分离适老卫浴" },
    ],
    activityUnits: [
      {
        id: "xau-song-01",
        code: "XAU-SONG-01",
        title: "宋韵横厅会客与圆桌家宴单元",
        category: "living",
        floor: 1,
        bounds: { x: 4600, y: 3400, w: 4800, d: 5200 },
        harmonyMode: "welcome",
        contracts: ["横厅中轴通行净宽 ≥1300mm", "茶几与沙发留距 ≥450mm", "PLC 归家迎宾灯光联动"],
        status: "pass",
      },
      {
        id: "xau-song-02",
        code: "XAU-SONG-02",
        title: "明式黄花梨圈椅禅意品茗单元",
        category: "living",
        floor: 1,
        bounds: { x: 4600, y: 250, w: 4800, d: 2800 },
        harmonyMode: "focus",
        contracts: ["多视角实测圈椅双侧坐姿净距达标", "通顶书柜靠墙防倒固定"],
        status: "pass",
      },
      {
        id: "xau-song-03",
        code: "XAU-SONG-03",
        title: "长辈卧床起夜至卫浴 Ø1500mm 无障碍单元",
        category: "eldercare",
        floor: 1,
        bounds: { x: 250, y: 4600, w: 3900, d: 4100 },
        harmonyMode: "night_care",
        contracts: ["Ø1500mm 轮椅回转达标", "起夜微光灯带与顶装感应无盲区"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-song-1",
        label: "宋韵全屋无障碍起居环线：入户横厅 -> 明式禅意茶室 -> 宋韵主卧 -> 长辈次卧 -> 适老卫浴",
        floor: 1,
        points: [
          [8500, 8200],
          [7000, 6200],
          [6900, 2200],
          [5400, 3800],
          [2600, 3700],
          [5200, 5150],
          [2600, 5300],
          [8400, 5450],
          [11000, 5500],
        ],
        clearanceMm: 1050,
        status: "pass",
      },
    ],
    spec: {
      name: "118 m² 宋韵新中式康养三居",
      height: 3000,
      phase: "renovate",
      autoElec: false,
      walls: [
        // Outer perimeter (13200 x 9000)
        { a: [0, 0], b: [4400, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1100, to: 3300, sill: 850, head: 2450 }] },
        { a: [4400, 0], b: [9600, 0], t: 220, bearing: true, accent: "walnutSlats", openings: [{ type: "window", from: 5800, to: 8200, sill: 850, head: 2450 }] },
        { a: [9600, 0], b: [13200, 0], t: 220, bearing: true, openings: [{ type: "window", from: 10600, to: 12200, sill: 1000, head: 2450 }] },
        { a: [13200, 0], b: [13200, 4600], t: 220, bearing: true },
        { a: [13200, 4600], b: [13200, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 7600, to: 8500, sill: 1200, head: 2450 }] },
        { a: [9600, 9000], b: [13200, 9000], t: 220, bearing: true },
        { a: [4400, 9000], b: [9600, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 5000, to: 7200, sill: 600, head: 2500 }, { type: "double", from: 7900, to: 9100, into: [8500, 7600] }] },
        { a: [0, 9000], b: [4400, 9000], t: 220, bearing: true, openings: [{ type: "window", from: 1100, to: 3300, sill: 850, head: 2450 }] },
        { a: [0, 4400], b: [0, 9000], t: 220, bearing: true },
        { a: [0, 0], b: [0, 4400], t: 220, bearing: true },
        // Interior walls (exact crisp intersections)
        { a: [4400, 0], b: [4400, 3200], t: 160 },
        { a: [4400, 3200], b: [4400, 4400], t: 160, openings: [{ type: "door", from: 3350, to: 4250, into: [3200, 3800] }] },
        { a: [4400, 4400], b: [4400, 9000], t: 160, accent: "walnutSlats", openings: [{ type: "door", from: 4700, to: 5600, into: [3200, 5150] }] },
        { a: [0, 4400], b: [4400, 4400], t: 160 },
        { a: [4400, 3200], b: [9600, 3200], t: 160, openings: [{ type: "sliding", from: 6000, to: 7800 }] },
        { a: [9600, 0], b: [9600, 3200], t: 160 },
        { a: [9600, 3200], b: [9600, 4600], t: 160, openings: [{ type: "sliding", from: 3400, to: 4400 }] },
        { a: [9600, 4600], b: [9600, 9000], t: 160, openings: [{ type: "door", from: 5000, to: 5900, into: [10800, 5450] }] },
        { a: [9600, 4600], b: [13200, 4600], t: 160 },
      ],
      rooms: [
        { at: [2200, 2200], name: "宋韵主卧康养套间", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 130, edgeW: 320, cove: true } },
        { at: [2200, 6700], name: "雅集长辈次卧", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 280, cove: true } },
        { at: [7000, 1600], name: "明式禅意茶室书房", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 340, cove: true } },
        { at: [7000, 6100], name: "宋韵横厅客餐厅", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 150, edgeW: 360, cove: true } },
        { at: [11400, 2300], name: "明厨中西灶厨区", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
        { at: [11400, 6800], name: "干湿分离适老卫浴", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 100, edgeW: 260, cove: false } },
      ],
      furniture: [
        // NW Master Bedroom (0..4400, 0..4400)
        { key: "bed18", name: "宋韵胡桃木主卧大床", at: [1350, 1950], rot: 270 },
        { key: "nightstand", name: "主卧床头柜北", at: [520, 720], rot: 270 },
        { key: "nightstand", name: "主卧床头柜南", at: [520, 3180], rot: 270 },
        { key: "wardrobe", name: "主卧通顶实木衣柜", at: [3960, 1550], rot: 90, w: 2200, d: 580, h: 2200 },
        { key: "curtain", name: "主卧素纱电动帘", at: [2200, 220], rot: 0, w: 2400 },

        // SW Elderly Bedroom (0..4400, 4400..9000)
        { key: "bed15", name: "长辈适老康养床", at: [1320, 6950], rot: 270 },
        { key: "nightstand", name: "长辈一键呼叫床头柜", at: [520, 5800], rot: 270 },
        { key: "wardrobe", name: "长辈房防倾倒衣柜", at: [3960, 7450], rot: 90, w: 1900, d: 560, h: 2100 },
        { key: "armchair", name: "长辈窗边明式圈椅", at: [2600, 8180], rot: 180, w: 683, d: 683, h: 854 },

        // N-Mid Zen Tea Study (4400..9600, 0..3200) — showcases V100 Ming Roundback Chairs + Song Celadon Vase!
        { key: "diningTable4", name: "宋韵胡桃木品茗茶台", at: [6250, 1250], rot: 0, w: 1350, d: 740, h: 740 },
        { key: "armchair", name: "明式黄花梨禅意圈椅左", at: [5150, 1250], rot: 270, w: 683, d: 683, h: 854 },
        { key: "armchair", name: "明式黄花梨禅意圈椅右", at: [7350, 1250], rot: 90, w: 683, d: 683, h: 854 },
        { key: "bookshelf", name: "茶室博古藏书高柜", at: [9240, 1550], rot: 90, w: 1800, d: 360, h: 2180 },

        // Center-South Living & Dining Hall (4400..9600, 3200..9000)
        { key: "cabTV", name: "宋韵低矮胡桃木电视柜", at: [4800, 6820], rot: 270, w: 2050, d: 400, h: 460 },
        { key: "sofa", name: "新中式亚麻三人沙发", at: [7950, 6820], rot: 90, w: 1950, d: 840, h: 820 },
        { key: "coffeeTable", name: "宋韵长方实木主茶几", at: [6450, 6820], rot: 90, w: 1100, d: 620, h: 430 },
        { key: "rug", name: "素麻手工客厅地毯", at: [6600, 6820], rot: 0, w: 2650, d: 2150 },
        { key: "diningTable4", name: "新中式胡桃木家宴餐桌", at: [7650, 4050], rot: 0, w: 1300, d: 760, h: 750 },
        { key: "chair", name: "宋韵餐椅 1", at: [7280, 3540], rot: 0 },
        { key: "chair", name: "宋韵餐椅 2", at: [8020, 3540], rot: 0 },
        { key: "chair", name: "宋韵餐椅 3", at: [7280, 4560], rot: 180 },
        { key: "chair", name: "宋韵餐椅 4", at: [8020, 4560], rot: 180 },

        // NE Kitchen (9600..13200, 0..4600)
        { key: "counter", name: "中式明厨岩板操作台", at: [12720, 2100], rot: 90, w: 2800, d: 600, h: 860 },
        { key: "fridgeFrench", name: "嵌入式双门保鲜冰箱", at: [10320, 920], rot: 0 },

        // SE Bathroom (9600..13200, 4600..9000)
        { key: "vanity", name: "适老防滑双盆浴室柜", at: [11500, 5050], rot: 0, w: 1200, d: 520, h: 820 },
        { key: "toilet", name: "扶手感应智能马桶", at: [12620, 6250], rot: 90 },
        { key: "shower", name: "零高差助浴淋浴房", at: [11050, 8150], rot: 0, w: 1250, d: 1050, h: 2100 },
      ],
    },
  },

  // =========================================================================
  // 2. 88 m² 法式奶油亲子两居 (2D Floorplan-to-3D Path Flagship, Exact 11.0m x 8.0m)
  // =========================================================================
  {
    id: "french-cream-2bhk",
    name: "88 m² 法式奶油亲子两居",
    tier: "full_home",
    tierLabel: "户型图转 3D 样板",
    styleId: "cream",
    styleLabel: "法式奶油亲子",
    roomCount: 5,
    areaSummary: "11.0m × 8.0m 经典两居横厅（88.0 m² ｜ 5 大空间 ｜ 对应 2D 户型图样例 03 毫米级实景还原）",
    highlights: [
      "与聊天侧边栏「样例 03：88 m² 法式奶油亲子两居户型图」1:1 几何同构，直观演示 2D 建筑图纸到 3D 精装实景的完整跃迁",
      "融合 V100 多视角精模：客厅伊姆斯胡桃木休闲椅、主卧蒂芙尼孔雀彩绘玻璃台灯、电视柜极简全屋智能音箱",
      "法式人字拼地板 + 圆润奶油羊羔绒软装 + 亲子安全宽通道 + 全屋 60GHz 感应与鸿蒙 S2 中控联动",
    ],
    domain: "duplex_villa",
    anchorTallCabinets: true,
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 900,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.9,
      radarSensors: [
        { id: "fr-r1", name: "主卧柔光感应器", x: 2200, y: 2000, z: 2880, fovDeg: 360, maxRangeMm: 8500 },
        { id: "fr-r2", name: "亲子次卧守护感应器", x: 2200, y: 6000, z: 2880, fovDeg: 360, maxRangeMm: 8500 },
        { id: "fr-r3", name: "开放式厨房安防感应器", x: 6000, y: 1500, z: 2880, fovDeg: 360, maxRangeMm: 8500 },
        { id: "fr-r4", name: "卫生间防滑看护感应器", x: 9300, y: 1500, z: 2880, fovDeg: 360, maxRangeMm: 8500 },
        { id: "fr-r5", name: "奶油横厅客厅感应器", x: 6400, y: 5500, z: 2880, fovDeg: 360, maxRangeMm: 9500 },
        { id: "fr-r6", name: "奶油横厅餐厅感应器", x: 9300, y: 5500, z: 2880, fovDeg: 360, maxRangeMm: 9500 },
      ],
    },
    harmonyDevices: [
      { id: "fr-s2", kind: "control_panel_s2", name: "华为智能中控屏 S2 (入户横厅)", model: "HarmonyOS S2", floor: 1, x: 10820, y: 6600, z: 1400, rot: 90, roomName: "法式奶油横厅客餐厅" },
      { id: "fr-plc", kind: "plc_host", name: "华为全屋智能主机 SE", model: "PLC Host SE", floor: 1, x: 10820, y: 5400, z: 1250, rot: 90, roomName: "法式奶油横厅客餐厅" },
      { id: "fr-tv", kind: "smart_screen_v5", name: "华为智慧屏 S5 75英寸", model: "Vision S5", floor: 1, x: 4580, y: 6450, z: 1400, rot: 270, roomName: "法式奶油横厅客餐厅" },
      { id: "fr-rad-1", kind: "radar_60g", name: "顶装人体感应器 (亲子次卧)", model: "AI 康养传感器", floor: 1, x: 2200, y: 6000, z: 2880, rot: 0, roomName: "亲子次卧" },
      { id: "fr-rad-2", kind: "radar_60g", name: "顶装人体感应器 (主卧)", model: "AI 康养传感器", floor: 1, x: 2200, y: 2000, z: 2880, rot: 0, roomName: "主卧室" },
    ],
    activityUnits: [
      {
        id: "xau-fr-01",
        code: "XAU-FR-01",
        title: "法式奶油横厅亲子互动与会客单元",
        category: "living",
        floor: 1,
        bounds: { x: 4600, y: 3200, w: 6200, d: 4500 },
        harmonyMode: "welcome",
        contracts: ["横厅贯通视距 ≥5.5m", "伊姆斯单椅与主沙发留足围合谈话距", "无尖角通行主干道 ≥1200mm"],
        status: "pass",
      },
      {
        id: "xau-fr-02",
        code: "XAU-FR-02",
        title: "亲子成长阅读与安全睡眠单元",
        category: "living",
        floor: 1,
        bounds: { x: 250, y: 4200, w: 3900, d: 3550 },
        harmonyMode: "focus",
        contracts: ["书桌采光充足无眩光", "儿童房书柜全锚固防倾倒"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-fr-1",
        label: "两居日常动线：入户玄关 -> 奶油横厅客餐厅 -> 开放式厨房 -> 主卧室 -> 亲子次卧",
        floor: 1,
        points: [
          [9900, 7200],
          [8600, 4800],
          [6000, 4200],
          [6000, 2100],
          [5100, 3500],
          [2600, 3450],
          [5100, 4700],
          [2600, 5200],
        ],
        clearanceMm: 1000,
        status: "pass",
      },
    ],
    spec: {
      name: "88 m² 法式奶油亲子两居",
      height: 2950,
      phase: "renovate",
      autoElec: false,
      walls: [
        // Exact 11000 x 8000 perimeter
        { a: [0, 0], b: [4400, 0], t: 220, bearing: true, openings: [{ type: "window", from: 1100, to: 3300, sill: 850, head: 2450 }] },
        { a: [4400, 0], b: [7600, 0], t: 220, bearing: true, openings: [{ type: "window", from: 5200, to: 6800, sill: 950, head: 2450 }] },
        { a: [7600, 0], b: [11000, 0], t: 220, bearing: true, openings: [{ type: "window", from: 9100, to: 10200, sill: 1050, head: 2450 }] },
        { a: [11000, 0], b: [11000, 3000], t: 220, bearing: true },
        { a: [11000, 3000], b: [11000, 8000], t: 220, bearing: true },
        { a: [4400, 8000], b: [11000, 8000], t: 220, bearing: true, openings: [{ type: "window", from: 5400, to: 8800, sill: 600, head: 2500 }, { type: "door", from: 9500, to: 10450, into: [9950, 6800] }] },
        { a: [0, 8000], b: [4400, 8000], t: 220, bearing: true, openings: [{ type: "window", from: 1100, to: 3300, sill: 850, head: 2450 }] },
        { a: [0, 4000], b: [0, 8000], t: 220, bearing: true },
        { a: [0, 0], b: [0, 4000], t: 220, bearing: true },
        // Interior partitions matching sample-french-2bhk-floorplan.png
        { a: [4400, 0], b: [4400, 3000], t: 160 },
        { a: [4400, 3000], b: [4400, 4000], t: 160, openings: [{ type: "door", from: 3100, to: 3900, into: [3200, 3500] }] },
        { a: [4400, 4000], b: [4400, 8000], t: 160, openings: [{ type: "door", from: 4300, to: 5150, into: [3200, 4700] }] },
        { a: [0, 4000], b: [4400, 4000], t: 160 },
        { a: [4400, 3000], b: [7600, 3000], t: 160, openings: [{ type: "sliding", from: 5400, to: 6800 }] },
        { a: [7600, 3000], b: [11000, 3000], t: 160, openings: [{ type: "door", from: 8100, to: 8950, into: [8500, 1800] }] },
        { a: [7600, 0], b: [7600, 3000], t: 160 },
      ],
      rooms: [
        { at: [2200, 2000], name: "主卧室", mat: "herring", wallMat: "wallpaper", ceil: { type: "edge", drop: 120, edgeW: 320, cove: true } },
        { at: [6000, 1500], name: "开放式厨房", mat: "marble", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 260, cove: false } },
        { at: [9300, 1500], name: "干湿分离卫生间", mat: "marble", wallMat: "latexWhite", ceil: { type: "flat", drop: 90, edgeW: 260, cove: false } },
        { at: [2200, 6000], name: "亲子次卧", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 90, edgeW: 280, cove: true } },
        { at: [7700, 5500], name: "法式奶油横厅客餐厅", mat: "herring", wallMat: "wallpaper", ceil: { type: "edge", drop: 130, edgeW: 340, cove: true } },
      ],
      furniture: [
        // Master Bedroom (0..4400, 0..4000)
        { key: "bed18", name: "法式奶油云朵双人床", at: [1320, 1850], rot: 270 },
        { key: "nightstand", name: "主卧奶油床头柜北", at: [520, 650], rot: 270 },
        { key: "nightstand", name: "主卧奶油床头柜南", at: [520, 3050], rot: 270 },
        { key: "wardrobe", name: "法式线条通顶衣柜", at: [3960, 1450], rot: 90, w: 2000, d: 560, h: 2200 },
        { key: "curtain", name: "主卧梦幻柔纱帘", at: [2200, 220], rot: 0, w: 2400 },

        // Open Kitchen (4400..7600, 0..3000) — keep north window clear of curtains
        { key: "counter", name: "奶油岩板一字型橱柜", at: [7150, 1550], rot: 90, w: 2200, d: 560, h: 860 },
        { key: "fridgeFrench", name: "奶油白嵌入式法式冰箱", at: [4980, 1750], rot: 270 },

        // Bathroom (7600..11000, 0..3000) — keep center open for >=1500mm wheelchair turning
        { key: "vanity", name: "法式弧形浴室柜", at: [10600, 1080], rot: 90, w: 960, d: 460, h: 820 },
        { key: "toilet", name: "智能洁白马桶", at: [10520, 2240], rot: 90 },
        { key: "shower", name: "极窄金框玻璃淋浴房", at: [8180, 740], rot: 0, w: 940, d: 940, h: 2100 },

        // Kids Bedroom (0..4400, 4000..8000)
        { key: "bed12", name: "亲子成长护栏单人床", at: [1150, 5350], rot: 270 },
        { key: "desk", name: "亲子绘本学习书桌", at: [2750, 7420], rot: 180, w: 1260, d: 580, h: 750 },
        { key: "ergonomicChair", name: "儿童成长工学椅", at: [2750, 6720], rot: 0 },
        { key: "bookshelf", name: "亲子绘本防倾倒书柜", at: [3960, 6650], rot: 90, w: 1450, d: 380, h: 1950 },

        // French Cream Horizontal Living-Dining Hall (4400..11000, 3000..8000)
        { key: "cabTV", name: "法式奶油悬空电视柜", at: [4800, 6100], rot: 270, w: 1950, d: 400, h: 440 },
        { key: "sofa", name: "法式羊羔绒奶油主沙发", at: [7700, 6100], rot: 90, w: 2050, d: 860, h: 800 },
        { key: "coffeeTable", name: "云朵奶油矮茶几", at: [6250, 6100], rot: 90, w: 1100, d: 620, h: 400 },
        { key: "armchair", name: "伊姆斯胡桃木休闲单椅", at: [6300, 4400], rot: 15, w: 544, d: 544, h: 680 },
        { key: "rug", name: "奶油几何编织地毯", at: [6400, 6100], rot: 0, w: 2600, d: 2200 },
        { key: "diningTable4", name: "法式原木四人餐桌", at: [9350, 4450], rot: 0, w: 1320, d: 800, h: 750 },
        { key: "chair", name: "法式藤编餐椅 1", at: [8950, 3860], rot: 0 },
        { key: "chair", name: "法式藤编餐椅 2", at: [9750, 3860], rot: 0 },
        { key: "chair", name: "法式藤编餐椅 3", at: [8950, 5040], rot: 180 },
        { key: "chair", name: "法式藤编餐椅 4", at: [9750, 5040], rot: 180 },
      ],
    },
  },

  // =========================================================================
  // 3. 设计师多视角软装定制样板厅 (Image-to-3D Path Flagship — ALL 6 V100 Multi-View GLBs!)
  // =========================================================================
  {
    id: "bespoke-asset-gallery",
    name: "设计师多视角软装定制样板厅",
    tier: "suite",
    tierLabel: "图生 3D 定制样板",
    styleId: "modern",
    styleLabel: "美术馆级定制软装",
    roomCount: 3,
    areaSummary: "10.4m × 7.0m 美术馆级定制展厅（72.8 m² ｜ 3 大连通展区 ｜ 一次性实景陈列全部 6 件 V100 多视角精模）",
    highlights: [
      "全景实景呈现 6 件真实 V100 Hunyuan3D-2mv 多视角重建精模：伊姆斯休闲椅、明式圈椅、宋韵青瓷梅瓶、蒂芙尼孔雀台灯、布加迪雕塑茶几、极简声学音箱",
      "全部单品保留原始多视角 PBR 贴图与真实毫米级物理标定（36K–48K 面），支持近距环绕鉴赏、台面吸附与自由拖拽试摆",
      "配齐鸿蒙 S2 中控、PLC 网关、Sound X 与 60GHz 顶装感应，兼顾美术馆级陈列质感与无障碍 1.5 米回游动线",
    ],
    domain: "commercial_showroom",
    anchorTallCabinets: true,
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 900,
      seismicIntensity: 7,
      radarCheck: true,
      minRadarCoverageRatio: 0.92,
      radarSensors: [
        { id: "gal-r1", name: "主会客软装展厅北感应器", x: 3200, y: 2000, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "gal-r2", name: "主会客软装展厅南感应器", x: 3200, y: 5000, z: 3100, fovDeg: 360, maxRangeMm: 9500 },
        { id: "gal-r3", name: "东方雅集茶艺区感应器", x: 8400, y: 2100, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
        { id: "gal-r4", name: "鸿蒙玄关序厅感应器", x: 8400, y: 5600, z: 3100, fovDeg: 360, maxRangeMm: 9000 },
      ],
    },
    harmonyDevices: [
      { id: "gal-s2", kind: "control_panel_s2", name: "展厅华为智能中控屏 S2", model: "HarmonyOS S2 Pro", floor: 1, x: 10220, y: 5200, z: 1420, rot: 90, roomName: "鸿蒙声学玄关序厅" },
      { id: "gal-plc", kind: "plc_host", name: "华为全屋智能 PLC 网关主机", model: "PLC Host SE", floor: 1, x: 10220, y: 6150, z: 1250, rot: 90, roomName: "鸿蒙声学玄关序厅" },
      { id: "gal-tv", kind: "smart_screen_v5", name: "华为智慧屏 V5 Pro 85英寸", model: "Vision V5 Pro", floor: 1, x: 3200, y: 220, z: 1450, rot: 0, roomName: "现代会客软装主展厅" },
      { id: "gal-rad-1", kind: "radar_60g", name: "顶装人体感应器 (主展厅)", model: "AI 空间传感器", floor: 1, x: 3200, y: 3500, z: 3100, rot: 0, roomName: "现代会客软装主展厅" },
      { id: "gal-rad-2", kind: "radar_60g", name: "顶装人体感应器 (茶艺区)", model: "AI 空间传感器", floor: 1, x: 8400, y: 2100, z: 3100, rot: 0, roomName: "东方雅集茶艺展陈区" },
    ],
    activityUnits: [
      {
        id: "xau-gal-01",
        code: "XAU-GAL-01",
        title: "现代会客多视角软装主陈列单元",
        category: "commercial",
        floor: 1,
        bounds: { x: 400, y: 400, w: 5600, d: 6200 },
        harmonyMode: "welcome",
        contracts: ["伊姆斯单椅 / 布加迪雕塑边几 / 蒂芙尼彩绘台灯 / 声学音箱 4 件实测精模零干涉落位", "环游观赏通道 ≥1200mm"],
        status: "pass",
      },
      {
        id: "xau-gal-02",
        code: "XAU-GAL-02",
        title: "东方馆藏多视角茶艺品鉴单元",
        category: "living",
        floor: 1,
        bounds: { x: 6600, y: 300, w: 3500, d: 3600 },
        harmonyMode: "focus",
        contracts: ["明式黄花梨圈椅对坐 + 宋韵青瓷梅瓶居中桌面陈列", "博古架防倾倒靠墙锚固"],
        status: "pass",
      },
    ],
    activityFlows: [
      {
        id: "flow-gal-1",
        label: "软装样板厅观展动线：鸿蒙玄关序厅 -> 现代会客软装主展厅 -> 东方雅集茶艺展陈区",
        floor: 1,
        points: [
          [8400, 6200],
          [6900, 5450],
          [5200, 5200],
          [3200, 4800],
          [5200, 2200],
          [7300, 2200],
          [8400, 3200],
        ],
        clearanceMm: 1150,
        status: "pass",
      },
    ],
    spec: {
      name: "设计师多视角软装定制样板厅",
      height: 3200,
      phase: "renovate",
      autoElec: false,
      walls: [
        // Outer shell (10400 x 7000)
        { a: [0, 0], b: [6400, 0], t: 220, bearing: true, accent: "walnutSlats" },
        { a: [6400, 0], b: [10400, 0], t: 220, bearing: true, openings: [{ type: "window", from: 7400, to: 9400, sill: 800, head: 2650 }] },
        { a: [10400, 0], b: [10400, 4200], t: 220, bearing: true },
        { a: [10400, 4200], b: [10400, 7000], t: 220, bearing: true },
        { a: [6400, 7000], b: [10400, 7000], t: 220, bearing: true, openings: [{ type: "door", from: 7900, to: 8900, into: [8400, 5800] }] },
        { a: [0, 7000], b: [6400, 7000], t: 220, bearing: true, openings: [{ type: "window", from: 1200, to: 5200, sill: 550, head: 2700 }] },
        { a: [0, 0], b: [0, 7000], t: 220, bearing: true, accent: "sinteredStone", openings: [{ type: "window", from: 1800, to: 5200, sill: 600, head: 2700 }] },
        // Open gallery dividers
        { a: [6400, 0], b: [6400, 4200], t: 160, openings: [{ type: "sliding", from: 1300, to: 3100 }] },
        { a: [6400, 4200], b: [6400, 7000], t: 160, openings: [{ type: "sliding", from: 4800, to: 6200 }] },
        { a: [6400, 4200], b: [10400, 4200], t: 160, openings: [{ type: "sliding", from: 7600, to: 9200 }] },
      ],
      rooms: [
        { at: [3200, 3500], name: "现代会客软装主展厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 140, edgeW: 360, cove: true } },
        { at: [8400, 2100], name: "东方雅集茶艺展陈区", mat: "walnut", wallMat: "latexWarm", ceil: { type: "edge", drop: 130, edgeW: 320, cove: true } },
        { at: [8400, 5600], name: "鸿蒙声学玄关序厅", mat: "marble", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 280, cove: true } },
      ],
      furniture: [
        // Main Gallery Living Salon (0..6400, 0..7000)
        { key: "cabTV", name: "展厅岩板主电视柜", at: [3200, 440], rot: 0, w: 2600, d: 460, h: 450 },
        { key: "rug", name: "美术馆手工羊毛地毯", at: [3200, 3550], rot: 0, w: 3800, d: 2800 },
        { key: "coffeeTable", name: "展厅胡桃木低矮主茶几", at: [3200, 3150], rot: 0, w: 1350, d: 720, h: 400 },
        { key: "sofa", name: "现代极简布艺主沙发", at: [3200, 4750], rot: 180, w: 2400, d: 920, h: 820 },
        { key: "sideTable", name: "沙发西侧灯饰展示边几", at: [1480, 4750], rot: 0, w: 560, d: 560, h: 560 },
        // Real V100 Multi-View GLB #1: Eames LCW Walnut Lounge Chair
        { key: "armchair", name: "伊姆斯胡桃木胶合板休闲椅", at: [1520, 2950], rot: 315, w: 544, d: 544, h: 680 },
        // Real V100 Multi-View GLB #5: Bugatti Sculptural Wood Tea Table
        { key: "sideTable", name: "布加迪雕塑实木茶艺边几", at: [5150, 2950], rot: 0, w: 580, d: 580, h: 715 },
        { key: "bigPlant", name: "展厅雕塑琴叶榕", at: [750, 920], rot: 0 },
        { key: "curtain", name: "主展厅全景电动柔纱帘", at: [3200, 6780], rot: 180, w: 4200 },

        // NE Oriental Tea Gallery (6400..10400, 0..4200)
        { key: "diningTable4", name: "东方雅集胡桃木茶艺主桌", at: [8400, 2250], rot: 0, w: 1360, d: 740, h: 740 },
        // Real V100 Multi-View GLB #2 (pair): Ming Huanghuali Roundback Chairs
        { key: "armchair", name: "明式黄花梨禅意圈椅 A", at: [7220, 2250], rot: 270, w: 683, d: 683, h: 854 },
        { key: "armchair", name: "明式黄花梨禅意圈椅 B", at: [9580, 2250], rot: 90, w: 683, d: 683, h: 854 },
        { key: "bookshelf", name: "馆藏多宝博古高柜", at: [8400, 480], rot: 0, w: 1800, d: 360, h: 2150 },

        // SE Entry Foyer (6400..10400, 4200..7000)
        { key: "sideboard", name: "玄关端景雕塑展示条案", at: [9880, 5550], rot: 90, w: 1500, d: 440, h: 820 },
      ],
    },
  },
];
