import * as THREE from "three";
import { detectRooms, wallGeometry, type Furniture, type Plan } from "../../../../packages/scene-core/src/index.js";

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
  oak: "#d9b98c",
  softOak: "#e2cba8",
  walnut: "#876142",
  herring: "#dfc7a7",
  marble: "#eceae4",
  matteTile: "#dde2e5",
  tile: "#e5e8eb",
  darkWood: "#4a3e36",
  gymRubber: "#3b414a",
};

function makePillSprite(text: string, bg = "rgba(15, 23, 42, 0.84)", fg = "#f8fafc"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  canvas.width = 512;
  canvas.height = 96;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "600 32px 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";
  const tw = Math.min(440, ctx.measureText(text).width);
  const pillW = tw + 56;
  const pillH = 62;
  const x = (canvas.width - pillW) / 2;
  const y = (canvas.height - pillH) / 2;
  const r = pillH / 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1, pillW - 36);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.45, 1);
  sp.renderOrder = 21;
  sp.userData.isRoomLabel = true;
  return sp;
}

function addBox(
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
) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = opacity > 0.7;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildSculptedFurniture2F(item: Furniture): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(0.24, (item.w || 600) / 1000);
  const d = Math.max(0.24, (item.d || 600) / 1000);
  const h = Math.max(0.05, (item.h || 750) / 1000);
  const baseColor = item.color || "#c9b398";
  const k = String(item.key || item.type || "").toLowerCase();

  if (k.includes("rug")) {
    addBox(g, w, 0.015, d, 0, 0.008, 0, baseColor, 0.94, 0);
  } else if (k.includes("bed") || k.includes("daybed")) {
    // Frame + mattress + crisp white duvet + headboard + 2 pillows
    addBox(g, w, h * 0.42, d, 0, h * 0.21, 0, "#7b5e43", 0.68, 0.04);
    addBox(g, w * 0.96, h * 0.26, d * 0.94, 0, h * 0.54, 0.02, "#f6f3ed", 0.88, 0);
    addBox(g, w * 0.96, h * 0.14, d * 0.64, 0, h * 0.68, d * 0.14, baseColor, 0.86, 0);
    addBox(g, w, h * 1.15, 0.09, 0, h * 0.58, -d * 0.46, "#6a4e37", 0.64, 0.05);
    addBox(g, w * 0.36, 0.12, 0.36, -w * 0.22, h * 0.72, -d * 0.28, "#ffffff", 0.9, 0);
    addBox(g, w * 0.36, 0.12, 0.36, w * 0.22, h * 0.72, -d * 0.28, "#ffffff", 0.9, 0);
  } else if (k.includes("sofa") || k.includes("loveseat") || k.includes("chair")) {
    addBox(g, w, h * 0.42, d, 0, h * 0.21, 0, baseColor, 0.85, 0.02);
    addBox(g, w, h * 0.48, d * 0.24, 0, h * 0.64, -d * 0.38, baseColor, 0.85, 0.02);
    if (w > 0.72) {
      addBox(g, 0.14, h * 0.32, d * 0.92, -w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
      addBox(g, 0.14, h * 0.32, d * 0.92, w * 0.44, h * 0.52, 0, baseColor, 0.84, 0.02);
    }
  } else if (k.includes("desk") || k.includes("table") || k.includes("island") || k.includes("counter")) {
    addBox(g, w, 0.055, d, 0, h - 0.028, 0, baseColor, 0.52, 0.08);
    const lx = w * 0.42;
    const lz = d * 0.38;
    for (const sx of [-lx, lx]) {
      for (const sz of [-lz, lz]) {
        addBox(g, 0.05, h - 0.055, 0.05, sx, (h - 0.055) / 2, sz, "#2d343d", 0.45, 0.55);
      }
    }
  } else if (k.includes("cab") || k.includes("bookshelf") || k.includes("locker") || k.includes("dresser") || k.includes("vanity") || k.includes("nightstand")) {
    addBox(g, w, h, d, 0, h / 2, 0, baseColor, 0.6, 0.08);
    addBox(g, w * 0.94, h * 0.9, 0.02, 0, h / 2, d * 0.5 + 0.004, "#e8dfd2", 0.55, 0.06);
    if (item.opt?.wallAnchored && h >= 1.35) {
      // Visible brushed steel L-bracket on top edge
      addBox(g, 0.12, 0.03, 0.12, -w * 0.32, h + 0.015, -d * 0.42, "#94a3b8", 0.28, 0.85);
      addBox(g, 0.12, 0.03, 0.12, w * 0.32, h + 0.015, -d * 0.42, "#94a3b8", 0.28, 0.85);
    }
  } else if (k.includes("shower")) {
    addBox(g, w, 0.06, d, 0, 0.03, 0, "#e2e8f0", 0.35, 0.1);
    addBox(g, w, 2.05, 0.03, 0, 1.05, d / 2, "#bfe4ec", 0.1, 0.15, 0.32);
    addBox(g, 0.03, 2.05, d, -w / 2, 1.05, 0, "#bfe4ec", 0.1, 0.15, 0.32);
  } else if (k.includes("toilet")) {
    addBox(g, w * 0.72, 0.42, d * 0.75, 0, 0.21, d * 0.08, "#f8fafc", 0.22, 0.05);
    addBox(g, w * 0.74, 0.76, d * 0.26, 0, 0.38, -d * 0.34, "#ffffff", 0.2, 0.05);
  } else if (k.includes("plant")) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.32, w * 0.24, h * 0.32, 16),
      new THREE.MeshStandardMaterial({ color: "#d6cec2", roughness: 0.75 }),
    );
    pot.position.y = h * 0.16;
    g.add(pot);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(Math.min(w, d) * 0.48, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#4d7c59", roughness: 0.82 }),
    );
    crown.position.y = h * 0.66;
    g.add(crown);
  } else if (k.includes("lamp")) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, h * 0.85, 10),
      new THREE.MeshStandardMaterial({ color: "#2d333b", metalness: 0.7, roughness: 0.35 }),
    );
    pole.position.y = h * 0.42;
    g.add(pole);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: "#fff4d6", emissive: "#ffd58a", emissiveIntensity: 0.45, roughness: 0.7 }),
    );
    shade.position.y = h * 0.86;
    g.add(shade);
  } else {
    addBox(g, w, h, d, 0, h / 2, 0, baseColor, 0.68, 0.08);
  }

  g.position.set(item.x / 1000, (item.z || 0) / 1000, item.y / 1000);
  g.rotation.y = -((item.rot || 0) * Math.PI) / 180;
  return g;
}

function buildStaircaseGroup(stair: StairwellSpec, floorHeightM: number): THREE.Group {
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

  // Dual steel stringer rails
  const diagLen = Math.hypot(sw - 0.35, floorHeightM);
  const pitch = Math.atan2(floorHeightM, sw - 0.35);
  for (const dz of [-flightW * 0.36, flightW * 0.36]) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(diagLen, 0.14, 0.05),
      new THREE.MeshStandardMaterial({ color: "#27303c", roughness: 0.35, metalness: 0.72 }),
    );
    beam.position.set(cx, floorHeightM * 0.48, zMid + dz);
    beam.rotation.z = -pitch;
    beam.castShadow = true;
    g.add(beam);
  }

  // Solid oak steps
  const treadMat = new THREE.MeshStandardMaterial({ color: "#b68757", roughness: 0.56, metalness: 0.05 });
  for (let i = 0; i < steps; i++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(run * 1.12, 0.048, flightW), treadMat);
    tread.position.set(startX - (i + 0.5) * run, (i + 1) * rise - 0.024, zMid);
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);
  }

  // Tempered glass stair balustrade + brushed steel handrail
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#c8ecec",
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.34,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.28, metalness: 0.82 });
  for (const side of [-1, 1]) {
    const zRail = zMid + side * (flightW * 0.52);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.92, 0.022), glassMat);
    glass.position.set(cx, floorHeightM * 0.5 + 0.46, zRail);
    glass.rotation.z = -pitch;
    g.add(glass);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.042, 0.048), railMat);
    topBar.position.set(cx, floorHeightM * 0.5 + 0.93, zRail);
    topBar.rotation.z = -pitch;
    g.add(topBar);
  }

  return g;
}

function buildUpperStairRimGroup(stair: StairwellSpec, floorHeightM: number): THREE.Group {
  const g = new THREE.Group();
  const cx = (stair.x + stair.w / 2) / 1000;
  const cz = (stair.y + stair.d / 2) / 1000;
  const sw = stair.w / 1000;
  const sd = stair.d / 1000;
  const rimY = floorHeightM + 0.50;
  addBox(g, sw + 0.08, 0.94, 0.024, cx, rimY, cz - sd / 2, "#b8e6e2", 0.08, 0.15, 0.36);
  addBox(g, sw + 0.08, 0.036, 0.048, cx, rimY + 0.47, cz - sd / 2, "#475569", 0.3, 0.6);
  addBox(g, 0.024, 0.94, sd, cx + sw / 2, rimY, cz, "#b8e6e2", 0.08, 0.15, 0.36);
  addBox(g, 0.048, 0.036, sd, cx + sw / 2, rimY + 0.47, cz, "#475569", 0.3, 0.6);
  return g;
}

export class MultiFloor3DController {
  public readonly group = new THREE.Group();
  private upperWrapper = new THREE.Group();
  private guideGroup = new THREE.Group();
  private stairGroup = new THREE.Group();
  private onGroundVisibilityChange?: (visible: boolean, mode: MultiFloorViewMode, elevM: number) => void;
  private currentElevM = 3.0;
  public setGroundVisibilityHandler(fn: (visible: boolean, mode: MultiFloorViewMode, elevM: number) => void) { this.onGroundVisibilityChange = fn; }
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
    this.group.add(this.stairGroup, this.guideGroup, this.upperWrapper);
    scene.add(this.group);
    this.onInvalidate = opts.onInvalidate;
    this.onSwitchEditableLevel = opts.onSwitchEditableLevel;
    this.onFrameBuilding = opts.onFrameBuilding;
    this.mountBar();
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

  public isActiveMultiFloor(): boolean {
    return Boolean(this.lastSpec && this.lastSpec.levels.length >= 2);
  }

  public clear() {
    if (this.animRaf) {
      cancelAnimationFrame(this.animRaf);
      this.animRaf = 0;
    }
    const disposeGroup = (grp: THREE.Group) => {
      grp.traverse((o: any) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m: any) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      grp.clear();
    };
    disposeGroup(this.upperWrapper);
    disposeGroup(this.guideGroup);
    disposeGroup(this.stairGroup);
    this.upperWrapper.position.y = 0;
    this.onGroundVisibilityChange?.(true, "all", this.currentElevM);
    (window as any).__actiscapeHarmonyDevices?.setFloorViewMode?.("all", this.currentElevM);
    this.currentExplodeY = 0;
    this.targetExplodeY = this.currentMode === "exploded" ? 2.4 : this.currentMode === 2 ? -this.currentElevM : 0;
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
    this.lastSpec = mf;
    const activeLevel = Number(mf.activeLevel || 1);
    const level1 = mf.levels.find((l) => l.level === 1) || mf.levels[0];
    const level2 = mf.levels.find((l) => l.level === 2) || mf.levels[1];
    const elevM = (level2.elevationMm || 3200) / 1000;

    // Build real 3D architectural staircase between 1F and 2F
    if (mf.stairwell) {
      this.stairGroup.add(buildStaircaseGroup(mf.stairwell, elevM));
      this.upperWrapper.add(buildUpperStairRimGroup(mf.stairwell, elevM));
    }

    // Build full 2F architecture + sculpted 3D furniture inside upperWrapper (only when activeLevel === 1)
    const secondaryLevel = activeLevel === 1 ? level2 : level1;
    const secondaryPlan = secondaryLevel.plan;
    const secBaseY = activeLevel === 1 ? elevM : 0;
    this.buildSecondaryFloor(secondaryPlan, secBaseY, mf.stairwell, secondaryLevel.level);

    // Build vertical corner exploded guide lines
    const geo1 = wallGeometry(level1.plan);
    const b = geo1.bounds;
    const corners: Array<[number, number]> = [
      [b.x / 1000, b.y / 1000],
      [(b.x + b.w) / 1000, b.y / 1000],
      [b.x / 1000, (b.y + b.h) / 1000],
      [(b.x + b.w) / 1000, (b.y + b.h) / 1000],
    ];
    for (const [cx, cz] of corners) {
      const pts = [new THREE.Vector3(cx, 0, cz), new THREE.Vector3(cx, elevM + 2.4, cz)];
      const lg = new THREE.BufferGeometry().setFromPoints(pts);
      const lm = new THREE.LineDashedMaterial({
        color: "#0f766e",
        dashSize: 0.18,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.55,
      });
      const line = new THREE.Line(lg, lm);
      line.computeLineDistances();
      this.guideGroup.add(line);
    }
    const tag1 = makePillSprite(`1F ±0.00m  ${level1.name}`, "rgba(15, 118, 110, 0.9)", "#ffffff");
    tag1.position.set(b.x / 1000 - 1.1, 1.35, (b.y + b.h / 2) / 1000);
    tag1.scale.set(3.2, 0.56, 1);
    const tag2 = makePillSprite(`2F +${elevM.toFixed(1)}m  ${level2.name}`, "rgba(23, 55, 94, 0.92)", "#ffffff");
    tag2.position.set(b.x / 1000 - 1.1, elevM + 3.6, (b.y + b.h / 2) / 1000);
    tag2.scale.set(3.2, 0.56, 1);
    this.guideGroup.add(tag1, tag2);

    if (this.barEl) {
      this.barEl.hidden = false;
    }

    // Apply current view mode
    if (activeLevel === 2 && (prevMode === "all" || prevMode === "exploded")) {
      this.applyModeVisuals(2, false);
    } else {
      this.applyModeVisuals(prevMode, false);
    }
  }

  private buildSecondaryFloor(plan: Plan, baseY: number, stair: StairwellSpec | undefined, levelNum: number) {
    const geo = wallGeometry(plan);
    const rooms = detectRooms(plan, geo);
    const b = geo.bounds;
    const minX = b.x / 1000;
    const maxX = (b.x + b.w) / 1000;
    const minZ = b.y / 1000;
    const maxZ = (b.y + b.h) / 1000;
    const slabH = 0.16;

    // Architectural inter-floor slab with stairwell cutout (split into 4 clean rectangles around stairwell)
    const addSlabRect = (x0: number, z0: number, x1: number, z1: number) => {
      if (x1 - x0 < 0.08 || z1 - z0 < 0.08) return;
      addBox(
        this.upperWrapper,
        x1 - x0,
        slabH,
        z1 - z0,
        (x0 + x1) / 2,
        baseY - slabH / 2,
        (z0 + z1) / 2,
        "#e6e2da",
        0.78,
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

    // Room floor finishes + room labels
    for (const room of rooms.regions) {
      const lbl = room.labels[0];
      const fColor = MAT_COLORS[lbl?.mat || "oak"] || "#d9b98c";
      for (const rect of room.rects) {
        addBox(
          this.upperWrapper,
          rect.w / 1000,
          0.02,
          rect.h / 1000,
          (rect.x + rect.w / 2) / 1000,
          baseY + 0.01,
          (rect.y + rect.h / 2) / 1000,
          fColor,
          0.66,
          0.03,
        );
      }
      if (lbl?.name) {
        const area = Math.round((room.bb.w * room.bb.h) / 100000) / 10;
        const sp = makePillSprite(`${lbl.name} · ${area}㎡`, "rgba(23, 55, 94, 0.86)", "#ffffff");
        sp.position.set(
          (room.bb.x + room.bb.w / 2) / 1000,
          baseY + 1.55,
          (room.bb.y + room.bb.h / 2) / 1000,
        );
        this.upperWrapper.add(sp);
      }
    }

    // Architectural walls (cut down south/east front walls to 1.25m for crisp cutaway view!)
    const fullH = (plan.height || 2900) / 1000;
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    for (const seg of geo.active) {
      const len = seg.len / 1000;
      const thick = Math.max(0.12, (seg.ht * 2) / 1000);
      const wx = (seg.a.x + seg.b.x) / 2000;
      const wz = (seg.a.y + seg.b.y) / 2000;
      const angle = -Math.atan2(seg.u.y, seg.u.x);
      const isFrontCutaway = wz > midZ + (maxZ - minZ) * 0.35 || wx > midX + (maxX - minX) * 0.35;
      const h = isFrontCutaway ? 1.12 : fullH;
      const wallMesh = new THREE.Mesh(
        new THREE.BoxGeometry(len, h, thick),
        new THREE.MeshStandardMaterial({ color: "#f6f4ef", roughness: 0.86, metalness: 0.02 }),
      );
      wallMesh.position.set(wx, baseY + h / 2, wz);
      wallMesh.rotation.y = angle;
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      this.upperWrapper.add(wallMesh);
      // Warm architectural top cap on cutaway walls
      if (isFrontCutaway) {
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(len + 0.01, 0.03, thick + 0.01),
          new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.55 }),
        );
        cap.position.set(wx, baseY + h + 0.015, wz);
        cap.rotation.y = angle;
        this.upperWrapper.add(cap);
      }
    }

    // Sculpted 3D furniture on secondary floor
    for (const f of plan.furniture) {
      const fg = buildSculptedFurniture2F(f);
      fg.position.y += baseY;
      this.upperWrapper.add(fg);
    }
  }

  public setViewMode(mode: MultiFloorViewMode) {
    if (!this.lastSpec) return;
    this.applyModeVisuals(mode, true);
  }

  private applyModeVisuals(mode: MultiFloorViewMode, triggerFrame: boolean) {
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
    this.guideGroup.visible = mode === "exploded";
    this.targetExplodeY = mode === "exploded" ? 2.35 : mode === 2 ? -this.currentElevM : 0;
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
      this.currentExplodeY += diff * 0.2;
      this.upperWrapper.position.y = this.currentExplodeY;
      this.onInvalidate?.();
      this.animRaf = requestAnimationFrame(step);
    };
    this.animRaf = requestAnimationFrame(step);
  }
}
