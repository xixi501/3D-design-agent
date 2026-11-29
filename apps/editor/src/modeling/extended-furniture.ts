/**
 * Lightweight procedural PBR 3D builders for V5 extended catalog items that do
 * not require a dedicated 13k-tri Hero GLB (wall pegboard, acoustic panels,
 * RGB light bar, streaming mic, weight bench, pull-up station, cat litter box,
 * pet feeder, changing table, laundry cabinet, drying rack, storage shelf,
 * robot vacuum dock, record player, etc.).
 *
 * Returns null for any key not handled here so ThreeView falls back to Ov().
 */
import * as THREE from "three";
import type { Furniture } from "../../../../packages/scene-core/src/index.js";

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

function addBox(
  g: THREE.Group,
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
  g: THREE.Group,
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  seg = 16,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export function buildExtendedFurniture3D(
  f: Furniture,
  track?: (m: THREE.Material) => void,
): THREE.Group | null {
  const W = (f.w || 600) / 1000;
  const D = (f.d || 400) / 1000;
  const H = (f.h || 700) / 1000;
  const baseColor = f.color || "#3a3f47";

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
      // Stand base + vertical stem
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
      // Keyboard + mouse pad in front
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

    case "wallPegboard": {
      const g = new THREE.Group();
      const board = mat(baseColor, 0.55, 0.2, track);
      const accent = mat("#1f2329", 0.45, 0.4, track);
      const warm = mat("#c69c6d", 0.5, 0.05, track);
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
      const slat = mat("#8b684c", 0.58, 0.05, track);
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

    case "petStorageCabinet":
    case "changingTable":
    case "laundryCabinet":
    case "utilityCabinet": {
      const g = new THREE.Group();
      const body = mat(baseColor, 0.55, 0.04, track);
      const top = mat("#f5f2ec", 0.38, 0.05, track);
      const handle = mat("#4a4e54", 0.32, 0.72, track);
      addBox(g, W, H - 0.035, D, 0, (H - 0.035) / 2, 0, body);
      addBox(g, W + 0.016, 0.035, D + 0.016, 0, H - 0.0175, 0, top);
      addBox(g, 0.006, H * 0.86, 0.01, 0, H * 0.46, D / 2 + 0.002, handle);
      addBox(g, 0.014, 0.14, 0.022, -0.045, H * 0.58, D / 2 + 0.012, handle);
      addBox(g, 0.014, 0.14, 0.022, 0.045, H * 0.58, D / 2 + 0.012, handle);
      if (f.key === "changingTable") {
        const pad = mat("#faf7f2", 0.82, 0.0, track);
        addBox(g, W * 0.86, 0.06, D * 0.82, 0, H + 0.03, 0, pad);
        addBox(g, W, 0.08, 0.022, 0, H + 0.04, -D / 2 + 0.011, body);
        addBox(g, 0.022, 0.08, D, -W / 2 + 0.011, H + 0.04, 0, body);
        addBox(g, 0.022, 0.08, D, W / 2 - 0.011, H + 0.04, 0, body);
      }
      return g;
    }

    case "nursingCart": {
      const g = new THREE.Group();
      const frame = mat("#e8e2d8", 0.42, 0.3, track);
      const tray = mat("#f6f2eb", 0.48, 0.15, track);
      const wheel = mat("#2c3036", 0.6, 0.2, track);
      for (const sx of [-1, 1]) {
        addCyl(g, 0.012, 0.012, H * 0.92, sx * (W * 0.44), H * 0.48, 0, frame, 10);
        for (const sz of [-1, 1]) {
          addCyl(g, 0.022, 0.022, 0.02, sx * (W * 0.42), 0.022, sz * (D * 0.4), wheel, 10);
        }
      }
      for (const ry of [0.16, 0.48, 0.8]) {
        addBox(g, W * 0.88, 0.07, D * 0.88, 0, H * ry, 0, tray);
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
    case "storageShelf": {
      const g = new THREE.Group();
      const post = mat(f.key === "toyStorageRack" ? "#d6be9c" : "#3a3f47", 0.5, 0.35, track);
      const shelf = mat(f.key === "toyStorageRack" ? "#f4efe6" : "#b89b78", 0.55, 0.08, track);
      const levels = f.key === "toyStorageRack" ? 3 : 5;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(g, 0.032, H, 0.032, sx * (W / 2 - 0.02), H / 2, sz * (D / 2 - 0.02), post);
        }
      }
      for (let i = 0; i < levels; i++) {
        const py = 0.1 + ((H - 0.16) * i) / Math.max(1, levels - 1);
        addBox(g, W - 0.02, 0.028, D - 0.02, 0, py, 0, shelf);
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

    case "robotVacuumDock": {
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
      const walnut = mat("#7b5336", 0.48, 0.06, track);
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

  // Bespoke Italian architectural millwork & sanitary ware upgrades for closed procedural types
  // (replaces stick-leg flat boxes with grounded plinth cabinetry, recessed doors, 3000K shelf LEDs & stone tops)
  if (f.opt?.open) return null;

  if (["wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe", "cabSlide", "cabTall"].includes(f.key) || f.type === "wardrobe" || f.type === "cabSlide") {
    const g = new THREE.Group();
    const rawHex = f.color || "#e8e2d7";
    const carcassMat = mat("#6e533d", 0.54, 0.04, track);
    const doorMat = mat(rawHex, 0.38, 0.03, track);
    const plinthMat = mat("#2c2926", 0.72, 0.12, track);
    const seamMat = mat("#1f1c19", 0.9, 0.05, track);
    const pullMat = mat("#b59764", 0.28, 0.84, track);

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
      addBox(g, leafW - 0.005, doorH, 0.018, lx, bodyY, D / 2 - 0.009, doorMat);
      // Subtle recessed Shaker trim border
      addBox(g, leafW - 0.075, doorH - 0.12, 0.004, lx, bodyY, D / 2 + 0.001, seamMat, false);
      addBox(g, leafW - 0.085, doorH - 0.13, 0.005, lx, bodyY, D / 2 + 0.002, doorMat, false);
      const hx = i % 2 === 0 ? lx + leafW * 0.38 : lx - leafW * 0.38;
      addBox(g, 0.011, Math.min(0.58, doorH * 0.32), 0.02, hx, plinthH + doorH * 0.48, D / 2 + 0.012, pullMat, false);
    }
    return g;
  }

  if (["bookcase", "bookshelf", "displayCabinet", "collectibleCabinet"].includes(f.key) || f.type === "bookcase") {
    const g = new THREE.Group();
    const woodHex = f.color && f.color !== "#ffffff" ? f.color : "#7a583d";
    const frameMat = mat(woodHex, 0.52, 0.04, track);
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

    // Lower closed cabinet base (bottom 32% height) + upper open illuminated shelves
    const lowerH = (H - plinthH) * 0.32;
    addBox(g, W - t * 2 - 0.006, lowerH, 0.018, 0, plinthH + lowerH / 2, D / 2 - 0.01, frameMat);
    const shelves = 4;
    const startY = plinthH + lowerH;
    const spanH = H - t - startY;
    for (let s = 0; s < shelves; s++) {
      const sy = startY + (spanH * s) / shelves;
      addBox(g, W - t * 2, 0.02, D - 0.022, 0, sy, 0, frameMat);
      // Warm 3000K recessed shelf LED strip
      addBox(g, W - t * 2 - 0.04, 0.006, 0.01, 0, sy + (spanH / shelves) - 0.018, D * 0.18, ledMat, false);
      // Curated architectural books & sculptural ceramic vessel per shelf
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
    if (f.key === "displayCabinet" || f.key === "collectibleCabinet") {
      addBox(g, W - t * 2, H - t - startY, 0.008, 0, startY + (H - t - startY) / 2, D / 2 - 0.006, glassMat, false);
    }
    return g;
  }

  if (["sideboard", "shoeCabinet"].includes(f.key) || ["sideboard", "shoeCabinet"].includes(f.type)) {
    const g = new THREE.Group();
    const stoneTop = mat("#f1ede5", 0.32, 0.04, track);
    const woodBody = mat(f.color || "#8a6849", 0.52, 0.04, track);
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
      addBox(g, dw - 0.006, bodyH - 0.02, 0.016, dx, plinthH + bodyH / 2, D / 2 - 0.008, woodBody);
      addBox(g, Math.min(0.14, dw * 0.35), 0.01, 0.016, dx, H - topH - 0.032, D / 2 + 0.008, brass, false);
    }
    return g;
  }

  if (f.key === "vanity" || f.type === "vanity") {
    const g = new THREE.Group();
    const stone = mat("#f5f3ee", 0.26, 0.04, track);
    const cab = mat(f.color || "#8c6d50", 0.52, 0.04, track);
    const ceramic = mat("#ffffff", 0.16, 0.04, track);
    const brass = mat("#bfa270", 0.24, 0.88, track);
    const cabH = H * 0.56;
    const cabY = H * 0.2 + cabH / 2;
    addBox(g, W, cabH, D - 0.02, 0, cabY, -0.01, cab);
    addBox(g, W + 0.016, 0.045, D + 0.016, 0, H * 0.2 + cabH + 0.022, 0, stone);
    // Vessel ceramic washbasin + brass mixer tap
    addCyl(g, Math.min(0.23, W * 0.26), Math.min(0.19, W * 0.22), 0.11, 0, H * 0.2 + cabH + 0.095, 0.02, ceramic, 24);
    addCyl(g, 0.014, 0.016, 0.17, 0, H * 0.2 + cabH + 0.13, -D * 0.26, brass, 12);
    addBox(g, 0.022, 0.016, 0.11, 0, H * 0.2 + cabH + 0.2, -D * 0.2, brass, false);
    return g;
  }

  if (f.key === "toilet" || f.type === "toilet") {
    const g = new THREE.Group();
    const porcelain = mat("#f8f8f6", 0.18, 0.04, track);
    const chrome = mat("#cbd2da", 0.22, 0.86, track);
    // Sleek modern skirted one-piece smart toilet
    addBox(g, W * 0.88, H * 0.92, D * 0.34, 0, H * 0.46, -D * 0.31, porcelain);
    addCyl(g, W * 0.44, W * 0.38, H * 0.54, 0, H * 0.27, D * 0.1, porcelain, 24);
    addCyl(g, W * 0.45, W * 0.44, 0.032, 0, H * 0.555, D * 0.1, porcelain, 24);
    addBox(g, 0.09, 0.008, 0.04, 0, H * 0.925, -D * 0.31, chrome, false);
    return g;
  }

  if (["shower", "showerRoom", "showerScreen"].includes(f.key) || f.type === "shower") {
    const g = new THREE.Group();
    const trayMat = mat("#ece9e2", 0.42, 0.04, track);
    const blackFrame = mat("#23262b", 0.34, 0.72, track);
    const glass = mat("#dbe8f0", 0.06, 0.15, track, { transparent: true, opacity: 0.2, side: THREE.DoubleSide });
    const chrome = mat("#c8cfd6", 0.2, 0.88, track);
    addBox(g, W, 0.045, D, 0, 0.0225, 0, trayMat);
    // Minimalist black-framed tempered glass walk-in screen
    addBox(g, W, H - 0.06, 0.012, 0, H / 2 + 0.01, D / 2 - 0.015, glass, false);
    addBox(g, W, 0.024, 0.024, 0, H - 0.02, D / 2 - 0.015, blackFrame, false);
    addBox(g, 0.024, H - 0.04, 0.024, -W / 2 + 0.012, H / 2, D / 2 - 0.015, blackFrame, false);
    addBox(g, 0.024, H - 0.04, 0.024, W / 2 - 0.012, H / 2, D / 2 - 0.015, blackFrame, false);
    // Overhead rainfall shower riser & disc head
    addCyl(g, 0.011, 0.011, H * 0.72, 0, H * 0.54, -D / 2 + 0.05, chrome, 10);
    addBox(g, 0.02, 0.02, 0.34, 0, H * 0.89, -D / 2 + 0.21, chrome, false);
    addCyl(g, 0.13, 0.13, 0.014, 0, H * 0.875, -D / 2 + 0.35, chrome, 20);
    return g;
  }

  return null;
}
