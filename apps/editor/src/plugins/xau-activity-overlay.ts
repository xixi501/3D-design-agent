import * as THREE from "three";
import {
  compileUniversalAuXau,
  type DailyScriptStep,
  type UniversalExecutableUnitSpec,
  checkScene,
  detectRooms,
  wallGeometry,
  type Furniture,
  type Plan,
} from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";
import { ensureHeroAssets, heroAssetFor } from "../modeling/hero-assets.js";

export interface XauPatrolLiveStatus {
  playing: boolean;
  progress: number;
  speed: 1 | 2;
  followCamera: boolean;
  roleKind: "human" | "wheelchair" | "robot";
  roleLabel: string;
  currentFloor: 1 | 2;
  blocked: boolean;
  blockedMessage?: string;
  doorsOpenedCount: number;
  activeStepIndex: number;
  activeStep?: DailyScriptStep;
  scriptSteps: DailyScriptStep[];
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

function makeBadgeSprite(
  _code: string,
  title: string,
  sub: string,
  blocked: boolean,
): { sprite: THREE.Sprite; tex: THREE.Texture; mat: THREE.SpriteMaterial } {
  const shortTitle = title.includes("｜") ? title.split("｜").pop()!.trim() : title;
  const statusWord = blocked ? "待微调" : "顺畅";
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 84;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, c.width, c.height);

  const bg = blocked ? "rgba(252, 243, 241, 0.95)" : "rgba(250, 249, 245, 0.95)";
  const border = blocked ? "rgba(166, 58, 43, 0.65)" : "rgba(140, 90, 60, 0.38)";
  const pillW = 452;
  const pillH = 62;
  const x = (c.width - pillW) / 2;
  const y = (c.height - pillH) / 2;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 14);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = blocked ? "#a63a2b" : "#3f624d";
  ctx.beginPath();
  ctx.arc(x + 22, y + pillH / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#18181b";
  ctx.font = "600 22px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(shortTitle, x + 38, y + pillH / 2 + 1, pillW - 124);

  ctx.fillStyle = blocked ? "#a63a2b" : "#3f624d";
  ctx.font = "500 18px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(statusWord, x + pillW - 18, y + pillH / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.46, 0.25, 1);
  sprite.renderOrder = 26;
  return { sprite, tex, mat };
}

function makeStepNodeSprite(stepNum: number, blocked: boolean): {
  sprite: THREE.Sprite;
  tex: THREE.Texture;
  mat: THREE.SpriteMaterial;
} {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = blocked ? "#a63a2b" : "#8c5a3c";
  ctx.beginPath();
  ctx.arc(48, 48, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#faf9f5";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#faf9f5";
  ctx.font = "600 36px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(stepNum), 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.34, 0.34, 1);
  sprite.renderOrder = 27;
  return { sprite, tex, mat };
}

export class XauActivityOverlayController {
  public readonly group = new THREE.Group();
  private three: ThreeView;
  private enabled = false;
  private currentFloorMode: "all" | "exploded" | "1" | "2" | 1 | 2 = "all";
  private currentFloorElevM = 3.2;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];
  private lastPlan?: Plan;
  public lastStats = { xauCount: 0, flowCount: 0, envelopeCount: 0, blockedCount: 0 };
  private onStatsChange?: (stats: { xauCount: number; flowCount: number; envelopeCount: number; blockedCount: number }) => void;

  constructor(three: ThreeView, onStatsChange?: (stats: { xauCount: number; flowCount: number; envelopeCount: number; blockedCount: number }) => void) {
    (window as any).__actiscapeXauOverlay = this;
    this.three = three;
    this.onStatsChange = onStatsChange;
    this.group.name = "actiscape-xau-activity-overlay";
    this.group.visible = false;
    three.scene.add(this.group);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean, plan?: Plan) {
    this.enabled = on;
    this.group.visible = on;
    const show1FLbl = !on && (this.three as any).labelsEnabled !== false && this.three.root.visible;
    for (const sp of ((this.three as any).roomLabels || [])) sp.visible = show1FLbl;
    (window as any).__actiscapeMultiFloor3D?.setRoomLabelsVisible?.(!on);
    if (plan) this.lastPlan = plan;
    if (on && this.lastPlan) {
      this.rebuild(this.lastPlan);
    }
    this.three.invalidate();
  }

  public syncFromPlan(plan: Plan) {
    this.lastPlan = plan;
    if (this.enabled) {
      this.rebuild(plan);
    }
  }

  public setFloorViewMode(mode: "all" | "exploded" | "1" | "2" | 1 | 2, elevM = 3.2) {
    this.currentFloorMode = mode;
    this.currentFloorElevM = elevM;
    const m = String(mode);
    for (const child of this.group.children) {
      const fl = Number(child.userData?.devFloor || 1);
      const baseY = typeof child.userData?.baseY === "number" ? child.userData.baseY : 0;
      if (m === "1") {
        child.visible = fl === 1;
        child.position.y = baseY;
      } else if (m === "2") {
        child.visible = fl === 2;
        child.position.y = baseY - elevM;
      } else if (m === "exploded") {
        child.visible = true;
        child.position.y = fl === 2 ? baseY + 2.55 : baseY;
      } else {
        child.visible = true;
        child.position.y = baseY;
      }
    }
    this.three.invalidate();
  }

  public clear() {
    this.group.clear();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    this.geos = [];
    this.mats = [];
    this.texs = [];
  }

  private tg = <T extends THREE.BufferGeometry>(g: T): T => {
    this.geos.push(g);
    return g;
  };
  private tm = <T extends THREE.Material>(m: T): T => {
    this.mats.push(m);
    return m;
  };
  private tt = <T extends THREE.Texture>(t: T): T => {
    this.texs.push(t);
    return t;
  };

  private inferUnitsAndFlows(plan: Plan, floorNum: 1 | 2): {
    units: ExecutableActivityUnitSpec[];
    flows: ActivityFlowPathSpec[];
    steps: DailyScriptStep[];
  } {
    const rootPlan = this.lastPlan || plan;
    const compiled = compileUniversalAuXau(rootPlan);
    const units = compiled.units
      .filter((u) => (u.floor || 1) === floorNum)
      .map((u) => ({
        id: u.id,
        code: u.xauCode || u.code,
        title: u.title,
        category: u.category,
        floor: u.floor,
        bounds: u.bounds,
        anchorIds: u.anchorIds,
        harmonyMode: u.harmonyMode,
        contracts: u.contracts,
        status: u.status,
        blockedReason: u.blockedReason,
      }));
    const flows = compiled.flows
      .filter((f) => (f.floor || 1) === floorNum)
      .map((f) => ({
        id: f.id,
        label: f.label,
        floor: f.floor,
        points: f.points,
        clearanceMm: f.clearanceMm,
        status: f.status,
      }));
    const steps = (compiled.scriptSteps || []).filter((s) => s.floor === floorNum);
    return { units, flows, steps };
  }

  private renderFloorLayer(plan: Plan, floorNum: 1 | 2, baseY: number): {
    xauCount: number;
    flowCount: number;
    envelopeCount: number;
    blockedCount: number;
  } {
    const floorRoot = new THREE.Group();
    floorRoot.userData = { devFloor: floorNum, baseY };
    floorRoot.position.y = baseY;

    const report = checkScene(plan);
    const blockedObjIds = new Set<string>();
    const issueReasonsByObj = new Map<string, string>();
    let hasGlobalFlowBlock = false;

    for (const iss of report.issues || []) {
      const sev = (iss as any).severity;
      if (sev === "info") continue;
      const code = String(iss.code || "");
      if (
        code === "OPENABLE_FRONT_BLOCKED" ||
        code === "DOOR_BLOCKED" ||
        code === "PASSAGE_TOO_NARROW" ||
        code === "WHEELCHAIR_TURNING_BLOCKED" ||
        code.startsWith("SEISMIC_TOPPLE") ||
        code === "SENSOR_BLIND_SPOT" ||
        code === "FURNITURE_OVERLAP" ||
        code === "POSSIBLE_OVERLAP"
      ) {
        if (code === "PASSAGE_TOO_NARROW" || code === "WHEELCHAIR_TURNING_BLOCKED" || code === "SEISMIC_TOPPLE_EXIT_BLOCKED") {
          hasGlobalFlowBlock = true;
        }
        for (const oid of iss.objectIds || []) {
          blockedObjIds.add(oid);
          if (!issueReasonsByObj.has(oid)) {
            issueReasonsByObj.set(oid, iss.message || code);
          }
        }
      }
    }

    const { units, flows, steps } = this.inferUnitsAndFlows(plan, floorNum);
    let blockedCount = 0;
    const placedBadgeCenters: Array<[number, number]> = [];

    // 1. Render XAU Territory Zones + Floating Contract Capsules
    for (const u of units) {
      const hitAnchor = (u.anchorIds || []).find((id) => blockedObjIds.has(id));
      const isBlocked = u.status === "blocked" || Boolean(hitAnchor) || (hasGlobalFlowBlock && u.category === "eldercare");
      if (isBlocked) blockedCount++;

      const reason =
        u.blockedReason ||
        (hitAnchor ? issueReasonsByObj.get(hitAnchor) : undefined) ||
        (isBlocked ? "存在动线或开合阻断，待自愈优化" : `✓ ${u.contracts.slice(0, 2).join("  |  ")}`);

      const cx = (u.bounds.x + u.bounds.w / 2) / 1000;
      const cz = (u.bounds.y + u.bounds.d / 2) / 1000;
      const w = Math.max(0.8, u.bounds.w / 1000);
      const d = Math.max(0.8, u.bounds.d / 1000);

      // Translucent territory mat
      const zoneMat = this.tm(
        new THREE.MeshBasicMaterial({
          color: isBlocked ? "#a63a2b" : "#5c7a67",
          transparent: true,
          opacity: isBlocked ? 0.14 : 0.07,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const zonePlane = new THREE.Mesh(this.tg(new THREE.PlaneGeometry(w, d)), zoneMat);
      zonePlane.rotation.x = -Math.PI / 2;
      zonePlane.position.set(cx, 0.026, cz);
      floorRoot.add(zonePlane);

      // Crisp territory border loop
      const hw = w / 2;
      const hd = d / 2;
      const borderPts = [
        new THREE.Vector3(cx - hw, 0.03, cz - hd),
        new THREE.Vector3(cx + hw, 0.03, cz - hd),
        new THREE.Vector3(cx + hw, 0.03, cz + hd),
        new THREE.Vector3(cx - hw, 0.03, cz + hd),
        new THREE.Vector3(cx - hw, 0.03, cz - hd),
      ];
      const borderLine = new THREE.Line(
        this.tg(new THREE.BufferGeometry().setFromPoints(borderPts)),
        this.tm(
          new THREE.LineBasicMaterial({
            color: isBlocked ? "#a63a2b" : "#6f8a78",
            transparent: true,
            opacity: 0.78,
          }),
        ),
      );
      floorRoot.add(borderLine);

      // Floating warm-ivory zone card with X/Z/Y anti-stacking separation for compact single rooms
      const subText = isBlocked ? `待调整：${String(reason).slice(0, 26)}` : String(reason).slice(0, 32);
      const badge = makeBadgeSprite(u.code, u.title, subText, isBlocked);
      this.tt(badge.tex);
      this.tm(badge.mat);
      // Anchor card above its primary furniture centroid (spreading cards naturally across Bed, Wardrobe, Chair)
      const anchorFurns = (plan.furniture || []).filter((f) => (u.anchorIds || []).includes(f.id));
      let bx = anchorFurns.length ? anchorFurns.reduce((s, f) => s + f.x, 0) / anchorFurns.length / 1000 : cx;
      let bz = anchorFurns.length ? anchorFurns.reduce((s, f) => s + f.y, 0) / anchorFurns.length / 1000 : cz;
      let by = 2.38;
      const placedOnFloor: Array<{ x: number; y: number; z: number }> = ((floorRoot as any)._placedCards ||= []);
      for (let att = 0; att < 8; att++) {
        const hit = placedOnFloor.find((p) => Math.hypot(p.x - bx, p.z - bz) < 2.65 && Math.abs(p.y - by) < 0.56);
        if (!hit) break;
        const angle = (placedOnFloor.length * 2.09) + att * 0.95;
        bx += Math.cos(angle) * 0.55;
        bz += Math.sin(angle) * 0.55;
        by += 0.58;
      }
      placedOnFloor.push({ x: bx, y: by, z: bz });
      badge.sprite.position.set(bx, by, bz);
      floorRoot.add(badge.sprite);
    }

    // 2. Render Human Activity Flow Ribbons + Directional Chevrons + Step Nodes
    for (const fl of flows) {
      if (!fl.points || fl.points.length < 2) continue;
      const flowBlocked = fl.status === "blocked" || hasGlobalFlowBlock;
      const flowColor = flowBlocked ? "#a63a2b" : "#8c5a3c";

      for (let i = 0; i < fl.points.length - 1; i++) {
        const [x0, y0] = fl.points[i];
        const [x1, y1] = fl.points[i + 1];
        const p0 = new THREE.Vector3(x0 / 1000, 0.034, y0 / 1000);
        const p1 = new THREE.Vector3(x1 / 1000, 0.034, y1 / 1000);
        const segVec = p1.clone().sub(p0);
        const segLen = segVec.length();
        if (segLen < 0.15) continue;

        // Glowing floor ribbon strip
        const mid = p0.clone().addScaledVector(segVec, 0.5);
        const yaw = Math.atan2(segVec.x, segVec.z);
        const ribbon = new THREE.Mesh(
          this.tg(new THREE.PlaneGeometry(0.22, segLen)),
          this.tm(
            new THREE.MeshBasicMaterial({
              color: flowColor,
              transparent: true,
              opacity: 0.34,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          ),
        );
        ribbon.rotation.order = "YXZ";
        ribbon.rotation.y = yaw;
        ribbon.rotation.x = -Math.PI / 2;
        ribbon.position.copy(mid);
        floorRoot.add(ribbon);

        // Subtle directional chevrons spaced cleanly every 1.45m along A* corridors
        if (segLen >= 0.72) {
          const arrowCount = Math.max(1, Math.floor(segLen / 1.45));
          for (let a = 1; a <= arrowCount; a++) {
            const t = a / (arrowCount + 1);
            const ap = p0.clone().addScaledVector(segVec, t);
            const cone = new THREE.Mesh(
              this.tg(new THREE.ConeGeometry(0.075, 0.19, 12)),
              this.tm(new THREE.MeshBasicMaterial({ color: "#faf9f5", transparent: true, opacity: 0.9 })),
            );
            cone.position.set(ap.x, 0.042, ap.z);
            cone.rotation.order = "YXZ";
            cone.rotation.y = yaw;
            cone.rotation.x = Math.PI / 2;
            floorRoot.add(cone);
          }
        }
      }
    }

    // Place numbered badges ONLY at real Daily Living Script stops (never cluttering A* corner vertices)
    for (const step of steps) {
      const [sx, sy] = step.anchorPointMm;
      const node = makeStepNodeSprite(step.order, !step.reachable);
      this.tt(node.tex);
      this.tm(node.mat);
      node.sprite.position.set(sx / 1000, 0.28, sy / 1000);
      floorRoot.add(node.sprite);
    }

    // 3. Render Dynamic Door Swing & Cabinet/Drawer/Chair Action Envelopes (openEnvelope)
    let envelopeCount = 0;
    const geo = wallGeometry(plan);
    for (const op of plan.openings || []) {
      if (op.type !== "door" && op.type !== "double") continue;
      const wall = geo.walls.get(op.wallId);
      if (!wall) continue;
      const doorW = Math.max(0.65, Math.min(1.15, (op.width || 900) / 1000));
      const tRatio = wall.len > 1 ? op.offset / wall.len : 0.5;
      const ox = (wall.a.x + (wall.b.x - wall.a.x) * tRatio) / 1000;
      const oz = (wall.a.y + (wall.b.y - wall.a.y) * tRatio) / 1000;
      const wallAngle = -Math.atan2(wall.u.y, wall.u.x);
      const isDoorBlocked = blockedObjIds.has(op.id);
      if (isDoorBlocked) blockedCount++;

      const sector = new THREE.Mesh(
        this.tg(new THREE.CircleGeometry(doorW, 24, 0, Math.PI / 2)),
        this.tm(
          new THREE.MeshBasicMaterial({
            color: isDoorBlocked ? "#a63a2b" : "#5c7c72",
            transparent: true,
            opacity: isDoorBlocked ? 0.46 : 0.22,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      sector.rotation.x = -Math.PI / 2;
      sector.rotation.z = wallAngle;
      sector.position.set(ox, 0.032, oz);
      floorRoot.add(sector);
      envelopeCount++;
    }

    for (const f of plan.furniture || []) {
      const fk = String(f.key || f.type || "").toLowerCase();
      const isCabinetOrOpenable =
        Boolean((f as any).cab) ||
        /wardrobe|cab|dresser|nightstand|sideboard|bookshelf|vanity|fridge|washer/.test(fk);
      const isChair = /chair|stool/.test(fk) && !/wheelchair/.test(fk);
      if (!isCabinetOrOpenable && !isChair) continue;

      const envDepth = isCabinetOrOpenable ? 0.56 : 0.46;
      const fw = Math.max(0.42, (f.w || 600) / 1000);
      const fd = Math.max(0.4, (f.d || 550) / 1000);
      const yaw = -((f.rot || 0) * Math.PI) / 180;
      const isItemBlocked = blockedObjIds.has(f.id);
      if (isItemBlocked) blockedCount++;

      const envGroup = new THREE.Group();
      envGroup.position.set(f.x / 1000, 0.031, f.y / 1000);
      envGroup.rotation.y = yaw;

      const envMesh = new THREE.Mesh(
        this.tg(new THREE.PlaneGeometry(fw * 0.94, envDepth)),
        this.tm(
          new THREE.MeshBasicMaterial({
            color: isItemBlocked ? "#a63a2b" : isCabinetOrOpenable ? "#8c5a3c" : "#9c8d7a",
            transparent: true,
            opacity: isItemBlocked ? 0.50 : 0.20,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      envMesh.rotation.x = -Math.PI / 2;
      envMesh.position.set(0, 0, fd / 2 + envDepth / 2 + 0.02);
      envGroup.add(envMesh);

      if (isCabinetOrOpenable) {
        // Dual swing arc lines in front of cabinet doors
        const r = Math.min(0.55, fw / 2);
        const arcL = new THREE.Mesh(
          this.tg(new THREE.RingGeometry(r * 0.92, r, 18, 1, 0, Math.PI / 2)),
          this.tm(
            new THREE.MeshBasicMaterial({
              color: isItemBlocked ? "#a63a2b" : "#8c5a3c",
              transparent: true,
              opacity: 0.78,
              side: THREE.DoubleSide,
            }),
          ),
        );
        arcL.rotation.x = -Math.PI / 2;
        arcL.position.set(-fw / 2 + 0.03, 0.003, fd / 2 + 0.02);
        envGroup.add(arcL);
      }

      floorRoot.add(envGroup);
      envelopeCount++;
    }

    this.group.add(floorRoot);
    return { xauCount: units.length, flowCount: flows.length, envelopeCount, blockedCount };
  }

  public rebuild(plan: Plan) {
    this.pausePatrol();
    this.avatarRig = undefined;
    this.caliperGroup.clear();
    this.clear();
    const mf = (plan.source as any)?.multiFloor;
    let totalXau = 0;
    let totalFlow = 0;
    let totalEnv = 0;
    let totalBlocked = 0;

    if (mf && Array.isArray(mf.levels) && mf.levels.length >= 2) {
      const l1 = mf.levels.find((l: any) => l.level === 1) || mf.levels[0];
      const l2 = mf.levels.find((l: any) => l.level === 2) || mf.levels[1];
      const elevM = (l2.elevationMm || 3200) / 1000;
      this.currentFloorElevM = elevM;

      const s1 = this.renderFloorLayer(l1.plan || plan, 1, 0);
      const s2 = this.renderFloorLayer(l2.plan, 2, elevM);
      totalXau = s1.xauCount + s2.xauCount;
      totalFlow = s1.flowCount + s2.flowCount;
      totalEnv = s1.envelopeCount + s2.envelopeCount;
      totalBlocked = s1.blockedCount + s2.blockedCount;
      this.setFloorViewMode(this.currentFloorMode, elevM);
    } else {
      const s1 = this.renderFloorLayer(plan, 1, 0);
      totalXau = s1.xauCount;
      totalFlow = s1.flowCount;
      totalEnv = s1.envelopeCount;
      totalBlocked = s1.blockedCount;
    }

    this.lastStats = {
      xauCount: totalXau,
      flowCount: totalFlow,
      envelopeCount: totalEnv,
      blockedCount: totalBlocked,
    };
    this.buildPatrolPathFromPlan(plan);
    this.onStatsChange?.(this.lastStats);
    this.onPatrolStatusChange?.(this.getPatrolStatus());
    this.three.invalidate();
  }

  // =========================================================================
  // V17 Live Multi-Role 3D Patrol Engine (Human / 3D Wheelchair / Embodied Robot)
  // =========================================================================
  private patrolGroup = new THREE.Group();
  private avatarRig?: {
    root: THREE.Group;
    roleKind: "human" | "wheelchair" | "robot";
    leftArm?: THREE.Object3D;
    rightArm?: THREE.Object3D;
    leftLeg?: THREE.Object3D;
    rightLeg?: THREE.Object3D;
    lidarSpinner?: THREE.Object3D;
    haloRing?: THREE.Mesh;
  };
  private caliperGroup = new THREE.Group();
  private patrolWaypoints: Array<{ pos: THREE.Vector3; floor: 1 | 2; spinCheck?: boolean }> = [];
  private patrolCumulativeLengths: number[] = [];
  private patrolTotalLen = 0;
  private patrolDist = 0;
  private patrolPlaying = false;
  private patrolSpeed: 1 | 2 = 1;
  private patrolFollowCam = false;
  private patrolRaf = 0;
  private patrolLastMs = 0;
  private patrolPauseUntilMs = 0;
  private patrolDwellLookAt?: THREE.Vector3;
  private patrolCurrentBlocked = false;
  private patrolBlockedMsg = "";
  private patrolTriggeredHazards = new Set<string>();
  private patrolHazardZones: Array<{ x: number; z: number; floor: 1 | 2; id: string; caliperLabel: string }> = [];
  private compiledScriptSteps: DailyScriptStep[] = [];
  private stepTriggerDistances: Array<{ stepIndex: number; dist: number; step: DailyScriptStep }> = [];
  private firedStepIndices = new Set<number>();
  private activeStepIndex = -1;
  private onPatrolStatusChange?: (status: XauPatrolLiveStatus) => void;
  private savedPreFollowPose?: any;

  public getScriptSteps(): DailyScriptStep[] {
    return this.compiledScriptSteps;
  }

  public jumpToScriptStep(stepIndex: number) {
    this.ensurePatrolMounted();
    const hit = this.stepTriggerDistances.find((s) => s.stepIndex === stepIndex);
    if (!hit) return;
    this.pausePatrol();
    this.patrolDist = hit.dist;
    this.activeStepIndex = hit.stepIndex;
    this.firedStepIndices.clear();
    for (let i = 0; i <= hit.stepIndex; i++) this.firedStepIndices.add(i);
    this.caliperGroup.clear();
    this.patrolCurrentBlocked = !hit.step.reachable;
    this.patrolBlockedMsg = hit.step.blockedReason || "";
    this.patrolDwellLookAt = new THREE.Vector3(hit.step.lookAtMm[0] / 1000, 0, hit.step.lookAtMm[1] / 1000);
    if (!hit.step.reachable) {
      const targetPt = hit.step.blockedAtMm || hit.step.anchorPointMm;
      const sample = this.samplePatrolAt(this.patrolDist);
      this.renderCollisionCaliper(sample.pos, {
        x: targetPt[0] / 1000,
        z: targetPt[1] / 1000,
        caliperLabel: hit.step.blockedReason || "前方通行路径受阻",
      });
    }
    this.applyAvatarPoseAtCurrentDist(performance.now(), false);
    this.emitScriptStepEvent(hit.step, hit.stepIndex);
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  private emitScriptStepEvent(step: DailyScriptStep, index: number) {
    window.dispatchEvent(
      new CustomEvent("actiscape:script-step-trigger", {
        detail: { step, index, total: this.compiledScriptSteps.length },
      }),
    );
  }

  public setPatrolStatusListener(fn: (status: XauPatrolLiveStatus) => void) {
    this.onPatrolStatusChange = fn;
    fn(this.getPatrolStatus());
  }

  private detectRoleKind(plan?: Plan): { kind: "human" | "wheelchair" | "robot"; label: string } {
    const p = plan || this.lastPlan;
    const src = (p?.source || {}) as any;
    const tpl = String(src.templateId || "");
    const dom = String(src.domain || "");
    if (dom === "smart_edu" || tpl.startsWith("edu-")) {
      return { kind: "robot", label: "通道走位与净宽模拟" };
    }
    if (
      dom === "medical_rehab" ||
      tpl.includes("elderly") ||
      tpl.includes("med-") ||
      Boolean(src.safetyProfile?.elderlyWheelchair && !tpl.includes("villa") && !tpl.includes("flagship"))
    ) {
      return { kind: "wheelchair", label: "轮椅走动与转身模拟" };
    }
    return { kind: "human", label: "日常走动与推门模拟" };
  }

  public getPatrolStatus(): XauPatrolLiveStatus {
    const role = this.detectRoleKind();
    const curSample = this.samplePatrolAt(this.patrolDist);
    const activeStep =
      this.activeStepIndex >= 0 && this.activeStepIndex < this.compiledScriptSteps.length
        ? this.compiledScriptSteps[this.activeStepIndex]
        : this.compiledScriptSteps[0];
    return {
      playing: this.patrolPlaying,
      progress: this.patrolTotalLen > 0.01 ? Math.min(1, Math.max(0, this.patrolDist / this.patrolTotalLen)) : 0,
      speed: this.patrolSpeed,
      followCamera: this.patrolFollowCam,
      roleKind: role.kind,
      roleLabel: role.label,
      currentFloor: curSample.floor,
      blocked: this.patrolCurrentBlocked,
      blockedMessage: this.patrolBlockedMsg || undefined,
      doorsOpenedCount: this.lastOpenedDoorCount,
      activeStepIndex: this.activeStepIndex,
      activeStep,
      scriptSteps: this.compiledScriptSteps,
    };
  }

  private lastOpenedDoorCount = 0;

  private buildPatrolAvatar(kind: "human" | "wheelchair" | "robot"): NonNullable<typeof this.avatarRig> {
    const root = new THREE.Group();
    const haloMat = this.tm(
      new THREE.MeshBasicMaterial({
        color: kind === "wheelchair" ? "#3f624d" : "#8c5a3c",
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const haloR = kind === "wheelchair" ? 0.75 : 0.34;
    const haloRing = new THREE.Mesh(this.tg(new THREE.RingGeometry(haloR - 0.035, haloR, 40)), haloMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.038;
    root.add(haloRing);

    if (kind === "wheelchair") {
      // Load real Hero wheelchair-01 GLB + seated elder figure
      const wcHolder = new THREE.Group();
      root.add(wcHolder);
      const buildFallbackWheelchair = () => {
        const frameM = this.tm(new THREE.MeshStandardMaterial({ color: "#334155", metalness: 0.75, roughness: 0.3 }));
        const seatM = this.tm(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.7 }));
        const seat = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.48, 0.06, 0.46)), seatM);
        seat.position.set(0, 0.48, 0);
        const back = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.48, 0.46, 0.05)), seatM);
        back.position.set(0, 0.72, -0.22);
        wcHolder.add(seat, back);
        for (const sx of [-0.28, 0.28]) {
          const wheel = new THREE.Mesh(this.tg(new THREE.TorusGeometry(0.28, 0.026, 12, 28)), frameM);
          wheel.rotation.y = Math.PI / 2;
          wheel.position.set(sx, 0.3, -0.05);
          wcHolder.add(wheel);
        }
      };
      const heroWc = heroAssetFor(
        { id: "xau-wc", key: "wheelchair", type: "chair", name: "轮椅", x: 0, y: 0, z: 0, rot: 0, w: 680, d: 980, h: 920, opt: { heroId: "wheelchair-01" } } as any,
        (m) => this.tm(m),
      );
      if (heroWc) {
        wcHolder.add(heroWc);
      } else {
        buildFallbackWheelchair();
        void ensureHeroAssets(["wheelchair"], ["wheelchair-01"]).then((loaded) => {
          if (!loaded) return;
          const h2 = heroAssetFor(
            { id: "xau-wc", key: "wheelchair", type: "chair", name: "轮椅", x: 0, y: 0, z: 0, rot: 0, w: 680, d: 980, h: 920, opt: { heroId: "wheelchair-01" } } as any,
            (m) => this.tm(m),
          );
          if (h2) {
            wcHolder.clear();
            wcHolder.add(h2);
            this.three.invalidate();
          }
        });
      }
      // Seated translucent amber-cyan elder figure
      const bodyM = this.tm(
        new THREE.MeshStandardMaterial({
          color: "#38bdf8",
          emissive: "#0284c7",
          emissiveIntensity: 0.42,
          transparent: true,
          opacity: 0.84,
          roughness: 0.28,
        }),
      );
      const torso = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(0.13, 0.36, 8, 16)), bodyM);
      torso.position.set(0, 0.78, -0.04);
      const head = new THREE.Mesh(this.tg(new THREE.SphereGeometry(0.115, 18, 14)), bodyM);
      head.position.set(0, 1.15, -0.02);
      const thighs = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.28, 0.11, 0.36)), bodyM);
      thighs.position.set(0, 0.56, 0.12);
      const calves = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.24, 0.34, 0.11)), bodyM);
      calves.position.set(0, 0.34, 0.28);
      root.add(torso, head, thighs, calves);
      return { root, roleKind: "wheelchair", haloRing };
    }

    if (kind === "robot") {
      // Embodied AI wheeled/bipedal humanoid robot with spinning 360-deg LiDAR dome!
      const shellM = this.tm(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.22, metalness: 0.65 }));
      const jointM = this.tm(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.35, metalness: 0.8 }));
      const visorM = this.tm(new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0ea5e9", emissiveIntensity: 1.3 }));

      const base = new THREE.Mesh(this.tg(new THREE.CylinderGeometry(0.22, 0.25, 0.16, 24)), jointM);
      base.position.y = 0.09;
      const column = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(0.14, 0.62, 8, 16)), shellM);
      column.position.y = 0.62;
      const chest = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.36, 0.38, 0.24)), shellM);
      chest.position.y = 0.96;
      const head = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.24, 0.2, 0.22)), shellM);
      head.position.y = 1.32;
      const visor = new THREE.Mesh(this.tg(new THREE.BoxGeometry(0.2, 0.065, 0.02)), visorM);
      visor.position.set(0, 1.33, 0.112);

      const leftArm = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(0.045, 0.42, 6, 12)), jointM);
      leftArm.position.set(-0.24, 0.86, 0.05);
      const rightArm = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(0.045, 0.42, 6, 12)), jointM);
      rightArm.position.set(0.24, 0.86, 0.05);

      const lidarSpinner = new THREE.Group();
      lidarSpinner.position.set(0, 1.46, 0);
      const puck = new THREE.Mesh(this.tg(new THREE.CylinderGeometry(0.075, 0.08, 0.05, 20)), jointM);
      const scanFan = new THREE.Mesh(
        this.tg(new THREE.ConeGeometry(0.95, 1.35, 16, 1, true, 0, Math.PI * 0.35)),
        this.tm(new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })),
      );
      scanFan.position.y = -0.68;
      lidarSpinner.add(puck, scanFan);

      root.add(base, column, chest, head, visor, leftArm, rightArm, lidarSpinner);
      return { root, roleKind: "robot", leftArm, rightArm, lidarSpinner, haloRing };
    }

    // Warm sage-slate editorial articulated human avatar (high contrast on oak & travertine floors)
    const humanM = this.tm(
      new THREE.MeshStandardMaterial({
        color: "#3f624d",
        emissive: "#263d30",
        emissiveIntensity: 0.34,
        transparent: true,
        opacity: 0.9,
        roughness: 0.32,
      }),
    );
    const head = new THREE.Mesh(this.tg(new THREE.SphereGeometry(0.115, 18, 14)), humanM);
    head.position.set(0, 1.58, 0);
    const torso = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(0.135, 0.48, 8, 16)), humanM);
    torso.position.set(0, 1.12, 0);

    const makeLimb = (r: number, len: number, x: number, y: number) => {
      const piv = new THREE.Group();
      piv.position.set(x, y, 0);
      const m = new THREE.Mesh(this.tg(new THREE.CapsuleGeometry(r, len, 6, 12)), humanM);
      m.position.y = -len / 2 - r;
      piv.add(m);
      root.add(piv);
      return piv;
    };
    const leftArm = makeLimb(0.044, 0.42, -0.2, 1.34);
    const rightArm = makeLimb(0.044, 0.42, 0.2, 1.34);
    const leftLeg = makeLimb(0.058, 0.56, -0.095, 0.78);
    const rightLeg = makeLimb(0.058, 0.56, 0.095, 0.78);
    root.add(head, torso);
    return { root, roleKind: "human", leftArm, rightArm, leftLeg, rightLeg, haloRing };
  }

  private makeLaserCaliperBadge(text: string): THREE.Sprite {
    const c = document.createElement("canvas");
    c.width = 680;
    c.height = 110;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(153, 27, 27, 0.96)";
    ctx.beginPath();
    ctx.roundRect(14, 14, 652, 82, 18);
    ctx.fill();
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 26px 'Noto Sans SC', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 340, 56, 620);
    const tex = this.tt(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = this.tm(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.45, 0.4, 1);
    sp.renderOrder = 45;
    return sp;
  }

  private buildPatrolPathFromPlan(plan: Plan) {
    this.patrolWaypoints = [];
    this.patrolCumulativeLengths = [0];
    this.patrolTotalLen = 0;
    this.patrolHazardZones = [];
    this.compiledScriptSteps = [];
    this.stepTriggerDistances = [];
    this.firedStepIndices.clear();
    this.activeStepIndex = -1;
    this.patrolDwellLookAt = undefined;
    this.patrolCurrentBlocked = false;
    this.patrolBlockedMsg = "";
    this.patrolTriggeredHazards.clear();
    this.caliperGroup.clear();

    const mf = (plan.source as any)?.multiFloor;
    const l1Plan: Plan = mf?.levels?.find((l: any) => l.level === 1)?.plan || plan;
    const l2Entry = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
    const l2Plan: Plan | undefined = l2Entry?.plan;
    const elevM = ((l2Entry?.elevationMm || 3200) as number) / 1000;
    this.currentFloorElevM = elevM;

    const compiled = compileUniversalAuXau(plan);
    this.compiledScriptSteps = compiled.scriptSteps || [];

    const f1Flows = compiled.flows.filter((f) => (f.floor || 1) === 1);
    for (const fl of f1Flows) {
      for (const [px, py] of fl.points || []) {
        this.patrolWaypoints.push({ pos: new THREE.Vector3(px / 1000, 0, py / 1000), floor: 1 });
      }
    }

    if (l2Plan && mf?.stairwell) {
      const st = mf.stairwell;
      const runAlongY = (st.d || 0) > (st.w || 0) * 1.15;
      const x0 = runAlongY ? st.x / 1000 : (st.x + st.w * 0.42) / 1000;
      const x1 = runAlongY ? st.x / 1000 : (st.x - st.w * 0.42) / 1000;
      const z0 = runAlongY ? (st.y + st.d * 0.42) / 1000 : st.y / 1000;
      const z1 = runAlongY ? (st.y - st.d * 0.42) / 1000 : st.y / 1000;
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        this.patrolWaypoints.push({
          pos: new THREE.Vector3(x0 + (x1 - x0) * t, elevM * t, z0 + (z1 - z0) * t),
          floor: t >= 0.75 ? 2 : 1,
        });
      }
      const f2Flows = compiled.flows.filter((f) => f.floor === 2);
      for (const fl2 of f2Flows) {
        for (const [px, py] of fl2.points || []) {
          this.patrolWaypoints.push({ pos: new THREE.Vector3(px / 1000, elevM, py / 1000), floor: 2 });
        }
      }
    }

    // Collect real blocking hazard callouts from checkScene AND A* nav blockers for millimeter laser caliper
    const rep = checkScene(l1Plan);
    for (const iss of rep.issues || []) {
      if (iss.level !== "error") continue;
      if (!["OPENABLE_FRONT_BLOCKED", "WHEELCHAIR_TURNING_BLOCKED", "DOORWAY_BLOCKED", "PASSAGE_TOO_NARROW"].includes(iss.code)) continue;
      for (const oid of iss.objectIds || []) {
        const fObj = l1Plan.furniture.find((it) => it.id === oid);
        if (!fObj) continue;
        const metricMm = typeof (iss as any).metric === "number" ? Math.round((iss as any).metric) : 150;
        const caliperLabel =
          iss.code === "WHEELCHAIR_TURNING_BLOCKED"
            ? `轮椅转身净空仅 ${(metricMm / 1000).toFixed(2)}m（需留足 1.50m）`
            : iss.code === "OPENABLE_FRONT_BLOCKED"
              ? `柜门开启受阻（缺口 ${metricMm}mm，需 ≥600mm）`
              : `门口通道被「${fObj.name.slice(0, 8)}」挡住`;
        this.patrolHazardZones.push({
          x: fObj.x / 1000,
          z: fObj.y / 1000,
          floor: 1,
          id: `${iss.code}:${oid}`,
          caliperLabel,
        });
      }
    }

    for (let i = 1; i < this.patrolWaypoints.length; i++) {
      const seg = this.patrolWaypoints[i].pos.distanceTo(this.patrolWaypoints[i - 1].pos);
      this.patrolTotalLen += seg;
      this.patrolCumulativeLengths.push(this.patrolTotalLen);
    }

    // Map each DailyScriptStep anchor to its exact cumulative distance along the A* route
    let minSearchIdx = 0;
    this.compiledScriptSteps.forEach((step, stepIndex) => {
      const tx = step.anchorPointMm[0] / 1000;
      const tz = step.anchorPointMm[1] / 1000;
      let bestIdx = minSearchIdx;
      let bestD = Infinity;
      for (let wi = minSearchIdx; wi < this.patrolWaypoints.length; wi++) {
        const wp = this.patrolWaypoints[wi];
        if (wp.floor !== step.floor) continue;
        const d = Math.hypot(wp.pos.x - tx, wp.pos.z - tz);
        if (d < bestD) {
          bestD = d;
          bestIdx = wi;
        }
      }
      minSearchIdx = bestIdx;
      const dist = this.patrolCumulativeLengths[bestIdx] ?? 0;
      this.stepTriggerDistances.push({ stepIndex, dist, step });

      if (!step.reachable && step.blockedAtMm) {
        this.patrolHazardZones.push({
          x: step.blockedAtMm[0] / 1000,
          z: step.blockedAtMm[1] / 1000,
          floor: step.floor,
          id: `nav-block:${step.id}`,
          caliperLabel: step.blockedReason || "前方家具挡道，净宽不足",
        });
      }
    });
  }

  private samplePatrolAt(dist: number): { pos: THREE.Vector3; dir: THREE.Vector3; floor: 1 | 2 } {
    if (this.patrolWaypoints.length === 0) {
      return { pos: new THREE.Vector3(2, 0, 2), dir: new THREE.Vector3(0, 0, 1), floor: 1 };
    }
    if (this.patrolWaypoints.length === 1 || this.patrolTotalLen <= 0.001) {
      return { pos: this.patrolWaypoints[0].pos.clone(), dir: new THREE.Vector3(0, 0, 1), floor: this.patrolWaypoints[0].floor };
    }
    const clamped = Math.max(0, Math.min(this.patrolTotalLen, dist));
    let idx = 0;
    while (idx < this.patrolCumulativeLengths.length - 2 && this.patrolCumulativeLengths[idx + 1] < clamped) {
      idx++;
    }
    const s0 = this.patrolCumulativeLengths[idx];
    const s1 = this.patrolCumulativeLengths[idx + 1];
    const t = s1 > s0 ? (clamped - s0) / (s1 - s0) : 0;
    const w0 = this.patrolWaypoints[idx];
    const w1 = this.patrolWaypoints[idx + 1];
    const pos = w0.pos.clone().lerp(w1.pos, t);
    const m = String(this.currentFloorMode);
    const fl: 1 | 2 = pos.y >= this.currentFloorElevM * 0.65 ? 2 : w0.floor;
    if (fl === 2 && m === "exploded") pos.y += 4.55;
    else if (fl === 2 && m === "2") pos.y -= this.currentFloorElevM;
    const dir = w1.pos.clone().sub(w0.pos);
    dir.y = 0;
    if (dir.lengthSq() < 1e-5) dir.set(0, 0, 1);
    else dir.normalize();
    return { pos, dir, floor: fl };
  }

  private updateLiveProximityActuation(avatarPos: THREE.Vector3, curFloor: 1 | 2) {
    let openedDoors = 0;
    this.three.scene.traverse((obj) => {
      if (obj.userData?.isDoorPivot) {
        const dFloor = Number(obj.userData.floor || 1);
        const dx = avatarPos.x - Number(obj.userData.doorCenterX || 0);
        const dz = avatarPos.z - Number(obj.userData.doorCenterZ || 0);
        const dist = Math.hypot(dx, dz);
        const near = dFloor === curFloor && dist < 1.55;
        if (near) openedDoors++;
        const goalY = near ? Number(obj.userData.openRotY || Math.PI / 2) : Number(obj.userData.baseTargetY || 0);
        obj.rotation.y += (goalY - obj.rotation.y) * 0.22;
      } else if (obj.userData?.isCabinetDoorPivot) {
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        const dist = Math.hypot(wp.x - avatarPos.x, wp.z - avatarPos.z);
        const sameFl = Math.abs(wp.y - avatarPos.y) < 2.2;
        const near = sameFl && dist < 1.55;
        const goalY = near ? Number(obj.userData.openRotY || 1.1) : Number(obj.userData.closedRotY || 0);
        obj.rotation.y += (goalY - obj.rotation.y) * 0.18;
      } else if (obj.userData?.isChairSlide) {
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        if (obj.userData._basePosX === undefined) {
          obj.userData._basePosX = obj.position.x;
          obj.userData._basePosZ = obj.position.z;
        }
        const dist = Math.hypot(wp.x - avatarPos.x, wp.z - avatarPos.z);
        const sameFl = Math.abs(wp.y - avatarPos.y) < 1.8;
        const pull = sameFl && dist < 1.35 ? -0.22 : 0;
        const fwdX = -Math.sin(obj.rotation.y) * pull;
        const fwdZ = -Math.cos(obj.rotation.y) * pull;
        obj.position.x += (obj.userData._basePosX + fwdX - obj.position.x) * 0.2;
        obj.position.z += (obj.userData._basePosZ + fwdZ - obj.position.z) * 0.2;
      }
    });
    this.lastOpenedDoorCount = openedDoors;
  }

  private renderCollisionCaliper(avatarPos: THREE.Vector3, hz: { x: number; z: number; caliperLabel: string }) {
    this.caliperGroup.clear();
    const pA = new THREE.Vector3(avatarPos.x, avatarPos.y + 0.36, avatarPos.z);
    const pB = new THREE.Vector3(hz.x, avatarPos.y + 0.36, hz.z);
    const lineGeo = this.tg(new THREE.BufferGeometry().setFromPoints([pA, pB]));
    const lineMat = this.tm(new THREE.LineBasicMaterial({ color: "#ef4444", linewidth: 3 }));
    this.caliperGroup.add(new THREE.Line(lineGeo, lineMat));

    for (const ep of [pA, pB]) {
      const dot = new THREE.Mesh(
        this.tg(new THREE.SphereGeometry(0.065, 14, 12)),
        this.tm(new THREE.MeshBasicMaterial({ color: "#ef4444" })),
      );
      dot.position.copy(ep);
      this.caliperGroup.add(dot);
    }
    const shock = new THREE.Mesh(
      this.tg(new THREE.RingGeometry(0.45, 0.56, 36)),
      this.tm(new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })),
    );
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(avatarPos.x, avatarPos.y + 0.045, avatarPos.z);
    this.caliperGroup.add(shock);

    const mid = pA.clone().lerp(pB, 0.5);
    const badge = this.makeLaserCaliperBadge(hz.caliperLabel);
    badge.position.set(mid.x, avatarPos.y + 1.42, mid.z);
    this.caliperGroup.add(badge);
  }

  private ensurePatrolMounted() {
    if (!this.lastPlan) return;
    if (!this.enabled) {
      this.setEnabled(true, this.lastPlan);
    }
    if (!this.patrolWaypoints.length) {
      this.buildPatrolPathFromPlan(this.lastPlan);
    }
    const role = this.detectRoleKind(this.lastPlan);
    if (!this.avatarRig || this.avatarRig.roleKind !== role.kind) {
      this.patrolGroup.clear();
      this.avatarRig = this.buildPatrolAvatar(role.kind);
      this.patrolGroup.add(this.avatarRig.root);
    }
    if (!this.patrolGroup.parent) this.group.add(this.patrolGroup);
    if (!this.caliperGroup.parent) this.group.add(this.caliperGroup);
  }

  private applyAvatarPoseAtCurrentDist(nowMs: number, moving: boolean) {
    this.ensurePatrolMounted();
    if (!this.avatarRig) return;
    this.avatarRig.root.visible = !this.patrolFollowCam;
    const sample = this.samplePatrolAt(this.patrolDist);
    this.avatarRig.root.position.copy(sample.pos);
    let lookDir = sample.dir;
    if (!moving && this.patrolDwellLookAt) {
      const toObj = new THREE.Vector3(
        this.patrolDwellLookAt.x - sample.pos.x,
        0,
        this.patrolDwellLookAt.z - sample.pos.z,
      );
      if (toObj.lengthSq() > 0.04) lookDir = toObj.normalize();
    }
    const targetYaw = Math.atan2(lookDir.x, lookDir.z);
    // Smooth shortest-arc yaw interpolation
    let diff = targetYaw - this.avatarRig.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.avatarRig.root.rotation.y += diff * 0.24;

    const gait = moving ? Math.sin(nowMs * 0.0085 * this.patrolSpeed) * 0.48 : 0;
    if (this.avatarRig.leftArm) this.avatarRig.leftArm.rotation.x = gait;
    if (this.avatarRig.rightArm) this.avatarRig.rightArm.rotation.x = -gait;
    if (this.avatarRig.leftLeg) this.avatarRig.leftLeg.rotation.x = -gait * 0.85;
    if (this.avatarRig.rightLeg) this.avatarRig.rightLeg.rotation.x = gait * 0.85;
    if (this.avatarRig.lidarSpinner) this.avatarRig.lidarSpinner.rotation.y = (nowMs * 0.0045) % (Math.PI * 2);

    this.updateLiveProximityActuation(sample.pos, sample.floor);
    if (typeof window !== "undefined") {
      const curStep = this.activeStepIndex >= 0 && this.activeStepIndex < this.compiledScriptSteps.length
        ? this.compiledScriptSteps[this.activeStepIndex]
        : this.compiledScriptSteps[0];
      (window as any).__actiscapeCinemaAvatar = {
        x: sample.pos.x,
        y: sample.pos.y,
        z: sample.pos.z,
        dx: sample.dir.x,
        dz: sample.dir.z,
        floor: sample.floor,
        playing: this.patrolPlaying,
        followCamera: this.patrolFollowCam,
        progress: this.patrolTotalLen > 0.01 ? Math.min(1, Math.max(0, this.patrolDist / this.patrolTotalLen)) : 0,
        stepTitle: curStep?.title || "",
        setSpeedScale: (v: number) => { (this as any)._cinemaSpeedScale = Math.max(0.15, Math.min(2, Number(v) || 1)); },
        setProgress: (frac: number) => {
          this.patrolDist = Math.max(0, Math.min(this.patrolTotalLen, this.patrolTotalLen * Math.max(0, Math.min(1, frac))));
          this.applyAvatarPoseAtCurrentDist(performance.now(), false);
        },
      };
    }

    if (this.patrolFollowCam) {
      const eyeH = this.avatarRig.roleKind === "wheelchair" ? 1.18 : 1.52;
      const camGoal = sample.pos.clone().add(new THREE.Vector3(0, eyeH, 0)).addScaledVector(sample.dir, 0.14);
      const nodes = this.lastPlan?.nodes || [];
      if (nodes.length >= 3) {
        const minX = Math.min(...nodes.map((n) => n.x)) * 0.001 + 0.42;
        const maxX = Math.max(...nodes.map((n) => n.x)) * 0.001 - 0.42;
        const minZ = Math.min(...nodes.map((n) => n.y)) * 0.001 + 0.42;
        const maxZ = Math.max(...nodes.map((n) => n.y)) * 0.001 - 0.42;
        camGoal.x = Math.max(minX, Math.min(maxX, camGoal.x));
        camGoal.z = Math.max(minZ, Math.min(maxZ, camGoal.z));
      }
      const lookGoal = camGoal.clone().add(new THREE.Vector3(0, -0.08, 0)).addScaledVector(sample.dir, 2.4);
      if ((this as any)._snapFollowNow) {
        this.three.camera.position.copy(camGoal);
        this.three.controls.target.copy(lookGoal);
        (this as any)._snapFollowNow = false;
      } else {
        this.three.camera.position.lerp(camGoal, 0.36);
        this.three.controls.target.lerp(lookGoal, 0.38);
      }
      this.three.camera.lookAt(this.three.controls.target);
      const mfCtrl = (window as any).__actiscapeMultiFloor3D;
      if (sample.floor === 2) {
        mfCtrl?.setFullInteriorWalls?.(true);
      } else {
        mfCtrl?.setFullInteriorWalls?.(false);
        this.three.setWallCutaway(false);
      }
    }
    this.three.invalidate();
  }

  public playPatrol() {
    const mfPlay = (window as any).__actiscapeMultiFloor3D;
    if (mfPlay?.isActiveMultiFloor?.() && mfPlay?.currentMode === "all" && !this.getPatrolStatus().followCamera) {
      mfPlay.setViewMode?.("exploded");
    }
    this.ensurePatrolMounted();
    if (this.patrolDist >= this.patrolTotalLen - 0.05) {
      this.patrolDist = 0;
      this.patrolTriggeredHazards.clear();
      this.firedStepIndices.clear();
      this.activeStepIndex = -1;
      this.patrolDwellLookAt = undefined;
      this.caliperGroup.clear();
      this.patrolCurrentBlocked = false;
      this.patrolBlockedMsg = "";
    }
    this.patrolPlaying = true;
    this.patrolLastMs = performance.now();
    if (!this.patrolRaf) {
      const step = (now: number) => {
        if (!this.patrolPlaying) {
          this.patrolRaf = 0;
          return;
        }
        const dt = Math.min(0.38, Math.max(0.004, (now - this.patrolLastMs) / 1000));
        this.patrolLastMs = now;

        if (now < this.patrolPauseUntilMs) {
          if (this.patrolCurrentBlocked && this.avatarRig?.roleKind === "wheelchair") {
            this.avatarRig.root.rotation.y += dt * 2.1;
          } else {
            this.applyAvatarPoseAtCurrentDist(now, false);
          }
          this.three.invalidate();
          this.onPatrolStatusChange?.(this.getPatrolStatus());
          this.patrolRaf = requestAnimationFrame(step);
          return;
        } else if (this.patrolCurrentBlocked) {
          this.patrolCurrentBlocked = false;
          this.patrolDwellLookAt = undefined;
        } else {
          this.patrolDwellLookAt = undefined;
        }

        const baseSpeedMps = Math.max(2.1, Math.min(3.8, (this.patrolTotalLen || 22) / 12.0)) * this.patrolSpeed * Number((this as any)._cinemaSpeedScale || 1);
        this.patrolDist = Math.min(this.patrolTotalLen, this.patrolDist + baseSpeedMps * dt);
        const sample = this.samplePatrolAt(this.patrolDist);

        // Trigger Daily Living Script step dwell + live Huawei Whole-House Smart Home linkage!
        for (const trig of this.stepTriggerDistances) {
          if (!this.firedStepIndices.has(trig.stepIndex) && this.patrolDist >= trig.dist - 0.18) {
            this.firedStepIndices.add(trig.stepIndex);
            this.activeStepIndex = trig.stepIndex;
            this.patrolDwellLookAt = new THREE.Vector3(trig.step.lookAtMm[0] / 1000, 0, trig.step.lookAtMm[1] / 1000);
            this.emitScriptStepEvent(trig.step, trig.stepIndex);
            if (!trig.step.reachable) {
              this.patrolCurrentBlocked = true;
              this.patrolBlockedMsg = trig.step.blockedReason || "前方家具挡道，净宽不足";
              this.patrolPauseUntilMs = now + (this.patrolSpeed === 2 ? 1200 : 1900);
              if (this.avatarRig?.haloRing) {
                (this.avatarRig.haloRing.material as THREE.MeshBasicMaterial).color.set("#a63a2b");
              }
              const bPt = trig.step.blockedAtMm || trig.step.anchorPointMm;
              this.renderCollisionCaliper(sample.pos, {
                x: bPt[0] / 1000,
                z: bPt[1] / 1000,
                caliperLabel: this.patrolBlockedMsg,
              });
            } else {
              this.patrolPauseUntilMs = now + Math.round(trig.step.dwellMs / (this.patrolSpeed === 2 ? 1.7 : 1.0));
              if (this.avatarRig?.haloRing) {
                (this.avatarRig.haloRing.material as THREE.MeshBasicMaterial).color.set(
                  this.avatarRig.roleKind === "wheelchair" ? "#3f624d" : "#8c5a3c",
                );
              }
            }
            break;
          }
        }

        // Check if avatar hit a real blocking hazard zone!
        if (!this.patrolCurrentBlocked) {
          for (const hz of this.patrolHazardZones) {
            if (hz.floor === sample.floor && !this.patrolTriggeredHazards.has(hz.id)) {
              const d = Math.hypot(sample.pos.x - hz.x, sample.pos.z - hz.z);
              if (d < 1.32) {
                this.patrolTriggeredHazards.add(hz.id);
                this.patrolCurrentBlocked = true;
                this.patrolBlockedMsg = hz.caliperLabel;
                this.patrolPauseUntilMs = now + 1850;
                if (this.avatarRig?.haloRing) {
                  (this.avatarRig.haloRing.material as THREE.MeshBasicMaterial).color.set("#a63a2b");
                }
                this.renderCollisionCaliper(sample.pos, hz);
                break;
              }
            }
          }
        }

        this.applyAvatarPoseAtCurrentDist(now, true);
        if (this.patrolDist >= this.patrolTotalLen - 0.01) {
          this.patrolPlaying = false;
          this.patrolRaf = 0;
          this.onPatrolStatusChange?.(this.getPatrolStatus());
          return;
        }
        this.onPatrolStatusChange?.(this.getPatrolStatus());
        this.patrolRaf = requestAnimationFrame(step);
      };
      this.patrolRaf = requestAnimationFrame(step);
    }
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  public pausePatrol() {
    this.patrolPlaying = false;
    if (this.patrolRaf) {
      cancelAnimationFrame(this.patrolRaf);
      this.patrolRaf = 0;
    }
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  public resetPatrol() {
    this.pausePatrol();
    this.patrolDist = 0;
    this.patrolCurrentBlocked = false;
    this.patrolBlockedMsg = "";
    this.patrolTriggeredHazards.clear();
    this.firedStepIndices.clear();
    this.activeStepIndex = -1;
    this.patrolDwellLookAt = undefined;
    this.caliperGroup.clear();
    if (this.patrolFollowCam) this.setFollowCamera(false);
    // Reset proximity doors
    this.three.scene.traverse((obj) => {
      if (obj.userData?.isDoorPivot) obj.rotation.y = Number(obj.userData.baseTargetY || 0);
      else if (obj.userData?.isCabinetDoorPivot) obj.rotation.y = Number(obj.userData.closedRotY || 0);
    });
    if (this.enabled && this.lastPlan) {
      this.applyAvatarPoseAtCurrentDist(performance.now(), false);
    }
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  public seekPatrol(ratio: number) {
    this.ensurePatrolMounted();
    this.patrolDist = Math.max(0, Math.min(1, ratio)) * this.patrolTotalLen;
    this.applyAvatarPoseAtCurrentDist(performance.now(), false);
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  public setPatrolSpeed(speed: 1 | 2) {
    this.patrolSpeed = speed;
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  public setFollowCamera(on: boolean) {
    if (on === this.patrolFollowCam) return;
    this.patrolFollowCam = on;
    const mfCtrl = (window as any).__actiscapeMultiFloor3D;
    if (this.avatarRig?.root) {
      this.avatarRig.root.visible = !on;
    }
    this.group.traverse((o) => {
      if ((o as any).isSprite) o.visible = !on;
    });
    if (on) {
      this.savedPreFollowPose = this.three.getCameraPose();
      this.three.camera.fov = 60;
      this.three.camera.updateProjectionMatrix();
      if (this.patrolDist < 0.35 && this.patrolTotalLen > 2) {
        this.patrolDist = Math.min(1.15, this.patrolTotalLen * 0.08);
      }
      (this as any)._snapFollowNow = true;
      this.applyAvatarPoseAtCurrentDist(performance.now(), this.patrolPlaying);
      if (!this.patrolPlaying) {
        this.playPatrol();
      }
    } else {
      mfCtrl?.setFullInteriorWalls?.(false);
      if (this.savedPreFollowPose) {
        this.three.applyCameraPose(this.savedPreFollowPose);
        this.savedPreFollowPose = undefined;
      } else {
        this.three.setWallCutaway(true);
      }
    }
    this.onPatrolStatusChange?.(this.getPatrolStatus());
  }

  private focusHighlightGroup = new THREE.Group();
  private focusAnimRaf = 0;

  public focusUnit(unitId: string, plan?: Plan): UniversalExecutableUnitSpec | undefined {
    const targetPlan = plan || this.lastPlan;
    if (!targetPlan) return undefined;
    this.lastPlan = targetPlan;
    if (!this.enabled) {
      this.setEnabled(true, targetPlan);
    }
    const compiled = compileUniversalAuXau(targetPlan);
    const unit =
      compiled.units.find((u) => u.id === unitId || u.xauCode === unitId || u.au.auCode === unitId) ||
      compiled.units[0];
    if (!unit) return undefined;

    if (!this.focusHighlightGroup.parent) {
      this.focusHighlightGroup.name = "actiscape-au-focus-highlight";
      this.three.scene.add(this.focusHighlightGroup);
    }
    this.focusHighlightGroup.clear();

    const mfCtrl = (window as any).__actiscapeMultiFloor3D;
    const isMulti = Boolean((targetPlan.source as any)?.multiFloor?.levels?.length >= 2);
    let baseY = 0;
    if (isMulti && unit.floor === 2) {
      const curMode = String(this.currentFloorMode);
      if (curMode !== "2" && curMode !== "exploded") {
        mfCtrl?.setViewMode?.("exploded");
      }
      const modeAfter = String(this.currentFloorMode);
      baseY = modeAfter === "2" ? 0 : modeAfter === "exploded" ? this.currentFloorElevM + 2.55 : this.currentFloorElevM;
    }

    const cx = (unit.bounds.x + unit.bounds.w / 2) / 1000;
    const cz = (unit.bounds.y + unit.bounds.d / 2) / 1000;
    const radius = Math.max(1.05, Math.hypot(unit.bounds.w, unit.bounds.d) / 2000);

    // Build glowing AU cluster focus ring + member furniture pedestals
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.92, radius * 1.0, 56),
      new THREE.MeshBasicMaterial({
        color: unit.status === "blocked" ? "#ef4444" : "#f59e0b",
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(cx, baseY + 0.045, cz);
    this.focusHighlightGroup.add(outerRing);

    const floorSourcePlan =
      unit.floor === 2
        ? ((targetPlan.source as any)?.multiFloor?.levels?.find((l: any) => l.level === 2)?.plan || targetPlan)
        : targetPlan;
    const memberSet = new Set(unit.au.memberIds);
    for (const f of floorSourcePlan.furniture || []) {
      if (!memberSet.has(f.id)) continue;
      const fw = Math.max(0.45, (f.w || 600) / 1000 + 0.14);
      const fd = Math.max(0.45, (f.d || 600) / 1000 + 0.14);
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(fw, fd),
        new THREE.MeshBasicMaterial({
          color: "#fbbf24",
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = -((f.rot || 0) * Math.PI) / 180;
      pad.position.set(f.x / 1000, baseY + 0.042, f.y / 1000);
      this.focusHighlightGroup.add(pad);
    }

    // Smoothly fly camera to frame the AU cluster
    if (this.focusAnimRaf) cancelAnimationFrame(this.focusAnimRaf);
    const controls = (this.three as any).controls;
    const cam = this.three.camera;
    const startPos = cam.position.clone();
    const startTarget = controls?.target ? controls.target.clone() : new THREE.Vector3(cx, baseY + 0.6, cz);
    const endTarget = new THREE.Vector3(cx, baseY + 0.68, cz);
    const dist = Math.max(3.6, Math.min(8.2, radius * 2.15));
    const endPos = new THREE.Vector3(cx + dist * 0.72, baseY + dist * 0.76, cz + dist * 0.78);
    const t0 = performance.now();

    const stepFly = (now: number) => {
      const k = Math.min(1, (now - t0) / 380);
      const ease = 1 - Math.pow(1 - k, 3);
      cam.position.lerpVectors(startPos, endPos, ease);
      if (controls?.target) {
        controls.target.lerpVectors(startTarget, endTarget, ease);
        controls.update();
      } else {
        cam.lookAt(endTarget);
      }
      this.three.invalidate();
      if (k < 1) {
        this.focusAnimRaf = requestAnimationFrame(stepFly);
      } else {
        this.focusAnimRaf = 0;
      }
    };
    this.focusAnimRaf = requestAnimationFrame(stepFly);
    return unit;
  }
}
