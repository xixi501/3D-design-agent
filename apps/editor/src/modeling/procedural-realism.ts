import * as THREE from "three";
import type { Furniture } from "../../../../packages/scene-core/src/index.js";
import { applySurfaceRecipe } from "./surface-materials.js";

const proceduralTextureCache = new Map<string, THREE.CanvasTexture>();

export function woodGrainTexture(baseHex: string): THREE.CanvasTexture {
  const key = `wood:${baseHex.toLowerCase()}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  // Neutralize muddy tones slightly and paint rich directional architectural veneer fibers
  const fill = new THREE.Color().setHSL(hsl.h, Math.min(hsl.s, 0.42), Math.max(0.24, Math.min(0.76, hsl.l)));
  ctx.fillStyle = `#${fill.getHexString()}`;
  ctx.fillRect(0, 0, 512, 512);

  let seed = 0x5f3759df ^ parseInt(fill.getHexString(), 16);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 220; i++) {
    const x = rand() * 512;
    const width = 1.2 + rand() * 5.5;
    const dark = rand() > 0.44;
    const delta = dark ? -(0.04 + rand() * 0.09) : 0.03 + rand() * 0.06;
    const stripe = new THREE.Color().setHSL(
      hsl.h + (rand() - 0.5) * 0.015,
      Math.min(0.46, hsl.s + (dark ? 0.04 : -0.02)),
      Math.max(0.12, Math.min(0.88, hsl.l + delta)),
    );
    ctx.fillStyle = `#${stripe.getHexString()}`;
    ctx.globalAlpha = 0.24 + rand() * 0.34;
    ctx.fillRect(x, 0, width, 512);
  }

  // Subtle fine wood pores
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = "#2b1d12";
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 140; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 18 + rand() * 64;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 3, y + len * 0.33, x + (rand() - 0.5) * 3, y + len * 0.66, x, y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.8, 1.8);
  tex.anisotropy = 4;
  proceduralTextureCache.set(key, tex);
  return tex;
}

export function sinteredStoneTexture(baseHex: string): THREE.CanvasTexture {
  const key = `stone:${baseHex.toLowerCase()}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  const warmTop = new THREE.Color().setHSL(
    hsl.s < 0.04 ? 0.1 : hsl.h,
    Math.max(0.06, Math.min(0.14, hsl.s)),
    Math.min(0.87, Math.max(0.74, hsl.l * 0.94)),
  );
  ctx.fillStyle = `#${warmTop.getHexString()}`;
  ctx.fillRect(0, 0, 512, 512);

  let seed = 0x243f6a88 ^ parseInt(warmTop.getHexString(), 16);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft travertine / sintered stone organic clouds & veins
  for (let i = 0; i < 42; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const r = 36 + rand() * 110;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, "rgba(155, 144, 130, 0.09)");
    g.addColorStop(1, "rgba(155, 144, 130, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.strokeStyle = "rgba(132, 121, 108, 0.22)";
  for (let i = 0; i < 11; i++) {
    ctx.lineWidth = 0.7 + rand() * 1.4;
    ctx.beginPath();
    let x = rand() * 512;
    let y = rand() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += 36 + rand() * 44;
      y += (rand() - 0.45) * 42;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  proceduralTextureCache.set(key, tex);
  return tex;
}

function wovenRugTexture(baseHex: string): THREE.CanvasTexture {
  const key = `rug:${baseHex.toLowerCase()}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  const warmBg = new THREE.Color().setHSL(
    hsl.s < 0.04 ? 0.095 : hsl.h,
    Math.max(0.08, Math.min(0.22, hsl.s || 0.12)),
    Math.max(0.72, Math.min(0.89, hsl.l)),
  );
  ctx.fillStyle = `#${warmBg.getHexString()}`;
  ctx.fillRect(0, 0, 512, 512);

  let seed = 0x9e3779b9 ^ parseInt(warmBg.getHexString(), 16);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Boucle / linen weave threads (horizontal & vertical slubs)
  for (let y = 0; y < 512; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(115, 102, 86, 0.075)" : "rgba(255, 252, 246, 0.14)";
    ctx.fillRect(0, y, 512, 1.4);
  }
  for (let x = 0; x < 512; x += 4) {
    ctx.fillStyle = rand() > 0.45 ? "rgba(110, 98, 82, 0.055)" : "rgba(255, 252, 246, 0.10)";
    ctx.fillRect(x, 0, 1.5, 512);
  }
  // Subtle speckled yarn texture
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(120, 108, 92, 0.08)" : "rgba(255, 253, 249, 0.12)";
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2);
  }
  // Soft woven architectural inset border frame
  ctx.strokeStyle = "rgba(128, 114, 96, 0.24)";
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.strokeStyle = "rgba(128, 114, 96, 0.14)";
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 440, 440);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  proceduralTextureCache.set(key, tex);
  return tex;
}

function galleryArtworkTexture(styleId: string, variantIdx: number): THREE.CanvasTexture {
  const key = `art:${styleId}:${variantIdx}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext("2d")!;

  // Warm museum cotton mat board
  ctx.fillStyle = "#f4f0e8";
  ctx.fillRect(0, 0, 512, 640);
  // Subtle recessed inner canvas
  const pad = 42;
  const aw = 512 - pad * 2;
  const ah = 640 - pad * 2;
  ctx.fillStyle = styleId === "chinese" ? "#ede6d8" : "#e8e1d5";
  ctx.fillRect(pad, pad, aw, ah);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, aw, ah);
  ctx.clip();

  if (styleId === "chinese") {
    // Misty ink-wash mountain layers + warm vermilion seal
    const layers = [
      { y: 310, col: "rgba(105, 112, 110, 0.28)", amp: 65, freq: 0.011 },
      { y: 390, col: "rgba(74, 82, 82, 0.42)", amp: 52, freq: 0.014 },
      { y: 475, col: "rgba(48, 52, 52, 0.68)", amp: 44, freq: 0.018 },
    ];
    for (const [li, L] of layers.entries()) {
      ctx.fillStyle = L.col;
      ctx.beginPath();
      ctx.moveTo(pad, pad + ah);
      for (let x = 0; x <= aw; x += 8) {
        const py = L.y + Math.sin(x * L.freq + variantIdx * 1.9 + li) * L.amp + Math.cos(x * L.freq * 2.1) * 18;
        ctx.lineTo(pad + x, py);
      }
      ctx.lineTo(pad + aw, pad + ah);
      ctx.closePath();
      ctx.fill();
    }
    // Warm sun & seal stamp
    ctx.fillStyle = "rgba(196, 128, 72, 0.55)";
    ctx.beginPath();
    ctx.arc(pad + aw * (0.28 + (variantIdx % 3) * 0.2), pad + 135, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a33c2e";
    ctx.fillRect(pad + aw - 52, pad + ah - 58, 18, 18);
  } else if (styleId === "cream" || styleId === "japanese" || styleId === "nordic") {
    // Organic wabi-sabi plaster arches & botanical branch
    ctx.fillStyle = variantIdx % 2 === 0 ? "#d9cbb8" : "#cfc2b0";
    ctx.beginPath();
    ctx.arc(pad + aw * 0.52, pad + ah * 0.56, 155, Math.PI, 0);
    ctx.lineTo(pad + aw * 0.52 + 155, pad + ah);
    ctx.lineTo(pad + aw * 0.52 - 155, pad + ah);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#5c4d3e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pad + 60, pad + ah - 20);
    ctx.bezierCurveTo(pad + 150, pad + ah - 180, pad + 260, pad + 220, pad + aw - 75, pad + 120);
    ctx.stroke();

    ctx.fillStyle = "rgba(104, 118, 92, 0.72)";
    for (let i = 0; i < 6; i++) {
      const lx = pad + 135 + i * 44;
      const ly = pad + ah - 140 - i * 54;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate((i % 2 === 0 ? -0.55 : 0.45) + variantIdx * 0.15);
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Contemporary architectural Bauhaus textured relief (warm sand, terracotta, charcoal, travertine)
    const palettes = [
      ["#d4c4ae", "#9d6e4c", "#2d3033", "#ede7dc"],
      ["#c9bca9", "#5c6b63", "#36332f", "#efeae0"],
      ["#d8cbb9", "#b37c55", "#3d4245", "#f0ebe2"],
    ];
    const p = palettes[variantIdx % palettes.length];
    ctx.fillStyle = p[3];
    ctx.fillRect(pad, pad, aw, ah);
    ctx.fillStyle = p[0];
    ctx.fillRect(pad + 34, pad + 44, aw * 0.62, ah * 0.58);
    ctx.fillStyle = p[1];
    ctx.beginPath();
    ctx.arc(pad + aw * 0.66, pad + ah * 0.62, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p[2];
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(pad + aw * 0.36, pad + ah * 0.36, 76, 0.15 * Math.PI, 1.35 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = p[2];
    ctx.fillRect(pad + 64, pad + ah - 110, aw * 0.48, 12);
  }
  ctx.restore();

  // Thin shadow bevel around inner art window
  ctx.strokeStyle = "rgba(40, 34, 28, 0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, aw, ah);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  proceduralTextureCache.set(key, tex);
  return tex;
}

const CABINET_TYPES = new Set([
  "wardrobe",
  "cabSlide",
  "tvCabinet",
  "shoeCabinet",
  "sideboard",
  "dresser",
  "cabinet",
  "consoleTable",
  "displayCabinet",
  "vanity",
  "counter",
  "lCounter",
  "pantryCounter",
  "kitchenIsland",
]);

const WOOD_FURNITURE_TYPES = new Set([
  "tvCabinet",
  "wardrobe",
  "cabSlide",
  "shoeCabinet",
  "sideboard",
  "dresser",
  "cabinet",
  "consoleTable",
  "bookshelf",
  "bookcase",
  "bookshelfLow",
  "shelf",
  "desk",
  "officeDesk",
  "diningTable",
  "coffeeTable",
  "teaTable",
  "nightstand",
  "chair",
  "stool",
  "bed",
]);

const STONE_TOP_TYPES = new Set([
  "tvCabinet",
  "counter",
  "lCounter",
  "pantryCounter",
  "kitchenIsland",
  "vanity",
  "sideboard",
  "consoleTable",
  "coffeeTable",
  "diningTable",
]);

function luminance(c: THREE.Color) {
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
}

/**
 * Upgrade procedural Three.js furniture meshes from flat untextured CAD blocks into
 * multi-material architectural millwork (differentiating OLED screens, sintered stone tops,
 * directional wood grain, satin matte lacquer doors, brushed metal pulls & reveal lines).
 */
export function upgradeProceduralFurnitureRealism(
  group: THREE.Group,
  f: Furniture,
  imageTexture: (file: string) => THREE.Texture,
  trackMaterial: (m: THREE.Material) => void,
  lowCost = false,
) {
  const fH = Math.max(0.1, f.h / 1000);
  const fW = Math.max(0.1, f.w / 1000);
  const fD = Math.max(0.1, f.d / 1000);

  // Special-case upgrade A: Replace solid opaque curtain wall with realistic parted side drapes + translucent sheer center
  if (f.type === "curtain" || f.key === "curtain" || f.key === "sheer") {
    rebuildLayeredCurtain(group, f, fW, fH, fD, imageTexture, trackMaterial, lowCost);
    return;
  }

  // Special-case upgrade B: Architectural fluted wood slat accent wall panel
  if (f.type === "wallPanel" || f.key === "wallPanel") {
    rebuildFlutedWallPanel(group, f, fW, fH, fD, imageTexture, trackMaterial, lowCost);
    return;
  }

  group.updateMatrixWorld(true);
  const invGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let artCanvasIdx = Math.abs(
    Array.from(f.id || f.key || "a").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
  ) % 3;

  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.isOverlay) return;
    const originals = Array.isArray(obj.material) ? obj.material : [obj.material];

    box.setFromObject(obj).applyMatrix4(invGroup);
    box.getSize(size);
    const isThinHorizontalSlab = size.y > 0.008 && size.y < 0.09 && size.x > 0.35 && size.z > 0.22;
    const nearTop = box.max.y >= fH * 0.74 || (f.type === "tvCabinet" && box.max.y >= fH * 0.55 && box.max.y <= fH * 1.05);

    const upgraded = originals.map((orig) => {
      if (!(orig instanceof THREE.MeshStandardMaterial)) return orig;
      const mat = orig.clone();
      trackMaterial(mat);
      const lum = luminance(mat.color);

      // 1) Sleek OLED TV / monitor screen panel (never apply wood grain to dark screens!)
      const isScreenPanel =
        (f.type === "tvCabinet" || /tv|screen|monitor|proj/i.test(f.type + f.key)) &&
        lum < 0.14 &&
        size.y > 0.28 &&
        Math.min(size.x, size.z) < 0.09;
      if (isScreenPanel) {
        mat.color.set("#14171c");
        mat.roughness = 0.14;
        mat.metalness = 0.16;
        mat.envMapIntensity = 0.95;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 2a) Curated gallery framed artworks (replace flat solid blue/beige blocks with style-matched artwork prints)
      if ((f.type === "wallArt" || f.key === "wallArt" || f.key === "wallArt3") && lum > 0.24 && size.y > 0.22 && size.x > 0.18) {
        const styleKey = String(f.opt?.style || "modern").toLowerCase();
        mat.map = galleryArtworkTexture(styleKey, artCanvasIdx++);
        mat.color.set("#ffffff");
        mat.roughness = 0.74;
        mat.metalness = 0.0;
        mat.envMapIntensity = 0.35;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 2b) Woven boucle / linen rugs & doormats
      if (f.type === "rug" || f.type === "rugRound" || f.key === "rug" || f.key === "roundRug" || f.key === "doormat") {
        const hex = `#${mat.color.getHexString()}`;
        mat.map = wovenRugTexture(hex);
        mat.color.set("#ffffff");
        mat.normalMap = imageTexture("fabric_pattern_07_nor_gl_1k.jpg");
        mat.normalScale.set(0.32, 0.32);
        mat.roughness = 0.96;
        mat.metalness = 0.0;
        mat.envMapIntensity = 0.28;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 2c) Backlit sleek bathroom mirror cabinet glass
      if (f.type === "mirrorCabinet" && lum > 0.55) {
        mat.color.set("#dce4ea");
        mat.roughness = 0.08;
        mat.metalness = 0.88;
        mat.envMapIntensity = 1.15;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 2d) Warm glowing floor lamp shade when switched on
      if ((f.type === "floorLamp" || f.key === "floorLamp") && f.opt?.on !== false && lum > 0.65 && box.max.y >= fH * 0.62) {
        mat.color.set("#fff4df");
        mat.emissive.set("#ffdca0");
        mat.emissiveIntensity = 1.15;
        mat.roughness = 0.82;
        mat.envMapIntensity = 0.45;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 2e) Transparent / glass panels
      if (mat.transparent || (mat as THREE.MeshPhysicalMaterial).transmission > 0.01) {
        mat.roughness = 0.08;
        mat.envMapIntensity = 0.95;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 3) Brushed metal hardware / legs / appliances
      if (mat.metalness >= 0.45 || ["fridge", "fridgeDouble", "washer"].includes(f.type)) {
        mat.normalMap = imageTexture("metal_plate_nor_gl_1k.jpg");
        mat.normalScale.set(0.08, 0.08);
        mat.metalness = mat.metalness >= 0.45 ? 0.84 : 0.48;
        mat.roughness = mat.metalness >= 0.7 ? 0.28 : 0.36;
        mat.envMapIntensity = 0.88;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 4) Sintered stone / travertine countertop slabs on cabinetry & tables
      if (STONE_TOP_TYPES.has(f.type) && isThinHorizontalSlab && nearTop && lum > 0.62) {
        const hex = `#${mat.color.getHexString()}`;
        if (!mat.map) {
          mat.map = sinteredStoneTexture(hex);
          mat.color.set("#ffffff");
        }
        mat.normalMap = imageTexture("marble_01_nor_gl_1k.jpg");
        mat.roughnessMap = imageTexture("marble_01_rough_1k.jpg");
        mat.normalScale.set(0.14, 0.14);
        mat.roughness = 0.36;
        mat.metalness = 0.02;
        mat.envMapIntensity = 0.74;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 5) Architectural wood veneer & satin matte lacquer millwork
      if (WOOD_FURNITURE_TYPES.has(f.type) || CABINET_TYPES.has(f.type)) {
        const isWarmMatteLacquer = lum > 0.72 && (f.type === "wardrobe" || f.type === "cabSlide" || f.type === "vanity" || f.type === "counter" || f.type === "shoeCabinet");
        if (isWarmMatteLacquer) {
          // Soft satin Italian skin-touch lacquer (warm off-white/greige, never stark hospital white)
          mat.color.multiply(new THREE.Color("#f3efe8"));
          mat.normalMap = imageTexture("painted_plaster_wall_nor_gl_1k.jpg");
          mat.normalScale.set(0.05, 0.05);
          mat.roughness = 0.38;
          mat.metalness = 0.03;
          mat.envMapIntensity = 0.68;
          mat.userData.tunedEnv = true;
          return mat;
        }
        // Rich architectural wood veneer grain
        if (!mat.map && lum >= 0.12) {
          const hex = `#${mat.color.getHexString()}`;
          mat.map = woodGrainTexture(hex);
          mat.color.set("#ffffff");
        }
        mat.normalMap = imageTexture("wood_floor_nor_gl_1k.jpg");
        mat.roughnessMap = imageTexture("wood_floor_rough_1k.jpg");
        mat.normalScale.set(0.18, 0.18);
        mat.roughness = 0.62;
        mat.metalness = 0.02;
        mat.envMapIntensity = 0.62;
        mat.userData.tunedEnv = true;
        return mat;
      }

      // 6) Fallback to existing surface recipe with preserved env tuning
      applySurfaceRecipe(f, mat, imageTexture);
      mat.userData.tunedEnv = true;
      return mat;
    });

    obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
  });

  // Add real warm 2800K ambient glow pool to procedural floor lamps when switched on
  if ((f.type === "floorLamp" || f.key === "floorLamp") && f.opt?.on !== false) {
    const lampLight = new THREE.PointLight("#ffdba0", 3.8, 5.4, 1.65);
    lampLight.userData.baseIntensity = 3.8;
    lampLight.userData.isInteriorLamp = true;
    lampLight.position.set(0, Math.max(1.2, fH * 0.84), 0);
    lampLight.castShadow = false;
    group.add(lampLight);
  }

  // Add subtle warm backlit halo behind bathroom mirror cabinets
  if (f.type === "mirrorCabinet") {
    const haloMat = new THREE.MeshStandardMaterial({
      color: "#fff5e2",
      emissive: "#ffdca8",
      emissiveIntensity: 1.4,
      roughness: 0.5,
    });
    trackMaterial(haloMat);
    const halo = new THREE.Mesh(new THREE.BoxGeometry(fW + 0.025, fH + 0.025, 0.012), haloMat);
    halo.position.set(0, fH / 2, -fD / 2 + 0.008);
    halo.userData.fid = f.id;
    halo.userData.collection = "furniture";
    group.add(halo);
  }

  // Add subtle Italian millwork reveal shadow lines, toe-kick recess & slim brushed-metal pulls
  // on closed procedural cabinets so custom-width wardrobes/TV consoles never read as raw blocks.
  if (
    !f.opt?.open &&
    !f.cab &&
    ["wardrobe", "cabSlide", "shoeCabinet", "sideboard", "tvCabinet", "dresser", "vanity"].includes(f.type) &&
    fW >= 0.6 &&
    fH >= 0.38
  ) {
    addCabinetMillworkDetails(group, f, fW, fH, fD, trackMaterial);
  }
}

/** Rebuild flat curtain box into architectural parted linen side drapes + translucent sheer center gauze. */
function rebuildLayeredCurtain(
  group: THREE.Group,
  f: Furniture,
  w: number,
  h: number,
  d: number,
  imageTexture: (file: string) => THREE.Texture,
  trackMaterial: (m: THREE.Material) => void,
  lowCost = false,
) {
  for (const child of [...group.children]) {
    if (child instanceof THREE.Mesh && !child.geometry.userData.shared) {
      child.geometry.dispose();
    }
    group.remove(child);
  }
  const railMat = new THREE.MeshStandardMaterial({
    color: "#2b2f33",
    roughness: 0.38,
    metalness: 0.72,
  });
  const drapeHex = f.color || "#ebe4d8";
  const drapeMat = new THREE.MeshStandardMaterial({
    color: drapeHex,
    ...(lowCost
      ? {}
      : {
          normalMap: imageTexture("fabric_pattern_07_nor_gl_1k.jpg"),
          normalScale: new THREE.Vector2(0.28, 0.28),
        }),
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.42,
  });
  drapeMat.userData.tunedEnv = true;
  // V7: Curtains default to parted-open revealing window mullions & daylight unless explicitly closed (opt.on === false or opt.open === false)
  const isOpen = f.opt?.open === true || (f.opt?.open === undefined && f.opt?.on !== false);
  const sheerMat = new THREE.MeshStandardMaterial({
    color: "#fcfaf4",
    ...(lowCost
      ? {}
      : {
          normalMap: imageTexture("fabric_pattern_07_nor_gl_1k.jpg"),
          normalScale: new THREE.Vector2(0.14, 0.14),
        }),
    roughness: 0.94,
    metalness: 0,
    transparent: true,
    opacity: isOpen ? (f.key === "sheer" ? 0.2 : 0.14) : (f.key === "sheer" ? 0.36 : 0.32),
    emissive: new THREE.Color("#fff9ec"),
    emissiveIntensity: isOpen ? 0.18 : 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  sheerMat.userData.tunedEnv = true;
  trackMaterial(railMat);
  trackMaterial(drapeMat);
  trackMaterial(sheerMat);

  // Minimalist matte charcoal curtain track
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.026, 0.032), railMat);
  rail.position.set(0, h - 0.015, 0);
  rail.castShadow = false;
  group.add(rail);

  // Translucent center sheer gauze as ONE single undulating mesh (replaces 12+ draw calls!)
  const sideRatio = f.key === "sheer" ? (isOpen ? 0.11 : 0.22) : (isOpen ? 0.14 : 0.34);
  const sideW = Math.max(0.22, w * sideRatio);
  const sheerW = Math.max(0.2, w - sideW * 1.4);
  const sheerSegs = Math.max(10, Math.min(24, Math.round(sheerW / 0.12)));
  const sheerGeo = new THREE.PlaneGeometry(sheerW, h - 0.04, sheerSegs, 1);
  const pos = sheerGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    pos.setZ(i, Math.sin((vx / Math.max(0.1, sheerW)) * Math.PI * 10) * 0.014 - 0.025);
  }
  sheerGeo.computeVertexNormals();
  const sheerMesh = new THREE.Mesh(sheerGeo, sheerMat);
  sheerMesh.position.set(0, (h - 0.04) / 2 + 0.015, 0);
  sheerMesh.castShadow = false;
  group.add(sheerMesh);

  // Softly pleated parted linen drapes batched into ONE single InstancedMesh (20+ draw calls -> 1!)
  const pleatsPerSide = Math.max(4, Math.min(8, Math.round(sideW / 0.11)));
  const pleatW = sideW / pleatsPerSide;
  const radius = pleatW * 0.54;
  const pleatGeo = new THREE.CylinderGeometry(radius * 0.92, radius * 1.05, h - 0.04, 8, 1);
  const scaleZ = Math.min(1.4, Math.max(0.65, (d * 0.48) / Math.max(0.03, radius)));
  if (lowCost) {
    // Software WebGL: reuse standard Mesh shader (avoids extra USE_INSTANCING shader compile on SwiftShader!)
    for (const sign of [-1, 1]) {
      const startX = sign < 0 ? -w / 2 : w / 2 - sideW;
      for (let i = 0; i < pleatsPerSide; i++) {
        const px = startX + pleatW * (i + 0.5);
        const pleat = new THREE.Mesh(pleatGeo, drapeMat);
        pleat.position.set(px, (h - 0.04) / 2 + 0.015, 0.022 + (i % 2) * 0.012);
        pleat.scale.set(1.0, 1.0, scaleZ);
        pleat.castShadow = false;
        pleat.receiveShadow = true;
        group.add(pleat);
      }
    }
  } else {
    const totalPleats = pleatsPerSide * 2;
    const drapeInst = new THREE.InstancedMesh(pleatGeo, drapeMat, totalPleats);
    drapeInst.castShadow = false;
    drapeInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const sign of [-1, 1]) {
      const startX = sign < 0 ? -w / 2 : w / 2 - sideW;
      for (let i = 0; i < pleatsPerSide; i++) {
        const px = startX + pleatW * (i + 0.5);
        dummy.position.set(px, (h - 0.04) / 2 + 0.015, 0.022 + (i % 2) * 0.012);
        dummy.scale.set(1.0, 1.0, scaleZ);
        dummy.updateMatrix();
        drapeInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    drapeInst.instanceMatrix.needsUpdate = true;
    group.add(drapeInst);
  }

  group.traverse((obj) => {
    obj.userData.fid = f.id;
    obj.userData.collection = "furniture";
  });
}

/** Rebuild wallPanel into architectural vertical fluted oak/walnut acoustic slat panel (batched InstancedMesh!). */
function rebuildFlutedWallPanel(
  group: THREE.Group,
  f: Furniture,
  w: number,
  h: number,
  d: number,
  imageTexture: (file: string) => THREE.Texture,
  trackMaterial: (m: THREE.Material) => void,
  lowCost = false,
) {
  for (const child of [...group.children]) {
    if (child instanceof THREE.Mesh && !child.geometry.userData.shared) {
      child.geometry.dispose();
    }
    group.remove(child);
  }
  const backingMat = new THREE.MeshStandardMaterial({
    color: "#2a2520",
    roughness: 0.92,
    metalness: 0.02,
  });
  const slatMat = new THREE.MeshStandardMaterial({
    map: woodGrainTexture(f.color || "#b89670"),
    color: "#ffffff",
    ...(lowCost
      ? {}
      : {
          normalMap: imageTexture("wood_floor_nor_gl_1k.jpg"),
          normalScale: new THREE.Vector2(0.16, 0.16),
        }),
    roughness: 0.58,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });
  slatMat.userData.tunedEnv = true;
  trackMaterial(backingMat);
  trackMaterial(slatMat);

  const backDepth = Math.max(0.012, d * 0.4);
  const backing = new THREE.Mesh(new THREE.BoxGeometry(w, h, backDepth), backingMat);
  backing.position.set(0, h / 2, -d / 2 + backDepth / 2);
  backing.castShadow = false;
  backing.receiveShadow = true;
  group.add(backing);

  const slatPitch = 0.062;
  const count = Math.max(6, Math.min(36, Math.floor(w / slatPitch)));
  const slatW = (w / count) * 0.66;
  const slatD = Math.max(0.016, d * 0.58);
  const slatGeo = new THREE.BoxGeometry(slatW, h - 0.02, slatD);
  const slats = new THREE.InstancedMesh(slatGeo, slatMat, count);
  slats.castShadow = false;
  slats.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const sx = -w / 2 + (w / count) * (i + 0.5);
    dummy.position.set(sx, h / 2, -d / 2 + backDepth + slatD / 2);
    dummy.updateMatrix();
    slats.setMatrixAt(i, dummy.matrix);
  }
  slats.instanceMatrix.needsUpdate = true;
  group.add(slats);

  group.traverse((obj) => {
    obj.userData.fid = f.id;
    obj.userData.collection = "furniture";
  });
}

function addCabinetMillworkDetails(
  group: THREE.Group,
  f: Furniture,
  w: number,
  h: number,
  d: number,
  trackMaterial: (m: THREE.Material) => void,
) {
  const revealMat = new THREE.MeshStandardMaterial({
    color: "#221d19",
    roughness: 0.9,
    metalness: 0.05,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: f.opt?.style === "modern" ? "#2e3136" : "#b89a66",
    roughness: 0.26,
    metalness: 0.86,
  });
  handleMat.userData.tunedEnv = true;
  handleMat.envMapIntensity = 0.92;
  trackMaterial(revealMat);
  trackMaterial(handleMat);

  const isLow = f.type === "tvCabinet" || h < 0.95;
  const doorBottom = isLow ? Math.min(0.12, h * 0.22) : 0.07;
  const doorTop = h - (isLow ? 0.032 : 0.024);
  const doorH = Math.max(0.18, doorTop - doorBottom);
  const doorCenterY = doorBottom + doorH / 2;
  const frontZ = d / 2 + 0.0025;

  const leaves = w >= 2.1 ? 4 : w >= 1.35 ? 3 : 2;
  const leafW = w / leaves;

  // Vertical door reveal seams
  for (let i = 1; i < leaves; i++) {
    const x = -w / 2 + leafW * i;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.0045, doorH, 0.003), revealMat);
    seam.position.set(x, doorCenterY, frontZ);
    seam.userData.fid = f.id;
    seam.userData.collection = "furniture";
    group.add(seam);
  }

  // Horizontal reveal seam beneath countertop slab / above toe-kick
  const topReveal = new THREE.Mesh(new THREE.BoxGeometry(w - 0.012, 0.0045, 0.003), revealMat);
  topReveal.position.set(0, doorTop, frontZ);
  topReveal.userData.fid = f.id;
  topReveal.userData.collection = "furniture";
  group.add(topReveal);

  // Slim linear brushed metal handles
  if (isLow) {
    // Sleek horizontal top-edge recessed pulls centered on each drawer/door leaf
    for (let i = 0; i < leaves; i++) {
      const cx = -w / 2 + leafW * (i + 0.5);
      const pullW = Math.min(0.16, leafW * 0.34);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(pullW, 0.01, 0.014), handleMat);
      pull.position.set(cx, doorTop - 0.036, frontZ + 0.006);
      pull.castShadow = true;
      pull.userData.fid = f.id;
      pull.userData.collection = "furniture";
      group.add(pull);
    }
  } else {
    // Tall minimalist vertical linear bar handles near meeting stiles
    const barH = Math.min(0.42, doorH * 0.24);
    const barY = Math.min(1.08, doorCenterY);
    for (let i = 0; i < leaves; i++) {
      const edgeX = i % 2 === 0
        ? -w / 2 + leafW * (i + 1) - 0.038
        : -w / 2 + leafW * i + 0.038;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.01, barH, 0.018), handleMat);
      bar.position.set(edgeX, barY, frontZ + 0.008);
      bar.castShadow = true;
      bar.userData.fid = f.id;
      bar.userData.collection = "furniture";
      group.add(bar);
    }
  }
}
