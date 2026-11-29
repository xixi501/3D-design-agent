import fs from "node:fs";
import path from "node:path";
import {
  applyStyle,
  auditSafety,
  catalog,
  checkScene,
  clone,
  importDocument,
  SceneError,
  styleTypes,
  type Plan,
  type SafetyProfile,
} from "../../../packages/scene-core/src/index.js";
import { assignCoherentHeroAssets } from "./hero-selector.js";

export interface StyleThemePack {
  id: string;
  label: string;
  badge: string;
  furnitureStyle: string;
  floorMaterial: string;
  wallMaterial: string;
  ceiling: { type: "none" | "flat" | "edge"; drop: number; edgeW: number; cove: boolean };
  enableSafetyProfile?: boolean;
  description: string;
}

export const STYLE_THEME_PACKS: Record<string, StyleThemePack> = {
  european: {
    id: "european",
    label: "欧式古典",
    badge: "欧式古典",
    furnitureStyle: "luxury",
    floorMaterial: "marble",
    wallMaterial: "latexWarm",
    ceiling: { type: "edge", drop: 160, edgeW: 400, cove: true },
    description: "大理石地面、暖杏护墙、回光灯槽吊顶与胡桃鎏金弧形家具",
  },
  chinese: {
    id: "chinese",
    label: "新中式",
    badge: "新中式",
    furnitureStyle: "chinese",
    floorMaterial: "walnut",
    wallMaterial: "latexWarm",
    ceiling: { type: "edge", drop: 140, edgeW: 360, cove: true },
    description: "深胡桃木地面、东方留白暖墙、格栅床屏与黄铜五金茶韵家具",
  },
  modern: {
    id: "modern",
    label: "现代极简",
    badge: "现代极简",
    furnitureStyle: "modern",
    floorMaterial: "oak",
    wallMaterial: "latexWhite",
    ceiling: { type: "flat", drop: 80, edgeW: 300, cove: false },
    description: "利落几何线条、暖橡木地板、极简白墙与哑光黑金属脚架",
  },
  japanese: {
    id: "japanese",
    label: "日式原木",
    badge: "日式原木",
    furnitureStyle: "japanese",
    floorMaterial: "oak",
    wallMaterial: "latexWarm",
    ceiling: { type: "none", drop: 0, edgeW: 300, cove: false },
    description: "温润浅原木与棉麻肌理、低重心通透排布与自然绿意点缀",
  },
  cream: {
    id: "cream",
    label: "法式奶油",
    badge: "法式奶油",
    furnitureStyle: "cream",
    floorMaterial: "herring",
    wallMaterial: "wallpaper",
    ceiling: { type: "edge", drop: 120, edgeW: 340, cove: true },
    description: "羊羔绒圆润墩座造型、奶杏柔光墙地一体与纱帘漫射光感",
  },
  aging_care: {
    id: "aging_care",
    label: "适老康养",
    badge: "适老康养",
    furnitureStyle: "nordic",
    floorMaterial: "oak",
    wallMaterial: "latexWarm",
    ceiling: { type: "flat", drop: 80, edgeW: 300, cove: true },
    enableSafetyProfile: true,
    description: "国标 Ø1500mm 轮椅无障碍动线、全高柜 L 型防震墙锚与鸿蒙雷达全覆盖",
  },
};

const STYLEABLE_TYPES = new Set<string>(styleTypes as string[]);

const STYLE_ARCHITECTURAL_PALETTES: Record<
  string,
  {
    doorColor: string;
    wardrobeColor: string;
    cabinetColor: string;
    kitchenCounterColor: string;
    kitchenWallCabColor: string;
    wallPanelColor: string;
    rugColor: string;
    curtainColor: string;
  }
> = {
  modern: {
    doorColor: "#b89f82",
    wardrobeColor: "#ded8ce",
    cabinetColor: "#c9b59c",
    kitchenCounterColor: "#d7d1c7",
    kitchenWallCabColor: "#e3ded5",
    wallPanelColor: "#b59672",
    rugColor: "#ebe5db",
    curtainColor: "#f0ebe1",
  },
  japanese: {
    doorColor: "#c2a580",
    wardrobeColor: "#e6dfd3",
    cabinetColor: "#cfa97e",
    kitchenCounterColor: "#dfd7ca",
    kitchenWallCabColor: "#ebe4d8",
    wallPanelColor: "#c7a67b",
    rugColor: "#ece6da",
    curtainColor: "#f3eee4",
  },
  cream: {
    doorColor: "#d8ccbc",
    wardrobeColor: "#ece5d8",
    cabinetColor: "#dfd5c5",
    kitchenCounterColor: "#e6dfd4",
    kitchenWallCabColor: "#f0eae0",
    wallPanelColor: "#d8cbb8",
    rugColor: "#f0e9de",
    curtainColor: "#f6f1e8",
  },
  chinese: {
    doorColor: "#6e4c36",
    wardrobeColor: "#ddd4c6",
    cabinetColor: "#694732",
    kitchenCounterColor: "#cfc6b8",
    kitchenWallCabColor: "#dfd8cc",
    wallPanelColor: "#6f4d37",
    rugColor: "#e3dacb",
    curtainColor: "#ece4d6",
  },
  european: {
    doorColor: "#7d5c43",
    wardrobeColor: "#e5ded2",
    cabinetColor: "#7f5d44",
    kitchenCounterColor: "#dfd8cc",
    kitchenWallCabColor: "#ebe5da",
    wallPanelColor: "#8b694e",
    rugColor: "#e8e1d5",
    curtainColor: "#efe9dd",
  },
  aging_care: {
    doorColor: "#bfa280",
    wardrobeColor: "#e5dfd4",
    cabinetColor: "#cbb294",
    kitchenCounterColor: "#ddd7cc",
    kitchenWallCabColor: "#e9e4da",
    wallPanelColor: "#c2a480",
    rugColor: "#eae4d9",
    curtainColor: "#f2ede4",
  },
};

export function harmonizePlanPalette(plan: Plan, styleId = "modern"): Plan {
  const key = styleId === "luxury" ? "european" : styleId === "nordic" ? "japanese" : styleId;
  const pal = STYLE_ARCHITECTURAL_PALETTES[key] || STYLE_ARCHITECTURAL_PALETTES.modern;
  for (const op of plan.openings || []) {
    if (["door", "double", "unequal"].includes(op.type)) {
      op.color = pal.doorColor;
    }
  }
  for (const item of plan.furniture || []) {
    if (["cabSlide", "wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe"].includes(item.key)) {
      item.color = pal.wardrobeColor;
    } else if (["counter", "lCounter", "uCounter", "kitchenIsland"].includes(item.key)) {
      item.color = pal.kitchenCounterColor;
    } else if (item.key === "cabWall") {
      item.color = pal.kitchenWallCabColor;
    } else if (["shoeCabinet", "consoleTable", "sideboard", "cabSideboard", "cabShoe"].includes(item.key)) {
      item.color = pal.cabinetColor;
    } else if (item.key === "wallPanel") {
      item.color = pal.wallPanelColor;
    } else if (["rug", "roundRug", "doormat"].includes(item.key)) {
      const isSingleDarkTech =
        !["cream", "japanese"].includes(key) &&
        (plan.rooms || []).length === 1 &&
        (plan.rooms || []).some((r) => r.mat === "darkWood");
      if (item.color !== "#353942") {
        item.color = isSingleDarkTech ? "#353942" : pal.rugColor;
      }
    } else if (["curtain", "sheer"].includes(item.key)) {
      const isSingleDarkTech =
        !["cream", "japanese"].includes(key) &&
        (plan.rooms || []).length === 1 &&
        (plan.rooms || []).some((r) => r.mat === "darkWood");
      if (item.color !== "#4c515c") {
        item.color = isSingleDarkTech ? "#4c515c" : pal.curtainColor;
      }
    }
  }
  return plan;
}

export function applyStylePackToPlan(plan: Plan, styleId: string): Plan {
  const pack = STYLE_THEME_PACKS[styleId] || STYLE_THEME_PACKS.modern;
  const next = clone(plan);
  const wetKeywords = ["厨", "卫", "浴", "厕", "阳"];
  for (const room of next.rooms) {
    const isWet = wetKeywords.some((kw) => (room.name || "").includes(kw));
    if (!isWet) {
      if (!["darkWood", "gymRubber", "matteTile", "softOak"].includes(room.mat || "")) room.mat = pack.floorMaterial;
      room.wallMat = pack.wallMaterial;
      room.ceil = clone(pack.ceiling);
    }
  }
  for (const item of next.furniture) {
    if (STYLEABLE_TYPES.has(item.type)) {
      const isSingleDarkTechRoom = next.rooms.length === 1 && next.rooms.some((r) => r.mat === "darkWood");
      const keepRugColor = (item.key === "rug" || item.key === "roundRug") && (item.color === "#353942" || isSingleDarkTechRoom);
      applyStyle(item, pack.furnitureStyle);
      if (keepRugColor) item.color = "#353942";
    }
    if (
      pack.enableSafetyProfile &&
      item.h >= 1400 &&
      item.h / Math.max(1, Math.min(item.w, item.d)) >= 2.0
    ) {
      item.opt = { ...(item.opt || {}), wallAnchored: true };
    }
  }
  if (pack.enableSafetyProfile) {
    const existingSource = next.source || { kind: "safety-profile" };
    const roomSensors = next.rooms.length
      ? next.rooms.map((r, idx) => ({
          id: `radar-room-${idx + 1}`,
          name: `${r.name || "空间"}吸顶康养雷达`,
          x: r.x,
          y: r.y,
          z: Math.min(2750, (next.height || 2800) - 50),
          fovDeg: 360,
          maxRangeMm: 7500,
        }))
      : [
          {
            id: "radar-auto-1",
            name: "鸿蒙AI超感防跌倒雷达",
            x: 2400,
            y: 2000,
            z: 2700,
            fovDeg: 360,
            maxRangeMm: 7500,
          },
        ];
    next.source = {
      ...existingSource,
      kind: existingSource.kind || "safety-profile",
      safetyProfile: {
        enabled: true,
        elderlyWheelchair: true,
        wheelchairDiameterMm: 1500,
        accessibleCorridorMm: 850,
        seismicIntensity: 7,
        radarCheck: true,
        minRadarCoverageRatio: 0.85,
        radarSensors: existingSource.safetyProfile?.radarSensors?.length
          ? existingSource.safetyProfile.radarSensors
          : roomSensors,
      },
    };
  }
  harmonizePlanPalette(next, styleId);
  return assignCoherentHeroAssets(next, styleId);
}

export interface CompileHouseSpecOptions {
  styleId?: string;
  furnitureStyle?: string;
  safetyProfile?: SafetyProfile;
  anchorTallCabinets?: boolean;
  autoHealCollisions?: boolean;
}

export function compileSafeHouseSpec(
  rawSpec: Record<string, any>,
  options: CompileHouseSpecOptions = {},
): Plan {
  const spec = clone(rawSpec);
  if (Array.isArray(spec.furniture)) {
    spec.furniture = spec.furniture.filter(
      (f: any) => f && typeof f.key === "string" && Object.hasOwn(catalog, f.key),
    );
  }
  const imported = importDocument(spec);
  let plan = imported.plan;

  // Preserve per-wall independent PBR accent & custom interior color from HouseSpec walls or wallAccents
  const accentSpecs = [
    ...(Array.isArray(rawSpec.walls) ? rawSpec.walls : []),
    ...(Array.isArray(rawSpec.wallAccents) ? rawSpec.wallAccents : []),
  ];
  if (accentSpecs.length && plan.walls?.length) {
    const nodeById = new Map(plan.nodes.map((n) => [n.id, n]));
    for (const rw of accentSpecs) {
      if (!rw || (!rw.accent && !rw.color) || !Array.isArray(rw.a) || !Array.isArray(rw.b)) continue;
      const [ax, ay] = rw.a;
      const [bx, by] = rw.b;
      for (const pw of plan.walls) {
        const na = nodeById.get(pw.a);
        const nb = nodeById.get(pw.b);
        if (!na || !nb) continue;
        const matchFwd =
          Math.abs(na.x - ax) <= 10 && Math.abs(na.y - ay) <= 10 &&
          Math.abs(nb.x - bx) <= 10 && Math.abs(nb.y - by) <= 10;
        const matchRev =
          Math.abs(na.x - bx) <= 10 && Math.abs(na.y - by) <= 10 &&
          Math.abs(nb.x - ax) <= 10 && Math.abs(nb.y - ay) <= 10;
        if (matchFwd || matchRev) {
          if (rw.accent) (pw as any).accent = rw.accent;
          if (rw.color) pw.color = rw.color;
        }
      }
    }
  }

  if (options.safetyProfile) {
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      safetyProfile: options.safetyProfile,
    };
  }

  if (options.styleId && STYLE_THEME_PACKS[options.styleId]) {
    plan = applyStylePackToPlan(plan, options.styleId);
  } else if (options.furnitureStyle) {
    for (const item of plan.furniture) {
      if (STYLEABLE_TYPES.has(item.type)) {
        applyStyle(item, options.furnitureStyle);
      }
    }
  }

  if (options.safetyProfile) {
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      safetyProfile: options.safetyProfile,
    };
  }

  if (options.anchorTallCabinets) {
    for (const item of plan.furniture) {
      if (item.h >= 1400 && item.h / Math.max(1, Math.min(item.w, item.d)) >= 2.0) {
        item.opt = { ...(item.opt || {}), wallAnchored: true };
      }
    }
  }

  if (options.autoHealCollisions) {
    const essentialTypes = new Set([
      "bed",
      "sofa",
      "lSofa",
      "diningTable",
      "roundTable",
      "ovalTable",
      "teaTable",
      "desk",
      "toilet",
      "vanity",
      "shower",
      "counter",
      "lCounter",
    ]);
    for (let pass = 0; pass < 14; pass++) {
      const report = checkScene(plan);
      const blocking = report.issues.filter(
        (i: any) =>
          i.blocking !== false &&
          i.level === "error" &&
          !String(i.code || "").startsWith("WHEELCHAIR_") &&
          !String(i.code || "").startsWith("SENSOR_") &&
          !String(i.code || "").startsWith("SEISMIC_"),
      );
      if (!blocking.length) break;
      const issue = blocking.find((i) => (i.objectIds || []).length > 0);
      if (!issue) break;
      const candidates = (issue.objectIds || [])
        .map((oid) => plan.furniture.find((f) => f.id === oid))
        .filter(Boolean) as any[];
      if (!candidates.length) break;
      // If openable furniture faces wall, rotate it 180 deg first before deleting!
      if (issue.code === "OPENABLE_FRONT_BLOCKED" && candidates.length === 1) {
        const target = candidates[0];
        if (!target._rotatedOnce) {
          target.rot = ((target.rot || 0) + 180) % 360;
          target._rotatedOnce = true;
          continue;
        }
      }
      const nonEssential = candidates.find((f) => !essentialTypes.has(f.type));
      if (!nonEssential) {
        // Never delete essential anchor fixtures (beds, toilets, showers, sofas, kitchens)
        break;
      }
      plan.furniture = plan.furniture.filter((f) => f.id !== nonEssential.id);
    }
    for (const item of plan.furniture as any[]) {
      delete item._rotatedOnce;
    }
  }

  return assignCoherentHeroAssets(
    plan,
    options.styleId || options.furnitureStyle || "modern",
  );
}

export interface ShowcaseTemplateMeta {
  id: string;
  name: string;
  tier: "edu_lab" | "single" | "suite" | "full_home" | "safety_lab";
  tierLabel: string;
  styleId: string;
  styleLabel: string;
  roomCount: number;
  areaSummary: string;
  highlights: string[];
  fixtureFile?: string;
  spec?: Record<string, any>;
  anchorTallCabinets?: boolean;
  safetyProfile?: SafetyProfile;
}

export const SHOWCASE_TEMPLATES: ShowcaseTemplateMeta[] = [
  {
    id: "bio-chem-teaching-lab",
    name: "演境 · 基础理化与生物教学实验室",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "🧪 理化生物实验室",
    roomCount: 1,
    areaSummary: "9.2m × 6.8m（62.6㎡ · 22 件参数化教学设施）",
    highlights: [
      "上下升降黑板 + 投影幕布 + 可升降讲台 + 教师演示实验台",
      "4 组学生分组实验岛台与 8 把圆凳，通道 ≥ 1100 mm",
      "2 个可开合玻璃门器材标本柜 + 备品清洗台，支持一键放入 3D 实验仪器并导出 VR GLB",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 基础理化与生物教学实验室",
      height: 3000,
      phase: "original",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [9200, 0], t: 200, bearing: true },
        {
          a: [9200, 0],
          b: [9200, 6800],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1200, to: 3000, sill: 950, head: 2450 },
            { type: "window", from: 4000, to: 5800, sill: 950, head: 2450 },
          ],
        },
        {
          a: [9200, 6800],
          b: [0, 6800],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 4050, to: 5150, into: [4600, 5600] }],
        },
        { a: [0, 6800], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        {
          at: [4600, 3400],
          name: "基础理化与生物教学实验室",
          mat: "tile",
          wallMat: "latexWhite",
          ceil: { type: "none" },
        },
      ],
      furniture: [
        { key: "slidingBoard", at: [4400, 220], rot: 0, name: "上下升降教学黑板" },
        { key: "projScreen", at: [7550, 170], rot: 0, name: "教学投影幕布" },
        { key: "lectern", at: [2350, 1150], rot: 0, name: "教师可升降讲台" },
        { key: "kitchenIsland", at: [5200, 1150], rot: 0, name: "教师演示实验台" },
        { key: "kitchenIsland", at: [3000, 3000], rot: 0, name: "学生实验台 A1（显微观察）" },
        { key: "stool", at: [2550, 3720], rot: 180, name: "实验圆凳 A1-1" },
        { key: "stool", at: [3450, 3720], rot: 180, name: "实验圆凳 A1-2" },
        { key: "kitchenIsland", at: [6000, 3000], rot: 0, name: "学生实验台 A2（化学滴定）" },
        { key: "stool", at: [5550, 3720], rot: 180, name: "实验圆凳 A2-1" },
        { key: "stool", at: [6450, 3720], rot: 180, name: "实验圆凳 A2-2" },
        { key: "kitchenIsland", at: [3000, 4900], rot: 0, name: "学生实验台 B1（生物切片）" },
        { key: "stool", at: [2550, 5620], rot: 180, name: "实验圆凳 B1-1" },
        { key: "stool", at: [3450, 5620], rot: 180, name: "实验圆凳 B1-2" },
        { key: "kitchenIsland", at: [6000, 4900], rot: 0, name: "学生实验台 B2（酸碱中和）" },
        { key: "stool", at: [5550, 5620], rot: 180, name: "实验圆凳 B2-1" },
        { key: "stool", at: [6450, 5620], rot: 180, name: "实验圆凳 B2-2" },
        { key: "displayCabinet", at: [320, 1850], rot: 270, name: "玻璃门仪器标本柜 1" },
        { key: "displayCabinet", at: [320, 3150], rot: 270, name: "玻璃门仪器标本柜 2" },
        { key: "lockers", at: [345, 4800], rot: 270, name: "实验护目镜与实验服储物柜" },
        { key: "pantryCounter", at: [8620, 2100], rot: 90, name: "实验备品清洗台 1" },
        { key: "pantryCounter", at: [8620, 4600], rot: 90, name: "实验备品清洗台 2" },
        { key: "fileCabinet", at: [8800, 6220], rot: 90, name: "实验安全记录与试剂台账柜" },
      ],
    },
  },
  {
    id: "multimedia-seminar-room",
    name: "演境 · 跨学科多媒体研讨教室",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "多媒体研讨室",
    roomCount: 1,
    areaSummary: "7.6m × 5.8m（44.1㎡ · 14 件教学研讨设施）",
    highlights: [
      "移动白板 + 悬挂投影幕布 + 移动会议平板 + 讲台",
      "6 座协作研讨长桌活动组，支持小组讨论与虚拟教学展示",
      "西墙书架与储物柜开启净空与南门通行全量校验通过",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 跨学科多媒体研讨教室",
      height: 3000,
      phase: "original",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [7600, 0], t: 200, bearing: true },
        {
          a: [7600, 0],
          b: [7600, 5800],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 1800, to: 4000, sill: 950, head: 2450 }],
        },
        {
          a: [7600, 5800],
          b: [0, 5800],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 3250, to: 4350, into: [3800, 4600] }],
        },
        { a: [0, 5800], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        {
          at: [3800, 2900],
          name: "跨学科多媒体研讨室",
          mat: "oak",
          wallMat: "latexWhite",
          ceil: { type: "none" },
        },
      ],
      furniture: [
        { key: "whiteboard", at: [2000, 200], rot: 0, name: "书写白板" },
        { key: "projScreen", at: [4600, 170], rot: 0, name: "投影幕布" },
        { key: "mobileDisplay", at: [6450, 1100], rot: 0, name: "交互智慧屏" },
        { key: "lectern", at: [2200, 1250], rot: 0, name: "可升降讲台" },
        { key: "conferenceTable", at: [4100, 3100], rot: 0, name: "跨学科研讨长桌" },
        { key: "trainingChair", at: [3100, 2220], rot: 0, name: "研讨椅 1" },
        { key: "trainingChair", at: [4100, 2220], rot: 0, name: "研讨椅 2" },
        { key: "trainingChair", at: [5100, 2220], rot: 0, name: "研讨椅 3" },
        { key: "trainingChair", at: [3100, 3980], rot: 180, name: "研讨椅 4" },
        { key: "trainingChair", at: [4100, 3980], rot: 180, name: "研讨椅 5" },
        { key: "trainingChair", at: [5100, 3980], rot: 180, name: "研讨椅 6" },
        { key: "bookshelf", at: [300, 1650], rot: 270, name: "专业资料书架" },
        { key: "lockers", at: [345, 3400], rot: 270, name: "教学设备储物柜" },
        { key: "plant", at: [6900, 5050], rot: 0, name: "室内绿植" },
      ],
    },
  },
  {
    id: "euro-banquet-dining",
    name: "演境 · 欧式古典三桌宴会餐厅",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "european",
    styleLabel: "欧式古典",
    roomCount: 1,
    areaSummary: "8.4m × 6.0m（50.4㎡）",
    highlights: ["3 张主副餐桌 + 12 把餐椅", "大理石地面 + 鎏金边吊灯槽", "定制壁炉 + 餐边柜 + 酒柜 + 三联画"],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 欧式古典三桌宴会餐厅",
      height: 3100,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [8400, 0],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1400, to: 3400, sill: 800, head: 2500 },
            { type: "window", from: 5000, to: 7000, sill: 800, head: 2500 },
          ],
        },
        { a: [8400, 0], b: [8400, 6000], t: 200, bearing: true },
        {
          a: [8400, 6000],
          b: [0, 6000],
          t: 200,
          bearing: true,
          openings: [{ type: "double", from: 3500, to: 4900, into: [4200, 4800] }],
        },
        { a: [0, 6000], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        {
          at: [4200, 3000],
          name: "欧式宴会餐厅",
          mat: "marble",
          wallMat: "latexWarm",
          ceil: { type: "edge", drop: 160, edgeW: 400, cove: true },
        },
      ],
      furniture: [
        { key: "diningTable6", at: [4200, 2700], rot: 0 },
        { key: "armDiningChair", at: [3750, 1900], rot: 0 },
        { key: "armDiningChair", at: [4650, 1900], rot: 0 },
        { key: "armDiningChair", at: [3750, 3500], rot: 180 },
        { key: "armDiningChair", at: [4650, 3500], rot: 180 },
        { key: "roundTable", at: [1650, 2700], rot: 0 },
        { key: "chair", at: [1650, 1750], rot: 0 },
        { key: "chair", at: [1650, 3650], rot: 180 },
        { key: "chair", at: [700, 2700], rot: 270 },
        { key: "chair", at: [2600, 2700], rot: 90 },
        { key: "roundTable", at: [6750, 2700], rot: 0 },
        { key: "chair", at: [6750, 1750], rot: 0 },
        { key: "chair", at: [6750, 3650], rot: 180 },
        { key: "chair", at: [5800, 2700], rot: 270 },
        { key: "chair", at: [7700, 2700], rot: 90 },
        { key: "fireplace", at: [4200, 380], rot: 0 },
        { key: "sideboard", at: [1600, 5620], rot: 180 },
        { key: "wineCabinet", at: [6900, 5600], rot: 180 },
        { key: "bigPlant", at: [600, 650], rot: 0 },
        { key: "bigPlant", at: [7800, 650], rot: 0 },
        { key: "floorLamp", at: [7850, 5400], rot: 0 },
        { key: "wallArt3", at: [8260, 3000], rot: 90 },
        { key: "wallArt3", at: [140, 3000], rot: 270 },
      ],
    },
  },
  {
    id: "chinese-zen-tearoom",
    name: "演境 · 新中式雅致茶室与书斋",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "chinese",
    styleLabel: "新中式",
    roomCount: 1,
    areaSummary: "6.6m × 4.8m（31.7㎡）",
    highlights: ["茶台主宾席 + 罗汉床卧榻", "博古展示柜 + 对称书架", "胡桃木格栅与东方留白意境"],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 新中式雅致茶室与书斋",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [6600, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 2100, to: 4500, sill: 750, head: 2450 }],
        },
        { a: [6600, 0], b: [6600, 4800], t: 200, bearing: true },
        {
          a: [6600, 4800],
          b: [0, 4800],
          t: 200,
          bearing: true,
          openings: [{ type: "sliding", from: 2500, to: 4100 }],
        },
        { a: [0, 4800], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        {
          at: [3300, 2400],
          name: "新中式茶室",
          mat: "walnut",
          wallMat: "latexWarm",
          ceil: { type: "edge", drop: 140, edgeW: 360, cove: true },
        },
      ],
      furniture: [
        { key: "teaTable", at: [3300, 2300], rot: 0 },
        { key: "armDiningChair", at: [3300, 1450], rot: 0 },
        { key: "chair", at: [2850, 3100], rot: 180 },
        { key: "chair", at: [3750, 3100], rot: 180 },
        { key: "dayBed", at: [5950, 2400], rot: 90 },
        { key: "displayCabinet", at: [1050, 380], rot: 0 },
        { key: "bookshelf", at: [5550, 350], rot: 0 },
        { key: "consoleTable", at: [420, 2400], rot: 270 },
        { key: "bigPlant", at: [650, 4200], rot: 0 },
        { key: "floorVase", at: [5950, 4250], rot: 0 },
        { key: "floorLamp", at: [5950, 1100], rot: 0 },
        { key: "curtain", at: [3300, 180], rot: 0 },
        { key: "wallArt3", at: [140, 2400], rot: 270 },
      ],
    },
  },
  {
    id: "cream-media-lounge",
    name: "演境 · 法式奶油沉浸影音阅读厅",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "cream",
    styleLabel: "法式奶油",
    roomCount: 1,
    areaSummary: "6.8m × 5.0m（34.0㎡）",
    highlights: ["羊羔绒奶油圆润家具", "客厅影音 + 立式钢琴音乐角", "圆润茶几 + 织物地毯 + 落地灯柔和氛围"],
    spec: {
      name: "演境 · 法式奶油沉浸影音阅读厅",
      height: 2850,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [6800, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 2000, to: 4800, sill: 600, head: 2450 }],
        },
        { a: [6800, 0], b: [6800, 5000], t: 200, bearing: true },
        {
          a: [0, 5000],
          b: [6800, 5000],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 5400, to: 6350, into: [5800, 4100] }],
        },
        { a: [0, 5000], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        {
          at: [3400, 2500],
          name: "奶油影音阅读厅",
          mat: "herring",
          wallMat: "wallpaper",
          ceil: { type: "edge", drop: 120, edgeW: 340, cove: true },
        },
      ],
      furniture: [
        { key: "rug", at: [2400, 2550], rot: 0, w: 2800, d: 2100 },
        { key: "fourSofa", at: [2400, 1450], rot: 0 },
        { key: "roundCoffee", at: [2400, 2750], rot: 0 },
        { key: "tvCabinet", at: [2100, 4580], rot: 180 },
        { key: "readingChair", at: [4500, 2400], rot: 90 },
        { key: "piano", at: [6320, 2000], rot: 90 },
        { key: "bookshelfLow", at: [4200, 4680], rot: 180 },
        { key: "floorLamp", at: [750, 1200], rot: 0 },
        { key: "bigPlant", at: [6150, 750], rot: 0 },
        { key: "floorVase", at: [700, 4450], rot: 0 },
        { key: "curtain", at: [3400, 180], rot: 0 },
        { key: "wallArt3", at: [140, 2300], rot: 270 },
      ],
    },
  },
  {
    id: "elderly-master-suite",
    name: "演境 · 鸿蒙康养主卧+衣帽+无障碍独卫套间",
    tier: "suite",
    tierLabel: "连通套间",
    styleId: "aging_care",
    styleLabel: "适老康养",
    roomCount: 3,
    areaSummary: "9.8m × 6.4m（62.7㎡ · 3连通空间）",
    highlights: ["主卧 + 步入式衣帽间 + 无障碍独卫", "全屋 3 空间 Ø1500mm 轮椅回转圆达标", "多点鸿蒙毫米波吸顶协同看护 + 全高柜墙锚"],
    anchorTallCabinets: true,
    safetyProfile: {
      enabled: true,
      elderlyWheelchair: true,
      wheelchairDiameterMm: 1500,
      accessibleCorridorMm: 850,
      seismicIntensity: 8,
      radarCheck: true,
      minRadarCoverageRatio: 0.85,
      radarSensors: [
        { id: "suite-radar-bed1", name: "主卧床侧看护雷达", x: 3200, y: 2600, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
        { id: "suite-radar-bed2", name: "主卧起夜动线雷达", x: 1200, y: 5200, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
        { id: "suite-radar-closet", name: "衣帽间吸顶看护雷达", x: 7400, y: 1550, z: 2780, fovDeg: 360, maxRangeMm: 6500 },
        { id: "suite-radar-bath", name: "独卫吸顶防跌倒雷达", x: 7400, y: 4900, z: 2780, fovDeg: 360, maxRangeMm: 6500 },
      ],
    },
    spec: {
      name: "演境 · 鸿蒙康养主卧+衣帽+无障碍独卫套间",
      height: 2850,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [5600, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 1600, to: 4000, sill: 800, head: 2400 }],
        },
        {
          a: [5600, 0],
          b: [9800, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 1300, to: 2900, sill: 1000, head: 2300 }],
        },
        { a: [9800, 0], b: [9800, 3100], t: 200, bearing: true },
        { a: [9800, 3100], b: [9800, 6400], t: 200, bearing: true },
        { a: [9800, 6400], b: [5600, 6400], t: 200, bearing: true },
        {
          a: [0, 6400],
          b: [5600, 6400],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 4100, to: 5100, into: [4500, 5200] }],
        },
        { a: [0, 6400], b: [0, 0], t: 200, bearing: true },
        {
          a: [5600, 0],
          b: [5600, 3100],
          t: 160,
          openings: [{ type: "sliding", from: 1000, to: 2100 }],
        },
        {
          a: [5600, 3100],
          b: [5600, 6400],
          t: 160,
          openings: [{ type: "sliding", from: 1100, to: 2200 }],
        },
        { a: [5600, 3100], b: [9800, 3100], t: 160 },
      ],
      rooms: [
        { at: [2800, 3200], name: "无障碍康养主卧", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: true } },
        { at: [7700, 1550], name: "步入式衣帽间", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [7700, 4750], name: "适老无障碍独卫", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "bed18", at: [1200, 2700], rot: 270 },
        { key: "nightstand", at: [380, 1400], rot: 270 },
        { key: "nightstand", at: [380, 4000], rot: 270 },
        { key: "tvCabinet", at: [1900, 5980], rot: 180 },
        { key: "armchair", at: [3400, 800], rot: 0 },
        { key: "cabSlide", at: [9320, 1550], rot: 90 },
        { key: "dresser", at: [7200, 2650], rot: 180 },
        { key: "vanity", at: [7400, 3550], rot: 0 },
        { key: "toilet", at: [9280, 4050], rot: 90 },
        { key: "shower", at: [9180, 5780], rot: 180 },
        { key: "curtain", at: [2800, 175], rot: 0, w: 2600 },
        { key: "curtain", at: [7700, 175], rot: 0, w: 1850 },
        { key: "deskLamp", at: [380, 1400], rot: 270, z: 500, w: 220, d: 200, h: 360, placement: "surface", name: "主卧左床头护眼台灯" },
        { key: "deskLamp", at: [380, 4000], rot: 270, z: 500, w: 220, d: 200, h: 360, placement: "surface", name: "主卧右床头护眼台灯" },
        { key: "wallArt3", at: [140, 2700], rot: 270 },
        { key: "mirrorCabinet", at: [7400, 3270], rot: 0, w: 920, z: 1220 },
        { key: "towelWarmer", at: [6250, 3260], rot: 0, z: 1050 },
        { key: "plant", at: [520, 5780], rot: 0 },
      ],
    },
  },
  {
    id: "youth-studio-suite",
    name: "演境 · 日式原木一室一厅一卫青年微公寓",
    tier: "suite",
    tierLabel: "连通套间",
    styleId: "japanese",
    styleLabel: "日式原木",
    roomCount: 3,
    areaSummary: "9.4m × 6.0m（56.4㎡ · 3连通空间）",
    highlights: ["开放式起居餐厨一体厅", "独立原木静谧卧室兼书房", "干湿分离卫浴 + 15件精致原木软装"],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 日式原木一室一厅一卫青年微公寓",
      height: 2800,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [5600, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 1500, to: 3900, sill: 850, head: 2400 }],
        },
        {
          a: [5600, 0],
          b: [9400, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 1100, to: 2700, sill: 850, head: 2400 }],
        },
        { a: [9400, 0], b: [9400, 3600], t: 200, bearing: true },
        { a: [9400, 3600], b: [9400, 6000], t: 200, bearing: true },
        { a: [9400, 6000], b: [5600, 6000], t: 200, bearing: true },
        {
          a: [0, 6000],
          b: [5600, 6000],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 4200, to: 5150, into: [4600, 5000] }],
        },
        { a: [0, 6000], b: [0, 0], t: 200, bearing: true },
        {
          a: [5600, 0],
          b: [5600, 3600],
          t: 160,
          openings: [{ type: "door", from: 2250, to: 3150, into: [6500, 2700] }],
        },
        {
          a: [5600, 3600],
          b: [5600, 6000],
          t: 160,
          openings: [{ type: "door", from: 750, to: 1600, into: [6450, 4800] }],
        },
        { a: [5600, 3600], b: [9400, 3600], t: 160 },
      ],
      rooms: [
        { at: [2800, 3000], name: "原木客餐厨一体厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [7500, 1800], name: "静谧原木卧室", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [7500, 4800], name: "独立卫浴", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "rug", at: [1450, 2100], rot: 0, w: 2200, d: 1800 },
        { key: "loveseat", at: [1450, 1050], rot: 0 },
        { key: "roundCoffee", at: [1450, 2150], rot: 0 },
        { key: "tvCabinet", at: [1450, 3300], rot: 180 },
        { key: "counter", at: [1450, 5520], rot: 180 },
        { key: "fridge", at: [3050, 5480], rot: 180 },
        { key: "diningTable4", at: [4100, 1250], rot: 0 },
        { key: "chair", at: [4100, 550], rot: 0 },
        { key: "chair", at: [4100, 1950], rot: 180 },
        { key: "plant", at: [450, 450], rot: 0 },
        { key: "curtain", at: [2700, 180], rot: 0 },
        { key: "bed15", at: [8220, 1250], rot: 90 },
        { key: "nightstand", at: [9020, 2350], rot: 90 },
        { key: "cabSlide", at: [7600, 3120], rot: 180 },
        { key: "vanity", at: [7200, 4020], rot: 0 },
        { key: "toilet", at: [8880, 4250], rot: 90 },
        { key: "shower", at: [8800, 5400], rot: 180 },
      ],
    },
  },
  {
    id: "modern-3bhk-fullhome",
    name: "演境 · 现代轻奢三室两厅一厨一卫全屋大平层",
    tier: "full_home",
    tierLabel: "单层复杂全屋",
    styleId: "modern",
    styleLabel: "现代极简",
    roomCount: 6,
    areaSummary: "13.6m × 9.6m（130.6㎡ · 6房间全屋）",
    highlights: ["三室两厅一厨一卫完整大户型", "客餐厅靠墙电视区 + 4座现代餐厅 + 实心隐私内门", "66 件现代轻奢写实家具与地毯窗帘吊灯全配齐"],
    anchorTallCabinets: true,
    spec: {
      name: "演境 · 现代轻奢三室两厅一厨一卫全屋大平层",
      height: 2900,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [13600, 0],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1200, to: 3200, sill: 800, head: 2450 },
            { type: "window", from: 5700, to: 8100, sill: 600, head: 2500 },
            { type: "window", from: 10300, to: 11700, sill: 950, head: 2400 },
          ],
        },
        {
          a: [13600, 0],
          b: [13600, 9600],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 5300, to: 6500, sill: 900, head: 2350 }],
        },
        {
          a: [0, 9600],
          b: [13600, 9600],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1200, to: 3200, sill: 800, head: 2450 },
            { type: "double", from: 6300, to: 7500, into: [6900, 8400] },
          ],
        },
        { a: [0, 0], b: [0, 9600], t: 200, bearing: true },
        {
          a: [4400, 0],
          b: [4400, 9600],
          t: 160,
          openings: [
            { type: "door", from: 3450, to: 4350, into: [3500, 3900] },
            { type: "door", from: 5250, to: 6150, into: [3500, 5700] },
          ],
        },
        { a: [0, 4800], b: [4400, 4800], t: 160 },
        {
          a: [9400, 0],
          b: [9400, 9600],
          t: 160,
          openings: [
            { type: "sliding", from: 3200, to: 4300 },
            { type: "door", from: 5450, to: 6350, into: [10300, 5900] },
            { type: "door", from: 7950, to: 8800, into: [10300, 8375] },
          ],
        },
        { a: [9400, 4600], b: [13600, 4600], t: 160 },
        { a: [9400, 7200], b: [13600, 7200], t: 160 },
      ],
      rooms: [
        { at: [6900, 4800], name: "宽幕客餐厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 360, cove: true } },
        { at: [2200, 2400], name: "主卧室", mat: "oak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 300, cove: false } },
        { at: [2200, 7200], name: "次卧长辈房", mat: "oak", wallMat: "latexWarm", ceil: { type: "none" } },
        { at: [11500, 2300], name: "中西厨房", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
        { at: [11500, 5900], name: "独立书房", mat: "oak", wallMat: "latexWhite", ceil: { type: "none" } },
        { at: [11500, 8400], name: "公共卫浴", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        // 客厅会客区：沙发背靠西实墙，电视柜+木格栅护墙背靠东实墙，沙发边几+地毯+茶几画册花器
        { key: "rug", at: [6850, 1850], rot: 0, w: 3000, d: 2300 },
        { key: "sofa", at: [5060, 1850], rot: 270 },
        { key: "sideTable", at: [4860, 3360], rot: 270 },
        { key: "coffeeTable", at: [6620, 1850], rot: 90 },
        { key: "bookSet", at: [6560, 1730], rot: 90, z: 420, w: 360, d: 240, h: 180, placement: "surface", name: "茶几艺术画册托盘" },
        { key: "tableVase", at: [6680, 2000], rot: 0, z: 420, w: 160, d: 160, h: 240, placement: "surface", name: "茶几哑光陶瓷小花器" },
        { key: "wallPanel", at: [9290, 2000], rot: 90, w: 2300, d: 40, h: 2600 },
        { key: "tvCabinet", at: [9080, 2000], rot: 90 },
        { key: "armchair", at: [7220, 680], rot: 0 },
        { key: "floorLamp", at: [4880, 460], rot: 0 },
        { key: "bigPlant", at: [8820, 480], rot: 0 },
        { key: "curtain", at: [6900, 180], rot: 0 },
        { key: "wallArt3", at: [4540, 1850], rot: 270 },
        // 餐厅与入户玄关区：现代餐桌 + 陶瓷花瓶 + 4把轻奢餐椅 + 餐边格栅柜 + 现代双环吊灯
        { key: "rug", at: [7000, 6750], rot: 0, w: 2400, d: 1900 },
        { key: "diningTable4", at: [7000, 6750], rot: 0, w: 1450, d: 850 },
        { key: "tableVase", at: [7000, 6750], rot: 0, z: 750, w: 180, d: 180, h: 280, placement: "surface", name: "餐桌艺术陶瓷花瓶" },
        { key: "chair", at: [6660, 5980], rot: 0 },
        { key: "chair", at: [7340, 5980], rot: 0 },
        { key: "chair", at: [6660, 7520], rot: 180 },
        { key: "chair", at: [7340, 7520], rot: 180 },
        { key: "chandelier", at: [7000, 6750], rot: 0, w: 860, d: 720, h: 560 },
        { key: "consoleTable", at: [4780, 7250], rot: 270, w: 1500, d: 420, h: 780 },
        { key: "floorVase", at: [4780, 8250], rot: 0 },
        { key: "wallArt3", at: [4540, 7250], rot: 270 },
        { key: "shoeCabinet", at: [5250, 9180], rot: 180 },
        // 主卧室：原木格栅双人床 + 暖光床头台灯 + 双抽床头柜
        { key: "rug", at: [1650, 2100], rot: 0, w: 2200, d: 2400 },
        { key: "bed18", at: [1200, 2100], rot: 270 },
        { key: "wallArt3", at: [140, 2100], rot: 270 },
        { key: "nightstand", at: [380, 900], rot: 270 },
        { key: "deskLamp", at: [380, 900], rot: 270, z: 500, w: 220, d: 200, h: 360, placement: "surface", name: "主卧暖光床头台灯" },
        { key: "nightstand", at: [380, 3300], rot: 270 },
        { key: "cabSlide", at: [1800, 4350], rot: 180 },
        { key: "curtain", at: [2200, 180], rot: 0 },
        // 次卧长辈房：补齐地毯 + 暖光床头台灯 + 床头挂画 + 绿植
        { key: "rug", at: [1620, 7400], rot: 0, w: 2000, d: 2200 },
        { key: "bed15", at: [1180, 7400], rot: 270 },
        { key: "wallArt", at: [140, 7400], rot: 270 },
        { key: "nightstand", at: [380, 8550], rot: 270 },
        { key: "deskLamp", at: [380, 8550], rot: 270, z: 500, w: 210, d: 190, h: 350, placement: "surface", name: "次卧暖光床头台灯" },
        { key: "cabSlide", at: [1800, 5250], rot: 0 },
        { key: "plant", at: [3850, 8950], rot: 0 },
        { key: "curtain", at: [2200, 9420], rot: 180 },
        { key: "curtain", at: [6900, 175], rot: 0, w: 2650 },
        { key: "curtain", at: [13420, 5900], rot: 90, w: 1450 },
        // 中西厨房：全长橱柜 + 吊柜 + 油烟机 + 意式咖啡机 + 轻食中岛与吧椅 + 对开门冰箱
        { key: "counter", at: [11750, 4120], rot: 180, w: 2600 },
        { key: "hood", at: [11750, 4220], rot: 180, z: 1580 },
        { key: "cabWall", at: [10850, 4280], rot: 180, w: 800, d: 340, h: 680, z: 1560 },
        { key: "cabWall", at: [12650, 4280], rot: 180, w: 800, d: 340, h: 680, z: 1560 },
        { key: "coffeeMachine", at: [10820, 4080], rot: 180, z: 900, w: 320, d: 300, h: 360, placement: "surface", name: "台面意式咖啡机" },
        { key: "microwave", at: [12650, 4080], rot: 180, z: 900, w: 440, d: 340, h: 270, placement: "surface", name: "台面微波炉" },
        { key: "kitchenIsland", at: [11200, 1950], rot: 0, w: 1650, d: 780, h: 900 },
        { key: "tableVase", at: [11200, 1950], rot: 0, z: 900, w: 170, d: 170, h: 250, placement: "surface", name: "中岛陶瓷花瓶" },
        { key: "barStool", at: [10860, 1280], rot: 0 },
        { key: "barStool", at: [11540, 1280], rot: 0 },
        { key: "fridgeDouble", at: [13080, 2200], rot: 90 },
        // 独立书房：原木双抽书桌 + 护眼台灯 + 艺术画册 + 织物地毯 + 原木书柜 + 绿植
        { key: "rug", at: [11500, 5600], rot: 0, w: 1900, d: 1500 },
        { key: "desk", at: [11500, 5120], rot: 0 },
        { key: "deskLamp", at: [11060, 5020], rot: 25, z: 750, w: 240, d: 200, h: 380, placement: "surface", name: "书房极简台灯" },
        { key: "bookSet", at: [11900, 5050], rot: 0, z: 750, w: 340, d: 220, h: 180, placement: "surface", name: "书桌参考画册" },
        { key: "officeChair", at: [11500, 5880], rot: 180 },
        { key: "bookshelf", at: [11500, 6780], rot: 180 },
        { key: "plant", at: [12950, 6680], rot: 0 },
        // 公共卫浴：现代岩板原木浴室柜 + 镜柜 + 吸水地垫 + 电热毛巾架 + 马桶 + 淋浴房
        { key: "vanity", at: [11000, 7620], rot: 0, w: 1000 },
        { key: "mirrorCabinet", at: [11000, 7380], rot: 0, w: 960, z: 1220 },
        { key: "doormat", at: [11000, 8220], rot: 0, w: 760, d: 460 },
        { key: "towelWarmer", at: [12250, 7360], rot: 0, z: 1050 },
        { key: "toilet", at: [13080, 7850], rot: 90 },
        { key: "shower", at: [13000, 9000], rot: 180 },
      ],
    },
  },
  {
    id: "modern-esports-studio",
    name: "演境 · 现代暗调电竞房",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "modern",
    styleLabel: "暗调电竞",
    roomCount: 1,
    areaSummary: "4.0m × 3.5m（14.0㎡）",
    highlights: ["深胡桃木地板 + 炭灰地毯 + 拉开窗帘", "双屏电竞工作站 + 侧透主机 + 监听音箱 + RGB 氛围灯", "手办玻璃展示柜 + 洞洞板收纳墙（全部 V100 精模）"],
    spec: {
      name: "演境 · 现代暗调电竞房",
      height: 2800,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [4000, 0], t: 200, bearing: true, openings: [{ type: "window", from: 1000, to: 3000, sill: 850, head: 2450 }] },
        { a: [4000, 0], b: [4000, 3500], t: 200, bearing: true },
        { a: [4000, 3500], b: [0, 3500], t: 200, bearing: true, openings: [{ type: "door", from: 2800, to: 3700, into: [3150, 2650] }] },
        { a: [0, 3500], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        { at: [2000, 1750], name: "电竞房", mat: "darkWood", wallMat: "latexWarm", ceil: { type: "edge", drop: 120, edgeW: 320, cove: true } },
      ],
      furniture: [
        { key: "rug", at: [1450, 1750], rot: 90, w: 2200, d: 1700, color: "#353942" },
        { key: "gamingDesk", at: [520, 1750], rot: 270 },
        { key: "dualMonitorSetup", at: [420, 1750], rot: 270, z: 750, placement: "surface" },
        { key: "studioSpeaker", at: [420, 1020], rot: 270, z: 750, placement: "surface" },
        { key: "deskLamp", at: [440, 2500], rot: 270, z: 750, w: 200, d: 200, h: 380, placement: "surface" },
        { key: "gamingChair", at: [1320, 1750], rot: 90 },
        { key: "pcTower", at: [360, 2780], rot: 270 },
        { key: "wallPegboard", at: [140, 1750], rot: 270, z: 1460 },
        { key: "rgbLightBar", at: [300, 320], rot: 0 },
        { key: "collectibleCabinet", at: [3650, 1650], rot: 90 },
        { key: "curtain", at: [2000, 175], rot: 0, w: 2300, color: "#4c515c" },
      ],
    },
  },
  {
    id: "modern-home-gym",
    name: "演境 · 现代家庭健身房",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "modern",
    styleLabel: "运动极简",
    roomCount: 1,
    areaSummary: "4.0m × 3.2m（12.8㎡）",
    highlights: ["专业防滑橡胶地垫（无家装白地毯）", "双层哑铃架 + 多功能卧推凳 + 动感单车 + 瑜伽垫", "全身训练镜 + 空气净化器 + 正面木框挂钟"],
    spec: {
      name: "演境 · 现代家庭健身房",
      height: 2800,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [4000, 0], t: 200, bearing: true, openings: [{ type: "window", from: 1100, to: 2900, sill: 850, head: 2450 }] },
        { a: [4000, 0], b: [4000, 3200], t: 200, bearing: true },
        { a: [4000, 3200], b: [0, 3200], t: 200, bearing: true, openings: [{ type: "door", from: 2650, to: 3550, into: [3100, 2350] }] },
        { a: [0, 3200], b: [0, 0], t: 200, bearing: true },
      ],
      rooms: [
        { at: [2000, 1600], name: "家庭健身房", mat: "gymRubber", wallMat: "latexWarm", ceil: { type: "flat", drop: 100, edgeW: 300, cove: false } },
      ],
      furniture: [
        { key: "dumbbellRack", at: [380, 950], rot: 270 },
        { key: "weightBench", at: [1050, 2150], rot: 270 },
        { key: "mirror", at: [140, 2150], rot: 270 },
        { key: "wallClock", at: [130, 950], rot: 270, z: 1900 },
        { key: "yogaMat", at: [2050, 1450], rot: 0 },
        { key: "bike", at: [3450, 950], rot: 90 },
        { key: "airPurifier", at: [420, 360], rot: 0 },
        { key: "plant", at: [350, 2820], rot: 0 },
        { key: "curtain", at: [2000, 175], rot: 0, w: 2150, color: "#dcdad4" },
      ],
    },
  },
  {
    id: "elderly-care-hazard",
    name: "演境 · 独居老人适老与鸿蒙看护隐患房（整改演练）",
    tier: "safety_lab",
    tierLabel: "安全推演样板",
    styleId: "aging_care",
    styleLabel: "🧓 待整改适老样板",
    roomCount: 1,
    areaSummary: "5.2m × 4.2m（含轮椅受阻与雷达盲区隐患）",
    highlights: ["高柜遮挡毫米波雷达形成红色盲区", "中置茶几阻断 Ø1500mm 轮椅回转圆", "可一键呼叫 AgentArts 自动适老改造"],
    fixtureFile: "elderly-care-hazard.plan.json",
  },
  {
    id: "seismic-bedroom-hazard",
    name: "演境 · 7度地震非结构震害推演房（防震演练）",
    tier: "safety_lab",
    tierLabel: "安全推演样板",
    styleId: "modern",
    styleLabel: "⚡ 地震演练样板",
    roomCount: 1,
    areaSummary: "5.0m × 4.0m（含砸床与封堵逃生门隐患）",
    highlights: ["未锚固高衣柜处于床头倾覆半径内", "门旁高窄书柜震后翻倒顶死逃生门", "支持 8 秒刚体地震波翻倒对比演练"],
    fixtureFile: "seismic-bedroom-hazard.plan.json",
  },
];

export function buildTemplatePlan(
  templateId: string,
  fixturesDir: string,
): { meta: ShowcaseTemplateMeta; plan: Plan } {
  const meta = SHOWCASE_TEMPLATES.find((t) => t.id === templateId);
  if (!meta) {
    throw new SceneError("UNKNOWN_TEMPLATE", `未知样板场景 ID: ${templateId}`, 404);
  }
  if (meta.fixtureFile) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(fixturesDir, meta.fixtureFile), "utf8"),
    );
    const plan = raw.plan ? raw.plan : importDocument(raw).plan;
    return { meta, plan };
  }
  const plan = compileSafeHouseSpec(meta.spec!, {
    styleId: meta.styleId,
    anchorTallCabinets: meta.anchorTallCabinets,
    safetyProfile: meta.safetyProfile,
    autoHealCollisions: true,
  });
  if (templateId === "modern-esports-studio") {
    const nodeMap = new Map(plan.nodes.map((n) => [n.id, n]));
    for (const w of plan.walls) {
      w.color = "#343942";
      const na = nodeMap.get(w.a);
      const nb = nodeMap.get(w.b);
      if (na && nb) {
        if (na.x === 0 && nb.x === 0) {
          (w as any).accent = "walnutSlats";
        } else if (na.y === 0 && nb.y === 0) {
          (w as any).accent = "obsidianStone";
        }
      }
    }
  }
  return { meta, plan };
}
