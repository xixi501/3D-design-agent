import * as THREE from "three";
import {
  checkScene,
  detectRooms,
  wallGeometry,
  type Furniture,
  type Plan,
} from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";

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
  code: string,
  title: string,
  sub: string,
  blocked: boolean,
): { sprite: THREE.Sprite; tex: THREE.Texture; mat: THREE.SpriteMaterial } {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 116;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, c.width, c.height);

  const bg = blocked ? "rgba(153, 27, 27, 0.93)" : "rgba(13, 74, 68, 0.92)";
  const border = blocked ? "#fca5a5" : "#5eead4";
  const pillW = 604;
  const pillH = 88;
  const x = (c.width - pillW) / 2;
  const y = (c.height - pillH) / 2;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 20);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left XAU code tag
  ctx.fillStyle = blocked ? "#ef4444" : "#14b8a6";
  ctx.beginPath();
  ctx.roundRect(x + 14, y + 15, 134, 30, 9);
  ctx.fill();
  ctx.fillStyle = "#082f2c";
  if (blocked) ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px 'Noto Sans SC', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(code, x + 81, y + 30);

  // Main title
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 24px 'Noto Sans SC', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(title, x + 162, y + 31, pillW - 180);

  // Contract status subtitle
  ctx.fillStyle = blocked ? "#fecaca" : "#ccfbf1";
  ctx.font = "500 18px 'Noto Sans SC', sans-serif";
  ctx.fillText(sub, x + 18, y + 66, pillW - 36);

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
  sprite.scale.set(2.55, 0.46, 1);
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
  ctx.fillStyle = blocked ? "#dc2626" : "#0284c7";
  ctx.beginPath();
  ctx.arc(48, 48, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 38px 'Noto Sans SC', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(stepNum), 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.38, 0.38, 1);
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
  } {
    const explicitUnits = (((plan.source as any)?.activityUnits || []) as ExecutableActivityUnitSpec[]).filter(
      (u) => (u.floor || 1) === floorNum,
    );
    const explicitFlows = (((plan.source as any)?.activityFlows || []) as ActivityFlowPathSpec[]).filter(
      (f) => (f.floor || 1) === floorNum,
    );
    if (explicitUnits.length) {
      return { units: explicitUnits, flows: explicitFlows };
    }

    const geo = wallGeometry(plan);
    const rooms = detectRooms(plan, geo);
    const units: ExecutableActivityUnitSpec[] = [];
    const centers: Array<{ name: string; x: number; y: number }> = [];

    rooms.regions.forEach((r: any, idx: number) => {
      const rname = r.labels[0]?.name || `空间${idx + 1}`;
      const bx = r.bb.x + 260;
      const by = r.bb.y + 260;
      const bw = Math.max(1100, r.bb.w - 520);
      const bd = Math.max(1100, r.bb.h - 520);
      const cx = r.bb.x + r.bb.w / 2;
      const cy = r.bb.y + r.bb.h / 2;
      centers.push({ name: rname, x: cx, y: cy });

      let category: ExecutableActivityUnitSpec["category"] = "living";
      let title = `${rname}活动单元`;
      let contracts = ["动线净宽 ≥ 750mm", "门柜开合零碰撞"];
      if (/老|康养|护|卧/.test(rname)) {
        category = /老|康养|护/.test(rname) ? "eldercare" : "living";
        title = /老|康养/.test(rname) ? `${rname}起夜看护单元` : `${rname}睡眠收纳单元`;
        contracts = ["轮椅回转 ≥ Ø1500mm", "柜门 600mm 开启无阻"];
      } else if (/研|学|书|训|会|教|实/.test(rname)) {
        category = "seminar";
        title = `${rname}协作互动单元`;
        contracts = ["退椅包络 800mm 畅通", "主屏视域无遮挡"];
      } else if (/展|体验|商|接待/.test(rname)) {
        category = "commercial";
        title = `${rname}导览体验单元`;
        contracts = ["双人并行动线 ≥ 1100mm", "鸿蒙声光联动就绪"];
      } else if (/厨|餐/.test(rname)) {
        title = `${rname}备餐餐叙单元`;
        contracts = ["餐椅抽拉净空达标", "递菜回游动线畅通"];
      } else if (/卫|浴/.test(rname)) {
        category = "eldercare";
        title = `${rname}无障碍洗护单元`;
        contracts = ["门扇开启零干涉", "60GHz 防跌倒覆盖"];
      }

      const inRoomIds = plan.furniture
        .filter((f) => f.x >= r.bb.x - 100 && f.x <= r.bb.x + r.bb.w + 100 && f.y >= r.bb.y - 100 && f.y <= r.bb.y + r.bb.h + 100)
        .map((f) => f.id);

      units.push({
        id: `auto-xau-${floorNum}-${idx}`,
        code: `XAU-${floorNum}0${idx + 1}`,
        title,
        category,
        floor: floorNum,
        bounds: { x: bx, y: by, w: bw, d: bd },
        anchorIds: inRoomIds,
        contracts,
      });
    });

    const flows: ActivityFlowPathSpec[] = [];
    if (centers.length >= 2) {
      // Order centers logically: entry/living/corridor -> dining/seminar -> bedroom/bath
      const ordered = [...centers].sort((a, b) => {
        const rank = (n: string) =>
          /玄关|过厅|走|客|大堂|展/.test(n) ? 0 : /餐|研|训|会/.test(n) ? 1 : /卧|书/.test(n) ? 2 : 3;
        return rank(a.name) - rank(b.name);
      });
      flows.push({
        id: `auto-flow-${floorNum}`,
        label: floorNum === 2 ? "二层核心活动串联流线" : "首层高频人群活动主流线",
        floor: floorNum,
        points: ordered.slice(0, 5).map((c) => [Math.round(c.x), Math.round(c.y)]),
      });
    }
    return { units, flows };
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

    const { units, flows } = this.inferUnitsAndFlows(plan, floorNum);
    let blockedCount = 0;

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
          color: isBlocked ? "#ef4444" : "#0d9488",
          transparent: true,
          opacity: isBlocked ? 0.17 : 0.09,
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
            color: isBlocked ? "#dc2626" : "#14b8a6",
            transparent: true,
            opacity: 0.88,
          }),
        ),
      );
      floorRoot.add(borderLine);

      // Floating XAU capsule badge
      const subText = isBlocked ? `阻断告警：${String(reason).slice(0, 26)}` : String(reason).slice(0, 32);
      const badge = makeBadgeSprite(u.code, u.title, subText, isBlocked);
      this.tt(badge.tex);
      this.tm(badge.mat);
      badge.sprite.position.set(cx, 1.05, cz);
      floorRoot.add(badge.sprite);
    }

    // 2. Render Human Activity Flow Ribbons + Directional Chevrons + Step Nodes
    for (const fl of flows) {
      if (!fl.points || fl.points.length < 2) continue;
      const flowBlocked = fl.status === "blocked" || hasGlobalFlowBlock;
      const flowColor = flowBlocked ? "#f97316" : "#0284c7";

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

        // Directional arrow cones every 1.1m along the flow path
        const arrowCount = Math.max(1, Math.floor(segLen / 1.1));
        for (let a = 1; a <= arrowCount; a++) {
          const t = a / (arrowCount + 1);
          const ap = p0.clone().addScaledVector(segVec, t);
          const cone = new THREE.Mesh(
            this.tg(new THREE.ConeGeometry(0.09, 0.22, 12)),
            this.tm(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.92 })),
          );
          cone.position.set(ap.x, 0.042, ap.z);
          cone.rotation.order = "YXZ";
          cone.rotation.y = yaw;
          cone.rotation.x = Math.PI / 2;
          floorRoot.add(cone);
        }
      }

      fl.points.forEach(([px, py], stepIdx) => {
        const node = makeStepNodeSprite(stepIdx + 1, flowBlocked);
        this.tt(node.tex);
        this.tm(node.mat);
        node.sprite.position.set(px / 1000, 0.26, py / 1000);
        floorRoot.add(node.sprite);
      });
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
            color: isDoorBlocked ? "#ef4444" : "#10b981",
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
            color: isItemBlocked ? "#ef4444" : isCabinetOrOpenable ? "#14b8a6" : "#38bdf8",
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
              color: isItemBlocked ? "#dc2626" : "#0f766e",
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
    this.onStatsChange?.(this.lastStats);
    this.three.invalidate();
  }
}
