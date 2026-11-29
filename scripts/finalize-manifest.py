import json
from pathlib import Path

manifest_path = Path("apps/editor/public/hero-assets/manifest.json")
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
by_id = {entry["id"]: entry for entry in manifest["assets"]}

patches = {
    "modern-sofa-01": {
        "catalogKeys": ["sofa", "fourSofa", "modularSofa", "officeSofa", "loveseat"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "modern-bed-01": {
        "catalogKeys": ["bed", "bed12", "bed15", "bed18", "bed20", "kingBed", "kidsBed"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "modern-chair-01": {
        "catalogKeys": ["chair", "armDiningChair", "trainingChair"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "modern-dining-table-01": {
        "catalogKeys": ["diningTable", "diningTable4", "diningTable6", "longTable", "conferenceTable"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "coffee-table-02": {
        "catalogKeys": ["coffeeTable", "teaTable"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "yawOffsetDeg": 90,
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "coffee-table-03": {
        "catalogKeys": [],
    },
    "coffee-table-round-01": {
        "catalogKeys": ["roundCoffee", "ovalCoffee"],
        "styles": ["modern", "luxury", "nordic", "cream", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "sofa-01": {
        "catalogKeys": ["sofa", "fourSofa"],
        "styles": ["american"],
        "excludeStyles": ["modern", "luxury", "cream", "nordic", "japanese", "chinese"],
    },
    "sofa-02": {
        "catalogKeys": ["theaterSofa"],
        "styles": ["industrial"],
        "excludeStyles": ["modern", "luxury", "cream", "nordic", "japanese", "chinese"],
    },
    "sofa-03": {
        "catalogKeys": ["sofa", "fourSofa"],
        "styles": ["american"],
        "excludeStyles": ["modern", "luxury", "cream", "nordic", "japanese", "chinese"],
    },
    "armchair-02": {
        "catalogKeys": ["armchair", "readingChair", "singleSofa", "rockingChair"],
        "styles": ["nordic", "japanese"],
        "preserveNativeColors": True,
    },
    "armchair-03": {
        "catalogKeys": ["armchair", "readingChair", "singleSofa"],
        "styles": ["modern", "luxury", "cream", "nordic", "japanese"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "cabinet-01": {
        "catalogKeys": ["shoeCabinet", "consoleTable", "hallCabinet", "chest", "nightstand"],
        "styles": ["modern", "luxury", "nordic", "japanese", "cream"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "chandelier-01": {
        "catalogKeys": ["chandelier"],
        "preferredDefault": True,
        "preserveNativeColors": True,
    },
    "wall-art-01": {
        "catalogKeys": ["painting", "wallArt"],
        "yawOffsetDeg": 180,
        "preserveNativeColors": True,
    },
    "wall-art-02": {
        "catalogKeys": ["wallArt2"],
        "yawOffsetDeg": 180,
        "preserveNativeColors": True,
    },
    "vase-01": {
        "preserveNativeColors": True,
    },
    "plant-01": {
        "preserveNativeColors": True,
    },
    "plant-02": {
        "preserveNativeColors": True,
    },
    "chinese-sofa-01": {
        "preferredDefault": False,
        "preserveNativeColors": True,
    },
    "chinese-armchair-01": {
        "preferredDefault": False,
        "preserveNativeColors": True,
    },
    "chinese-table-01": {
        "preferredDefault": False,
        "preserveNativeColors": True,
    },
    "chinese-cabinet-01": {
        "preferredDefault": False,
        "preserveNativeColors": True,
    },
}

for slug, patch in patches.items():
    if slug in by_id:
        by_id[slug].update(patch)
    else:
        print(f"WARN: {slug} not found in manifest.json")

manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Finalized manifest.json with {len(manifest['assets'])} assets.")
