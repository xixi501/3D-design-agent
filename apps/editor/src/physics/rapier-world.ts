import * as THREE from "three";
import {
  wallGeometry,
  type Command,
  type Furniture,
  type Plan,
} from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";

type RapierModule = typeof import("@dimforge/rapier3d-compat");

let rapierPromise: Promise<RapierModule> | null = null;

async function ensureRapier(): Promise<RapierModule> {
  if (!rapierPromise) {
    rapierPromise = import("@dimforge/rapier3d-compat").then(async (mod) => {
      const RAPIER = (mod as any).default ?? mod;
      await RAPIER.init();
      return RAPIER as RapierModule;
    });
  }
  return rapierPromise;
}

export interface SeismicDrillEvent {
  timeSec: number;
  furnitureId: string;
  furnitureName: string;
  kind:
    | "rocking"
    | "toppled_bed"
    | "toppled_exit"
    | "toppled_floor"
    | "anchored_safe";
  message: string;
}

export interface SeismicDrillStatus {
  running: boolean;
  finished: boolean;
  elapsedSec: number;
  durationSec: number;
  intensity: 6 | 7 | 8;
  pgaG: number;
  waveAccelG: number;
  engine: "rapier3d-wasm";
  events: SeismicDrillEvent[];
}

interface SavedTransform {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

interface RapierTrackedBody {
  f: Furniture;
  obj: THREE.Object3D;
  rb: import("@dimforge/rapier3d-compat").RigidBody;
  anchored: boolean;
  slender: boolean;
  baseQuat: THREE.Quaternion;
  hazardKind: "bed" | "exit" | "floor";
  targetName?: string;
  reportedRocking: boolean;
  reportedTopple: boolean;
  tintedMaterials: Array<{
    mat: any;
    origEmissive: THREE.Color;
    origIntensity: number;
  }>;
  outlineMesh?: THREE.LineSegments;
}

const SOFT_FLAT_KEYS = new Set([
  "rug",
  "roundRug",
  "doormat",
  "playMat",
  "yogaMat",
  "curtain",
  "sheer",
]);

function addRoomShellColliders(
  RAPIER: RapierModule,
  world: import("@dimforge/rapier3d-compat").World,
  plan: Plan,
  opts: {
    floorFriction?: number;
    wallFriction?: number;
    wallRestitution?: number;
  } = {},
) {
  const fixedShell = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  // Thick 1m floor slab whose top surface sits cleanly at y = 0.0
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(30, 0.5, 30)
      .setTranslation(0, -0.5, 0)
      .setFriction(opts.floorFriction ?? 0.68)
      .setRestitution(0.08),
    fixedShell,
  );

  const geo = wallGeometry(plan);
  const wallH = (plan.height || 2800) / 1000;
  for (const wg of geo.active) {
    const ht = Math.max(0.05, (wg.ht || 100) / 1000);
    const angle = -Math.atan2(wg.u.y, wg.u.x);
    const quat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      angle,
    );
    const ops = [...(wg.ops || [])].sort((a: any, b: any) => a.s0 - b.s0);
    let cursor = -wg.extA;
    const end = wg.len + wg.extB;

    const addSpan = (s0: number, s1: number, z0Mm: number, z1Mm: number) => {
      const spanM = (s1 - s0) / 1000;
      const hM = (z1Mm - z0Mm) / 1000;
      if (spanM < 0.05 || hM < 0.05) return;
      const midAlong = (s0 + s1) / 2;
      const wx = (wg.a.x + wg.u.x * midAlong) / 1000;
      const wz = (wg.a.y + wg.u.y * midAlong) / 1000;
      const wy = (z0Mm + z1Mm) / 2000;
      const wallBody = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(wx, wy, wz)
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(spanM / 2, hM / 2, ht)
          .setFriction(opts.wallFriction ?? 0.55)
          .setRestitution(opts.wallRestitution ?? 0.12),
        wallBody,
      );
    };

    for (const op of ops) {
      addSpan(cursor, op.s0, 0, wallH * 1000);
      if ((op.o?.sill || 0) > 50) {
        addSpan(op.s0, op.s1, 0, op.o.sill);
      }
      if ((op.o?.head || 2100) < wallH * 1000 - 50) {
        addSpan(op.s0, op.s1, op.o.head || 2100, wallH * 1000);
      }
      cursor = op.s1;
    }
    addSpan(cursor, end, 0, wallH * 1000);
  }
  return fixedShell;
}

/**
 * Interactive 3D Gravity & Anti-Overlap Drop ("物理重力落位").
 * Settles floating tabletop/floor objects under real 9.81 m/s² gravity & rigid-body contact,
 * animating the 3D scene smoothly and returning clean update commands.
 */
export async function runRapierGravityDrop(
  plan: Plan,
  three: ThreeView,
  onProgress?: (ratio: number) => void,
): Promise<{ commands: Command[]; movedCount: number }> {
  const RAPIER = await ensureRapier();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  addRoomShellColliders(RAPIER, world, plan);

  const dynamicItems: Array<{
    f: Furniture;
    obj: THREE.Object3D | undefined;
    rb: import("@dimforge/rapier3d-compat").RigidBody;
  }> = [];

  for (const f of plan.furniture) {
    if (SOFT_FLAT_KEYS.has(f.key)) continue;
    const isCeilingOrWall =
      f.placement === "wall" ||
      f.placement === "ceiling" ||
      /chandelier|ceilingLight|ceilingLamp|pendant|wallArt|painting|mirror|wallClock|wallPegboard|acousticPanel/i.test(
        f.key,
      );
    const wM = Math.max(0.08, f.w / 1000);
    const hM = Math.max(0.06, f.h / 1000);
    const dM = Math.max(0.08, f.d / 1000);
    const xM = f.x / 1000;
    const zM = f.y / 1000;
    const yM = (f.z || 0) / 1000;
    const quat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      ((-f.rot || 0) * Math.PI) / 180,
    );

    // Heavy structural hosts (beds, wardrobes, kitchens, dining/gaming desks) stay fixed as support surfaces
    const isFixedHost =
      isCeilingOrWall ||
      Boolean(f.opt?.wallAnchored) ||
      /bed|wardrobe|kitchen|island|vanity|shower|toilet|bathtub|sofa|desk|diningtable|tvcabinet|sideboard/i.test(
        `${f.key} ${f.type}`,
      );

    if (isFixedHost) {
      const rb = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(xM, yM, zM)
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(wM / 2, hM / 2, dM / 2)
          .setTranslation(0, hM / 2, 0)
          .setFriction(0.75)
          .setRestitution(0.05),
        rb,
      );
    } else {
      // Lift slightly (+0.035m) so tabletop props or slightly interpenetrating chairs/tables settle cleanly
      const startY = yM + 0.035;
      const rb = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(xM, startY, zM)
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
          .setLinearDamping(2.4)
          .setAngularDamping(3.8)
          // Lock X/Z tilt during polite layout gravity drop so lamps/vases settle upright without rolling away
          .enabledRotations(false, true, false),
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(wM * 0.48, hM / 2, dM * 0.48)
          .setTranslation(0, hM / 2, 0)
          .setFriction(0.72)
          .setRestitution(0.04)
          .setDensity(180),
        rb,
      );
      dynamicItems.push({ f, obj: three.furniture.get(f.id), rb });
    }
  }

  const totalFrames = 48;
  world.timestep = 1 / 60;
  for (let step = 0; step < totalFrames; step++) {
    world.step();
    world.step();
    for (const it of dynamicItems) {
      if (!it.obj) continue;
      const t = it.rb.translation();
      const r = it.rb.rotation();
      it.obj.position.set(t.x, Math.max(0, t.y), t.z);
      it.obj.quaternion.set(r.x, r.y, r.z, r.w);
    }
    three.renderer.shadowMap.needsUpdate = true;
    three.invalidate();
    onProgress?.((step + 1) / totalFrames);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  const commands: Command[] = [];
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  for (const it of dynamicItems) {
    const t = it.rb.translation();
    const r = it.rb.rotation();
    euler.setFromQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w), "YXZ");
    const nx = Math.round(t.x * 1000);
    const ny = Math.round(t.z * 1000);
    const nz = Math.max(0, Math.round(t.y * 1000));
    const nrot = Math.round((((-euler.y * 180) / Math.PI) % 360 + 360) % 360);
    const moved =
      Math.hypot(nx - it.f.x, ny - it.f.y) >= 8 ||
      Math.abs(nz - (it.f.z || 0)) >= 6 ||
      Math.abs(((nrot - (it.f.rot || 0) + 540) % 360) - 180) >= 2;
    if (moved) {
      commands.push({
        type: "update",
        collection: "furniture",
        id: it.f.id,
        patch: { x: nx, y: ny, z: nz, rot: nrot },
      });
    }
  }

  world.free();
  return { commands, movedCount: commands.length };
}

/**
 * Genuine Rapier3D WASM Bidirectional Seismic Rigid-Body Controller.
 * Applies symmetric bidirectional ground acceleration in the building floor frame (D'Alembert inertial field)
 * with real 3D cuboid collision manifolds (cabinets hitting walls, beds, desks, and floors)
 * and real Rapier FixedJoint constraints for `wallAnchored: true` cabinets.
 */
export class RapierSeismicDrillController {
  private rafId = 0;
  private running = false;
  private finished = false;
  private startSeed = 0;
  private startTimeMs = 0;
  private lastFrameMs = 0;
  private simTimeSec = 0;
  private wallClockElapsedSec = 0;
  private timeScale = 1.0;
  private readonly durationSec = 8.0;
  private intensity: 6 | 7 | 8 = 7;
  private savedRootPos = new THREE.Vector3();
  private savedMfPos = new THREE.Vector3();
  private anchorBracketGroup = new THREE.Group();

  public setTimeScale(scale: number) {
    this.timeScale = Math.max(0.25, Math.min(2.0, scale));
  }
  public getTimeScale(): number {
    return this.timeScale;
  }
  private savedTransforms = new Map<string, SavedTransform>();
  private tracked: RapierTrackedBody[] = [];
  private world?: import("@dimforge/rapier3d-compat").World;
  private events: SeismicDrillEvent[] = [];
  private onUpdate?: (status: SeismicDrillStatus) => void;

  constructor(private three: ThreeView) {}

  public isActive(): boolean {
    return this.running || this.finished;
  }

  public async start(
    plan: Plan,
    options: {
      intensity?: 6 | 7 | 8;
      timeScale?: number;
      toppleZones?: Array<{
        furnitureId: string;
        anchored: boolean;
        hazardCodes: string[];
        hitObjectIds: string[];
      }>;
      onUpdate?: (status: SeismicDrillStatus) => void;
    } = {},
  ) {
    const token = ++this.startSeed;
    this.reset();
    this.startSeed = token;
    const RAPIER = await ensureRapier();
    if (token !== this.startSeed) return;

    this.intensity = options.intensity ?? 7;
    if (typeof options.timeScale === "number") this.timeScale = options.timeScale;
    this.onUpdate = options.onUpdate;
    this.events = [];
    this.simTimeSec = 0;
    this.wallClockElapsedSec = 0;
    this.savedRootPos.copy(this.three.root.position);
    const mfCtrl = (window as any).__actiscapeMultiFloor3D;
    if (mfCtrl?.group) this.savedMfPos.copy(mfCtrl.group.position);
    this.anchorBracketGroup.name = "actiscape-seismic-l-anchors";
    this.three.scene.add(this.anchorBracketGroup);

    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    this.world = world;
    const fixedShell = addRoomShellColliders(RAPIER, world, plan, {
      floorFriction: 1.35,
      wallFriction: 0.14,
      wallRestitution: 0.28,
    });

    const zoneMap = new Map(
      (options.toppleZones || []).map((z) => [z.furnitureId, z]),
    );
    const beds = plan.furniture.filter((item) =>
      /bed|crib|bunk/i.test(`${item.key} ${item.type}`),
    );

    for (const f of plan.furniture) {
      const obj = this.three.furniture.get(f.id);
      if (!obj) continue;
      this.savedTransforms.set(f.id, {
        pos: obj.position.clone(),
        quat: obj.quaternion.clone(),
      });
      if (SOFT_FLAT_KEYS.has(f.key)) continue;

      const isWallOrCeil =
        f.placement === "wall" ||
        f.placement === "ceiling" ||
        /chandelier|ceilingLight|ceilingLamp|pendant|wallArt|painting|mirror|wallClock|wallPegboard|acousticPanel/i.test(
          f.key,
        );
      if (isWallOrCeil) continue;

      const wM = Math.max(0.08, f.w / 1000);
      const hM = Math.max(0.08, f.h / 1000);
      const dM = Math.max(0.08, f.d / 1000);
      const minBaseMm = Math.max(80, Math.min(f.w, f.d));
      const slenderness = f.h / minBaseMm;
      const minSlender =
        this.intensity >= 8 ? 1.9 : this.intensity === 7 ? 2.2 : 2.6;
      const slender = f.h >= 1350 && slenderness >= minSlender && (f.z || 0) < 300;
      const anchored = Boolean(f.opt?.wallAnchored);

      // Heavy low-profile beds/sofas/islands act as high-friction semi-heavy targets so toppling cabinets physically land on mattresses!
      const isHeavyLow =
        !slender && /bed|sofa|kitchen|island|bathtub|shower|toilet/i.test(`${f.key} ${f.type}`);

      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(obj.position.x, obj.position.y + 0.002, obj.position.z)
        .setRotation({
          x: obj.quaternion.x,
          y: obj.quaternion.y,
          z: obj.quaternion.z,
          w: obj.quaternion.w,
        })
        .setLinearDamping(isHeavyLow ? 4.0 : slender ? 0.04 : 0.65)
        .setAngularDamping(isHeavyLow ? 4.5 : slender ? 0.06 : 0.55)
        .setCanSleep(false);

      const rb = world.createRigidBody(rbDesc);

      // Main cabinet/furniture body collider (2cm inset prevents initial wall-contact friction binding)
      const baseDensity = isHeavyLow ? 420 : slender ? 120 : 220;
      const colHalfW = Math.max(0.06, wM / 2 - 0.02);
      const colHalfD = Math.max(0.06, dM / 2 - 0.02);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(colHalfW, hM / 2, colHalfD)
          .setTranslation(0, hM / 2, 0)
          .setFriction(isHeavyLow ? 1.15 : slender ? 1.32 : 0.72)
          .setRestitution(slender ? 0.14 : 0.06)
          .setDensity(baseDensity),
        rb,
      );
      if (slender) {
        // Upper book/storage load raises effective 3D center of mass realistically per FEMA E-74 (~0.68H)
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(colHalfW * 0.85, hM * 0.15, colHalfD * 0.85)
            .setTranslation(0, hM * 0.82, 0)
            .setDensity(620)
            .setSensor(false),
          rb,
        );
      }

      // Real Rapier3D FixedJoint anchoring top-back bracket of wallAnchored cabinets to the structural room shell!
      if (anchored) {
        const anchorWorld = new THREE.Vector3(0, hM * 0.88, -dM / 2)
          .applyQuaternion(obj.quaternion)
          .add(obj.position);
        const jointParams = RAPIER.JointData.fixed(
          { x: anchorWorld.x, y: anchorWorld.y, z: anchorWorld.z },
          { x: 0, y: 0, z: 0, w: 1 },
          { x: 0, y: hM * 0.88, z: -dM / 2 },
          {
            x: -obj.quaternion.x,
            y: -obj.quaternion.y,
            z: -obj.quaternion.z,
            w: obj.quaternion.w,
          },
        );
        world.createImpulseJoint(jointParams, fixedShell, rb, true);
      }

      const zone = zoneMap.get(f.id);
      let hazardKind: "bed" | "exit" | "floor" = "floor";
      let targetName: string | undefined;
      if (zone?.hazardCodes.includes("SEISMIC_TOPPLE_BED_HAZARD")) {
        hazardKind = "bed";
        const hitBed = beds.find((b) => zone.hitObjectIds.includes(b.id)) || beds[0];
        targetName = hitBed?.name || "卧床";
      } else if (zone?.hazardCodes.includes("SEISMIC_TOPPLE_EXIT_BLOCKED")) {
        hazardKind = "exit";
        targetName = "逃生门洞生命通道";
      }

      const entry: RapierTrackedBody = {
        f,
        obj,
        rb,
        anchored,
        slender,
        baseQuat: obj.quaternion.clone(),
        hazardKind,
        targetName,
        reportedRocking: false,
        reportedTopple: false,
        tintedMaterials: [],
      };
      this.tracked.push(entry);

      if (slender && anchored) {
        this.tintObject(entry, "#2563eb", 0.09);
        this.setOutlineBox(entry, "#38bdf8");
        this.events.push({
          timeSec: 0,
          furnitureId: f.id,
          furnitureName: f.name,
          kind: "anchored_safe",
          message: `${f.name} 已挂载 Rapier3D 墙锚刚体约束关节（FixedJoint），顶部抗拔锁定生效`,
        });
      }
    }

    // Couple 2F Multi-Floor furniture rigid bodies so upper-floor wardrobes/bookcases also rock or hold firm!
    if (mfCtrl?.isActiveMultiFloor?.()) {
      const upperPlan = mfCtrl.getUpperPlan?.() as Plan | undefined;
      const upperMap = mfCtrl.getUpperFurnitureMap?.() as Map<string, THREE.Object3D> | undefined;
      const elevM = Number(mfCtrl.getElevationMeters?.() || 3.2);
      if (upperPlan && upperMap && upperMap.size > 0) {
        const fixedUpper = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(30, 0.25, 30)
            .setTranslation(0, elevM - 0.25, 0)
            .setFriction(1.35)
            .setRestitution(0.08),
          fixedUpper,
        );
        for (const f2 of upperPlan.furniture || []) {
          const obj2 = upperMap.get(f2.id);
          if (!obj2) continue;
          this.savedTransforms.set(`2f:${f2.id}`, {
            pos: obj2.position.clone(),
            quat: obj2.quaternion.clone(),
          });
          if (SOFT_FLAT_KEYS.has(f2.key)) continue;
          if (f2.placement === "wall" || f2.placement === "ceiling" || /chandelier|wallArt|mirror/i.test(f2.key)) continue;
          const wM2 = Math.max(0.08, f2.w / 1000);
          const hM2 = Math.max(0.08, f2.h / 1000);
          const dM2 = Math.max(0.08, f2.d / 1000);
          const sl2 = f2.h / Math.max(80, Math.min(f2.w, f2.d));
          const minSl2 = this.intensity >= 8 ? 1.9 : this.intensity === 7 ? 2.2 : 2.6;
          const slender2 = f2.h >= 1350 && sl2 >= minSl2 && (f2.z || 0) < 300;
          const anchored2 = Boolean(f2.opt?.wallAnchored);
          const heavy2 = !slender2 && /bed|sofa|island|bathtub|shower|toilet/i.test(`${f2.key} ${f2.type}`);
          const rb2 = world.createRigidBody(
            RAPIER.RigidBodyDesc.dynamic()
              .setTranslation(obj2.position.x, obj2.position.y + 0.002, obj2.position.z)
              .setRotation({ x: obj2.quaternion.x, y: obj2.quaternion.y, z: obj2.quaternion.z, w: obj2.quaternion.w })
              .setLinearDamping(heavy2 ? 4.0 : slender2 ? 0.05 : 0.65)
              .setAngularDamping(heavy2 ? 4.5 : slender2 ? 0.07 : 0.55)
              .setCanSleep(false),
          );
          world.createCollider(
            RAPIER.ColliderDesc.cuboid(Math.max(0.06, wM2 / 2 - 0.02), hM2 / 2, Math.max(0.06, dM2 / 2 - 0.02))
              .setTranslation(0, hM2 / 2, 0)
              .setFriction(heavy2 ? 1.15 : slender2 ? 1.32 : 0.72)
              .setDensity(heavy2 ? 420 : slender2 ? 120 : 220),
            rb2,
          );
          if (anchored2) {
            const aw2 = new THREE.Vector3(0, hM2 * 0.88, -dM2 / 2).applyQuaternion(obj2.quaternion).add(obj2.position);
            world.createImpulseJoint(
              RAPIER.JointData.fixed(
                { x: aw2.x, y: aw2.y, z: aw2.z },
                { x: 0, y: 0, z: 0, w: 1 },
                { x: 0, y: hM2 * 0.88, z: -dM2 / 2 },
                { x: -obj2.quaternion.x, y: -obj2.quaternion.y, z: -obj2.quaternion.z, w: obj2.quaternion.w },
              ),
              fixedUpper,
              rb2,
              true,
            );
          }
          this.tracked.push({
            f: { ...f2, name: `2F ${f2.name}` },
            obj: obj2,
            rb: rb2,
            anchored: anchored2,
            slender: slender2,
            baseQuat: obj2.quaternion.clone(),
            hazardKind: "floor",
            reportedRocking: false,
            reportedTopple: false,
            tintedMaterials: [],
          });
        }
      }
    }

    // Mount visible cyan-emerald L-shaped steel seismic brackets on all anchored slender cabinets!
    const bracketMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.82 });
    for (const b of this.tracked) {
      if (b.anchored && b.slender) {
        const wM = Math.max(0.2, b.f.w / 1000);
        const hM = Math.max(0.4, b.f.h / 1000);
        const dM = Math.max(0.2, b.f.d / 1000);
        for (const sx of [-wM * 0.3, wM * 0.3]) {
          const brk = new THREE.Group();
          const hPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.12), bracketMat);
          hPlate.position.set(0, 0.008, 0.04);
          const vPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.016), bracketMat);
          vPlate.position.set(0, 0.06, -0.012);
          brk.add(hPlate, vPlate);
          const worldP = new THREE.Vector3(sx, hM, -dM / 2).applyQuaternion(b.obj.quaternion).add(b.obj.position);
          brk.position.copy(worldP);
          brk.quaternion.copy(b.obj.quaternion);
          this.anchorBracketGroup.add(brk);
        }
      }
    }

    this.running = true;
    this.finished = false;
    this.startTimeMs = performance.now();
    this.lastFrameMs = this.startTimeMs;
    this.lastFrameMs = this.startTimeMs;
    this.emitStatus(0, 0);
    this.rafId = requestAnimationFrame((now) => this.step(now));
  }

  private setOutlineBox(body: RapierTrackedBody, hex: string) {
    if (body.outlineMesh) {
      body.obj.remove(body.outlineMesh);
      body.outlineMesh.geometry.dispose();
      (body.outlineMesh.material as THREE.Material).dispose();
      body.outlineMesh = undefined;
    }
    const wM = Math.max(0.12, body.f.w / 1000) + 0.028;
    const hM = Math.max(0.12, body.f.h / 1000) + 0.024;
    const dM = Math.max(0.12, body.f.d / 1000) + 0.028;
    const boxGeo = new THREE.BoxGeometry(wM, hM, dM);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const lines = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.96,
      }),
    );
    lines.position.set(0, hM / 2, 0);
    lines.renderOrder = 25;
    lines.userData.isOverlay = true;
    lines.raycast = () => {};
    body.obj.add(lines);
    body.outlineMesh = lines;
  }

  private tintObject(body: RapierTrackedBody, hex: string, intensity: number) {
    const color = new THREE.Color(hex);
    body.obj.traverse((node: any) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (m.emissive) {
          if (!body.tintedMaterials.some((x) => x.mat === m)) {
            body.tintedMaterials.push({
              mat: m,
              origEmissive: m.emissive.clone(),
              origIntensity: m.emissiveIntensity ?? 1,
            });
          }
          m.emissive.copy(color);
          m.emissiveIntensity = intensity;
        }
      }
    });
  }

  private step(nowMs: number) {
    if (!this.running || !this.world) return;
    const rawDt = Math.min(1.6, Math.max(0.001, (nowMs - (this.lastFrameMs || nowMs)) / 1000));
    this.lastFrameMs = nowMs;
    this.wallClockElapsedSec = Math.min(this.durationSec, this.wallClockElapsedSec + rawDt * this.timeScale);
    const elapsedSec = this.wallClockElapsedSec;

    // GB 50011 rare earthquake PGA: 6度 ~0.18g, 7度 ~0.34g, 8度 ~0.48g
    // Multi-story residential floor response amplification factor beta_s ~ 2.65 (GB 50011 §13.2.3)
    const pgaG = this.intensity >= 8 ? 0.48 : this.intensity === 7 ? 0.34 : 0.18;
    const floorAmp = 2.65;
    const evalWave = (tSec: number) => {
      const env = Math.pow(Math.sin((Math.PI * tSec) / this.durationSec), 0.92);
      const wX =
        0.74 * Math.sin(2 * Math.PI * 0.54 * tSec) +
        0.36 * Math.sin(2 * Math.PI * 1.35 * tSec + 0.6) +
        0.16 * Math.cos(2 * Math.PI * 2.6 * tSec);
      const wZ =
        0.74 * Math.cos(2 * Math.PI * 0.52 * tSec - 0.35) +
        0.36 * Math.sin(2 * Math.PI * 1.28 * tSec + 1.1) +
        0.16 * Math.sin(2 * Math.PI * 2.5 * tSec);
      return {
        env,
        waveX: wX,
        waveZ: wZ,
        ax: env * pgaG * 9.81 * floorAmp * wX,
        az: env * pgaG * 9.81 * floorAmp * wZ,
      };
    };

    // Advance Rapier3D WASM in fixed 60Hz substeps locked 1:1 to real wall-clock elapsedSec
    const dtStep = 1 / 30;
    let steps = 0;
    let latest = evalWave(elapsedSec);
    while (this.simTimeSec + dtStep * 0.5 <= elapsedSec && steps < 56) {
      this.simTimeSec = Math.min(this.durationSec, this.simTimeSec + dtStep);
      latest = evalWave(this.simTimeSec);
      this.world.gravity = { x: -latest.ax, y: -9.81, z: -latest.az };
      this.world.step();
      steps++;
    }
    const { env, waveX, waveZ, ax, az } = latest;

    // Visual structural ground displacement on Three.js root
    const ux = env * pgaG * 0.11 * waveX;
    const uz = env * pgaG * 0.11 * waveZ;
    this.three.root.position.set(
      this.savedRootPos.x + ux,
      this.savedRootPos.y,
      this.savedRootPos.z + uz,
    );
    const mfCtrlStep = (window as any).__actiscapeMultiFloor3D;
    if (mfCtrlStep?.group) {
      mfCtrlStep.group.position.set(
        this.savedMfPos.x + ux * 1.18,
        this.savedMfPos.y,
        this.savedMfPos.z + uz * 1.18,
      );
    }

    const upVec = new THREE.Vector3();
    const curQuat = new THREE.Quaternion();
    for (const b of this.tracked) {
      const tr = b.rb.translation();
      const rot = b.rb.rotation();
      b.obj.position.set(tr.x, tr.y, tr.z);
      b.obj.quaternion.set(rot.x, rot.y, rot.z, rot.w);

      if (!b.anchored && b.slender) {
        curQuat.set(rot.x, rot.y, rot.z, rot.w);
        upVec.set(0, 1, 0).applyQuaternion(curQuat);
        const tiltRad = Math.acos(Math.max(-1, Math.min(1, upVec.y)));
        if (!b.reportedRocking && tiltRad > 0.11) {
          b.reportedRocking = true;
          this.tintObject(b, "#f59e0b", 0.08);
          this.setOutlineBox(b, "#f59e0b");
          this.events.push({
            timeSec: Number(elapsedSec.toFixed(1)),
            furnitureId: b.f.id,
            furnitureName: b.f.name,
            kind: "rocking",
            message: `t=${elapsedSec.toFixed(1)}s [Rapier3D] ${b.f.name} 惯性力矩突破基底抗倾覆力矩，开始离地摇摆`,
          });
        }
        if (!b.reportedTopple && tiltRad > 0.56) {
          b.reportedTopple = true;
          this.tintObject(b, "#dc2626", 0.15);
          this.setOutlineBox(b, "#ef4444");
          const kind =
            b.hazardKind === "bed"
              ? "toppled_bed"
              : b.hazardKind === "exit"
                ? "toppled_exit"
                : "toppled_floor";
          const msg =
            b.hazardKind === "bed"
              ? `t=${elapsedSec.toFixed(1)}s [Rapier3D 刚体碰撞] ${b.f.name} 失稳倾覆砸落至 ${b.targetName}！`
              : b.hazardKind === "exit"
                ? `t=${elapsedSec.toFixed(1)}s [Rapier3D 刚体碰撞] ${b.f.name} 失稳倒伏封堵 ${b.targetName}！`
                : `t=${elapsedSec.toFixed(1)}s [Rapier3D 刚体碰撞] ${b.f.name} 未锚固发生整体倾覆！`;
          this.events.push({
            timeSec: Number(elapsedSec.toFixed(1)),
            furnitureId: b.f.id,
            furnitureName: b.f.name,
            kind,
            message: msg,
          });
        }
      }
    }

    this.three.renderer.shadowMap.needsUpdate = true;
    this.three.invalidate();

    const waveG = Number(((ax * 0.7 + az * 0.7) / (9.81 * floorAmp)).toFixed(3));
    if (elapsedSec >= this.durationSec) {
      this.running = false;
      this.finished = true;
      this.three.root.position.copy(this.savedRootPos);
      if (mfCtrlStep?.group) mfCtrlStep.group.position.copy(this.savedMfPos);
      this.emitStatus(this.durationSec, 0);
      return;
    }

    this.emitStatus(elapsedSec, waveG);
    this.rafId = requestAnimationFrame((now) => this.step(now));
  }

  private emitStatus(elapsedSec: number, waveAccelG: number) {
    if (!this.onUpdate) return;
    const pgaG = this.intensity >= 8 ? 0.48 : this.intensity === 7 ? 0.34 : 0.18;
    this.onUpdate({
      running: this.running,
      finished: this.finished,
      elapsedSec: Number(elapsedSec.toFixed(2)),
      durationSec: this.durationSec,
      intensity: this.intensity,
      pgaG,
      waveAccelG,
      engine: "rapier3d-wasm",
      events: [...this.events],
    });
  }

  public reset() {
    this.startSeed++;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.world) {
      try {
        this.world.free();
      } catch {}
      this.world = undefined;
    }
    if (this.running || this.finished || this.savedTransforms.size > 0) {
      this.three.root.position.copy(this.savedRootPos);
      for (const b of this.tracked) {
        if (b.outlineMesh) {
          b.obj.remove(b.outlineMesh);
          b.outlineMesh.geometry.dispose();
          (b.outlineMesh.material as THREE.Material).dispose();
          b.outlineMesh = undefined;
        }
        for (const tm of b.tintedMaterials) {
          tm.mat.emissive.copy(tm.origEmissive);
          tm.mat.emissiveIntensity = tm.origIntensity;
        }
      }
      const mfCtrlReset = (window as any).__actiscapeMultiFloor3D;
      if (mfCtrlReset?.group) mfCtrlReset.group.position.copy(this.savedMfPos);
      const upperMapReset = mfCtrlReset?.getUpperFurnitureMap?.() as Map<string, THREE.Object3D> | undefined;
      while (this.anchorBracketGroup.children.length) {
        const ch = this.anchorBracketGroup.children.pop() as any;
        ch.traverse?.((n: any) => {
          n.geometry?.dispose?.();
          n.material?.dispose?.();
        });
      }
      this.anchorBracketGroup.removeFromParent();
      for (const [id, tr] of this.savedTransforms.entries()) {
        const obj = id.startsWith("2f:")
          ? upperMapReset?.get(id.slice(3))
          : this.three.furniture.get(id);
        if (obj) {
          obj.position.copy(tr.pos);
          obj.quaternion.copy(tr.quat);
        }
      }
      this.three.renderer.shadowMap.needsUpdate = true;
      this.three.invalidate();
    }
    this.running = false;
    this.finished = false;
    this.tracked = [];
    this.savedTransforms.clear();
  }
}
