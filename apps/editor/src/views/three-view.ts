import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import {
  wallGeometry,
  detectRooms,
  footprint,
  pointInPolygon,
  projectToWall,
  catalog,
  furnitureElevation,
  openEnvelope,
  openableSpec,
  checkScene,
  toggleActionCommand,
  type Plan,
  type Furniture,
  type Command,
} from "../../../../packages/scene-core/src/index.js";
import { Ov, Ba, j0, Cp } from "../modeling/furniture-3d.js";
import { ensureAssets } from "../modeling/asset-cache.js";
import { ensureHeroAssetsProgressive, heroAssetFor } from "../modeling/hero-assets.js";
import { buildExtendedFurniture3D } from "../modeling/extended-furniture.js";
import { upgradeProceduralFurnitureRealism, woodGrainTexture } from "../modeling/procedural-realism.js";
import { WebGLPathTracer } from "three-gpu-pathtracer";
import { Ko, zd, Qu, Lu, Ps, ei, Hd, qC } from "../modeling/surfaces.js";
import { Gr } from "../../../../packages/scene-core/src/inherited/footprints.js";
import type { EditBase } from "../api.js";
import { displayRoomName } from "../ui/labels.js";
import { RealismPipeline, createStudioBackdropTexture, type LightingMood } from "./realism.js";
export const floorColors: Record<string, string> = {
  oak: "#c7ab82",
  walnut: "#826145",
  wood: "#bd9b71",
  tile: "#ddd9ce",
  marble: "#e8e5df",
  concrete: "#acb1b2",
  carpet: "#a0aaa5",
  stone: "#b9b3a9",
  terrazzo: "#c9c7c0",
  white: "#eeeeea",
};
export const wallColors: Record<string, string> = {
  latexWhite: "#f3f0e9",
  latexWarm: "#e9dfcb",
  latexGray: "#bfc3c4",
  wood: "#ba956b",
  marble: "#e2ded3",
  tile: "#e4e2dc",
  concrete: "#b4b7b4",
};
const color = (
  name: string,
  colors: Record<string, string>,
  fallback: string,
) => (name?.startsWith("#") ? name : colors[name] || fallback);
export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  cameraPreset: "birdseye" | "eyelevel";
  cutawayEnabled: boolean;
  walkCeilingVisible: boolean;
}

export class ThreeView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.03, 500);
  controls: OrbitControls;
  root = new THREE.Group();
  furniture = new Map<string, THREE.Group>();
  plan?: Plan;
  base?: EditBase;
  selected?: THREE.BoxHelper;
  gizmo: TransformControls;
  gizmoMode: "translate" | "rotate" | "elevate" = "translate";
  private gizmoDragging = false;
  walking = false;
  keys = new Set<string>();
  yaw = 0;
  pitch = 0;
  generation = 0;
  lastSelected?: { id: string; collection: "openings" | "furniture" | "walls" };
  private highlightedId?: string;
  private highlightedCollection?: string;
  private wallGroups = new Map<string, THREE.Group>();
  onRadarSensorMove?: (sensorId: string, xMm: number, yMm: number, commit: boolean) => void;
  private envelopeLayer = new THREE.Group();
  private clock = new THREE.Clock();
  private lastClick?: { t: number; x: number; y: number };
  private walkDown?: { x: number; y: number };
  private orbitSave?: { position: THREE.Vector3; target: THREE.Vector3 };
  private interactionLayer = new THREE.Group();
  private roomLabels: THREE.Sprite[] = [];
  private groundFloorHidden = false;
  private envInitialized = false;
  private ensureEnv(): void {
    if (this.envInitialized) return;
    this.envInitialized = true;
    if (!this.scene.background) this.scene.background = createStudioBackdropTexture("day");
    // Lazy-initialized on first actual 3D render via this.ensureEnv()
  }
  labelsVisible = true;
  cutawayEnabled = true;
  cameraPreset: "birdseye" | "eyelevel" = "birdseye";
  lightingMood: LightingMood = "day";
  autoOrbit = false;
  onAutoOrbitChange?: (on: boolean) => void;
  onHeroLoadProgress?: (loaded: number, total: number) => void;
  private heroSwapQueue: string[] = [];
  private heroSwapRaf = 0;
  private lastRooms: any;
  private isDebugMode = false;
  private pickLayer = new THREE.Group();
  private pickGeo = new THREE.BoxGeometry(1, 1, 1);
  private pickMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  private cutawayWalls: Array<{
    fullGroup: THREE.Group;
    stubMesh: THREE.Mesh;
    midX: number;
    midZ: number;
    outX: number;
    outZ: number;
    wallId: string;
    ax: number;
    az: number;
    bx: number;
    bz: number;
  }> = [];
  private wallMountedGroups: Array<{ group: THREE.Group; x: number; z: number }> = [];
  private ceilingGroups: THREE.Group[] = [];
  private coveMaterials: THREE.MeshStandardMaterial[] = [];
  private contactShadowTexture?: THREE.CanvasTexture;
  private contactShadowGeo?: THREE.PlaneGeometry;
  private walkHighlight?: THREE.BoxHelper;
  private interactionTimer = 0;
  private lastInteraction = "";
  private textures = new Map<string, THREE.Texture>();
  private transientMaterials: THREE.Material[] = [];
  private transientTextures: THREE.Texture[] = [];
  private realism?: RealismPipeline;
  private softwareRendering = false;
  private isIntegratedGpu = false;
  qualityMode: "auto" | "smooth" | "high" = "auto";
  private avgInteractiveMs = 0;
  private dirty = true;
  private settled = false;
  private settleDeadline = 0;
  private orbitActiveUntil = 0;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private sunTarget = new THREE.Object3D();
  private prevOpenStates = new Map<string, boolean>();
  private activeSwingAnims: Array<{
    pivot: THREE.Object3D;
    fromY: number;
    toY: number;
    start: number;
    duration: number;
  }> = [];
  private cameraTween?: {
    start: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  };
  private walkCeiling = new THREE.Group();
  photoTracer?: WebGLPathTracer;
  private photoReady = false;
  private photoMatrix = new THREE.Matrix4();
  private photoEnvironmentTarget?: THREE.WebGLRenderTarget;
  private drag?: {
    f: Furniture;
    base: EditBase;
    start: THREE.Vector3;
    plane: THREE.Plane;
    next: {
      x: number;
      y: number;
      z?: number;
      rot?: number;
      parentObjectId?: string | null;
      placement?: "floor" | "wall" | "surface";
    };
    startClient: { x: number; y: number };
    moved: boolean;
  };
  private radarDrag?: {
    sensorId: string;
    plane: THREE.Plane;
    nextX: number;
    nextY: number;
    moved: boolean;
  };
  private lastPointerDown?: { x: number; y: number };
  constructor(
    public host: HTMLElement,
    public select: (id?: string, collection?: string) => void,
    public report: (s: string) => void,
    public commit: (
      commands: Command[],
      summary: string,
      base?: EditBase,
    ) => Promise<void>,
    public onWalkChange?: (on: boolean) => void,
    public onInteractionChange?: (info?: { label: string }) => void,
    public onInteractionNotice?: (text: string) => void,
    options: { realism?: boolean } = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !new URLSearchParams(location.search).has("debug"),
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    const gl = this.renderer.getContext();
    const rendererInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererName = String(
      rendererInfo
        ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
    );
    const software = /swiftshader|llvmpipe|softpipe|software/i.test(rendererName);
    const integrated = /intel|uhd|iris|hd graphics|radeon.*graphics|vega|mali|adreno|apple|swiftshader|llvmpipe|software/i.test(rendererName);
    this.isIntegratedGpu = integrated || software;
    const params = new URLSearchParams(location.search);
    this.isDebugMode = params.has("debug");
    const isCinema = params.has("cinema");
    if (isCinema && typeof document !== "undefined") {
      document.body.classList.add("cinema-mode");
    }
    const forceRealism = params.has("realism") || params.has("pathtrace") || isCinema;
    const useRealism = options.realism && (!software || forceRealism);
    this.softwareRendering = software && !useRealism;
    this.renderer.setPixelRatio(
      software ? 1 : isCinema ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, integrated ? 1.0 : useRealism ? 1.25 : 1.5),
    );
    (window as any).__actiscapeThreeView = this;
    this.installCinemaApi();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = useRealism ? 1.06 : 1.25;
    host.append(this.renderer.domElement);
    this.renderer.domElement.dataset.testid = "three-canvas";
    // Deferred to ensureEnv() on first 3D frame
    this.hemiLight = new THREE.HemisphereLight(
      "#fff8ee",
      "#968a7b",
      useRealism ? 0.68 : 2.15,
    );
    this.scene.add(this.hemiLight);
    const sun = new THREE.DirectionalLight(
      "#fff3df",
      useRealism ? 2.45 : 2.65,
    );
    sun.position.set(8, 14, 10);
    sun.castShadow = true;
    // Software WebGL keeps 1024 shadow map for sub-second fluidity; hardware GPUs get crisp 2048 architectural penumbras
    const shadowSize = software ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sun.shadow.camera, {
      left: -14,
      right: 14,
      top: 14,
      bottom: -14,
      near: 0.5,
      far: 55,
    });
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.028;
    sun.target = this.sunTarget;
    this.sunLight = sun;
    // Lightweight sky fill directional light (replaces 6 expensive RectAreaLight LTC shaders!)
    const fill = new THREE.DirectionalLight("#e6f0ff", useRealism ? 0.58 : 0.25);
    fill.position.set(-10, 9, -8);
    fill.castShadow = false;
    fill.target = this.sunTarget;
    this.fillLight = fill;
    this.scene.add(sun, fill, this.sunTarget, this.root);
    this.envelopeLayer.name = "open-envelopes";
    this.scene.add(this.envelopeLayer);
    this.interactionLayer.name = "walk-interactions";
    this.interactionLayer.visible = false;
    this.pickLayer.name = "pick-proxies";
    this.pickLayer.visible = false;
    this.scene.add(this.interactionLayer, this.pickLayer);
    this.camera.position.set(13, 12, 15);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(4.5, 0, 3);
    this.controls.enableDamping = !software;
    this.controls.dampingFactor = 0.09;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener("start", () => {
      this.cameraTween = undefined;
      if (this.autoOrbit) this.setAutoOrbit(false);
      this.orbitActiveUntil = Infinity;
    });
    this.controls.addEventListener("end", () => {
      this.orbitActiveUntil = this.controls.enableDamping
        ? performance.now() + 900
        : 0;
    });
    this.controls.addEventListener("change", () => {
      this.updateWallCutaway();
      this.invalidate();
    });
    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.setSize(0.74);
    this.gizmo.setMode("translate");
    this.gizmo.showX = true;
    this.gizmo.showZ = true;
    this.gizmo.showY = false;
    this.gizmo.visible = false;
    this.gizmo.enabled = false;
    this.gizmo.traverse((obj) => {
      obj.userData.isOverlay = true;
    });
    this.gizmo.addEventListener("objectChange", () => {
      this.selected?.update();
      this.renderer.shadowMap.needsUpdate = true;
      this.invalidate();
    });
    this.gizmo.addEventListener("dragging-changed", (event: any) => {
      const dragging = Boolean(event.value);
      this.gizmoDragging = dragging;
      this.controls.enabled = !dragging && !this.walking;
      if (dragging) {
        this.drag = undefined;
        return;
      }
      if (!this.highlightedId || !this.plan || !this.base) return;
      const f = this.plan.furniture.find((x) => x.id === this.highlightedId);
      const g = this.furniture.get(this.highlightedId);
      if (!f || !g) return;
      const nx = Math.round((g.position.x * 1000) / 10) * 10;
      const ny = Math.round((g.position.z * 1000) / 10) * 10;
      const nz = Math.max(0, Math.round((g.position.y * 1000) / 10) * 10);
      const nrot = Math.round((((-g.rotation.y * 180) / Math.PI) % 360 + 360) % 360);
      const patch: Record<string, any> = {};
      if (Math.abs(nx - f.x) > 1) patch.x = nx;
      if (Math.abs(ny - f.y) > 1) patch.y = ny;
      if (Math.abs(nz - (f.z || 0)) > 1) patch.z = nz;
      if (Math.abs(((nrot - (f.rot || 0) + 540) % 360) - 180) > 0.5) patch.rot = nrot;
      if (Object.keys(patch).length > 0) {
        void this.commit(
          [{ type: "update", collection: "furniture", id: f.id, patch }],
          this.gizmoMode === "rotate"
            ? "三维旋转环微调"
            : this.gizmoMode === "elevate"
              ? "三维离地高度微调"
              : "三维坐标轴微调",
          this.base,
        );
      }
    });
    if (useRealism) {
      const wantUltra = params.get("realism") === "ultra";
      this.realism = new RealismPipeline(
        this.renderer,
        this.scene,
        this.camera,
        {
          alwaysUltra: wantUltra,
          // Hardware GPUs (and ?cinema=1 showcase mode) accumulate half-res GTAO + SMAA after camera settles
          enableSettledAO: wantUltra || isCinema || !this.isIntegratedGpu,
        },
        () => this.invalidate(),
      );
    }
    if (params.has("pathtrace")) {
      const compatibleScene = THREE.Scene.prototype as any;
      compatibleScene.backgroundRotation ??= new THREE.Euler();
      compatibleScene.environmentRotation ??= new THREE.Euler();
      this.photoTracer = new WebGLPathTracer(this.renderer);
      this.photoTracer.bounces = 5;
      this.photoTracer.transmissiveBounces = 3;
      this.photoTracer.renderScale = 0.5;
      this.photoTracer.minSamples = 1;
      this.photoTracer.dynamicLowRes = false;
      const background = this.scene.userData.realismBackground as THREE.Texture | undefined;
      if (background) this.scene.environment = background;
    }
    new ResizeObserver(() => this.resize()).observe(host);
    const canvas = this.renderer.domElement;
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        this.lastPointerDown = { x: e.clientX, y: e.clientY };
        if (this.walking || e.button !== 0 || !this.plan) return;
        // Let TransformControls handle its own axis handles cleanly when hovered
        if (this.gizmo.enabled && (this.gizmo as any).axis) return;
        const ray = this.rayAt(e);
        // Check interactive HarmonyOS ceiling radar sensor drag first
        if (this.onRadarSensorMove) {
          const radarHit = ray
            .intersectObjects(this.scene.children, true)
            .find((h) => h.object.userData?.radarSensorId);
          if (radarHit) {
            const sensorId = String(radarHit.object.userData.radarSensorId);
            const plane = new THREE.Plane(
              new THREE.Vector3(0, 1, 0),
              -radarHit.point.y,
            );
            this.radarDrag = {
              sensorId,
              plane,
              nextX: Math.round(radarHit.point.x * 1000),
              nextY: Math.round(radarHit.point.z * 1000),
              moved: false,
            };
            this.controls.enabled = false;
            canvas.setPointerCapture(e.pointerId);
            return;
          }
        }
        const hit = this.pickHit(ray),
          f = this.plan.furniture.find(
            (f) => f.id === hit?.object.userData.fid,
          );
        if (!f || !this.base) return;
        const plane = new THREE.Plane(
            new THREE.Vector3(0, 1, 0),
            -(f.z || 0) / 1000,
          ),
          start = ray.ray.intersectPlane(plane, new THREE.Vector3());
        if (!start) return;
        this.select(f.id);
        this.drag = {
          f,
          start,
          plane,
          base: this.base,
          next: { x: f.x, y: f.y, z: f.z || 0, rot: f.rot || 0 },
          startClient: { x: e.clientX, y: e.clientY },
          moved: false,
        };
        this.controls.enabled = false;
        canvas.setPointerCapture(e.pointerId);
      },
      true,
    );
    canvas.addEventListener("pointermove", (e) => {
      if (this.radarDrag) {
        const pt = this.rayAt(e).ray.intersectPlane(
          this.radarDrag.plane,
          new THREE.Vector3(),
        );
        if (pt) {
          this.radarDrag.moved = true;
          this.radarDrag.nextX = Math.round((pt.x * 1000) / 50) * 50;
          this.radarDrag.nextY = Math.round((pt.z * 1000) / 50) * 50;
          this.onRadarSensorMove?.(
            this.radarDrag.sensorId,
            this.radarDrag.nextX,
            this.radarDrag.nextY,
            false,
          );
        }
        return;
      }
      if (!this.drag || this.gizmoDragging || !this.plan) return;
      if (!this.drag.moved) {
        if (
          Math.hypot(
            e.clientX - this.drag.startClient.x,
            e.clientY - this.drag.startClient.y,
          ) < 3
        )
          return;
        this.drag.moved = true;
      }
      const ray = this.rayAt(e);
      const { f, start } = this.drag;
      const snap = (n: number) => (e.altKey ? Math.round(n) : Math.round(n / 50) * 50);

      // 1) Foyr-style Wall-Surface Normal Auto-Docking for wall-mounted art/mirrors/clocks/panels
      const isWallMountable =
        f.placement === "wall" ||
        /^(wallArt|wallArt2|wallArt3|painting|mirror|wallPegboard|acousticPanel|wallClock|tvWall)$/i.test(
          f.key,
        );
      if (isWallMountable && !e.altKey) {
        const wallHit = ray
          .intersectObjects(this.root.children, true)
          .find((h) => h.object.userData?.wallId && !h.object.userData?.isOverlay);
        if (wallHit) {
          const geo = wallGeometry(this.plan);
          const wg = geo.active.find((item) => item.w.id === wallHit.object.userData.wallId);
          if (wg) {
            const wx = wallHit.point.x * 1000;
            const wy = wallHit.point.z * 1000;
            const proj = projectToWall({ x: wx, y: wy }, wg.a, wg.b);
            const side =
              (this.camera.position.x * 1000 - (wg.a.x + wg.b.x) / 2) * wg.n.x +
                (this.camera.position.z * 1000 - (wg.a.y + wg.b.y) / 2) * wg.n.y >=
              0
                ? 1
                : -1;
            const offset = (wg.ht || 100) + f.d / 2 + 8;
            const along = Math.max(f.w / 2 + 40, Math.min(wg.len - f.w / 2 - 40, proj.along));
            const nx = Math.round(wg.a.x + wg.u.x * along + wg.n.x * side * offset);
            const ny = Math.round(wg.a.y + wg.u.y * along + wg.n.y * side * offset);
            const maxH = Math.max(400, (this.plan.height || 2800) - f.h - 120);
            const nz = Math.max(300, Math.min(maxH, Math.round(wallHit.point.y * 1000 - f.h / 2)));
            const normalX = wg.n.x * side;
            const normalY = wg.n.y * side;
            // Plan rot=0 faces +Y (0, 1); rot=90 faces -X (-1, 0) => rot = atan2(-nx, ny)
            const nrot = Math.round((((Math.atan2(-normalX, normalY) * 180) / Math.PI) + 360) % 360);
            this.drag.next = { x: nx, y: ny, z: nz, rot: nrot, placement: "wall" };
            this.preview({ ...f, ...this.drag.next } as Furniture);
            return;
          }
        }
      }

      const point = ray.ray.intersectPlane(this.drag.plane, new THREE.Vector3());
      if (!point) return;
      let nx = snap(f.x + (point.x - start.x) * 1000);
      let ny = snap(f.y + (point.z - start.z) * 1000);
      let nz = f.z || 0;
      let nrot = f.rot || 0;
      let parentObjectId: string | null | undefined = undefined;
      let placement: "floor" | "wall" | "surface" | undefined = undefined;

      // 2) Foyr-style Tabletop / Surface Auto-Docking for lamps, plants, monitors, vases, speakers
      const canSurfaceDock =
        f.placement === "surface" ||
        Boolean(f.opt?.surface) ||
        Boolean(f.parentObjectId) ||
        (f.w <= 760 &&
          f.d <= 760 &&
          f.h <= 980 &&
          !/chair|stool|sofa|bed|table|desk|wardrobe|cabinet|bookcase|toilet|shower|rug|curtain/i.test(
            `${f.key} ${f.type}`,
          ));
      let dockedOnSurface = false;
      if (canSurfaceDock && !e.altKey) {
        const hosts = this.plan.furniture.filter(
          (h) =>
            h.id !== f.id &&
            h.h >= 320 &&
            h.h <= 1250 &&
            /table|desk|island|vanity|sideboard|tvcabinet|nightstand|shoecabinet|dresser|counter/i.test(
              `${h.key} ${h.type}`,
            ),
        );
        for (const host of hosts) {
          if (pointInPolygon({ x: nx, y: ny }, footprint(host))) {
            nz = Math.round((host.z || 0) + host.h);
            parentObjectId = host.id;
            placement = "surface";
            dockedOnSurface = true;
            break;
          }
        }
        if (!dockedOnSurface && (f.parentObjectId || f.placement === "surface" || (f.z || 0) > 40)) {
          nz = 0;
          parentObjectId = null;
          placement = "floor";
        }
      }

      // 3) Magnetic Wall Back-Alignment for floor furniture within 220mm of an interior wall
      if (!dockedOnSurface && !isWallMountable && !e.altKey && (nz || 0) <= 30) {
        const geo = wallGeometry(this.plan);
        let bestDist = Infinity;
        let snapPatch: { x: number; y: number; rot: number } | undefined;
        for (const wg of geo.active) {
          const proj = projectToWall({ x: nx, y: ny }, wg.a, wg.b);
          if (proj.along < f.w / 2 || proj.along > wg.len - f.w / 2) continue;
          const signed =
            (nx - wg.a.x) * wg.n.x + (ny - wg.a.y) * wg.n.y;
          const side = signed >= 0 ? 1 : -1;
          const targetCenterDist = (wg.ht || 100) + f.d / 2 + 12;
          const gap = Math.abs(Math.abs(signed) - targetCenterDist);
          if (gap < 210 && gap < bestDist) {
            // Skip snapping over floor-level doorways
            const hitsDoor = this.plan.openings.some(
              (op) =>
                op.wall === wg.w.id &&
                (op.sill || 0) < 100 &&
                Math.abs(proj.along - op.pos) < op.width / 2 + f.w / 2 - 40,
            );
            if (hitsDoor) continue;
            bestDist = gap;
            const normalX = wg.n.x * side;
            const normalY = wg.n.y * side;
            const wallRot = Math.round((((Math.atan2(-normalX, normalY) * 180) / Math.PI) + 360) % 360);
            snapPatch = {
              x: Math.round(wg.a.x + wg.u.x * proj.along + normalX * targetCenterDist),
              y: Math.round(wg.a.y + wg.u.y * proj.along + normalY * targetCenterDist),
              rot: wallRot,
            };
          }
        }
        if (snapPatch) {
          nx = snapPatch.x;
          ny = snapPatch.y;
          nrot = snapPatch.rot;
        }
      }

      this.drag.next = {
        x: nx,
        y: ny,
        z: nz,
        rot: nrot,
        ...(parentObjectId !== undefined ? { parentObjectId } : {}),
        ...(placement !== undefined ? { placement } : {}),
      };
      this.preview({
        ...f,
        x: nx,
        y: ny,
        z: nz,
        rot: nrot,
      });
    });
    canvas.addEventListener("pointerup", () => {
      if (this.radarDrag) {
        const rd = this.radarDrag;
        this.radarDrag = undefined;
        this.controls.enabled = !this.walking;
        if (rd.moved) {
          this.onRadarSensorMove?.(rd.sensorId, rd.nextX, rd.nextY, true);
        }
        return;
      }
      if (!this.drag) return;
      const { f, next, base, moved } = this.drag;
      this.drag = undefined;
      this.controls.enabled = !this.walking;
      const changed =
        Math.hypot(next.x - f.x, next.y - f.y) > 1 ||
        Math.abs((next.z ?? (f.z || 0)) - (f.z || 0)) > 1 ||
        Math.abs((((next.rot ?? (f.rot || 0)) - (f.rot || 0) + 540) % 360) - 180) > 0.5;
      if (moved && changed) {
        const patch: Record<string, any> = { x: next.x, y: next.y };
        if (next.z !== undefined) patch.z = next.z;
        if (next.rot !== undefined) patch.rot = next.rot;
        if (next.parentObjectId !== undefined) patch.parentObjectId = next.parentObjectId;
        if (next.placement !== undefined) patch.placement = next.placement;
        void this.commit(
          [{ type: "update", collection: "furniture", id: f.id, patch }],
          next.placement === "surface"
            ? "三维自动吸附至台面"
            : next.placement === "wall"
              ? "三维自动贴合墙面"
              : "三维拖动与磁吸对齐",
          base,
        );
      }
    });
    canvas.addEventListener("pointercancel", () => {
      this.radarDrag = undefined;
      if (this.drag) this.preview(this.drag.f);
      this.drag = undefined;
      this.controls.enabled = !this.walking;
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (this.walking) this.walkDown = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", () => (this.walkDown = undefined));
    canvas.addEventListener("pointermove", (e) => {
      if (this.walking && this.walkDown) {
        this.yaw -= (e.clientX - this.walkDown.x) * 0.004;
        this.pitch = Math.max(
          -1.3,
          Math.min(1.3, this.pitch - (e.clientY - this.walkDown.y) * 0.004),
        );
        this.walkDown = { x: e.clientX, y: e.clientY };
      }
    });
    canvas.addEventListener("click", (e) => {
      if (this.walking || this.gizmoDragging) return;
      if (
        this.lastPointerDown &&
        Math.hypot(
          e.clientX - this.lastPointerDown.x,
          e.clientY - this.lastPointerDown.y,
        ) > 5
      ) {
        return;
      }
      // Browsers do not always synthesize dblclick after pointer capture, so
      // detect a second click within 350 ms ourselves as well.
      const now = performance.now();
      if (
        this.lastClick &&
        now - this.lastClick.t < 350 &&
        Math.hypot(e.clientX - this.lastClick.x, e.clientY - this.lastClick.y) <
          12
      ) {
        this.lastClick = undefined;
        if (this.toggleAt(e)) return;
      }
      this.lastClick = { t: now, x: e.clientX, y: e.clientY };
      const hit = this.pickHit(this.rayAt(e));
      if (hit) {
        const collection = (hit.object.userData.collection ||
          (hit.object.userData.wallId ? "walls" : "furniture")) as
          | "openings"
          | "furniture"
          | "walls";
        const id =
          hit.object.userData.fid ||
          hit.object.userData.objectId ||
          hit.object.userData.wallId;
        this.lastSelected = { id, collection: collection as any };
        this.select(id, collection);
      } else {
        this.lastSelected = undefined;
        this.select(undefined);
      }
    });
    canvas.addEventListener("dblclick", (e) => {
      if (this.walking) return;
      if (this.toggleAt(e)) e.preventDefault();
    });
    window.addEventListener("keydown", (e) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (/INPUT|TEXTAREA|SELECT/.test(targetEl.tagName) || targetEl.isContentEditable)
      )
        return;
      if (!this.walking) {
        if (e.code === "Escape" && this.lastSelected) {
          this.lastSelected = undefined;
          this.select(undefined);
        }
        return;
      }
      this.keys.add(e.code);
      if (e.code === "Escape") this.setWalking(false);
      if (
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
        ].includes(e.code)
      )
        e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
    window.addEventListener("keydown", (e) => {
      if (
        e.code !== "KeyE" ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (this.walking) {
        e.preventDefault();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
        const hit = ray
          .intersectObjects(this.root.children, true)
          .find(
            (h) =>
              !h.object.userData.isOverlay &&
              h.distance <= 2.8 &&
              (h.object.userData.fid || h.object.userData.objectId || h.object.userData.wallId),
          );
        if (hit && !hit.object.userData.wallId) {
          const collection = (hit.object.userData.collection ||
            (hit.object.userData.fid ? "furniture" : "openings")) as
            | "openings"
            | "furniture";
          if (
            this.toggleInteractive(
              hit.object.userData.fid || hit.object.userData.objectId,
              collection,
            )
          ) {
            e.stopImmediatePropagation();
          }
        }
      } else if (this.lastSelected && this.lastSelected.collection !== "walls") {
        e.preventDefault();
        if (
          !this.toggleInteractive(
            this.lastSelected.id,
            this.lastSelected.collection,
          )
        )
          this.report("该对象没有可开启的柜门/抽屉；请先选中电视柜等可开启家具");
      } else {
        this.report("请先点击选中电视柜、柜门或抽屉，再按 E");
      }
    });
    this.renderer.setAnimationLoop(() => {
      const dt = Math.min(this.clock.getDelta(), 0.05);
      if (this.walking) {
        this.cameraTween = undefined;
        const moved = this.keys.size > 0 || Boolean(this.walkDown);
        if (moved) {
          this.walk(dt);
          this.invalidate();
        }
        this.interactionTimer += dt;
        if (this.interactionTimer >= 0.16) {
          this.interactionTimer = 0;
          this.checkWalkInteraction();
        }
      } else {
        if (this.cameraTween) {
          const tw = this.cameraTween;
          const raw = Math.min(1, (performance.now() - tw.start) / tw.duration);
          const ease = 1 - Math.pow(1 - raw, 3);
          this.camera.position.lerpVectors(tw.fromPos, tw.toPos, ease);
          this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, ease);
          if (raw >= 1) this.cameraTween = undefined;
          this.controls.update();
          this.invalidate();
        } else if (this.autoOrbit) {
          const offset = this.camera.position.clone().sub(this.controls.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.22);
          this.camera.position.copy(this.controls.target).add(offset);
          this.controls.update();
          this.updateWallCutaway();
          this.invalidate();
        } else if (
          this.controls.enableDamping &&
          performance.now() < this.orbitActiveUntil
        ) {
          this.controls.update();
        }
      }
      if (this.activeSwingAnims.length) {
        const now = performance.now();
        const remaining: typeof this.activeSwingAnims = [];
        for (const anim of this.activeSwingAnims) {
          const raw = Math.min(1, (now - anim.start) / anim.duration);
          const ease = 1 - Math.pow(1 - raw, 3);
          anim.pivot.rotation.y = anim.fromY + (anim.toY - anim.fromY) * ease;
          if (raw < 1) remaining.push(anim);
        }
        this.activeSwingAnims = remaining;
        this.renderer.shadowMap.needsUpdate = true;
        this.invalidate();
      }
      if (!this.host.clientWidth) return;
      const stylized = ["diorama", "colorplan"].includes(this.plan?.look?.style);
      if (!stylized && this.photoTracer && this.photoReady) {
        if (!this.photoMatrix.equals(this.camera.matrixWorld)) {
          this.photoMatrix.copy(this.camera.matrixWorld);
          this.photoTracer.updateCamera();
        }
        this.photoTracer.renderSample();
        return;
      }
      if (this.dirty) {
        this.dirty = false;
        this.updateAdaptiveSprites();
        const t0 = performance.now();
        if (!stylized && this.realism) this.realism.renderInteractive();
        else this.ensureEnv();
      this.renderer.render(this.scene, this.camera);
        const frameMs = performance.now() - t0;
        this.avgInteractiveMs = this.avgInteractiveMs
          ? this.avgInteractiveMs * 0.72 + frameMs * 0.28
          : frameMs;
        // Auto-step down DPR on slow laptops if interactive frames exceed 28ms (~35 FPS)
        if (this.qualityMode === "auto" && this.avgInteractiveMs > 28 && this.renderer.getPixelRatio() > 1) {
          this.renderer.setPixelRatio(1);
          this.resize();
        }
        return;
      }
      if (
        !this.settled &&
        !stylized &&
        (this.qualityMode === "high" || (this.qualityMode === "auto" && !this.isIntegratedGpu)) &&
        this.realism?.hasSettledPass() &&
        performance.now() >= this.settleDeadline
      ) {
        this.settled = true;
        this.realism.renderSettled(1.0);
      }
    });
  }
  isPathTracing() {
    return Boolean(this.photoTracer && this.photoReady);
  }
  getPathTraceSamples(): number {
    return Math.round((this.photoTracer as any)?.samples || 0);
  }
  setPathTracing(active: boolean) {
    if (!active) {
      if (this.photoTracer) {
        this.photoReady = false;
        this.photoTracer = undefined;
        this.invalidate();
      }
      return false;
    }
    try {
      const compatibleScene = THREE.Scene.prototype as any;
      compatibleScene.backgroundRotation ??= new THREE.Euler();
      compatibleScene.environmentRotation ??= new THREE.Euler();
      if (!this.photoTracer) {
        this.photoTracer = new WebGLPathTracer(this.renderer);
        this.photoTracer.bounces = 5;
        this.photoTracer.transmissiveBounces = 3;
        this.photoTracer.renderScale = 0.65;
        this.photoTracer.minSamples = 1;
        this.photoTracer.dynamicLowRes = true;
      }
      const background = this.scene.userData.realismBackground as THREE.Texture | undefined;
      if (background) this.scene.environment = background;
      this.photoTracer.setScene(this.scene, this.camera);
      this.photoMatrix.copy(this.camera.matrixWorld);
      this.photoReady = true;
      this.invalidate();
      return true;
    } catch (err) {
      console.error("In-place path tracer init failed", err);
      this.photoReady = false;
      this.photoTracer = undefined;
      this.report("当前设备不支持实时路径追踪，已保持影棚光栅渲染");
      return false;
    }
  }
  invalidate() {
    this.dirty = true;
    this.settled = false;
    this.settleDeadline = performance.now() + 260;
  }
  setQualityMode(mode: "auto" | "smooth" | "high") {
    this.qualityMode = mode;
    if (mode === "high") {
      this.realism?.ensureSettledComposer();
    }
    const dpr =
      mode === "smooth"
        ? 1
        : mode === "high"
          ? Math.min(devicePixelRatio, 1.4)
          : this.isIntegratedGpu
            ? 1
            : Math.min(devicePixelRatio, 1.25);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
    this.invalidate();
  }
  private pickHit(ray: THREE.Raycaster, maxDistance = Infinity) {
    const isFlatFloorMat = (fid?: string) => {
      if (!fid || !this.plan) return false;
      const item = this.plan.furniture.find((f) => f.id === fid);
      return Boolean(item && /^(rug|roundRug|doormat|playMat|yogaMat)$/i.test(item.key));
    };
    // 1) Fast O(N) bounding-box proxy raycast (<0.2ms) — prioritize 3D furniture/openings above flat rugs
    if (this.pickLayer.children.length) {
      this.pickLayer.visible = true;
      this.pickLayer.updateMatrixWorld(true);
      try {
        const proxyHits = ray
          .intersectObjects(this.pickLayer.children, false)
          .filter(
            (h) =>
              h.distance <= maxDistance &&
              (h.object.userData.fid || h.object.userData.objectId),
          );
        const nonRug = proxyHits.find((h) => !isFlatFloorMat(h.object.userData.fid));
        if (nonRug) return nonRug;
        if (proxyHits[0]) return proxyHits[0];
      } finally {
        this.pickLayer.visible = false;
      }
    }
    const isVisibleInHierarchy = (obj: THREE.Object3D | null): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };
    // 2) Fallback to visible scene meshes (excluding cutaway hidden walls & stubs so interior/blank clicks deselect cleanly)
    const rootHits = ray
      .intersectObjects(this.root.children, true)
      .filter(
        (h) =>
          isVisibleInHierarchy(h.object) &&
          !h.object.userData.isOverlay &&
          !h.object.userData.isCutawayStub &&
          h.distance <= maxDistance &&
          (h.object.userData.fid ||
            h.object.userData.wallId ||
            h.object.userData.objectId),
      );
    const furnOrOpening = rootHits.find(
      (h) => h.object.userData.fid || h.object.userData.objectId,
    );
    return furnOrOpening || rootHits[0];
  }
  setWallCutaway(on: boolean) {
    this.cutawayEnabled = on;
    this.updateWallCutaway();
    this.invalidate();
  }
  setAutoOrbit(on: boolean) {
    const next = Boolean(on) && !this.walking;
    if (next === this.autoOrbit) return;
    this.autoOrbit = next;
    if (next) {
      this.cameraTween = undefined;
      this.invalidate();
    }
    this.onAutoOrbitChange?.(next);
  }
  isAutoOrbit(): boolean {
    return this.autoOrbit;
  }
  private updateAdaptiveSprites() {
    const vh = Math.max(360, this.host.clientHeight || 900);
    const vFovTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const camPos = this.camera.position;
    const worldPos = new THREE.Vector3();
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Sprite) || !obj.visible) return;
      const targetPx = Number(obj.userData?.screenPixelHeight || 0);
      if (targetPx <= 0) return;
      obj.getWorldPosition(worldPos);
      const dist = Math.max(0.8, camPos.distanceTo(worldPos));
      const vWorldH = 2 * dist * vFovTan;
      const rawH = (targetPx / vh) * vWorldH;
      const minH = Number(obj.userData?.minWorldHeight ?? 0.14);
      const maxH = Number(obj.userData?.maxWorldHeight ?? 0.78);
      const h = Math.max(minH, Math.min(maxH, rawH));
      const aspect = Number(obj.userData?.spriteAspect || 4.0);
      obj.scale.set(h * aspect, h, 1);
    });
  }
  setLightingMood(mood: LightingMood) {
    this.lightingMood = mood;
    this.applyLightingMood();
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }
  private applyLightingMood() {
    const nightSleep = this.lightingMood === "night_sleep";
    const evening = this.lightingMood === "evening" || nightSleep;
    if (this.realism) {
      this.realism.setMood(this.lightingMood);
    } else {
      this.scene.background = createStudioBackdropTexture(this.lightingMood);
    }
    if ("environmentIntensity" in this.scene) {
      (this.scene as any).environmentIntensity = nightSleep ? 0.08 : evening ? 0.36 : 1.02;
    }
    this.renderer.toneMappingExposure = this.realism
      ? (nightSleep ? 0.78 : evening ? 0.94 : 1.09)
      : (nightSleep ? 0.78 : evening ? 0.95 : 1.18);
    this.sunLight.color.set(nightSleep ? "#3b568f" : evening ? "#8daae0" : "#ffeed4");
    this.sunLight.intensity = this.realism
      ? (nightSleep ? 0.07 : evening ? 0.48 : 2.74)
      : (nightSleep ? 0.11 : evening ? 0.58 : 2.70);
    this.fillLight.color.set(nightSleep ? "#283e68" : evening ? "#6280b8" : "#d6e6ff");
    this.fillLight.intensity = nightSleep ? 0.06 : evening ? 0.24 : (this.realism ? 0.50 : 0.30);
    this.hemiLight.color.set(nightSleep ? "#30497c" : evening ? "#6684bc" : "#fff9f0");
    this.hemiLight.groundColor.set(nightSleep ? "#6b4826" : evening ? "#856240" : "#917e6a");
    this.hemiLight.intensity = this.realism
      ? (nightSleep ? 0.11 : evening ? 0.34 : 0.56)
      : (nightSleep ? 0.28 : evening ? 0.78 : 1.98);

    for (const cm of this.coveMaterials) {
      cm.emissiveIntensity = nightSleep ? 3.8 : evening ? 4.6 : 1.7;
    }
    // Cap active interior PointLights to <=3 in evening to stay smooth on integrated GPUs;
    // in night_sleep mode, dim overhead interior lamps down so 2700K under-bed & floor guide lights lead the scene.
    const lamps: Array<{ light: THREE.PointLight; base: number; pos: THREE.Vector3 }> = [];
    this.root.updateMatrixWorld(true);
    this.root.traverse((obj) => {
      if (obj instanceof THREE.PointLight && obj.userData.isInteriorLamp) {
        const base = typeof obj.userData.baseIntensity === "number" ? obj.userData.baseIntensity : obj.intensity;
        lamps.push({ light: obj, base, pos: obj.getWorldPosition(new THREE.Vector3()) });
      }
      if (obj instanceof THREE.Sprite && obj.userData.isEveningGlowHalo) {
        const mat = obj.material as THREE.SpriteMaterial;
        mat.opacity = nightSleep
          ? 0.08
          : evening
            ? (obj.userData.eveningOpacity ?? 0.62)
            : (obj.userData.dayOpacity ?? 0.1);
      }
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.userData?.isAmbientLightStrip) {
            m.emissiveIntensity = nightSleep ? 5.8 : evening ? 4.6 : 1.3;
          }
          if (m instanceof THREE.MeshBasicMaterial && m.userData?.isWindowDaylightGlow) {
            m.opacity = nightSleep ? 0.02 : evening ? 0.04 : 0.26;
            m.color.set(nightSleep ? "#223458" : evening ? "#4e6b9c" : "#f2f8ff");
          }
        }
      }
    });
    lamps.sort((a, b) => b.base - a.base);
    const maxActive = nightSleep ? 3 : evening ? 4 : 1;
    const lampScale = nightSleep ? 0.56 : evening ? 2.95 : 0.88;
    const chosen: THREE.Vector3[] = [];
    for (const entry of lamps) {
      entry.light.color.set(nightSleep ? "#ff9428" : evening ? "#ffd194" : "#fff7eb");
      const farEnough = chosen.every((p) => p.distanceTo(entry.pos) >= 1.6);
      if (entry.base > 0 && chosen.length < maxActive && farEnough) {
        entry.light.intensity = entry.base * lampScale;
        chosen.push(entry.pos);
      } else {
        entry.light.intensity = nightSleep ? entry.base * 0.015 : 0;
      }
    }
  }
  private updateWallCutaway() {
    if (!this.cutawayWalls.length) return;
    const active = this.cutawayEnabled && this.cameraPreset !== "eyelevel" && !this.walking;
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    const cutList: typeof this.cutawayWalls = [];
    for (const entry of this.cutawayWalls) {
      let cut = false;
      if (active && camY < 24) {
        const vx = camX - entry.midX;
        const vz = camZ - entry.midZ;
        const len = Math.hypot(vx, vz) || 1;
        const dot = (vx / len) * entry.outX + (vz / len) * entry.outZ;
        cut = dot > 0.25;
      }
      entry.fullGroup.visible = !cut;
      entry.stubMesh.visible = cut;
      if (cut) cutList.push(entry);
    }
    // Hide wall-hugging curtains/art/upper cabinets attached to a currently cutaway exterior wall
    for (const wm of this.wallMountedGroups) {
      let hide = false;
      if (cutList.length) {
        for (const c of cutList) {
          const dx = c.bx - c.ax;
          const dz = c.bz - c.az;
          const len2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((wm.x - c.ax) * dx + (wm.z - c.az) * dz) / len2));
          const px = c.ax + dx * t;
          const pz = c.az + dz * t;
          if (Math.hypot(wm.x - px, wm.z - pz) < 0.36) {
            hide = true;
            break;
          }
        }
      }
      wm.group.visible = !hide;
    }
    // Hide ceiling slabs and cove LED strips during bird's-eye cutaway so white cove lines never float across rooms
    for (const cg of this.ceilingGroups) {
      cg.visible = !active;
    }
  }

  /** Detect whether current camera is an exterior/bird's-eye cutaway view or an interior eye-level room shot */
  detectCameraMode(): "overview_dollhouse" | "room_interior" {
    if (this.walking) return "room_interior";
    if (!this.plan) return "overview_dollhouse";
    const cam = this.camera.position;
    const wallH = Math.max(2.4, (this.plan.height || 2800) / 1000);
    const maxInteriorY = Math.min(2.6, wallH - 0.15);
    if (cam.y <= 0.3 || cam.y >= maxInteriorY) return "overview_dollhouse";

    const rooms = this.lastRooms?.regions || [];
    let inBuilding = false;
    if (rooms.length > 0) {
      inBuilding = rooms.some((r: any) =>
        (r.rects || []).some(
          (rc: any) =>
            cam.x * 1000 >= rc.x - 350 &&
            cam.x * 1000 <= rc.x + rc.w + 350 &&
            cam.z * 1000 >= rc.y - 350 &&
            cam.z * 1000 <= rc.y + rc.h + 350,
        ),
      );
    } else {
      const geo = wallGeometry(this.plan);
      if (geo && geo.active.length > 0 && geo.bounds.w > 100 && geo.bounds.h > 100) {
        inBuilding =
          cam.x * 1000 >= geo.bounds.x - 350 &&
          cam.x * 1000 <= geo.bounds.x + geo.bounds.w + 350 &&
          cam.z * 1000 >= geo.bounds.y - 350 &&
          cam.z * 1000 <= geo.bounds.y + geo.bounds.h + 350;
      }
    }
    if (!inBuilding) return "overview_dollhouse";
    if (this.cameraPreset === "eyelevel") return "room_interior";
    return cam.y > 0.6 && cam.y < 2.25 ? "room_interior" : "overview_dollhouse";
  }

  private grabCanvasDataUrl(maxW = 1280, bgHex = "#f3efe7"): string {
    const src = this.renderer.domElement;
    const scale = src.width > maxW ? maxW / src.width : 1;
    const c = document.createElement("canvas");
    c.width = Math.max(640, Math.round(src.width * scale));
    c.height = Math.max(360, Math.round(src.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.9);
  }

  getCameraPose(): CameraPose {
    const p = this.camera.position;
    if (this.walking) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const t = p.clone().addScaledVector(dir, 2.5);
      return {
        position: [p.x, p.y, p.z],
        target: [t.x, t.y, t.z],
        fov: this.camera.fov,
        cameraPreset: "eyelevel",
        cutawayEnabled: false,
        walkCeilingVisible: true,
      };
    }
    const t = this.controls.target;
    return {
      position: [p.x, p.y, p.z],
      target: [t.x, t.y, t.z],
      fov: this.camera.fov,
      cameraPreset: this.cameraPreset,
      cutawayEnabled: this.cutawayEnabled,
      walkCeilingVisible: this.walkCeiling.visible,
    };
  }

  applyCameraPose(pose: CameraPose): void {
    this.cameraTween = undefined;
    if (this.autoOrbit) this.setAutoOrbit(false);
    if (this.walking) {
      this.orbitSave = undefined;
      this.setWalking(false);
    }
    this.cameraPreset = pose.cameraPreset;
    for (const label of this.roomLabels) {
      label.visible = !this.walking && this.cameraPreset !== "eyelevel" && this.labelsVisible;
    }
    this.controls.maxPolarAngle =
      pose.cameraPreset === "eyelevel" ? Math.PI * 0.62 : Math.PI * 0.49;
    this.camera.fov =
      Number.isFinite(pose.fov) && pose.fov > 10 && pose.fov < 120 ? pose.fov : 45;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    this.controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    this.camera.lookAt(this.controls.target);
    const prevDamp = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = prevDamp;
    this.orbitActiveUntil = 0;
    this.cutawayEnabled = Boolean(pose.cutawayEnabled);
    this.walkCeiling.visible = Boolean(pose.walkCeilingVisible);
    this.updateWallCutaway();
    this.renderSettledNow();
    this.invalidate();
  }

  /** Capture a 100% clean 3D snapshot without safety overlays, labels, gizmos, or selection boxes */
  captureCleanSnapshot(opts?: {
    maxWidth?: number;
    cameraMode?: "overview_dollhouse" | "room_interior" | "current";
  }): {
    dataUrl: string;
    cameraMode: "overview_dollhouse" | "room_interior";
    cameraPose: CameraPose;
  } {
    const prevLabels = this.labelsVisible;
    const prevGizmoVis = this.gizmo.visible;
    const prevGizmoEnabled = this.gizmo.enabled;
    const prevInterVis = this.interactionLayer.visible;
    const prevEnvVis = this.envelopeLayer.visible;
    const prevCutaway = this.cutawayEnabled;
    const prevWalkCeil = this.walkCeiling.visible;
    const prevPreset = this.cameraPreset;
    const prevWalking = this.walking;
    const hiddenSafety: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
    const hiddenHelpers: Array<{ obj: THREE.Object3D; vis: boolean }> = [];

    this.scene.traverse((obj) => {
      if (obj.userData?.isSafetyOverlay || obj.userData?.isSoundRing || obj.name === "actiscape-safety-overlay" || obj.name === "safety-overlays" || obj.name === "actiscape-xau-activity-overlay" || obj.name.startsWith("remy-") || obj instanceof THREE.Sprite) {
        hiddenSafety.push({ obj, vis: obj.visible });
        obj.visible = false;
      } else if (obj instanceof THREE.BoxHelper || obj.userData?.isSelectionOutline) {
        hiddenHelpers.push({ obj, vis: obj.visible });
        obj.visible = false;
      }
    });

    const detected = this.detectCameraMode();
    const effectiveMode: "overview_dollhouse" | "room_interior" =
      opts?.cameraMode && opts.cameraMode !== "current" ? opts.cameraMode : detected;

    try {
      this.setLabelsVisible(false);
      this.gizmo.visible = false;
      this.gizmo.enabled = false;
      this.interactionLayer.visible = false;
      this.envelopeLayer.visible = false;
      if (effectiveMode === "room_interior") {
        this.cameraPreset = "eyelevel";
        this.cutawayEnabled = false;
        this.walkCeiling.visible = true;
        this.updateWallCutaway();
      } else {
        this.walking = false;
        this.cameraPreset = "birdseye";
        this.cutawayEnabled = true;
        this.walkCeiling.visible = false;
        this.updateWallCutaway();
      }
      this.renderSettledNow();
      const basePose = this.getCameraPose();
      const cameraPose: CameraPose = {
        ...basePose,
        cameraPreset: effectiveMode === "room_interior" ? "eyelevel" : "birdseye",
        cutawayEnabled: this.cutawayEnabled,
        walkCeilingVisible: this.walkCeiling.visible,
      };
      const dataUrl = this.grabCanvasDataUrl(opts?.maxWidth || 1280);
      return { dataUrl, cameraMode: effectiveMode, cameraPose };
    } finally {
      for (const h of hiddenSafety) h.obj.visible = h.vis;
      for (const h of hiddenHelpers) h.obj.visible = h.vis;
      this.walking = prevWalking;
      this.cameraPreset = prevPreset;
      this.cutawayEnabled = prevCutaway;
      this.walkCeiling.visible = prevWalkCeil;
      this.updateWallCutaway();
      this.gizmo.visible = prevGizmoVis;
      this.gizmo.enabled = prevGizmoEnabled;
      this.interactionLayer.visible = prevInterVis;
      this.envelopeLayer.visible = prevEnvVis;
      this.setLabelsVisible(prevLabels);
      this.renderSettledNow();
    }
  }

  captureCurrentCleanSnapshot(maxWidth = 1024): {
    dataUrl: string;
    cameraMode: "overview_dollhouse" | "room_interior";
    cameraPose: CameraPose;
  } {
    return this.captureCleanSnapshot({ maxWidth, cameraMode: "current" });
  }

  /** Automatically capture a clean multi-angle album: Shot 0 bird's-eye overview + best eye-level interior shot for every room */
  captureRoomAlbumSnapshots(maxWidth = 1024): Array<{
    id: string;
    label: string;
    roomId?: string;
    roomName?: string;
    cameraMode: "overview_dollhouse" | "room_interior";
    cameraPose: CameraPose;
    furnitureNames: string[];
    dataUrl: string;
    areaM2?: number;
  }> {
    const plan = this.plan;
    if (!plan) return [];

    const prevPos = this.camera.position.clone();
    const prevTarget = this.controls.target.clone();
    const prevRot = this.camera.rotation.clone();
    const prevFov = this.camera.fov;
    const prevLabels = this.labelsVisible;
    const prevGizmoVis = this.gizmo.visible;
    const prevGizmoEnabled = this.gizmo.enabled;
    const prevInterVis = this.interactionLayer.visible;
    const prevEnvVis = this.envelopeLayer.visible;
    const prevCutaway = this.cutawayEnabled;
    const prevWalkCeil = this.walkCeiling.visible;
    const prevPreset = this.cameraPreset;
    const prevWalking = this.walking;
    const hiddenSafety: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
    const hiddenHelpers: Array<{ obj: THREE.Object3D; vis: boolean }> = [];

    this.scene.traverse((obj) => {
      if (obj.userData?.isSafetyOverlay || obj.name === "actiscape-safety-overlay" || obj.name === "safety-overlays" || obj.name === "actiscape-xau-activity-overlay" || obj instanceof THREE.Sprite) {
        hiddenSafety.push({ obj, vis: obj.visible });
        obj.visible = false;
      } else if (obj instanceof THREE.BoxHelper || obj.userData?.isSelectionOutline) {
        hiddenHelpers.push({ obj, vis: obj.visible });
        obj.visible = false;
      }
    });

    const shots: Array<{
      id: string;
      label: string;
      roomId?: string;
      roomName?: string;
      cameraMode: "overview_dollhouse" | "room_interior";
      cameraPose: CameraPose;
      furnitureNames: string[];
      dataUrl: string;
      areaM2?: number;
    }> = [];

    try {
      this.walking = false;
      this.setLabelsVisible(false);
      this.gizmo.visible = false;
      this.gizmo.enabled = false;
      this.interactionLayer.visible = false;
      this.envelopeLayer.visible = false;

      const mfRoot = this.scene.getObjectByName("multi-floor-3d-root");
      const prevMfVis = mfRoot ? mfRoot.visible : false;
      const hasMultiFloor = Boolean((plan.source as any)?.multiFloor?.levels?.length > 1 && mfRoot && prevMfVis);

      // --- Shot 0: Clean Bird's-Eye Cutaway Overview (uses exact framed birdseye pose!) ---
      {
        const overviewFov = 45;
        this.cameraPreset = "birdseye";
        this.camera.fov = overviewFov;
        this.camera.updateProjectionMatrix();
        const { pos, target } = this.computeFramedBirdseyePose();
        if (hasMultiFloor) {
          const offset = pos.clone().sub(target).multiplyScalar(1.34);
          target.y = 1.45;
          pos.copy(target).add(offset);
        }
        this.camera.position.copy(pos);
        this.controls.target.copy(target);
        this.camera.lookAt(target);
        this.cutawayEnabled = true;
        this.walkCeiling.visible = false;
        this.updateWallCutaway();
        this.renderSettledNow();
        shots.push({
          id: "overview",
          label: "全屋鸟瞰剖切总览",
          cameraMode: "overview_dollhouse",
          cameraPose: {
            position: [pos.x, pos.y, pos.z],
            target: [target.x, target.y, target.z],
            fov: overviewFov,
            cameraPreset: "birdseye",
            cutawayEnabled: true,
            walkCeilingVisible: false,
          },
          furnitureNames: (plan.furniture || []).map((f) => f.name).filter(Boolean).slice(0, 12),
          dataUrl: this.grabCanvasDataUrl(maxWidth),
        });
      }

      // --- Shots 1..N: Every Single Room on 1F (including open-plan zones) AND 2F! ---
      const usedNames = new Map<string, number>();
      const uniqueLabel = (rawName: string) => {
        const base = String(rawName || "独立空间").trim();
        const cnt = (usedNames.get(base) || 0) + 1;
        usedNames.set(base, cnt);
        return cnt > 1 ? `${base} ${cnt}` : base;
      };

      type RoomZoneTarget = {
        roomId: string;
        roomLabel: string;
        rc: { x: number; y: number; w: number; h: number };
        areaM2: number;
      };

      const buildFloorZones = (targetPlan: Plan, regions: any[], prefix: string): RoomZoneTarget[] => {
        const zones: RoomZoneTarget[] = [];
        const claimedRegionIdxs = new Set<number>();
        const namedRooms: any[] = (targetPlan.rooms || []).filter(
          (rm: any) =>
            rm &&
            String(rm.name || "").trim().length > 0 &&
            !/吹拔|井道|挑空.*回廊|挑空区/.test(String(rm.name || "")) &&
            Number.isFinite(rm.x) &&
            Number.isFinite(rm.y),
        );

        const findContainingRegionIdx = (x: number, y: number): number => {
          for (let i = 0; i < regions.length; i++) {
            const rects: any[] = regions[i].rects || [];
            if (rects.some((p) => x >= p.x - 100 && x <= p.x + p.w + 100 && y >= p.y - 100 && y <= p.y + p.h + 100)) {
              return i;
            }
          }
          let bestI = -1;
          let bestD = Infinity;
          for (let i = 0; i < regions.length; i++) {
            const bb = regions[i].bb;
            if (!bb) continue;
            const d = Math.hypot(x - (bb.x + bb.w / 2), y - (bb.y + bb.h / 2));
            if (d < bestD) {
              bestD = d;
              bestI = i;
            }
          }
          return bestI;
        };

        // Group named rooms by their containing region so open-plan siblings each get their own zone!
        const byRegion = new Map<number, Array<{ rm: any; idx: number }>>();
        namedRooms.forEach((rm, idx) => {
          const rIdx = findContainingRegionIdx(rm.x, rm.y);
          claimedRegionIdxs.add(rIdx);
          const list = byRegion.get(rIdx) || [];
          list.push({ rm, idx });
          byRegion.set(rIdx, list);
        });

        namedRooms.forEach((rm, idx) => {
          const rIdx = findContainingRegionIdx(rm.x, rm.y);
          const reg = regions[rIdx];
          const rects: Array<{ x: number; y: number; w: number; h: number }> = reg?.rects || [];
          const bigRects = rects.filter((p) => p.w * p.h >= 3_200_000);
          const pool = bigRects.length ? bigRects : rects;
          let baseRect =
            pool
              .filter((p) => rm.x >= p.x - 100 && rm.x <= p.x + p.w + 100 && rm.y >= p.y - 100 && rm.y <= p.y + p.h + 100)
              .sort((a, b) => b.w * b.h - a.w * a.h)[0] ||
            pool
              .slice()
              .sort(
                (a, b) =>
                  Math.hypot(rm.x - (a.x + a.w / 2), rm.y - (a.y + a.h / 2)) -
                  Math.hypot(rm.x - (b.x + b.w / 2), rm.y - (b.y + b.h / 2)),
              )[0] || {
              x: Math.max(0, rm.x - 2000),
              y: Math.max(0, rm.y - 2000),
              w: 4000,
              h: 4000,
            };

          let rc = { ...baseRect };
          const siblings = (byRegion.get(rIdx) || []).filter((s) => s.idx !== idx);
          for (const sib of siblings) {
            const sx = sib.rm.x;
            const sy = sib.rm.y;
            const sibInSameRect = sx >= rc.x - 80 && sx <= rc.x + rc.w + 80 && sy >= rc.y - 80 && sy <= rc.y + rc.h + 80;
            if (!sibInSameRect) continue;
            if (Math.abs(rm.x - sx) >= Math.abs(rm.y - sy)) {
              const midX = (rm.x + sx) / 2;
              if (rm.x < sx && midX > rc.x + 1400) {
                rc.w = Math.round(midX - rc.x);
              } else if (rm.x >= sx && rc.x + rc.w - midX > 1400) {
                const xEnd = rc.x + rc.w;
                rc.x = Math.round(midX);
                rc.w = Math.round(xEnd - rc.x);
              }
            } else {
              const midY = (rm.y + sy) / 2;
              if (rm.y < sy && midY > rc.y + 1400) {
                rc.h = Math.round(midY - rc.y);
              } else if (rm.y >= sy && rc.y + rc.h - midY > 1400) {
                const yEnd = rc.y + rc.h;
                rc.y = Math.round(midY);
                rc.h = Math.round(yEnd - rc.y);
              }
            }
          }

          const polyMm2 = rects.length
            ? rects.reduce((acc: number, p: any) => acc + Math.max(0, p.w || 0) * Math.max(0, p.h || 0), 0)
            : rc.w * rc.h;
          const areaM2 = Number((Math.max(2_500_000, polyMm2) / 1e6).toFixed(1));
          if (areaM2 < 1.8) return;
          const cleanId = String(rm.id || `${prefix}-rm-${idx}`).replace(/[^a-zA-Z0-9_-]/g, "_");
          zones.push({
            roomId: `${prefix}-${cleanId}`,
            roomLabel: uniqueLabel(rm.name),
            rc,
            areaM2,
          });
        });

        // Only fall back to unnamed wall-enclosed regions when the floor has no explicit named rooms
        if (namedRooms.length === 0) if (namedRooms.length === 0) regions.forEach((r: any, rIdx: number) => {
          if (claimedRegionIdxs.has(rIdx)) return;
          const rects: Array<{ x: number; y: number; w: number; h: number }> = r.rects || [];
          const areaM2 = rects.reduce((acc, p) => acc + p.w * p.h, 0) / 1e6;
          const mainRect = rects.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
          if (!mainRect || areaM2 < 2.5) return;
          zones.push({
            roomId: `${prefix}-reg-${rIdx}`,
            roomLabel: uniqueLabel(r.labels?.[0]?.name || `独立空间 ${zones.length + 1}`),
            rc: mainRect,
            areaM2: Number(areaM2.toFixed(1)),
          });
        });

        return zones;
      };

      const captureZonesOnFloor = (
        targetPlan: Plan,
        zones: RoomZoneTarget[],
        baseElevM: number,
        floorLevel: 1 | 2,
      ) => {
        for (const z of zones) {
          const rc = z.rc;
          const roomFurn = (targetPlan.furniture || []).filter(
            (f) => f.x >= rc.x - 160 && f.x <= rc.x + rc.w + 160 && f.y >= rc.y - 160 && f.y <= rc.y + rc.h + 160,
          );

          const x0 = rc.x / 1000;
          const x1 = (rc.x + rc.w) / 1000;
          const z0 = rc.y / 1000;
          const z1 = (rc.y + rc.h) / 1000;
          const rcx = (x0 + x1) / 2;
          const rcz = (z0 + z1) / 2;
          const rw = x1 - x0;
          const rd = z1 - z0;

          let fx = rcx;
          let fz = rcz;
          const focalFurn = roomFurn.filter((f) =>
            /bed|sofa|dining|table|desk|tv|bathtub|vanity|island|tea|piano|conference|counter|shower/i.test(
              `${f.key} ${f.name}`,
            ),
          );
          const targetPool = focalFurn.length ? focalFurn : roomFurn;
          if (targetPool.length) {
            const avgX = targetPool.reduce((s, f) => s + f.x / 1000, 0) / targetPool.length;
            const avgZ = targetPool.reduce((s, f) => s + f.y / 1000, 0) / targetPool.length;
            fx = avgX * 0.55 + rcx * 0.45;
            fz = avgZ * 0.55 + rcz * 0.45;
          }

          const insetX = Math.min(0.45, Math.max(0.25, rw * 0.13));
          const insetZ = Math.min(0.45, Math.max(0.25, rd * 0.13));
          const isCompactRoom = z.areaM2 < 10.5;
          const eyeY =
            baseElevM +
            (isCompactRoom ? 1.34 : Math.min(1.48, ((targetPlan.height || 2800) / 1000) * 0.52));
          const candidates = [
            { x: x0 + insetX, z: z0 + insetZ },
            { x: x1 - insetX, z: z0 + insetZ },
            { x: x0 + insetX, z: z1 - insetZ },
            { x: x1 - insetX, z: z1 - insetZ },
            { x: rcx, z: z1 - insetZ },
            { x: rcx, z: z0 + insetZ },
            { x: x0 + insetX, z: rcz },
            { x: x1 - insetX, z: rcz },
            { x: x0 + rw * 0.28, z: z1 - insetZ },
            { x: x1 - rw * 0.28, z: z1 - insetZ },
            { x: x0 + rw * 0.28, z: z0 + insetZ },
            { x: x1 - rw * 0.28, z: z0 + insetZ },
          ];

          // Avoid standing on/inside ANY floor furniture >= 360mm tall (islands, beds, sofas, tables, cabinets)!
          const solidFurn = roomFurn.filter(
            (f) =>
              (f.h || 0) >= 360 &&
              (f.z || 0) < 600 &&
              !["rug", "roundRug", "curtain", "sheer", "yogaMat"].includes(String(f.key || "")),
          );
          const tallFurn = roomFurn.filter((f) => (f.h || 0) >= 1150 && (f.z || 0) < 600);

          let bestCand = candidates[0];
          let bestScore = -1e9;
          for (const cand of candidates) {
            let insideSolid = false;
            for (const sf of solidFurn) {
              const rotRad = ((sf.rot || 0) * Math.PI) / 180;
              const cosR = Math.abs(Math.cos(rotRad));
              const sinR = Math.abs(Math.sin(rotRad));
              const fw = (sf.w || 600) / 2000;
              const fd = (sf.d || 600) / 2000;
              const hx = fw * cosR + fd * sinR + 0.28;
              const hz = fw * sinR + fd * cosR + 0.28;
              if (Math.abs(cand.x - sf.x / 1000) < hx && Math.abs(cand.z - sf.y / 1000) < hz) {
                insideSolid = true;
                break;
              }
            }
            let blockedByTall = false;
            let minTallDist = 99;
            for (const tf of tallFurn) {
              const d = Math.hypot(cand.x - tf.x / 1000, cand.z - tf.y / 1000);
              const clearR = Math.max(tf.w || 600, tf.d || 600) / 2000 + 0.42;
              if (d < clearR) blockedByTall = true;
              if (d < minTallDist) minTallDist = d;
            }
            const dist = Math.hypot(fx - cand.x, fz - cand.z);
            const dirX = (fx - cand.x) / (dist || 1);
            const dirZ = (fz - cand.z) / (dist || 1);
            // Check if a tall cabinet (>1.15m) sits directly on the sightline between camera and room focus!
            let sightlineBlocked = false;
            for (const tf of tallFurn) {
              const rotRad = ((tf.rot || 0) * Math.PI) / 180;
              const cosR = Math.abs(Math.cos(rotRad));
              const sinR = Math.abs(Math.sin(rotRad));
              const hx = ((tf.w || 600) / 2000) * cosR + ((tf.d || 600) / 2000) * sinR + 0.12;
              const hz = ((tf.w || 600) / 2000) * sinR + ((tf.d || 600) / 2000) * cosR + 0.12;
              for (const t of [0.22, 0.40, 0.58, 0.76]) {
                const px = cand.x + (fx - cand.x) * t;
                const pz = cand.z + (fz - cand.z) * t;
                if (Math.abs(px - tf.x / 1000) < hx && Math.abs(pz - tf.y / 1000) < hz) {
                  sightlineBlocked = true;
                  break;
                }
              }
              if (sightlineBlocked) break;
            }
            let inFrontCount = 0;
            for (const f of roomFurn) {
              const vx = f.x / 1000 - cand.x;
              const vz = f.y / 1000 - cand.z;
              const vd = Math.hypot(vx, vz) || 1;
              const dot = (vx / vd) * dirX + (vz / vd) * dirZ;
              if (dot > 0.42 && vd > 0.7) inFrontCount++;
            }
            const score =
              (insideSolid ? -85 : 0) +
              (blockedByTall ? -55 : 0) +
              (sightlineBlocked ? -110 : 0) +
              dist * 2.4 +
              inFrontCount * 1.8 +
              Math.min(minTallDist, 2.5);
            if (score > bestScore) {
              bestScore = score;
              bestCand = cand;
            }
          }

          const fov = Math.max(rw, rd) < 3.4 ? 64 : 58;
          const targetY = baseElevM + (isCompactRoom ? 0.78 : 0.96);
          this.camera.fov = fov;
          this.camera.updateProjectionMatrix();
          this.camera.position.set(bestCand.x, eyeY, bestCand.z);
          this.controls.target.set(fx, targetY, fz);
          this.camera.lookAt(this.controls.target);
          this.renderSettledNow();

          shots.push({
            id: `room-${z.roomId}`,
            label: `${z.roomLabel} | 室内实景视角`,
            roomId: z.roomId,
            roomName: z.roomLabel,
            cameraMode: "room_interior",
            cameraPose: {
              position: [bestCand.x, eyeY, bestCand.z],
              target: [fx, targetY, fz],
              fov,
              cameraPreset: "eyelevel",
              cutawayEnabled: false,
              walkCeilingVisible: floorLevel === 1,
              ...(floorLevel === 2 ? { floorLevel: 2 } : {}),
            } as CameraPose,
            furnitureNames: (() => {
              this.camera.updateMatrixWorld();
              const fr = new THREE.Frustum().setFromProjectionMatrix(
                new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse),
              );
              const visible = roomFurn.filter((f) => {
                if (f.key === "curtain" || f.key === "rug") return false;
                const pt = new THREE.Vector3(f.x / 1000, (eyeY - 1.45) + Math.max(0.25, (f.h || 700) / 2000), f.y / 1000);
                return fr.containsPoint(pt);
              });
              return (visible.length ? visible : roomFurn.filter((f) => f.key !== "curtain"))
                .map((f) => f.name)
                .filter(Boolean)
                .slice(0, 6);
            })(),
            dataUrl: this.grabCanvasDataUrl(maxWidth),
            areaM2: z.areaM2,
          });
        }
      };

      // 1F Room Shots
      if (mfRoot && hasMultiFloor) mfRoot.visible = false;
      this.cameraPreset = "eyelevel";
      this.cutawayEnabled = false;
      this.walkCeiling.visible = true;
      this.updateWallCutaway();

      const regions1F: any[] = this.lastRooms?.regions || detectRooms(plan).regions || [];
      const zones1F = buildFloorZones(plan, regions1F, "1f");
      captureZonesOnFloor(plan, zones1F, 0, 1);

      // 2F Room Shots (when MultiFloor 2F exists!)
      const mfCtrl = (mfRoot as any)?.userData?.controller || (window as any).__actiscapeMultiFloor3D;
      if (mfCtrl && typeof mfCtrl.set2FInteriorCaptureMode === "function" && mfCtrl.isActiveMultiFloor?.()) {
        const prevRootVis = this.root.visible;
        try {
          this.root.visible = true;
          this.walkCeiling.visible = false;
          if (mfRoot) mfRoot.visible = true;
          const cap2F = mfCtrl.set2FInteriorCaptureMode(true);
          if (cap2F && cap2F.upperPlan) {
            const regions2F: any[] = detectRooms(cap2F.upperPlan).regions || [];
            const zones2F = buildFloorZones(cap2F.upperPlan, regions2F, "2f");
            captureZonesOnFloor(cap2F.upperPlan, zones2F, cap2F.baseY, 2);
          }
        } finally {
          mfCtrl.set2FInteriorCaptureMode(false);
          this.root.visible = prevRootVis;
        }
      }

      return shots;
    } finally {
      const mfRestore = this.scene.getObjectByName("multi-floor-3d-root");
      if (mfRestore && typeof (plan.source as any)?.multiFloor === "object") mfRestore.visible = true;
      this.walking = prevWalking;
      this.cameraPreset = prevPreset;
      this.camera.fov = prevFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(prevPos);
      if (this.walking) {
        this.camera.rotation.copy(prevRot);
      } else {
        this.controls.target.copy(prevTarget);
        this.camera.lookAt(prevTarget);
        const prevDamp = this.controls.enableDamping;
        this.controls.enableDamping = false;
        this.controls.update();
        this.controls.enableDamping = prevDamp;
      }
      for (const h of hiddenSafety) h.obj.visible = h.vis;
      for (const h of hiddenHelpers) h.obj.visible = h.vis;
      this.cutawayEnabled = prevCutaway;
      this.walkCeiling.visible = prevWalkCeil;
      this.updateWallCutaway();
      this.gizmo.visible = prevGizmoVis;
      this.gizmo.enabled = prevGizmoEnabled;
      this.interactionLayer.visible = prevInterVis;
      this.envelopeLayer.visible = prevEnvVis;
      this.setLabelsVisible(prevLabels);
      this.renderSettledNow();
    }
  }

  renderSettledNow() {
    if (!this.host.clientWidth) return;
    const stylized = ["diorama", "colorplan"].includes(this.plan?.look?.style);
    this.updateAdaptiveSprites();
    this.dirty = false;
    this.settled = true;
    if (!stylized && this.realism?.hasSettledPass()) {
      this.realism.renderSettled();
    } else if (!stylized && this.realism) {
      this.realism.renderInteractive();
    } else {
      this.ensureEnv();
      this.renderer.render(this.scene, this.camera);
    }
  }
  private alignLightingToWindows(
    plan: Plan,
    geo: ReturnType<typeof wallGeometry>,
  ) {
    const cx = (geo.bounds.x + geo.bounds.w / 2) / 1000;
    const cz = (geo.bounds.y + geo.bounds.h / 2) / 1000;
    const halfSpan = Math.max(geo.bounds.w, geo.bounds.h) / 2000 + 1.8;

    // Derive daylight azimuth from real exterior windows so light enters naturally through window walls
    let dirX = 0;
    let dirZ = 0;
    let weight = 0;
    for (const o of plan.openings) {
      if (!/window|Window|bay|glass/i.test(o.type)) continue;
      const g = geo.active.find((item) => item.w.id === o.wall);
      if (!g) continue;
      const wx = (g.a.x + g.u.x * o.pos) / 1000;
      const wz = (g.a.y + g.u.y * o.pos) / 1000;
      const dx = wx - cx;
      const dz = wz - cz;
      const len = Math.hypot(dx, dz);
      if (len > 0.25) {
        const w = Math.max(0.5, o.width / 1000);
        dirX += (dx / len) * w;
        dirZ += (dz / len) * w;
        weight += w;
      }
    }
    const azLen = Math.hypot(dirX, dirZ);
    const ux = weight > 0 && azLen > 0.15 ? dirX / azLen : 0.62;
    const uz = weight > 0 && azLen > 0.15 ? dirZ / azLen : 0.78;
    // Slight oblique angle (~22 deg) so sun shafts cast dramatic architectural floor shadows
    const cosA = Math.cos(0.38);
    const sinA = Math.sin(0.38);
    const sx = ux * cosA - uz * sinA;
    const sz = ux * sinA + uz * cosA;
    const dist = Math.max(12, halfSpan * 2.1);

    this.sunTarget.position.set(cx, 0, cz);
    this.sunTarget.updateMatrixWorld();
    this.sunLight.position.set(cx + sx * dist, dist * 0.96, cz + sz * dist);
    this.fillLight.position.set(cx - sx * dist * 0.9, dist * 0.72, cz - sz * dist * 0.9);
    Object.assign(this.sunLight.shadow.camera, {
      left: -halfSpan,
      right: halfSpan,
      top: halfSpan,
      bottom: -halfSpan,
      near: 0.5,
      far: Math.max(42, dist * 2.6),
    });
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    const sizeKey = `${w}x${h}@${this.renderer.getPixelRatio()}`;
    if ((this as any)._lastSizeKey === sizeKey) return;
    (this as any)._lastSizeKey = sizeKey;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.realism?.setSize(w, h);
    this.invalidate();
    if (this.plan) {
      try {
        this.updateAdaptiveSprites();
        const stylized = ["diorama", "colorplan"].includes((this.plan as any)?.look?.style);
        if (!stylized && this.realism) {
          this.realism.renderInteractive();
        } else {
          this.ensureEnv();
          this.renderer.render(this.scene, this.camera);
        }
      } catch {
        // Fallback to next animation loop tick
      }
    }
  }
  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    root: THREE.Object3D = this.root,
  ) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  private applyFallbackMaterials(root: THREE.Object3D) {
    const replacements = new Map<string, THREE.Material>();
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const replace = (original: THREE.Material) => {
        if (!(original instanceof THREE.MeshStandardMaterial)) return original;
        if (replacements.has(original.uuid)) return replacements.get(original.uuid)!;
        const material = new THREE.MeshLambertMaterial({
          color: original.color,
          map: original.map,
          transparent: original.transparent,
          opacity: original.opacity,
          side: original.side,
          alphaTest: original.alphaTest,
          emissive: original.emissive,
          emissiveIntensity: original.emissiveIntensity,
          depthWrite: original.depthWrite,
        });
        replacements.set(original.uuid, material);
        this.transientMaterials.push(material);
        return material;
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(replace)
        : replace(object.material);
    });
  }

  material(
    options: THREE.MeshStandardMaterialParameters,
    detail?: "floor" | "floor-wood" | "floor-stone" | "wall",
  ) {
    if (this.realism && detail) {
      if (detail === "floor-stone") {
        options.normalMap = this.imageTexture("marble_01_nor_gl_1k.jpg");
        options.roughnessMap = this.imageTexture("marble_01_rough_1k.jpg");
        options.normalScale = new THREE.Vector2(0.22, 0.22);
        options.roughness = 0.52;
        options.envMapIntensity = 0.45;
      } else if (detail === "floor" || detail === "floor-wood") {
        options.normalMap = this.imageTexture("wood_floor_nor_gl_1k.jpg");
        options.roughnessMap = this.imageTexture("wood_floor_rough_1k.jpg");
        options.normalScale = new THREE.Vector2(0.38, 0.38);
        options.roughness = 0.86;
      } else {
        options.normalMap = this.imageTexture("painted_plaster_wall_nor_gl_1k.jpg");
        options.roughnessMap = this.imageTexture("painted_plaster_wall_rough_1k.jpg");
        options.normalScale = new THREE.Vector2(0.16, 0.16);
        options.roughness = 0.94;
      }
    }
    const m = new THREE.MeshStandardMaterial(options);
    this.transientMaterials.push(m);
    return m;
  }
  imageTexture(file: string, color = false) {
    const cache = `image:${file}`;
    if (!this.textures.has(cache)) {
      const texture = new THREE.TextureLoader().load(`/textures/${file}`, () =>
        this.invalidate(),
      );
      if (color) texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(
        8,
        this.renderer.capabilities.getMaxAnisotropy(),
      );
      this.textures.set(cache, texture);
    }
    return this.textures.get(cache)!;
  }
  private getContactShadowTexture() {
    if (this.contactShadowTexture) return this.contactShadowTexture;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 128, 128);
    // Layered soft rounded-box radial ambient occlusion shadow
    const layers: [number, number, number][] = [
      [8, 22, 0.08],
      [16, 18, 0.14],
      [24, 14, 0.2],
      [32, 10, 0.16],
    ];
    for (const [pad, r, alpha] of layers) {
      ctx.fillStyle = `rgba(22, 19, 15, ${alpha})`;
      ctx.beginPath();
      ctx.roundRect(pad, pad, 128 - pad * 2, 128 - pad * 2, r);
      ctx.fill();
    }
    // Soft blur pass via radial vignette fade at edges
    const grad = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(0.68, "rgba(0,0,0,0.65)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = "source-over";
    const tex = new THREE.CanvasTexture(canvas);
    this.contactShadowTexture = tex;
    return tex;
  }
  private addContactShadow(group: THREE.Group, f: Furniture) {
    if (Math.abs(f.z || 0) >= 8) return;
    const skip = new Set([
      "rug",
      "roundRug",
      "doormat",
      "carpet",
      "chandelier",
      "ceilingLight",
      "ceilingLamp",
      "pendant",
      "painting",
      "wallArt",
      "wallArt2",
      "wallArt3",
      "wallPanel",
      "curtain",
      "sheer",
      "mirror",
      "mirrorCabinet",
      "ac",
      "yogaMat",
      "babyPlayMat",
    ]);
    if (skip.has(f.type) || skip.has(f.key)) return;
    if (!this.contactShadowGeo) {
      this.contactShadowGeo = new THREE.PlaneGeometry(1, 1);
      this.contactShadowGeo.rotateX(-Math.PI / 2);
      this.contactShadowGeo.userData.shared = true;
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.getContactShadowTexture(),
      transparent: true,
      opacity: this.realism ? 0.64 : 0.54,
      depthWrite: false,
    });
    this.transientMaterials.push(mat);
    const decal = new THREE.Mesh(this.contactShadowGeo, mat);
    decal.scale.set((f.w / 1000) * 1.26, 1, (f.d / 1000) * 1.26);
    decal.position.y = 0.003;
    decal.renderOrder = 2;
    decal.userData.isOverlay = true;
    decal.raycast = () => {};
    group.add(decal);
  }
  private gymRubberCanvas() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#32363e";
    ctx.fillRect(0, 0, 256, 256);
    // Fine EPDM rubber flecks (deterministic PRNG)
    let seed = 1337;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 950; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const s = 1 + rand() * 1.8;
      ctx.fillStyle = rand() > 0.72 ? "rgba(180,192,208,0.22)" : "rgba(22,25,30,0.45)";
      ctx.fillRect(x, y, s, s);
    }
    // Subtle interlocking mat tile seam
    ctx.strokeStyle = "rgba(18,20,25,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    ctx.beginPath();
    ctx.moveTo(128, 0); ctx.lineTo(128, 256);
    ctx.moveTo(0, 128); ctx.lineTo(256, 128);
    ctx.stroke();
    return c;
  }
  private accentWallMaterial(accentKey: string, spanM: number, heightM: number) {
    const cacheKey = `accent:${accentKey}`;
    if (!this.textures.has(cacheKey)) {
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
        let seed = dark ? 409 : 911;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let v = 0; v < 18; v++) {
          ctx.strokeStyle = dark
            ? `rgba(218, 198, 168, ${0.08 + rand() * 0.14})`
            : `rgba(128, 118, 106, ${0.09 + rand() * 0.14})`;
          ctx.lineWidth = 0.8 + rand() * 2.2;
          ctx.beginPath();
          let vx = rand() * 256;
          let vy = 0;
          ctx.moveTo(vx, vy);
          while (vy < 256) {
            vy += 24 + rand() * 28;
            vx += (rand() - 0.45) * 34;
            ctx.lineTo(vx, vy);
          }
          ctx.stroke();
        }
        // Subtle large-format 1200mm slab joint
        ctx.strokeStyle = dark ? "rgba(15,17,21,0.55)" : "rgba(165,158,148,0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(128, 0);
        ctx.lineTo(128, 256);
        ctx.stroke();
      } else if (accentKey === "sagePanel") {
        ctx.fillStyle = "#8ea091";
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = "rgba(62, 76, 65, 0.34)";
        ctx.lineWidth = 3;
        ctx.strokeRect(14, 16, 100, 224);
        ctx.strokeRect(142, 16, 100, 224);
        ctx.strokeStyle = "rgba(235, 242, 236, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(17, 19, 94, 218);
        ctx.strokeRect(145, 19, 94, 218);
      } else {
        // microcement limewash clouding
        ctx.fillStyle = "#dfd9ce";
        ctx.fillRect(0, 0, 256, 256);
        let seed = 733;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 42; i++) {
          const rx = rand() * 256;
          const ry = rand() * 256;
          const rad = 24 + rand() * 54;
          const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
          g.addColorStop(0, rand() > 0.5 ? "rgba(252,249,244,0.16)" : "rgba(182,174,162,0.14)");
          g.addColorStop(1, "rgba(223,217,206,0)");
          ctx.fillStyle = g;
          ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      this.textures.set(cacheKey, tex);
    }
    const baseTex = this.textures.get(cacheKey)!;
    const map = baseTex.clone();
    map.needsUpdate = true;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const repeatX = Math.max(1, spanM / (accentKey === "walnutSlats" ? 0.9 : 1.6));
    const repeatY = Math.max(1, heightM / (accentKey === "walnutSlats" ? 2.8 : 2.4));
    map.repeat.set(repeatX, repeatY);
    this.transientTextures.push(map);
    const isStone = accentKey === "sinteredStone" || accentKey === "obsidianStone";
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: accentKey === "walnutSlats" ? 0.022 : isStone ? 0.005 : 0.01,
      roughness: accentKey === "walnutSlats" ? 0.48 : isStone ? 0.34 : accentKey === "sagePanel" ? 0.68 : 0.86,
      metalness: accentKey === "obsidianStone" ? 0.08 : isStone ? 0.04 : 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.transientMaterials.push(mat);
    return mat;
  }
  texture(key: string, wall = false) {
    const cache = (wall ? "wall:" : "floor:") + key;
    if (!this.textures.has(cache)) {
      if (!wall && key === "gymRubber") {
        const tex = new THREE.CanvasTexture(this.gymRubberCanvas());
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        this.textures.set(cache, tex);
        return tex;
      }
      const woodKeys = ["oak", "wood", "walnut", "darkWood", "softOak"];
      const photographic = this.realism && !wall && woodKeys.includes(key);
      const fallbackKey =
        key === "darkWood" ? "walnut" : key === "softOak" ? "oak" : key === "matteTile" ? "tile" : key;
      const texture = photographic
        ? this.imageTexture("wood_floor_diff_1k.jpg", true)
        : new THREE.CanvasTexture(wall ? Lu(fallbackKey) : zd(fallbackKey));
      if (photographic) {
        this.textures.set(cache, texture);
        return texture;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 4;
      this.textures.set(cache, texture);
    }
    return this.textures.get(cache)!;
  }
  mapFloor(mesh: THREE.Mesh, tile: number) {
    const p = mesh.geometry.getAttribute("position"),
      uv = mesh.geometry.getAttribute("uv");
    for (let i = 0; i < p.count; i++)
      uv.setXY(
        i,
        (p.getX(i) + mesh.position.x) / tile,
        (p.getZ(i) + mesh.position.z) / tile,
      );
    uv.needsUpdate = true;
  }
  async rebuild(plan: Plan, base: EditBase) {
    const generation = ++this.generation;
    const explicitHeroIds = plan.furniture
      .map((f) => f.opt?.heroId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    // Only fetch fallback catalog-key variants for furniture without an explicit heroId (avoids decoding 20+ unused GLBs!)
    const unboundKeys = plan.furniture
      .filter((f) => !f.opt?.heroId)
      .map((f) => f.key);
    if (this.heroSwapRaf) {
      cancelAnimationFrame(this.heroSwapRaf);
      this.heroSwapRaf = 0;
    }
    this.heroSwapQueue = [];
    const heroTask = ensureHeroAssetsProgressive(
      unboundKeys,
      explicitHeroIds,
      () => {
        if (generation !== this.generation || !this.plan) return;
        this.enqueuePendingHeroSwaps(generation);
      },
      (loaded, total) => {
        if (generation !== this.generation) return;
        this.onHeroLoadProgress?.(loaded, total);
      },
    ).catch((error) => {
      this.report(`英雄资产后台加载失败：${(error as Error).message}`);
      return false;
    });
    await ensureAssets([
      ...new Set(
        plan.furniture.filter((f) => f.modelId).map((f) => f.modelId!),
      ),
    ]);
    if (generation !== this.generation) return;
    this.plan = plan;
    this.base = base;
    const prevHighlightId = this.highlightedId;
    const prevHighlightCol = this.highlightedCollection;
    this.clearSelection();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.geometry.userData.shared)
        o.geometry.dispose();
    });
    this.transientMaterials.forEach((m) => m.dispose());
    this.transientMaterials = [];
    this.transientTextures.forEach((t) => t.dispose());
    this.transientTextures = [];
    this.root.clear();
    this.pickLayer.clear();
    this.furniture.clear();
    this.wallGroups.clear();
    this.roomLabels = [];
    this.activeSwingAnims = [];
    this.cutawayWalls = [];
    this.wallMountedGroups = [];
    this.ceilingGroups = [];
    this.coveMaterials = [];
    const shouldAnimateSwings =
      this.prevOpenStates.size > 0 && !new URLSearchParams(location.search).has("debug");
    const nextOpenStates = new Map<string, boolean>();
    const geo = wallGeometry(plan),
      rooms = detectRooms(plan, geo);
    this.lastRooms = rooms;
    for (const room of rooms.regions) {
      const label = room.labels[0],
        customFloorKeys: Record<string, { tile: number; rough: number }> = {
          darkWood: { tile: 1400, rough: 0.56 },
          gymRubber: { tile: 900, rough: 0.88 },
          matteTile: { tile: 800, rough: 0.72 },
          softOak: { tile: 1400, rough: 0.62 },
        },
        rawMat = label?.mat,
        key = customFloorKeys[rawMat] ? rawMat : (Ko as any)[rawMat] ? rawMat : "oak",
        recipe = customFloorKeys[key] || (Ko as any)[key];
      let map = this.texture(key);
      if (label?.tile) {
        map = new THREE.CanvasTexture(qC(room, Gr(label.tile)));
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        this.transientTextures.push(map);
      }
      const stoneFloor = [
        "marble",
        "tile",
        "matteTile",
        "gymRubber",
        "stone",
        "terrazzo",
        "concrete",
        "white",
      ].includes(key);
      const floorTint =
        key === "darkWood"
          ? "#655142"
          : key === "walnut"
            ? "#7c5e47"
            : key === "softOak"
              ? "#f2eadc"
              : key === "gymRubber"
                ? "#d8dde6"
                : key === "matteTile"
                  ? "#d6d1c9"
                  : key === "marble"
                    ? "#dcd6cd"
                    : key === "tile"
                      ? "#d4cfc6"
                      : key === "white"
                        ? "#ddd8cf"
                        : "#ffffff";
      const mat = this.material(
        { map, color: floorTint, roughness: recipe.rough },
        stoneFloor ? "floor-stone" : "floor-wood",
      );
      for (const rect of room.rects) {
        const mesh = this.box(
          rect.w / 1000,
          0.025,
          rect.h / 1000,
          (rect.x + rect.w / 2) / 1000,
          -0.025,
          (rect.y + rect.h / 2) / 1000,
          mat,
        );
        if (label?.tile) {
          const p = mesh.geometry.getAttribute("position"),
            uv = mesh.geometry.getAttribute("uv");
          for (let i = 0; i < p.count; i++)
            uv.setXY(
              i,
              ((p.getX(i) + mesh.position.x) * 1000 - room.bb.x) / room.bb.w,
              1 -
                ((p.getZ(i) + mesh.position.z) * 1000 - room.bb.y) / room.bb.h,
            );
          uv.needsUpdate = true;
        } else this.mapFloor(mesh, recipe.tile / 1000);
      }
      if (plan.rooms.length > 1 && label) {
        const title = displayRoomName(
          plan.rooms.find((r) => r.id === label.id) || label,
        );
        const rectsMm2 = Array.isArray((room as any).rects) && (room as any).rects.length
          ? (room as any).rects.reduce((acc: number, b: any) => acc + Math.max(0, b.w || 0) * Math.max(0, b.h || 0), 0)
          : room.bb.w * room.bb.h;
        const area = Math.round((Math.max(2_500_000, rectsMm2) / 1_000_000) * 10) / 10;
        const sprite = this.roomSprite(`${title}  ${area} m²`);
        let lx = (room.bb.x + room.bb.w / 2) / 1000;
        let ly = 1.42;
        let lz = (room.bb.y + room.bb.h / 2) / 1000;
        for (const prev of this.roomLabels) {
          if (Math.hypot(prev.position.x - lx, prev.position.z - lz) < 2.35 && Math.abs(prev.position.y - ly) < 0.36) {
            ly += 0.36;
            lz += 0.45;
          }
        }
        sprite.position.set(lx, ly, lz);
        this.root.add(sprite);
        const overlayHiding = Boolean((window as any).__actiscapeXauOverlay?.isEnabled?.() || (window as any).__actiscapeSafetyOverlayActive);
        sprite.visible = !overlayHiding && !this.groundFloorHidden && !this.walking && this.cameraPreset !== "eyelevel" && this.labelsVisible;
        this.roomLabels.push(sprite);
      }
      const ceiling = ei(label);
      if (ceiling.type !== "none") {
        const cm = this.material({ color: "#f4f1eb", side: THREE.FrontSide });
        const plane = (
          w: number,
          d: number,
          x: number,
          z: number,
          angle = 0,
        ) => {
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cm);
          mesh.rotation.set(Math.PI / 2, 0, 0);
          const group = new THREE.Group();
          group.userData.evidenceCeiling = true;
          group.add(mesh);
          group.position.set(x, (plan.height - ceiling.drop) / 1000, z);
          group.rotation.y = angle;
          this.root.add(group);
          this.ceilingGroups.push(group);
          return group;
        };
        if (ceiling.type === "flat")
          for (const rect of room.rects)
            plane(
              rect.w / 1000,
              rect.h / 1000,
              (rect.x + rect.w / 2) / 1000,
              (rect.y + rect.h / 2) / 1000,
            );
        else
          for (const g of geo.active)
            for (const side of [-1, 1]) {
              const p = {
                x: (g.a.x + g.b.x) / 2 + g.n.x * side * (g.ht + 30),
                y: (g.a.y + g.b.y) / 2 + g.n.y * side * (g.ht + 30),
              };
              if (
                !room.rects.some(
                  (r: any) =>
                    p.x >= r.x &&
                    p.x <= r.x + r.w &&
                    p.y >= r.y &&
                    p.y <= r.y + r.h,
                )
              )
                continue;
              const width = ceiling.edgeW || 400,
                x = (g.a.x + g.b.x) / 2 + g.n.x * side * (g.ht + width / 2),
                y = (g.a.y + g.b.y) / 2 + g.n.y * side * (g.ht + width / 2),
                group = plane(
                  g.len / 1000,
                  width / 1000,
                  x / 1000,
                  y / 1000,
                  -Math.atan2(g.u.y, g.u.x),
                );
              if (ceiling.cove) {
                const light = this.material({
                  color: "#fff1c9",
                  emissive: "#ffbd69",
                  emissiveIntensity: 2,
                });
                this.coveMaterials.push(light);
                this.box(
                  g.len / 1000,
                  0.015,
                  0.015,
                  0,
                  -0.01,
                  (side * width) / 2000,
                  light,
                  group,
                );
              }
            }
      }
    }
    if (!rooms.regions.length) {
      this.box(
        30,
        0.02,
        30,
        0,
        -0.03,
        0,
        new THREE.MeshStandardMaterial({ color: "#dce1e3" }),
      );
    } else {
      // Two-tier sculpted architectural studio plinth + ambient ground shadow skirt
      const cx = (geo.bounds.x + geo.bounds.w / 2) / 1000;
      const cz = (geo.bounds.y + geo.bounds.h / 2) / 1000;
      const bw = geo.bounds.w / 1000;
      const bh = geo.bounds.h / 1000;
      const deckMat = this.material({ color: "#e5e2da", roughness: 0.92, metalness: 0.0 });
      const baseMat = this.material({ color: "#ccc7bc", roughness: 0.95, metalness: 0.0 });
      const deck = this.box(bw + 1.5, 0.036, bh + 1.5, cx, -0.04, cz, deckMat);
      deck.castShadow = false;
      deck.receiveShadow = true;
      deck.raycast = () => {};
      const subBase = this.box(bw + 1.24, 0.055, bh + 1.24, cx, -0.095, cz, baseMat);
      subBase.castShadow = false;
      subBase.receiveShadow = true;
      subBase.raycast = () => {};
      if (!this.contactShadowGeo) {
        this.contactShadowGeo = new THREE.PlaneGeometry(1, 1);
        this.contactShadowGeo.rotateX(-Math.PI / 2);
        this.contactShadowGeo.userData.shared = true;
      }
      const groundAoMat = new THREE.MeshBasicMaterial({
        map: this.getContactShadowTexture(),
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      this.transientMaterials.push(groundAoMat);
      const groundAo = new THREE.Mesh(this.contactShadowGeo, groundAoMat);
      groundAo.scale.set((bw + 1.8) * 1.28, 1, (bh + 1.8) * 1.28);
      groundAo.position.set(cx, -0.098, cz);
      groundAo.userData.isOverlay = true;
      groundAo.raycast = () => {};
      this.root.add(groundAo);

      // Warm interior ceiling bounce fill lights on hardware GPUs (skip on software WebGL to avoid multi-PointLight LLVM shader compile stall)
      if (!this.softwareRendering) {
        const sortedRooms = [...rooms.regions]
          .map((r: any) => {
            const area = r.rects.reduce((s: number, rc: any) => s + rc.w * rc.h, 0);
            const rx = r.rects.reduce((s: number, rc: any) => s + (rc.x + rc.w / 2) * rc.w * rc.h, 0) / Math.max(1, area);
            const ry = r.rects.reduce((s: number, rc: any) => s + (rc.y + rc.h / 2) * rc.w * rc.h, 0) / Math.max(1, area);
            return { area, rx: rx / 1000, rz: ry / 1000, span: Math.sqrt(area) / 1000 };
          })
          .sort((a, b) => b.area - a.area)
          .slice(0, 4);
        for (const rm of sortedRooms) {
          const bounce = new THREE.PointLight("#fff4e4", 0.52, Math.max(4.5, rm.span * 2.1), 1.55);
          bounce.position.set(rm.rx, (plan.height / 1000) * 0.82, rm.rz);
          bounce.castShadow = false;
          bounce.userData.isInteriorLamp = true;
          bounce.userData.baseIntensity = 0.62;
          this.root.add(bounce);
        }
      }
    }
    for (const g of geo.active) {
      const w = g.w,
        group = new THREE.Group();
      group.position.set(g.a.x / 1000, 0, g.a.y / 1000);
      group.rotation.y = -Math.atan2(g.u.y, g.u.x);
      this.root.add(group);
      const fullGroup = new THREE.Group();
      group.add(fullGroup);
      const roomOnSide = (side: number) => {
        const x = (g.a.x + g.b.x) / 2 + g.n.x * side * (g.ht + 30),
          y = (g.a.y + g.b.y) / 2 + g.n.y * side * (g.ht + 30);
        return rooms.regions.find((r: any) =>
          r.rects.some(
            (p: any) =>
              x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h,
          ),
        )?.labels[0];
      };
      const roomPos = roomOnSide(1);
      const roomNeg = roomOnSide(-1);
      const isExteriorWall = (Boolean(roomPos) !== Boolean(roomNeg)) && rooms.regions.length > 0;
      // Strict exterior vs interior wall separation: structural shell NEVER inherits wet-room wallTile!
      const interiorFallbackKey = Ps(roomPos || roomNeg);
      const interiorFallback = (Qu as any)[interiorFallbackKey];
      const mat = isExteriorWall
        ? this.material({ color: "#e4dfd6", roughness: 0.92 }, "wall")
        : this.material({
            color: w.color || (interiorFallbackKey === "wallTile" ? "#e6e2da" : interiorFallback.color),
            roughness: 0.9,
          }, "wall");
      const height = (w.h || plan.height) / 1000,
        thickness = w.t / 1000,
        holes = plan.openings
          .filter((o) => o.wall === w.id)
          .sort((a, b) => a.pos - b.pos);
      if (isExteriorWall) {
        const outSide = roomPos ? -1 : 1;
        const stubMat = this.material({
          color: "#cdc6ba",
          roughness: 0.88,
        });
        const stubLen = (g.len + g.extA + g.extB) / 1000;
        const stubCenter = (-g.extA + g.len + g.extB) / 2000;
        const stubMesh = this.box(
          stubLen,
          0.32,
          thickness + 0.004,
          stubCenter,
          0,
          0,
          stubMat,
          group,
        );
        stubMesh.visible = false;
        stubMesh.userData.wallId = w.id;
        stubMesh.userData.isCutawayStub = true;
        this.cutawayWalls.push({
          fullGroup,
          stubMesh,
          midX: (g.a.x + g.b.x) / 2000,
          midZ: (g.a.y + g.b.y) / 2000,
          outX: g.n.x * outSide,
          outZ: g.n.y * outSide,
          wallId: w.id,
          ax: g.a.x / 1000,
          az: g.a.y / 1000,
          bx: g.b.x / 1000,
          bz: g.b.y / 1000,
        });
      }
      let from = -g.extA;
      const panel = (a: number, b: number, bottom: number, top: number) => {
        if (b - a > 0.1 && top - bottom > 0.1) {
          const mesh = this.box(
            (b - a) / 1000,
            (top - bottom) / 1000,
            thickness,
            (a + b) / 2000,
            bottom / 1000,
            0,
            mat,
            fullGroup,
          );
          mesh.userData.wallId = w.id;
        }
      };
      for (const o of holes) {
        const lo = o.pos - o.width / 2,
          hi = o.pos + o.width / 2;
        panel(from, lo, 0, height * 1000);
        panel(lo, hi, 0, o.sill);
        panel(lo, hi, o.head, height * 1000);
        from = hi;
        const trim = new THREE.MeshStandardMaterial({
            color: "#383c40",
            roughness: 0.36,
            metalness: 0.42,
          }),
          casingHex = o.color ? `#${new THREE.Color(o.color).multiplyScalar(0.84).getHexString()}` : "#6e5846",
          casing = new THREE.MeshStandardMaterial({
            color: casingHex,
            roughness: 0.56,
            metalness: 0.05,
          }),
          brass = new THREE.MeshStandardMaterial({
            color: "#b79862",
            roughness: 0.3,
            metalness: 0.82,
          }),
          // Crisp reflective translucent glass (NO MeshPhysicalMaterial transmission -> avoids full double-scene render + mipmap gen!)
          glass = new THREE.MeshStandardMaterial({
            color: this.realism ? "#dceaf5" : "#b6daea",
            transparent: true,
            opacity: this.realism ? 0.16 : 0.26,
            roughness: 0.06,
            metalness: this.realism ? 0.2 : 0.05,
            envMapIntensity: this.realism ? 1.35 : 0.6,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
        this.transientMaterials.push(trim, casing, brass, glass);
        const bottom = o.sill / 1000,
          top = o.head / 1000,
          span = o.width / 1000,
          isDoorOpening = ["door", "double", "unequal", "sliding", "pocket", "folding"].includes(o.type),
          frameDepth = isDoorOpening ? Math.max(0.065, thickness + 0.024) : Math.max(0.055, thickness * 0.55),
          frameMat = isDoorOpening && o.type !== "sliding" ? casing : trim,
          opening = new THREE.Group();
        fullGroup.add(opening);
        this.box(
          span + (isDoorOpening ? 0.09 : 0),
          isDoorOpening ? 0.055 : 0.035,
          frameDepth,
          o.pos / 1000,
          top - (isDoorOpening ? 0.025 : 0.035),
          0,
          frameMat,
          opening,
        );
        for (const x of [lo / 1000, hi / 1000])
          this.box(isDoorOpening ? 0.055 : 0.035, top - bottom, frameDepth, x, bottom, 0, frameMat, opening);
        if (o.sill > 0 || /window|Window|glass|bay/i.test(o.type)) {
          this.box(span, 0.035, frameDepth, o.pos / 1000, bottom, 0, trim, opening);
          this.box(
            span,
            top - bottom,
            0.018,
            o.pos / 1000,
            bottom,
            0,
            glass,
            opening,
          );
          // Subtle sunlit daylight glow sheen inside window pane (bright in Day, cool-dim in Evening)
          const dayGlowMat = new THREE.MeshBasicMaterial({
            color: this.lightingMood === "evening" ? "#4e6b9c" : "#eef6ff",
            transparent: true,
            opacity: this.lightingMood === "evening" ? 0.04 : 0.22,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          dayGlowMat.userData.isWindowDaylightGlow = true;
          this.transientMaterials.push(dayGlowMat);
          const dayGlow = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.max(0.1, span - 0.06), Math.max(0.1, top - bottom - 0.06)),
            dayGlowMat,
          );
          dayGlow.position.set(o.pos / 1000, (bottom + top) / 2, 0.022);
          dayGlow.userData.isOverlay = true;
          dayGlow.raycast = () => {};
          opening.add(dayGlow);
          // Slim architectural window mullions visible behind parted double-layer curtains
          if (span >= 1.1) {
            const mullionCount = span >= 2.0 ? 2 : 1;
            for (let m = 1; m <= mullionCount; m++) {
              const mx = lo / 1000 + (span * m) / (mullionCount + 1);
              this.box(0.026, top - bottom - 0.04, frameDepth * 0.72, mx, bottom + 0.02, 0, trim, opening);
            }
            if (top - bottom >= 1.3) {
              this.box(span - 0.04, 0.024, frameDepth * 0.72, o.pos / 1000, top - 0.36, 0, trim, opening);
            }
          }
        }
        const leaf = this.material({
          map: woodGrainTexture(o.color || "#b49778"),
          color: "#ffffff",
          roughness: 0.54,
        });
        if (["door", "double", "unequal"].includes(o.type)) {
          const widths =
            o.type === "double"
              ? [span / 2, span / 2]
              : o.type === "unequal"
                ? [span * 0.7, span * 0.3]
                : [span];
          let edge = lo / 1000;
          widths.forEach((width, index) => {
            const right = widths.length === 2 ? index === 1 : !!o.hinge,
              pivot = new THREE.Group();
            pivot.position.set(right ? edge + width : edge, 0, 0);
            const openAngle = ((right ? 1 : -1) * (o.side || 1) * Math.PI) / 2;
            const targetAngle = o.open ? openAngle : 0;
            pivot.userData = {
              ...pivot.userData,
              isDoorPivot: true,
              floor: 1,
              openingId: o.id,
              closedRotY: 0,
              openRotY: openAngle,
              baseTargetY: targetAngle,
              doorCenterX: (g.a.x + g.u.x * o.pos) / 1000,
              doorCenterZ: (g.a.y + g.u.y * o.pos) / 1000,
            };
            const wasOpen = this.prevOpenStates.get(`o:${o.id}`);
            nextOpenStates.set(`o:${o.id}`, Boolean(o.open));
            if (shouldAnimateSwings && wasOpen !== undefined && wasOpen !== Boolean(o.open)) {
              const fromAngle = wasOpen ? openAngle : 0;
              pivot.rotation.y = fromAngle;
              this.activeSwingAnims.push({
                pivot,
                fromY: fromAngle,
                toY: targetAngle,
                start: performance.now(),
                duration: 260,
              });
            } else {
              pivot.rotation.y = targetAngle;
            }
            opening.add(pivot);
            const x = ((right ? -1 : 1) * width) / 2;
            this.box(
              Math.max(0.01, width - 0.03),
              top - bottom - 0.025,
              0.044,
              x,
              bottom + 0.01,
              0,
              leaf,
              pivot,
            );
            this.box(
              0.022,
              0.14,
              0.075,
              (right ? -1 : 1) * (width - 0.09),
              bottom + 1.0,
              0,
              brass,
              pivot,
            );
            edge += width;
          });
        } else if (["sliding", "pocket", "folding"].includes(o.type)) {
          const count = o.type === "pocket" ? 1 : o.type === "folding" ? 4 : 2,
            width = span / count;
          for (let i = 0; i < count; i++) {
            const x =
              lo / 1000 +
              width * (i + 0.5) +
              (o.open
                ? o.type === "pocket"
                  ? o.hinge
                    ? -span
                    : span
                  : o.type === "sliding"
                    ? i === 0
                      ? width
                      : 0
                    : -i * width * 0.8
                : 0);
            const mesh = this.box(
              width - 0.015,
              top - bottom - 0.03,
              0.035,
              x,
              bottom + 0.01,
              (i % 2) * 0.045,
              o.type === "sliding" ? glass : leaf,
              opening,
            );
            if (o.type === "folding" && o.open)
              mesh.rotation.y = (i % 2 ? 1 : -1) * 1.3;
          }
        } else if (o.type === "garage") {
          const shutter = new THREE.Group();
          shutter.position.set(o.pos / 1000, top, 0);
          shutter.rotation.x = o.open ? (-(o.side || 1) * Math.PI) / 2 : 0;
          opening.add(shutter);
          const h = top - bottom;
          for (let y = 0; y < h; y += 0.14)
            this.box(span, 0.125, 0.04, 0, -h + y, 0, trim, shutter);
        }
        opening.traverse((mesh) =>
          Object.assign(mesh.userData, {
            objectId: o.id,
            collection: "openings",
          }),
        );
      }
      panel(from, g.len + g.extB, 0, height * 1000);
      this.wallGroups.set(w.id, fullGroup);
      for (const side of [-1, 1]) {
        const label = roomOnSide(side);
        if (!label) continue;
        const finish = (Qu as any)[Ps(label)];
        const accentKey = String((w as any).accent || "");
        const surface = accentKey
          ? this.accentWallMaterial(accentKey, g.len / 1000, height)
          : this.material(
              {
                color: w.color || finish.color,
                roughness: 0.9,
                ...(finish.tex ? { map: this.texture(finish.tex, true) } : {}),
              },
              "wall",
            );
        const surfacePanel = (
          a: number,
          b: number,
          bottom: number,
          top: number,
        ) => {
          if (b <= a || top <= bottom) return;
          const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry((b - a) / 1000, (top - bottom) / 1000),
            surface,
          );
          mesh.position.set(
            (a + b) / 2000,
            (top + bottom) / 2000,
            side * (g.ht / 1000 + 0.001),
          );
          if (side < 0) mesh.rotation.y = Math.PI;
          fullGroup.add(mesh);
          mesh.userData.wallId = w.id;
        };
        let position = -g.extA;
        for (const o of holes) {
          const lo = o.pos - o.width / 2,
            hi = o.pos + o.width / 2;
          surfacePanel(position, lo, 0, height * 1000);
          surfacePanel(lo, hi, 0, o.sill);
          surfacePanel(lo, hi, o.head, height * 1000);
          position = hi;
        }
        surfacePanel(position, g.len + g.extB, 0, height * 1000);
        const skirting = Hd(label);
        if (skirting !== "none") {
          const rmat = label?.mat || "oak";
          const skirtColor =
            rmat === "darkWood" || rmat === "gymRubber"
              ? "#2f333a"
              : rmat === "walnut"
                ? "#5b4433"
                : rmat === "softOak" || rmat === "matteTile"
                  ? "#dcd6cb"
                  : skirting === "metal"
                    ? "#5f656c"
                    : "#b69878";
          const sk = this.material({
              color: skirtColor,
              roughness: rmat === "darkWood" || rmat === "gymRubber" ? 0.48 : 0.62,
              metalness: rmat === "darkWood" || rmat === "gymRubber" ? 0.25 : 0.04,
            }),
            skh = skirting === "metal" ? 0.045 : 0.082;
          let start = 0;
          for (const o of [
            ...holes.filter((o) => o.sill === 0),
            { pos: g.len, width: 0 },
          ]) {
            const end = o.pos - o.width / 2;
            if (end > start)
              this.box(
                (end - start) / 1000,
                skh,
                0.015,
                (start + end) / 2000,
                0,
                side * (g.ht / 1000 + 0.008),
                sk,
                fullGroup,
              );
            start = o.pos + o.width / 2;
          }
        }
      }
    }
    for (const f of plan.structs) {
      const mat = this.material({ color: f.color || "#c4c5c0" });
      const mesh = this.box(
        f.w / 1000,
        (f.h || plan.height) / 1000,
        f.d / 1000,
        f.x / 1000,
        (f.z || 0) / 1000,
        f.y / 1000,
        mat,
      );
      mesh.rotation.y = (-(f.rot || 0) * Math.PI) / 180;
      Object.assign(mesh.userData, { objectId: f.id, collection: "structs" });
    }
    for (const b of plan.beams) {
      const a = plan.nodes.find((n) => n.id === b.a) || b.a,
        c = plan.nodes.find((n) => n.id === b.b) || b.b;
      if (a?.x !== undefined && c?.x !== undefined) {
        const length = Math.hypot(c.x - a.x, c.y - a.y),
          depth = b.depth || b.h || 400;
        const m = this.box(
          length / 1000,
          depth / 1000,
          (b.w || b.t || 250) / 1000,
          (a.x + c.x) / 2000,
          (b.z ?? plan.height - depth) / 1000,
          (a.y + c.y) / 2000,
          this.material({ color: "#dedbd2" }),
        );
        m.rotation.y = -Math.atan2(c.y - a.y, c.x - a.x);
      }
    }
    if (this.realism) {
      this.walkCeiling.clear();
      const material = this.material({ color: "#eeeae2", roughness: 0.92 });
      for (const room of rooms.regions) {
        for (const rect of room.rects) {
          const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(rect.w / 1000, rect.h / 1000),
            material,
          );
          mesh.rotation.x = Math.PI / 2;
          mesh.position.set(
            (rect.x + rect.w / 2) / 1000,
            plan.height / 1000 - 0.02,
            (rect.y + rect.h / 2) / 1000,
          );
          mesh.receiveShadow = true;
          this.walkCeiling.add(mesh);
        }
      }
      this.walkCeiling.visible = this.walking;
      this.root.add(this.walkCeiling);
    }
    const stylized = ["diorama", "colorplan"].includes(plan.look?.style);
    Ba.on = !stylized || plan.look?.round !== false;
    Ba.max = stylized ? 0.03 : 0.012;
    Ba.k = stylized ? 0.3 : 0.18;
    for (const f of plan.furniture) {
      j0.set(f.id, f.opt?.on !== false);
      Cp.set(f.id, f.opt?.on === false ? 0 : 1);
      const group = ((!stylized && heroAssetFor(f, (material) => this.transientMaterials.push(material))) || buildExtendedFurniture3D(f, (material) => this.transientMaterials.push(material)) || Ov(f, plan)) as THREE.Group;
      const label = rooms.regions.find((r: any) =>
          r.rects.some(
            (p: any) =>
              f.x >= p.x && f.x <= p.x + p.w && f.y >= p.y && f.y <= p.y + p.h,
          ),
        )?.labels[0],
        ceiling = ei(label);
      group.position.set(
        f.x / 1000,
        furnitureElevation(f, plan, rooms.regions) / 1000,
        f.y / 1000,
      );
      group.rotation.y = (-f.rot * Math.PI) / 180;
      group.traverse((o) => {
        o.userData.fid = f.id;
        o.userData.collection = "furniture";
        if (f.type === "model" && o instanceof THREE.Mesh) {
          for (const m of Array.isArray(o.material)
            ? o.material
            : [o.material]) {
            if ("color" in m)
              m.color.multiply(new THREE.Color(f.opt?.tint || "#ffffff"));
            this.transientMaterials.push(m);
          }
        }
      });
      const isArchitecturalOverlay =
        f.key === "curtain" || f.key === "sheer" || f.type === "curtain" || f.key === "wallPanel" || f.type === "wallPanel";
      if ((this.realism || isArchitecturalOverlay) && !group.userData.heroAsset && f.type !== "model") {
        upgradeProceduralFurnitureRealism(
          group,
          f,
          (file) => this.imageTexture(file),
          (m) => this.transientMaterials.push(m),
          !this.realism,
        );
      }
      // Prune shadow-casting from tiny tabletop decor, flat rugs, curtains & high-poly foliage/pendants
      // (~65% fewer shadow-map triangles while preserving grounded contact shadows!)
      const skipShadowCast =
        f.placement === "surface" ||
        (f.w < 550 && f.d < 550 && f.h < 650) ||
        [
          "rug",
          "roundRug",
          "doormat",
          "curtain",
          "sheer",
          "wallArt",
          "wallArt3",
          "wallPanel",
          "chandelier",
          "pendant",
          "ceilingLamp",
          "deskLamp",
          "plant",
          "bigPlant",
          "smallPlant",
          "tableVase",
          "floorVase",
          "bookSet",
          "coffeeMachine",
          "microwave",
          "towelWarmer",
          "mirrorCabinet",
          "wallPegboard",
          "acousticPanel",
          "rgbLightBar",
          "streamingMic",
          "consoleDock",
          "recordPlayer",
          "yogaMat",
          "babyPlayMat",
        ].includes(f.key);
      if (skipShadowCast) {
        group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = false;
        });
      } else if (!this.softwareRendering && group.userData.heroAsset) {
        group.traverse((o) => {
          if (o instanceof THREE.Mesh && !o.userData.isOverlay) o.castShadow = true;
        });
      }
      this.addContactShadow(group, f);
      this.root.add(group);
      this.furniture.set(f.id, group);
      // Register fast O(1) bounding-box picking proxy (avoids traversing 350k+ GLB triangles on click/walk)
      const elev = furnitureElevation(f, plan, rooms.regions) / 1000;
      const proxy = new THREE.Mesh(this.pickGeo, this.pickMat);
      proxy.scale.set(
        Math.max(0.08, f.w / 1000),
        Math.max(0.05, f.h / 1000),
        Math.max(0.08, f.d / 1000),
      );
      proxy.position.set(f.x / 1000, elev + Math.max(0.05, f.h / 1000) / 2, f.y / 1000);
      proxy.rotation.y = (-f.rot * Math.PI) / 180;
      proxy.userData.fid = f.id;
      proxy.userData.collection = "furniture";
      this.pickLayer.add(proxy);
      if (
        ["curtain", "sheer", "wallArt", "wallArt3", "wallPanel", "cabWall", "hood", "mirrorCabinet", "towelWarmer"].includes(f.key) ||
        ["curtain", "wallArt", "wallPanel", "mirrorCabinet", "towelWarmer"].includes(f.type)
      ) {
        this.wallMountedGroups.push({ group, x: f.x / 1000, z: f.y / 1000 });
      }
      // Only add synthetic open doors/drawers for static GLB hero assets;
      // procedural furniture builders (Ov / openStandaloneOverlay) already build their own front-opening doors.
      const prevFurnOpen = this.prevOpenStates.get(`f:${f.id}`);
      nextOpenStates.set(`f:${f.id}`, Boolean(f.opt?.open));
      if (f.opt?.open && group.userData.heroAsset) {
        this.openFrontPanels(
          group,
          f,
          shouldAnimateSwings && prevFurnOpen === false,
        );
      }
    }
    this.prevOpenStates = nextOpenStates;
    this.drawActionEnvelopes(plan);
    this.rebuildInteractionMarkers(plan);
    if (this.softwareRendering) this.applyFallbackMaterials(this.root);
    if (this.realism) this.alignLightingToWindows(plan, geo);
    this.realism?.setRoomBounds(geo.bounds);
    this.realism?.tuneMaterials(this.root);
    this.applyLightingMood();
    this.updateWallCutaway();
    if (this.photoTracer) {
      this.photoReady = false;
      if (this.scene.userData.realismBackground) {
        this.scene.environment = this.scene.userData.realismBackground;
      } else if (!this.photoEnvironmentTarget) {
        const generator = new THREE.PMREMGenerator(this.renderer);
        this.photoEnvironmentTarget = generator.fromEquirectangular(
          this.scene.background as THREE.Texture,
        );
        this.scene.environment = this.photoEnvironmentTarget.texture;
        generator.dispose();
      }
      try {
        this.photoTracer.setScene(this.scene, this.camera);
        this.photoReady = true;
        this.photoMatrix.copy(this.camera.matrixWorld);
      } catch (error) {
        console.error("Path tracing initialization failed", (error as Error).stack);
        this.photoTracer = undefined;
        this.report("路径追踪初始化失败，已回退实时渲染");
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (prevHighlightId) {
      this.highlight(prevHighlightId, prevHighlightCol);
    }
    this.invalidate();
    this.resize();
    void heroTask.then(() => {
      if (generation === this.generation && this.plan) {
        this.enqueuePendingHeroSwaps(generation);
      }
    });
  }

  private enqueuePendingHeroSwaps(generation: number) {
    if (!this.plan || generation !== this.generation) return;
    const stylized = ["diorama", "colorplan"].includes(this.plan.look?.style);
    if (stylized) return;
    const queued = new Set(this.heroSwapQueue);
    for (const f of this.plan.furniture) {
      const existing = this.furniture.get(f.id);
      if (!existing || existing.userData.heroAsset || queued.has(f.id)) continue;
      this.heroSwapQueue.push(f.id);
      queued.add(f.id);
    }
    if (this.heroSwapQueue.length && !this.heroSwapRaf) {
      const drain = () => {
        this.heroSwapRaf = 0;
        if (generation !== this.generation || !this.plan || !this.lastRooms) return;
        let swapped = 0;
        // Budget at most 2 Hero GLB mounts per animation frame to prevent main-thread spikes!
        while (this.heroSwapQueue.length && swapped < 2) {
          const fid = this.heroSwapQueue.shift()!;
          if (this.trySwapFurnitureToHero(fid)) swapped++;
        }
        if (swapped > 0) {
          this.applyLightingMood();
          this.updateWallCutaway();
          this.renderer.shadowMap.needsUpdate = true;
          this.invalidate();
        }
        if (this.heroSwapQueue.length) {
          this.heroSwapRaf = requestAnimationFrame(drain);
        }
      };
      this.heroSwapRaf = requestAnimationFrame(drain);
    }
  }

  private trySwapFurnitureToHero(fid: string): boolean {
    if (!this.plan || !this.lastRooms) return false;
    const f = this.plan.furniture.find((item) => item.id === fid);
    const oldGroup = this.furniture.get(fid);
    if (!f || !oldGroup || oldGroup.userData.heroAsset) return false;
    const heroGroup = heroAssetFor(f, (material) => this.transientMaterials.push(material));
    if (!heroGroup) return false;

    heroGroup.position.copy(oldGroup.position);
    heroGroup.rotation.copy(oldGroup.rotation);
    const skipHeroShadow =
      f.placement === "surface" ||
      (f.w < 550 && f.d < 550 && f.h < 650) ||
      ["rug", "roundRug", "doormat", "curtain", "sheer", "wallArt", "wallArt3", "wallPanel", "chandelier", "pendant", "ceilingLamp", "deskLamp", "plant", "bigPlant", "smallPlant"].includes(f.key);
    heroGroup.traverse((o) => {
      o.userData.fid = f.id;
      o.userData.collection = "furniture";
      if (!this.softwareRendering && !skipHeroShadow && o instanceof THREE.Mesh && !o.userData.isOverlay) {
        o.castShadow = true;
      }
    });
    this.addContactShadow(heroGroup, f);
    if (this.softwareRendering) this.applyFallbackMaterials(heroGroup);
    this.realism?.tuneMaterials(heroGroup);
    if (f.opt?.open) {
      this.openFrontPanels(heroGroup, f, false);
    }

    this.root.remove(oldGroup);
    oldGroup.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.geometry.userData.shared) o.geometry.dispose();
    });
    this.root.add(heroGroup);
    this.furniture.set(f.id, heroGroup);
    for (const wm of this.wallMountedGroups) {
      if (wm.group === oldGroup) wm.group = heroGroup;
    }
    if (this.highlightedId === f.id && this.highlightedCollection !== "walls") {
      this.highlight(f.id, "furniture");
    }
    return true;
  }

  private drawActionEnvelopes(plan: Plan) {
    for (const child of [...this.envelopeLayer.children]) {
      this.envelopeLayer.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    }
    const blocked = new Set(
      checkScene(plan)
        .issues.filter((issue) =>
          ["OPENABLE_FRONT_BLOCKED", "DOOR_CABINET_CONFLICT"].includes(
            issue.code,
          ),
        )
        .flatMap((issue) => issue.objectIds),
    );
    for (const f of plan.furniture) {
      if (f.opt?.open !== true && f.id !== this.highlightedId) continue;
      const envelope = openEnvelope(f);
      if (!envelope) continue;
      const shape = new THREE.Shape();
      envelope.polygon.forEach((point, index) => {
        if (index === 0) shape.moveTo(point.x / 1000, -point.y / 1000);
        else shape.lineTo(point.x / 1000, -point.y / 1000);
      });
      shape.closePath();
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI / 2);
      const warn = blocked.has(f.id);
      const color = warn ? "#d97945" : "#2c9a8e";
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: warn ? 0.22 : 0.14,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mesh.position.y = 0.005;
      mesh.renderOrder = 1;
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: warn ? 0.95 : 0.75,
          depthWrite: false,
        }),
      );
      edges.position.y = 0.006;
      this.envelopeLayer.add(mesh, edges);
    }
  }
  setLabelsVisible(on: boolean) {
    this.labelsVisible = on;
    const ovHide = Boolean((window as any).__actiscapeXauOverlay?.isEnabled?.() || (window as any).__actiscapeSafetyOverlayActive);
    for (const label of this.roomLabels) label.visible = !ovHide && !this.groundFloorHidden && !this.walking && this.cameraPreset !== "eyelevel" && on;
    this.invalidate();
  }
  private roomSprite(text: string) {
    const padX = 32;
    const pillH = 80;
    const fontSpec = '600 34px "ActiScapeSans","Noto Sans SC","PingFang SC",sans-serif';
    const measureCanvas = document.createElement("canvas");
    const mctx = measureCanvas.getContext("2d")!;
    mctx.font = fontSpec;
    const textW = Math.min(600, Math.ceil(mctx.measureText(text).width));
    const pillW = Math.max(188, textW + padX * 2);
    const canvas = document.createElement("canvas");
    canvas.width = pillW + 24;
    canvas.height = pillH + 24;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.shadowColor = "rgba(24, 24, 27, 0.12)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = "rgba(250, 249, 245, 0.95)";
    ctx.beginPath();
    ctx.roundRect(12, 12, pillW, pillH, 16);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(140, 90, 60, 0.34)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = "#18181b";
    ctx.font = fontSpec;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1, pillW - padX * 1.3);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.transientTextures.push(texture);
    const aspect = canvas.width / canvas.height;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sprite.scale.set(0.32 * aspect, 0.32, 1);
    sprite.userData.screenPixelHeight = 25;
    sprite.userData.spriteAspect = aspect;
    sprite.userData.minWorldHeight = 0.16;
    sprite.userData.maxWorldHeight = 0.62;
    sprite.userData.isRoomLabel = true;
    sprite.renderOrder = 20;
    return sprite;
  }
  private sampleHeroCabinetMaterial(group: THREE.Group, fallbackHex: string) {
    // Derive clean dominant wood hue instead of cloning UV-packed GLB atlases (which stretch on planar door boxes)
    const heroId = String(group.userData.heroAsset || "");
    let sampledHex = fallbackHex;
    if (heroId === "cabinet-01") {
      sampledHex = "#4f3728";
    } else if (heroId === "chinese-cabinet-01") {
      sampledHex = "#5d3523";
    } else if (heroId === "modern-tv-cabinet-01" || heroId === "modern-bookshelf-01" || heroId === "modern-nightstand-01") {
      sampledHex = "#c7a379";
    } else {
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || obj.userData.isOverlay) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          if (m.transparent || m.metalness > 0.65) continue;
          const lum = m.color.r * 0.2126 + m.color.g * 0.7152 + m.color.b * 0.0722;
          if (lum < 0.14 || lum > 0.92) continue;
          sampledHex = `#${m.color.getHexString()}`;
        }
      });
    }
    return this.material({
      map: woodGrainTexture(sampledHex),
      color: "#ffffff",
      normalMap: this.realism ? this.imageTexture("wood_floor_nor_gl_1k.jpg") : undefined,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.52,
      metalness: 0.04,
    });
  }
  private openFrontPanels(group: THREE.Group, f: Furniture, animate = false) {
    const spec = openableSpec(f);
    if (!spec) return;
    const w = f.w / 1000,
      h = f.h / 1000,
      d = f.d / 1000;
    const material = this.sampleHeroCabinetMaterial(group, f.color || "#6f533c");
    const handleMat = this.material({
      color: "#b89a66",
      roughness: 0.26,
      metalness: 0.85,
    });
    if (spec.mode === "drawer") {
      const drawer = new THREE.Group();
      const travel = Math.min(0.35, d * 0.6);
      drawer.position.set(0, h * 0.28, d / 2 + travel / 2);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, h * 0.28, d * 0.58),
        material,
      );
      box.castShadow = true;
      box.userData.fid = f.id;
      box.userData.collection = "furniture";
      drawer.add(box);
      group.add(drawer);
      return;
    }
    const count = w > 1.15 ? 2 : 1;
    const panelW = (w / count) * 0.94,
      panelH = h * 0.78,
      baseY = Math.min(0.11, h * 0.16);
    // Dark recessed cabinet cavity backdrop + interior horizontal wooden shelf so open hero cabinets feel structural
    const cavityMat = this.material({ color: "#1f1915", roughness: 0.94 });
    const cavity = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.92, panelH),
      cavityMat,
    );
    cavity.position.set(0, baseY + panelH / 2, d / 2 + 0.004);
    cavity.userData.fid = f.id;
    cavity.userData.collection = "furniture";
    group.add(cavity);

    const shelfMat = this.material({
      map: woodGrainTexture("#5c4330"),
      color: "#c8bca8",
      roughness: 0.64,
    });
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, 0.018, 0.022),
      shelfMat,
    );
    shelf.position.set(0, baseY + panelH * 0.5, d / 2 + 0.008);
    shelf.userData.fid = f.id;
    shelf.userData.collection = "furniture";
    group.add(shelf);

    for (let i = 0; i < count; i++) {
      const left = i === 0;
      const pivot = new THREE.Group();
      pivot.position.set(
        left ? -w / 2 + 0.02 : w / 2 - 0.02,
        baseY + panelH / 2,
        d / 2 + 0.012,
      );
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(panelW, panelH, 0.018),
        material,
      );
      panel.position.x = (left ? 1 : -1) * (panelW / 2);
      panel.castShadow = true;
      panel.receiveShadow = true;
      panel.userData.fid = f.id;
      panel.userData.collection = "furniture";
      pivot.add(panel);

      // Subtle brushed brass linear pull on the outer edge of each door leaf
      const pull = new THREE.Mesh(
        new THREE.BoxGeometry(0.01, Math.min(0.16, panelH * 0.36), 0.016),
        handleMat,
      );
      pull.position.set((left ? 1 : -1) * (panelW - 0.045), 0.02, 0.014);
      pull.castShadow = true;
      pull.userData.fid = f.id;
      pull.userData.collection = "furniture";
      pivot.add(pull);

      if (spec.mode === "slide") {
        pivot.position.x += (left ? -1 : 1) * w * 0.32;
      } else {
        // Right-hand Y rotation: left hinge rotates -angle to swing +X panel forward toward +Z; right hinge rotates +angle.
        const targetY = (left ? -1 : 1) * (Math.PI * 0.42);
        if (animate) {
          pivot.rotation.y = 0;
          this.activeSwingAnims.push({
            pivot,
            fromY: 0,
            toY: targetY,
            start: performance.now(),
            duration: 240,
          });
        } else {
          pivot.rotation.y = targetY;
        }
      }
      group.add(pivot);
    }
  }
  private markerSprite() {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 96, 96);
    ctx.fillStyle = "#b8613c";
    ctx.beginPath();
    ctx.arc(48, 48, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fffdf8";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#fffdf8";
    ctx.font = '700 42px "Avenir Next",sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("E", 48, 51);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.transientTextures.push(texture);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sprite.scale.set(0.2, 0.2, 1);
    sprite.renderOrder = 30;
    return sprite;
  }
  private rebuildInteractionMarkers(plan: Plan) {
    this.interactionLayer.clear();
    for (const f of plan.furniture) {
      if (!toggleActionCommand(plan, "furniture", f.id)) continue;
      const marker = this.markerSprite();
      marker.position.set(f.x / 1000, (f.z || 0) / 1000 + f.h / 1000 + 0.3, f.y / 1000);
      this.interactionLayer.add(marker);
    }
    // Doors/windows are togglable too; place their E marker on the wall line.
    const geo = wallGeometry(plan);
    for (const opening of plan.openings) {
      if (!toggleActionCommand(plan, "openings", opening.id)) continue;
      const wall = geo.active.find(
        (g) =>
          g.w.id === opening.wall ||
          g.ops.some((o: any) => o.o.id === opening.id),
      );
      if (!wall) continue;
      const marker = this.markerSprite();
      marker.position.set(
        (wall.a.x + wall.u.x * opening.pos) / 1000,
        opening.sill > 0 ? 1.75 : 1.55,
        (wall.a.y + wall.u.y * opening.pos) / 1000,
      );
      this.interactionLayer.add(marker);
    }
  }
  private walkObjectAtCenter() {
    if (!this.plan) return undefined;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hit = this.pickHit(ray, 2.8);
    if (!hit) return undefined;
    const collection = (hit.object.userData.collection ||
      (hit.object.userData.fid ? "furniture" : "openings")) as
      | "openings"
      | "furniture";
    const id =
      hit.object.userData.fid ||
      hit.object.userData.objectId ||
      hit.object.userData.wallId;
    if (!toggleActionCommand(this.plan, collection, id)) return undefined;
    let label = "交互";
    if (collection === "furniture") {
      const f = this.plan.furniture.find((item) => item.id === id);
      if (!f) return undefined;
      const openable = !!openableSpec(f);
      const stateLabel = openable
        ? f.opt?.open
          ? "关闭"
          : "打开"
        : f.opt?.on === false
          ? "开启"
          : "关闭";
      label = `${f.name} · ${stateLabel}`;
    } else {
      const opening = this.plan.openings.find((item) => item.id === id);
      if (!opening) return undefined;
      const kindLabel = ["door", "double", "unequal"].includes(opening.type)
        ? "房门"
        : opening.type === "sliding"
          ? "推拉门"
          : "门窗";
      label = `${kindLabel} · ${opening.open ? "关闭" : "打开"}`;
    }
    return { hit, label };
  }
  private checkWalkInteraction() {
    // Clean immersive walkthrough: hide floating E badges to prevent wall-penetration clutter.
    this.interactionLayer.visible = false;
    const found = this.walkObjectAtCenter();
    if (!found) {
      this.clearWalkInteraction();
      return;
    }
    if (found.label !== this.lastInteraction) {
      this.lastInteraction = found.label;
      this.onInteractionChange?.({ label: found.label });
    }
    if (!this.walkHighlight) {
      this.walkHighlight = new THREE.BoxHelper(found.hit.object, 0xb8613c);
      this.walkHighlight.material.depthTest = false;
      this.walkHighlight.renderOrder = 40;
      this.scene.add(this.walkHighlight);
    }
  }
  walkTo(x: number, y: number) {
    if (!this.walking) return;
    this.camera.position.set(x / 1000, 1.65, y / 1000);
    this.checkWalkInteraction();
    this.invalidate();
  }
  private clearWalkInteraction() {
    if (this.walkHighlight) {
      this.scene.remove(this.walkHighlight);
      this.walkHighlight.geometry.dispose();
      (this.walkHighlight.material as THREE.Material).dispose();
      this.walkHighlight = undefined;
    }
    if (this.lastInteraction) {
      this.lastInteraction = "";
      this.onInteractionChange?.(undefined);
    }
  }
  public flyCameraTo(
    toPos: THREE.Vector3,
    toTarget: THREE.Vector3,
    duration = 360,
  ) {
    if (this.walking || new URLSearchParams(location.search).has("debug")) {
      this.cameraTween = undefined;
      this.camera.position.copy(toPos);
      this.controls.target.copy(toTarget);
      this.controls.update();
      this.invalidate();
      return;
    }
    this.cameraTween = {
      start: performance.now(),
      duration,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
    };
    this.invalidate();
  }
  focusRoom(room: { x: number; y: number }) {
    const x = room.x / 1000,
      z = room.y / 1000;
    this.flyCameraTo(
      new THREE.Vector3(x + 3.6, 3.2, z + 4.2),
      new THREE.Vector3(x, 0.8, z),
      380,
    );
  }
  focusFurniture(id: string) {
    const f = this.plan?.furniture.find((item) => item.id === id);
    const group = this.furniture.get(id);
    if (!f || !group) return;
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.z, 1.2);
    // Stand in front of the object (rot 0 faces south) instead of possibly
    // ending up behind its back panel or inside a wall.
    const radians = (f.rot * Math.PI) / 180;
    const front = new THREE.Vector3(Math.sin(radians), 0, Math.cos(radians));
    const toPos = center
      .clone()
      .add(front.multiplyScalar(Math.max(2.2, r * 1.4)))
      .add(new THREE.Vector3(0, Math.max(1.5, r * 0.9), 0));
    const toTarget = center.clone().add(new THREE.Vector3(0, 0.25, 0));
    this.flyCameraTo(toPos, toTarget, 340);
  }
  public computeFramedBirdseyePose(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const geo = this.plan ? wallGeometry(this.plan) : undefined;
    const wallH = Math.max(2.4, (this.plan?.height || 2800) / 1000);
    let spanX: number;
    let spanZ: number;
    let center: THREE.Vector3;
    if (geo && geo.active.length > 0 && geo.bounds.w > 100 && geo.bounds.h > 100) {
      spanX = geo.bounds.w / 1000;
      spanZ = geo.bounds.h / 1000;
      center = new THREE.Vector3(
        (geo.bounds.x + geo.bounds.w / 2) / 1000,
        Math.min(1.02, wallH * 0.36),
        (geo.bounds.y + geo.bounds.h / 2) / 1000,
      );
    } else {
      const b = new THREE.Box3().setFromObject(this.root);
      const size = b.getSize(new THREE.Vector3());
      spanX = Math.max(3.2, size.x);
      spanZ = Math.max(3.2, size.z);
      center = b.getCenter(new THREE.Vector3());
    }
    const aspect = this.camera.aspect > 0.2 ? this.camera.aspect : 1.6;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanV = Math.tan(vFovRad * 0.5);
    const tanH = tanV * aspect;
    // Sculptural 33-deg architectural isometric elevation so interiors fill ~68-74% of viewport
    const viewDir = new THREE.Vector3(0.76, 0.65, 0.76).normalize();
    const camRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), viewDir).normalize();
    const camUp = new THREE.Vector3().crossVectors(viewDir, camRight).normalize();
    const hx = (spanX + 0.55) * 0.5;
    const hy = wallH * 0.52;
    const hz = (spanZ + 0.55) * 0.5;
    const projHalfW = Math.abs(camRight.x) * hx + Math.abs(camRight.y) * hy + Math.abs(camRight.z) * hz;
    const projHalfH = Math.abs(camUp.x) * hx + Math.abs(camUp.y) * hy + Math.abs(camUp.z) * hz;
    const distV = projHalfH / (tanV * 0.78);
    const distH = projHalfW / (tanH * 0.72);
    const dist = Math.max(distV, distH, 4.4);
    return {
      pos: center.clone().addScaledVector(viewDir, dist),
      target: center,
    };
  }
  setCameraPreset(preset: "birdseye" | "eyelevel") {
    if (!this.plan) return;
    this.cameraPreset = preset;
    for (const label of this.roomLabels) {
      label.visible = !this.walking && preset !== "eyelevel" && this.labelsVisible;
    }
    this.controls.maxPolarAngle = preset === "eyelevel" ? Math.PI * 0.62 : Math.PI * 0.49;
    this.updateWallCutaway();
    if (preset === "birdseye") {
      const { pos, target } = this.computeFramedBirdseyePose();
      this.flyCameraTo(pos, target, 400);
      return;
    }
    const rooms = this.plan.rooms || [];
    const furns = this.plan.furniture || [];
    const focusedFurn = this.highlightedId
      ? furns.find((f) => f.id === this.highlightedId)
      : undefined;
    const roomBounds = (pts: Array<{ x: number; y: number }>) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const pt of pts) {
        const px = pt.x / 1000;
        const pz = pt.y / 1000;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      return { minX, maxX, minZ, maxZ, area: Math.max(0, maxX - minX) * Math.max(0, maxZ - minZ) };
    };
    let chosen: { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
    if (focusedFurn && rooms.length) {
      const fx = focusedFurn.x / 1000;
      const fz = focusedFurn.y / 1000;
      for (const rm of rooms) {
        if (!rm.pts?.length) continue;
        const rb = roomBounds(rm.pts);
        if (fx >= rb.minX - 0.2 && fx <= rb.maxX + 0.2 && fz >= rb.minZ - 0.2 && fz <= rb.maxZ + 0.2) {
          chosen = rb;
          break;
        }
      }
    }
    if (!chosen && rooms.length) {
      let bestScore = -1;
      for (const rm of rooms) {
        if (!rm.pts?.length) continue;
        const rb = roomBounds(rm.pts);
        const insideCount = furns.filter(
          (f) => f.x / 1000 >= rb.minX && f.x / 1000 <= rb.maxX && f.y / 1000 >= rb.minZ && f.y / 1000 <= rb.maxZ,
        ).length;
        const score = insideCount * 10 + rb.area;
        if (score > bestScore) {
          bestScore = score;
          chosen = rb;
        }
      }
    }
    if (!chosen) {
      const b = new THREE.Box3().setFromObject(this.root);
      chosen = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
    }
    const spanX = Math.max(1.8, chosen.maxX - chosen.minX);
    const spanZ = Math.max(1.8, chosen.maxZ - chosen.minZ);
    const cx = (chosen.minX + chosen.maxX) / 2;
    const cz = (chosen.minZ + chosen.maxZ) / 2;
    const anchorPriority = ["gamingDesk", "sofa", "lSofa", "bed18", "bed15", "bed20", "treadmill", "tvCabinet", "diningTable", "desk"];
    const inRoomFurn = furns.filter(
      (f) => f.x / 1000 >= chosen!.minX - 0.1 && f.x / 1000 <= chosen!.maxX + 0.1 && f.y / 1000 >= chosen!.minZ - 0.1 && f.y / 1000 <= chosen!.maxZ + 0.1,
    );
    const heroAnchor =
      focusedFurn ||
      inRoomFurn
        .slice()
        .sort((a, b) => {
          const ia = anchorPriority.indexOf(a.key);
          const ib = anchorPriority.indexOf(b.key);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        })[0];
    const tx = heroAnchor ? heroAnchor.x / 1000 : cx;
    const tz = heroAnchor ? heroAnchor.y / 1000 : cz;
    const padX = Math.min(0.62, spanX * 0.22);
    const padZ = Math.min(0.62, spanZ * 0.22);
    const candidates = [
      { x: chosen.maxX - padX, z: chosen.maxZ - padZ },
      { x: chosen.minX + padX, z: chosen.maxZ - padZ },
      { x: chosen.maxX - padX, z: chosen.minZ + padZ },
      { x: chosen.minX + padX, z: chosen.minZ + padZ },
    ];
    const tallObstacles = inRoomFurn.filter(
      (f) => f.h >= 1150 && !["curtain", "sheer", "rug", "roundRug", "wallArt", "wallPegboard", "acousticPanel", "wallClock", "mirror"].includes(f.key),
    );
    const aimX = tx * 0.55 + cx * 0.45;
    const aimZ = tz * 0.55 + cz * 0.45;
    let bestCorner = candidates[0];
    let bestCornerScore = -Infinity;
    for (const c of candidates) {
      const distAnchor = Math.hypot(c.x - tx, c.z - tz);
      const segDx = aimX - c.x;
      const segDz = aimZ - c.z;
      const segLenSq = Math.max(0.01, segDx * segDx + segDz * segDz);
      let obsPenalty = 0;
      for (const ob of tallObstacles) {
        const ox = ob.x / 1000;
        const oz = ob.y / 1000;
        const obRad = Math.max(ob.w, ob.d) / 2000 + 0.38;
        const dObs = Math.hypot(c.x - ox, c.z - oz);
        if (dObs < obRad + 0.55) obsPenalty += (obRad + 0.55 - dObs) * 12;
        // Penalize any tall locker/wardrobe blocking the ray from eye corner to room target
        const proj = Math.max(0, Math.min(1, ((ox - c.x) * segDx + (oz - c.z) * segDz) / segLenSq));
        const px = c.x + segDx * proj;
        const pz = c.z + segDz * proj;
        const dRay = Math.hypot(ox - px, oz - pz);
        if (proj > 0.02 && proj < 0.85 && dRay < obRad) {
          obsPenalty += (obRad - dRay) * 20;
        }
      }
      const sc = distAnchor - obsPenalty;
      if (sc > bestCornerScore) {
        bestCornerScore = sc;
        bestCorner = c;
      }
    }
    const eyePos = new THREE.Vector3(bestCorner.x, 1.52, bestCorner.z);
    const targetPos = new THREE.Vector3(aimX, 1.08, aimZ);
    this.flyCameraTo(eyePos, targetPos, 420);
  }
  frame() {
    if (!this.plan) return;
    this.cameraPreset = "birdseye";
    this.controls.maxPolarAngle = Math.PI * 0.49;
    const { pos, target } = this.computeFramedBirdseyePose();
    this.camera.position.copy(pos);
    this.controls.target.copy(target);
    const prevDamp = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = prevDamp;
    this.updateWallCutaway();
    this.invalidate();
  }
  setGizmoMode(mode: "translate" | "rotate" | "elevate") {
    this.gizmoMode = mode;
    if (this.highlightedId) {
      this.highlight(this.highlightedId, this.highlightedCollection);
    }
  }
  highlight(id?: string, collection: string = "furniture") {
    this.clearSelection();
    this.highlightedId = id;
    this.highlightedCollection = id ? collection : undefined;
    if (id && collection === "walls" && this.wallGroups.has(id)) {
      this.selected = new THREE.BoxHelper(this.wallGroups.get(id)!, 0x18181b);
      this.scene.add(this.selected);
    } else if (id && this.furniture.has(id)) {
      const grp = this.furniture.get(id)!;
      this.selected = new THREE.BoxHelper(grp, 0x18181b);
      this.scene.add(this.selected);
      if (!this.walking) {
        const f = this.plan?.furniture.find((x) => x.id === id);
        if (this.gizmoMode === "rotate") {
          this.gizmo.setMode("rotate");
          this.gizmo.showX = false;
          this.gizmo.showZ = false;
          this.gizmo.showY = true;
        } else if (this.gizmoMode === "elevate") {
          this.gizmo.setMode("translate");
          this.gizmo.showX = false;
          this.gizmo.showZ = false;
          this.gizmo.showY = true;
        } else {
          this.gizmo.setMode("translate");
          this.gizmo.showX = true;
          this.gizmo.showZ = true;
          this.gizmo.showY = Boolean(
            f && (f.placement === "wall" || f.placement === "surface" || (f.z || 0) > 20),
          );
        }
        this.gizmo.attach(grp);
        this.gizmo.visible = true;
        this.gizmo.enabled = true;
        this.scene.add(this.gizmo);
      }
    }
    if (this.plan) this.drawActionEnvelopes(this.plan);
    this.invalidate();
  }
  clearSelection() {
    this.highlightedId = undefined;
    this.highlightedCollection = undefined;
    if (this.gizmo) {
      this.gizmo.detach();
      this.gizmo.visible = false;
      this.gizmo.enabled = false;
      this.scene.remove(this.gizmo);
    }
    if (this.selected) {
      this.scene.remove(this.selected);
      this.selected.geometry.dispose();
      (this.selected.material as THREE.Material).dispose();
      this.selected = undefined;
    }
    this.invalidate();
  }
  rayAt(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect(),
      ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        (-(e.clientY - r.top) / r.height) * 2 + 1,
      ),
      this.camera,
    );
    return ray;
  }
  toggleAt(e: { clientX: number; clientY: number }) {
    const hit = this.pickHit(this.rayAt(e));
    if (!hit) return false;
    const collection = (
      hit.object.userData.collection ||
      (hit.object.userData.fid ? "furniture" : "openings")
    ) as "openings" | "furniture";
    const id = hit.object.userData.fid || hit.object.userData.objectId;
    return this.toggleInteractive(id, collection);
  }
  toggleInteractive(
    id: string,
    collection: "openings" | "furniture",
  ): boolean {
    if (!this.plan) return false;
    const command = toggleActionCommand(this.plan, collection, id);
    if (!command) return false;
    void this.commit(
      [command],
      collection === "openings" ? "开关门扇" : "开关柜门/抽屉/电器",
    );
    if (this.walking) {
      const entity =
        collection === "furniture"
          ? this.plan.furniture.find((f) => f.id === id)
          : this.plan.openings.find((o) => o.id === id);
      if (entity) {
        const before =
          collection === "furniture"
            ? Boolean((entity as Furniture).opt?.open)
            : Boolean((entity as any).open);
        this.onInteractionNotice?.(
          `${entity.name || (collection === "openings" ? "门" : "家具")}已${before ? "关闭" : "打开"}`,
        );
      }
    }
    return true;
  }
  preview(f: Furniture) {
    const g = this.furniture.get(f.id);
    if (g) {
      g.position.x = f.x / 1000;
      g.position.y = (f.z || 0) / 1000;
      g.position.z = f.y / 1000;
      g.rotation.y = (-f.rot * Math.PI) / 180;
      const proxy = this.pickLayer.children.find((p) => p.userData.fid === f.id);
      if (proxy) {
        proxy.position.x = f.x / 1000;
        proxy.position.y = (f.z || 0) / 1000 + f.h / 2000;
        proxy.position.z = f.y / 1000;
        proxy.rotation.y = (-f.rot * Math.PI) / 180;
      }
      this.selected?.update();
      this.renderer.shadowMap.needsUpdate = true;
      this.invalidate();
    }
  }
  setWalking(on: boolean) {
    if (on === this.walking) return;
    if (on && this.autoOrbit) this.setAutoOrbit(false);
    this.walking = on;
    if (on && this.gizmo) {
      this.gizmo.detach();
      this.gizmo.visible = false;
      this.gizmo.enabled = false;
    } else if (!on && this.highlightedId) {
      this.highlight(this.highlightedId, this.highlightedCollection);
    }
    this.invalidate();
    this.renderer.shadowMap.needsUpdate = true;
    this.controls.enabled = !on;
    this.keys.clear();
    this.interactionLayer.visible = false;
    for (const label of this.roomLabels)
      label.visible = !on && this.labelsVisible;
    // Layout clearance envelopes are an editing aid, not part of the room.
    // Showing them in walkthrough makes an open cabinet look like a green mat.
    this.envelopeLayer.visible = !on;
    this.walkCeiling.visible = on;
    this.updateWallCutaway();
    this.clearWalkInteraction();
    if (on) {
      this.orbitSave = {
        position: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
      const room = this.plan?.rooms[0];
      const origin = { x: room?.x || 0, y: room?.y || 0 };
      this.camera.position.set(origin.x / 1000, 1.65, origin.y / 1000);
      const anchor = this.plan?.furniture.find((f) =>
        ["sofa", "bed", "diningTable", "desk"].includes(f.type),
      ) || this.plan?.furniture[0];
      this.yaw = anchor
        ? Math.atan2(-(anchor.x - origin.x), -(anchor.y - origin.y))
        : 0;
      this.pitch = -0.08;
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      this.report("漫游中：WASD 移动，左右方向键转向，拖动视图环顾，Esc 退出");
    } else if (this.orbitSave) {
      this.camera.fov = 45;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.orbitSave.position);
      this.controls.target.copy(this.orbitSave.target);
      this.controls.update();
      this.report("已退出漫游");
    }
    this.host.classList.toggle("walking", on);
    this.onWalkChange?.(on);
    if (!on) this.clearWalkInteraction();
  }
  walk(dt: number) {
    const turn =
      (Number(this.keys.has("ArrowLeft")) -
        Number(this.keys.has("ArrowRight"))) *
      dt *
      1.5;
    this.yaw += turn;
    const forward =
        Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) -
        Number(this.keys.has("KeyS") || this.keys.has("ArrowDown")),
      side = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
    const next = this.camera.position.clone();
    next.x +=
      (side * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) * dt * 1.7;
    next.z +=
      (-side * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * dt * 1.7;
    const p = { x: next.x * 1000, y: next.z * 1000 };
    let blocked = false,
      floor = 0;
    if (this.plan) {
      const geo = wallGeometry(this.plan);
      for (const g of geo.active) {
        const hit = projectToWall(p, g.a, g.b);
        if (
          hit.t >= 0 &&
          hit.t <= 1 &&
          hit.d < g.ht + 160 &&
          !this.plan.openings.some(
            (o) =>
              o.wall === g.w.id &&
              o.sill === 0 &&
              (o.type === "hole" || o.open) &&
              Math.abs(hit.along - o.pos) < o.width / 2 - 160,
          )
        )
          blocked = true;
      }
      for (const f of this.plan.furniture)
        if (f.opt?.floor && pointInPolygon(p, footprint(f)))
          floor = Math.max(floor, (f.z || 0) + f.h);
    }
    if (!blocked) {
      this.camera.position.x = next.x;
      this.camera.position.z = next.z;
      this.camera.position.y = 1.65 + floor / 1000;
    }
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  public setGroundFloorVisible(visible: boolean): void {
    this.groundFloorHidden = !visible;
    this.root.visible = visible;
    this.envelopeLayer.visible = visible;
    this.pickLayer.visible = visible;
    for (const label of this.roomLabels) {
      label.visible = visible && !this.walking && this.cameraPreset !== "eyelevel";
    }
    this.invalidate();
  }

  private installCinemaApi(): void {
    const self = this;
    const computeSceneMetrics = () => {
      const box = new THREE.Box3().setFromObject(self.root);
      if (box.isEmpty()) {
        return { center: self.controls.target.clone(), radius: 6.5 };
      }
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      center.y = Math.max(0.6, size.y * 0.32);
      const radius = Math.max(4.8, Math.hypot(size.x, size.z) * 0.88 + size.y * 0.42);
      return { center, radius };
    };

    const setSpherical = (center: THREE.Vector3, azDeg: number, polarDeg: number, dist: number) => {
      const az = (azDeg * Math.PI) / 180;
      const pol = (Math.max(12, Math.min(82, polarDeg)) * Math.PI) / 180;
      const sinP = Math.sin(pol);
      self.controls.target.copy(center);
      self.camera.position.set(
        center.x + dist * sinP * Math.sin(az),
        center.y + dist * Math.cos(pol),
        center.z + dist * sinP * Math.cos(az),
      );
      self.camera.lookAt(center);
      self.controls.update();
      self.updateWallCutaway();
      self.invalidate();
    };

    let savedDpr: number | null = null;
    const renderCinemaFrameNow = (settled = false) => {
      if (typeof document !== "undefined" && document.body.classList.contains("cinema-clean")) {
        self.setLabelsVisible(false);
        setMultiFloorClean(true);
        self.scene.traverse((obj) => {
          if ((obj as any).isSprite && !obj.userData?.isEveningGlowHalo) {
            obj.visible = false;
          }
        });
      }
      if (settled) {
        self.renderSettledNow();
        return;
      }
      const stylized = ["diorama", "colorplan"].includes(self.plan?.look?.style);
      self.dirty = false;
      self.settled = false;
      self.updateAdaptiveSprites();
      if (!stylized && self.realism) {
        self.realism.renderInteractive();
      } else {
        self.ensureEnv();
      }
      self.renderer.render(self.scene, self.camera);
    };

    const setMultiFloorClean = (clean: boolean) => {
      const mfRoot = self.scene.getObjectByName("multi-floor-3d-root");
      if (mfRoot) {
        mfRoot.traverse((obj) => {
          if (obj.userData?.is2FRoomLabel || (obj as any).isSprite) {
            obj.visible = !clean;
          }
        });
      }
    };

    (window as any).__actiscapeCinema = {
      setCleanStage(on: boolean) {
        const clean = Boolean(on);
        if (typeof document !== "undefined") {
          document.body.classList.toggle("cinema-clean", clean);
        }
        self.setLabelsVisible(!clean);
        setMultiFloorClean(clean);
        window.dispatchEvent(new Event("resize"));
        self.invalidate();
      },
      setLabels(on: boolean) {
        self.setLabelsVisible(Boolean(on));
        setMultiFloorClean(!on);
      },
      setMood(mood: LightingMood) {
        self.setLightingMood(mood);
        renderCinemaFrameNow(false);
      },
      setCutaway(on: boolean) {
        self.cutawayEnabled = Boolean(on);
        self.updateWallCutaway();
        self.invalidate();
      },
      setInteriorMode(on: boolean, showCeil = true) {
        const active = Boolean(on);
        self.cutawayEnabled = !active;
        self.walkCeiling.visible = active && Boolean(showCeil);
        const mfRoot = self.scene.getObjectByName("multi-floor-3d-root");
        if (mfRoot) {
          mfRoot.traverse((obj) => {
            if (obj.userData?.is2FCeiling) obj.visible = active && Boolean(showCeil);
          });
        }
        self.updateWallCutaway();
        self.invalidate();
      },
      setForcePixelRatio(dpr: number | null) {
        if (dpr === null || dpr <= 0) {
          if (savedDpr !== null) {
            self.renderer.setPixelRatio(savedDpr);
            savedDpr = null;
            self.resize();
          }
          return;
        }
        if (savedDpr === null) savedDpr = self.renderer.getPixelRatio();
        self.qualityMode = "high";
        self.renderer.setPixelRatio(dpr);
        self.resize();
      },
      getMetrics() {
        const box = new THREE.Box3().setFromObject(self.root);
        const min = box.isEmpty() ? new THREE.Vector3() : box.min.clone();
        const max = box.isEmpty() ? new THREE.Vector3() : box.max.clone();
        const center = box.isEmpty() ? self.controls.target.clone() : box.getCenter(new THREE.Vector3());
        const size = box.isEmpty() ? new THREE.Vector3(6, 3, 6) : box.getSize(new THREE.Vector3());
        const radius = Math.max(4.8, Math.hypot(size.x, size.z) * 0.88 + size.y * 0.42);
        return {
          min: [min.x, min.y, min.z],
          max: [max.x, max.y, max.z],
          center: [center.x, center.y, center.z],
          size: [size.x, size.y, size.z],
          radius,
          fov: self.camera instanceof THREE.PerspectiveCamera ? self.camera.fov : 45,
        };
      },
      setCameraPose(
        pos: [number, number, number],
        target: [number, number, number],
        opts?: { fov?: number; cutaway?: boolean; walkCeiling?: boolean; settled?: boolean },
      ) {
        if (opts?.fov && self.camera instanceof THREE.PerspectiveCamera) {
          self.camera.fov = opts.fov;
          self.camera.updateProjectionMatrix();
        }
        if (opts?.cutaway !== undefined) self.cutawayEnabled = Boolean(opts.cutaway);
        if (opts?.walkCeiling !== undefined) self.walkCeiling.visible = Boolean(opts.walkCeiling);
        self.camera.position.set(pos[0], pos[1], pos[2]);
        self.controls.target.set(target[0], target[1], target[2]);
        self.camera.lookAt(target[0], target[1], target[2]);
        self.controls.update();
        self.updateWallCutaway();
        renderCinemaFrameNow(Boolean(opts?.settled));
      },
      setSphericalPose(
        azDeg: number,
        polarDeg: number,
        radiusScale = 1.0,
        opts?: { fov?: number; cutaway?: boolean; walkCeiling?: boolean; settled?: boolean; yOffset?: number },
      ) {
        if (opts?.fov && self.camera instanceof THREE.PerspectiveCamera) {
          self.camera.fov = opts.fov;
          self.camera.updateProjectionMatrix();
        }
        if (opts?.cutaway !== undefined) self.cutawayEnabled = Boolean(opts.cutaway);
        if (opts?.walkCeiling !== undefined) self.walkCeiling.visible = Boolean(opts.walkCeiling);
        const { center, radius } = computeSceneMetrics();
        if (opts?.yOffset) center.y += opts.yOffset;
        setSpherical(center, azDeg, polarDeg, radius * radiusScale);
        renderCinemaFrameNow(Boolean(opts?.settled));
      },
      getFurnitureRevealCount() {
        const fids = new Set<string>();
        self.scene.traverse((obj) => {
          const fid = obj.userData?.fid;
          if (typeof fid === "string" && fid.length > 0 && !obj.userData?.isOverlay) fids.add(fid);
        });
        return fids.size;
      },
      setFurnitureRevealCount(visibleCount: number) {
        const groups = new Map<string, THREE.Object3D[]>();
        self.scene.traverse((obj) => {
          const fid = obj.userData?.fid;
          if (typeof fid === "string" && fid.length > 0 && !obj.userData?.isOverlay) {
            let list = groups.get(fid);
            if (!list) { list = []; groups.set(fid, list); }
            list.push(obj);
          }
        });
        const keys = Array.from(groups.keys());
        for (let i = 0; i < keys.length; i++) {
          const vis = visibleCount < 0 ? true : i < visibleCount;
          for (const obj of groups.get(keys[i])!) obj.visible = vis;
        }
        renderCinemaFrameNow(false);
        return keys.length;
      },
      renderFrameNow(settled = false) {
        renderCinemaFrameNow(Boolean(settled));
      },
      snapOrbit(azDeg: number, polarDeg: number, radiusScale = 1.0) {
        const { center, radius } = computeSceneMetrics();
        setSpherical(center, azDeg, polarDeg, radius * radiusScale);
      },
      dollyOrbit(
        startAzDeg: number,
        endAzDeg: number,
        startPolarDeg: number,
        endPolarDeg: number,
        startScale = 1.0,
        endScale = 0.94,
        durationMs = 5500,
      ): Promise<void> {
        const { center, radius } = computeSceneMetrics();
        return new Promise((resolve) => {
          const t0 = performance.now();
          const step = (now: number) => {
            const u = Math.max(0, Math.min(1, (now - t0) / Math.max(120, durationMs)));
            const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
            const az = startAzDeg + (endAzDeg - startAzDeg) * e;
            const pol = startPolarDeg + (endPolarDeg - startPolarDeg) * e;
            const sc = startScale + (endScale - startScale) * e;
            setSpherical(center, az, pol, radius * sc);
            if (u < 1) {
              requestAnimationFrame(step);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(step);
        });
      },
    };
  }

}
