"""Holodeck-inspired coherent 3D hero asset selector for ActiScape.

Reads the VLM-annotated hero asset manifest (`apps/editor/public/hero-assets/manifest.json`),
scores candidates by style fit, VLM aesthetic score, room material/palette coherence, and
geometric aspect-ratio fit (preventing ugly stretching), and binds explicit `opt.heroId`.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

_HERE = Path(__file__).resolve()
_REPO_ROOT = _HERE.parents[3] if len(_HERE.parents) > 3 else _HERE.parents[1]
_MANIFEST_PATH = _REPO_ROOT / "apps" / "editor" / "public" / "hero-assets" / "manifest.json"
_CACHE: dict[str, Any] = {"mtime": -1.0, "assets": []}

_FLEXIBLE_KEYS = {
    "plant",
    "bigPlant",
    "hangingPlant",
    "floorVase",
    "tableVase",
    "vase",
    "wallArt",
    "wallArt2",
    "wallArt3",
    "painting",
    "chandelier",
    "ceilingLight",
    "pendant",
    "deskLamp",
    "floorLamp",
    "rug",
    "carpet",
    "curtain",
    "bookSet",
    "coffeeMachine",
    "sideTable",
    "vanity",
    "dualMonitorSetup",
    "desktopMonitor",
    "ultrawideMonitor",
    "pcTower",
    "laptop",
    "studioSpeaker",
    "mirror",
    "catTree",
    "dumbbellRack",
    "kettlebellRack",
    "bike",
    "crib",
    "washerDryerStack",
    "collectibleCabinet",
    "barStool",
}

# Coherent material stories per (style_id, floor_family)
_STYLE_MATERIAL_PREFS: dict[str, dict[str, Any]] = {
    "modern": {
        "preferred_materials": {"walnut", "light_oak", "warm_stone", "warm_gray_fabric", "boucle_cream", "matte_lacquer", "dark_metal"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark"},
        "preferred_tones": {"light", "medium"},
    },
    "luxury": {
        "preferred_materials": {"walnut", "warm_stone", "warm_gray_fabric", "cognac_leather", "brass", "matte_lacquer"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark"},
        "preferred_tones": {"medium", "light"},
    },
    "european": {
        "preferred_materials": {"walnut", "warm_stone", "warm_gray_fabric", "cognac_leather", "brass"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark"},
        "preferred_tones": {"medium", "light"},
    },
    "nordic": {
        "preferred_materials": {"light_oak", "boucle_cream", "warm_gray_fabric", "matte_lacquer", "warm_stone", "ceramic"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark", "dark_metal"},
        "preferred_tones": {"light", "medium"},
    },
    "japanese": {
        "preferred_materials": {"light_oak", "boucle_cream", "matte_lacquer", "ceramic", "warm_stone"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark", "dark_metal"},
        "preferred_tones": {"light", "medium"},
    },
    "cream": {
        "preferred_materials": {"boucle_cream", "light_oak", "matte_lacquer", "warm_stone", "ceramic"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark", "dark_metal"},
        "preferred_tones": {"light"},
    },
    "chinese": {
        "preferred_materials": {"chinese_rosewood", "walnut", "ceramic", "warm_stone", "brass"},
        "avoid_materials": {"vintage_dark", "light_oak", "boucle_cream"},
        "preferred_tones": {"medium", "dark"},
    },
    "aging_care": {
        "preferred_materials": {"light_oak", "boucle_cream", "warm_gray_fabric", "matte_lacquer", "warm_stone"},
        "avoid_materials": {"chinese_rosewood", "vintage_dark"},
        "preferred_tones": {"light", "medium"},
    },
}


def normalize_style_id(style_id: str | None) -> str:
    s = (style_id or "modern").strip().lower()
    if s in ("european",):
        return "luxury"
    if s in ("aging_care", "elderly"):
        return "nordic"
    return s or "modern"


def load_hero_manifest(manifest_path: Path | None = None) -> list[dict[str, Any]]:
    path = manifest_path or _MANIFEST_PATH
    if not path.exists():
        return []
    mtime = path.stat().st_mtime
    if manifest_path is None and _CACHE["mtime"] == mtime:
        return _CACHE["assets"]
    data = json.loads(path.read_text(encoding="utf-8"))
    assets = list(data.get("assets") or [])
    if manifest_path is None:
        _CACHE["mtime"] = mtime
        _CACHE["assets"] = assets
    return assets


def _aspect_drift(entry: dict[str, Any], key: str, w: float | None, d: float | None) -> float:
    if key in _FLEXIBLE_KEYS or not w or not d or w <= 0 or d <= 0:
        return 0.0
    native_ratio = entry.get("footprintAspect")
    if not native_ratio:
        ns = entry.get("nativeSizeMm")
        if isinstance(ns, list) and len(ns) >= 2 and ns[0] > 0 and ns[1] > 0:
            native_ratio = float(ns[0]) / float(ns[1])
    if not native_ratio or native_ratio <= 0:
        return 0.0
    target_ratio = float(w) / float(d)
    return abs(math.log(target_ratio / float(native_ratio)))


def recommend_hero_for_item(
    key: str,
    *,
    style_id: str | None = "modern",
    floor_mat: str | None = "oak",
    w: float | None = None,
    d: float | None = None,
    h: float | None = None,
    anchor_wood: str | None = None,
    manifest_path: Path | None = None,
) -> dict[str, Any] | None:
    """Pick the single best vetted 3D hero asset for a furniture slot, or None if procedural PBR millwork fits better."""
    assets = load_hero_manifest(manifest_path)
    norm_style = normalize_style_id(style_id)
    prefs = _STYLE_MATERIAL_PREFS.get(style_id or norm_style) or _STYLE_MATERIAL_PREFS["modern"]

    light_floor = (floor_mat or "oak").lower() in ("oak", "wood", "herring", "marble", "tile", "white", "terrazzo")

    best: tuple[float, dict[str, Any]] | None = None
    for entry in assets:
        keys = entry.get("catalogKeys") or []
        if key not in keys:
            continue
        excludes = set(entry.get("excludeStyles") or [])
        if norm_style in excludes or (style_id and style_id in excludes):
            continue

        drift = _aspect_drift(entry, key, w, d)
        max_drift = float(entry.get("maxAspectDrift") or 0.34)
        if key not in _FLEXIBLE_KEYS and drift > max_drift:
            continue

        score = 0.0
        styles = set(entry.get("styles") or []) | set(entry.get("styleTags") or [])
        if norm_style in styles:
            score += 36.0
        elif not styles:
            score += 18.0
        elif norm_style != "chinese" and ("modern" in styles or "luxury" in styles):
            score += 12.0
        elif "chinese" in styles and norm_style != "chinese":
            score -= 60.0

        if entry.get("preferredDefault"):
            score += 10.0

        aesthetic = float(entry.get("aestheticScore") or 8.2)
        score += aesthetic * 3.2

        mat_family = str(entry.get("materialFamily") or "").lower()
        tone = str(entry.get("tone") or "medium").lower()
        if mat_family:
            if mat_family in prefs["preferred_materials"]:
                score += 16.0
            if mat_family in prefs["avoid_materials"]:
                score -= 28.0
            if anchor_wood and mat_family == anchor_wood:
                score += 12.0
        if tone in prefs["preferred_tones"]:
            score += 6.0
        elif light_floor and tone == "dark" and norm_style in ("nordic", "japanese", "cream"):
            score -= 18.0

        # Aspect ratio precision reward/penalty
        score -= drift * 28.0

        if best is None or score > best[0]:
            best = (score, entry)

    if best is None:
        return None
    score, chosen = best
    return {
        "heroId": chosen["id"],
        "score": round(score, 2),
        "materialFamily": chosen.get("materialFamily"),
        "tone": chosen.get("tone"),
        "aestheticScore": chosen.get("aestheticScore"),
        "visualSummary": chosen.get("visualSummary"),
        "nativeSizeMm": chosen.get("nativeSizeMm"),
    }


def anchor_wood_for_style(style_id: str | None, floor_mat: str | None = "oak") -> str:
    norm = normalize_style_id(style_id)
    if norm == "chinese":
        return "chinese_rosewood"
    if norm in ("nordic", "japanese", "cream"):
        return "light_oak"
    if (floor_mat or "").lower() in ("walnut", "marble"):
        return "walnut"
    return "light_oak" if (floor_mat or "").lower() == "oak" else "walnut"


def select_room_hero_ensemble(
    items: list[dict[str, Any]],
    *,
    style_id: str | None = "modern",
    floor_mat: str | None = "oak",
    manifest_path: Path | None = None,
) -> dict[str, dict[str, Any]]:
    """Select a mutually coherent set of heroId bindings for a room's furniture items."""
    wood = anchor_wood_for_style(style_id, floor_mat)
    mapping: dict[str, dict[str, Any]] = {}
    for idx, item in enumerate(items):
        item_id = str(item.get("id") or f"idx-{idx}")
        key = str(item.get("key") or "")
        if not key:
            continue
        rec = recommend_hero_for_item(
            key,
            style_id=style_id or (item.get("opt") or {}).get("style"),
            floor_mat=floor_mat,
            w=item.get("w"),
            d=item.get("d"),
            h=item.get("h"),
            anchor_wood=wood,
            manifest_path=manifest_path,
        )
        if rec:
            mapping[item_id] = rec
    return mapping


def hero_catalog_summary_for_keys(
    keys: list[str],
    *,
    style_id: str | None = None,
    manifest_path: Path | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Return concise VLM-annotated 3D asset cards grouped by catalogKey so the LLM Agent can see real models."""
    assets = load_hero_manifest(manifest_path)
    norm_style = normalize_style_id(style_id) if style_id else None
    out: dict[str, list[dict[str, Any]]] = {}
    for k in keys:
        cards = []
        for entry in assets:
            if k not in (entry.get("catalogKeys") or []):
                continue
            if norm_style and norm_style in (entry.get("excludeStyles") or []):
                continue
            cards.append(
                {
                    "heroId": entry["id"],
                    "styles": entry.get("styles") or [],
                    "material": entry.get("materialFamily"),
                    "tone": entry.get("tone"),
                    "aestheticScore": entry.get("aestheticScore"),
                    "nativeSizeMm": entry.get("nativeSizeMm"),
                    "summary": entry.get("visualSummary") or entry["id"],
                }
            )
        if cards:
            cards.sort(key=lambda c: float(c.get("aestheticScore") or 8.0), reverse=True)
            out[k] = cards[:4]
    return out


def enrich_spec_with_hero_assets(
    spec: dict[str, Any],
    *,
    style_id: str | None = "modern",
    manifest_path: Path | None = None,
) -> dict[str, Any]:
    """Annotate HouseSpec furniture items with coherent `opt.heroId` before committing."""
    rooms = spec.get("rooms") or []
    default_floor = rooms[0].get("mat", "oak") if rooms else "oak"
    wood = anchor_wood_for_style(style_id, default_floor)
    for item in spec.get("furniture") or []:
        key = item.get("key")
        if not key:
            continue
        opt = dict(item.get("opt") or {})
        if opt.get("heroId"):
            continue
        rec = recommend_hero_for_item(
            key,
            style_id=opt.get("style") or style_id,
            floor_mat=default_floor,
            w=item.get("w"),
            d=item.get("d"),
            h=item.get("h"),
            anchor_wood=wood,
            manifest_path=manifest_path,
        )
        if rec:
            opt["heroId"] = rec["heroId"]
            item["opt"] = opt
    return spec
