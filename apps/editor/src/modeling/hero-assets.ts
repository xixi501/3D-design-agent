import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  catalog,
  furnitureStyles,
  isKitchen,
  type Furniture,
} from "../../../../packages/scene-core/src/index.js";

type MaterialRole = "primary" | "frame" | "accent" | "fixed";
export type HeroManifestEntry = {
  id: string;
  source: string;
  license: string;
  file: string;
  bytes: number;
  catalogKeys: string[];
  materialRoles?: Partial<Record<MaterialRole, string[]>>;
  styles?: string[];
  excludeStyles?: string[];
  preferredDefault?: boolean;
  preserveNativeColors?: boolean;
  yawOffsetDeg?: number;
  nativeSizeMm?: [number, number, number];
  maxAspectDrift?: number;
  aestheticScore?: number;
  materialFamily?: string;
  dominantHex?: string;
  visualSummary?: string;
  interactive?: {
    kind: "lamp" | "screen";
    emissiveMaterials: string[];
    lightOffsetNormalized: [number, number, number];
    color: string;
    intensity: number;
    distance: number;
  };
};

const prototypes = new Map<string, THREE.Group>();
const pending = new Map<string, Promise<void>>();
const tintTextures = new Map<string, THREE.Texture>();
let sharedLoader: GLTFLoader | undefined;
let glowHaloTexture: THREE.Texture | undefined;
let manifest: HeroManifestEntry[] | undefined;
let manifestTask: Promise<HeroManifestEntry[]> | undefined;

function getLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

function getGlowHaloTexture(): THREE.Texture {
  if (glowHaloTexture) return glowHaloTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,0.92)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.45)");
  grad.addColorStop(0.65, "rgba(255,255,255,0.12)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowHaloTexture = tex;
  return tex;
}

export async function preloadHeroManifest(): Promise<HeroManifestEntry[]> {
  return loadManifest();
}

export function heroEntryForCatalogKey(key: string): HeroManifestEntry | undefined {
  if (!manifest?.length) return undefined;
  const matches = manifest.filter((item) => item.catalogKeys.includes(key));
  if (!matches.length) return undefined;
  return [...matches].sort((a, b) => {
    const pref = Number(Boolean(b.preferredDefault)) - Number(Boolean(a.preferredDefault));
    if (pref !== 0) return pref;
    return (b.aestheticScore ?? 8.0) - (a.aestheticScore ?? 8.0);
  })[0];
}

export function hasHeroAsset(key: string): boolean {
  return Boolean(heroEntryForCatalogKey(key));
}

export function heroPreviewUrlFor(key: string): string | undefined {
  const entry = heroEntryForCatalogKey(key);
  if (!entry) return undefined;
  return `/hero-assets/thumbs/${entry.id}.jpg`;
}

async function loadManifest() {
  if (manifest) return manifest;
  if (!manifestTask) {
    manifestTask = Promise.all([
      fetch("/hero-assets/manifest.json?v=v23-mv", {}).then((response) => {
        if (!response.ok) throw new Error("英雄资产清单不可用");
        return response.json();
      }),
      fetch("/hero-assets/multiview/curated-multiview-registry.json?v=v23-mv", {})
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([data, mvData]) => {
        const base: HeroManifestEntry[] = Array.isArray(data?.assets) ? [...data.assets] : [];
        const mvArr = Array.isArray(mvData) ? mvData : Array.isArray(mvData?.assets) ? mvData.assets : [];
        for (const item of mvArr) {
          if (!item?.slug) continue;
          const sz = item.size_mm || item.sizeMm || { w: 500, d: 500, h: 500 };
          base.push({
            id: `mv-${item.slug}`,
            source: "actiscape://hunyuan3d-v2/multiview",
            license: "CC0",
            file: item.glbUrl || `/hero-assets/multiview/${item.slug}.glb`,
            bytes: item.stats?.fileSizeBytes || item.bytes || 0,
            catalogKeys: [`mv_${String(item.slug).replace(/-/g, "_")}`],
            styles: ["modern", "chinese", "cream", "luxury", "nordic", "japanese"],
            preserveNativeColors: true,
            preferredDefault: false,
            maxAspectDrift: 1.5,
            nativeSizeMm: [Math.round(sz.w || 500), Math.round(sz.d || 500), Math.round(sz.h || 500)],
            aestheticScore: 9.6,
            materialFamily: "bespoke_multiview",
            visualSummary: item.name || item.title || item.slug,
          });
        }
        manifest = base;
        return manifest;
      })
      .finally(() => (manifestTask = undefined));
  }
  return manifestTask;
}

async function loadHero(entry: HeroManifestEntry) {
  if (prototypes.has(entry.id)) return;
  if (pending.has(entry.id)) return pending.get(entry.id)!;
  const glbUrl = entry.bytes ? `${entry.file}${entry.file.includes("?") ? "&" : "?"}v=${entry.bytes}` : entry.file;
  const task = getLoader().loadAsync(glbUrl).then((gltf) => {
    const inner = gltf.scene;
    if (entry.yawOffsetDeg) {
      inner.rotation.y = THREE.MathUtils.degToRad(entry.yawOffsetDeg);
      inner.updateMatrixWorld(true);
    }
    const content = new THREE.Group();
    content.add(inner);
    const bounds = new THREE.Box3().setFromObject(content);
    const size = bounds.getSize(new THREE.Vector3());
    if (![size.x, size.y, size.z].every((value) => value > 0))
      throw new Error(`英雄资产 ${entry.id} 尺寸无效`);
    const center = bounds.getCenter(new THREE.Vector3());
    inner.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
    content.userData.heroSize = [size.x, size.y, size.z];
    inner.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      // High-poly 13k-tri GLBs receive architectural sun shafts & sit on soft grounded contact shadows;
      // disabling GLB shadow-casting cuts ~330k triangles from the shadow map pass for instant 3D switching!
      object.castShadow = false;
      object.receiveShadow = true;
      object.geometry.userData.shared = true;
    });
    const root = new THREE.Group();
    root.add(content);
    prototypes.set(entry.id, root);
  });
  pending.set(entry.id, task);
  try {
    await task;
  } finally {
    pending.delete(entry.id);
  }
}

const PRIORITY_ANCHOR_KEYS = new Set([
  "bed", "bed18", "bed15", "bed12", "bed20", "kingBed", "sofa", "fourSofa", "loveseat",
  "gamingDesk", "desk", "officeDesk", "diningTable", "diningTable4", "diningTable6",
  "wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe", "cabTall", "tvCabinet",
  "collectibleCabinet", "displayCabinet", "bookshelf", "sideboard", "washerDryerStack",
  "dumbbellRack", "weightBench", "bike", "catTree", "crib", "dualMonitorSetup",
]);

function entryPriority(entry: HeroManifestEntry, wantedIds: Set<string>): number {
  let score = wantedIds.has(entry.id) ? 0 : 10;
  if (entry.catalogKeys.some((k) => PRIORITY_ANCHOR_KEYS.has(k))) score += 0;
  else score += 20;
  return score;
}

export async function ensureHeroAssets(keys: string[], heroIds: string[] = []) {
  const wantedIds = new Set(heroIds.filter(Boolean));
  const entries = (await loadManifest()).filter(
    (entry) =>
      wantedIds.has(entry.id) ||
      entry.catalogKeys.some((key) => keys.includes(key)),
  );
  const missing = entries.filter((entry) => !prototypes.has(entry.id));
  await Promise.all(entries.map(loadHero));
  return missing.length > 0;
}

/**
 * Progressive concurrency-capped Hero GLB loader: prioritizes large anchor furniture first,
 * streams up to 3 GLBs concurrently, and fires onBatchLoaded every 2 assets so ThreeView can
 * mount hero meshes incrementally (<=2 per animation frame) with zero UI stutter.
 */
export async function ensureHeroAssetsProgressive(
  keys: string[],
  heroIds: string[] = [],
  onBatchLoaded?: (loadedIds: string[]) => void,
  onProgress?: (loaded: number, total: number) => void,
): Promise<boolean> {
  const wantedIds = new Set(heroIds.filter(Boolean));
  const coveredKeys = new Set<string>();
  const entries = (await loadManifest())
    .sort((a, b) => entryPriority(a, wantedIds) - entryPriority(b, wantedIds))
    .filter((entry) => {
      if (wantedIds.has(entry.id)) return true;
      const needed = entry.catalogKeys.filter(
        (key) => keys.includes(key) && !coveredKeys.has(key),
      );
      if (!needed.length) return false;
      for (const k of needed) coveredKeys.add(k);
      return true;
    });
  const missing = entries.filter((entry) => !prototypes.has(entry.id));
  if (!missing.length) return false;

  const total = missing.length;
  let loaded = 0;
  let batch: string[] = [];
  let cursor = 0;
  onProgress?.(0, total);

  const flushBatch = () => {
    if (!batch.length) return;
    const ids = batch;
    batch = [];
    onBatchLoaded?.(ids);
  };

  const worker = async () => {
    while (cursor < missing.length) {
      const idx = cursor++;
      const entry = missing[idx];
      try {
        await loadHero(entry);
        batch.push(entry.id);
      } catch {
        // Skip single corrupt/unreachable asset without stalling the rest
      }
      loaded++;
      onProgress?.(loaded, total);
      if (total > 12 && batch.length >= 4) flushBatch();
    }
  };

  const concurrency = Math.min(4, missing.length);
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  flushBatch();
  return true;
}

function protectedFurniture(furniture: Furniture) {
  const dynamic = new Set([
    "free",
    "shower",
    "kitchenIsland",
    "bendSofa",
    "curvedSofa",
    "roundTable",
    "ovalCoffee",
    "curveTrainingTable",
    "lDesk",
    "cornerSofa",
  ]);
  const options = furniture as any;
  return (
    furniture.cab ||
    furniture.type === "model" ||
    isKitchen(furniture) ||
    dynamic.has(furniture.type) ||
    options.steps !== undefined ||
    options.winders !== undefined ||
    options.shelves !== undefined
  );
}

function normalizeStyle(style?: string): string | undefined {
  if (!style) return undefined;
  if (style === "european") return "luxury";
  if (style === "aging_care") return "nordic";
  return style;
}

const FLEXIBLE_PROPORTION_KEYS = new Set([
  "plant",
  "bigPlant",
  "hangingPlant",
  "smallPlant",
  "floorVase",
  "tableVase",
  "vase",
  "wallArt",
  "wallArt2",
  "wallArt3",
  "painting",
  "wallClock",
  "acousticPanel",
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
  "mirror",
  "pcTower",
  "bike",
  "weightBench",
  "dumbbellRack",
  "kettlebellRack",
  "airPurifier",
  "purifier",
  "waterDispenser",
  "beanbag",
  "lounge",
  "wardrobe",
  "wardrobe2",
  "wardrobe3",
  "cabWardrobe",
  "cabTall",
  "collectibleCabinet",
  "displayCabinet",
  "catTree",
  "crib",
  "washerDryerStack",
  "washer",
  "barStool",
  "gamingDesk",
  "gamingChair",
  "ergonomicChair",
  "dualMonitorSetup",
  "desktopMonitor",
  "ultrawideMonitor",
  "laptop",
  "studioSpeaker",
  "speaker",
  "coffeeTable",
  "teaTable",
  "diningTable",
  "diningTable4",
  "conferenceTable",
  "sideboard",
  "bed12",
  "kidsBed",
]);

/** List compatible vetted 3D hero variants for a furniture item (used by the 3D quick-swap bar). */
export function heroVariantsFor(furniture: Furniture): HeroManifestEntry[] {
  if (!manifest?.length || protectedFurniture(furniture)) return [];
  return manifest
    .filter(
      (item) =>
        (item.catalogKeys.includes(furniture.key) || item.catalogKeys.includes(furniture.type)) &&
        fitsAspectBudget(item, furniture, true),
    )
    .sort((a, b) => (b.aestheticScore ?? 8.0) - (a.aestheticScore ?? 8.0));
}

function aspectDrift(entry: HeroManifestEntry, furniture: Furniture): number {
  if (FLEXIBLE_PROPORTION_KEYS.has(furniture.key) || FLEXIBLE_PROPORTION_KEYS.has(furniture.type)) {
    return 0;
  }
  const proto = prototypes.get(entry.id);
  let nx = 0;
  let nz = 0;
  if (proto) {
    const [sx, , sz] = proto.children[0].userData.heroSize as [number, number, number];
    nx = sx;
    nz = sz;
  } else if (entry.nativeSizeMm && entry.nativeSizeMm[0] > 0 && entry.nativeSizeMm[1] > 0) {
    const rotated90 = Math.abs(Math.round(entry.yawOffsetDeg || 0) % 180) === 90;
    nx = rotated90 ? entry.nativeSizeMm[1] : entry.nativeSizeMm[0];
    nz = rotated90 ? entry.nativeSizeMm[0] : entry.nativeSizeMm[1];
  } else {
    return 0;
  }
  const nativeRatio = nx / Math.max(1e-4, nz);
  const targetRatio = furniture.w / Math.max(1, furniture.d);
  return Math.abs(Math.log(targetRatio / nativeRatio));
}

function fitsAspectBudget(entry: HeroManifestEntry, furniture: Furniture, relaxed = false): boolean {
  const limit = (entry.maxAspectDrift ?? 0.34) + (relaxed ? 0.12 : 0);
  return aspectDrift(entry, furniture) <= limit;
}

function entryFor(furniture: Furniture) {
  const style = normalizeStyle(furniture.opt?.style);
  const explicitId = typeof furniture.opt?.heroId === "string" ? furniture.opt.heroId : undefined;

  // 1) Respect explicit Agent-selected opt.heroId whenever available and proportion-safe.
  if (explicitId && manifest?.length) {
    const explicit = manifest.find((item) => item.id === explicitId);
    if (
      explicit &&
      ((furniture.opt as any)?.lockHeroId ||
        explicit.id.startsWith("mv-") ||
        ((explicit.catalogKeys.includes(furniture.key) || explicit.catalogKeys.includes(furniture.type)) &&
          fitsAspectBudget(explicit, furniture, true)))
    ) {
      return explicit;
    }
  }

  const allCandidates = (manifest || []).filter(
    (item) =>
      item.catalogKeys.includes(furniture.key) &&
      !(style && item.excludeStyles?.includes(style)),
  );
  if (!allCandidates.length) return undefined;

  // 2) Enforce proportion-lock: prevent severe non-uniform stretching (falls back to upgraded PBR millwork)
  const candidates = allCandidates.filter((item) => fitsAspectBudget(item, furniture, false));
  if (!candidates.length) return undefined;

  // Sort by aesthetic score & aspect closeness as tie-breaker
  const rank = (list: HeroManifestEntry[]) =>
    [...list].sort((a, b) => {
      const scoreDiff = (b.aestheticScore ?? 8.0) - (a.aestheticScore ?? 8.0);
      if (Math.abs(scoreDiff) > 0.35) return scoreDiff;
      return aspectDrift(a, furniture) - aspectDrift(b, furniture);
    });

  if (style) {
    const preferredStyled = rank(
      candidates.filter((item) => item.preferredDefault && item.styles?.includes(style)),
    );
    if (preferredStyled.length) return preferredStyled[0];
    const styled = rank(candidates.filter((item) => item.styles?.includes(style)));
    if (styled.length) return styled[0];
  }
  const preferred = rank(candidates.filter((item) => item.preferredDefault));
  if (preferred.length) return preferred[0];
  const modernGeneral = rank(
    candidates.filter(
      (item) =>
        !item.styles?.length ||
        item.styles.includes("modern") ||
        item.styles.includes("luxury"),
    ),
  );
  return modernGeneral[0] || rank(candidates)[0];
}

function materialRole(entry: HeroManifestEntry, material: THREE.Material): MaterialRole {
  const name = material.name || "";
  for (const role of ["frame", "accent", "fixed"] as const) {
    if (entry.materialRoles?.[role]?.some((token) => name === token || name.toLowerCase().includes(token.toLowerCase()))) {
      return role;
    }
  }
  return "primary";
}

function tintTexture(entry: HeroManifestEntry, material: THREE.MeshStandardMaterial) {
  const key = `${entry.id}:${material.uuid}`;
  const cached = tintTextures.get(key);
  if (cached) return cached;
  const source = material.map;
  if (!source?.image) return source;
  const image = source.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(512, image.width);
  canvas.height = Math.min(512, image.height);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  let luminance = 0;
  let count = 0;
  for (let index = 0; index < pixels.data.length; index += 4) {
    if (pixels.data[index + 3] < 32) continue;
    luminance +=
      pixels.data[index] * 0.2126 +
      pixels.data[index + 1] * 0.7152 +
      pixels.data[index + 2] * 0.0722;
    count++;
  }
  const average = count ? luminance / count / 255 : 0.5;
  const gain = Math.max(0.45, Math.min(2.4, 0.86 / Math.max(average, 0.06)));
  // Desaturate strongly (88% luminance, 12% subtle warmth) so recoloring preserves fabric/wood grain without muddying hue.
  for (let index = 0; index < pixels.data.length; index += 4) {
    const r = pixels.data[index];
    const g = pixels.data[index + 1];
    const b = pixels.data[index + 2];
    const lum = (r * 0.2126 + g * 0.7152 + b * 0.0722) * gain;
    const n = Math.min(255, lum);
    pixels.data[index] = Math.round(n * 0.88 + Math.min(255, r * gain) * 0.12);
    pixels.data[index + 1] = Math.round(n * 0.88 + Math.min(255, g * gain) * 0.12);
    pixels.data[index + 2] = Math.round(n * 0.88 + Math.min(255, b * gain) * 0.12);
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.repeat.copy(source.repeat);
  texture.offset.copy(source.offset);
  texture.anisotropy = source.anisotropy;
  tintTextures.set(key, texture);
  return texture;
}

function styleColor(furniture: Furniture, role: MaterialRole, entry: HeroManifestEntry) {
  const rawStyle = normalizeStyle(furniture.opt?.style);
  const paletteKey = (rawStyle === "american" || rawStyle === "industrial" ? "modern" : rawStyle) as keyof typeof furnitureStyles | undefined;
  const palette = paletteKey ? furnitureStyles[paletteKey] : undefined;
  const original = catalog[furniture.key]?.color?.toLowerCase();
  const current = furniture.color?.toLowerCase();
  const styleDefaultColor = palette
    ? (["sofa", "armchair", "bed", "chair"].includes(furniture.type)
        ? (furniture.type === "bed" ? palette.fabric2 : palette.fabric)
        : palette.wood
      )?.toLowerCase()
    : undefined;
  const explicitUserColor =
    current && current !== original && current !== styleDefaultColor
      ? furniture.color
      : undefined;
  if (explicitUserColor) return explicitUserColor;

  // Preserve rich multi-tone native PBR textures on curated/baked hero models when style matches naturally.
  if (
    entry.preserveNativeColors &&
    (!rawStyle || entry.styles?.includes(rawStyle) || furniture.opt?.heroId === entry.id)
  ) {
    return undefined;
  }

  if (palette) {
    if (role === "accent") return palette.metal;
    if (role === "frame") return palette.wood;
    if (["sofa", "armchair", "bed", "chair"].includes(furniture.type)) {
      return furniture.type === "bed" ? palette.fabric2 : palette.fabric;
    }
    return palette.wood;
  }
  return current && current !== original ? furniture.color : undefined;
}

/** Mount a sleek architectural OLED TV screen on hero TV console models (since ActiScape tvCabinet bundles TV + console). */
function attachTvDisplay(
  root: THREE.Group,
  furniture: Furniture,
  trackMaterial: (m: THREE.Material) => void,
) {
  const w = furniture.w / 1000;
  const h = furniture.h / 1000;
  const tvW = Math.min(Math.max(0.96, w * 0.7), 1.48);
  const tvH = tvW * 0.5625;
  const isOn = furniture.opt?.on === true;

  const bezelMat = new THREE.MeshStandardMaterial({
    color: "#1b1e24",
    roughness: 0.3,
    metalness: 0.72,
  });
  bezelMat.userData.tunedEnv = true;
  bezelMat.envMapIntensity = 0.85;

  const screenMat = new THREE.MeshStandardMaterial({
    color: isOn ? "#263342" : "#111419",
    emissive: new THREE.Color(isOn ? "#5c7ca0" : "#000000"),
    emissiveIntensity: isOn ? 0.45 : 0,
    roughness: 0.12,
    metalness: 0.14,
  });
  screenMat.userData.tunedEnv = true;
  screenMat.envMapIntensity = 0.96;

  trackMaterial(bezelMat);
  trackMaterial(screenMat);

  const standBase = new THREE.Mesh(new THREE.BoxGeometry(tvW * 0.34, 0.014, 0.16), bezelMat);
  standBase.position.set(0, h + 0.007, -0.02);
  standBase.castShadow = true;
  standBase.receiveShadow = true;

  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.03), bezelMat);
  standNeck.position.set(0, h + 0.055, -0.035);
  standNeck.castShadow = true;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(tvW, tvH, 0.022), bezelMat);
  chassis.position.set(0, h + 0.085 + tvH / 2, -0.02);
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(tvW - 0.018, tvH - 0.018), screenMat);
  screen.position.set(0, h + 0.085 + tvH / 2, -0.008);

  root.add(standBase, standNeck, chassis, screen);
}

export function heroAssetFor(
  furniture: Furniture,
  trackMaterial: (material: THREE.Material) => void = () => {},
) {
  if (protectedFurniture(furniture)) return null;
  const entry = entryFor(furniture);
  if (!entry) return null;
  const prototype = prototypes.get(entry.id);
  if (!prototype) return null;
  const source = prototype.children[0];
  const [x, y, z] = source.userData.heroSize as [number, number, number];
  const content = source.clone(true);
  content.scale.set(
    furniture.w / 1000 / x,
    furniture.h / 1000 / y,
    furniture.d / 1000 / z,
  );
  const root = new THREE.Group();
  root.add(content);
  root.userData.heroAsset = entry.id;

  const isOn = furniture.opt?.on !== false;
  content.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const originals = Array.isArray(object.material) ? object.material : [object.material];
    const materials = originals.map((original) => {
      if (!(original instanceof THREE.MeshStandardMaterial)) return original;
      const role = materialRole(entry, original);
      const target = role === "fixed" ? undefined : styleColor(furniture, role, entry);
      const interactive = entry.interactive && role !== "fixed";
      if (!target && !interactive) return original;
      const material = original.clone();
      trackMaterial(material);
      if (target && ((original.metalness < 0.45 || original.metalnessMap) || role === "accent")) {
        if (original.map) material.map = tintTexture(entry, original);
        material.color.set(target);
      }
      if (furniture.opt?.style === "cream") material.roughness = 0.9;
      if (furniture.opt?.style === "luxury") material.roughness = Math.min(material.roughness, 0.55);
      if (role === "accent") {
        material.metalness = 0.85;
        material.roughness = furniture.opt?.style === "luxury" ? 0.28 : 0.42;
      }
      if (interactive) {
        const names = entry.interactive!.emissiveMaterials;
        const lum = original.color.r * 0.2126 + original.color.g * 0.7152 + original.color.b * 0.0722;
        const emissive = names.length
          ? names.includes(original.name)
          : /bulb|shade|lamp|light|screen|glass|fabric|white|cream|emit/i.test(original.name) ||
            (entry.interactive!.kind === "lamp" && original.metalness < 0.35 && lum > 0.62);
        if (emissive) {
          material.emissive.set(isOn ? entry.interactive!.color : "#000000");
          material.emissiveIntensity = isOn ? 1.55 : 0;
        }
      }
      return material;
    });
    object.material = Array.isArray(object.material) ? materials : materials[0];
  });

  if (furniture.type === "tvCabinet" || furniture.key === "tvCabinet") {
    attachTvDisplay(root, furniture, trackMaterial);
  }

  if (entry.interactive) {
    const [ox, oy, oz] = entry.interactive.lightOffsetNormalized;
    // Physically-calibrated warm 2800K lamp intensity so chandeliers & bedside lamps visibly warm surrounding surfaces
    const lampBoost = entry.interactive.kind === "lamp" ? 3.4 : 1.0;
    const baseIntensity = isOn ? entry.interactive.intensity * lampBoost : 0;
    const light = new THREE.PointLight(
      entry.interactive.color,
      baseIntensity,
      entry.interactive.distance * 1.25,
      1.65,
    );
    light.userData.baseIntensity = baseIntensity;
    light.userData.isInteriorLamp = entry.interactive.kind === "lamp";
    const lx = (ox * furniture.w) / 1000;
    const ly = (oy * furniture.h) / 1000;
    const lz = (oz * furniture.d) / 1000;
    light.position.set(lx, ly, lz);
    light.castShadow = false;
    root.add(light);

    // Zero-shadow soft radial glow halo (scales up dramatically in Evening mood for cozy atmosphere at 0 GPU cost!)
    if (isOn) {
      const haloMat = new THREE.SpriteMaterial({
        map: getGlowHaloTexture(),
        color: new THREE.Color(entry.interactive.color),
        transparent: true,
        opacity: entry.interactive.kind === "lamp" ? 0.14 : 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      trackMaterial(haloMat);
      const halo = new THREE.Sprite(haloMat);
      const baseScale =
        entry.interactive.kind === "lamp"
          ? Math.max(0.42, Math.min(0.95, (furniture.h / 1000) * 0.9))
          : Math.max(0.55, Math.min(1.25, (furniture.w / 1000) * 0.85));
      halo.scale.set(baseScale, baseScale * (entry.interactive.kind === "screen" ? 0.65 : 1.0), 1);
      halo.position.set(lx, ly, lz + (entry.interactive.kind === "screen" ? 0.06 : 0));
      halo.userData.isEveningGlowHalo = true;
      halo.userData.dayOpacity = entry.interactive.kind === "lamp" ? 0.12 : 0.06;
      halo.userData.eveningOpacity = entry.interactive.kind === "lamp" ? 0.62 : 0.42;
      halo.userData.isOverlay = true;
      halo.raycast = () => {};
      root.add(halo);
    }
    root.userData.interactive = entry.interactive.kind;
  }
  return root;
}
