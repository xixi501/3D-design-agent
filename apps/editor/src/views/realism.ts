import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

/**
 * Dual-mode ArchViz realism pipeline tuned for smooth 60 FPS on ordinary laptops:
 * - Interactive mode (orbit / drag / walk): direct WebGL render with zero post-pass overhead,
 *   zero RectAreaLight LTC shaders, and zero transmission double-passes.
 * - Settled mode (after camera rests): single-frame HalfFloat composer with half-resolution GTAO
 *   + ACES OutputPass + SMAA, automatically bypassed on slow GPUs, then sleeps at 0% idle GPU.
 */
export type LightingMood = "day" | "evening" | "night_sleep";

const backdropCache: Partial<Record<LightingMood, THREE.CanvasTexture>> = {};

export function createStudioBackdropTexture(mood: LightingMood): THREE.CanvasTexture {
  if (backdropCache[mood]) return backdropCache[mood]!;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mood === "night_sleep") {
    grad.addColorStop(0.0, "#080c15");
    grad.addColorStop(0.42, "#0f1726");
    grad.addColorStop(0.64, "#161f30");
    grad.addColorStop(1.0, "#090d14");
  } else if (mood === "evening") {
    grad.addColorStop(0.0, "#121826");
    grad.addColorStop(0.46, "#1f273a");
    grad.addColorStop(0.62, "#2b2b3a");
    grad.addColorStop(1.0, "#141821");
  } else {
    grad.addColorStop(0.0, "#d7e0ea");
    grad.addColorStop(0.44, "#ebeff3");
    grad.addColorStop(0.60, "#f5f2eb");
    grad.addColorStop(1.0, "#d7d2c8");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  backdropCache[mood] = tex;
  return tex;
}

export class RealismPipeline {
  private composer?: EffectComposer;
  private settledComposer?: EffectComposer;
  private composerTarget?: THREE.WebGLRenderTarget;
  private gtao?: GTAOPass;
  private environmentTarget: THREE.WebGLRenderTarget;
  private alwaysUltra: boolean;
  private targetBlend = 0.58;
  private mood: LightingMood = "day";

  private lastW = 1;
  private lastH = 1;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    options: boolean | { alwaysUltra?: boolean; enableSettledAO?: boolean } = false,
    onChange: () => void = () => {},
  ) {
    const cfg =
      typeof options === "boolean"
        ? { alwaysUltra: options, enableSettledAO: options }
        : { alwaysUltra: Boolean(options.alwaysUltra), enableSettledAO: Boolean(options.enableSettledAO) };
    this.alwaysUltra = cfg.alwaysUltra;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment(renderer);
    this.environmentTarget = pmrem.fromScene(room, 0.04);
    scene.environment = this.environmentTarget.texture;
    room.dispose();
    pmrem.dispose();

    // Lazy GTAO: only allocate EffectComposer + GTAOPass when explicitly opted in (alwaysUltra or discrete-GPU AO mode)
    // so ordinary laptops have ZERO post-process VRAM, ZERO shader-compile stall on clicking 3D, and ZERO idle freeze!
    if (cfg.alwaysUltra || cfg.enableSettledAO) {
      this.ensureSettledComposer();
    }

    new RGBELoader().load(
      "/textures/kloofendal_48d_partly_cloudy_puresky_1k.hdr",
      (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        this.environmentTarget.dispose();
        const generator = new THREE.PMREMGenerator(renderer);
        this.environmentTarget = generator.fromEquirectangular(texture);
        scene.environment = this.environmentTarget.texture;
        scene.background = createStudioBackdropTexture(this.mood);
        scene.userData.realismBackground = texture;
        scene.backgroundIntensity = 1.0;
        scene.backgroundBlurriness = 0.0;
        texture.dispose();
        generator.dispose();
        onChange();
      },
      undefined,
      () => {
        scene.background = createStudioBackdropTexture(this.mood);
        onChange();
      },
    );
  }

  ensureSettledComposer() {
    if (this.settledComposer) return;
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composerTarget = rt;
    const composer = new EffectComposer(this.renderer, rt);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const ao = new GTAOPass(this.scene, this.camera, 1, 1);
    ao.updateGtaoMaterial({
      radius: 0.36,
      distanceExponent: 1.6,
      thickness: 0.72,
      distanceFallOff: 1.0,
      scale: 1.0,
      samples: this.alwaysUltra ? 12 : 8,
    });
    ao.updatePdMaterial({
      radius: 4,
      rings: 2,
      samples: this.alwaysUltra ? 12 : 8,
    });
    ao.blendIntensity = this.targetBlend;
    composer.addPass(ao);
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass(1, 1));

    this.gtao = ao;
    this.settledComposer = composer;
    if (this.alwaysUltra) {
      this.composer = composer;
    }
    if (this.lastW > 1 && this.lastH > 1) {
      this.setSize(this.lastW, this.lastH);
    }
  }

  hasSettledPass() {
    return Boolean(this.settledComposer);
  }

  setMood(mood: LightingMood) {
    this.mood = mood;
    this.scene.background = createStudioBackdropTexture(mood);
    this.scene.backgroundIntensity = 1.0;
    if ("environmentIntensity" in this.scene) {
      (this.scene as any).environmentIntensity =
        mood === "night_sleep" ? 0.08 : mood === "evening" ? 0.22 : 1.05;
    }
  }

  setRoomBounds(_bounds: { x: number; y: number; w: number; h: number }) {
    // Warm bounce is handled cleanly by HemisphereLight ground tint with zero RectAreaLight shader cost.
  }

  tuneMaterials(root: THREE.Object3D) {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        if (object.userData.isOverlay || material.transparent) continue;
        if (material.userData.tunedEnv) continue;
        material.envMapIntensity = material.metalness >= 0.45 ? 0.94 : 0.56;
      }
    });
  }

  setSize(width: number, height: number) {
    this.lastW = width;
    this.lastH = height;
    if (!this.settledComposer) return;
    this.settledComposer.setSize(width, height);
    if (this.gtao) {
      // Half-resolution AO buffer runs ~4x faster on integrated GPUs with visually identical soft corner shadows
      const aoScale = this.alwaysUltra ? 0.75 : 0.5;
      this.gtao.setSize(
        Math.max(1, Math.round(width * aoScale)),
        Math.max(1, Math.round(height * aoScale)),
      );
    }
  }

  /** Fast direct render for 60 FPS camera orbit / furniture drag / walkthrough motion. */
  renderInteractive() {
    if (this.alwaysUltra && this.settledComposer) {
      if (this.gtao) this.gtao.blendIntensity = this.targetBlend;
      this.settledComposer.render();
      return;
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** High-realism ArchViz pass (half-res GTAO + SMAA) rendered once when camera rests. */
  renderSettled(blendFraction = 1.0) {
    if (this.settledComposer) {
      if (this.gtao) {
        this.gtao.blendIntensity = this.targetBlend * Math.max(0, Math.min(1, blendFraction));
      }
      this.settledComposer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Backwards-compatible entry point. */
  render() {
    this.renderInteractive();
  }

  dispose() {
    this.environmentTarget.dispose();
    this.composerTarget?.dispose();
    this.settledComposer?.dispose();
  }
}
