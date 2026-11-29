import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { center, dedup, meshopt, normals, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

function parseArgs(argv) {
  const args = { _: [] };
  for (const token of argv) {
    if (token.startsWith("--")) {
      const [k, ...rest] = token.slice(2).split("=");
      args[k] = rest.length ? rest.join("=") : "true";
    } else {
      args._.push(token);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const [inputPath, slug] = args._;
if (!inputPath || !slug) {
  console.error("Usage: node scripts/import-custom-glb.mjs <input.glb> <slug> --keys=bed,bed18 --styles=modern,luxury [--source=...] [--license=CC0] [--yaw=0] [--max-faces=14000]");
  process.exit(1);
}

const root = path.resolve("apps/editor/public/hero-assets");
const manifestPath = path.join(root, "manifest.json");
const outputPath = path.join(root, `${slug}.glb`);
const maxFaces = Number(args["max-faces"] || 14000);
const keys = args.keys ? args.keys.split(",").map((s) => s.trim()).filter(Boolean) : [];
const styles = args.styles ? args.styles.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
const excludeStyles = args["exclude-styles"] ? args["exclude-styles"].split(",").map((s) => s.trim()).filter(Boolean) : undefined;
const yawOffsetDeg = args.yaw !== undefined ? Number(args.yaw) : undefined;
const source = args.source || `actiscape://hunyuan3d-v2/${slug}`;
const license = args.license || "ActiScape-Generated";
const extraJson = args["extra-json"] ? JSON.parse(args["extra-json"]) : {};

await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.simplifier": MeshoptSimplifier,
    "meshopt.encoder": MeshoptEncoder,
  });

function documentJson(file) {
  const data = fs.readFileSync(file);
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8").trim());
}

function faceCount(docJson) {
  return (docJson.meshes || []).flatMap((m) => m.primitives || []).reduce(
    (sum, p) => sum + (p.indices !== undefined ? docJson.accessors[p.indices].count / 3 : (p.attributes?.POSITION !== undefined ? docJson.accessors[p.attributes.POSITION].count / 3 : 0)),
    0,
  );
}

/** Compute smooth indexed vertex normals in-place WITHOUT unwelding the mesh. */
function computeSmoothNormalsInPlace(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const vCount = pos.getCount();
      const posArr = pos.getArray();
      const normArr = new Float32Array(vCount * 3);
      const idx = prim.getIndices();
      const triCount = idx ? idx.getCount() / 3 : vCount / 3;
      const idxArr = idx ? idx.getArray() : null;

      for (let t = 0; t < triCount; t++) {
        const i0 = idxArr ? idxArr[t * 3] : t * 3;
        const i1 = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
        const i2 = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;
        const ax = posArr[i0 * 3], ay = posArr[i0 * 3 + 1], az = posArr[i0 * 3 + 2];
        const bx = posArr[i1 * 3], by = posArr[i1 * 3 + 1], bz = posArr[i1 * 3 + 2];
        const cx = posArr[i2 * 3], cy = posArr[i2 * 3 + 1], cz = posArr[i2 * 3 + 2];
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        normArr[i0 * 3] += nx; normArr[i0 * 3 + 1] += ny; normArr[i0 * 3 + 2] += nz;
        normArr[i1 * 3] += nx; normArr[i1 * 3 + 1] += ny; normArr[i1 * 3 + 2] += nz;
        normArr[i2 * 3] += nx; normArr[i2 * 3 + 1] += ny; normArr[i2 * 3 + 2] += nz;
      }
      for (let v = 0; v < vCount; v++) {
        const nx = normArr[v * 3], ny = normArr[v * 3 + 1], nz = normArr[v * 3 + 2];
        const len = Math.hypot(nx, ny, nz) || 1;
        normArr[v * 3] = nx / len;
        normArr[v * 3 + 1] = ny / len;
        normArr[v * 3 + 2] = nz / len;
      }
      const existing = prim.getAttribute("NORMAL");
      if (existing) existing.dispose();
      const normAcc = doc.createAccessor("NORMAL").setType("VEC3").setArray(normArr);
      prim.setAttribute("NORMAL", normAcc);
    }
  }
}

const doc = await io.read(path.resolve(inputPath));
for (const anim of doc.getRoot().listAnimations()) anim.dispose();
for (const skin of doc.getRoot().listSkins()) skin.dispose();
for (const node of doc.getRoot().listNodes()) node.setSkin(null);

// Keep mesh indexed BEFORE simplify (calling normals() first unwelds primitives and blocks meshopt simplify!)
await doc.transform(dedup(), prune(), weld(), center({ pivot: "below" }));

const tmpPath = path.join(root, `.tmp-${slug}.glb`);
await io.write(tmpPath, doc);

for (let attempt = 0; attempt < 8 && faceCount(documentJson(tmpPath)) > maxFaces; attempt++) {
  const current = faceCount(documentJson(tmpPath));
  console.log(`[import-custom-glb] Simplifying ${slug}: ${Math.round(current)} -> ${maxFaces} (attempt ${attempt + 1})`);
  const d = await io.read(tmpPath);
  await d.transform(
    weld(),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: Math.max(0.15, (maxFaces * 0.94) / current),
      error: 0.08 + attempt * 0.25,
      lockBorder: false,
    }),
  );
  await io.write(tmpPath, d);
}

const finalDoc = await io.read(tmpPath);
computeSmoothNormalsInPlace(finalDoc);
await finalDoc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 86, effort: 60, resize: [1024, 1024] }),
  meshopt({ encoder: MeshoptEncoder, level: "high" }),
);
await io.write(outputPath, finalDoc);
fs.unlinkSync(tmpPath);

const meta = documentJson(outputPath);
const faces = Math.round(faceCount(meta));
const bytes = fs.statSync(outputPath).size;
if (faces > 15000) {
  throw new Error(`${slug}: ${faces} faces exceeds 15000 budget`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const existingIndex = manifest.assets.findIndex((a) => a.id === slug);
const entry = {
  id: slug,
  source,
  license,
  file: `/hero-assets/${slug}.glb`,
  bytes,
  catalogKeys: keys,
  faces,
  ...(styles?.length ? { styles } : {}),
  ...(excludeStyles?.length ? { excludeStyles } : {}),
  ...(yawOffsetDeg !== undefined ? { yawOffsetDeg } : {}),
  ...extraJson,
};
if (existingIndex >= 0) {
  manifest.assets[existingIndex] = { ...manifest.assets[existingIndex], ...entry };
} else {
  manifest.assets.push(entry);
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify({ slug, faces, kb: Math.round(bytes / 1024), keys, styles }));
