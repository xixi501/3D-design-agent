import * as THREE from "three";

export interface SafetyOverlayData {
  wheelchairCircles: Array<{
    roomId?: string;
    roomName: string;
    x: number;
    y: number;
    maxDiameterMm: number;
    requiredDiameterMm: number;
    passed: boolean;
    blockerIds: string[];
  }>;
  toppleZones: Array<{
    furnitureId: string;
    furnitureName: string;
    heightMm: number;
    slenderness: number;
    anchored: boolean;
    polygon: Array<{ x: number; y: number }>;
    hazardCodes: string[];
    hitObjectIds: string[];
  }>;
  radar: {
    sensors: Array<{
      id: string;
      name: string;
      x: number;
      y: number;
      z: number;
      aimDeg: number;
      fovDeg: number;
      maxRangeMm: number;
    }>;
    coverageRatio: number;
    cells: Array<{
      x: number;
      y: number;
      size: number;
      covered: boolean;
      occluderId?: string;
    }>;
  };
}

type BadgeIconKind = "radar" | "wheelchair" | "anchor" | "danger" | "warn";

function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: BadgeIconKind,
  cx: number,
  cy: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (kind === "radar") {
    ctx.beginPath();
    ctx.arc(cx, cy + 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    for (const r of [11, 18]) {
      ctx.beginPath();
      ctx.arc(cx, cy + 5, r, -Math.PI * 0.82, -Math.PI * 0.18);
      ctx.stroke();
    }
  } else if (kind === "wheelchair") {
    // Crisp accessible turning circle icon
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy);
    ctx.lineTo(cx - 11, cy);
    ctx.moveTo(cx + 11, cy);
    ctx.lineTo(cx + 17, cy);
    ctx.stroke();
  } else if (kind === "anchor") {
    // Shield + L-bracket check mark
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.lineTo(cx + 13, cy - 9);
    ctx.lineTo(cx + 11, cy + 5);
    ctx.quadraticCurveTo(cx, cy + 16, cx, cy + 16);
    ctx.quadraticCurveTo(cx, cy + 16, cx - 11, cy + 5);
    ctx.lineTo(cx - 13, cy - 9);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, cy + 1);
    ctx.lineTo(cx - 1, cy + 5.5);
    ctx.lineTo(cx + 7, cy - 4.5);
    ctx.stroke();
  } else {
    // Warning / Danger crisp triangle + exclamation
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx + 14.5, cy + 12);
    ctx.lineTo(cx - 14.5, cy + 12);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 3.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 8.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

let warmGlowTexCache: THREE.CanvasTexture | undefined;

function getWarmGlowTexture(): THREE.CanvasTexture {
  if (warmGlowTexCache) return warmGlowTexCache;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  grad.addColorStop(0.0, "rgba(255, 198, 108, 0.92)");
  grad.addColorStop(0.32, "rgba(255, 166, 62, 0.56)");
  grad.addColorStop(0.68, "rgba(245, 130, 32, 0.18)");
  grad.addColorStop(1.0, "rgba(245, 130, 32, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  warmGlowTexCache = tex;
  return tex;
}

function makeVectorBadge(
  icon: BadgeIconKind,
  text: string,
  bgHex: string,
  borderHex: string,
  accentHex: string,
): THREE.Sprite {
  const font = "600 34px system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;
  mctx.font = font;
  const measuredW = Math.min(720, Math.ceil(mctx.measureText(text).width));
  const pillH = 82;
  const pillW = Math.max(220, measuredW + 106);
  const pad = 12;

  const canvas = document.createElement("canvas");
  canvas.width = pillW + pad * 2;
  canvas.height = pillH + pad * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Warm architectural monograph card badge (light ivory paper + charcoal ink)
  const isDanger = icon === "danger" || icon === "warn" || /127|153|120/.test(bgHex);
  ctx.shadowColor = "rgba(24, 24, 27, 0.16)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = isDanger ? "rgba(253, 245, 243, 0.96)" : "rgba(250, 249, 245, 0.96)";
  ctx.beginPath();
  ctx.roundRect(pad, pad, pillW, pillH, 16);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = isDanger ? "#a63a2b" : "#8c5a3c";
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const iconCx = pad + 42;
  const iconCy = pad + pillH / 2;
  ctx.fillStyle = isDanger ? "rgba(166, 58, 43, 0.12)" : "rgba(140, 90, 60, 0.12)";
  ctx.beginPath();
  ctx.arc(iconCx, iconCy, 24, 0, Math.PI * 2);
  ctx.fill();
  drawVectorIcon(ctx, icon, iconCx, iconCy, isDanger ? "#a63a2b" : "#8c5a3c");

  ctx.font = "600 32px 'ActiScapeSans', 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillStyle = isDanger ? "#7f2318" : "#18181b";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, pad + 78, iconCy + 1, pillW - 96);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const aspect = canvas.width / canvas.height;
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.28 * aspect, 0.28, 1);
  sprite.userData.screenPixelHeight = 27;
  sprite.userData.spriteAspect = aspect;
  sprite.userData.minWorldHeight = 0.16;
  sprite.userData.maxWorldHeight = 0.44;
  sprite.userData.isSafetyBadge = true;
  sprite.userData.badgeKind = icon;
  sprite.userData.badgeText = text;
  sprite.renderOrder = 999;
  return sprite;
}

export class SafetyTwinOverlay {
  public readonly group = Object.assign(new THREE.Group(), { name: "actiscape-safety-overlay", userData: { isSafetyOverlay: true } });
  private visibleLayers = {
    radar: true,
    wheelchair: true,
    seismic: true,
  };
  private lastData?: SafetyOverlayData;
  private pulseRings: Array<{ mesh: THREE.Mesh; baseRadius: number; phase: number }> = [];
  private sweepCones: Array<{ obj: THREE.Object3D; speed: number }> = [];
  private pulseRaf = 0;
  private nightGroup = Object.assign(new THREE.Group(), { name: "actiscape-safety-night", userData: { isSafetyOverlay: true } });
  private nightRaf = 0;
  private placedBadges: Array<{ x: number; y: number; z: number }> = [];
  private badgesVisible = true;
  private badgeMode: "hazards" | "all" = "hazards";

  constructor(
    private scene: THREE.Scene,
    private onInvalidate?: () => void,
  ) {
    this.group.name = "actiscape-safety-twin-overlay";
    window.addEventListener("actiscape:floor-mode", (ev: any) => {
      const m = ev?.detail?.mode;
      if (m === 2 || m === "2") {
        this.group.visible = false;
      } else if ((window as any).__actiscapeSafetyOverlayActive) {
        this.group.visible = true;
      }
    });
    this.nightGroup.name = "actiscape-harmony-night-linkage";
    this.scene.add(this.group, this.nightGroup);
  }

  public isBadgesVisible(): boolean {
    return this.badgesVisible;
  }

  public getBadgeMode(): "hazards" | "all" {
    return this.badgeMode;
  }

  public setBadgeMode(mode: "hazards" | "all") {
    this.badgeMode = mode;
    this.badgesVisible = true;
    if (this.lastData) this.render(this.lastData);
    else this.onInvalidate?.();
  }

  public setBadgesVisible(on: boolean) {
    this.badgesVisible = Boolean(on);
    this.group.traverse((obj) => {
      if (obj.userData?.isSafetyBadge) {
        obj.visible = this.badgesVisible;
      }
    });
    this.onInvalidate?.();
  }

  public setLayerVisibility(
    layers: Partial<{ radar: boolean; wheelchair: boolean; seismic: boolean }>,
  ) {
    Object.assign(this.visibleLayers, layers);
    if (this.lastData) this.render(this.lastData);
  }

  private stopPulse() {
    if (this.pulseRaf) {
      cancelAnimationFrame(this.pulseRaf);
      this.pulseRaf = 0;
    }
    this.pulseRings = [];
    this.sweepCones = [];
  }

  private startPulse() {
    if (this.pulseRaf || (!this.pulseRings.length && !this.sweepCones.length)) return;
    // On multi-room villas (>= 4 radar zones), keep radar cones crisp & static so 3D rotation stays 60fps with 0% idle GPU burn!
    if (this.sweepCones.length >= 4) return;
    let lastTick = 0;
    const tick = (now: number) => {
      if (!this.pulseRings.length && !this.sweepCones.length) {
        this.pulseRaf = 0;
        return;
      }
      // Pause when tab hidden; throttle gently (4-6fps) so 265m2 multi-floor scenes stay silky smooth!
      if (document.hidden) {
        this.pulseRaf = requestAnimationFrame(tick);
        return;
      }
      const pulseIntervalMs = this.pulseRings.length + this.sweepCones.length > 4 ? 260 : 140;
      if (now - lastTick >= pulseIntervalMs) {
        lastTick = now;
        const tSec = now * 0.001;
        for (const item of this.pulseRings) {
          const cycle = (tSec * 0.55 + item.phase) % 1;
          const sc = 1 + cycle * 4.2;
          item.mesh.scale.set(sc, sc, 1);
          const mat = item.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0, (1 - cycle) * 0.52);
        }
        for (const sw of this.sweepCones) {
          sw.obj.rotation.y = (tSec * sw.speed) % (Math.PI * 2);
        }
        this.onInvalidate?.();
      }
      this.pulseRaf = requestAnimationFrame(tick);
    };
    this.pulseRaf = requestAnimationFrame(tick);
  }

  private staggerBadgeY(x: number, y: number, z: number): number {
    let outY = y;
    for (let attempt = 0; attempt < 6; attempt++) {
      const clash = this.placedBadges.some(
        (b) => Math.hypot(b.x - x, b.z - z) < 1.65 && Math.abs(b.y - outY) < 0.44,
      );
      if (!clash) break;
      outY += 0.46;
    }
    this.placedBadges.push({ x, y: outY, z });
    return outY;
  }

  public clear() {
    this.stopPulse();
    this.placedBadges = [];
    while (this.group.children.length > 0) {
      const child = this.group.children.pop()!;
      child.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const m of mats) {
            if (m.map && m.map !== warmGlowTexCache) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
  }

  public hide() {
    (window as any).__actiscapeSafetyOverlayActive = false;
    const tvShow = (window as any).__actiscapeThreeView || (this as any).view || (window as any).__actiscape?.three;
    if (Array.isArray(tvShow?.roomLabels) && !(window as any).__actiscapeXauOverlay?.isEnabled?.()) {
      for (const sp of tvShow.roomLabels) sp.visible = Boolean(tvShow.labelsVisible && !tvShow.walking && tvShow.cameraPreset !== "eyelevel");
    }
    this.lastData = undefined;
    this.stopNightRiseSimulation();
    this.clear();
    this.group.visible = false;
    this.onInvalidate?.();
  }

  public isNightRiseActive(): boolean {
    return this.nightRaf !== 0;
  }

  public stopNightRiseSimulation() {
    if (this.nightRaf) {
      cancelAnimationFrame(this.nightRaf);
      this.nightRaf = 0;
    }
    while (this.nightGroup.children.length > 0) {
      const child = this.nightGroup.children.pop()!;
      child.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map && m.map !== warmGlowTexCache) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
    this.onInvalidate?.();
  }

  /**
   * HarmonyOS 60GHz mmWave Radar -> 2700K 20% Low-Glare Night-Rise Lighting Linkage (KB-HMS-004).
   * Simulates an elderly resident getting up at night from the bed toward the doorway/bathroom:
   *  - Lights up 2700K warm anti-glare under-bed LED strip & skirting guide lights when inside green LOS coverage
   *  - Emits real-time blind-spot warning if the path enters a wardrobe-occluded red zone!
   */
  public startNightRiseSimulation(
    plan: any,
    auditData: SafetyOverlayData | undefined,
    onStatus?: (state: { active: boolean; inBlindSpot: boolean; text: string }) => void,
  ) {
    this.stopNightRiseSimulation();
    const furns: any[] = plan?.furniture || [];
    const allBeds = furns.filter((f) => /bed18|bed20|bed15|bed|crib/i.test(`${f.key} ${f.type}`));
    const bed = allBeds[0] || furns[0];
    if (!bed) {
      onStatus?.({
        active: false,
        inBlindSpot: false,
        text: "当前空间未放置床具，无法演示起夜动线联动",
      });
      return;
    }

    const warmTex = getWarmGlowTexture();
    const bedLights: THREE.PointLight[] = [];
    const bedGlowMats: THREE.MeshBasicMaterial[] = [];

    // 1. Universal under-bed 2700K 20% soft amber floating LED strips + radial floor-wash pools for ALL beds in ANY room
    const targetBeds = allBeds.length ? allBeds : [bed];
    targetBeds.forEach((bItem, bIdx) => {
      const bx = bItem.x * 0.001;
      const bz = bItem.y * 0.001;
      const bw = Math.max(1.1, (bItem.w || 1800) * 0.001);
      const bd = Math.max(1.7, (bItem.d || 2000) * 0.001);
      const bRad = ((bItem.rot || 0) * Math.PI) / 180;

      const bedLightGroup = new THREE.Group();
      bedLightGroup.position.set(bx, 0.03, bz);
      bedLightGroup.rotation.y = -bRad;
      const stripMat = new THREE.MeshBasicMaterial({
        color: "#ffbe6b",
        transparent: true,
        opacity: 0.96,
      });
      for (const sx of [-bw / 2 - 0.02, bw / 2 + 0.02]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, bd * 0.88), stripMat);
        strip.position.set(sx, 0, 0);
        bedLightGroup.add(strip);
      }
      const footStrip = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.92, 0.02, 0.03), stripMat);
      footStrip.position.set(0, 0, bd / 2 + 0.02);
      bedLightGroup.add(footStrip);

      // Soft additive 2700K floor-wash halo pool beneath bed perimeter (works crisply on every GPU)
      const floorPoolMat = new THREE.MeshBasicMaterial({
        map: warmTex,
        color: "#ffad42",
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      bedGlowMats.push(floorPoolMat);
      const floorPool = new THREE.Mesh(
        new THREE.PlaneGeometry(bw + 1.55, bd + 1.35),
        floorPoolMat,
      );
      floorPool.rotation.x = -Math.PI / 2;
      floorPool.position.set(0, -0.012, 0.12);
      floorPool.renderOrder = 6;
      bedLightGroup.add(floorPool);

      if (bIdx < 2) {
        const underBedGlow = new THREE.PointLight("#ffa43b", 2.55, 4.6, 1.55);
        underBedGlow.position.set(0, 0.24, 0.18);
        bedLightGroup.add(underBedGlow);
        bedLights.push(underBedGlow);
      }
      this.nightGroup.add(bedLightGroup);
    });

    const bedX = bed.x * 0.001;
    const bedZ = bed.y * 0.001;
    const bedW = Math.max(1.2, (bed.w || 1800) * 0.001);
    const bedD = Math.max(1.8, (bed.d || 2000) * 0.001);
    const rad = ((bed.rot || 0) * Math.PI) / 180;

    // 2. Compute path from bedside to nearest doorway/bathroom
    const startX = bedX + Math.cos(rad) * (bedW / 2 + 0.38);
    const startZ = bedZ + Math.sin(rad) * (bedW / 2 + 0.38);
    let endX = bedX + (-Math.sin(rad)) * (bedD / 2 + 1.45);
    let endZ = bedZ + Math.cos(rad) * (bedD / 2 + 1.45);
    if (Array.isArray(plan?.openings) && Array.isArray(plan?.walls) && Array.isArray(plan?.nodes)) {
      const nodeMap = new Map<string, any>(plan.nodes.map((n: any) => [n.id, n]));
      let bestDoorDist = Infinity;
      for (const op of plan.openings) {
        if (!/door|sliding/i.test(String(op.type || ""))) continue;
        const w = plan.walls.find((x: any) => x.id === op.wall);
        const na = w && nodeMap.get(w.a);
        const nb = w && nodeMap.get(w.b);
        if (!na || !nb) continue;
        const len = Math.hypot(nb.x - na.x, nb.y - na.y) || 1;
        const dx = ((na.x + ((nb.x - na.x) / len) * (op.pos || len / 2)) * 0.001);
        const dz = ((na.y + ((nb.y - na.y) / len) * (op.pos || len / 2)) * 0.001);
        const d = Math.hypot(dx - startX, dz - startZ);
        if (d > 0.6 && d < bestDoorDist && d < 6.5) {
          bestDoorDist = d;
          endX = startX + (dx - startX) * 0.86;
          endZ = startZ + (dz - startZ) * 0.86;
        }
      }
    }
    const midX = (startX + endX) / 2;
    const midZ = endZ;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(startX, 0.03, startZ),
      new THREE.Vector3(midX, 0.03, midZ),
      new THREE.Vector3(endX, 0.03, endZ),
    );

    // Soft glowing 2700K floor guide path ribbon
    const pathTube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, 0.022, 8, false),
      new THREE.MeshBasicMaterial({
        color: "#fbbf24",
        transparent: true,
        opacity: 0.78,
      }),
    );
    this.nightGroup.add(pathTube);

    // Sequential 2700K skirting guide light pools along the walk path
    const pathNodes: Array<{ pos: THREE.Vector3; mat: THREE.MeshBasicMaterial; beadMat: THREE.MeshBasicMaterial }> = [];
    for (let i = 0; i < 6; i++) {
      const p = curve.getPoint(i / 5);
      const nodePoolMat = new THREE.MeshBasicMaterial({
        map: warmTex,
        color: "#ffb142",
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const nodePool = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), nodePoolMat);
      nodePool.rotation.x = -Math.PI / 2;
      nodePool.position.set(p.x, 0.019, p.z);
      nodePool.renderOrder = 7;
      const beadMat = new THREE.MeshBasicMaterial({
        color: "#ffd080",
        transparent: true,
        opacity: 0.65,
      });
      const bead = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.014, 16), beadMat);
      bead.position.set(p.x, 0.022, p.z);
      this.nightGroup.add(nodePool, bead);
      pathNodes.push({ pos: p, mat: nodePoolMat, beadMat });
    }

    // Dynamic 60GHz radar sensing beam locking onto moving resident from nearest ceiling sensor
    const sensors = auditData?.radar?.sensors || [];
    const beamGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(startX, 2.5, startZ),
      new THREE.Vector3(startX, 0.6, startZ),
    ]);
    const beamMat = new THREE.LineBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: sensors.length ? 0.68 : 0.0,
    });
    const radarBeam = new THREE.Line(beamGeom, beamMat);
    this.nightGroup.add(radarBeam);

    // Moving resident avatar beacon + following 2700K skirting light pool
    const walkerGroup = new THREE.Group();
    const walkerPuck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.04, 24),
      new THREE.MeshBasicMaterial({ color: "#34d399", transparent: true, opacity: 0.9 }),
    );
    walkerPuck.position.y = 0.02;
    const walkerFloorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 1.85),
      new THREE.MeshBasicMaterial({
        map: warmTex,
        color: "#ffae42",
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    walkerFloorGlow.rotation.x = -Math.PI / 2;
    walkerFloorGlow.position.y = 0.021;
    walkerFloorGlow.renderOrder = 8;
    const walkerTorso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.75, 8, 16),
      new THREE.MeshStandardMaterial({
        color: "#fef3c7",
        emissive: "#f59e0b",
        emissiveIntensity: 0.62,
        transparent: true,
        opacity: 0.76,
        roughness: 0.4,
      }),
    );
    walkerTorso.position.y = 0.58;
    const walkerLight = new THREE.PointLight("#ffab40", 2.6, 3.8, 1.65);
    walkerLight.position.y = 0.4;
    walkerGroup.add(walkerFloorGlow, walkerPuck, walkerTorso, walkerLight);
    this.nightGroup.add(walkerGroup);

    const cells = auditData?.radar?.cells || [];
    const startedAt = performance.now();
    let lastEmit = 0;

    const animate = (now: number) => {
      if (!this.nightGroup.children.length) {
        this.nightRaf = 0;
        return;
      }
      // Smooth ping-pong 6.4s night-rise cycle
      const raw = ((now - startedAt) % 6400) / 6400;
      const t = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
      const ease = t * t * (3 - 2 * t);
      const pos = curve.getPoint(ease);
      walkerGroup.position.set(pos.x, 0, pos.z);

      // Check live HarmonyOS 60GHz radar cell coverage at walker's floor coordinate
      const wxMm = pos.x * 1000;
      const wyMm = pos.z * 1000;
      let nearest: { covered: boolean; d: number } | undefined;
      for (const c of cells) {
        const d = Math.hypot(c.x - wxMm, c.y - wyMm);
        if (d < 320 && (!nearest || d < nearest.d)) {
          nearest = { covered: c.covered, d };
        }
      }
      const inBlind = nearest ? !nearest.covered : false;
      (walkerPuck.material as THREE.MeshBasicMaterial).color.set(
        inBlind ? "#ef4444" : "#34d399",
      );
      walkerLight.intensity = inBlind ? 0.45 : 2.75;
      (walkerFloorGlow.material as THREE.MeshBasicMaterial).opacity = inBlind ? 0.22 : 0.78;
      for (const bl of bedLights) bl.intensity = inBlind ? 0.9 : 2.65;
      for (const gm of bedGlowMats) gm.opacity = inBlind ? 0.36 : 0.86;

      // Sequential skirting wave-lighting following resident steps
      for (const pn of pathNodes) {
        const dist = Math.hypot(pn.pos.x - pos.x, pn.pos.z - pos.z);
        const proximity = Math.max(0, 1 - dist / 1.45);
        pn.mat.opacity = inBlind ? 0.12 : 0.2 + proximity * 0.7;
        pn.beadMat.opacity = inBlind ? 0.3 : 0.45 + proximity * 0.55;
      }

      // Live 60GHz radar lock beam from nearest ceiling sensor
      if (sensors.length) {
        let bestS = sensors[0];
        let bestD = Infinity;
        for (const s of sensors) {
          const ds = Math.hypot(s.x * 0.001 - pos.x, s.y * 0.001 - pos.z);
          if (ds < bestD) {
            bestD = ds;
            bestS = s;
          }
        }
        const posAttr = radarBeam.geometry.getAttribute("position") as THREE.BufferAttribute;
        posAttr.setXYZ(0, bestS.x * 0.001, bestS.z * 0.001 - 0.02, bestS.y * 0.001);
        posAttr.setXYZ(1, pos.x, 0.65, pos.z);
        posAttr.needsUpdate = true;
        beamMat.color.set(inBlind ? "#ef4444" : "#34d399");
        beamMat.opacity = inBlind ? 0.35 + 0.3 * Math.abs(Math.sin(now * 0.012)) : 0.72;
      }

      if (now - lastEmit > 180) {
        lastEmit = now;
        onStatus?.({
          active: true,
          inBlindSpot: inBlind,
          text: inBlind
            ? "经过高柜遮挡盲区：顶装感应器视线受阻，建议挪开高柜遮挡"
            : "顶装感应器已感知下床走动，自动点亮 2700K 床底与地脚柔和夜灯",
        });
      }

      this.onInvalidate?.();
      this.nightRaf = requestAnimationFrame(animate);
    };
    this.nightRaf = requestAnimationFrame(animate);
  }

  public render(data: SafetyOverlayData) {
    this.group.visible = true;
    (window as any).__actiscapeSafetyOverlayActive = true;
    const tvHide = (window as any).__actiscapeThreeView || (this as any).view || (window as any).__actiscape?.three;
    if (Array.isArray(tvHide?.roomLabels)) {
      for (const sp of tvHide.roomLabels) sp.visible = false;
    }
    this.lastData = data;
    this.clear();

    if (this.visibleLayers.radar && data.radar) {
      this.renderRadarLayer(data.radar);
    }
    if (this.visibleLayers.wheelchair && data.wheelchairCircles) {
      this.renderWheelchairLayer(data.wheelchairCircles);
    }
    if (this.visibleLayers.seismic && data.toppleZones) {
      this.renderSeismicLayer(data.toppleZones);
    }
    if (this.pulseRings.length > 0) {
      this.startPulse();
    }
    if (!this.badgesVisible) {
      this.setBadgesVisible(false);
    }
  }

  private renderRadarLayer(radar: SafetyOverlayData["radar"]) {
    const covered = radar.cells.filter((c) => c.covered);
    const blind = radar.cells.filter((c) => !c.covered);
    // Seamless heat-field tiles (1.01x eliminates jarring checkerboard grid gaps!)
    const cellSizeM = (radar.cells[0]?.size || 250) * 0.001 * 1.01;
    const tileGeom = new THREE.PlaneGeometry(cellSizeM, cellSizeM);
    tileGeom.rotateX(-Math.PI / 2);

    const dummy = new THREE.Object3D();
    if (covered.length > 0) {
      const matOk = new THREE.MeshBasicMaterial({
        color: "#5c7c72",
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      });
      const meshOk = new THREE.InstancedMesh(tileGeom.clone(), matOk, covered.length);
      covered.forEach((c, i) => {
        dummy.position.set(c.x * 0.001, 0.013, c.y * 0.001);
        dummy.updateMatrix();
        meshOk.setMatrixAt(i, dummy.matrix);
      });
      meshOk.instanceMatrix.needsUpdate = true;
      this.group.add(meshOk);
    }

    if (blind.length > 0) {
      const matBlind = new THREE.MeshBasicMaterial({
        color: "#ef4444",
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const meshBlind = new THREE.InstancedMesh(
        tileGeom.clone(),
        matBlind,
        blind.length,
      );
      blind.forEach((c, i) => {
        dummy.position.set(c.x * 0.001, 0.016, c.y * 0.001);
        dummy.updateMatrix();
        meshBlind.setMatrixAt(i, dummy.matrix);
      });
      meshBlind.instanceMatrix.needsUpdate = true;
      this.group.add(meshBlind);

      // 3D volumetric crimson-amber blind-spot shadow prisms for occluded cells
      const prismGeom = new THREE.BoxGeometry(cellSizeM * 0.84, 0.24, cellSizeM * 0.84);
      const prismMat = new THREE.MeshBasicMaterial({
        color: "#f97316",
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const meshPrism = new THREE.InstancedMesh(prismGeom, prismMat, blind.length);
      blind.forEach((c, i) => {
        dummy.position.set(c.x * 0.001, 0.13, c.y * 0.001);
        dummy.updateMatrix();
        meshPrism.setMatrixAt(i, dummy.matrix);
      });
      meshPrism.instanceMatrix.needsUpdate = true;
      this.group.add(meshPrism);
    }
    tileGeom.dispose();

    // Render HarmonyOS 4D mmWave ceiling hardware pucks + 60GHz FOV cones + animated scan waves
    const okCoverage = radar.coverageRatio >= 0.85;
    const waveColor = okCoverage ? "#8c5a3c" : "#a63a2b";

    const tvRef = (window as any).__actiscapeThreeView || (this as any).view || (window as any).__actiscape?.three;
    if (tvRef?.renderer) {
      tvRef.renderer.localClippingEnabled = true;
    }
    const planNodes: Array<{ x: number; y: number }> = tvRef?.plan?.nodes || [];
    const minXm = planNodes.length ? Math.min(...planNodes.map((n) => n.x)) * 0.001 + 0.06 : -50;
    const maxXm = planNodes.length ? Math.max(...planNodes.map((n) => n.x)) * 0.001 - 0.06 : 50;
    const minZm = planNodes.length ? Math.min(...planNodes.map((n) => n.y)) * 0.001 + 0.06 : -50;
    const maxZm = planNodes.length ? Math.max(...planNodes.map((n) => n.y)) * 0.001 - 0.06 : 50;
    const radarClipPlanes = planNodes.length >= 3
      ? [
          new THREE.Plane(new THREE.Vector3(1, 0, 0), -minXm),
          new THREE.Plane(new THREE.Vector3(-1, 0, 0), maxXm),
          new THREE.Plane(new THREE.Vector3(0, 0, 1), -minZm),
          new THREE.Plane(new THREE.Vector3(0, 0, -1), maxZm),
        ]
      : undefined;

    // Build fast 2D interior cell lookup from radar.cells (exact polygon union of all rooms, including L-notches!)
    const cellPtsM = radar.cells.map((c) => ({ x: c.x * 0.001, z: c.y * 0.001 }));
    const cellHalfM = Math.max(0.16, ((radar.cells[0]?.size || 250) * 0.001) * 0.78);
    const isInsideFloorPolygon = (px: number, pz: number): boolean => {
      if (!cellPtsM.length) return true;
      for (let k = 0; k < cellPtsM.length; k++) {
        const cp = cellPtsM[k];
        if (Math.abs(cp.x - px) <= cellHalfM && Math.abs(cp.z - pz) <= cellHalfM) return true;
      }
      return false;
    };
    const maxRayInsideFloorM = (ox: number, oz: number, cosA: number, sinA: number, capM: number): number => {
      if (!cellPtsM.length) return capM;
      let lastInside = 0.25;
      for (let d = 0.25; d <= capM; d += 0.14) {
        if (isInsideFloorPolygon(ox + cosA * d, oz + sinA * d)) {
          lastInside = d;
        } else {
          break;
        }
      }
      return Math.max(0.28, lastInside - 0.10);
    };

    // Keep total visual cones crisp and uncluttered (render up to 8 well-spaced primary pucks visually while heat-field uses full array)
    const visualSensors: typeof radar.sensors = [];
    for (const cand of radar.sensors) {
      if (visualSensors.length >= 8) break;
      if (!visualSensors.some((v) => Math.hypot(v.x - cand.x, v.y - cand.y) < 2200)) {
        visualSensors.push(cand);
      }
    }

    visualSensors.forEach((s, idx) => {
      const sx = s.x * 0.001;
      const sy = s.z * 0.001;
      const sz = s.y * 0.001;
      let minBoundaryRadiusM = 1.95;
      for (let a = 0; a < 360; a += 22.5) {
        const radA = (a * Math.PI) / 180;
        const rHit = maxRayInsideFloorM(sx, sz, Math.cos(radA), Math.sin(radA), 2.05);
        if (rHit < minBoundaryRadiusM) minBoundaryRadiusM = rHit;
      }
      minBoundaryRadiusM = Math.max(0.32, minBoundaryRadiusM);

      // Industrial matte-white HarmonyOS ceiling sensor housing (3D-draggable!)
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.125, 0.044, 28),
        new THREE.MeshStandardMaterial({
          color: "#f8fafc",
          roughness: 0.28,
          metalness: 0.2,
        }),
      );
      housing.position.set(sx, sy, sz);
      housing.userData.radarSensorId = s.id;
      housing.userData.isOverlay = true;
      this.group.add(housing);

      // Glowing cyan/emerald HarmonyOS indicator ring underneath puck
      const ledRing = new THREE.Mesh(
        new THREE.RingGeometry(0.068, 0.092, 32),
        new THREE.MeshBasicMaterial({
          color: waveColor,
          side: THREE.DoubleSide,
        }),
      );
      ledRing.rotation.x = -Math.PI / 2;
      ledRing.position.set(sx, sy - 0.023, sz);
      ledRing.userData.radarSensorId = s.id;
      ledRing.userData.isOverlay = true;
      this.group.add(ledRing);

      // Animated expanding 60GHz mmWave scan rings
      for (let p = 0; p < 2; p++) {
        const pulseMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.11, 0.135, 36),
          new THREE.MeshBasicMaterial({
            color: waveColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
            clippingPlanes: radarClipPlanes,
          }),
        );
        pulseMesh.rotation.x = -Math.PI / 2;
        pulseMesh.position.set(sx, sy - 0.024, sz);
        this.group.add(pulseMesh);
        pulseMesh.userData.maxScale = Math.max(1.2, minBoundaryRadiusM / 0.135);
        this.pulseRings.push({ mesh: pulseMesh, baseRadius: 0.12, phase: p * 0.5 + idx * 0.17 });
      }

      // Subtle translucent FOV wireframe rays
      const rayVerts: number[] = [];
      const halfFov = Math.min(180, (s.fovDeg || 130) / 2);
      const reachM = Math.min(3.3, (s.maxRangeMm || 6800) * 0.001 * 0.5);
      const angles =
        halfFov >= 175
          ? [0, 60, 120, 180, 240, 300, 360]
          : [
              s.aimDeg - halfFov,
              s.aimDeg - halfFov * 0.5,
              s.aimDeg,
              s.aimDeg + halfFov * 0.5,
              s.aimDeg + halfFov,
            ];
      const arcPts: THREE.Vector3[] = [];
      for (const deg of angles) {
        const rad = (deg * Math.PI) / 180;
        const cosR = Math.cos(rad);
        const sinR = Math.sin(rad);
        const rayLen = maxRayInsideFloorM(sx, sz, cosR, sinR, Math.min(reachM, 2.35));
        const tx = sx + cosR * rayLen;
        const tz = sz + sinR * rayLen;
        rayVerts.push(sx, sy - 0.015, sz, tx, 0.04, tz);
        arcPts.push(new THREE.Vector3(tx, 0.04, tz));
      }
      for (let i = 0; i < arcPts.length - 1; i++) {
        rayVerts.push(
          arcPts[i].x,
          arcPts[i].y,
          arcPts[i].z,
          arcPts[i + 1].x,
          arcPts[i + 1].y,
          arcPts[i + 1].z,
        );
      }
      const lineGeom = new THREE.BufferGeometry();
      lineGeom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(rayVerts, 3),
      );
      const frustumLines = new THREE.LineSegments(
        lineGeom,
        new THREE.LineBasicMaterial({
          color: waveColor,
          transparent: true,
          opacity: 0.42,
        }),
      );
      this.group.add(frustumLines);

      // Holographic 3D volumetric 60GHz mmWave scan cone + rotating radar sweep sector
      const coneH = Math.max(1.2, sy - 0.05);
      const coneR = Math.min(1.85, reachM * 0.62, minBoundaryRadiusM);
      const volCone = new THREE.Mesh(
        new THREE.ConeGeometry(coneR, coneH, 36, 1, true),
        new THREE.MeshBasicMaterial({
          color: waveColor,
          transparent: true,
          opacity: 0.075,
          side: THREE.DoubleSide,
          depthWrite: false,
          clippingPlanes: radarClipPlanes,
        }),
      );
      volCone.position.set(sx, sy - coneH / 2 - 0.02, sz);
      this.group.add(volCone);

      const sweepPivot = new THREE.Group();
      sweepPivot.position.set(sx, 0, sz);
      const sweepSector = new THREE.Mesh(
        new THREE.ConeGeometry(coneR * 0.98, coneH, 16, 1, true, 0, Math.PI * 0.28),
        new THREE.MeshBasicMaterial({
          color: "#b08463",
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
          clippingPlanes: radarClipPlanes,
        }),
      );
      sweepSector.position.set(0, sy - coneH / 2 - 0.02, 0);
      const floorSweep = new THREE.Mesh(
        new THREE.CircleGeometry(coneR * 0.98, 18, 0, Math.PI * 0.28),
        new THREE.MeshBasicMaterial({
          color: "#8c5a3c",
          transparent: true,
          opacity: 0.19,
          side: THREE.DoubleSide,
          depthWrite: false,
          clippingPlanes: radarClipPlanes,
        }),
      );
      floorSweep.rotation.x = -Math.PI / 2;
      floorSweep.position.set(0, 0.022, 0);
      sweepPivot.add(sweepSector, floorSweep);
      this.group.add(sweepPivot);
      this.sweepCones.push({ obj: sweepPivot, speed: 1.15 + (idx % 3) * 0.18 });

      // In default "hazards" mode show at most 1 summary badge; in "all" mode show per-sensor if <= 2
      if (idx === 0 || (this.badgeMode === "all" && radar.sensors.length <= 2)) {
        const cleanSensorName = String(s.name || "顶装人体感应器")
          .replace(/华为|鸿蒙|60GHz|毫米波|4D/gi, "")
          .replace(/防跌倒雷达|雷达|康养传感器/g, "顶装感应器")
          .trim() || "顶装感应器";
        const badgeText =
          radar.sensors.length > 1 && idx === 0
            ? `全屋顶装人体感应｜有效覆盖 ${(radar.coverageRatio * 100).toFixed(1)}%`
            : `${cleanSensorName}｜覆盖 ${(radar.coverageRatio * 100).toFixed(1)}%`;
        const badge = makeVectorBadge(
          "radar",
          badgeText,
          okCoverage ? "rgba(6, 78, 59, 0.9)" : "rgba(127, 29, 29, 0.92)",
          okCoverage ? "rgba(52, 211, 153, 0.85)" : "rgba(248, 113, 113, 0.85)",
          okCoverage ? "#34d399" : "#fca5a5",
        );
        badge.position.set(sx, this.staggerBadgeY(sx, sy + 0.24, sz), sz);
        this.group.add(badge);
      }
    });
  }

  private renderWheelchairLayer(
    circles: SafetyOverlayData["wheelchairCircles"],
  ) {
    for (const c of circles) {
      const cx = c.x * 0.001;
      const cz = c.y * 0.001;
      const reqRadiusM = (c.requiredDiameterMm / 2) * 0.001;
      const actualRadiusM = Math.max(0.2, (c.maxDiameterMm / 2) * 0.001);

      // Outer required Ø1500mm turning ring in muted architectural sage / terracotta
      const reqRing = new THREE.Mesh(
        new THREE.RingGeometry(reqRadiusM - 0.024, reqRadiusM, 64),
        new THREE.MeshBasicMaterial({
          color: c.passed ? "#6e8577" : "#a63a2b",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: c.passed ? 0.46 : 0.62,
          depthWrite: false,
        }),
      );
      reqRing.rotation.x = -Math.PI / 2;
      reqRing.position.set(cx, 0.025, cz);
      this.group.add(reqRing);

      // Soft inner disc showing actual unobstructed turning circle
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(Math.min(reqRadiusM, actualRadiusM), 48),
        new THREE.MeshBasicMaterial({
          color: c.passed ? "#6e8577" : "#a63a2b",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: c.passed ? 0.09 : 0.15,
          depthWrite: false,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(cx, 0.022, cz);
      this.group.add(disc);

      // Hairline architectural crosshairs indicating 360-degree turning diameter
      const arm = Math.min(reqRadiusM, actualRadiusM) * 0.68;
      const crossPts = [
        new THREE.Vector3(cx - arm, 0.027, cz),
        new THREE.Vector3(cx + arm, 0.027, cz),
        new THREE.Vector3(cx, 0.027, cz - arm),
        new THREE.Vector3(cx, 0.027, cz + arm),
      ];
      const cross = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(crossPts),
        new THREE.LineBasicMaterial({
          color: c.passed ? "#8c5a3c" : "#a63a2b",
          transparent: true,
          opacity: 0.28,
        }),
      );
      this.group.add(cross);

      if (!c.passed || this.badgeMode === "all") {
        const label = makeVectorBadge(
          "wheelchair",
          c.passed
            ? `轮椅转身宽裕 ${(c.maxDiameterMm / 1000).toFixed(2)}m`
            : `轮椅转身偏窄 ${(c.maxDiameterMm / 1000).toFixed(2)}m（需 ${(c.requiredDiameterMm / 1000).toFixed(2)}m）`,
          c.passed ? "rgba(6, 78, 59, 0.9)" : "rgba(153, 27, 27, 0.92)",
          c.passed ? "rgba(52, 211, 153, 0.85)" : "rgba(252, 165, 165, 0.85)",
          c.passed ? "#34d399" : "#fca5a5",
        );
        label.position.set(cx, this.staggerBadgeY(cx, 0.45, cz), cz);
        this.group.add(label);
      }
    }
  }

  private renderWallAnchorBrackets(z: SafetyOverlayData["toppleZones"][number]) {
    if (z.polygon.length < 2) return;
    const p0 = z.polygon[0];
    const p1 = z.polygon[1];
    const ax = p0.x * 0.001;
    const az = p0.y * 0.001;
    const bx = p1.x * 0.001;
    const bz = p1.y * 0.001;
    const edgeDx = bx - ax;
    const edgeDz = bz - az;
    const edgeLen = Math.hypot(edgeDx, edgeDz);
    if (edgeLen < 0.2) return;
    const yaw = Math.atan2(-edgeDz, edgeDx);
    const topY = z.heightMm * 0.001 + 0.012;

    const steelMat = new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.28,
      metalness: 0.85,
    });
    const boltMat = new THREE.MeshBasicMaterial({ color: "#8c5a3c" });

    // Mount two visible brushed-steel L-bracket wall-anchor fasteners along cabinet top edge
    for (const t of [0.24, 0.76]) {
      const mx = ax + edgeDx * t;
      const mz = az + edgeDz * t;
      const bracket = new THREE.Group();
      bracket.position.set(mx, topY, mz);
      bracket.rotation.y = yaw;

      // Horizontal flange gripping top of cabinet
      const hFlange = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.014, 0.11), steelMat);
      hFlange.position.set(0, 0.007, 0.035);
      bracket.add(hFlange);

      // Vertical flange bolted into structural wall
      const vFlange = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.016), steelMat);
      vFlange.position.set(0, 0.055, -0.018);
      bracket.add(vFlange);

      // Emerald anchor status bolt indicator
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), boltMat);
      bolt.position.set(0, 0.018, 0.045);
      bracket.add(bolt);

      this.group.add(bracket);
    }
  }

  private renderSeismicLayer(zones: SafetyOverlayData["toppleZones"]) {
    for (const z of zones) {
      if (z.polygon.length < 3) continue;
      const cx =
        (z.polygon.reduce((acc, p) => acc + p.x, 0) / z.polygon.length) * 0.001;
      const cz =
        (z.polygon.reduce((acc, p) => acc + p.y, 0) / z.polygon.length) * 0.001;

      if (/淋浴|花洒|落地灯|台灯|台盆|绿植|盆栽|植物|造型板|装饰画|挂画|窗帘|shower|lamp|light|plant|panel|art/i.test(z.furnitureName || "")) {
        continue;
      }
      if (z.anchored) {
        this.renderWallAnchorBrackets(z);
        if (this.badgeMode === "all") {
          const mx = ((z.polygon[0].x + z.polygon[1].x) / 2) * 0.001;
          const mz = ((z.polygon[0].y + z.polygon[1].y) / 2) * 0.001;
          const anchorBadge = makeVectorBadge(
            "anchor",
            `${z.furnitureName.replace(/（.*?）/g, "").trim()} ｜已靠墙固定`,
            "rgba(15, 45, 92, 0.92)",
            "rgba(96, 165, 250, 0.85)",
            "#60a5fa",
          );
          anchorBadge.position.set(
            mx,
            this.staggerBadgeY(mx, z.heightMm * 0.001 + 0.28, mz),
            mz,
          );
          this.group.add(anchorBadge);
        }
        continue;
      }

      const isCritical =
        z.hazardCodes.includes("SEISMIC_TOPPLE_BED_HAZARD") ||
        z.hazardCodes.includes("SEISMIC_TOPPLE_EXIT_BLOCKED");

      // Quad mesh on floor showing exact toppling trajectory
      const positions: number[] = [];
      for (let i = 1; i < z.polygon.length - 1; i++) {
        const p0 = z.polygon[0];
        const p1 = z.polygon[i];
        const p2 = z.polygon[i + 1];
        positions.push(
          p0.x * 0.001,
          0.026,
          p0.y * 0.001,
          p1.x * 0.001,
          0.026,
          p1.y * 0.001,
          p2.x * 0.001,
          0.026,
          p2.y * 0.001,
        );
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      geom.computeVertexNormals();
      const shadowMesh = new THREE.Mesh(
        geom,
        new THREE.MeshBasicMaterial({
          color: isCritical ? "#a63a2b" : "#b08463",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isCritical ? 0.38 : 0.24,
          depthWrite: false,
        }),
      );
      this.group.add(shadowMesh);

      // Outline border of topple sweep zone
      const borderPts = [...z.polygon, z.polygon[0]].map(
        (p) => new THREE.Vector3(p.x * 0.001, 0.031, p.y * 0.001),
      );
      const borderLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(borderPts),
        new THREE.LineBasicMaterial({
          color: isCritical ? "#a63a2b" : "#8c5a3c",
        }),
      );
      this.group.add(borderLine);

      const cleanName = z.furnitureName.replace(/（.*?）/g, "").trim() || z.furnitureName;
      const isBed = z.hazardCodes.includes("SEISMIC_TOPPLE_BED_HAZARD");
      const isExit = z.hazardCodes.includes("SEISMIC_TOPPLE_EXIT_BLOCKED");
      const tag = isBed
        ? `砸床高危 · ${cleanName} （待靠墙固定）`
        : isExit
          ? `堵门高危 · ${cleanName} （待靠墙固定）`
          : `倾覆预警 · ${cleanName} (高宽比 ${z.slenderness})`;
      const badge = makeVectorBadge(
        isCritical ? "danger" : "warn",
        tag,
        isCritical ? "rgba(127, 29, 29, 0.92)" : "rgba(120, 53, 15, 0.92)",
        isCritical ? "rgba(248, 113, 113, 0.88)" : "rgba(251, 191, 36, 0.88)",
        isCritical ? "#fca5a5" : "#fcd34d",
      );
      const baseH = Math.min(1.85, z.heightMm * 0.00058 + 0.42);
      badge.position.set(cx, this.staggerBadgeY(cx, baseH, cz), cz);
      this.group.add(badge);
    }
  }
}
