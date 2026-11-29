import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { catalog } from "../packages/scene-core/src/index.js";

const RETIRED_IDS = new Set([
  "coffee-table-01", // Pitch-black Victorian carved cabriole coffee table
  "dining-table-01", // Crooked plaid tablecloth table
  "chair-01",        // Heavy dark vintage tufted leather chair
  "chair-02",        // Gothic church pointed-arch wooden chair (caught by VLM audit)
  "bed-01",          // Rusty iron bedframe without mattress
  "bed-02",          // Vintage lighthouse daybed
  "sofa-01",         // Rustic exposed-wood-back couch
  "sofa-02",         // Black gothic sofa
  "sofa-03",         // Heavy ornate baroque brown leather couch (caught by VLM audit)
  "armchair-01",     // Heavy worn industrial leather armchair
  "desk-01",         // Metal lighthouse office desk
  "shelf-01",        // Bare 182-face plank shelf
]);

// Curated style/key/proportion policies per vetted hero asset
const CURATION_OVERRIDES = {
  "modern-sofa-01": {
    catalogKeys: ["sofa", "fourSofa", "modularSofa", "officeSofa", "loveseat"],
    styles: ["modern", "luxury", "cream", "nordic", "japanese"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.42,
  },
  "sofa-03": {
    catalogKeys: ["sofa", "fourSofa", "loveseat", "theaterSofa"],
    styles: ["modern", "luxury", "nordic"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.42,
  },
  "armchair-02": {
    catalogKeys: ["armchair", "readingChair", "singleSofa", "rockingChair"],
    styles: ["nordic", "japanese", "cream"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "armchair-03": {
    catalogKeys: ["armchair", "readingChair", "singleSofa"],
    styles: ["modern", "luxury", "cream", "nordic", "japanese"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "modern-chair-01": {
    catalogKeys: ["chair", "armDiningChair", "trainingChair", "officeChair"],
    styles: ["modern", "luxury", "cream", "nordic", "japanese"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "chair-02": {
    catalogKeys: ["chair", "armDiningChair", "officeChair", "trainingChair"],
    styles: ["nordic", "japanese", "modern", "cream"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "modern-coffee-table-04": {
    catalogKeys: ["coffeeTable", "teaTable"],
    styles: ["nordic", "japanese", "cream", "modern"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "coffee-table-02": {
    catalogKeys: ["coffeeTable", "teaTable"],
    styles: ["modern", "luxury", "cream", "nordic", "japanese"],
    preferredDefault: false,
    preserveNativeColors: true,
    yawOffsetDeg: 90,
    maxAspectDrift: 0.36,
  },
  "coffee-table-03": {
    catalogKeys: ["coffeeTable", "teaTable"],
    styles: ["modern", "luxury"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.36,
  },
  "coffee-table-round-01": {
    catalogKeys: ["roundCoffee", "coffeeTable", "sideTable"],
    styles: ["modern", "luxury", "nordic", "cream", "japanese"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.34,
  },
  "modern-dining-table-01": {
    catalogKeys: ["diningTable", "diningTable4", "diningTable6", "longTable", "conferenceTable"],
    styles: ["modern", "luxury", "cream"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.40,
  },
  "dining-table-02": {
    catalogKeys: ["diningTable", "diningTable4", "diningTable6", "longTable", "conferenceTable", "trainingTable"],
    styles: ["nordic", "japanese", "modern", "cream"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.40,
  },
  "modern-tv-cabinet-01": {
    catalogKeys: ["tvCabinet", "consoleTable", "sideboard"],
    styles: ["modern", "luxury", "cream", "nordic", "japanese", "chinese"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.46,
  },
  "modern-desk-01": {
    catalogKeys: ["desk", "officeDesk", "kidsDesk", "standingDesk", "studyDesk"],
    styles: ["modern", "luxury", "nordic", "japanese", "cream"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.38,
  },
  "modern-bookshelf-01": {
    catalogKeys: ["bookshelf", "bookcase", "shelf", "displayCabinet"],
    styles: ["modern", "luxury", "nordic", "japanese", "cream"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.42,
  },
  "modern-nightstand-01": {
    catalogKeys: ["nightstand", "bedsideTable"],
    styles: ["modern", "luxury", "nordic", "japanese", "cream"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.38,
  },
  "modern-bed-01": {
    catalogKeys: ["bed", "bed12", "bed15", "bed18", "bed20", "kingBed", "kidsBed"],
    styles: ["modern", "luxury", "cream"],
    preferredDefault: true,
    preserveNativeColors: true,
    maxAspectDrift: 0.34,
  },
  "modern-bed-02": {
    catalogKeys: ["bed", "bed12", "bed15", "bed18", "bed20", "kingBed", "kidsBed"],
    styles: ["nordic", "japanese", "cream"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.34,
  },
  "wall-art-01": {
    yawOffsetDeg: 0,
    preserveNativeColors: true,
  },
  "wall-art-02": {
    yawOffsetDeg: 0,
    preserveNativeColors: true,
  },
  "chinese-table-01": {
    catalogKeys: ["coffeeTable", "teaTable", "diningTable", "diningTable4", "diningTable6"],
    styles: ["chinese"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.72,
  },
  "cabinet-01": {
    catalogKeys: ["cabinet", "sideboard", "shoeCabinet", "hallCabinet", "consoleTable", "tvCabinet"],
    styles: ["luxury", "chinese", "modern"],
    preferredDefault: false,
    preserveNativeColors: true,
    maxAspectDrift: 0.46,
  },
};

function multiplyMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function yawMat4(deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ];
}

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });

const root = path.resolve("apps/editor/public/hero-assets");
const manifestPath = path.join(root, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

const removed = [];
const kept = [];

for (const entry of manifest.assets) {
  if (RETIRED_IDS.has(entry.id)) {
    removed.push(entry.id);
    const glb = path.join(root, `${entry.id}.glb`);
    if (fs.existsSync(glb)) {
      fs.unlinkSync(glb);
    }
    continue;
  }
  const merged = { ...entry, ...(CURATION_OVERRIDES[entry.id] || {}) };
  const glbPath = path.join(root, `${merged.id}.glb`);
  if (!fs.existsSync(glbPath)) {
    console.warn(`[curate] Missing GLB for ${merged.id}, skipping.`);
    continue;
  }

  const doc = await io.read(glbPath);
  const rootYaw = merged.yawOffsetDeg ? yawMat4(merged.yawOffsetDeg) : [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  const visit = (node, parentMat) => {
    const local = node.getMatrix();
    const world = multiplyMat4(parentMat, local);
    const mesh = node.getMesh();
    if (mesh) {
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute("POSITION");
        if (!pos) continue;
        const arr = pos.getArray();
        for (let i = 0; i < arr.length; i += 3) {
          const [tx, ty, tz] = transformPoint(world, arr[i], arr[i + 1], arr[i + 2]);
          if (tx < min[0]) min[0] = tx;
          if (ty < min[1]) min[1] = ty;
          if (tz < min[2]) min[2] = tz;
          if (tx > max[0]) max[0] = tx;
          if (ty > max[1]) max[1] = ty;
          if (tz > max[2]) max[2] = tz;
        }
      }
    }
    for (const child of node.listChildren()) visit(child, world);
  };

  for (const scene of doc.getRoot().listScenes()) {
    for (const child of scene.listChildren()) visit(child, rootYaw);
  }

  const sx = Math.max(1e-4, max[0] - min[0]);
  const sy = Math.max(1e-4, max[1] - min[1]);
  const sz = Math.max(1e-4, max[2] - min[2]);
  const refKey = (merged.catalogKeys || []).find((k) => catalog[k]);
  const refH = refKey ? catalog[refKey].h : 800;
  const scaleToMm = refH / sy;
  merged.nativeSizeMm = [
    Math.round(sx * scaleToMm),
    Math.round(sz * scaleToMm),
    Math.round(refH),
  ];
  merged.footprintAspect = Number((sx / sz).toFixed(3));
  merged.bytes = fs.statSync(glbPath).size;
  kept.push(merged);
}

manifest.version = 2;
manifest.assets = kept;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(
  JSON.stringify(
    {
      removedCount: removed.length,
      removed,
      keptCount: kept.length,
      sample: kept.slice(-8).map((a) => ({
        id: a.id,
        nativeSizeMm: a.nativeSizeMm,
        footprintAspect: a.footprintAspect,
        styles: a.styles,
      })),
    },
    null,
    2,
  ),
);
