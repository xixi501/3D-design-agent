/**
 * High-precision multi-part architectural PBR 3D builders for custom kitchen millwork,
 * waterfall islands, French-door refrigerators, sanitary ware (accessible toilets,
 * walk-in glass showers, freestanding soaking tubs), sculptural floor lamps,
 * slatted reception/nurse/lectern counters, upholstered benches, lab lockers, and V5 props.
 *
 * Returns null for any key not handled here so ThreeView falls back to Ov().
 */
import * as THREE from "three";
import type { Furniture } from "../../../../packages/scene-core/src/index.js";
import { sinteredStoneTexture, woodGrainTexture } from "./procedural-realism.js";

function mat(
  color: string | number,
  roughness = 0.6,
  metalness = 0.08,
  track?: (m: THREE.Material) => void,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
  track?.(m);
  return m;
}

function woodMat(
  hex: string,
  roughness = 0.48,
  track?: (m: THREE.Material) => void,
): THREE.MeshStandardMaterial {
  return mat("#ffffff", roughness, 0.04, track, {
    map: woodGrainTexture(hex),
  });
}

function stoneMat(
  hex = "#f2eee6",
  roughness = 0.28,
  track?: (m: THREE.Material) => void,
): THREE.MeshStandardMaterial {
  return mat("#ffffff", roughness, 0.04, track, {
    map: sinteredStoneTexture(hex),
  });
}

function addBox(
  g: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function addCyl(
  g: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  seg = 20,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function addHingedDoorLeaf(
  parent: THREE.Object3D,
  leafW: number,
  leafH: number,
  thick: number,
  centerX: number,
  centerY: number,
  frontZ: number,
  hingeSide: "left" | "right",
  doorMat: THREE.Material,
  pullMat: THREE.Material,
  isOpen = false,
): THREE.Group {
  const pivot = new THREE.Group();
  const hx = hingeSide === "left" ? centerX - leafW / 2 : centerX + leafW / 2;
  pivot.position.set(hx, centerY, frontZ);
  const openSign = hingeSide === "left" ? -1 : 1;
  const openRotY = openSign * (Math.PI * 0.42);
  pivot.rotation.y = isOpen ? openRotY : 0;
  pivot.userData = {
    isCabinetDoorPivot: true,
    closedRotY: 0,
    openRotY,
  };
  const localCenterX = hingeSide === "left" ? leafW / 2 : -leafW / 2;
  addBox(pivot, leafW - 0.005, leafH, thick, localCenterX, 0, 0, doorMat);
  const pullX = hingeSide === "left" ? leafW - 0.042 : -(leafW - 0.042);
  addBox(
    pivot,
    0.011,
    Math.min(0.46, Math.max(0.11, leafH * 0.28)),
    0.02,
    pullX,
    0,
    thick / 2 + 0.01,
    pullMat,
    false,
  );
  parent.add(pivot);
  return pivot;
}

export function buildExtendedFurniture3D(
  f: Furniture,
  track?: (m: THREE.Material) => void,
): THREE.Group | null {
  const W = Math.max(0.18, (f.w || 600) / 1000);
  const D = Math.max(0.18, (f.d || 400) / 1000);
  const H = Math.max(0.02, (f.h || 700) / 1000);
  const baseColor = f.color || "#8a6849";
  const isOpen = Boolean(f.opt?.open);
  const isElderly =
    Boolean(f.opt?.elderlyCare) ||
    f.color === "#d89b52" ||
    /适老|无障碍|康养|助浴|扶手/.test(String(f.name || ""));

  // -------------------------------------------------------------------------
  // A. Tech, Studio, Fitness & Smart Props
  // -------------------------------------------------------------------------
  switch (f.key) {
    case "dualMonitorSetup":
    case "ultrawideMonitor":
    case "desktopMonitor": {
      const g = new THREE.Group();
      const frame = mat("#1c2026", 0.35, 0.55, track);
      const screen = mat("#233246", 0.14, 0.15, track, {
        emissive: new THREE.Color("#2b496b"),
        emissiveIntensity: 0.45,
      });
      const kb = mat("#252930", 0.45, 0.25, track);
      addBox(g, Math.min(0.28, W * 0.28), 0.016, Math.min(0.2, D * 0.65), 0, 0.008, -D * 0.18, frame);
      addBox(g, 0.045, H * 0.56, 0.036, 0, H * 0.28, -D * 0.22, frame);
      const panelH = Math.min(0.36, H * 0.62);
      const panelY = H - panelH / 2;
      if (f.key === "dualMonitorSetup") {
        const eachW = W * 0.47;
        for (const sign of [-1, 1]) {
          const panel = new THREE.Group();
          panel.position.set(sign * (eachW * 0.51), panelY, -D * 0.12);
          panel.rotation.y = -sign * 0.14;
          addBox(panel, eachW, panelH, 0.022, 0, 0, 0, frame);
          addBox(panel, eachW - 0.024, panelH - 0.024, 0.006, 0, 0, 0.012, screen);
          g.add(panel);
        }
      } else {
        addBox(g, W * 0.96, panelH, 0.024, 0, panelY, -D * 0.14, frame);
        addBox(g, W * 0.92, panelH - 0.024, 0.006, 0, panelY, -D * 0.125, screen);
      }
      addBox(g, Math.min(0.42, W * 0.44), 0.014, 0.13, -0.05, 0.007, D * 0.24, kb);
      addBox(g, 0.062, 0.022, 0.105, Math.min(0.24, W * 0.28), 0.011, D * 0.24, kb);
      return g;
    }

    case "pcTower": {
      const g = new THREE.Group();
      const chassis = mat("#1d2128", 0.38, 0.55, track);
      const glass = mat("#26303d", 0.12, 0.2, track, { transparent: true, opacity: 0.72 });
      const rgb = mat("#6ee7ff", 0.2, 0.0, track, { emissive: new THREE.Color("#4ecbff"), emissiveIntensity: 1.2 });
      addBox(g, W * 0.92, H * 0.96, D * 0.94, 0, H * 0.5, 0, chassis);
      addBox(g, 0.008, H * 0.78, D * 0.78, W * 0.46, H * 0.52, 0, glass);
      addBox(g, W * 0.65, 0.016, 0.012, 0, H * 0.76, D * 0.47, rgb);
      addBox(g, W * 0.65, 0.016, 0.012, 0, H * 0.34, D * 0.47, rgb);
      return g;
    }

    case "coffeeMachine": {
      const g = new THREE.Group();
      const steel = mat("#cfd5dc", 0.22, 0.86, track);
      const darkTrim = mat("#22262c", 0.38, 0.52, track);
      const walnut = woodMat("#6f4e37", 0.46, track);
      const brass = mat("#c4a46c", 0.24, 0.88, track);
      const ceramic = mat("#faf8f5", 0.18, 0.02, track);
      const oled = mat("#38bdf8", 0.2, 0.0, track, {
        emissive: new THREE.Color("#38bdf8"),
        emissiveIntensity: 0.95,
      });
      // Main espresso chassis + recessed brew stage
      addBox(g, W * 0.92, H * 0.12, D * 0.92, 0, H * 0.06, 0, darkTrim);
      addBox(g, W * 0.9, H * 0.78, D * 0.54, 0, H * 0.46, -D * 0.17, steel);
      addBox(g, W * 0.92, H * 0.2, D * 0.86, 0, H * 0.84, -D * 0.01, steel);
      addBox(g, 0.018, H * 0.72, D * 0.5, -W * 0.45, H * 0.46, -D * 0.17, walnut);
      addBox(g, 0.018, H * 0.72, D * 0.5, W * 0.45, H * 0.46, -D * 0.17, walnut);
      // Chrome drip grid + OLED pressure display
      addBox(g, W * 0.78, 0.012, D * 0.32, 0, H * 0.125, D * 0.22, steel);
      addBox(g, W * 0.26, 0.042, 0.008, 0, H * 0.84, D * 0.425, oled, false);
      // Dual groupheads + walnut portafilter handles + espresso cups
      for (const sx of [-W * 0.2, W * 0.2]) {
        addCyl(g, 0.036, 0.038, 0.055, sx, H * 0.71, D * 0.16, brass, 16);
        const pf = addCyl(g, 0.01, 0.012, 0.14, sx, H * 0.69, D * 0.28, walnut, 12);
        pf.rotation.x = Math.PI / 2;
        addCyl(g, 0.034, 0.026, 0.058, sx, H * 0.16, D * 0.18, ceramic, 16);
      }
      // Top cup-warmer rail
      addBox(g, W * 0.82, 0.018, 0.012, 0, H * 0.955, -D * 0.36, brass, false);
      return g;
    }

    case "wallPegboard": {
      const g = new THREE.Group();
      const board = mat(baseColor, 0.55, 0.2, track);
      const accent = mat("#1f2329", 0.45, 0.4, track);
      const warm = woodMat("#c69c6d", 0.5, track);
      addBox(g, W, H, Math.max(0.02, D * 0.35), 0, H / 2, -D * 0.25, board);
      addBox(g, W * 0.42, 0.018, Math.max(0.07, D * 0.9), -W * 0.22, H * 0.65, D * 0.15, warm);
      addBox(g, W * 0.34, 0.018, Math.max(0.07, D * 0.9), W * 0.24, H * 0.36, D * 0.15, warm);
      addBox(g, 0.09, 0.11, 0.06, -W * 0.32, H * 0.72, D * 0.15, accent);
      addBox(g, 0.14, 0.05, 0.06, W * 0.24, H * 0.41, D * 0.15, accent);
      addBox(g, W * 0.3, 0.014, 0.04, W * 0.2, H * 0.74, D * 0.05, accent);
      return g;
    }

    case "acousticPanel": {
      const g = new THREE.Group();
      const felt = mat("#23272e", 0.92, 0.0, track);
      const slat = woodMat("#8b684c", 0.54, track);
      addBox(g, W, H, Math.max(0.015, D * 0.45), 0, H / 2, -D * 0.2, felt);
      const count = Math.max(6, Math.min(18, Math.round(W / 0.085)));
      const step = W / count;
      for (let i = 0; i < count; i++) {
        const sx = -W / 2 + step * (i + 0.5);
        addBox(g, step * 0.54, H * 0.98, Math.max(0.018, D * 0.55), sx, H / 2, D * 0.2, slat);
      }
      return g;
    }

    case "rgbLightBar": {
      const g = new THREE.Group();
      const metal = mat("#1d2026", 0.35, 0.65, track);
      const glow = mat("#7ce8ff", 0.2, 0.0, track, {
        emissive: new THREE.Color("#4ecbff"),
        emissiveIntensity: 1.45,
      });
      glow.userData.isAmbientLightStrip = true;
      const glowAccent = mat("#b388ff", 0.2, 0.0, track, {
        emissive: new THREE.Color("#9b6dff"),
        emissiveIntensity: 1.25,
      });
      glowAccent.userData.isAmbientLightStrip = true;
      addCyl(g, Math.min(W, D) * 0.46, Math.min(W, D) * 0.48, 0.025, 0, 0.0125, 0, metal, 20);
      addBox(g, 0.034, H - 0.03, 0.026, 0, H / 2 + 0.01, -0.01, metal);
      addBox(g, 0.024, (H - 0.05) * 0.52, 0.016, 0, H * 0.28, 0.01, glow);
      addBox(g, 0.024, (H - 0.05) * 0.48, 0.016, 0, H * 0.74, 0.01, glowAccent);
      const rgbLight = new THREE.PointLight("#67c8ff", 1.15, 3.4, 1.75);
      rgbLight.position.set(0, H * 0.58, 0.14);
      rgbLight.castShadow = false;
      rgbLight.userData.isInteriorLamp = true;
      rgbLight.userData.baseIntensity = 1.15;
      g.add(rgbLight);
      return g;
    }

    case "floorLamp":
    case "arcLamp": {
      const g = new THREE.Group();
      const marbleBase = stoneMat("#ebe6dc", 0.28, track);
      const brass = mat("#c4a368", 0.26, 0.86, track);
      const shadeMat = mat("#fbf6ec", 0.68, 0.0, track, {
        emissive: new THREE.Color("#ffdfa4"),
        emissiveIntensity: 0.92,
        side: THREE.DoubleSide,
      });
      shadeMat.userData.isAmbientLightStrip = true;
      const bulbMat = mat("#fff6dd", 0.15, 0.0, track, {
        emissive: new THREE.Color("#ffe2a8"),
        emissiveIntensity: 1.8,
      });
      bulbMat.userData.isAmbientLightStrip = true;

      const baseR = Math.min(0.19, Math.min(W, D) * 0.44);
      if (f.key === "arcLamp" || D >= 0.85) {
        // Parabolic Italian arc floor lamp
        addCyl(g, baseR, baseR * 1.04, 0.055, 0, 0.0275, -D * 0.3, marbleBase, 24);
        addCyl(g, 0.014, 0.017, H * 0.64, 0, H * 0.34, -D * 0.3, brass, 14);
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, H * 0.64, -D * 0.3),
          new THREE.Vector3(0, H * 0.99, -D * 0.02),
          new THREE.Vector3(0, H * 0.82, D * 0.32),
        );
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.011, 10, false), brass);
        tube.castShadow = true;
        g.add(tube);
        addCyl(g, 0.16, 0.21, 0.22, 0, H * 0.74, D * 0.32, shadeMat, 24);
        addCyl(g, 0.03, 0.03, 0.05, 0, H * 0.71, D * 0.32, bulbMat, 12);
      } else {
        // Sculptural gallery linen drum floor lamp
        addCyl(g, baseR, baseR * 1.05, 0.046, 0, 0.023, 0, marbleBase, 24);
        addCyl(g, 0.013, 0.016, H * 0.78, 0, H * 0.41, 0, brass, 14);
        addCyl(g, 0.165, 0.215, 0.29, 0, H * 0.85, 0, shadeMat, 26);
        addCyl(g, 0.168, 0.168, 0.008, 0, H * 0.995, 0, brass, 26);
        addCyl(g, 0.03, 0.03, 0.06, 0, H * 0.83, 0, bulbMat, 12);
      }
      const warmLamp = new THREE.PointLight("#ffdca0", 0.95, 4.2, 1.7);
      warmLamp.position.set(0, H * 0.78, f.key === "arcLamp" ? D * 0.32 : 0);
      warmLamp.castShadow = false;
      warmLamp.userData.isInteriorLamp = true;
      warmLamp.userData.baseIntensity = 0.95;
      g.add(warmLamp);
      return g;
    }

    case "streamingMic": {
      const g = new THREE.Group();
      const dark = mat("#1e2228", 0.38, 0.6, track);
      const silver = mat("#9aa2ad", 0.3, 0.75, track);
      addCyl(g, 0.065, 0.072, 0.022, 0, 0.011, 0, dark, 18);
      addCyl(g, 0.011, 0.013, H * 0.62, 0, H * 0.32, 0, dark, 12);
      const capsule = addCyl(g, 0.032, 0.032, H * 0.34, 0, H * 0.76, 0.02, dark, 16);
      capsule.rotation.x = 0.22;
      addCyl(g, 0.033, 0.033, 0.012, 0, H * 0.74, 0.02, silver, 16);
      return g;
    }

    case "consoleDock": {
      const g = new THREE.Group();
      const shell = mat("#eef0f4", 0.32, 0.1, track);
      const core = mat("#181b20", 0.25, 0.3, track);
      const led = mat("#5bc8ff", 0.2, 0.0, track, {
        emissive: new THREE.Color("#49b6ff"),
        emissiveIntensity: 0.9,
      });
      addBox(g, W * 0.26, H * 0.92, D * 0.78, -W * 0.22, H * 0.46, 0, core);
      addBox(g, 0.016, H * 0.96, D * 0.82, -W * 0.36, H * 0.48, 0, shell);
      addBox(g, 0.016, H * 0.96, D * 0.82, -W * 0.08, H * 0.48, 0, shell);
      addBox(g, 0.008, H * 0.75, 0.01, -W * 0.22, H * 0.5, D * 0.4, led);
      addBox(g, W * 0.36, 0.03, D * 0.42, W * 0.24, 0.015, 0, core);
      addBox(g, W * 0.3, 0.055, D * 0.24, W * 0.24, 0.06, 0, shell);
      return g;
    }

    case "weightBench": {
      const g = new THREE.Group();
      const steel = mat("#23272e", 0.4, 0.72, track);
      const leather = mat("#1b1e23", 0.52, 0.08, track);
      addBox(g, W * 0.86, 0.055, 0.06, 0, H * 0.56, 0, steel);
      addBox(g, 0.06, H * 0.62, D * 0.88, -W * 0.36, H * 0.31, 0, steel);
      addBox(g, 0.06, H * 0.62, D * 0.88, W * 0.36, H * 0.31, 0, steel);
      addBox(g, W * 0.32, 0.075, D * 0.72, -W * 0.28, H * 0.86, 0, leather);
      const back = addBox(g, W * 0.56, 0.075, D * 0.72, W * 0.17, H * 0.92, 0, leather);
      back.rotation.z = 0.14;
      return g;
    }

    case "pullUpStation": {
      const g = new THREE.Group();
      const steel = mat("#22262c", 0.42, 0.72, track);
      const pad = mat("#1a1d22", 0.55, 0.05, track);
      addBox(g, 0.06, 0.06, D, -W * 0.42, 0.03, 0, steel);
      addBox(g, 0.06, 0.06, D, W * 0.42, 0.03, 0, steel);
      addBox(g, W * 0.86, 0.06, 0.06, 0, 0.03, -D * 0.2, steel);
      addBox(g, 0.06, H * 0.96, 0.06, -W * 0.42, H * 0.48, -D * 0.2, steel);
      addBox(g, 0.06, H * 0.96, 0.06, W * 0.42, H * 0.48, -D * 0.2, steel);
      addCyl(g, 0.018, 0.018, W * 1.06, 0, H * 0.96, -D * 0.12, steel, 12).rotation.z = Math.PI / 2;
      addBox(g, 0.04, 0.04, D * 0.55, -W * 0.42, H * 0.55, D * 0.08, steel);
      addBox(g, 0.04, 0.04, D * 0.55, W * 0.42, H * 0.55, D * 0.08, steel);
      addBox(g, W * 0.36, H * 0.22, 0.06, 0, H * 0.62, -D * 0.14, pad);
      return g;
    }

    case "catLitterBox": {
      const g = new THREE.Group();
      const shell = mat("#f2ede5", 0.42, 0.04, track);
      const interior = mat("#2c3036", 0.85, 0.0, track);
      const trim = mat("#d5c7b4", 0.5, 0.05, track);
      addBox(g, W, H * 0.92, D, 0, H * 0.46, 0, shell);
      addBox(g, W * 1.01, 0.04, D * 1.01, 0, H * 0.94, 0, trim);
      const door = addCyl(g, W * 0.22, W * 0.22, 0.04, 0, H * 0.48, D * 0.49, interior, 20);
      door.rotation.x = Math.PI / 2;
      return g;
    }

    case "petFeeder": {
      const g = new THREE.Group();
      const body = mat("#f4f2ee", 0.35, 0.05, track);
      const bowl = mat("#c6cbd2", 0.22, 0.8, track);
      addBox(g, W * 0.48, H * 0.92, D * 0.72, -W * 0.22, H * 0.46, -D * 0.1, body);
      addBox(g, W * 0.96, 0.035, D * 0.92, 0, 0.0175, 0, body);
      addCyl(g, 0.075, 0.068, 0.045, -W * 0.22, 0.055, D * 0.24, bowl, 18);
      addCyl(g, 0.075, 0.068, 0.045, W * 0.25, 0.055, D * 0.1, bowl, 18);
      return g;
    }

    case "nursingCart":
    case "kitchenTrolley": {
      const g = new THREE.Group();
      const frame = mat("#cfd5dc", 0.32, 0.78, track);
      const tray = stoneMat("#f6f2eb", 0.36, track);
      const wheel = mat("#2c3036", 0.6, 0.2, track);
      for (const sx of [-1, 1]) {
        addCyl(g, 0.012, 0.012, H * 0.92, sx * (W * 0.44), H * 0.48, 0, frame, 10);
        for (const sz of [-1, 1]) {
          addCyl(g, 0.022, 0.022, 0.02, sx * (W * 0.42), 0.022, sz * (D * 0.4), wheel, 10);
        }
      }
      for (const ry of [0.16, 0.5, 0.84]) {
        addBox(g, W * 0.88, 0.055, D * 0.88, 0, H * ry, 0, tray);
      }
      return g;
    }

    case "babyPlayMat": {
      const g = new THREE.Group();
      const matSurf = mat(baseColor, 0.88, 0.0, track);
      const border = mat("#d6c9b8", 0.88, 0.0, track);
      addBox(g, W, Math.max(0.018, H), D, 0, Math.max(0.009, H / 2), 0, matSurf);
      addBox(g, W * 0.94, 0.004, D * 0.94, 0, Math.max(0.019, H + 0.001), 0, border);
      return g;
    }

    case "toyStorageRack":
    case "storageShelf":
    case "bathShelf":
    case "plantShelf": {
      const g = new THREE.Group();
      const post = mat(f.key === "toyStorageRack" ? "#d6be9c" : "#343942", 0.45, 0.55, track);
      const shelf = woodMat(f.key === "toyStorageRack" ? "#e5d7c3" : "#9c7c5b", 0.52, track);
      const levels = f.key === "toyStorageRack" ? 3 : 4;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(g, 0.028, H, 0.028, sx * (W / 2 - 0.02), H / 2, sz * (D / 2 - 0.02), post);
        }
      }
      for (let i = 0; i < levels; i++) {
        const py = 0.09 + ((H - 0.16) * i) / Math.max(1, levels - 1);
        addBox(g, W - 0.02, 0.024, D - 0.02, 0, py, 0, shelf);
      }
      return g;
    }

    case "dryingRack": {
      const g = new THREE.Group();
      const pipe = mat("#c4c9d0", 0.3, 0.78, track);
      for (const sx of [-W * 0.42, W * 0.42]) {
        addBox(g, 0.024, 0.024, D, sx, 0.016, 0, pipe);
        addCyl(g, 0.012, 0.012, H * 0.96, sx, H * 0.48, 0, pipe, 10);
      }
      for (const rz of [-D * 0.32, 0, D * 0.32]) {
        addCyl(g, 0.009, 0.009, W, 0, H * 0.94, rz, pipe, 10).rotation.z = Math.PI / 2;
      }
      addCyl(g, 0.01, 0.01, W * 0.88, 0, H * 0.52, 0, pipe, 10).rotation.z = Math.PI / 2;
      return g;
    }

    case "robotVacuumDock":
    case "robotVac": {
      const g = new THREE.Group();
      const white = mat("#f1f3f6", 0.35, 0.08, track);
      const dark = mat("#23272e", 0.3, 0.3, track);
      addBox(g, W * 0.78, H, D * 0.54, 0, H / 2, -D * 0.22, white);
      addBox(g, W * 0.8, 0.025, D * 0.96, 0, 0.0125, 0, white);
      addCyl(g, W * 0.38, W * 0.38, 0.09, 0, 0.07, D * 0.14, white, 24);
      addCyl(g, 0.055, 0.055, 0.025, 0, 0.125, D * 0.14, dark, 16);
      return g;
    }

    case "recordPlayer": {
      const g = new THREE.Group();
      const walnut = woodMat("#7b5336", 0.46, track);
      const vinyl = mat("#16181c", 0.22, 0.25, track);
      const label = mat("#c75a42", 0.5, 0.0, track);
      const metal = mat("#c8cdd4", 0.25, 0.85, track);
      addBox(g, W, H * 0.48, D, 0, H * 0.32, 0, walnut);
      const r = Math.min(W, D) * 0.4;
      addCyl(g, r, r, 0.018, -W * 0.08, H * 0.62, 0, vinyl, 28);
      addCyl(g, r * 0.3, r * 0.3, 0.021, -W * 0.08, H * 0.625, 0, label, 18);
      addCyl(g, 0.022, 0.024, 0.032, W * 0.36, H * 0.64, -D * 0.28, metal, 12);
      const arm = addCyl(g, 0.005, 0.005, D * 0.58, W * 0.3, H * 0.67, 0.02, metal, 8);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = 0.22;
      return g;
    }

    default:
      break;
  }

  // -------------------------------------------------------------------------
  // B. Architectural Kitchen Island, Reception, Nurse Station & Roadshow Lectern
  // -------------------------------------------------------------------------
  if (["kitchenIsland", "island"].includes(f.key) || f.type === "kitchenIsland" || f.type === "island") {
    const g = new THREE.Group();
    const calacatta = stoneMat("#f4f0e8", 0.24, track);
    const walnut = woodMat(f.color && f.color !== "#ffffff" ? f.color : "#6e4e35", 0.48, track);
    const darkGroove = mat("#2b2119", 0.82, 0.05, track);
    const steel = mat("#cbd2da", 0.22, 0.86, track);
    const brass = mat("#c5a66e", 0.24, 0.88, track);
    const toeLed = mat("#fff1cf", 0.2, 0.0, track, {
      emissive: new THREE.Color("#ffd896"),
      emissiveIntensity: 1.35,
    });
    toeLed.userData.isAmbientLightStrip = true;

    const topT = 0.052;
    const sideT = 0.048;
    const plinthH = 0.075;
    // Recessed dark plinth + glowing 3000K toe-kick LED strip
    addBox(g, W - sideT * 2 - 0.06, plinthH, D - 0.14, 0, plinthH / 2, 0, darkGroove);
    addBox(g, W - sideT * 2 - 0.04, 0.012, 0.014, 0, plinthH - 0.008, D / 2 - 0.065, toeLed, false);
    addBox(g, W - sideT * 2 - 0.04, 0.012, 0.014, 0, plinthH - 0.008, -(D / 2 - 0.065), toeLed, false);

    // Core fluted walnut island body
    const bodyW = W - sideT * 2;
    const bodyH = H - topT - plinthH;
    addBox(g, bodyW, bodyH, D - 0.09, 0, plinthH + bodyH / 2, -0.02, darkGroove);
    const slats = Math.max(10, Math.min(28, Math.round(bodyW / 0.068)));
    const step = bodyW / slats;
    for (let i = 0; i < slats; i++) {
      const sx = -bodyW / 2 + step * (i + 0.5);
      addBox(g, step * 0.66, bodyH - 0.016, 0.022, sx, plinthH + bodyH / 2, D / 2 - 0.055, walnut);
      addBox(g, step * 0.66, bodyH - 0.016, 0.022, sx, plinthH + bodyH / 2, -(D / 2 - 0.02), walnut);
    }

    // Calacatta waterfall stone top + left/right waterfall legs
    addBox(g, W, topT, D, 0, H - topT / 2, 0, calacatta);
    addBox(g, sideT, H - topT, D, -W / 2 + sideT / 2, (H - topT) / 2, 0, calacatta);
    addBox(g, sideT, H - topT, D, W / 2 - sideT / 2, (H - topT) / 2, 0, calacatta);

    if (f.key === "kitchenIsland" || W >= 1.45) {
      // Undermount stainless prep sink + high-arc brass gooseneck tap on one side
      const sinkX = -W * 0.23;
      const sinkW = Math.min(0.52, W * 0.3);
      const sinkD = Math.min(0.38, D * 0.44);
      addBox(g, sinkW + 0.03, 0.008, sinkD + 0.03, sinkX, H + 0.002, -0.03, steel, false);
      addBox(g, sinkW, 0.012, sinkD, sinkX, H + 0.005, -0.03, mat("#47505a", 0.32, 0.78, track), false);
      addCyl(g, 0.013, 0.016, 0.24, sinkX, H + 0.12, -sinkD / 2 - 0.06, brass, 14);
      const spout = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.011, 10, 20, Math.PI),
        brass,
      );
      spout.position.set(sinkX, H + 0.235, -sinkD / 2 + 0.015);
      spout.rotation.y = Math.PI / 2;
      g.add(spout);
    }
    return g;
  }

  if (["reception", "barCounter", "lectern"].includes(f.key) || ["reception", "barCounter", "lectern"].includes(f.type)) {
    const g = new THREE.Group();
    const stone = stoneMat("#f3efe7", 0.26, track);
    const walnut = woodMat(f.color || "#755339", 0.48, track);
    const charcoal = mat("#23272f", 0.52, 0.38, track);
    const brass = mat("#c4a46c", 0.25, 0.86, track);
    const led = mat("#fff3d6", 0.2, 0.0, track, {
      emissive: new THREE.Color("#ffdca2"),
      emissiveIntensity: 1.3,
    });
    led.userData.isAmbientLightStrip = true;

    if (f.key === "lectern" || f.type === "lectern") {
      // Slatted smart roadshow podium with angled presenter screen & dual gooseneck mics
      addBox(g, W * 0.92, 0.055, D * 0.88, 0, 0.0275, 0, charcoal);
      addBox(g, W * 0.84, H * 0.86, D * 0.72, 0, H * 0.46, -0.02, walnut);
      const slats = Math.max(6, Math.round((W * 0.82) / 0.065));
      for (let i = 0; i < slats; i++) {
        const sx = -W * 0.4 + ((W * 0.8) / slats) * (i + 0.5);
        addBox(g, 0.032, H * 0.78, 0.02, sx, H * 0.46, D * 0.35, brass, false);
      }
      const deskTop = addBox(g, W, 0.04, D * 0.92, 0, H * 0.91, 0.02, stone);
      deskTop.rotation.x = 0.14;
      // Presenter touch monitor + dual microphones
      const disp = addBox(g, Math.min(0.46, W * 0.54), 0.26, 0.018, 0, H * 0.99, -D * 0.14, charcoal);
      disp.rotation.x = -0.45;
      for (const sx of [-0.16, 0.16]) {
        const mic = addCyl(g, 0.005, 0.006, 0.24, sx, H + 0.08, -D * 0.22, charcoal, 8);
        mic.rotation.x = 0.32;
      }
      return g;
    }

    // Architectural curved-corner slatted reception / nurse control desk / bar counter
    addBox(g, W - 0.08, 0.07, D - 0.08, 0, 0.035, 0, charcoal);
    addBox(g, W - 0.04, H - 0.11, D - 0.06, 0, 0.07 + (H - 0.11) / 2, 0, charcoal);
    const slats = Math.max(12, Math.min(34, Math.round(W / 0.07)));
    const step = (W - 0.06) / slats;
    for (let i = 0; i < slats; i++) {
      const sx = -(W - 0.06) / 2 + step * (i + 0.5);
      addBox(g, step * 0.65, H - 0.16, 0.022, sx, 0.08 + (H - 0.16) / 2, D / 2 - 0.02, walnut);
    }
    // Worktop + elevated stone welcome transaction ledge + warm cove strip
    addBox(g, W, 0.042, D, 0, H * 0.72, 0, stone);
    addBox(g, W * 0.76, H * 0.26, D * 0.36, 0, H * 0.86, D * 0.31, stone);
    addBox(g, W * 0.74, 0.012, 0.016, 0, H * 0.73, D / 2 + 0.006, led, false);
    return g;
  }

  // -------------------------------------------------------------------------
  // C. Upholstered Stools, Ottomans & Entry/Bed/Dining Benches
  // -------------------------------------------------------------------------
  if (["stool", "ottoman", "entryBench", "shoeBench", "bedBench", "diningBench"].includes(f.key) || ["stool", "ottoman", "entryBench", "bedBench"].includes(f.type)) {
    const g = new THREE.Group();
    g.userData.isChairSlide = true;
    const oak = woodMat("#a9845c", 0.52, track);
    const boucle = mat(f.color || "#ebe4d8", 0.86, 0.0, track);
    const brass = mat("#bfa16b", 0.28, 0.84, track);

    if (f.key === "stool" || f.key === "ottoman" || Math.abs(W - D) < 0.12) {
      const r = Math.min(W, D) * 0.46;
      if (f.key === "ottoman") {
        addCyl(g, r * 0.94, r * 0.98, H * 0.12, 0, H * 0.06, 0, oak, 24);
        addCyl(g, r, r * 0.98, H * 0.86, 0, H * 0.55, 0, boucle, 28);
        addCyl(g, r * 1.005, r * 1.005, 0.014, 0, H * 0.52, 0, brass, 28);
      } else {
        const seatH = Math.min(0.11, H * 0.26);
        addCyl(g, r, r * 0.96, seatH, 0, H - seatH / 2, 0, boucle, 24);
        const legH = H - seatH;
        for (const [lx, lz] of [[-r * 0.58, -r * 0.58], [r * 0.58, -r * 0.58], [-r * 0.58, r * 0.58], [r * 0.58, r * 0.58]]) {
          addCyl(g, 0.018, 0.013, legH, lx, legH / 2, lz, oak, 12);
        }
      }
      return g;
    }

    // Long upholstered architectural bench with solid-oak frame & shoe rack slat shelf
    const cushionH = Math.min(0.12, H * 0.28);
    const frameY = H - cushionH - 0.022;
    addBox(g, W, cushionH, D, 0, H - cushionH / 2, 0, boucle);
    addBox(g, W - 0.03, 0.036, D - 0.03, 0, frameY, 0, oak);
    const legX = W / 2 - 0.055;
    const legZ = D / 2 - 0.045;
    for (const sx of [-legX, legX]) {
      for (const sz of [-legZ, legZ]) {
        addCyl(g, 0.022, 0.016, frameY, sx, frameY / 2, sz, oak, 12);
      }
    }
    // Lower slatted shoe/magazine shelf
    for (let s = -1; s <= 1; s++) {
      addBox(g, W - 0.12, 0.016, D * 0.18, 0, 0.13, s * (D * 0.24), oak);
    }
    return g;
  }

  // -------------------------------------------------------------------------
  // D. Sanitary Ware: Accessible Smart Toilet, Walk-In Glass Shower, Soaking Tub, Vanity
  // -------------------------------------------------------------------------
  if (["toilet", "wallToilet"].includes(f.key) || f.type === "toilet") {
    const g = new THREE.Group();
    const porcelain = mat("#fbfaf7", 0.15, 0.03, track);
    const lidMat = mat("#ffffff", 0.12, 0.04, track);
    const chrome = mat("#cfd6de", 0.2, 0.88, track);

    // Sculpted skirted smart one-piece ceramic toilet
    const tankH = f.key === "wallToilet" ? H * 0.45 : H * 0.92;
    const bowlH = Math.min(0.43, H * 0.56);
    if (f.key !== "wallToilet") {
      addBox(g, W * 0.88, tankH, D * 0.32, 0, tankH / 2, -D * 0.32, porcelain);
      addBox(g, W * 0.9, 0.026, D * 0.34, 0, tankH + 0.012, -D * 0.32, lidMat);
      addBox(g, 0.095, 0.01, 0.042, 0, tankH + 0.028, -D * 0.32, chrome, false);
    }
    // Elongated rounded ceramic bowl + ergonomic seat lid
    const bowl = addCyl(g, W * 0.46, W * 0.37, bowlH, 0, bowlH / 2, D * 0.09, porcelain, 28);
    bowl.scale.set(1, 1, 1.24);
    const seat = addCyl(g, W * 0.47, W * 0.46, 0.034, 0, bowlH + 0.017, D * 0.09, lidMat, 28);
    seat.scale.set(1, 1, 1.25);

    // Elderly / Accessible fold-down twin safety grab bars (GB 50763 compliant)
    if (isElderly) {
      const gripMat = mat("#f59e0b", 0.38, 0.12, track);
      const mountMat = mat("#94a3b8", 0.28, 0.82, track);
      for (const sx of [-W * 0.72, W * 0.72]) {
        addBox(g, 0.07, 0.16, 0.025, sx, 0.68, -D * 0.46, mountMat);
        const bar = addCyl(g, 0.017, 0.017, D * 0.78, sx, 0.72, -D * 0.08, gripMat, 14);
        bar.rotation.x = Math.PI / 2;
      }
    }
    return g;
  }

  if (["shower", "showerRoom", "showerScreen"].includes(f.key) || f.type === "shower") {
    const g = new THREE.Group();
    const trayMat = stoneMat("#eae5dc", 0.46, track);
    const grooveMat = mat("#c8c1b6", 0.68, 0.04, track);
    const blackFrame = mat("#1f2329", 0.32, 0.74, track);
    const glass = mat("#dcecf4", 0.05, 0.14, track, {
      transparent: true,
      opacity: 0.21,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const chrome = mat("#cfd6de", 0.18, 0.9, track);

    if (f.key === "showerScreen") {
      addBox(g, W, H, 0.014, 0, H / 2, 0, glass, false);
      addBox(g, W, 0.028, 0.03, 0, H - 0.014, 0, blackFrame, false);
      addBox(g, 0.028, H, 0.03, -W / 2 + 0.014, H / 2, 0, blackFrame, false);
      addBox(g, 0.028, H, 0.03, W / 2 - 0.014, H / 2, 0, blackFrame, false);
      return g;
    }

    // Anti-slip grooved stone shower base (zero-threshold 32mm)
    addBox(g, W, 0.036, D, 0, 0.018, 0, trayMat);
    addBox(g, W * 0.76, 0.008, D * 0.76, 0, 0.038, 0, grooveMat);
    // Front & side black-framed glass walk-in partition + pull handle
    addBox(g, W, H - 0.05, 0.012, 0, H / 2 + 0.01, D / 2 - 0.015, glass, false);
    addBox(g, 0.012, H - 0.05, D, W / 2 - 0.015, H / 2 + 0.01, 0, glass, false);
    addBox(g, W, 0.026, 0.028, 0, H - 0.015, D / 2 - 0.015, blackFrame, false);
    addBox(g, 0.028, 0.026, D, W / 2 - 0.015, H - 0.015, 0, blackFrame, false);
    addBox(g, 0.026, H - 0.03, 0.028, -W / 2 + 0.013, H / 2, D / 2 - 0.015, blackFrame, false);
    addBox(g, 0.026, H - 0.03, 0.028, W / 2 - 0.015, H / 2, D / 2 - 0.015, blackFrame, false);
    addBox(g, 0.014, 0.42, 0.036, 0.06, H * 0.5, D / 2 + 0.005, blackFrame, false);

    // Thermostatic mixer bar + riser + Ø260mm overhead rain shower disc
    addBox(g, 0.26, 0.038, 0.065, 0, H * 0.52, -D / 2 + 0.055, chrome, false);
    addCyl(g, 0.012, 0.012, H * 0.42, 0, H * 0.73, -D / 2 + 0.05, chrome, 12);
    addBox(g, 0.022, 0.02, 0.34, 0, H * 0.93, -D / 2 + 0.21, chrome, false);
    addCyl(g, 0.135, 0.135, 0.014, 0, H * 0.915, -D / 2 + 0.36, chrome, 24);
    if (isElderly) {
      const teak = woodMat("#b68656", 0.52, track);
      addBox(g, W * 0.52, 0.035, 0.32, 0, 0.45, -D / 2 + 0.18, teak);
    }
    return g;
  }

  if (["bathtub", "freeTub"].includes(f.key) || ["bathtub", "freeTub"].includes(f.type)) {
    const g = new THREE.Group();
    const acrylic = mat("#fcfbf9", 0.14, 0.03, track);
    const basinShadow = mat("#e5e8ec", 0.24, 0.05, track);
    const brass = mat("#c2a36b", 0.22, 0.88, track);

    // Sculpted freestanding oval soaking tub
    const r = Math.min(W, D) * 0.48;
    const scaleX = (W * 0.5) / Math.max(0.1, r);
    const scaleZ = (D * 0.5) / Math.max(0.1, r);
    const base = addCyl(g, r * 0.92, r * 0.82, H * 0.94, 0, H * 0.47, 0, acrylic, 36);
    base.scale.set(scaleX, 1, scaleZ);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.91, 0.038, 14, 40), acrylic);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = H * 0.94;
    rim.scale.set(scaleX, scaleZ, 1);
    g.add(rim);
    const inner = addCyl(g, r * 0.82, r * 0.74, 0.04, 0, H * 0.84, 0, basinShadow, 32);
    inner.scale.set(scaleX * 0.92, 1, scaleZ * 0.88);
    // Floor-standing high-arc brass tub filler
    addCyl(g, 0.016, 0.022, H + 0.24, 0, (H + 0.24) / 2, -D * 0.46, brass, 14);
    addBox(g, 0.026, 0.022, 0.18, 0, H + 0.23, -D * 0.38, brass, false);
    return g;
  }

  if (["vanity", "doubleVanity"].includes(f.key) || f.type === "vanity") {
    const g = new THREE.Group();
    const stone = stoneMat("#f5f2ec", 0.24, track);
    const cab = woodMat(f.color || "#846447", 0.5, track);
    const ceramic = mat("#ffffff", 0.14, 0.03, track);
    const brass = mat("#c2a36b", 0.24, 0.88, track);
    const led = mat("#fff3d6", 0.2, 0.0, track, {
      emissive: new THREE.Color("#ffdca2"),
      emissiveIntensity: 1.2,
    });
    led.userData.isAmbientLightStrip = true;

    const cabH = H * 0.56;
    const cabY = H * 0.22 + cabH / 2;
    addBox(g, W, cabH, D - 0.02, 0, cabY, -0.01, cab);
    addBox(g, W - 0.08, 0.012, 0.016, 0, H * 0.21, D * 0.36, led, false);
    addBox(g, W + 0.018, 0.045, D + 0.018, 0, H * 0.22 + cabH + 0.022, 0, stone);
    const basins = f.key === "doubleVanity" || W >= 1.3 ? [-W * 0.25, W * 0.25] : [0];
    for (const bx of basins) {
      addCyl(g, Math.min(0.22, W * 0.22), Math.min(0.18, W * 0.18), 0.11, bx, H * 0.22 + cabH + 0.095, 0.02, ceramic, 24);
      addCyl(g, 0.013, 0.015, 0.17, bx, H * 0.22 + cabH + 0.13, -D * 0.26, brass, 12);
      addBox(g, 0.02, 0.015, 0.11, bx, H * 0.22 + cabH + 0.2, -D * 0.2, brass, false);
    }
    return g;
  }

  // -------------------------------------------------------------------------
  // E. Fitted Kitchen Millwork, Refrigerators, Ovens, Wardrobes & Lab Lockers
  // -------------------------------------------------------------------------
  if (["counter", "pantryCounter", "cabBase", "lCounter", "uCounter"].includes(f.key) || ["counter", "cabBase"].includes(f.type)) {
    const g = new THREE.Group();
    const stone = stoneMat("#f2eee6", 0.26, track);
    const doorWood = woodMat(f.color || "#8c6d50", 0.48, track);
    const plinth = mat("#262320", 0.78, 0.12, track);
    const brass = mat("#c2a36b", 0.25, 0.86, track);
    const steel = mat("#cbd2da", 0.22, 0.88, track);
    const blackGlass = mat("#181b20", 0.14, 0.32, track);

    const plinthH = 0.08;
    const topH = 0.038;
    const bodyH = Math.max(0.3, H - plinthH - topH);

    // Main run along X
    const mainD = f.key === "lCounter" || f.key === "uCounter" ? Math.min(0.62, D * 0.36) : D;
    const mainZ = f.key === "lCounter" || f.key === "uCounter" ? -D / 2 + mainD / 2 : 0;
    addBox(g, W - 0.03, plinthH, mainD - 0.06, 0, plinthH / 2, mainZ - 0.015, plinth);
    addBox(g, W, bodyH, mainD - 0.02, 0, plinthH + bodyH / 2, mainZ - 0.01, doorWood);
    addBox(g, W + 0.012, topH, mainD + 0.018, 0, H - topH / 2, mainZ, stone);
    // 45mm stone backsplash
    addBox(g, W, 0.055, 0.018, 0, H + 0.027, mainZ - mainD / 2 + 0.01, stone);

    const doors = Math.max(2, Math.min(5, Math.round(W / 0.52)));
    const dw = (W - 0.02) / doors;
    for (let i = 0; i < doors; i++) {
      const dx = -W / 2 + 0.01 + dw * (i + 0.5);
      addHingedDoorLeaf(
        g,
        dw,
        bodyH - 0.024,
        0.018,
        dx,
        plinthH + bodyH / 2,
        mainZ + mainD / 2 - 0.008,
        i % 2 === 0 ? "left" : "right",
        doorWood,
        brass,
        isOpen && i === 0,
      );
    }

    // Integrated cooktop & stainless sink on kitchen counters
    if (f.key !== "cabBase" && W >= 1.45) {
      const stoveX = -W * 0.24;
      addBox(g, Math.min(0.68, W * 0.34), 0.01, Math.min(0.42, mainD * 0.68), stoveX, H + 0.005, mainZ + 0.02, blackGlass, false);
      for (const rx of [-0.14, 0.14]) {
        addCyl(g, 0.075, 0.075, 0.014, stoveX + rx, H + 0.011, mainZ + 0.02, brass, 20);
      }
      const sinkX = W * 0.24;
      addBox(g, Math.min(0.54, W * 0.28), 0.01, Math.min(0.38, mainD * 0.62), sinkX, H + 0.005, mainZ + 0.02, steel, false);
      addCyl(g, 0.012, 0.015, 0.22, sinkX, H + 0.11, mainZ - mainD * 0.26, steel, 12);
      addBox(g, 0.02, 0.014, 0.13, sinkX, H + 0.21, mainZ - mainD * 0.19, steel, false);
    }

    // Return wing for L-shaped or U-shaped fitted counter
    if ((f.key === "lCounter" || f.key === "uCounter") && D > mainD + 0.35) {
      const wingW = Math.min(0.62, W * 0.28);
      const wingLen = D - mainD;
      const wingZ = mainZ + mainD / 2 + wingLen / 2;
      const sides = f.key === "uCounter" ? [-W / 2 + wingW / 2, W / 2 - wingW / 2] : [-W / 2 + wingW / 2];
      for (const wx of sides) {
        addBox(g, wingW - 0.04, plinthH, wingLen - 0.03, wx, plinthH / 2, wingZ, plinth);
        addBox(g, wingW - 0.02, bodyH, wingLen, wx, plinthH + bodyH / 2, wingZ, doorWood);
        addBox(g, wingW + 0.012, topH, wingLen + 0.01, wx, H - topH / 2, wingZ, stone);
      }
    }
    return g;
  }

  if (["cabWall", "hood"].includes(f.key)) {
    const g = new THREE.Group();
    const steel = mat("#cfd5dc", 0.24, 0.86, track);
    const glass = mat("#1f242c", 0.12, 0.35, track, { transparent: true, opacity: 0.78 });
    const led = mat("#fff3d6", 0.2, 0.0, track, {
      emissive: new THREE.Color("#ffdca2"),
      emissiveIntensity: 1.45,
    });
    led.userData.isAmbientLightStrip = true;

    if (f.key === "hood") {
      // Architectural T-profile brushed-steel & tempered-glass range hood
      addBox(g, W * 0.34, H * 0.78, D * 0.56, 0, H * 0.61, -D * 0.16, steel);
      addBox(g, W, 0.065, D, 0, H * 0.2, 0, steel);
      addBox(g, W * 0.98, 0.018, D * 0.98, 0, H * 0.16, 0, glass);
      addBox(g, W * 0.76, 0.01, 0.04, 0, H * 0.148, D * 0.28, led, false);
      return g;
    }

    const cabMat = mat(f.color || "#f3efe8", 0.36, 0.04, track);
    const brass = mat("#c2a36b", 0.25, 0.86, track);
    addBox(g, W, H, D - 0.018, 0, H / 2, -0.009, cabMat);
    const leaves = Math.max(2, Math.round(W / 0.48));
    const lw = (W - 0.016) / leaves;
    for (let i = 0; i < leaves; i++) {
      const lx = -W / 2 + 0.008 + lw * (i + 0.5);
      addHingedDoorLeaf(g, lw, H - 0.02, 0.016, lx, H / 2, D / 2 - 0.008, i % 2 === 0 ? "left" : "right", cabMat, brass, isOpen && i === 0);
    }
    addBox(g, W - 0.08, 0.008, 0.022, 0, 0.004, D * 0.18, led, false);
    return g;
  }

  if (["fridge", "fridgeDouble", "fridgeFrench", "wineFridge", "tallOven", "dishwasher"].includes(f.key) || f.type === "fridge") {
    const g = new THREE.Group();
    const titanium = mat(f.key === "wineFridge" ? "#23262d" : "#646b75", 0.26, 0.78, track);
    const darkCarcass = mat("#1d2026", 0.45, 0.4, track);
    const chrome = mat("#dce2e8", 0.18, 0.9, track);
    const darkGlass = mat("#161a21", 0.1, 0.35, track, { transparent: true, opacity: 0.76 });
    const oled = mat("#5eead4", 0.2, 0.0, track, {
      emissive: new THREE.Color("#2dd4bf"),
      emissiveIntensity: 0.95,
    });

    addBox(g, W, H, D - 0.035, 0, H / 2, -0.018, darkCarcass);

    if (f.key === "tallOven") {
      // Built-in column cabinet with dual black-glass steam & bake ovens
      const wood = woodMat(f.color || "#6e4f37", 0.48, track);
      addBox(g, W - 0.01, H * 0.28, 0.02, 0, H * 0.14, D / 2 - 0.01, wood);
      addBox(g, W - 0.01, H * 0.24, 0.02, 0, H * 0.88, D / 2 - 0.01, wood);
      for (const oy of [H * 0.42, H * 0.64]) {
        addBox(g, W - 0.02, H * 0.2, 0.022, 0, oy, D / 2 - 0.008, darkGlass);
        addBox(g, W * 0.76, 0.014, 0.026, 0, oy + H * 0.075, D / 2 + 0.014, chrome, false);
        addBox(g, 0.12, 0.022, 0.006, 0, oy + H * 0.088, D / 2 + 0.006, oled, false);
      }
      return g;
    }

    if (f.key === "wineFridge") {
      addBox(g, W - 0.02, H - 0.04, 0.022, 0, H / 2, D / 2 - 0.01, darkGlass);
      const rackWood = woodMat("#9c6f44", 0.5, track);
      for (let r = 0; r < 4; r++) {
        addBox(g, W - 0.08, 0.018, D * 0.68, 0, H * (0.22 + r * 0.18), 0, rackWood);
      }
      addBox(g, 0.014, H * 0.58, 0.026, W * 0.4, H / 2, D / 2 + 0.014, chrome, false);
      return g;
    }

    if (f.key === "dishwasher") {
      addBox(g, W - 0.01, H - 0.06, 0.022, 0, (H - 0.06) / 2 + 0.05, D / 2 - 0.01, titanium);
      addBox(g, W * 0.78, 0.014, 0.026, 0, H - 0.09, D / 2 + 0.014, chrome, false);
      addBox(g, 0.14, 0.018, 0.006, W * 0.26, H - 0.04, D / 2 + 0.004, oled, false);
      return g;
    }

    // French 4-door / Side-by-side embedded refrigerator with ice/water hub
    const upperH = f.key === "fridgeFrench" ? H * 0.56 : H - 0.06;
    const upperY = H - upperH / 2 - 0.01;
    const halfW = (W - 0.018) / 2;
    addHingedDoorLeaf(g, halfW, upperH, 0.028, -halfW / 2 - 0.003, upperY, D / 2 - 0.014, "left", titanium, chrome, isOpen);
    addHingedDoorLeaf(g, halfW, upperH, 0.028, halfW / 2 + 0.003, upperY, D / 2 - 0.014, "right", titanium, chrome, false);
    // Ice/water touch alcove on left upper door
    addBox(g, Math.min(0.18, halfW * 0.48), 0.24, 0.01, -halfW * 0.48, H * 0.64, D / 2 + 0.004, darkCarcass, false);
    addBox(g, Math.min(0.12, halfW * 0.34), 0.028, 0.012, -halfW * 0.48, H * 0.73, D / 2 + 0.006, oled, false);

    if (f.key === "fridgeFrench") {
      const drawerH = (H - upperH - 0.06) / 2;
      for (let dIdx = 0; dIdx < 2; dIdx++) {
        const dy = 0.03 + drawerH * (dIdx + 0.5);
        addBox(g, W - 0.016, drawerH - 0.012, 0.028, 0, dy, D / 2 - 0.014, titanium);
        addBox(g, W * 0.62, 0.014, 0.024, 0, dy + drawerH * 0.28, D / 2 + 0.012, chrome, false);
      }
    }
    return g;
  }

  if (["lockers", "petStorageCabinet", "changingTable", "laundryCabinet", "utilityCabinet"].includes(f.key)) {
    const g = new THREE.Group();
    const body = mat(f.key === "lockers" ? "#dce2e8" : baseColor, 0.42, f.key === "lockers" ? 0.55 : 0.06, track);
    const top = stoneMat("#f5f2ec", 0.34, track);
    const handle = mat("#334155", 0.32, 0.78, track);
    const glass = mat("#dbe7f0", 0.08, 0.2, track, { transparent: true, opacity: 0.28 });

    addBox(g, W, H - 0.032, D, 0, (H - 0.032) / 2, 0, body);
    addBox(g, W + 0.012, 0.032, D + 0.012, 0, H - 0.016, 0, top);
    const cols = W >= 0.95 ? 3 : 2;
    const rows = f.key === "lockers" ? 2 : 1;
    const cw = (W - 0.024) / cols;
    const rh = (H - 0.08) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = -W / 2 + 0.012 + cw * (c + 0.5);
        const cy = 0.04 + rh * (r + 0.5);
        addBox(g, cw - 0.008, rh - 0.012, 0.014, cx, cy, D / 2 + 0.004, body);
        addBox(g, 0.012, 0.12, 0.02, cx + cw * 0.34, cy, D / 2 + 0.016, handle, false);
        if (f.key === "lockers" && r === 1) {
          addBox(g, cw * 0.58, rh * 0.36, 0.016, cx, cy + rh * 0.16, D / 2 + 0.006, glass, false);
        }
      }
    }
    if (f.key === "changingTable") {
      const pad = mat("#faf7f2", 0.82, 0.0, track);
      addBox(g, W * 0.86, 0.06, D * 0.82, 0, H + 0.03, 0, pad);
    }
    return g;
  }

  // Bespoke Italian architectural millwork for wardrobes, bookcases & sideboards
  if (isOpen) return null;

  if (["wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe", "cabSlide", "cabTall"].includes(f.key) || f.type === "wardrobe" || f.type === "cabSlide") {
    const g = new THREE.Group();
    const rawHex = f.color || "#e8e2d7";
    const carcassMat = woodMat("#6e533d", 0.52, track);
    const doorMat = mat(rawHex, 0.38, 0.03, track);
    const plinthMat = mat("#2c2926", 0.72, 0.12, track);
    const pullMat = mat("#b59764", 0.26, 0.86, track);

    const plinthH = Math.min(0.075, H * 0.04);
    addBox(g, W - 0.016, plinthH, D - 0.035, 0, plinthH / 2, -0.01, plinthMat);
    const bodyH = H - plinthH;
    const bodyY = plinthH + bodyH / 2;
    addBox(g, W, bodyH, D - 0.018, 0, bodyY, -0.009, carcassMat);

    const leaves = W >= 2.1 ? 4 : W >= 1.35 ? 3 : 2;
    const leafW = (W - 0.024) / leaves;
    const doorH = bodyH - 0.024;
    for (let i = 0; i < leaves; i++) {
      const lx = -W / 2 + 0.012 + leafW * (i + 0.5);
      addHingedDoorLeaf(
        g,
        leafW,
        doorH,
        0.018,
        lx,
        bodyY,
        D / 2 - 0.009,
        i % 2 === 0 ? "left" : "right",
        doorMat,
        pullMat,
        false,
      );
    }
    return g;
  }

  if (["bookcase", "bookshelf", "displayCabinet", "collectibleCabinet", "wineCabinet"].includes(f.key) || f.type === "bookcase") {
    const g = new THREE.Group();
    const woodHex = f.color && f.color !== "#ffffff" ? f.color : "#7a583d";
    const frameMat = woodMat(woodHex, 0.5, track);
    const backMat = mat("#2c2520", 0.84, 0.02, track);
    const ledMat = mat("#fff3d6", 0.25, 0.0, track, {
      emissive: new THREE.Color("#ffdca2"),
      emissiveIntensity: 1.35,
    });
    ledMat.userData.isAmbientLightStrip = true;
    const glassMat = mat("#dce6ee", 0.08, 0.18, track, { transparent: true, opacity: 0.22 });
    const bookColors = ["#d6cfc2", "#475569", "#8c583a", "#cbd5e1", "#3f4d43", "#b89b72"];

    const plinthH = 0.065;
    const t = 0.024;
    addBox(g, W - 0.01, plinthH, D - 0.025, 0, plinthH / 2, -0.008, backMat);
    addBox(g, W, H - plinthH, 0.018, 0, plinthH + (H - plinthH) / 2, -D / 2 + 0.009, backMat);
    addBox(g, t, H - plinthH, D, -W / 2 + t / 2, plinthH + (H - plinthH) / 2, 0, frameMat);
    addBox(g, t, H - plinthH, D, W / 2 - t / 2, plinthH + (H - plinthH) / 2, 0, frameMat);
    addBox(g, W, t, D, 0, H - t / 2, 0, frameMat);
    addBox(g, W, t, D, 0, plinthH + t / 2, 0, frameMat);

    const lowerH = (H - plinthH) * 0.32;
    addBox(g, W - t * 2 - 0.006, lowerH, 0.018, 0, plinthH + lowerH / 2, D / 2 - 0.01, frameMat);
    const shelves = 4;
    const startY = plinthH + lowerH;
    const spanH = H - t - startY;
    for (let s = 0; s < shelves; s++) {
      const sy = startY + (spanH * s) / shelves;
      addBox(g, W - t * 2, 0.02, D - 0.022, 0, sy, 0, frameMat);
      addBox(g, W - t * 2 - 0.04, 0.006, 0.01, 0, sy + spanH / shelves - 0.018, D * 0.18, ledMat, false);
      const clusterSide = s % 2 === 0 ? -1 : 1;
      for (let b = 0; b < 4; b++) {
        const bw = 0.026;
        const bh = Math.min(0.22, (spanH / shelves) * (0.58 + (b % 3) * 0.1));
        const bx = clusterSide * (W * 0.24) + (b - 1.5) * 0.03;
        const bMat = mat(bookColors[(s * 3 + b) % bookColors.length], 0.72, 0.02, track);
        addBox(g, bw, bh, Math.min(0.19, D * 0.56), bx, sy + 0.01 + bh / 2, 0, bMat, false);
      }
      const vaseMat = mat(s % 2 === 0 ? "#ebe6dc" : "#c8b398", 0.42, 0.05, track);
      addCyl(g, 0.038, 0.052, Math.min(0.16, (spanH / shelves) * 0.48), -clusterSide * (W * 0.22), sy + 0.09, 0, vaseMat, 14);
    }
    if (["displayCabinet", "collectibleCabinet", "wineCabinet"].includes(f.key)) {
      addBox(g, W - t * 2, H - t - startY, 0.008, 0, startY + (H - t - startY) / 2, D / 2 - 0.006, glassMat, false);
    }
    return g;
  }

  if (["sideboard", "shoeCabinet", "cabShoe", "cabSideboard", "hallCabinet"].includes(f.key) || ["sideboard", "shoeCabinet"].includes(f.type)) {
    const g = new THREE.Group();
    const stoneTop = stoneMat("#f1ede5", 0.28, track);
    const woodBody = woodMat(f.color || "#8a6849", 0.5, track);
    const plinth = mat("#262320", 0.78, 0.12, track);
    const brass = mat("#b89a66", 0.28, 0.85, track);
    const plinthH = 0.075;
    const topH = 0.028;
    const bodyH = Math.max(0.2, H - plinthH - topH);
    addBox(g, W - 0.04, plinthH, D - 0.05, 0, plinthH / 2, -0.01, plinth);
    addBox(g, W, bodyH, D - 0.016, 0, plinthH + bodyH / 2, -0.008, woodBody);
    addBox(g, W + 0.012, topH, D + 0.012, 0, H - topH / 2, 0, stoneTop);
    const doors = W >= 1.4 ? 3 : 2;
    const dw = (W - 0.02) / doors;
    for (let i = 0; i < doors; i++) {
      const dx = -W / 2 + 0.01 + dw * (i + 0.5);
      addHingedDoorLeaf(
        g,
        dw,
        bodyH - 0.02,
        0.016,
        dx,
        plinthH + bodyH / 2,
        D / 2 - 0.008,
        i % 2 === 0 ? "left" : "right",
        woodBody,
        brass,
        false,
      );
    }
    return g;
  }

  return null;
}
