import fs from "node:fs";
import path from "node:path";
import type { Furniture, Plan } from "../../../packages/scene-core/src/index.js";

export interface HeroCatalogEntry {
  id: string;
  catalogKeys: string[];
  styles?: string[];
  styleTags?: string[];
  excludeStyles?: string[];
  preferredDefault?: boolean;
  aestheticScore?: number;
  materialFamily?: string;
  tone?: string;
  nativeSizeMm?: [number, number, number];
  footprintAspect?: number;
  maxAspectDrift?: number;
  visualSummary?: string;
}

const FLEXIBLE_KEYS = new Set([
  "plant",
  "bigPlant",
  "hangingPlant",
  "floorVase",
  "tableVase",
  "vase",
  "wallArt",
  "wallArt2",
  "wallArt3",
  "painting",
  "chandelier",
  "ceilingLight",
  "pendant",
  "deskLamp",
  "floorLamp",
  "rug",
  "carpet",
  "curtain",
  "bookSet",
  "coffeeMachine",
  "sideTable",
  "vanity",
  "dualMonitorSetup",
  "desktopMonitor",
  "ultrawideMonitor",
  "pcTower",
  "laptop",
  "studioSpeaker",
  "mirror",
  "catTree",
  "dumbbellRack",
  "kettlebellRack",
  "bike",
  "crib",
  "washerDryerStack",
  "collectibleCabinet",
  "barStool",
]);

const STYLE_PREFS: Record<
  string,
  { preferred: Set<string>; avoid: Set<string>; tones: Set<string> }
> = {
  modern: {
    preferred: new Set(["walnut", "light_oak", "warm_stone", "warm_gray_fabric", "boucle_cream", "matte_lacquer", "dark_metal"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark"]),
    tones: new Set(["light", "medium"]),
  },
  luxury: {
    preferred: new Set(["walnut", "warm_stone", "warm_gray_fabric", "cognac_leather", "brass", "matte_lacquer"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark"]),
    tones: new Set(["medium", "light"]),
  },
  european: {
    preferred: new Set(["walnut", "warm_stone", "warm_gray_fabric", "cognac_leather", "brass"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark"]),
    tones: new Set(["medium", "light"]),
  },
  nordic: {
    preferred: new Set(["light_oak", "boucle_cream", "warm_gray_fabric", "matte_lacquer", "warm_stone", "ceramic"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark", "dark_metal"]),
    tones: new Set(["light", "medium"]),
  },
  japanese: {
    preferred: new Set(["light_oak", "boucle_cream", "matte_lacquer", "ceramic", "warm_stone"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark", "dark_metal"]),
    tones: new Set(["light", "medium"]),
  },
  cream: {
    preferred: new Set(["boucle_cream", "light_oak", "matte_lacquer", "warm_stone", "ceramic"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark", "dark_metal"]),
    tones: new Set(["light"]),
  },
  chinese: {
    preferred: new Set(["chinese_rosewood", "walnut", "ceramic", "warm_stone", "brass"]),
    avoid: new Set(["vintage_dark", "light_oak", "boucle_cream"]),
    tones: new Set(["medium", "dark"]),
  },
  aging_care: {
    preferred: new Set(["light_oak", "boucle_cream", "warm_gray_fabric", "matte_lacquer", "warm_stone"]),
    avoid: new Set(["chinese_rosewood", "vintage_dark"]),
    tones: new Set(["light", "medium"]),
  },
};

let cachedManifest: { mtimeMs: number; assets: HeroCatalogEntry[] } | null = null;

function resolveManifestPath() {
  const candidates = [
    path.resolve("apps/editor/public/hero-assets/manifest.json"),
    path.resolve(process.cwd(), "apps/editor/public/hero-assets/manifest.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export function loadHeroCatalog(): HeroCatalogEntry[] {
  const file = resolveManifestPath();
  if (!fs.existsSync(file)) return [];
  const stat = fs.statSync(file);
  if (cachedManifest && cachedManifest.mtimeMs === stat.mtimeMs) {
    return cachedManifest.assets;
  }
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  const assets = (parsed.assets || []) as HeroCatalogEntry[];
  cachedManifest = { mtimeMs: stat.mtimeMs, assets };
  return assets;
}

function normalizeStyle(style?: string) {
  const s = (style || "modern").toLowerCase();
  if (s === "european") return "luxury";
  if (s === "aging_care") return "nordic";
  return s;
}

function aspectDrift(entry: HeroCatalogEntry, f: Furniture): number {
  if (FLEXIBLE_KEYS.has(f.key) || FLEXIBLE_KEYS.has(f.type) || !f.w || !f.d) return 0;
  const nativeRatio =
    entry.footprintAspect ||
    (entry.nativeSizeMm && entry.nativeSizeMm[1] > 0
      ? entry.nativeSizeMm[0] / entry.nativeSizeMm[1]
      : 0);
  if (!nativeRatio || nativeRatio <= 0) return 0;
  return Math.abs(Math.log(f.w / f.d / nativeRatio));
}

function anchorWood(styleId: string, floorMat: string) {
  const norm = normalizeStyle(styleId);
  if (norm === "chinese") return "chinese_rosewood";
  if (["nordic", "japanese", "cream"].includes(norm)) return "light_oak";
  if (["walnut", "marble"].includes(floorMat)) return "walnut";
  return floorMat === "oak" ? "light_oak" : "walnut";
}

export function selectHeroIdForFurniture(
  f: Furniture,
  styleId: string,
  floorMat = "oak",
): string | undefined {
  const catalog = loadHeroCatalog();
  if (!catalog.length) return undefined;
  const norm = normalizeStyle(styleId);
  const prefs = STYLE_PREFS[styleId] || STYLE_PREFS[norm] || STYLE_PREFS.modern;
  const wood = anchorWood(styleId, floorMat);
  const lightFloor = ["oak", "wood", "herring", "marble", "tile", "white", "terrazzo"].includes(floorMat);

  let bestScore = -Infinity;
  let bestId: string | undefined;

  for (const entry of catalog) {
    if (!entry.catalogKeys?.includes(f.key)) continue;
    const excludes = entry.excludeStyles || [];
    if (excludes.includes(norm) || excludes.includes(styleId)) continue;

    const drift = aspectDrift(entry, f);
    const maxDrift = entry.maxAspectDrift ?? 0.34;
    if (!FLEXIBLE_KEYS.has(f.key) && drift > maxDrift) continue;

    let score = 0;
    const styles = new Set([...(entry.styles || []), ...(entry.styleTags || [])]);
    if (styles.has(norm)) score += 36;
    if (entry.id === "armchair-02" && ["nordic", "cream", "japanese", "aging_care"].includes(norm)) {
      score -= 42;
    }
    else if (!styles.size) score += 18;
    else if (norm !== "chinese" && (styles.has("modern") || styles.has("luxury"))) score += 12;
    else if (styles.has("chinese") && norm !== "chinese") score -= 60;

    if (entry.preferredDefault) score += 10;
    score += (entry.aestheticScore ?? 8.2) * 3.2;

    const mat = (entry.materialFamily || "").toLowerCase();
    const tone = (entry.tone || "medium").toLowerCase();
    if (mat) {
      if (prefs.preferred.has(mat)) score += 16;
      if (prefs.avoid.has(mat)) score -= 28;
      if (mat === wood) score += 12;
    }
    if (prefs.tones.has(tone)) score += 6;
    else if (lightFloor && tone === "dark" && ["nordic", "japanese", "cream"].includes(norm)) score -= 18;

    score -= drift * 28;
    if (score > bestScore) {
      bestScore = score;
      bestId = entry.id;
    }
  }
  return bestId;
}

/**
 * Assign mutually coherent `opt.heroId` bindings across every room of a Plan,
 * clearing any retired/stale `heroId` references from older DB projects.
 */
export function assignCoherentHeroAssets(plan: Plan, fallbackStyleId = "modern"): Plan {
  const validIds = new Set(loadHeroCatalog().map((a) => a.id));
  const defaultFloor = plan.rooms?.[0]?.mat || "oak";

  for (const f of plan.furniture || []) {
    // Pick the nearest room's floor material so each room has a coherent material story
    let floorMat = defaultFloor;
    if (plan.rooms?.length) {
      let bestDist = Infinity;
      for (const r of plan.rooms) {
        const dist = Math.hypot((r.x || 0) - (f.x || 0), (r.y || 0) - (f.y || 0));
        if (dist < bestDist) {
          bestDist = dist;
          floorMat = r.mat || defaultFloor;
        }
      }
    }
    const styleId = (f.opt?.style as string | undefined) || fallbackStyleId;
    const nextOpt = { ...(f.opt || {}) };
    if (
      (nextOpt as any).lockHeroId ||
      String(nextOpt.heroId || "").startsWith("mv-")
    ) {
      f.opt = nextOpt;
      continue;
    }
    const chosen = selectHeroIdForFurniture(f, styleId, floorMat);
    if (chosen) {
      nextOpt.heroId = chosen;
    } else if (nextOpt.heroId && !validIds.has(String(nextOpt.heroId))) {
      delete nextOpt.heroId;
    }
    if (Object.keys(nextOpt).length > 0) {
      f.opt = nextOpt;
    }
  }
  return plan;
}
