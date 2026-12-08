import * as THREE from "three";
import { detectRooms, wallGeometry, type Furniture, type Plan } from "../../../../packages/scene-core/src/index.js";
import { ensureHeroAssets, heroAssetFor } from "../modeling/hero-assets.js";
import { buildExtendedFurniture3D } from "../modeling/extended-furniture.js";
import { woodGrainTexture } from "../modeling/procedural-realism.js";

export type MultiFloorViewMode = "all" | "exploded" | 1 | 2;

export interface MultiFloorLevel {
  level: number;
  name: string;
  elevationMm: number;
  heightMm: number;
  plan: Plan;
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

export interface MultiFloorSpec {
  activeLevel: number;
  defaultViewMode?: MultiFloorViewMode;
  stairwell?: StairwellSpec;
  voidRect?: VoidCutoutSpec;
  levels: MultiFloorLevel[];
}

const MAT_COLORS: Record<string, string> = {
  oak: "#d8b589",
  softOak: "#e3cca9",
  walnut: "#8a6240",
  herring: "#ddc39f",
  marble: "#efede7",
  matteTile: "#dfe4e8",
  tile: "#e7ecef",
  darkWood: "#524339",
  gymRubber: "#3d444e",
  terrace: "#b58b60",
};

const sharedFloorTexCache = new Map<string, THREE.CanvasTexture>();
const sharedAccentTexCache = new Map<string, THREE.CanvasTexture>();

function getProceduralFloorTexture(matName: string): THREE.CanvasTexture {
  const key = matName || "oak";
  const hit = sharedFloorTexCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const base = MAT_COLORS[key] || "#d8b589";
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const isStone = key === "marble" || key === "tile" || key === "matteTile";
  if (key === "terrace") {
    // Outdoor grooved teak decking planks
    const slats = 10;
    const sh = 256 / slats;
    for (let i = 0; i < slats; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,245,230,0.08)" : "rgba(55,34,16,0.10)";
      ctx.fillRect(0, i * sh, 256, sh - 3);
      ctx.fillStyle = "rgba(38, 25, 14, 0.42)";
      ctx.fillRect(0, (i + 1) * sh - 3, 256, 3);
    }
  } else if (isStone) {
    ctx.strokeStyle = "rgba(100, 116, 139, 0.16)";
    ctx.lineWidth = 2;
    for (let p = 0; p <= 256; p += 128) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 22);
    ctx.bezierCurveTo(88, 64, 140, 148, 238, 212);
    ctx.stroke();
  } else {
    const plankH = 32;
    for (let row = 0; row < 8; row++) {
      const y = row * plankH;
      const shade = row % 3 === 0 ? 8 : row % 3 === 1 ? -6 : 2;
      ctx.fillStyle = shade > 0 ? "rgba(255,248,235,0.09)" : "rgba(62,39,20,0.07)";
      ctx.fillRect(0, y, 256, plankH - 1);
      ctx.strokeStyle = "rgba(78, 52, 30, 0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const jointX = ((row * 97) % 200) + 28;
      ctx.beginPath();
      ctx.moveTo(jointX, y);
      ctx.lineTo(jointX, y + plankH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  sharedFloorTexCache.set(key, tex);
  return tex;
}

function getAccentWallTexture(accentKey: string): THREE.CanvasTexture {
  const hit = sharedAccentTexCache.get(accentKey);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  if (accentKey === "walnutSlats") {
    ctx.fillStyle = "#2b1d14";
    ctx.fillRect(0, 0, 256, 256);
    const slats = 16;
    const step = 256 / slats;
    for (let i = 0; i < slats; i++) {
      const x = i * step + 2;
      const sw = step - 4.5;
      const grad = ctx.createLinearGradient(x, 0, x + sw, 0);
      grad.addColorStop(0, "#5c3f2a");
      grad.addColorStop(0.45, "#7d583c");
      grad.addColorStop(1, "#4e3422");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, sw, 256);
    }
  } else if (accentKey === "sinteredStone" || accentKey === "obsidianStone") {
    const dark = accentKey === "obsidianStone";
    ctx.fillStyle = dark ? "#2b2e35" : "#d8d3ca";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = dark ? "rgba(218,198,168,0.16)" : "rgba(128,118,106,0.16)";
    ctx.lineWidth = 1.6;
    for (let v = 0; v < 10; v++) {
      ctx.beginPath();
      ctx.moveTo(v * 26 + 10, 0);
      ctx.bezierCurveTo(v * 24 + 40, 88, v * 25 - 12, 176, v * 26 + 22, 256);
      ctx.stroke();
    }
  } else if (accentKey === "sagePanel") {
    ctx.fillStyle = "#8ea091";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(62, 76, 65, 0.34)";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 16, 100, 224);
    ctx.strokeRect(142, 16, 100, 224);
  } else {
    ctx.fillStyle = "#dfd9ce";
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  sharedAccentTexCache.set(accentKey, tex);
  return tex;
}

interface RectMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

function subtractCutout(rects: RectMm[], cut: RectMm): RectMm[] {
  const out: RectMm[] = [];
  const cx1 = cut.x + cut.w;
  const cy1 = cut.y + cut.h;
  for (const r of rects) {
    const rx1 = r.x + r.w;
    const ry1 = r.y + r.h;
    const ix0 = Math.max(r.x, cut.x);
    const iy0 = Math.max(r.y, cut.y);
    const ix1 = Math.min(rx1, cx1);
    const iy1 = Math.min(ry1, cy1);
    if (ix1 - ix0 <= 20 || iy1 - iy0 <= 20) {
      out.push(r);
      continue;
    }
    if (iy0 - r.y > 20) out.push({ x: r.x, y: r.y, w: r.w, h: iy0 - r.y });
    if (ry1 - iy1 > 20) out.push({ x: r.x, y: iy1, w: r.w, h: ry1 - iy1 });
    if (ix0 - r.x > 20) out.push({ x: r.x, y: iy0, w: ix0 - r.x, h: iy1 - iy0 });
    if (rx1 - ix1 > 20) out.push({ x: ix1, y: iy0, w: rx1 - ix1, h: iy1 - iy0 });
  }
  return out;
}

function makePillSprite(
  text: string,
  bg = "rgba(250, 249, 245, 0.95)",
  fg = "#18181b",
  trackTex?: (t: THREE.Texture) => void,
  trackMat?: (m: THREE.Material) => void,
  borderStroke = "rgba(140, 90, 60, 0.34)",
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  canvas.width = 560;
  canvas.height = 96;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "500 28px 'ActiScapeSans', 'Noto Sans SC', 'PingFang SC', sans-serif";
  const tw = Math.min(480, ctx.measureText(text).width);
  const pillW = tw + 52;
  const pillH = 58;
  const x = (canvas.width - pillW) / 2;
  const y = (canvas.height - pillH) / 2;
  const r = 12;
  ctx.shadowColor = "rgba(24, 24, 27, 0.12)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, r);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = borderStroke;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1, pillW - 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  trackTex?.(tex);
  trackMat?.(mat);
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.28, 0.42, 1);
  sp.renderOrder = 22;
  sp.userData.isRoomLabel = true;
  return sp;
}

export class MultiFloor3DController {
  public readonly group = new THREE.Group();
  private upperWrapper = new THREE.Group();
  public readonly upperFurnitureGroup = new THREE.Group();
  private upperFurnitureById = new Map<string, THREE.Object3D>();
  private upperCutawayWallGroup = new THREE.Group();
  private upperFullInteriorWallGroup = new THREE.Group();
  private guideGroup = new THREE.Group();
  private stairGroup = new THREE.Group();
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTexs: THREE.Texture[] = [];
  private buildToken = 0;
  private onGroundVisibilityChange?: (visible: boolean, mode: MultiFloorViewMode, elevM: number) => void;
  private currentElevM = 3.0;
  public setGroundVisibilityHandler(fn: (visible: boolean, mode: MultiFloorViewMode, elevM: number) => void) {
    this.onGroundVisibilityChange = fn;
  }
  private currentMode: MultiFloorViewMode = "all";
  private currentExplodeY = 0;
  private targetExplodeY = 0;
  private animRaf = 0;
  private barEl?: HTMLElement;
  private onInvalidate?: () => void;
  private onSwitchEditableLevel?: (level: number) => void;
  private onFrameBuilding?: (mode: MultiFloorViewMode) => void;
  private lastSpec?: MultiFloorSpec;

  constructor(
    scene: THREE.Scene,
    opts: {
      onInvalidate: () => void;
      onSwitchEditableLevel: (level: number) => void;
      onFrameBuilding: (mode: MultiFloorViewMode) => void;
    },
  ) {
    this.group.name = "actiscape-multifloor-layer";
    this.group.userData.isMultiFloorOverlay = true;
    this.group.userData.controller = this;
    this.upperFullInteriorWallGroup.visible = false;
    this.upperWrapper.add(
      this.upperCutawayWallGroup,
      this.upperFullInteriorWallGroup,
      this.upperFurnitureGroup,
    );
    this.group.add(this.stairGroup, this.guideGroup, this.upperWrapper);
    scene.add(this.group);
    this.onInvalidate = opts.onInvalidate;
    this.onSwitchEditableLevel = opts.onSwitchEditableLevel;
    this.onFrameBuilding = opts.onFrameBuilding;
    this.mountBar();
  }

  public getUpperFurnitureMap(): Map<string, THREE.Object3D> {
    return this.upperFurnitureById;
  }

  public getUpperPlan(): Plan | undefined {
    const l2 = this.lastSpec?.levels.find((l) => l.level === 2) || this.lastSpec?.levels[1];
    return l2?.plan;
  }

  public getElevationMeters(): number {
    return this.currentElevM;
  }

  private trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    this.ownedGeos.push(g);
    return g;
  };
  private trackMat = <T extends THREE.Material>(m: T): T => {
    this.ownedMats.push(m);
    return m;
  };
  private trackTex = <T extends THREE.Texture>(t: T): T => {
    this.ownedTexs.push(t);
    return t;
  };

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    rough = 0.72,
    metal = 0.06,
    opacity = 1,
    tex?: THREE.Texture,
  ) {
    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: tex ? "#ffffff" : color,
        map: tex || null,
        roughness: rough,
        metalness: metal,
        transparent: opacity < 1,
        opacity,
      }),
    );
    const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opacity > 0.72 && h > 0.08;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildGlassBalustradeSegment(
    parent: THREE.Object3D,
    lenM: number,
    baseY: number,
    cx: number,
    cz: number,
    angleY: number,
    railHeight = 1.08,
  ) {
    if (lenM < 0.18) return;
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    g.rotation.y = angleY;
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#c8ebee",
        roughness: 0.06,
        metalness: 0.14,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const postMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: "#27303c", roughness: 0.3, metalness: 0.8 }),
    );
    const handrailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: woodGrainTexture("#7d583a"),
        roughness: 0.46,
        metalness: 0.06,
      }),
    );

    // Bottom aluminum shoe channel + laminated glass panel + walnut top cap handrail
    const shoe = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(lenM, 0.055, 0.06)), postMat);
    shoe.position.set(0, 0.0275, 0);
    const glass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(Math.max(0.05, lenM - 0.04), railHeight - 0.09, 0.018)), glassMat);
    glass.position.set(0, 0.055 + (railHeight - 0.09) / 2, 0);
    const topCap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(lenM + 0.02, 0.042, 0.068)), handrailMat);
    topCap.position.set(0, railHeight, 0);
    g.add(shoe, glass, topCap);

    const postCount = Math.max(2, Math.round(lenM / 1.25) + 1);
    for (let i = 0; i < postCount; i++) {
      const px = -lenM / 2 + (lenM * i) / Math.max(1, postCount - 1);
      const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.036, railHeight, 0.042)), postMat);
      post.position.set(px, railHeight / 2, 0);
      g.add(post);
    }
    parent.add(g);
  }

  private buildSculptedFurniture2F(item: Furniture): THREE.Group {
    const hero = heroAssetFor(item, (m) => this.trackMat(m));
    if (hero) {
      hero.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
      hero.rotation.y = -((item.rot || 0) * Math.PI) / 180;
      hero.userData.furnitureItem = item;
      return hero;
    }

    const ext = buildExtendedFurniture3D(item, (m) => this.trackMat(m));
    if (ext) {
      ext.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
      ext.rotation.y = -((item.rot || 0) * Math.PI) / 180;
      ext.userData.furnitureItem = item;
      return ext;
    }

    const g = new THREE.Group();
    const w = Math.max(0.24, (item.w || 600) / 1000);
    const d = Math.max(0.24, (item.d || 600) / 1000);
    const h = Math.max(0.05, (item.h || 750) / 1000);
    const baseColor = item.color || "#c9b398";
    const k = String(item.key || item.type || "").toLowerCase();

    if (k.includes("curtain") || k.includes("sheer")) {
      const fabric = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: k.includes("sheer") ? "#f8f6f0" : baseColor,
          roughness: 0.88,
          transparent: k.includes("sheer"),
          opacity: k.includes("sheer") ? 0.52 : 0.96,
        }),
      );
      const folds = Math.max(6, Math.round(w / 0.14));
      const fw = w / folds;
      for (let i = 0; i < folds; i++) {
        const fx = -w / 2 + fw * (i + 0.5);
        const pleat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(fw * 0.82, h, Math.min(0.12, d))), fabric);
        pleat.position.set(fx, h / 2, (i % 2 === 0 ? 1 : -1) * 0.012);
        g.add(pleat);
      }
    } else if (k.includes("rug") || k.includes("carpet")) {
      this.addBox(g, w, 0.014, d, 0, 0.007, 0, baseColor, 0.92, 0);
      this.addBox(g, w * 0.88, 0.016, d * 0.88, 0, 0.009, 0, "#ede6da", 0.94, 0);
    } else if (k.includes("bed") || k.includes("daybed")) {
      this.addBox(g, w, h * 0.42, d, 0, h * 0.21, 0, "#7b5e43", 0.66, 0.04);
      this.addBox(g, w * 0.96, h * 0.26, d * 0.94, 0, h * 0.54, 0.02, "#f8f5ef", 0.88, 0);
      this.addBox(g, w * 0.96, h * 0.14, d * 0.64, 0, h * 0.68, d * 0.14, baseColor, 0.85, 0);
      this.addBox(g, w, h * 1.15, 0.09, 0, h * 0.58, -d * 0.46, "#6a4e37", 0.62, 0.05);
      this.addBox(g, w * 0.36, 0.12, 0.36, -w * 0.22, h * 0.72, -d * 0.28, "#ffffff", 0.9, 0);
      this.addBox(g, w * 0.36, 0.12, 0.36, w * 0.22, h * 0.72, -d * 0.28, "#ffffff", 0.9, 0);
    } else if (k.includes("sofa") || k.includes("loveseat") || k.includes("chair") || k.includes("lounge")) {
      g.userData.isChairSlide = k.includes("chair");
      this.addBox(g, w, h * 0.42, d, 0, h * 0.21, 0, baseColor, 0.84, 0.02);
      this.addBox(g, w, h * 0.48, d * 0.24, 0, h * 0.64, -d * 0.38, baseColor, 0.84, 0.02);
      if (w > 0.72) {
        this.addBox(g, 0.14, h * 0.32, d * 0.92, -w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
        this.addBox(g, 0.14, h * 0.32, d * 0.92, w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
      }
    } else if (k.includes("desk") || k.includes("table")) {
      const woodTex = woodGrainTexture(baseColor);
      this.addBox(g, w, 0.046, d, 0, h - 0.023, 0, "#ffffff", 0.48, 0.06, 1, woodTex);
      const lx = w * 0.42;
      const lz = d * 0.38;
      for (const sx of [-lx, lx]) {
        for (const sz of [-lz, lz]) {
          this.addBox(g, 0.045, h - 0.046, 0.045, sx, (h - 0.046) / 2, sz, "#2d343d", 0.4, 0.62);
        }
      }
    } else if (k.includes("plant") || k.includes("tree") || k.includes("shrub")) {
      const pot = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.22, h * 0.32, 16)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#dfd8cc", roughness: 0.72 })),
      );
      pot.position.y = h * 0.16;
      g.add(pot);
      const crown = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(Math.min(w, d) * 0.46, 16, 12)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#3d7a52", roughness: 0.8 })),
      );
      crown.position.y = h * 0.66;
      g.add(crown);
    } else if (k.includes("outdoorset") || k.includes("parasol")) {
      // Outdoor teak lounge table + umbrella
      const teak = woodGrainTexture("#a97d52");
      this.addBox(g, w * 0.58, 0.04, d * 0.58, 0, 0.72, 0, "#ffffff", 0.5, 0.04, 1, teak);
      const pole = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.024, 0.028, h, 12)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#334155", metalness: 0.65, roughness: 0.35 })),
      );
      pole.position.y = h / 2;
      g.add(pole);
      if (k.includes("parasol") || h > 1.8) {
        const canopy = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(Math.max(1.1, w * 0.48), 0.38, 8)),
          this.trackMat(new THREE.MeshStandardMaterial({ color: "#f6f1e7", roughness: 0.85, side: THREE.DoubleSide })),
        );
        canopy.position.y = h - 0.18;
        g.add(canopy);
      }
    } else {
      this.addBox(g, w, h, d, 0, h / 2, 0, baseColor, 0.62, 0.08);
    }

    g.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
    g.rotation.y = -((item.rot || 0) * Math.PI) / 180;
    g.userData.furnitureItem = item;
    return g;
  }

  private buildStaircaseGroup(stair: StairwellSpec, floorHeightM: number): THREE.Group {
    const g = new THREE.Group();
    g.name = "actiscape-architectural-staircase";
    const cx = stair.x / 1000;
    const cz = stair.y / 1000;
    const sw = Math.max(2.2, stair.w / 1000);
    const sd = Math.max(1.2, stair.d / 1000);
    const flightW = Math.min(1.25, sd * 0.68);
    const steps = 15;
    const rise = floorHeightM / steps;
    const run = (sw - 0.35) / steps;
    const startX = cx + sw / 2 - 0.2;
    const zMid = cz;

    const diagLen = Math.hypot(sw - 0.35, floorHeightM);
    const pitch = Math.atan2(floorHeightM, sw - 0.35);
    const beamMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#27303c", roughness: 0.35, metalness: 0.72 }));
    for (const dz of [-flightW * 0.36, flightW * 0.36]) {
      const beam = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(diagLen, 0.14, 0.05)), beamMat);
      beam.position.set(cx, floorHeightM * 0.48, zMid + dz);
      beam.rotation.z = -pitch;
      beam.castShadow = true;
      g.add(beam);
    }

    const treadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: woodGrainTexture("#a97c50"),
        roughness: 0.48,
        metalness: 0.05,
      }),
    );
    for (let i = 0; i < steps; i++) {
      const tread = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(run * 1.12, 0.048, flightW)), treadMat);
      tread.position.set(startX - (i + 0.5) * run, (i + 1) * rise - 0.024, zMid);
      tread.castShadow = true;
      tread.receiveShadow = true;
      g.add(tread);
    }

    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#c8ecec",
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.34,
      }),
    );
    const railMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.28, metalness: 0.82 }));
    for (const side of [-1, 1]) {
      const zRail = zMid + side * (flightW * 0.52);
      const glass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(diagLen, 0.92, 0.022)), glassMat);
      glass.position.set(cx, floorHeightM * 0.5 + 0.46, zRail);
      glass.rotation.z = -pitch;
      g.add(glass);

      const topBar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(diagLen, 0.042, 0.048)), railMat);
      topBar.position.set(cx, floorHeightM * 0.5 + 0.93, zRail);
      topBar.rotation.z = -pitch;
      g.add(topBar);
    }

    return g;
  }

  private buildUpperStairRimGroup(stair: StairwellSpec, floorHeightM: number): THREE.Group {
    const g = new THREE.Group();
    const cx = stair.x / 1000;
    const cz = stair.y / 1000;
    const sw = stair.w / 1000;
    const sd = stair.d / 1000;
    this.buildGlassBalustradeSegment(g, sw + 0.08, floorHeightM, cx, cz - sd / 2, 0, 1.04);
    this.buildGlassBalustradeSegment(g, sd, floorHeightM, cx + sw / 2, cz, Math.PI / 2, 1.04);
    return g;
  }

  private mountBar() {
    const existing = document.getElementById("multifloor-bar");
    if (existing) {
      this.barEl = existing;
      return;
    }
    const bar = document.createElement("div");
    bar.id = "multifloor-bar";
    bar.className = "multifloor-bar";
    bar.hidden = true;
    bar.innerHTML = `
      <span class="mf-tag">立体楼层</span>
      <button type="button" data-mf="all" class="active">整栋立体</button>
      <button type="button" data-mf="exploded">爆炸分层</button>
      <button type="button" data-mf="1">1F 首层</button>
      <button type="button" data-mf="2">2F 二层</button>
    `;
    document.body.appendChild(bar);
    bar.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-mf]");
      if (!btn) return;
      const v3d = document.querySelector<HTMLButtonElement>('[data-view="3d"]');
      if (v3d && !v3d.classList.contains("active")) {
        v3d.click();
      }
      const raw = btn.dataset.mf;
      if (raw === "all" || raw === "exploded") {
        this.setViewMode(raw);
      } else if (raw === "1" || raw === "2") {
        this.setViewMode(Number(raw) as 1 | 2);
      }
    });
    this.barEl = bar;
  }

  public getViewMode(): MultiFloorViewMode {
    return this.currentMode;
  }

  private _saved2FCapState?: { upperVis: boolean; stairVis: boolean; guideVis: boolean; posY: number };

  public set2FInteriorCaptureMode(on: boolean): { baseY: number; upperPlan: Plan } | null {
    if (!this.lastSpec || this.lastSpec.levels.length < 2) return null;
    const level2 = this.lastSpec.levels.find((l) => l.level === 2) || this.lastSpec.levels[1];
    if (!level2?.plan) return null;
    if (on) {
      this._saved2FCapState = {
        upperVis: this.upperWrapper.visible,
        stairVis: this.stairGroup.visible,
        guideVis: this.guideGroup.visible,
        posY: this.upperWrapper.position.y,
      };
      this.upperWrapper.visible = true;
      this.upperWrapper.position.y = 0;
      this.stairGroup.visible = true;
      this.guideGroup.visible = false;
      this.upperCutawayWallGroup.visible = false;
      this.upperFullInteriorWallGroup.visible = true;
      this.upperWrapper.traverse((obj) => {
        if (obj.userData?.is2FCeiling) {
          obj.visible = true;
        } else if ((obj as any).isSprite) {
          obj.visible = false;
        }
      });
      return { baseY: this.currentElevM, upperPlan: level2.plan };
    } else {
      this.upperCutawayWallGroup.visible = true;
      this.upperFullInteriorWallGroup.visible = false;
      this.upperWrapper.traverse((obj) => {
        if (obj.userData?.is2FCeiling) {
          obj.visible = false;
        } else if ((obj as any).isSprite) {
          obj.visible = true;
        }
      });
      if (this._saved2FCapState) {
        this.upperWrapper.visible = this._saved2FCapState.upperVis;
        this.stairGroup.visible = this._saved2FCapState.stairVis;
        this.guideGroup.visible = this._saved2FCapState.guideVis;
        this.upperWrapper.position.y = this._saved2FCapState.posY;
        this._saved2FCapState = undefined;
      }
      return null;
    }
  }

  /** Toggle full-height 2F interior walls during 2F first-person follow patrol */
  public setFullInteriorWalls(on: boolean) {
    this.upperCutawayWallGroup.visible = !on;
    this.upperFullInteriorWallGroup.visible = on;
    this.upperWrapper.traverse((obj) => {
      if (obj.userData?.is2FCeiling) obj.visible = on;
    });
    this.onInvalidate?.();
  }

  public setRoomLabelsVisible(on: boolean) {
    this.upperWrapper.traverse((obj) => {
      if (obj.userData?.is2FRoomLabel) obj.visible = on;
    });
    this.onInvalidate?.();
  }

  public isActiveMultiFloor(): boolean {
    return Boolean(this.lastSpec && this.lastSpec.levels.length >= 2);
  }

  private disposeOwned() {
    for (const g of this.ownedGeos) {
      if (!g.userData?.shared) g.dispose();
    }
    for (const m of this.ownedMats) {
      m.dispose();
    }
    for (const t of this.ownedTexs) {
      t.dispose();
    }
    this.ownedGeos = [];
    this.ownedMats = [];
    this.ownedTexs = [];
  }

  public clear() {
    this.buildToken++;
    if (this.animRaf) {
      cancelAnimationFrame(this.animRaf);
      this.animRaf = 0;
    }
    this.upperFurnitureById.clear();
    this.upperFurnitureGroup.clear();
    this.upperCutawayWallGroup.clear();
    this.upperFullInteriorWallGroup.clear();
    this.upperWrapper.clear();
    this.upperCutawayWallGroup.visible = true;
    this.upperFullInteriorWallGroup.visible = false;
    this.upperWrapper.add(
      this.upperCutawayWallGroup,
      this.upperFullInteriorWallGroup,
      this.upperFurnitureGroup,
    );
    this.guideGroup.clear();
    this.stairGroup.clear();
    this.disposeOwned();
    this.upperWrapper.position.y = 0;
    this.onGroundVisibilityChange?.(true, "all", this.currentElevM);
    (window as any).__actiscapeHarmonyDevices?.setFloorViewMode?.("all", this.currentElevM);
    (window as any).__actiscapeXauOverlay?.setFloorViewMode?.("all", this.currentElevM);
    this.currentExplodeY = 0;
    this.targetExplodeY = this.currentMode === "exploded" ? 2.55 : this.currentMode === 2 ? -this.currentElevM : 0;
    this.lastSpec = undefined;
    if (this.barEl) this.barEl.hidden = true;
  }

  public syncFromPlan(plan: Plan) {
    const mf = (plan.source as any)?.multiFloor as MultiFloorSpec | undefined;
    if (!mf || !Array.isArray(mf.levels) || mf.levels.length < 2) {
      this.clear();
      return;
    }
    const prevMode = this.lastSpec ? this.currentMode : mf.defaultViewMode || "all";
    this.clear();
    const token = ++this.buildToken;
    this.lastSpec = mf;
    const activeLevel = Number(mf.activeLevel || 1);
    const level1 = mf.levels.find((l) => l.level === 1) || mf.levels[0];
    const level2 = mf.levels.find((l) => l.level === 2) || mf.levels[1];
    const elevM = (level2.elevationMm || 3200) / 1000;
    this.currentElevM = elevM;

    if (mf.stairwell) {
      this.stairGroup.add(this.buildStaircaseGroup(mf.stairwell, elevM));
      this.upperWrapper.add(this.buildUpperStairRimGroup(mf.stairwell, elevM));
    }

    const secondaryLevel = activeLevel === 1 ? level2 : level1;
    const secondaryPlan = secondaryLevel.plan;
    const secBaseY = activeLevel === 1 ? elevM : 0;
    this.buildSecondaryFloor(secondaryPlan, secBaseY, mf.stairwell, mf.voidRect, secondaryLevel.level, token);

    const geo1 = wallGeometry(level1.plan);
    const b = geo1.bounds;
    const corners: Array<[number, number]> = [
      [b.x / 1000, b.y / 1000],
      [(b.x + b.w) / 1000, b.y / 1000],
      [b.x / 1000, (b.y + b.h) / 1000],
      [(b.x + b.w) / 1000, (b.y + b.h) / 1000],
    ];
    for (const [cx, cz] of corners) {
      const pts = [new THREE.Vector3(cx, 0, cz), new THREE.Vector3(cx, elevM + 4.55, cz)];
      const lg = this.trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
      const lm = this.trackMat(
        new THREE.LineDashedMaterial({
          color: "#8c5a3c",
          dashSize: 0.18,
          gapSize: 0.14,
          transparent: true,
          opacity: 0.55,
        }),
      );
      const line = new THREE.Line(lg, lm);
      line.computeLineDistances();
      this.guideGroup.add(line);
    }
    const tag1 = makePillSprite(`首层 ±0.00m  ${level1.name}`, "rgba(250, 249, 245, 0.96)", "#18181b", this.trackTex, this.trackMat, "rgba(140, 90, 60, 0.42)");
    tag1.position.set(b.x / 1000 - 1.35, 1.15, b.y / 1000 - 0.55);
    tag1.scale.set(3.1, 0.52, 1);
    const tag2 = makePillSprite(`二层 +${elevM.toFixed(1)}m  ${level2.name}`, "rgba(250, 249, 245, 0.96)", "#18181b", this.trackTex, this.trackMat, "rgba(24, 24, 27, 0.28)");
    tag2.position.set(b.x / 1000 - 1.35, elevM + 5.65, b.y / 1000 - 0.55);
    tag2.scale.set(3.1, 0.52, 1);
    this.guideGroup.add(tag1, tag2);

    if (this.barEl) {
      this.barEl.hidden = false;
    }

    if (activeLevel === 2 && (prevMode === "all" || prevMode === "exploded")) {
      this.applyModeVisuals(2, false);
    } else {
      this.applyModeVisuals(prevMode, false);
    }
  }

  private populateSecondaryFurniture(plan: Plan, baseY: number) {
    this.upperFurnitureById.clear();
    this.upperFurnitureGroup.clear();
    for (const f of plan.furniture) {
      const fg = this.buildSculptedFurniture2F(f);
      fg.position.y += baseY;
      this.upperFurnitureGroup.add(fg);
      if (f.id) this.upperFurnitureById.set(f.id, fg);
    }
  }

  private buildSecondaryFloor(
    plan: Plan,
    baseY: number,
    stair: StairwellSpec | undefined,
    voidRect: VoidCutoutSpec | undefined,
    levelNum: number,
    token: number,
  ) {
    const geo = wallGeometry(plan);
    const rooms = detectRooms(plan, geo);
    const b = geo.bounds;
    const minX = b.x / 1000;
    const maxX = (b.x + b.w) / 1000;
    const minZ = b.y / 1000;
    const maxZ = (b.y + b.h) / 1000;
    const slabH = 0.16;

    // 1. Build non-box architectural floor slab strictly from room polygons (minus stairwell & double-height voidRect!)
    let slabRects: RectMm[] = [];
    if (rooms.regions.length > 0) {
      for (const rm of rooms.regions) {
        const rName = rm.labels[0]?.name || "";
        if (/挑空|吹拔/.test(rName)) continue;
        for (const rc of rm.rects) {
          slabRects.push({ x: rc.x - 90, y: rc.y - 90, w: rc.w + 180, h: rc.h + 180 });
        }
      }
    } else {
      slabRects.push({ x: b.x - 100, y: b.y - 100, w: b.w + 200, h: b.h + 200 });
    }
    if (stair && levelNum === 2) {
      slabRects = subtractCutout(slabRects, {
        x: stair.x - stair.w / 2,
        y: stair.y - stair.d / 2,
        w: stair.w,
        h: stair.d,
      });
    }
    if (voidRect && levelNum === 2) {
      slabRects = subtractCutout(slabRects, {
        x: voidRect.x,
        y: voidRect.y,
        w: voidRect.w,
        h: voidRect.d,
      });
      // Glass overlook balustrade around double-height living void!
      const vx0 = voidRect.x / 1000;
      const vz0 = voidRect.y / 1000;
      const vw = voidRect.w / 1000;
      const vd = voidRect.d / 1000;
      this.buildGlassBalustradeSegment(this.upperWrapper, vw, baseY, vx0 + vw / 2, vz0, 0, 1.06);
      this.buildGlassBalustradeSegment(this.upperWrapper, vw, baseY, vx0 + vw / 2, vz0 + vd, 0, 1.06);
      this.buildGlassBalustradeSegment(this.upperWrapper, vd, baseY, vx0, vz0 + vd / 2, Math.PI / 2, 1.06);
      this.buildGlassBalustradeSegment(this.upperWrapper, vd, baseY, vx0 + vw, vz0 + vd / 2, Math.PI / 2, 1.06);
    }

    for (const sr of slabRects) {
      if (sr.w < 80 || sr.h < 80) continue;
      this.addBox(
        this.upperWrapper,
        sr.w / 1000,
        slabH,
        sr.h / 1000,
        (sr.x + sr.w / 2) / 1000,
        baseY - slabH / 2,
        (sr.y + sr.h / 2) / 1000,
        "#e6dfd3",
        0.74,
        0.04,
      );
    }

    // 2. Room finish flooring + outdoor terrace decking + 2F ceilings (excluding open-air terraces!)
    const placedLabelPositions: Array<[number, number]> = [];
    const fullH = (plan.height || 2900) / 1000;
    const ceilMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#faf8f4", roughness: 0.92, metalness: 0 }));

    for (const room of rooms.regions) {
      const lbl = room.labels[0];
      const roomName = lbl?.name || "";
      if (/挑空|吹拔/.test(roomName)) continue;
      const isTerrace = /露台|阳台|退台|花园/.test(roomName) || lbl?.mat === "terrace";
      const matKey = isTerrace ? "terrace" : lbl?.mat || "oak";
      const baseTex = getProceduralFloorTexture(matKey);

      for (const rect of room.rects) {
        let floorParts: RectMm[] = [rect];
        if (stair && levelNum === 2) {
          floorParts = subtractCutout(floorParts, {
            x: stair.x - stair.w / 2,
            y: stair.y - stair.d / 2,
            w: stair.w,
            h: stair.d,
          });
        }
        if (voidRect && levelNum === 2) {
          floorParts = subtractCutout(floorParts, {
            x: voidRect.x,
            y: voidRect.y,
            w: voidRect.w,
            h: voidRect.d,
          });
        }
        for (const fp of floorParts) {
          const rw = fp.w / 1000;
          const rd = fp.h / 1000;
          if (rw < 0.08 || rd < 0.08) continue;
          const clonedTex = this.trackTex(baseTex.clone());
          clonedTex.needsUpdate = true;
          clonedTex.repeat.set(Math.max(1, rw / 1.8), Math.max(1, rd / 1.8));
          this.addBox(
            this.upperWrapper,
            rw,
            0.024,
            rd,
            (fp.x + fp.w / 2) / 1000,
            baseY + 0.012,
            (fp.y + fp.h / 2) / 1000,
            MAT_COLORS[matKey] || "#d8b589",
            matKey === "marble" ? 0.34 : isTerrace ? 0.68 : 0.56,
            0.04,
            1,
            clonedTex,
          );
          if (!isTerrace) {
            const ceilTile = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(rw + 0.08, 0.05, rd + 0.08)), ceilMat);
            ceilTile.position.set((fp.x + fp.w / 2) / 1000, baseY + fullH + 0.025, (fp.y + fp.h / 2) / 1000);
            ceilTile.visible = false;
            ceilTile.userData = { is2FCeiling: true };
            this.upperWrapper.add(ceilTile);
          }
        }
      }

      if (roomName) {
        const rectsAreaMm2 = Array.isArray(room.rects) && room.rects.length
          ? room.rects.reduce((s: number, r: any) => s + Math.max(0, r.w || 0) * Math.max(0, r.h || 0), 0)
          : room.bb.w * room.bb.h;
        const area = Math.round((Math.max(2_500_000, rectsAreaMm2) / 1_000_000) * 10) / 10;
        let lx = (room.bb.x + room.bb.w / 2) / 1000;
        let lz = (room.bb.y + room.bb.h / 2) / 1000;
        let ly = baseY + 1.48;
        for (const [px, pz] of placedLabelPositions) {
          if (Math.hypot(lx - px, lz - pz) < 2.2) {
            lz -= 0.72;
            ly += 0.34;
          }
        }
        placedLabelPositions.push([lx, lz]);
        const sp = makePillSprite(
          `${roomName}  ${area} m²`,
          "rgba(250, 249, 245, 0.95)",
          "#18181b",
          this.trackTex,
          this.trackMat,
          isTerrace ? "rgba(140, 90, 60, 0.48)" : "rgba(24, 24, 27, 0.20)",
        );
        sp.position.set(lx, ly, lz);
        sp.userData = { ...(sp.userData || {}), is2FRoomLabel: true };
        this.upperWrapper.add(sp);
      }
    }

    // 3. Architectural 2F walls with real 3D glass windows, hinged doors (isDoorPivot), feature wall accents, baseboards & glass terrace balustrades
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const frameDarkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#32373e", roughness: 0.34, metalness: 0.55 }));
    const doorCasingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#6d5642", roughness: 0.54, metalness: 0.05 }));
    const doorLeafMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: "#ffffff", map: woodGrainTexture("#b29170"), roughness: 0.5 }),
    );
    const brassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#c2a36b", roughness: 0.28, metalness: 0.84 }));
    const winGlassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#cde6f5",
        roughness: 0.06,
        metalness: 0.16,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const capMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.48 }));
    const baseboardMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#a5896b", roughness: 0.58, metalness: 0.05 }));

    const roomOnSide = (seg: (typeof geo.active)[number], side: number) => {
      const px = (seg.a.x + seg.b.x) / 2 + seg.n.x * side * (seg.ht + 35);
      const py = (seg.a.y + seg.b.y) / 2 + seg.n.y * side * (seg.ht + 35);
      return rooms.regions.find((r: any) =>
        r.rects.some((rc: any) => px >= rc.x && px <= rc.x + rc.w && py >= rc.y && py <= rc.y + rc.h),
      )?.labels[0];
    };

    for (const seg of geo.active) {
      const wObj = seg.w as any;
      const lenM = seg.len / 1000;
      const thickM = Math.max(0.12, (seg.ht * 2) / 1000);
      const midX = (seg.a.x + seg.b.x) / 2000;
      const midZ = (seg.a.y + seg.b.y) / 2000;
      const angle = -Math.atan2(seg.u.y, seg.u.x);

      // Glass balustrade wall for sky terraces & overlooks
      if (wObj.balustrade || (typeof wObj.h === "number" && wObj.h <= 1250)) {
        this.buildGlassBalustradeSegment(this.upperWrapper, lenM, baseY, midX, midZ, angle, (wObj.h || 1080) / 1000);
        continue;
      }

      const rPos = roomOnSide(seg, 1);
      const rNeg = roomOnSide(seg, -1);
      const isNorthBack = midZ < minZ + spanZ * 0.14;
      const isWestBack = midX < minX + spanX * 0.14;
      const isSouthOrEastOuter = midZ > maxZ - spanZ * 0.14 || midX > maxX - spanX * 0.14;
      const cutH = isSouthOrEastOuter ? 0.86 : isNorthBack || isWestBack ? fullH * 0.88 : 1.32;

      const accentKey = String(wObj.accent || "");
      let wallMat: THREE.Material;
      if (accentKey) {
        const baseAcc = getAccentWallTexture(accentKey);
        const accTex = this.trackTex(baseAcc.clone());
        accTex.needsUpdate = true;
        accTex.repeat.set(Math.max(1, lenM / (accentKey === "walnutSlats" ? 0.9 : 1.6)), Math.max(1, fullH / 2.6));
        wallMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: "#ffffff",
            map: accTex,
            roughness: accentKey === "sinteredStone" || accentKey === "obsidianStone" ? 0.34 : 0.52,
            metalness: 0.04,
          }),
        );
      } else {
        wallMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: wObj.color || "#f4f0e8",
            roughness: 0.86,
            metalness: 0.02,
          }),
        );
      }

      const holes = (plan.openings || [])
        .filter((o) => o.wall === seg.w.id)
        .sort((a, b) => a.pos - b.pos);

      const buildWallModeGroup = (targetParent: THREE.Group, wallTopM: number, includeCap: boolean, registerDoorPivot: boolean) => {
        const wg = new THREE.Group();
        wg.position.set(seg.a.x / 1000, baseY, seg.a.y / 1000);
        wg.rotation.y = angle;
        targetParent.add(wg);

        const addSegBox = (aMm: number, bMm: number, botM: number, topM: number, m: THREE.Material, zOff = 0, dM = thickM) => {
          const span = (bMm - aMm) / 1000;
          const h = topM - botM;
          if (span <= 0.06 || h <= 0.05) return;
          const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(span, h, dM)), m);
          mesh.position.set((aMm + bMm) / 2000, botM + h / 2, zOff);
          mesh.castShadow = h > 0.45;
          mesh.receiveShadow = true;
          wg.add(mesh);
        };

        let cursorMm = -seg.extA;
        for (const o of holes) {
          const lo = o.pos - o.width / 2;
          const hi = o.pos + o.width / 2;
          const sillM = Math.min(wallTopM, (o.sill || 0) / 1000);
          const headM = Math.min(wallTopM, (o.head || 2100) / 1000);
          addSegBox(cursorMm, lo, 0, wallTopM, wallMat);
          if (sillM > 0.05) addSegBox(lo, hi, 0, sillM, wallMat);
          if (wallTopM > headM + 0.05) addSegBox(lo, hi, headM, wallTopM, wallMat);
          if (includeCap && cursorMm < lo - 60) {
            addSegBox(cursorMm, lo, wallTopM, wallTopM + 0.026, capMat, 0, thickM + 0.014);
          }

          const spanM = o.width / 1000;
          const isWin = o.sill > 0 || /window|bay|glass/i.test(o.type);
          const opTopM = Math.max(sillM + 0.18, Math.min(includeCap ? Math.max(wallTopM + 0.35, 1.55) : fullH, (o.head || 2100) / 1000));

          if (isWin && opTopM > sillM + 0.12) {
            const winH = opTopM - sillM;
            const cx = o.pos / 1000;
            addSegBox(lo, hi, sillM, sillM + 0.032, frameDarkMat, 0, thickM * 0.72);
            addSegBox(lo, hi, opTopM - 0.032, opTopM, frameDarkMat, 0, thickM * 0.72);
            addSegBox(lo, lo + 32, sillM, opTopM, frameDarkMat, 0, thickM * 0.72);
            addSegBox(hi - 32, hi, sillM, opTopM, frameDarkMat, 0, thickM * 0.72);
            const pane = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(Math.max(0.1, spanM - 0.05), Math.max(0.1, winH - 0.05), 0.016)), winGlassMat);
            pane.position.set(cx, sillM + winH / 2, 0);
            wg.add(pane);
            if (spanM >= 1.2) {
              addSegBox(o.pos - 14, o.pos + 14, sillM + 0.03, opTopM - 0.03, frameDarkMat, 0, thickM * 0.65);
            }
          } else if (["door", "double", "unequal"].includes(o.type)) {
            const doorH = includeCap ? Math.min(1.65, (o.head || 2100) / 1000) : (o.head || 2100) / 1000;
            addSegBox(lo - 35, lo + 20, 0, doorH, doorCasingMat, 0, thickM + 0.022);
            addSegBox(hi - 20, hi + 35, 0, doorH, doorCasingMat, 0, thickM + 0.022);
            if (!includeCap) {
              addSegBox(lo - 35, hi + 35, doorH - 0.04, doorH + 0.015, doorCasingMat, 0, thickM + 0.022);
            }
            const right = Boolean(o.hinge);
            const pivot = new THREE.Group();
            pivot.position.set((right ? hi : lo) / 1000, 0, 0);
            const openAngle = ((right ? 1 : -1) * (o.side || 1) * Math.PI) / 2;
            const targetAngle = o.open ? openAngle : 0;
            pivot.rotation.y = targetAngle;
            if (registerDoorPivot) {
              pivot.userData = {
                isDoorPivot: true,
                floor: 2,
                openingId: o.id,
                closedRotY: 0,
                openRotY: openAngle,
                baseTargetY: targetAngle,
                doorCenterX: (seg.a.x + seg.u.x * o.pos) / 1000,
                doorCenterZ: (seg.a.y + seg.u.y * o.pos) / 1000,
              };
            }
            const leafMesh = new THREE.Mesh(
              this.trackGeo(new THREE.BoxGeometry(Math.max(0.1, spanM - 0.03), doorH - 0.03, 0.042)),
              doorLeafMat,
            );
            leafMesh.position.set(((right ? -1 : 1) * spanM) / 2, doorH / 2 + 0.01, 0);
            leafMesh.castShadow = true;
            pivot.add(leafMesh);
            const handleMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.022, 0.13, 0.075)), brassMat);
            handleMesh.position.set((right ? -1 : 1) * (spanM - 0.09), Math.min(1.0, doorH * 0.56), 0);
            pivot.add(handleMesh);
            wg.add(pivot);
          } else if (["sliding", "pocket"].includes(o.type)) {
            const doorH = includeCap ? Math.min(1.65, (o.head || 2100) / 1000) : (o.head || 2100) / 1000;
            const halfSpan = spanM / 2;
            for (let s = 0; s < 2; s++) {
              const sx = lo / 1000 + halfSpan * (s + 0.5) + (o.open && s === 0 ? halfSpan * 0.82 : 0);
              const sPane = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(halfSpan - 0.01, doorH - 0.04, 0.024)), winGlassMat);
              sPane.position.set(sx, doorH / 2, (s === 0 ? -1 : 1) * 0.02);
              wg.add(sPane);
            }
          }
          cursorMm = hi;
        }
        addSegBox(cursorMm, seg.len + seg.extB, 0, wallTopM, wallMat);
        if (includeCap && cursorMm < seg.len + seg.extB - 60) {
          addSegBox(cursorMm, seg.len + seg.extB, wallTopM, wallTopM + 0.026, capMat, 0, thickM + 0.014);
        }

        // 80mm interior baseboards along indoor sides
        for (const [side, rLbl] of [[1, rPos], [-1, rNeg]] as const) {
          if (!rLbl || /露台|阳台|挑空/.test(rLbl.name || "")) continue;
          let bStart = 0;
          for (const o of [...holes.filter((h) => (h.sill || 0) === 0), { pos: seg.len, width: 0 } as any]) {
            const bEnd = o.pos - o.width / 2;
            if (bEnd - bStart > 80) {
              addSegBox(bStart, bEnd, 0, 0.08, baseboardMat, side * (thickM / 2 + 0.008), 0.014);
            }
            bStart = o.pos + o.width / 2;
          }
        }
      };

      buildWallModeGroup(this.upperCutawayWallGroup, cutH, cutH < fullH * 0.94, true);
      buildWallModeGroup(this.upperFullInteriorWallGroup, fullH, false, false);
    }

    this.populateSecondaryFurniture(plan, baseY);
    const keys = Array.from(new Set(plan.furniture.map((f) => f.key).filter(Boolean)));
    const heroIds = Array.from(
      new Set(
        plan.furniture
          .map((f) => (typeof f.opt?.heroId === "string" ? f.opt.heroId : ""))
          .filter(Boolean),
      ),
    );
    if (keys.length) {
      void ensureHeroAssets(keys, heroIds)
        .then((loadedAnyNew) => {
          if (token !== this.buildToken) return;
          if (loadedAnyNew) {
            this.populateSecondaryFurniture(plan, baseY);
            this.onInvalidate?.();
          }
        })
        .catch(() => {});
    }
  }

  public setViewMode(mode: MultiFloorViewMode) {
    if (!this.lastSpec) return;
    this.applyModeVisuals(mode, true);
  }

  private applyModeVisuals(mode: MultiFloorViewMode, triggerFrame: boolean) {
    (window as any).__actiscapeMultiFloor3D = this;
    this.currentMode = mode;
    document.querySelectorAll<HTMLButtonElement>("#multifloor-bar button").forEach((b) => {
      const val = b.dataset.mf || b.dataset.mfmode || b.dataset.mfMode;
      if (val) {
        const isAct = val === String(mode);
        b.classList.toggle("active", isAct);
        b.setAttribute("aria-pressed", isAct ? "true" : "false");
      }
    });
    const showUpper = mode === "all" || mode === "exploded" || mode === 2;
    const showStair = mode === "all" || mode === "exploded";
    const showGround = mode !== 2;
    this.upperWrapper.visible = showUpper;
    this.stairGroup.visible = showStair;
    this.onGroundVisibilityChange?.(showGround, mode, this.currentElevM);
    (window as any).__actiscapeHarmonyDevices?.setFloorViewMode?.(mode, this.currentElevM);
    (window as any).__actiscapeXauOverlay?.setFloorViewMode?.(mode, this.currentElevM);
    window.dispatchEvent(new CustomEvent("actiscape:floor-mode", { detail: { mode, elevM: this.currentElevM } }));
    this.guideGroup.visible = mode === "exploded";
    this.targetExplodeY = mode === "exploded" ? 4.55 : mode === 2 ? -this.currentElevM : 0;
    if (mode !== "exploded") {
      if (this.animRaf) {
        cancelAnimationFrame(this.animRaf);
        this.animRaf = 0;
      }
      this.currentExplodeY = this.targetExplodeY;
      this.upperWrapper.position.y = this.currentExplodeY;
    } else {
      this.animateExplode();
    }
    if (triggerFrame) {
      this.onFrameBuilding?.(mode);
    }
    this.onInvalidate?.();
  }

  private animateExplode() {
    if (this.animRaf) cancelAnimationFrame(this.animRaf);
    const step = () => {
      const diff = this.targetExplodeY - this.currentExplodeY;
      if (Math.abs(diff) < 0.012) {
        this.currentExplodeY = this.targetExplodeY;
        this.upperWrapper.position.y = this.currentExplodeY;
        this.animRaf = 0;
        this.onInvalidate?.();
        return;
      }
      this.currentExplodeY += diff * 0.22;
      this.upperWrapper.position.y = this.currentExplodeY;
      this.onInvalidate?.();
      this.animRaf = requestAnimationFrame(step);
    };
    this.animRaf = requestAnimationFrame(step);
  }
}
