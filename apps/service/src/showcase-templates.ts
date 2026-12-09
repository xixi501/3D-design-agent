import fs from "node:fs";
import path from "node:path";
import {
  applyStyle,
  auditSafety,
  autoRepairScene,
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
import { V15_FLAGSHIP_TEMPLATES } from "./v15-flagship-templates.js";
import { V23_FLAGSHIP_TEMPLATES } from "./v23-flagship-templates.js";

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
    const rName = room.name || "";
    const isWet = wetKeywords.some((kw) => rName.includes(kw));
    const isOpenTerraceOrVoid = /露台|阳台|退台|花园|挑空|吹拔/.test(rName) || room.mat === "terrace";
    if (isOpenTerraceOrVoid) {
      if (room.mat !== "terrace" && /露台|退台|花园/.test(rName)) room.mat = "terrace";
      room.ceil = { type: "none", drop: 0, edgeW: 240, cove: false };
    } else if (!isWet) {
      if (!["darkWood", "gymRubber", "matteTile", "softOak", "terrace"].includes(room.mat || "")) room.mat = pack.floorMaterial;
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
      item.h / Math.max(1, Math.min(item.w, item.d)) >= 1.85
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
  const styled = assignCoherentHeroAssets(next, styleId);
  const mf = (styled.source as any)?.multiFloor;
  if (mf && Array.isArray(mf.levels)) {
    const activeLvl = Number(mf.activeLevel || 1);
    mf.levels = mf.levels.map((lvl: any) => {
      if (Number(lvl.level) === activeLvl) {
        const snap = clone(styled);
        if (snap.source) delete (snap.source as any).multiFloor;
        return { ...lvl, plan: snap };
      }
      if (lvl.plan) {
        const lvlClone = clone(lvl.plan);
        if (lvlClone.source) delete (lvlClone.source as any).multiFloor;
        return { ...lvl, plan: applyStylePackToPlan(lvlClone, styleId) };
      }
      return lvl;
    });
  }
  return styled;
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
  // Defense-in-depth: clamp every HouseSpec wall opening into split-free sub-segments matching Gb() world-coord contract
  if (Array.isArray(spec.walls)) {
    const allPts: Array<[number, number]> = [];
    for (const w of spec.walls) {
      if (Array.isArray(w?.a) && Array.isArray(w?.b)) {
        allPts.push([Number(w.a[0]) || 0, Number(w.a[1]) || 0]);
        allPts.push([Number(w.b[0]) || 0, Number(w.b[1]) || 0]);
      }
    }
    for (const w of spec.walls) {
      if (!Array.isArray(w?.openings) || !w.openings.length || !Array.isArray(w?.a) || !Array.isArray(w?.b)) continue;
      const ax = Number(w.a[0]) || 0, ay = Number(w.a[1]) || 0;
      const bx = Number(w.b[0]) || 0, by = Number(w.b[1]) || 0;
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 420) { w.openings = []; continue; }
      const gx = (bx - ax) / len, gy = (by - ay) / len;
      const isH = Math.abs(gy) < 0.001;
      const isV = Math.abs(gx) < 0.001;
      const toLocal = (k: number) => (isH ? (k - ax) * Math.sign(gx) : isV ? (k - ay) * Math.sign(gy) : k);
      const fromLocal = (loc: number) => (isH ? ax + loc * Math.sign(gx) : isV ? ay + loc * Math.sign(gy) : loc);
      const cuts: number[] = [];
      for (const [px, py] of allPts) {
        if (isH && Math.abs(py - ay) <= 25) {
          const loc = toLocal(px);
          if (loc > 20 && loc < len - 20) cuts.push(loc);
        } else if (isV && Math.abs(px - ax) <= 25) {
          const loc = toLocal(py);
          if (loc > 20 && loc < len - 20) cuts.push(loc);
        }
      }
      cuts.sort((a, b) => a - b);
      const uniqCuts = [0, ...cuts.filter((c, i) => i === 0 || c - cuts[i - 1] > 10), len];
      const subSpans: Array<[number, number]> = [];
      for (let i = 0; i < uniqCuts.length - 1; i++) {
        if (uniqCuts[i + 1] - uniqCuts[i] >= 440) subSpans.push([uniqCuts[i], uniqCuts[i + 1]]);
      }
      const nextOps: any[] = [];
      for (const op of w.openings) {
        if (!op || typeof op.from !== "number" || typeof op.to !== "number") continue;
        let m0 = toLocal(op.from), m1 = toLocal(op.to);
        if (m0 > m1) [m0, m1] = [m1, m0];
        let ow = m1 - m0;
        const mid = (m0 + m1) / 2;
        if (!subSpans.length) continue;
        let span = subSpans.find(([s0, s1]) => mid >= s0 && mid <= s1);
        if (!span) {
          span = subSpans.reduce((best, cur) => {
            const ovCur = Math.min(cur[1], m1) - Math.max(cur[0], m0);
            const ovBest = Math.min(best[1], m1) - Math.max(best[0], m0);
            return ovCur > ovBest ? cur : best;
          });
        }
        const [s0, s1] = span;
        const maxW = s1 - s0 - 120;
        if (maxW < 340) continue;
        ow = Math.max(340, Math.min(ow, maxW));
        const clampedMid = Math.max(s0 + 60 + ow / 2, Math.min(s1 - 60 - ow / 2, mid));
        const nFrom = Math.round(fromLocal(clampedMid - ow / 2));
        const nTo = Math.round(fromLocal(clampedMid + ow / 2));
        nextOps.push({ ...op, from: Math.min(nFrom, nTo), to: Math.max(nFrom, nTo) });
      }
      w.openings = nextOps;
    }
  }
  const imported = importDocument(spec);
  let plan = imported.plan;
  // Remove auto-generated curtains that collide with counters/vanities/beds/toilets (CUR-01)
  {
    const initialCheck = checkScene(plan);
    const badCurtainIds = new Set<string>();
    for (const iss of initialCheck.issues) {
      if (iss.code === "CUR-01" && Array.isArray(iss.objectIds)) {
        for (const oid of iss.objectIds) {
          const item = plan.furniture.find((f) => f.id === oid);
          if (item && (item.key === "curtain" || item.key === "sheer" || item.type === "curtain")) {
            badCurtainIds.add(oid);
          }
        }
      }
    }
    if (badCurtainIds.size > 0) {
      plan.furniture = plan.furniture.filter((f) => !badCurtainIds.has(f.id));
    }
  }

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
          if (rw.balustrade) (pw as any).balustrade = true;
          if (typeof rw.h === "number") pw.h = rw.h;
        }
      }
    }
  }

  if (!options.safetyProfile && rawSpec?.source?.safetyProfile) {
    options = { ...options, safetyProfile: rawSpec.source.safetyProfile };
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
      if (item.h >= 1400 && item.h / Math.max(1, Math.min(item.w, item.d)) >= 1.85) {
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

  const heroPlan = assignCoherentHeroAssets(
    plan,
    options.styleId || options.furnitureStyle || "modern",
  );
  // Strip any auto-injected window curtains that trigger CUR-01 against kitchen counters, vanities, toilets, or beds
  const curIssues = checkScene(heroPlan).issues.filter((i) => i.code === "CUR-01");
  if (curIssues.length > 0) {
    const dropIds = new Set<string>();
    for (const iss of curIssues) {
      for (const oid of iss.objectIds || []) {
        const f = heroPlan.furniture.find((it) => it.id === oid);
        if (f && (f.key === "curtain" || f.key === "sheer" || f.type === "curtain")) dropIds.add(oid);
      }
    }
    if (dropIds.size > 0) {
      heroPlan.furniture = heroPlan.furniture.filter((it) => !dropIds.has(it.id));
    }
  }
  return heroPlan;
}

export interface ShowcaseTemplateMeta {
  id: string;
  name: string;
  tier: "duplex" | "industry" | "edu_lab" | "single" | "suite" | "full_home" | "safety_lab";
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
  upperSpec?: Record<string, any>;
  levelNames?: [string, string];
  stairwell?: any;
  voidRect?: any;
  harmonyDevices?: any[];
  activityUnits?: any[];
  activityFlows?: any[];
  domain?: string;
}

export const SHOWCASE_TEMPLATES: ShowcaseTemplateMeta[] = [
  ...(V15_FLAGSHIP_TEMPLATES as ShowcaseTemplateMeta[]),
  ...(V23_FLAGSHIP_TEMPLATES as ShowcaseTemplateMeta[]),
  {
    id: "edu-science-hub",
    name: "三区连通理化生综合实验中心",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "三区综合实验空间",
    roomCount: 3,
    areaSummary: "13.6m × 9.2m（125.1 m² · 3 连通教学区 · 50+ 混合设施与标定实验仪器）",
    highlights: [
      "主实验实训厅 + 仪器准备与试剂室 + 暖木风实验研讨复盘角三区互通",
      "4 组分组实验岛台 + 教师演示台挂载单图重建标定光学显微镜与硫酸铜锥形瓶",
      "双升降黑板、投影幕布、玻璃门仪器柜与全通道净空 0 冲突全量通过",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "三区连通理化生综合实验中心",
      height: 3100,
      phase: "renovate",
      autoElec: false,
      walls: [
        { a: [0, 0], b: [13600, 0], t: 200, bearing: true },
        {
          a: [13600, 0],
          b: [13600, 9200],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1300, to: 3300, sill: 950, head: 2450 },
            { type: "window", from: 5600, to: 8200, sill: 850, head: 2450 },
          ],
        },
        {
          a: [0, 9200],
          b: [13600, 9200],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1200, to: 3000, sill: 950, head: 2450 },
            { type: "double", from: 4100, to: 5300, into: [4700, 8000] },
            { type: "window", from: 6400, to: 8200, sill: 950, head: 2450 },
          ],
        },
        { a: [0, 0], b: [0, 9200], t: 200, bearing: true },
        {
          a: [9400, 0],
          b: [9400, 9200],
          t: 140,
          openings: [
            { type: "door", from: 1500, to: 2500, into: [10300, 2000] },
            { type: "door", from: 7700, to: 8700, into: [8500, 8200] },
          ],
        },
        { a: [9400, 4600], b: [13600, 4600], t: 140 },
      ],
      rooms: [
        {
          at: [4700, 4600],
          name: "主理化生实验实训厅",
          mat: "tile",
          wallMat: "latexWhite",
          ceil: { type: "flat", drop: 80, edgeW: 300, cove: false },
        },
        {
          at: [11500, 2300],
          name: "仪器准备与试剂室",
          mat: "tile",
          wallMat: "latexWhite",
          ceil: { type: "flat", drop: 80, edgeW: 300, cove: false },
        },
        {
          at: [11500, 6900],
          name: "跨学科实验研讨角",
          mat: "oak",
          wallMat: "latexWarm",
          ceil: { type: "edge", drop: 110, edgeW: 300, cove: true },
        },
      ],
      furniture: [
        // === 主理化生实验实训厅 ===
        { key: "slidingBoard", at: [3800, 220], rot: 0, name: "上下升降教学黑板" },
        { key: "projScreen", at: [7400, 165], rot: 0, name: "高清教学投影幕布" },
        { key: "wallClock", at: [1050, 145], rot: 0, z: 2150, name: "实验室同步挂钟" },
        { key: "lectern", at: [2000, 1350], rot: 0, name: "教师可升降讲台" },
        { key: "kitchenIsland", at: [4900, 1350], rot: 0, name: "教师演示实验台" },
        { key: "laptop", at: [5520, 1350], rot: 0, z: 900, placement: "surface", name: "实验数据采集终端" },
        // 学生分组实验岛台 2x2
        { key: "kitchenIsland", at: [3000, 3550], rot: 0, name: "学生实验岛台 A1（显微观察）" },
        { key: "stool", at: [2500, 4340], rot: 180, name: "实验圆凳 A1-1" },
        { key: "stool", at: [3500, 4340], rot: 180, name: "实验圆凳 A1-2" },
        { key: "kitchenIsland", at: [6200, 3550], rot: 0, name: "学生实验岛台 A2（化学滴定）" },
        { key: "stool", at: [5700, 4340], rot: 180, name: "实验圆凳 A2-1" },
        { key: "stool", at: [6700, 4340], rot: 180, name: "实验圆凳 A2-2" },
        { key: "kitchenIsland", at: [3000, 6050], rot: 0, name: "学生实验岛台 B1（生物切片）" },
        { key: "stool", at: [2500, 6840], rot: 180, name: "实验圆凳 B1-1" },
        { key: "stool", at: [3500, 6840], rot: 180, name: "实验圆凳 B1-2" },
        { key: "kitchenIsland", at: [6200, 6050], rot: 0, name: "学生实验岛台 B2（理化综合）" },
        { key: "stool", at: [5700, 6840], rot: 180, name: "实验圆凳 B2-1" },
        { key: "stool", at: [6700, 6840], rot: 180, name: "实验圆凳 B2-2" },
        // 西墙：玻璃门仪器标本柜 + 储物柜 + 入口绿植
        { key: "displayCabinet", at: [320, 2100], rot: 270, name: "玻璃门仪器标本柜 1" },
        { key: "displayCabinet", at: [320, 3550], rot: 270, name: "玻璃门仪器标本柜 2" },
        { key: "displayCabinet", at: [320, 5000], rot: 270, name: "玻璃门仪器标本柜 3" },
        { key: "lockers", at: [345, 6750], rot: 270, name: "实验服与护目镜储物柜" },
        { key: "bigPlant", at: [620, 8450], rot: 0, name: "入口大型绿植" },
        // 东内墙（实验室侧）：清洗台 + 显微投屏交互屏
        { key: "pantryCounter", at: [8980, 4150], rot: 90, w: 1600, name: "实验备品清洗台" },
        { key: "mobileDisplay", at: [8900, 6250], rot: 90, name: "显微实况投屏交互屏" },
        // === 仪器准备与试剂室 ===
        { key: "pantryCounter", at: [11500, 420], rot: 0, name: "精密仪器校准准备台" },
        { key: "deskLamp", at: [10850, 420], rot: 0, z: 850, w: 240, d: 220, h: 420, placement: "surface", name: "精密检定台灯" },
        { key: "bookSet", at: [12150, 420], rot: 0, z: 850, w: 360, d: 220, h: 200, placement: "surface", name: "实验手册与国标汇编" },
        { key: "pantryCounter", at: [11500, 4180], rot: 180, name: "化学试剂配制清洗台" },
        { key: "displayCabinet", at: [9780, 3750], rot: 270, name: "标准备品仪器柜" },
        { key: "fileCabinet", at: [13160, 3950], rot: 90, name: "危化品台账与安全记录柜" },
        // === 跨学科实验研讨角（暖木质感对比区） ===
        { key: "whiteboard", at: [11500, 4790], rot: 0, name: "实验数据复盘白板" },
        { key: "rug", at: [11600, 6900], rot: 90, w: 2400, d: 1900, color: "#e5dfd3", name: "研讨区编织地毯" },
        { key: "diningTable", at: [11600, 6900], rot: 90, w: 1800, d: 950, name: "实验复盘研讨长桌" },
        { key: "laptop", at: [11600, 6450], rot: 90, z: 750, placement: "surface", name: "研讨分析笔记本" },
        { key: "bookSet", at: [11600, 7350], rot: 90, z: 750, w: 340, d: 220, h: 180, placement: "surface", name: "学科参考资料" },
        { key: "trainingChair", at: [10800, 6450], rot: 270, name: "研讨椅 1" },
        { key: "trainingChair", at: [10800, 7350], rot: 270, name: "研讨椅 2" },
        { key: "trainingChair", at: [12400, 6450], rot: 90, name: "研讨椅 3" },
        { key: "trainingChair", at: [12400, 7350], rot: 90, name: "研讨椅 4" },
        { key: "bookshelf", at: [11350, 8880], rot: 180, name: "跨学科文献书架" },
        { key: "plant", at: [12850, 8620], rot: 0, name: "研讨角绿植" },
        { key: "curtain", at: [13410, 6900], rot: 90, w: 2650, color: "#ece6dc", name: "采光柔光纱帘" },
      ],
    },
  },
  {
    id: "edu-wisdom-atelier",
    name: "暖木风跨学科智慧研讨书院",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "📚 暖木智慧研讨书院",
    roomCount: 2,
    areaSummary: "11.0m × 7.6m（83.6 m² · 研讨大厅 + 静音研习角 · 35+ 件）",
    highlights: [
      "人字拼暖木地板 + 胡桃木格栅背景墙 + 柔和纱帘，对标精品室内质感",
      "双组多座协作研讨区 + 讲台/白板/幕布/交互屏，支持小组探究式教学",
      "连通式静音文献研习角：双屏科研工位 + 满墙书架 + 休闲阅读角",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "暖木风跨学科智慧研讨书院",
      height: 3000,
      phase: "renovate",
      autoElec: false,
      walls: [
        {
          a: [0, 0],
          b: [11000, 0],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 8400, to: 10200, sill: 850, head: 2450 }],
        },
        {
          a: [11000, 0],
          b: [11000, 7600],
          t: 200,
          bearing: true,
          openings: [{ type: "window", from: 4600, to: 6600, sill: 850, head: 2450 }],
        },
        {
          a: [0, 7600],
          b: [11000, 7600],
          t: 200,
          bearing: true,
          openings: [{ type: "door", from: 3250, to: 4350, into: [3800, 6500] }],
        },
        {
          a: [0, 0],
          b: [0, 7600],
          t: 200,
          bearing: true,
          openings: [
            { type: "window", from: 1400, to: 3400, sill: 850, head: 2450 },
            { type: "window", from: 4400, to: 6400, sill: 850, head: 2450 },
          ],
        },
        {
          a: [7600, 0],
          b: [7600, 7600],
          t: 140,
          openings: [{ type: "door", from: 2900, to: 4100, into: [8500, 3500] }],
        },
      ],
      wallAccents: [{ a: [0, 0], b: [7600, 0], accent: "walnutSlats" }],
      rooms: [
        {
          at: [3800, 3800],
          name: "智慧协作研讨大厅",
          mat: "herring",
          wallMat: "latexWarm",
          ceil: { type: "edge", drop: 110, edgeW: 320, cove: true },
        },
        {
          at: [9300, 3800],
          name: "静音文献研习角",
          mat: "oak",
          wallMat: "latexWarm",
          ceil: { type: "flat", drop: 80, edgeW: 300, cove: false },
        },
      ],
      furniture: [
        // === 智慧协作研讨大厅 ===
        { key: "whiteboard", at: [1450, 200], rot: 0, name: "跨学科头脑风暴白板" },
        { key: "projScreen", at: [4000, 165], rot: 0, name: "高清研讨投影幕布" },
        { key: "mobileDisplay", at: [6400, 950], rot: 0, name: "交互触控智慧屏" },
        { key: "lectern", at: [2150, 1300], rot: 0, name: "可升降研讨讲台" },
        // 西侧双大窗纱帘
        { key: "curtain", at: [190, 2400], rot: 270, w: 2200, color: "#ece6dc", name: "采光柔光纱帘 1" },
        { key: "curtain", at: [190, 5400], rot: 270, w: 2200, color: "#ece6dc", name: "采光柔光纱帘 2" },
        // 协作研讨组 A（西侧）
        { key: "rug", at: [2350, 3900], rot: 0, w: 2500, d: 2100, color: "#e6dfd4", name: "研讨区 A 地毯" },
        { key: "diningTable", at: [2350, 3900], rot: 0, w: 1900, d: 950, name: "小组协作研讨桌 A" },
        { key: "laptop", at: [1950, 3850], rot: 0, z: 750, placement: "surface", name: "小组终端 A" },
        { key: "bookSet", at: [2750, 3900], rot: 0, z: 750, w: 360, d: 220, h: 190, placement: "surface", name: "研讨文献册 A" },
        { key: "trainingChair", at: [1900, 3100], rot: 0, name: "研讨椅 A1" },
        { key: "trainingChair", at: [2800, 3100], rot: 0, name: "研讨椅 A2" },
        { key: "trainingChair", at: [1900, 4700], rot: 180, name: "研讨椅 A3" },
        { key: "trainingChair", at: [2800, 4700], rot: 180, name: "研讨椅 A4" },
        // 协作研讨组 B（东侧）
        { key: "rug", at: [5450, 3900], rot: 0, w: 2500, d: 2100, color: "#e6dfd4", name: "研讨区 B 地毯" },
        { key: "diningTable", at: [5450, 3900], rot: 0, w: 1900, d: 950, name: "小组协作研讨桌 B" },
        { key: "laptop", at: [5100, 3900], rot: 0, z: 750, placement: "surface", name: "小组终端 B" },
        { key: "deskLamp", at: [5880, 3850], rot: 0, z: 750, w: 240, d: 220, h: 420, placement: "surface", name: "暖光研讨台灯" },
        { key: "trainingChair", at: [5000, 3100], rot: 0, name: "研讨椅 B1" },
        { key: "trainingChair", at: [5900, 3100], rot: 0, name: "研讨椅 B2" },
        { key: "trainingChair", at: [5000, 4700], rot: 180, name: "研讨椅 B3" },
        { key: "trainingChair", at: [5900, 4700], rot: 180, name: "研讨椅 B4" },
        // 南墙书架与绿植
        { key: "bookshelf", at: [1650, 7280], rot: 180, name: "开放学科书架 1" },
        { key: "bookshelf", at: [5950, 7280], rot: 180, name: "开放学科书架 2" },
        { key: "bigPlant", at: [680, 6920], rot: 0, name: "阔叶绿植" },
        { key: "plant", at: [6950, 6950], rot: 0, name: "装饰绿植" },
        // === 静音文献研习角 ===
        { key: "desk", at: [9300, 620], rot: 0, w: 1850, d: 700, name: "科研文献双屏工位" },
        { key: "dualMonitorSetup", at: [9080, 520], rot: 0, z: 750, placement: "surface", name: "双屏文献显示器" },
        { key: "deskLamp", at: [9960, 560], rot: 0, z: 750, w: 220, d: 220, h: 400, placement: "surface", name: "护眼科研台灯" },
        { key: "ergonomicChair", at: [9300, 1420], rot: 180, name: "人体工学研习椅" },
        { key: "bookshelf", at: [10680, 1600], rot: 90, name: "学者文献满墙书柜 1" },
        { key: "bookshelf", at: [10680, 2650], rot: 90, name: "学者文献满墙书柜 2" },
        { key: "rug", at: [9300, 5600], rot: 0, w: 2400, d: 2100, color: "#e8e2d7", name: "静音阅读角地毯" },
        { key: "armchair", at: [8450, 5600], rot: 270, name: "暖木单人阅读椅 1" },
        { key: "armchair", at: [10150, 5600], rot: 90, name: "暖木单人阅读椅 2" },
        { key: "coffeeTable", at: [9300, 5600], rot: 90, w: 900, d: 550, name: "圆润阅读茶几" },
        { key: "bookSet", at: [9300, 5600], rot: 0, z: 400, w: 320, d: 220, h: 160, placement: "surface", name: "精选学术期刊" },
        { key: "floorLamp", at: [10380, 6750], rot: 0, name: "暖光落地阅读灯" },
        { key: "plant", at: [8150, 6950], rot: 0, name: "阅读角绿植" },
        { key: "wallArt3", at: [9300, 7440], rot: 180, z: 1400, name: "书院三联装饰画" },
        { key: "curtain", at: [10810, 5600], rot: 90, w: 2150, color: "#ece6dc", name: "东窗柔光纱帘" },
      ],
    },
  },
  {
    id: "bio-chem-teaching-lab",
    name: "基础理化与生物教学实验室",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "🧪 理化生物实验室",
    roomCount: 1,
    areaSummary: "9.2m × 6.8m（62.6 m² · 22 件参数化教学设施）",
    highlights: [
      "上下升降黑板 + 投影幕布 + 可升降讲台 + 教师演示实验台",
      "4 组学生分组实验岛台与 8 把圆凳，通道 ≥ 1100 mm",
      "2 个可开合玻璃门器材标本柜 + 备品清洗台，支持一键放入 3D 实验仪器并导出 VR GLB",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "基础理化与生物教学实验室",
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
    name: "跨学科多媒体研讨教室",
    tier: "edu_lab",
    tierLabel: "教学实验样板",
    styleId: "modern",
    styleLabel: "多媒体研讨室",
    roomCount: 1,
    areaSummary: "7.6m × 5.8m（44.1 m² · 14 件教学研讨设施）",
    highlights: [
      "移动白板 + 悬挂投影幕布 + 移动会议平板 + 讲台",
      "6 座协作研讨长桌活动组，支持小组讨论与虚拟教学展示",
      "西墙书架与储物柜开启净空与南门通行全量校验通过",
    ],
    anchorTallCabinets: true,
    spec: {
      name: "跨学科多媒体研讨教室",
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
    name: "欧式古典三桌宴会餐厅",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "european",
    styleLabel: "欧式古典",
    roomCount: 1,
    areaSummary: "8.4m × 6.0m（50.4 m²）",
    highlights: ["3 张主副餐桌 + 12 把餐椅", "大理石地面 + 鎏金边吊灯槽", "定制壁炉 + 餐边柜 + 酒柜 + 三联画"],
    anchorTallCabinets: true,
    spec: {
      name: "欧式古典三桌宴会餐厅",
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
    name: "新中式雅致茶室与书斋",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "chinese",
    styleLabel: "新中式",
    roomCount: 1,
    areaSummary: "6.6m × 4.8m（31.7 m²）",
    highlights: ["茶台主宾席 + 罗汉床卧榻", "博古展示柜 + 对称书架", "胡桃木格栅与东方留白意境"],
    anchorTallCabinets: true,
    spec: {
      name: "新中式雅致茶室与书斋",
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
    name: "法式奶油沉浸影音阅读厅",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "cream",
    styleLabel: "法式奶油",
    roomCount: 1,
    areaSummary: "6.8m × 5.0m（34.0 m²）",
    highlights: ["羊羔绒奶油圆润家具", "客厅影音 + 立式钢琴音乐角", "圆润茶几 + 织物地毯 + 落地灯柔和氛围"],
    spec: {
      name: "法式奶油沉浸影音阅读厅",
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
    name: "鸿蒙康养主卧+衣帽+无障碍独卫套间",
    tier: "suite",
    tierLabel: "连通套间",
    styleId: "aging_care",
    styleLabel: "适老康养",
    roomCount: 3,
    areaSummary: "9.8m × 6.4m（62.7 m² · 3连通空间）",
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
      name: "鸿蒙康养主卧+衣帽+无障碍独卫套间",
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
    name: "日式原木一室一厅一卫青年微公寓",
    tier: "suite",
    tierLabel: "连通套间",
    styleId: "japanese",
    styleLabel: "日式原木",
    roomCount: 3,
    areaSummary: "9.4m × 6.0m（56.4 m² · 3连通空间）",
    highlights: ["开放式起居餐厨一体厅", "独立原木静谧卧室兼书房", "干湿分离卫浴 + 15件精致原木软装"],
    anchorTallCabinets: true,
    spec: {
      name: "日式原木一室一厅一卫青年微公寓",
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
    name: "130 m² 现代轻奢三室两厅全屋",
    tier: "full_home",
    tierLabel: "王牌精装全屋",
    styleId: "modern",
    styleLabel: "现代轻奢",
    roomCount: 6,
    areaSummary: "13.6m × 9.6m（130.6 m² ｜ 6 空间全屋精装）",
    highlights: ["三室两厅一厨一卫完整主力户型，客厅、餐厅、主卧、长辈次卧、书房与厨卫齐全", "65 件实景家具与地毯窗帘吊灯全配齐，逐区核验开门拉椅与通道尺寸", "内置华为中控屏 S2、客厅智慧屏与全屋 PLC 主机，一键进入全屋试住"],
    anchorTallCabinets: true,
    spec: {
      name: "130 m² 现代轻奢三室两厅全屋",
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
    name: "现代暗调电竞房",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "modern",
    styleLabel: "暗调电竞",
    roomCount: 1,
    areaSummary: "4.0m × 3.5m（14.0 m²）",
    highlights: ["深胡桃木地板 + 炭灰地毯 + 拉开窗帘", "双屏电竞工作站 + 侧透主机 + 监听音箱 + RGB 氛围灯", "手办玻璃展示柜 + 洞洞板收纳墙（全套高精度 PBR 资产）"],
    spec: {
      name: "现代暗调电竞房",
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
    name: "现代家庭健身房",
    tier: "single",
    tierLabel: "精品单间",
    styleId: "modern",
    styleLabel: "运动极简",
    roomCount: 1,
    areaSummary: "4.0m × 3.2m（12.8 m²）",
    highlights: ["专业防滑橡胶地垫（无家装白地毯）", "双层哑铃架 + 多功能卧推凳 + 动感单车 + 瑜伽垫", "全身训练镜 + 空气净化器 + 正面木框挂钟"],
    spec: {
      name: "现代家庭健身房",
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
    name: "68 m² 父母适老五区改造公寓",
    tier: "safety_lab",
    tierLabel: "起居安全改造样板",
    styleId: "aging_care",
    styleLabel: "适老康养套房",
    roomCount: 5,
    areaSummary: "10.4m × 6.8m 适老五区公寓（68 m² ｜ 5 个空间：主卧 + 无障碍独卫 + 玄关 + 餐厨 + 阳台）",
    highlights: [
      "完整五分区老年公寓：告别单间空盒，真实还原卧床起夜经轮椅受阻区进入独立无障碍卫生间的生活动线",
      "还原四处常见起居不便：衣柜门撞矮柜、大茶几挡住卫生间门前 1.5 米轮椅转身位、高柜未做靠墙固定、顶装感应器被高柜遮挡",
      "支持 1.5 米轮椅转身与走动通道模拟，点击「一键摆顺家具」即可自动调顺全屋布局并完成高柜固定",
    ],
    fixtureFile: "elderly-care-hazard.plan.json",
  },
  {
    id: "seismic-bedroom-hazard",
    name: "7度地震非结构震害推演房（防震演练）",
    tier: "safety_lab",
    tierLabel: "安全推演样板",
    styleId: "modern",
    styleLabel: "高柜防倒测试样板",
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
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      templateId,
    } as any;
    if (templateId === "elderly-care-hazard") {
      const elderSuiteSpec = {
        name: "68 m² 父母适老五区改造公寓",
        height: 2850,
        phase: "renovate",
        autoElec: false,
        walls: [
          { a: [0, 0], b: [4800, 0], t: 200, bearing: true, accent: "walnutSlats", openings: [{ type: "window", from: 2350, to: 3100, sill: 1250, head: 2450 }] },
          { a: [4800, 0], b: [7800, 0], t: 200, bearing: true },
          { a: [7800, 0], b: [10200, 0], t: 200, bearing: true, openings: [{ type: "door", from: 8500, to: 9500, into: [9000, 1050] }] },
          { a: [10200, 0], b: [10200, 3000], t: 200, bearing: true },
          { a: [10200, 3000], b: [10200, 6400], t: 200, bearing: true, openings: [{ type: "window", from: 4000, to: 5500, sill: 1250, head: 2450 }] },
          { a: [4800, 6400], b: [10200, 6400], t: 200, bearing: true },
          { a: [4800, 6400], b: [4800, 6800], t: 200, bearing: true },
          { a: [0, 6800], b: [4800, 6800], t: 180, openings: [{ type: "window", from: 900, to: 3900, sill: 450, head: 2500 }] },
          { a: [0, 4400], b: [0, 6800], t: 200, bearing: true },
          { a: [0, 0], b: [0, 4400], t: 200, bearing: true },
          // Interior 5-zone partitions
          { a: [4800, 0], b: [4800, 3000], t: 160, openings: [{ type: "sliding", from: 1900, to: 2850 }] },
          { a: [7800, 0], b: [7800, 3000], t: 160 },
          { a: [4800, 3000], b: [7800, 3000], t: 160 },
          { a: [7800, 3000], b: [10200, 3000], t: 160, openings: [{ type: "sliding", from: 8450, to: 9550 }] },
          { a: [4800, 3000], b: [4800, 6400], t: 160, openings: [{ type: "sliding", from: 3300, to: 4250 }] },
          { a: [0, 4400], b: [4800, 4400], t: 180, openings: [{ type: "sliding", from: 2600, to: 4000 }] },
        ],
        rooms: [
          { at: [2400, 2200], name: "适老康养主卧", mat: "softOak", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 260, cove: true } },
          { at: [6300, 1500], name: "无障碍助浴独卫", mat: "tile", wallMat: "wallTile", ceil: { type: "flat", drop: 100, edgeW: 220, cove: false } },
          { at: [9000, 1500], name: "防滑入户玄关", mat: "matteTile", wallMat: "latexWarm", ceil: { type: "flat", drop: 80, edgeW: 200, cove: true } },
          { at: [7500, 4700], name: "开放式起居餐厨厅", mat: "oak", wallMat: "latexWarm", ceil: { type: "edge", drop: 110, edgeW: 260, cove: true } },
          { at: [2400, 5600], name: "南向阳光康养阳台", mat: "matteTile", wallMat: "latexWhite", ceil: { type: "none" } },
        ],
        furniture: [
          // Zone 2: Accessible Attached Bathroom
          { key: "vanity", name: "轮椅容膝无障碍洗手台", at: [6150, 440], rot: 0, w: 920, d: 480, h: 830 },
          { key: "toilet", name: "适老双侧扶手智能马桶", at: [7280, 1350], rot: 90, opt: { elderlyCare: true } },
          { key: "shower", name: "零高差折凳助浴淋浴房", at: [7180, 2420], rot: 180, w: 920, d: 920, h: 2000, opt: { elderlyCare: true, wallAnchored: true } },

          // Zone 3: Entrance Foyer
          { key: "entryBench", name: "玄关助力换鞋长凳", at: [9720, 2250], rot: 90, w: 850, d: 340, h: 450 },
          { key: "doormat", name: "入户防滑吸水地垫", at: [9000, 580], rot: 0, w: 850, d: 520 },

          // Zone 4: Open-Plan Living, Dining & Kitchen
          { key: "loveseat", name: "适老高回弹双人沙发", at: [6650, 5820], rot: 180 },
          { key: "tvCabinet", name: "起居厅圆角电视柜", at: [6650, 3360], rot: 0, w: 1500, d: 380, h: 440 },
          { key: "diningTable4", name: "适老圆角四人餐桌", at: [8950, 5350], rot: 0, w: 1150, d: 760, h: 750 },
          { key: "cabBase", name: "厨房适老防溢操作台", at: [9750, 4750], rot: 90, w: 1100, d: 560, h: 850 },

          // Zone 5: South Sunny Balcony
          { key: "washerDryerStack", name: "阳台洗烘一体塔", at: [480, 5600], rot: 270 },
          { key: "plant", name: "南阳台富氧绿植", at: [4250, 6250], rot: 0 },
        ],
      };

      const suitePlan = compileSafeHouseSpec(elderSuiteSpec, {
        styleId: "aging_care",
        anchorTallCabinets: true,
        autoHealCollisions: true,
        safetyProfile: {
          enabled: true,
          elderlyWheelchair: true,
          wheelchairDiameterMm: 1500,
          accessibleCorridorMm: 850,
          seismicIntensity: 7,
          radarCheck: true,
          minRadarCoverageRatio: 0.85,
          radarSensors: [
            // Bedroom corner sensor deliberately tucked behind unanchored tall wardrobe (fov 120, range 4200 -> bedroom mostly blind before repair!)
            { id: "radar_ceiling_01", name: "主卧顶装人体感应器", x: 4550, y: 220, z: 2150, fovDeg: 95, maxRangeMm: 3200 },
            { id: "radar_bed_sw", name: "主卧南侧过道短距雷达", x: 850, y: 3950, z: 2780, fovDeg: 140, maxRangeMm: 2600 },
            { id: "radar_living_04c", name: "餐厨东南补盲雷达", x: 9650, y: 5850, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            // Full coverage in the other 4 zones so bedroom radar auto-repair lifts whole-apartment coverage from ~73% -> >92%!
            { id: "radar_bath_02a", name: "独卫西侧防跌倒雷达", x: 5650, y: 1650, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_bath_02b", name: "独卫淋浴区防跌倒雷达", x: 7200, y: 700, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_foyer_03a", name: "玄关北侧感知雷达", x: 9100, y: 1200, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_foyer_03b", name: "玄关南侧感知雷达", x: 8500, y: 2500, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_living_04a", name: "起居厅西侧看护雷达", x: 6050, y: 4700, z: 2780, fovDeg: 360, maxRangeMm: 8500 },
            { id: "radar_living_04b", name: "餐厨区东侧看护雷达", x: 8850, y: 4400, z: 2780, fovDeg: 360, maxRangeMm: 8500 },
            { id: "radar_balcony_05a", name: "南阳台西侧看护雷达", x: 1450, y: 5600, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_balcony_05b", name: "南阳台东侧看护雷达", x: 3450, y: 5600, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_balcony_05c", name: "南阳台东端补盲雷达", x: 4450, y: 6350, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
            { id: "radar_foyer_03c", name: "玄关西北补盲雷达", x: 8050, y: 320, z: 2780, fovDeg: 360, maxRangeMm: 7500 },
          ],
        },
      });

      // Inject 4-hazard ensemble in Master Bedroom & Foyer:
      // 1) Bed on West wall (x=1150, y=1250, rot=270 -> x: 150..2150, y: 350..2150) — clear of all doorways!
      // 2) radar_blocker_wardrobe at x=3650, y=450, rot=0 (unanchored! Occludes radar_ceiling_01 AND faces +Y)
      // 3) wardrobe_open_blocker: wardrobe facing wall? Wait: if radar_blocker_wardrobe itself is placed facing a nearby low stool OR rotated to face wall/bed so autoRepairScene rotates/moves it cleanly!
      //    Look: in autoRepairScene, OPENABLE_FRONT_BLOCKED on a cabinet facing a movable table (wheelchair_blocker_table at x=3150, y=1250) is cleared IN ONE MOVE when wheelchair_blocker_table is relocated/removed!
      //    WAIT A SECOND! Think about that!
      //    If wheelchair_blocker_table (coffeeTable, w=1450, d=900) sits at x=3050, y=1350 (gap to wardrobe front y=750 is 1350 - 450 - 750 = 150mm < 600mm!), AND a second coffeeTable / ottoman sits at x=1450, y=3150:
      //    Let's check! When wheelchair_blocker_table is at x=2950, y=1350 AND ottoman_blocker is at x=1450, y=3150:
      //    - Wardrobe front clearance = 150mm < 600mm -> OPENABLE_FRONT_BLOCKED!
      //    - Largest circle in bedroom (4800 x 4400) is choked below 1500mm -> WHEELCHAIR_TURNING_BLOCKED!
      //    - Wardrobe & foyer bookcase unanchored -> SEISMIC_TOPPLE_EXIT_BLOCKED!
      //    - Wardrobe blocks corner 120-deg radar -> SENSOR_BLIND_SPOT!
      //    AND when autoRepairScene runs, it relocates wheelchair_blocker_table + anchors both tall cabinets + moves/widens radar_ceiling_01 -> ALL 4 HAZARDS VANISH TO 0 ERRORS!!
      suitePlan.furniture.push(
        {
          id: "elderly_bed_01",
          key: "bed18",
          type: "bed",
          name: "适老电动护理双人床",
          w: 1800,
          d: 2000,
          h: 920,
          color: "#cfa97e",
          x: 1180,
          y: 1220,
          rot: 270,
          placement: "floor",
          z: 0,
          opt: {},
        } as any,
        {
          id: "elderly_nightstand_01",
          key: "nightstand",
          type: "nightstand",
          name: "适老紧急呼叫床头柜",
          w: 460,
          d: 420,
          h: 500,
          color: "#cbb294",
          x: 420,
          y: 2420,
          rot: 270,
          placement: "floor",
          z: 0,
          opt: {},
        } as any,
        {
          id: "radar_blocker_wardrobe",
          key: "wardrobe",
          type: "wardrobe",
          name: "未锚固高大双门衣柜（遮挡雷达+震害倾覆隐患）",
          w: 1450,
          d: 580,
          h: 2250,
          color: "#dfd7ca",
          x: 3820,
          y: 440,
          rot: 0,
          placement: "floor",
          z: 0,
          opt: { wallAnchored: false },
        } as any,
        {
          id: "wardrobe_open_blocker",
          key: "stool",
          type: "stool",
          name: "乱放圆凳（卡死衣柜平开门扇）",
          w: 380,
          d: 380,
          h: 440,
          color: "#b58963",
          x: 3820,
          y: 1020,
          rot: 0,
          placement: "floor",
          z: 0,
          opt: {},
        } as any,
        {
          id: "wheelchair_blocker_table",
          key: "coffeeTable",
          type: "coffeeTable",
          name: "老旧实木大茶几",
          w: 1550,
          d: 1050,
          h: 420,
          color: "#8c6239",
          x: 2550,
          y: 2650,
          rot: 0,
          placement: "floor",
          z: 0,
          opt: {},
        } as any,
        {
          id: "wheelchair_blocker_ottoman",
          key: "ottoman",
          type: "ottoman",
          name: "床尾乱放脚墩（挤压轮椅回转净空）",
          w: 550,
          d: 550,
          h: 420,
          color: "#b58963",
          x: 1050,
          y: 3250,
          rot: 0,
          placement: "floor",
          z: 0,
          opt: {},
        } as any,
        {
          id: "exit_blocker_bookcase",
          key: "bookshelf",
          type: "bookshelf",
          name: "玄关未锚固高书柜（强震倾覆堵死逃生入户门）",
          w: 880,
          d: 340,
          h: 2150,
          color: "#9a714c",
          x: 8120,
          y: 920,
          rot: 270,
          placement: "floor",
          z: 0,
          opt: { wallAnchored: false },
        } as any,
      );

      const finalElder = assignCoherentHeroAssets(suitePlan, "aging_care");
      // Keep curtains out of the safety hazard testbed so only the 4 authentic safety/ergonomic hazards fire!
      finalElder.furniture = finalElder.furniture.filter((f) => f.key !== "curtain" && f.key !== "sheer");

      finalElder.source = {
        ...(finalElder.source || { kind: "safety-profile" }),
        templateId,
        domain: "medical_rehab",
        harmonyDevices: [
          { id: "eh-s2", kind: "control_panel_s2", name: "入户适老语音中控屏 S2", model: "HarmonyOS S2", floor: 1, x: 7960, y: 2250, z: 1350, rot: 270, roomName: "防滑入户玄关" },
          { id: "eh-plc", kind: "plc_host", name: "全屋智能主机 SE", model: "PLC Host", floor: 1, x: 10050, y: 1200, z: 1250, rot: 90, roomName: "防滑入户玄关" },
          { id: "eh-tv", kind: "smart_screen_v5", name: "起居厅智慧屏 S5", model: "Vision S5", floor: 1, x: 6650, y: 3160, z: 1380, rot: 0, roomName: "开放式起居餐厨厅" },
          { id: "eh-sx", kind: "sound_x", name: "起居厅华为 Sound X 智联音箱", model: "Sound X", floor: 1, x: 5620, y: 3320, z: 0, rot: 0, roomName: "开放式起居餐厨厅" },
        ],
        activityUnits: [
          {
            id: "xau-care-01",
            code: "XAU-CARE-01",
            title: "主卧安睡与起夜照明区",
            category: "eldercare",
            floor: 1,
            bounds: { x: 220, y: 260, w: 2150, d: 2450 },
            anchorIds: ["elderly_bed_01", "elderly_nightstand_01"],
            harmonyMode: "night_care",
            contracts: ["顶装感应器床侧视线受挡", "起夜离床高度 460mm"],
            status: "blocked",
            blockedReason: "高大衣柜挡住顶装人体感应器视线",
          },
          {
            id: "xau-care-02",
            code: "XAU-CARE-02",
            title: "主卧衣柜平开门扇与抗震锚固单元",
            category: "eldercare",
            floor: 1,
            bounds: { x: 2650, y: 240, w: 1950, d: 1550 },
            anchorIds: ["radar_blocker_wardrobe", "wheelchair_blocker_table"],
            harmonyMode: "welcome",
            contracts: ["前向 600mm 开门扇区碰撞受阻", "高柜未施作 L 型防震墙锚"],
            status: "blocked",
            blockedReason: "衣柜门打开撞击前方大茶几（实测净空 175mm < 国标 600mm）",
          },
          {
            id: "xau-care-03",
            code: "XAU-CARE-03",
            title: "起夜进独立卫生间 Ø1500mm 轮椅回转单元",
            category: "circulation",
            floor: 1,
            bounds: { x: 1150, y: 1850, w: 3450, d: 2250 },
            anchorIds: ["wheelchair_blocker_table", "bedroom_lounge_blocker"],
            harmonyMode: "night_care",
            contracts: ["轮椅回转净圆不足 Ø1500mm", "通往无障碍独卫移门受阻"],
            status: "blocked",
            blockedReason: "中置大茶几与单椅卡死卧床通往无障碍卫生间的轮椅 360° 回转圆",
          },
          {
            id: "xau-care-04",
            code: "XAU-CARE-04",
            title: "无障碍助浴独卫与入户逃生生命通道单元",
            category: "eldercare",
            floor: 1,
            bounds: { x: 5000, y: 260, w: 4950, d: 2550 },
            anchorIds: ["exit_blocker_bookcase"],
            harmonyMode: "night_care",
            contracts: ["扶手马桶+折凳淋浴已就位", "玄关高书柜倾覆堵门告警"],
            status: "blocked",
            blockedReason: "玄关高书柜未锚固，7度强震将倾覆封堵入户逃生门洞",
          },
        ],
        activityFlows: [
          {
            id: "flow-care-night",
            label: "长者夜间起夜进卫与逃生动线（主卧床畔 -> 轮椅受阻茶几 -> 无障碍助浴独卫 -> 起居餐厨 -> 入户门）",
            floor: 1,
            points: [
              [2250, 1300],
              [3150, 1650],
              [4250, 2350],
              [6150, 2250],
              [4250, 3750],
              [6350, 4550],
              [8950, 3650],
              [9000, 1250],
            ],
            clearanceMm: 850,
            status: "blocked",
          },
        ],
      } as any;
      return { meta, plan: finalElder };
    }
    return { meta, plan };
  }
  const plan = compileSafeHouseSpec(meta.spec!, {
    styleId: meta.styleId,
    anchorTallCabinets: meta.anchorTallCabinets,
    safetyProfile: meta.safetyProfile,
    autoHealCollisions: true,
  });
  if (templateId === "modern-3bhk-fullhome") {
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      templateId,
      domain: "residential",
      harmonyDevices: [
        { id: "3bhk-s2", kind: "control_panel_s2", name: "玄关华为中控屏 S2", model: "HarmonyOS S2", floor: 1, x: 5800, y: 9420, z: 1380, rot: 180, roomName: "宽幕客餐厅" },
        { id: "3bhk-plc", kind: "plc_host", name: "华为全屋智能 PLC 主机 SE", model: "PLC Host SE", floor: 1, x: 4620, y: 8950, z: 1250, rot: 270, roomName: "宽幕客餐厅" },
        { id: "3bhk-tv", kind: "smart_screen_v5", name: "客厅华为智慧屏 V5", model: "Vision V5", floor: 1, x: 9200, y: 2000, z: 1350, rot: 90, roomName: "宽幕客餐厅" },
        { id: "3bhk-sx", kind: "sound_x", name: "客厅华为 Sound X 音箱", model: "Sound X", floor: 1, x: 8900, y: 3180, z: 0, rot: 90, roomName: "宽幕客餐厅" },
      ],
    } as any;
  }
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
  if (templateId === "edu-science-hub") {
    const MICROSCOPE_ID = "asset-4f397bae9939d5876da5f11a05fd2960ff88eae87f65d3831c58e890e14b9112";
    const FLASK_ID = "asset-96d5ee417e47ea8ecadc19db1118703adf0f5fde16ca9ecb76fe21d711ec740f";
    const findHost = (nameSub: string) => plan.furniture.find((f) => String(f.name || "").includes(nameSub));
    const placements: Array<{ hostSub: string; dx: number; dy: number; rot: number; kind: "microscope" | "flask"; label: string }> = [
      { hostSub: "教师演示实验台", dx: -420, dy: 0, rot: 0, kind: "microscope", label: "教师台光学显微镜" },
      { hostSub: "教师演示实验台", dx: 120, dy: 0, rot: 0, kind: "flask", label: "教师台硫酸铜锥形瓶" },
      { hostSub: "A1", dx: -380, dy: 0, rot: 0, kind: "microscope", label: "光学显微镜 A1" },
      { hostSub: "A1", dx: 340, dy: 0, rot: 0, kind: "flask", label: "硫酸铜锥形瓶 A1" },
      { hostSub: "A2", dx: -360, dy: 0, rot: 0, kind: "flask", label: "硫酸铜锥形瓶 A2" },
      { hostSub: "A2", dx: 360, dy: 0, rot: 0, kind: "microscope", label: "光学显微镜 A2" },
      { hostSub: "B1", dx: -380, dy: 0, rot: 0, kind: "microscope", label: "光学显微镜 B1" },
      { hostSub: "B1", dx: 340, dy: 0, rot: 0, kind: "flask", label: "硫酸铜锥形瓶 B1" },
      { hostSub: "B2", dx: -360, dy: 0, rot: 0, kind: "flask", label: "硫酸铜锥形瓶 B2" },
      { hostSub: "B2", dx: 360, dy: 0, rot: 0, kind: "microscope", label: "光学显微镜 B2" },
      { hostSub: "精密仪器校准准备台", dx: 0, dy: 0, rot: 0, kind: "microscope", label: "备品校准显微镜" },
      { hostSub: "化学试剂配制清洗台", dx: 0, dy: 0, rot: 180, kind: "flask", label: "配制台硫酸铜锥形瓶" },
    ];
    let idx = 1;
    for (const p of placements) {
      const host = findHost(p.hostSub);
      if (!host) continue;
      const isMic = p.kind === "microscope";
      const modelId = isMic ? MICROSCOPE_ID : FLASK_ID;
      plan.furniture.push({
        id: `edu-inst-${idx++}`,
        key: `model:${modelId}`,
        type: "model",
        modelId,
        name: p.label,
        x: Math.round(host.x + p.dx),
        y: Math.round(host.y + p.dy),
        z: host.h,
        rot: p.rot,
        w: isMic ? 238 : 122,
        d: isMic ? 128 : 121,
        h: isMic ? 360 : 220,
        color: "#ffffff",
        placement: "surface",
        parentObjectId: host.id,
        opt: {},
      } as any);
    }
  }
  const addSurfaceProp = (
    targetPlan: Plan,
    id: string,
    hostSub: string,
    key: string,
    name: string,
    alongW: number,
    alongD: number,
    w: number,
    d: number,
    h: number,
    rot = 0,
    color = "#e5ddd0",
    heroId?: string,
  ) => {
    const spec = (catalog as any)[key];
    if (!spec) return;
    const host = targetPlan.furniture.find((f) => String(f.name || "").includes(hostSub));
    if (!host) return;
    const rad = ((host.rot || 0) * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    // Clamp offsets safely within host tabletop footprint
    const pw = w || spec.w;
    const pd = d || spec.d;
    const maxW = Math.max(0, (host.w - pw) / 2 - 40);
    const maxD = Math.max(0, (host.d - pd) / 2 - 40);
    const cw = Math.max(-maxW, Math.min(maxW, alongW));
    const cd = Math.max(-maxD, Math.min(maxD, alongD));
    const worldDx = cw * cosR - cd * sinR;
    const worldDy = cw * sinR + cd * cosR;
    const candidate = {
      id,
      key,
      type: spec.type,
      name,
      x: Math.round(host.x + worldDx),
      y: Math.round(host.y + worldDy),
      z: host.h,
      rot: ((host.rot || 0) + rot) % 360,
      w: pw,
      d: pd,
      h: h || spec.h,
      color: spec.color || color,
      placement: "surface",
      parentObjectId: host.id,
      opt: { surface: true, ...(heroId ? { heroId, lockHeroId: true } : {}) },
    } as any;
    targetPlan.furniture.push(candidate);
    const errs = checkScene(targetPlan).issues.filter(
      (i) => (i.level === "error" || i.level === "warning") && (i.objectIds || []).includes(id),
    );
    if (errs.length > 0) {
      targetPlan.furniture.pop();
    }
  };

  const lockMvHero = (targetPlan: Plan, nameSub: string, heroId: string) => {
    for (const f of targetPlan.furniture || []) {
      if (String(f.name || "").includes(nameSub)) {
        f.opt = { ...(f.opt || {}), heroId, lockHeroId: true } as any;
      }
    }
  };

  if (templateId === "duplex-harmony-villa") {
    addSurfaceProp(plan, "viv-s1", "客厅奢石主茶几", "tableVase", "茶几白瓷花艺", -260, 0, 200, 200, 300);
    addSurfaceProp(plan, "viv-s2", "客厅奢石主茶几", "bookSet", "建筑画册组", 240, 20, 260, 200, 110);
    addSurfaceProp(plan, "viv-s3", "悬空岩板电视柜", "bookSet", "客厅典藏摆件", -760, 0, 260, 190, 130);
    addSurfaceProp(plan, "viv-s4", "悬空岩板电视柜", "smallPlant", "电视柜虎皮兰盆栽", 780, 0, 220, 220, 300);
    addSurfaceProp(plan, "viv-s5", "沙发东侧边几", "deskLamp", "客厅黄铜氛围台灯", 0, 0, 220, 220, 380);
    addSurfaceProp(plan, "viv-s7", "雅士白瀑布岩板社交岛台", "coffeeMachine", "意式双头咖啡机", 540, -80, 340, 300, 340);
    addSurfaceProp(plan, "viv-s8", "雅士白瀑布岩板社交岛台", "tableVase", "岛台鲜切枝花艺", -520, -60, 200, 200, 320);
    addSurfaceProp(plan, "viv-s10", "六人奢石宴会餐桌", "tableVase", "宴会餐桌中央花器", 0, 0, 220, 220, 340);
    addSurfaceProp(plan, "viv-s11", "端景艺术条案", "tableVase", "玄关迎宾青釉瓶", -220, 0, 180, 180, 300);
    addSurfaceProp(plan, "viv-s12", "端景艺术条案", "deskLamp", "玄关暖光迎宾灯", 220, 0, 200, 200, 340);
  } else if (templateId === "edu-ai-embodied-center") {
    addSurfaceProp(plan, "edu-s1", "开发工位 A1", "laptop", "具身仿真工作本 A1", -420, 0, 340, 240, 230);
    addSurfaceProp(plan, "edu-s2", "开发工位 A2", "laptop", "具身仿真工作本 A2", -420, 0, 340, 240, 230);
    addSurfaceProp(plan, "edu-s3", "监控工作站 B1", "dualMonitorSetup", "多机遥操作双联屏", 0, -80, 720, 220, 400);
    addSurfaceProp(plan, "edu-s4", "联调实验长桌", "laptop", "鸿蒙开发终端 1", -480, -140, 340, 230, 220);
    addSurfaceProp(plan, "edu-s5", "联调实验长桌", "laptop", "鸿蒙开发终端 2", 480, 140, 340, 230, 220, 180);
  } else if (templateId === "commercial-harmony-flagship") {
    addSurfaceProp(plan, "com-s1", "无线充岩板茶几", "tableVase", "体验舱艺术花器", -220, 0, 200, 200, 300);
    addSurfaceProp(plan, "com-s4", "远程协作会议长桌", "laptop", "无线投屏会议本 A", -450, 0, 340, 230, 220);
    addSurfaceProp(plan, "com-s5", "远程协作会议长桌", "laptop", "无线投屏会议本 B", 450, 0, 340, 230, 220, 180);
    addSurfaceProp(plan, "com-s6", "智慧研发工位 1", "dualMonitorSetup", "PLC 研发双联屏 1", 0, -80, 720, 220, 400);
  } else if (templateId === "chinese-song-3bhk") {
    lockMvHero(plan, "明式黄花梨禅意圈椅", "mv-ming-roundback-chair");
    lockMvHero(plan, "长辈窗边明式圈椅", "mv-ming-roundback-chair");
    addSurfaceProp(plan, "song-mv1", "宋韵胡桃木品茗茶台", "tableVase", "宋韵青瓷牡丹刻花梅瓶", 0, 0, 220, 220, 315, 0, "#a8c0b8", "mv-song-celadon-vase");
    addSurfaceProp(plan, "song-mv2", "宋韵长方实木主茶几", "tableVase", "客厅宋韵青瓷花器", 0, 0, 210, 210, 300, 0, "#a8c0b8", "mv-song-celadon-vase");
    addSurfaceProp(plan, "song-mv3", "宋韵低矮胡桃木电视柜", "studioSpeaker", "客厅声学智能音箱", -640, 0, 170, 170, 172, 0, "#2b3242", "mv-acoustic-smart-speaker");
  } else if (templateId === "french-cream-2bhk") {
    lockMvHero(plan, "伊姆斯胡桃木休闲单椅", "mv-eames-lcw-chair");
    addSurfaceProp(plan, "fr-mv1", "主卧奶油床头柜北", "deskLamp", "蒂芙尼孔雀彩绘玻璃台灯", 0, 0, 300, 300, 460, 0, "#c8a96e", "mv-tiffany-peacock-lamp");
    addSurfaceProp(plan, "fr-mv2", "法式奶油悬空电视柜", "studioSpeaker", "极简声学全屋智能音箱", -520, 0, 170, 170, 172, 0, "#2b3242", "mv-acoustic-smart-speaker");
    addSurfaceProp(plan, "fr-mv3", "云朵奶油矮茶几", "tableVase", "茶几青瓷牡丹梅瓶", -200, 0, 200, 200, 290, 0, "#a8c0b8", "mv-song-celadon-vase");
  } else if (templateId === "bespoke-asset-gallery") {
    lockMvHero(plan, "伊姆斯胡桃木胶合板休闲椅", "mv-eames-lcw-chair");
    lockMvHero(plan, "明式黄花梨禅意圈椅", "mv-ming-roundback-chair");
    lockMvHero(plan, "布加迪雕塑实木茶艺边几", "mv-bugatti-tea-table");
    addSurfaceProp(plan, "gal-mv3", "东方雅集胡桃木茶艺主桌", "tableVase", "宋韵青瓷牡丹刻花梅瓶", 0, 0, 220, 220, 315, 0, "#a8c0b8", "mv-song-celadon-vase");
    addSurfaceProp(plan, "gal-mv3b", "展厅胡桃木低矮主茶几", "tableVase", "主展厅青瓷梅瓶", -220, 0, 210, 210, 305, 0, "#a8c0b8", "mv-song-celadon-vase");
    addSurfaceProp(plan, "gal-mv4", "沙发西侧灯饰展示边几", "deskLamp", "蒂芙尼孔雀彩绘玻璃台灯", 0, 0, 340, 340, 460, 0, "#c8a96e", "mv-tiffany-peacock-lamp");
    addSurfaceProp(plan, "gal-mv6", "展厅岩板主电视柜", "studioSpeaker", "极简声学全屋智能音箱", -680, 0, 170, 170, 172, 0, "#2b3242", "mv-acoustic-smart-speaker");
  }

  if (meta.upperSpec) {
    const upperPlan = compileSafeHouseSpec(meta.upperSpec, {
      styleId: meta.styleId,
      anchorTallCabinets: meta.anchorTallCabinets,
      autoHealCollisions: true,
    });
    if (templateId === "duplex-harmony-villa") {
      addSurfaceProp(upperPlan, "viv2-s1", "床头柜左", "deskLamp", "主卧助眠暖光台灯左", 0, 0, 200, 200, 340);
      addSurfaceProp(upperPlan, "viv2-s2", "床头柜右", "deskLamp", "主卧助眠暖光台灯右", 0, 0, 200, 200, 340);
      addSurfaceProp(upperPlan, "viv2-s3", "视听矮柜", "tableVase", "主卧香氛花艺", -280, 0, 180, 180, 280);
      addSurfaceProp(upperPlan, "viv2-s4", "梳妆台", "smallPlant", "梳妆台精致绿植", 260, 0, 180, 180, 240);
      addSurfaceProp(upperPlan, "viv2-s5", "行政研学大书桌", "laptop", "华为 MateBook 旗舰本", -220, 40, 340, 240, 230);
      addSurfaceProp(upperPlan, "viv2-s6", "行政研学大书桌", "deskLamp", "书房读写国AA护眼灯", 420, -60, 220, 220, 380);
      addSurfaceProp(upperPlan, "viv2-s10", "挑空廊端景台", "tableVase", "二层端景艺术花器", 0, 0, 180, 180, 280);
    } else if (templateId === "edu-ai-embodied-center") {
      addSurfaceProp(upperPlan, "edu2-s1", "分组研讨大桌 A", "laptop", "研讨协作终端 A1", -420, -140, 340, 230, 220);
      addSurfaceProp(upperPlan, "edu2-s2", "分组研讨大桌 A", "bookSet", "研讨课题文献集 A", 380, 120, 260, 190, 110, 180);
      addSurfaceProp(upperPlan, "edu2-s3", "分组研讨大桌 B", "laptop", "研讨协作终端 B1", -420, -140, 340, 230, 220);
      addSurfaceProp(upperPlan, "edu2-s4", "独立科研书桌", "laptop", "导师科研工作站", 0, 40, 340, 240, 230);
    }
    const allUnits = (meta as any).activityUnits || [];
    const allFlows = (meta as any).activityFlows || [];
    upperPlan.source = {
      ...(upperPlan.source || {}),
      kind: (upperPlan.source as any)?.kind || "safety-profile",
      templateId,
      activityUnits: allUnits.filter((u: any) => u.floor === 2),
      activityFlows: allFlows.filter((fl: any) => fl.floor === 2),
    } as any;
    if (checkScene(plan).issues.some((i) => i.level === "error" || i.level === "warning")) {
      const polished1 = autoRepairScene(plan, { includeSafety: Boolean(meta.safetyProfile?.enabled) });
      plan.furniture = polished1.plan.furniture;
      if (polished1.plan.source?.safetyProfile) {
        plan.source = { ...(plan.source || {}), safetyProfile: polished1.plan.source.safetyProfile } as any;
      }
    }
    if (checkScene(upperPlan).issues.some((i) => i.level === "error" || i.level === "warning")) {
      const polished2 = autoRepairScene(upperPlan, { includeSafety: Boolean((upperPlan.source as any)?.safetyProfile?.enabled) });
      upperPlan.furniture = polished2.plan.furniture;
      if (polished2.plan.source?.safetyProfile) {
        upperPlan.source = { ...(upperPlan.source || {}), safetyProfile: polished2.plan.source.safetyProfile } as any;
      }
    }
    const floor1Snapshot = clone(plan);
    plan.source = {
      ...(plan.source || {}),
      kind: (plan.source as any)?.kind || "safety-profile",
      templateId,
      domain: meta.domain || "duplex_villa",
      harmonyDevices: meta.harmonyDevices || [],
      harmonySceneMode: "welcome",
      activityUnits: allUnits,
      activityFlows: allFlows,
      multiFloor: {
        activeLevel: 1,
        defaultViewMode: "all",
        stairwell: meta.stairwell || { x: 9600, y: 7200, w: 3000, d: 1900, direction: "west", style: "straight" },
        ...((meta as any).voidRect ? { voidRect: (meta as any).voidRect } : {}),
        levels: [
          {
            level: 1,
            name: meta.levelNames?.[0] || "1F 首层",
            elevationMm: 0,
            heightMm: plan.height || 3050,
            plan: floor1Snapshot,
          },
          {
            level: 2,
            name: meta.levelNames?.[1] || "2F 二层",
            elevationMm: (plan.height || 3050) + 150,
            heightMm: upperPlan.height || 2900,
            plan: upperPlan,
          },
        ],
      },
    } as any;
  } else if (meta.harmonyDevices?.length || (meta as any).activityUnits?.length) {
    if (checkScene(plan).issues.some((i) => i.level === "error" || i.level === "warning")) {
      const polished = autoRepairScene(plan, { includeSafety: Boolean(meta.safetyProfile?.enabled) });
      plan.furniture = polished.plan.furniture;
      if (polished.plan.source?.safetyProfile) {
        plan.source = { ...(plan.source || {}), safetyProfile: polished.plan.source.safetyProfile } as any;
      }
    }
    plan.source = {
      ...(plan.source || {}),
      kind: (plan.source as any)?.kind || "safety-profile",
      templateId,
      domain: meta.domain || "commercial_showroom",
      harmonyDevices: meta.harmonyDevices || [],
      harmonySceneMode: "welcome",
      activityUnits: (meta as any).activityUnits || [],
      activityFlows: (meta as any).activityFlows || [],
    } as any;
  } else {
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      templateId,
    } as any;
  }
  plan.name = meta.name;
  const derivedRadars = (meta.harmonyDevices || [])
    .filter((d: any) => (d.floor || 1) === 1 && d.kind === "radar_60g")
    .map((d: any) => ({
      id: d.id,
      name: d.name,
      x: d.x,
      y: d.y,
      z: d.z || 3000,
      fovDeg: 360,
      maxRangeMm: 9500,
    }));
  if ((derivedRadars.length > 0 || meta.domain === "commercial_showroom" || meta.domain === "edu_lab") && Array.isArray(plan.rooms)) {
    const ceilZ = Math.min(3350, Math.max(2750, (plan.height || 3000) - 70));
    const nodes = plan.nodes || [];
    const minNx = nodes.length ? Math.min(...nodes.map((n: any) => n.x)) + 650 : 650;
    const maxNx = nodes.length ? Math.max(...nodes.map((n: any) => n.x)) - 650 : 14000;
    const minNy = nodes.length ? Math.min(...nodes.map((n: any) => n.y)) + 650 : 650;
    const maxNy = nodes.length ? Math.max(...nodes.map((n: any) => n.y)) - 650 : 10000;
    const pushIfClear = (id: string, name: string, px: number, py: number, minDist = 1450) => {
      const x = Math.round(Math.max(minNx, Math.min(maxNx, px)));
      const y = Math.round(Math.max(minNy, Math.min(maxNy, py)));
      if (!derivedRadars.some((s: any) => Math.hypot(s.x - x, s.y - y) < minDist)) {
        derivedRadars.push({
          id,
          name,
          x,
          y,
          z: ceilZ,
          fovDeg: 360,
          maxRangeMm: 9500,
        });
      }
    };
    plan.rooms.forEach((rm: any, rIdx: number) => {
      const rx = Number(rm.x || 0);
      const ry = Number(rm.y || 0);
      if (!rx && !ry) return;
      const rName = rm.name || `空间${rIdx + 1}`;
      pushIfClear(`auto-rad-${rIdx + 1}-c`, `${rName} 顶装人体感应器`, rx, ry, 1200);
      pushIfClear(`auto-rad-${rIdx + 1}-nw`, `${rName} 顶装人体感应器`, rx - 1450, ry - 1150, 1250);
      pushIfClear(`auto-rad-${rIdx + 1}-se`, `${rName} 顶装人体感应器`, rx + 1450, ry + 1150, 1250);
      pushIfClear(`auto-rad-${rIdx + 1}-ne`, `${rName} 顶装人体感应器`, rx + 1450, ry - 1150, 1250);
      pushIfClear(`auto-rad-${rIdx + 1}-sw`, `${rName} 顶装人体感应器`, rx - 1450, ry + 1150, 1250);
    });
  }
  const isNonGeriatricPublic = meta.domain === "commercial_showroom" || meta.domain === "edu_lab";
  if (derivedRadars.length || isNonGeriatricPublic) {
    const prevSp = (plan.source as any)?.safetyProfile || {};
    plan.source = {
      ...(plan.source || { kind: "safety-profile" }),
      safetyProfile: {
        ...prevSp,
        enabled: true,
        elderlyWheelchair: isNonGeriatricPublic ? false : (prevSp.elderlyWheelchair ?? true),
        radarCheck: true,
        minRadarCoverageRatio: 0.85,
        ...(derivedRadars.length ? { radarSensors: derivedRadars } : {}),
      },
    } as any;
  }
  return { meta, plan };
}
