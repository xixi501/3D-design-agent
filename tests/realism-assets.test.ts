import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { applySurfaceRecipe, surfaceFamily } from "../apps/editor/src/modeling/surface-materials.js";
import type { Furniture } from "../packages/scene-core/src/index.js";

const furniture = (type: string, mat?: string) =>
  ({ key: type, type, opt: mat ? { mat } : {} }) as Furniture;

function glbJson(file: string) {
  const data = fs.readFileSync(file);
  const length = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + length).toString("utf8").trim());
}

const RETIRED_UGLY_PROPS = [
  "coffee-table-01",
  "dining-table-01",
  "chair-01",
  "chair-02",
  "bed-01",
  "bed-02",
  "sofa-01",
  "sofa-02",
  "sofa-03",
  "armchair-01",
  "desk-01",
  "shelf-01",
];

test("licensed & generated hero assets are embedded static GLBs within the face budget and VLM-curated", () => {
  const root = path.resolve("apps/editor/public/hero-assets");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  assert.ok(manifest.assets.length >= 25, `expected >= 25 curated hero assets, got ${manifest.assets.length}`);

  const ids = new Set(manifest.assets.map((a: any) => a.id));
  for (const retired of RETIRED_UGLY_PROPS) {
    assert.ok(!ids.has(retired), `retired ugly prop ${retired} must not remain in manifest.json`);
  }

  for (const entry of manifest.assets) {
    assert.ok(
      ["CC0", "ActiScape-Generated"].includes(entry.license),
      `unexpected license on ${entry.id}: ${entry.license}`,
    );
    assert.ok(
      entry.source.startsWith("https://polyhaven.com/a/") ||
        entry.source.startsWith("actiscape://hunyuan3d-v2/"),
      `unexpected source on ${entry.id}: ${entry.source}`,
    );
    assert.ok(
      Array.isArray(entry.nativeSizeMm) && entry.nativeSizeMm.length === 3,
      `${entry.id} missing nativeSizeMm`,
    );
    assert.ok(
      typeof entry.footprintAspect === "number" && entry.footprintAspect > 0,
      `${entry.id} missing footprintAspect`,
    );
    assert.ok(
      typeof entry.aestheticScore === "number" && entry.aestheticScore >= 7.0,
      `${entry.id} missing VLM aestheticScore >= 7.0`,
    );
    assert.ok(typeof entry.materialFamily === "string" && entry.materialFamily.length > 0, `${entry.id} missing materialFamily`);
    assert.ok(typeof entry.visualSummary === "string" && entry.visualSummary.length > 0, `${entry.id} missing visualSummary`);

    const file = path.join(root, `${entry.id}.glb`);
    assert.ok(fs.statSync(file).size > 100);
    const document = glbJson(file);
    assert.equal(document.animations?.length || 0, 0);
    assert.equal(document.skins?.length || 0, 0);
    if (document.images) {
      assert.ok(document.images.every((image: any) => Number.isInteger(image.bufferView)));
    }
    const faces = document.meshes.flatMap((mesh: any) => mesh.primitives).reduce(
      (sum: number, primitive: any) =>
        sum +
        (primitive.indices !== undefined
          ? document.accessors[primitive.indices].count / 3
          : document.accessors[primitive.attributes.POSITION].count / 3),
      0,
    );
    assert.ok(faces <= 15000, `${entry.id} has ${faces} faces`);
    for (const mesh of document.meshes) {
      for (const primitive of mesh.primitives) {
        assert.ok(Number.isInteger(primitive.attributes.NORMAL), `${entry.id} lost normals`);
        if (document.materials[primitive.material]?.pbrMetallicRoughness?.baseColorTexture) {
          assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_0), `${entry.id} lost UV coordinates`);
        }
      }
    }
  }
});

test("material families cover transparent, metal, stone, leather and explicit options", () => {
  assert.equal(surfaceFamily(furniture("diningTable", "glass"), new THREE.MeshStandardMaterial()), "glass");
  assert.equal(surfaceFamily(furniture("diningTable", "steel"), new THREE.MeshStandardMaterial()), "metal");
  assert.equal(surfaceFamily(furniture("diningTable", "marble"), new THREE.MeshStandardMaterial()), "stone");
  assert.equal(surfaceFamily(furniture("sofa", "leather"), new THREE.MeshStandardMaterial()), "leather");
  assert.equal(surfaceFamily(furniture("sofa", "linen"), new THREE.MeshStandardMaterial()), "fabric");
  assert.equal(surfaceFamily(furniture("diningTable", "oak"), new THREE.MeshStandardMaterial()), "wood");
  assert.equal(surfaceFamily(furniture("vase"), new THREE.MeshStandardMaterial()), "ceramic");
  assert.equal(surfaceFamily(furniture("television"), new THREE.MeshStandardMaterial()), "plastic");
  assert.equal(surfaceFamily(furniture("plant"), new THREE.MeshStandardMaterial()), "foliage");
  assert.equal(surfaceFamily(furniture("free"), new THREE.MeshStandardMaterial()), "paint");
});

test("surface recipes attach linear data textures without replacing base color", () => {
  const material = new THREE.MeshStandardMaterial({ color: "#775533" });
  const files: string[] = [];
  applySurfaceRecipe(furniture("sofa", "leather"), material, (file) => {
    files.push(file);
    return new THREE.Texture();
  });
  assert.equal(material.color.getHexString(), "775533");
  assert.equal(material.metalness, 0);
  assert.equal(material.roughness, 1);
  assert.ok(material.normalMap);
  assert.ok(material.roughnessMap);
  assert.deepEqual(files, ["leather_red_02_nor_gl_1k.jpg", "leather_red_02_rough_1k.jpg"]);
});
