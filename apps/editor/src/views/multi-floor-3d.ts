import * as THREE from "three";
import { detectRooms, wallGeometry, type Furniture, type Plan } from "../../../../packages/scene-core/src/index.js";
import { ensureHeroAssets, heroAssetFor } from "../modeling/hero-assets.js";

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

export interface MultiFloorSpec {
  activeLevel: number;
  defaultViewMode?: MultiFloorViewMode;
  stairwell?: StairwellSpec;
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
};

const sharedFloorTexCache = new Map<string, THREE.CanvasTexture>();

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
  if (isStone) {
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

function makePillSprite(
  text: string,
  bg = "rgba(15, 23, 42, 0.86)",
  fg = "#f8fafc",
  trackTex?: (t: THREE.Texture) => void,
  trackMat?: (m: THREE.Material) => void,
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  canvas.width = 560;
  canvas.height = 96;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "600 30px 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";
  const tw = Math.min(480, ctx.measureText(text).width);
  const pillW = tw + 54;
  const pillH = 60;
  const x = (canvas.width - pillW) / 2;
  const y = (canvas.height - pillH) / 2;
  const r = pillH / 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.lineWidth = 2.5;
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
  private upperFurnitureGroup = new THREE.Group();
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
    this.upperWrapper.add(this.upperFurnitureGroup);
    this.group.add(this.stairGroup, this.guideGroup, this.upperWrapper);
    scene.add(this.group);
    this.onInvalidate = opts.onInvalidate;
    this.onSwitchEditableLevel = opts.onSwitchEditableLevel;
    this.onFrameBuilding = opts.onFrameBuilding;
    this.mountBar();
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

  private buildSculptedFurniture2F(item: Furniture): THREE.Group {
    const hero = heroAssetFor(item, (m) => this.trackMat(m));
    if (hero) {
      hero.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
      hero.rotation.y = -((item.rot || 0) * Math.PI) / 180;
      return hero;
    }

    const g = new THREE.Group();
    const w = Math.max(0.24, (item.w || 600) / 1000);
    const d = Math.max(0.24, (item.d || 600) / 1000);
    const h = Math.max(0.05, (item.h || 750) / 1000);
    const baseColor = item.color || "#c9b398";
    const k = String(item.key || item.type || "").toLowerCase();

    if (k.includes("rug") || k.includes("carpet")) {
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
      this.addBox(g, w, h * 0.42, d, 0, h * 0.21, 0, baseColor, 0.84, 0.02);
      this.addBox(g, w, h * 0.48, d * 0.24, 0, h * 0.64, -d * 0.38, baseColor, 0.84, 0.02);
      if (w > 0.72) {
        this.addBox(g, 0.14, h * 0.32, d * 0.92, -w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
        this.addBox(g, 0.14, h * 0.32, d * 0.92, w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
      }
    } else if (k.includes("desk") || k.includes("table") || k.includes("island") || k.includes("counter")) {
      this.addBox(g, w, 0.052, d, 0, h - 0.026, 0, baseColor, 0.48, 0.08);
      const lx = w * 0.42;
      const lz = d * 0.38;
      for (const sx of [-lx, lx]) {
        for (const sz of [-lz, lz]) {
          this.addBox(g, 0.048, h - 0.052, 0.048, sx, (h - 0.052) / 2, sz, "#2d343d", 0.42, 0.58);
        }
      }
    } else if (k.includes("cab") || k.includes("wardrobe") || k.includes("bookshelf") || k.includes("locker") || k.includes("dresser") || k.includes("vanity") || k.includes("nightstand") || k.includes("sideboard")) {
      this.addBox(g, w, h, d, 0, h / 2, 0, baseColor, 0.58, 0.08);
      this.addBox(g, w * 0.94, h * 0.9, 0.02, 0, h / 2, d * 0.5 + 0.004, "#ede5d8", 0.52, 0.06);
      if (item.opt?.wallAnchored && h >= 1.35) {
        this.addBox(g, 0.12, 0.03, 0.12, -w * 0.32, h + 0.015, -d * 0.42, "#94a3b8", 0.28, 0.85);
        this.addBox(g, 0.12, 0.03, 0.12, w * 0.32, h + 0.015, -d * 0.42, "#94a3b8", 0.28, 0.85);
      }
    } else if (k.includes("shower")) {
      this.addBox(g, w, 0.06, d, 0, 0.03, 0, "#e2e8f0", 0.35, 0.1);
      this.addBox(g, w, 1.95, 0.028, 0, 1.0, d / 2, "#bfe4ec", 0.1, 0.15, 0.28);
      this.addBox(g, 0.028, 1.95, d, -w / 2, 1.0, 0, "#bfe4ec", 0.1, 0.15, 0.28);
    } else if (k.includes("toilet")) {
      this.addBox(g, w * 0.72, 0.42, d * 0.75, 0, 0.21, d * 0.08, "#f8fafc", 0.22, 0.05);
      this.addBox(g, w * 0.74, 0.76, d * 0.26, 0, 0.38, -d * 0.34, "#ffffff", 0.2, 0.05);
    } else if (k.includes("plant")) {
      const pot = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.22, h * 0.34, 14)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#d6cfc4", roughness: 0.74 })),
      );
      pot.position.y = h * 0.17;
      g.add(pot);
      const crown = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(Math.min(w, d) * 0.48, 16, 12)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#3d7a52", roughness: 0.8 })),
      );
      crown.position.y = h * 0.66;
      g.add(crown);
    } else if (k.includes("lamp")) {
      const pole = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.018, 0.024, h * 0.85, 10)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#2d333b", metalness: 0.7, roughness: 0.35 })),
      );
      pole.position.y = h * 0.42;
      g.add(pole);
      const shade = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 16)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#fff4d6", emissive: "#ffd58a", emissiveIntensity: 0.55, roughness: 0.7 })),
      );
      shade.position.y = h * 0.86;
      g.add(shade);
    } else {
      this.addBox(g, w, h, d, 0, h / 2, 0, baseColor, 0.66, 0.08);
    }

    g.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
    g.rotation.y = -((item.rot || 0) * Math.PI) / 180;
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

    const treadMat = this.trackMat(new THREE.MeshStandardMaterial({ color: "#b98a58", roughness: 0.52, metalness: 0.05 }));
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
    const rimY = floorHeightM + 0.48;
    this.addBox(g, sw + 0.08, 0.92, 0.024, cx, rimY, cz - sd / 2, "#b8e6e2", 0.08, 0.15, 0.34);
    this.addBox(g, sw + 0.08, 0.036, 0.048, cx, rimY + 0.46, cz - sd / 2, "#475569", 0.3, 0.6);
    this.addBox(g, 0.024, 0.92, sd, cx + sw / 2, rimY, cz, "#b8e6e2", 0.08, 0.15, 0.34);
    this.addBox(g, 0.048, 0.036, sd, cx + sw / 2, rimY + 0.46, cz, "#475569", 0.3, 0.6);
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
      this.stairGroup.visible = false;
      this.guideGroup.visible = false;
      this.upperWrapper.traverse((obj) => {
        if (obj.userData?.is2FWall) {
          const { baseY, cutH, fullH } = obj.userData;
          obj.scale.y = fullH / Math.max(0.1, cutH);
          obj.position.y = baseY + fullH / 2;
        } else if (obj.userData?.is2FWallCap) {
          obj.visible = false;
        } else if (obj.userData?.is2FCeiling) {
          obj.visible = true;
        }
      });
      return { baseY: this.currentElevM, upperPlan: level2.plan };
    } else {
      this.upperWrapper.traverse((obj) => {
        if (obj.userData?.is2FWall) {
          const { baseY, cutH } = obj.userData;
          obj.scale.y = 1;
          obj.position.y = baseY + cutH / 2;
        } else if (obj.userData?.is2FWallCap) {
          obj.visible = true;
        } else if (obj.userData?.is2FCeiling) {
          obj.visible = false;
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
    this.upperFurnitureGroup.clear();
    this.upperWrapper.clear();
    this.upperWrapper.add(this.upperFurnitureGroup);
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
    this.buildSecondaryFloor(secondaryPlan, secBaseY, mf.stairwell, secondaryLevel.level, token);

    const geo1 = wallGeometry(level1.plan);
    const b = geo1.bounds;
    const corners: Array<[number, number]> = [
      [b.x / 1000, b.y / 1000],
      [(b.x + b.w) / 1000, b.y / 1000],
      [b.x / 1000, (b.y + b.h) / 1000],
      [(b.x + b.w) / 1000, (b.y + b.h) / 1000],
    ];
    for (const [cx, cz] of corners) {
      const pts = [new THREE.Vector3(cx, 0, cz), new THREE.Vector3(cx, elevM + 2.55, cz)];
      const lg = this.trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
      const lm = this.trackMat(
        new THREE.LineDashedMaterial({
          color: "#0f766e",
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
    const tag1 = makePillSprite(`1F ±0.00m  ${level1.name}`, "rgba(15, 118, 110, 0.92)", "#ffffff", this.trackTex, this.trackMat);
    tag1.position.set(b.x / 1000 - 1.35, 1.15, b.y / 1000 - 0.55);
    tag1.scale.set(3.1, 0.52, 1);
    const tag2 = makePillSprite(`2F +${elevM.toFixed(1)}m  ${level2.name}`, "rgba(23, 55, 94, 0.94)", "#ffffff", this.trackTex, this.trackMat);
    tag2.position.set(b.x / 1000 - 1.35, elevM + 3.65, b.y / 1000 - 0.55);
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
    this.upperFurnitureGroup.clear();
    for (const f of plan.furniture) {
      const fg = this.buildSculptedFurniture2F(f);
      fg.position.y += baseY;
      this.upperFurnitureGroup.add(fg);
    }
  }

  private buildSecondaryFloor(
    plan: Plan,
    baseY: number,
    stair: StairwellSpec | undefined,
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
    const slabH = 0.15;

    const addSlabRect = (x0: number, z0: number, x1: number, z1: number) => {
      if (x1 - x0 < 0.08 || z1 - z0 < 0.08) return;
      this.addBox(
        this.upperWrapper,
        x1 - x0,
        slabH,
        z1 - z0,
        (x0 + x1) / 2,
        baseY - slabH / 2,
        (z0 + z1) / 2,
        "#e8e2d7",
        0.74,
        0.04,
      );
    };
    if (stair && levelNum === 2) {
      const sx0 = (stair.x - stair.w / 2) / 1000;
      const sx1 = (stair.x + stair.w / 2) / 1000;
      const sz0 = (stair.y - stair.d / 2) / 1000;
      const sz1 = (stair.y + stair.d / 2) / 1000;
      addSlabRect(minX - 0.12, minZ - 0.12, maxX + 0.12, sz0);
      addSlabRect(minX - 0.12, sz1, maxX + 0.12, maxZ + 0.12);
      addSlabRect(minX - 0.12, sz0, sx0, sz1);
      addSlabRect(sx1, sz0, maxX + 0.12, sz1);
    } else {
      addSlabRect(minX - 0.12, minZ - 0.12, maxX + 0.12, maxZ + 0.12);
    }

    const placedLabelPositions: Array<[number, number]> = [];
    for (const room of rooms.regions) {
      const lbl = room.labels[0];
      const matKey = lbl?.mat || "oak";
      const baseTex = getProceduralFloorTexture(matKey);
      for (const rect of room.rects) {
        const rw = rect.w / 1000;
        const rd = rect.h / 1000;
        const clonedTex = this.trackTex(baseTex.clone());
        clonedTex.needsUpdate = true;
        clonedTex.repeat.set(Math.max(1, rw / 1.8), Math.max(1, rd / 1.8));
        this.addBox(
          this.upperWrapper,
          rw,
          0.022,
          rd,
          (rect.x + rect.w / 2) / 1000,
          baseY + 0.011,
          (rect.y + rect.h / 2) / 1000,
          MAT_COLORS[matKey] || "#d8b589",
          matKey === "marble" ? 0.36 : 0.58,
          0.04,
          1,
          clonedTex,
        );
      }
      if (lbl?.name) {
        const area = Math.round((room.bb.w * room.bb.h) / 100000) / 10;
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
        const sp = makePillSprite(`${lbl.name}  ${area}m²`, "rgba(23, 55, 94, 0.88)", "#ffffff", this.trackTex, this.trackMat);
        sp.position.set(lx, ly, lz);
        this.upperWrapper.add(sp);
      }
    }

    const fullH = (plan.height || 2900) / 1000;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    for (const seg of geo.active) {
      const len = seg.len / 1000;
      const thick = Math.max(0.12, (seg.ht * 2) / 1000);
      const wx = (seg.a.x + seg.b.x) / 2000;
      const wz = (seg.a.y + seg.b.y) / 2000;
      const angle = -Math.atan2(seg.u.y, seg.u.x);
      const isNorthBack = wz < minZ + spanZ * 0.12;
      const isWestBack = wx < minX + spanX * 0.12;
      const isSouthOrEastOuter = wz > maxZ - spanZ * 0.15 || wx > maxX - spanX * 0.15;
      const h = isSouthOrEastOuter ? 0.68 : isNorthBack || isWestBack ? fullH * 0.82 : 1.18;
      const wallMesh = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(len, h, thick)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: "#f6f3ec", roughness: 0.84, metalness: 0.02 })),
      );
      wallMesh.position.set(wx, baseY + h / 2, wz);
      wallMesh.rotation.y = angle;
      wallMesh.castShadow = h > 1.0;
      wallMesh.receiveShadow = true;
      wallMesh.userData = { is2FWall: true, baseY, cutH: h, fullH };
      this.upperWrapper.add(wallMesh);

      if (h < fullH * 0.9) {
        const cap = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(len + 0.012, 0.028, thick + 0.012)),
          this.trackMat(new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.48 })),
        );
        cap.position.set(wx, baseY + h + 0.014, wz);
        cap.rotation.y = angle;
        cap.userData = { is2FWallCap: true };
        this.upperWrapper.add(cap);
      }
    }

    const ceil2F = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(maxX - minX + 0.24, 0.06, maxZ - minZ + 0.24)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: "#faf8f4", roughness: 0.92, metalness: 0 })),
    );
    ceil2F.position.set((minX + maxX) / 2, baseY + fullH + 0.03, (minZ + maxZ) / 2);
    ceil2F.visible = false;
    ceil2F.userData = { is2FCeiling: true };
    this.upperWrapper.add(ceil2F);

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
    if (this.barEl) {
      this.barEl.querySelectorAll<HTMLButtonElement>("button[data-mf]").forEach((b) => {
        b.classList.toggle("active", b.dataset.mf === String(mode));
      });
    }
    const showUpper = mode === "all" || mode === "exploded" || mode === 2;
    const showStair = mode === "all" || mode === "exploded";
    const showGround = mode !== 2;
    this.upperWrapper.visible = showUpper;
    this.stairGroup.visible = showStair;
    this.onGroundVisibilityChange?.(showGround, mode, this.currentElevM);
    (window as any).__actiscapeHarmonyDevices?.setFloorViewMode?.(mode, this.currentElevM);
    (window as any).__actiscapeXauOverlay?.setFloorViewMode?.(mode, this.currentElevM);
    this.guideGroup.visible = mode === "exploded";
    this.targetExplodeY = mode === "exploded" ? 2.55 : mode === 2 ? -this.currentElevM : 0;
    this.animateExplode();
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
