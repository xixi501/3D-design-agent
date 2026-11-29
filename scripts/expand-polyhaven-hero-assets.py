import json
import shutil
import subprocess
from pathlib import Path
from pygltflib import BufferView, GLTF2

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps/editor/public/hero-assets"
WORK = OUT / ".work-expand"

# (polyhaven_id, slug, catalogKeys, styles, extra_meta)
NEW_ASSETS = [
    ("sofa_03", "sofa-03", ["sofa", "fourSofa", "officeSofa"], ["modern", "luxury", "cream"], {}),
    ("modern_coffee_table_02", "coffee-table-03", ["coffeeTable", "teaTable"], ["modern", "luxury", "cream"], {}),
    ("coffee_table_round_01", "coffee-table-round-01", ["roundCoffee", "ovalCoffee"], ["modern", "luxury", "nordic", "cream", "japanese"], {}),
    ("Chandelier_01", "chandelier-01", ["chandelier"], [], {"interactive": {"kind": "lamp", "emissiveMaterials": [], "lightOffsetNormalized": [0, 0.35, 0], "color": "#ffebd0", "intensity": 1.6, "distance": 6.5}}),
    ("hanging_picture_frame_01", "wall-art-01", ["painting", "wallArt"], [], {"materialRoles": {"fixed": ["Picture", "Canvas", "Art", "Photo", "Glass"]}}),
    ("hanging_picture_frame_02", "wall-art-02", ["wallArt2"], [], {"materialRoles": {"fixed": ["Picture", "Canvas", "Art", "Photo", "Glass"]}}),
    ("ceramic_vase_01", "vase-01", ["floorVase", "tableVase", "vase"], [], {}),
    ("book_encyclopedia_set_01", "books-01", ["books"], [], {}),
    ("mid_century_lounge_chair", "armchair-03", ["armchair", "readingChair", "singleSofa"], ["modern", "luxury", "nordic", "cream"], {}),
    ("chinese_sofa", "chinese-sofa-01", ["sofa", "fourSofa"], ["chinese"], {}),
    ("chinese_armchair", "chinese-armchair-01", ["armchair", "readingChair", "chair", "armDiningChair"], ["chinese"], {}),
    ("chinese_tea_table", "chinese-table-01", ["coffeeTable", "teaTable", "diningTable", "diningTable4", "diningTable6"], ["chinese"], {}),
    ("chinese_cabinet", "chinese-cabinet-01", ["cabinet", "sideboard", "consoleTable", "hallCabinet", "bookshelf"], ["chinese"], {}),
    ("wheelchair_01", "wheelchair-01", ["wheelchair"], [], {}),
]


def download(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists() and destination.stat().st_size > 0:
        return
    subprocess.run(
        ["curl", "-sS", "-f", "-A", "Mozilla", "--retry", "3", "--max-time", "120", "-o", str(destination), url],
        check=True,
    )


def pack_glb(source: Path, output: Path) -> None:
    document = GLTF2().load(str(source))
    document.animations = []
    document.skins = []
    for node in document.nodes:
        node.skin = None
    if len(document.buffers) != 1:
        raise RuntimeError(f"Expected one buffer in {source}")
    binary = bytearray((source.parent / document.buffers[0].uri).read_bytes())
    for image in document.images:
        if not image.uri:
            continue
        data = (source.parent / image.uri).read_bytes()
        while len(binary) % 4:
            binary.append(0)
        document.bufferViews.append(
            BufferView(buffer=0, byteOffset=len(binary), byteLength=len(data))
        )
        image.bufferView = len(document.bufferViews) - 1
        image.uri = None
        binary.extend(data)
    document.buffers[0].uri = None
    document.buffers[0].byteLength = len(binary)
    document.set_binary_blob(bytes(binary))
    document.save_binary(str(output))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)

    for asset_id, slug, keys, styles, extra in NEW_ASSETS:
        raw_glb = WORK / f"{slug}-raw.glb"
        final_glb = OUT / f"{slug}.glb"
        if not final_glb.exists() or final_glb.stat().st_size < 1000:
            print(f"Downloading {asset_id} -> {slug}", flush=True)
            metadata_path = WORK / f"{slug}.json"
            download(f"https://api.polyhaven.com/files/{asset_id}", metadata_path)
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
            gltf_bucket = metadata.get("gltf", {})
            if not gltf_bucket:
                print(f"SKIP {asset_id}: no gltf export on PolyHaven", flush=True)
                continue
            res = gltf_bucket.get("1k") or next(iter(gltf_bucket.values()))
            gltf_info = res["gltf"]
            source = WORK / slug / gltf_info["url"].rsplit("/", 1)[-1]
            download(gltf_info["url"], source)
            for relative, resource in gltf_info.get("include", {}).items():
                download(resource["url"], source.parent / relative)
            pack_glb(source, raw_glb)
            cmd = [
                "node",
                str(ROOT / "scripts/import-custom-glb.mjs"),
                str(raw_glb),
                slug,
                f"--keys={','.join(keys)}",
                f"--source=https://polyhaven.com/a/{asset_id}",
                "--license=CC0",
                "--max-faces=14000",
            ]
            if styles:
                cmd.append(f"--styles={','.join(styles)}")
            if extra:
                cmd.append(f"--extra-json={json.dumps(extra)}")
            subprocess.run(cmd, cwd=str(ROOT), check=True)
        else:
            print(f"Already imported: {slug}.glb", flush=True)

    # Rebalance existing default bindings so modern assets lead and rustic lighthouse assets never hijack defaults
    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    by_id = {entry["id"]: entry for entry in manifest["assets"]}

    rebindings = {
        "sofa-01": {"catalogKeys": ["sofa", "fourSofa", "officeSofa"], "styles": ["american", "nordic"], "excludeStyles": ["modern", "luxury", "cream", "chinese", "japanese"]},
        "sofa-02": {"catalogKeys": ["sofa", "fourSofa", "modularSofa", "theaterSofa", "officeSofa"], "styles": ["nordic", "japanese", "modern", "luxury", "cream"]},
        "armchair-01": {"catalogKeys": ["armchair", "readingChair"], "styles": ["american", "industrial"], "excludeStyles": ["modern", "luxury", "cream", "chinese"]},
        "armchair-02": {"catalogKeys": ["armchair", "readingChair", "singleSofa", "rockingChair"], "styles": ["modern", "luxury", "nordic", "cream", "japanese"]},
        "chair-01": {"catalogKeys": ["chair", "armDiningChair"], "styles": ["american", "industrial"], "excludeStyles": ["modern", "luxury", "cream", "nordic", "japanese", "chinese"]},
        "chair-02": {"catalogKeys": ["chair", "armDiningChair", "officeChair", "trainingChair"], "styles": ["nordic", "japanese", "modern", "cream"]},
        "coffee-table-01": {"catalogKeys": ["coffeeTable", "teaTable"], "styles": ["nordic", "japanese", "american"]},
        "coffee-table-02": {"catalogKeys": ["coffeeTable", "teaTable", "consoleTable"], "styles": ["modern", "luxury", "cream"]},
        "dining-table-01": {"catalogKeys": [], "excludeStyles": ["modern", "luxury", "cream", "nordic", "japanese", "chinese"]},
        "dining-table-02": {"catalogKeys": ["diningTable", "diningTable4", "diningTable6", "longTable", "conferenceTable", "trainingTable"], "styles": ["nordic", "japanese", "modern", "cream"]},
        "cabinet-01": {"catalogKeys": ["cabinet", "sideboard", "shoeCabinet", "hallCabinet", "chest", "nightstand"], "styles": ["modern", "luxury", "nordic", "japanese", "cream"]},
        "ceiling-lamp-01": {
            "catalogKeys": ["ceilingLight", "pendant"],
            "interactive": {
                "kind": "lamp",
                "emissiveMaterials": [],
                "lightOffsetNormalized": [0, 0.35, 0],
                "color": "#ffefd6",
                "intensity": 1.3,
                "distance": 5.5,
            },
        },
        "bed-02": {"catalogKeys": ["dayBed"], "excludeStyles": ["modern", "luxury", "cream", "chinese"]},
        "plant-01": {"materialRoles": {"fixed": ["Leaf", "Leaves", "Foliage", "Plant", "Stem", "Soil", "Dirt"]}},
        "plant-02": {"materialRoles": {"fixed": ["Leaf", "Leaves", "Foliage", "Plant", "Stem", "Soil", "Dirt"]}},
    }
    for slug, patch in rebindings.items():
        if slug in by_id:
            by_id[slug].update(patch)

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(WORK, ignore_errors=True)
    print(f"Manifest balanced with {len(manifest['assets'])} hero assets.", flush=True)


if __name__ == "__main__":
    main()
