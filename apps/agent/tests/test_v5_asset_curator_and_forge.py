"""Comprehensive V5 unit tests for Asset Curator, semantic catalog search, live 3D forge, and new room composers."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from actiscape_agent import asset_forge
from actiscape_agent.autonomous_harmonizer import (
    harmonize_autonomous_proposal,
    synthesize_initial_proposal_from_scope,
)
from actiscape_agent.catalog_search import resolve_best_catalog_key, search_catalog_semantic
from actiscape_agent.edit_execution import compile_scope
from actiscape_agent.generation_schemas import _infer_room_purpose_from_text
from actiscape_agent.room_composer import WallOpening, compose_room_furnishings

REPO_ROOT = Path(__file__).resolve().parents[3]
CATALOG = json.loads((REPO_ROOT / "fixtures/catalog.json").read_text(encoding="utf-8"))


class _DummyStore:
    def __init__(self):
        self.events: list[tuple[str, str, dict]] = []

    def event(self, task_id: str, kind: str, data: dict):
        self.events.append((task_id, kind, data))


class _DummyClient:
    def __init__(self, assets: list[dict[str, Any]] | None = None):
        self.base = "http://127.0.0.1:3131"
        self._assets = assets or []

    async def request(self, path: str, body=None):
        if path == "/assets":
            return self._assets
        raise AssertionError(f"Unexpected path {path}")


def test_catalog_has_298_entries_including_all_v5_modern_keys():
    assert len(CATALOG) == 298
    required = {
        "gamingDesk",
        "dualMonitorSetup",
        "ultrawideMonitor",
        "desktopMonitor",
        "pcTower",
        "laptop",
        "ergonomicChair",
        "studioSpeaker",
        "wallPegboard",
        "rgbLightBar",
        "streamingMic",
        "acousticPanel",
        "dumbbellRack",
        "weightBench",
        "collectibleCabinet",
        "catLitterBox",
        "changingTable",
        "washerDryerStack",
        "laundryCabinet",
        "utilityCabinet",
        "robotVacuumDock",
        "recordPlayer",
    }
    assert required <= set(CATALOG)


def test_semantic_catalog_search_synonyms_room_affinity_and_long_tail_detection():
    for query, room, expected_key in (
        ("双屏电脑", "gaming_room", "dualMonitorSetup"),
        ("电竞椅", "gaming_room", "gamingChair"),
        ("电脑主机", "gaming_room", "pcTower"),
        ("人体工学椅", "study", "ergonomicChair"),
        ("智能猫砂盆", "balcony", "catLitterBox"),
        ("洗烘套装", "balcony", "washerDryerStack"),
        ("哑铃架", "home_gym", "dumbbellRack"),
        ("黑胶唱片机", "living_dining", "recordPlayer"),
        ("扫地机基站", "utility", "robotVacuumDock"),
    ):
        res = search_catalog_semantic(query, CATALOG, room_type=room, style_id="modern")
        assert res["matchConfidence"] == "high", (query, res)
        assert res["bestKey"] == expected_key, (query, res["bestKey"])
        assert resolve_best_catalog_key(query, CATALOG, room_type=room) == expected_key

    # Genuine long-tail object outside the 298-key catalog should return none/low
    missing = search_catalog_semantic("科幻机甲发光雕像摆件", CATALOG, room_type="gaming_room")
    assert missing["matchConfidence"] in ("none", "low")


def test_room_purpose_inference_routes_new_v5_rooms_before_media_room():
    assert _infer_room_purpose_from_text("给我生成一个电竞房") == "gaming_room"
    assert _infer_room_purpose_from_text("帮我设计一个 12㎡ 现代家庭健身房") == "home_gym"
    assert _infer_room_purpose_from_text("设计一间温馨婴儿房") == "nursery"
    assert _infer_room_purpose_from_text("改造一下生活阳台洗衣区") == "balcony"
    assert _infer_room_purpose_from_text("帮我规划家政储藏间") == "utility"
    assert _infer_room_purpose_from_text("规划一个小型办公区工位") == "office_workstation"


def test_forge_skips_catalog_hit_and_uses_semantic_cache_and_graceful_fallback(monkeypatch):
    store = _DummyStore()
    tag = asset_forge.forge_cache_tag("复古街机", "decor")
    cached_client = _DummyClient(
        assets=[
            {
                "id": "asset-arcade-cached",
                "name": f"复古街机 {tag}",
                "w": 680,
                "d": 620,
                "h": 1680,
            }
        ]
    )

    # 1. Skip forging for high-confidence catalog item + hit semantic cache for cached concept
    forged, fallbacks = asyncio.run(
        asset_forge.forge_missing_assets(
            task={"id": "t-1"},
            forge_requests=[
                {
                    "conceptName": "电竞桌",
                    "englishVisualPrompt": "gaming desk",
                    "placement": "floor",
                    "fallbackCatalogKey": "desk",
                },
                {
                    "conceptName": "复古街机",
                    "englishVisualPrompt": "retro arcade cabinet",
                    "category": "decor",
                    "placement": "floor",
                    "fallbackCatalogKey": "displayCabinet",
                },
            ],
            catalogue=CATALOG,
            client=cached_client,
            store=store,
            room_type="gaming_room",
        )
    )
    assert len(forged) == 1
    assert forged[0]["assetId"] == "asset-arcade-cached"
    assert forged[0]["cached"] is True
    assert len(fallbacks) == 1
    assert fallbacks[0]["key"] == "gamingDesk"

    # 2. Live forge flow with mocked T2I + V100 service & max-2 cap
    async def _fake_t2i(prompt, *, style_id="modern", timeout_s=55.0):
        return b"\x89PNG\r\n\x1a\nFAKE"

    async def _fake_v100(base, img, *, concept_name, category, target_height_mm, timeout_s=135.0, on_poll=None):
        return {
            "assetId": f"asset-{asset_forge.normalize_concept_name(concept_name)}",
            "name": concept_name,
            "w": 260,
            "d": 220,
            "h": target_height_mm,
            "cached": False,
        }

    monkeypatch.setattr(asset_forge, "generate_studio_reference_image", _fake_t2i)
    monkeypatch.setattr(asset_forge, "submit_image_to_v100_asset_service", _fake_v100)
    empty_client = _DummyClient(assets=[])
    forged2, fb2 = asyncio.run(
        asset_forge.forge_missing_assets(
            task={"id": "t-2"},
            forge_requests=[
                {
                    "conceptName": "科幻发光机甲雕像",
                    "englishVisualPrompt": "sci-fi glowing mecha collectible statue",
                    "targetHeightMm": 320,
                    "placement": "surface",
                    "preferredHostKey": "gamingDesk",
                    "fallbackCatalogKey": "tableVase",
                },
                {
                    "conceptName": "赛博全息星空投影球",
                    "englishVisualPrompt": "futuristic holographic star galaxy projector orb",
                    "targetHeightMm": 760,
                    "placement": "floor",
                    "fallbackCatalogKey": "squareTable",
                },
                {
                    "conceptName": "第三件超上限物件",
                    "englishVisualPrompt": "extra item beyond cap",
                    "placement": "floor",
                    "fallbackCatalogKey": "sideTable",
                },
            ],
            catalogue=CATALOG,
            client=empty_client,
            store=store,
            room_type="gaming_room",
        )
    )
    assert len(forged2) == 2  # hard cap = 2
    assert fb2 == []
    assert forged2[0]["preferredHostKey"] == "gamingDesk"

    # 3. Graceful fallback when T2I errors
    async def _failing_t2i(*args, **kwargs):
        raise RuntimeError("upstream timeout")

    monkeypatch.setattr(asset_forge, "generate_studio_reference_image", _failing_t2i)
    forged3, fb3 = asyncio.run(
        asset_forge.forge_missing_assets(
            task={"id": "t-3"},
            forge_requests=[
                {
                    "conceptName": "科幻发光机甲雕像",
                    "englishVisualPrompt": "sci-fi statue",
                    "placement": "surface",
                    "fallbackCatalogKey": "tableVase",
                }
            ],
            catalogue=CATALOG,
            client=empty_client,
            store=store,
            room_type="gaming_room",
        )
    )
    assert forged3 == []
    assert len(fb3) == 1 and fb3[0]["key"] == "tableVase"


def test_compile_scope_merges_supplements_and_forged_allowed_assets():
    project = {"plan": {"furniture": []}}
    intent = {
        "target_ids": [],
        "reference_ids": [],
        "delete_ids": [],
        "field_permissions": {},
        "additions": [{"query": "电竞桌", "count": 1}, {"query": "电竞椅", "count": 1}],
        "area": "room",
    }
    assets = {
        "choices": [
            {"request_index": 0, "key": "gamingDesk", "reason": "电竞桌"},
            {"request_index": 1, "key": "gamingChair", "reason": "电竞椅"},
        ],
        "supplements": [
            {"key": "dualMonitorSetup", "count": 1, "layer": "L2_core_device", "preferredHostKey": "gamingDesk", "reason": "双屏电脑"},
            {"key": "pcTower", "count": 1, "layer": "L2_core_device", "reason": "主机箱"},
            {"key": "gamingDesk", "count": 1, "layer": "L1_major", "reason": "重复项应自动去重"},
        ],
        "forgedAssets": [
            {"assetId": "forged-mecha-01", "name": "科幻机甲摆件", "w": 240, "d": 200, "h": 320, "placement": "surface", "preferredHostKey": "gamingDesk"}
        ],
    }
    scope = compile_scope(
        project, intent, assets, CATALOG, task_mode="generate_rectangular", task={"input": "给我生成一个电竞房，桌上放科幻机甲摆件"}
    )
    assert set(scope["allowAddKeys"]) == {"gamingDesk", "gamingChair", "dualMonitorSetup", "pcTower"}
    assert len(scope["allowedAssets"]) == 1
    assert scope["allowedAssets"][0]["assetId"] == "forged-mecha-01"


def test_gaming_room_harmonizer_and_composer_with_forged_surface_asset():
    scope = {
        "requirements": [
            {"key": "gamingDesk", "count": 1},
            {"key": "gamingChair", "count": 1},
            {"key": "dualMonitorSetup", "count": 1},
            {"key": "pcTower", "count": 1},
            {"key": "studioSpeaker", "count": 1},
            {"key": "wallPegboard", "count": 1},
            {"key": "collectibleCabinet", "count": 1},
            {"key": "rgbLightBar", "count": 1},
            {"key": "curtain", "count": 1},
            {"key": "rug", "count": 1},
        ],
        "allowedAssets": [
            {
                "assetId": "forged-mecha-01",
                "name": "科幻机甲摆件",
                "w": 220,
                "d": 180,
                "h": 300,
                "placement": "surface",
                "preferredHostKey": "gamingDesk",
            }
        ],
    }
    prop = synthesize_initial_proposal_from_scope(
        scope,
        CATALOG,
        {"width": 4000, "depth": 3500},
        openings=[
            {"side": "north", "type": "window", "from": 1200, "width": 1600},
            {"side": "south", "type": "door", "from": 1600, "width": 900},
        ],
        room_type="gaming_room",
        style_id="modern",
    )
    edits = prop["edits"]
    by_key = {e["key"]: e for e in edits if e["type"] == "create"}
    # 90-degree side light: North window -> gamingDesk on West wall (rot=270)!
    assert by_key["gamingDesk"]["values"]["rot"] == 270
    assert by_key["dualMonitorSetup"]["values"]["placement"] == "surface"
    assert by_key["dualMonitorSetup"]["values"]["z"] == 750
    assert by_key["gamingChair"]["values"]["rot"] == 90
    assert by_key["wallPegboard"]["values"]["z"] == 1350
    assert by_key["collectibleCabinet"]["values"]["rot"] == 90

    place_edits = [e for e in edits if e["type"] == "placeAsset"]
    assert len(place_edits) == 1
    assert place_edits[0]["assetId"] == "forged-mecha-01"
    assert place_edits[0]["values"]["placement"] == "surface"
    assert place_edits[0]["values"]["z"] == 750

    # Also test room_composer directly for gaming_room and home_gym
    composed_gaming = compose_room_furnishings(
        (0, 0, 4000, 3500),
        room_type="gaming_room",
        openings=[
            WallOpening("north", "window", 1200, 2800),
            WallOpening("south", "door", 1600, 2500),
        ],
        style_id="modern",
        catalogue=CATALOG,
    )
    composed_keys = {it["key"] for it in composed_gaming}
    assert {"gamingDesk", "gamingChair", "dualMonitorSetup", "pcTower", "collectibleCabinet"} <= composed_keys

    composed_gym = compose_room_furnishings(
        (0, 0, 4000, 3200),
        room_type="home_gym",
        openings=[
            WallOpening("north", "window", 1200, 2800),
            WallOpening("south", "door", 1600, 2500),
        ],
        style_id="modern",
        catalogue=CATALOG,
    )
    assert {"bike", "dumbbellRack", "weightBench", "yogaMat"} <= {it["key"] for it in composed_gym}


def test_v6_forged_replaced_indices_drops_phantom_fallback():
    from actiscape_agent.edit_execution import compile_scope

    catalogue = {
        "gamingDesk": {"name": "电竞桌", "type": "desk", "w": 1800, "d": 800, "h": 750},
        "tableVase": {"name": "桌面花瓶", "type": "decor", "w": 180, "d": 180, "h": 260},
    }
    project = {"plan": {"furniture": []}}
    intent = {
        "target_ids": [],
        "reference_ids": [],
        "delete_ids": [],
        "field_permissions": {},
        "area": "room",
        "operations": [],
        "additions": [
            {"query": "电竞桌", "count": 1},
            {"query": "科幻发光水晶魔方摆件", "count": 1},
        ],
    }
    assets = {
        "choices": [
            {"request_index": 0, "key": "gamingDesk", "reason": "direct"},
            {"request_index": 1, "key": "tableVase", "reason": "placeholder"},
        ],
        "candidate_keys": [],
        "supplements": [],
        "forgedAssets": [
            {"assetId": "forged-cube-1", "name": "科幻发光水晶魔方摆件", "w": 240, "d": 240, "h": 260}
        ],
        "forgedReplacedIndices": [1],
    }
    scope = compile_scope(
        project, intent, assets, catalogue, task_mode="generate_rectangular", task={"input": "电竞房加科幻发光水晶魔方摆件"}
    )
    assert "gamingDesk" in scope["allowAddKeys"]
    assert "tableVase" not in scope["allowAddKeys"], "Phantom fallback tableVase must be dropped when forged succeeds!"
    assert len(scope.get("allowedAssets") or []) == 1


def test_v6_room_aware_palettes_and_gym_no_white_rug():
    from actiscape_agent.room_composer import palette_for_room
    from actiscape_agent.autonomous_harmonizer import harmonize_autonomous_proposal

    esports_pal = palette_for_room("modern", "gaming_room")
    assert esports_pal["floorMat"] == "darkWood"
    assert esports_pal["rugColor"] == "#353942"

    gym_pal = palette_for_room("modern", "home_gym")
    assert gym_pal["floorMat"] == "gymRubber"
    assert gym_pal["useRug"] is False

    # Harmonizer must strip domestic white rug in home_gym while keeping yogaMat
    cat = {
        "dumbbellRack": {"w": 1100, "d": 480, "h": 820, "type": "gymEquipment"},
        "yogaMat": {"w": 1800, "d": 680, "h": 12, "type": "rug"},
        "rug": {"w": 2400, "d": 1800, "h": 12, "type": "rug"},
    }
    proposal = {
        "edits": [
            {"type": "create", "key": "dumbbellRack", "values": {}},
            {"type": "create", "key": "yogaMat", "values": {}},
            {"type": "create", "key": "rug", "values": {}},
        ]
    }
    out = harmonize_autonomous_proposal(
        proposal, catalogue=cat, dimensions={"width": 4000, "depth": 3200}, room_type="home_gym", style_id="modern"
    )
    keys = [e["key"] for e in out["edits"]]
    assert "yogaMat" in keys
    assert "rug" not in keys


def test_v6_recommended_prompt_for_waiting_input():
    from actiscape_agent.generation_flow import build_recommended_prompt

    rec = build_recommended_prompt("给我生成一个电竞房", {"brief": {"roomType": "gaming_room"}})
    assert "4.0m × 3.5m" in rec["label"]
    assert "宽4.0米" in rec["replyText"]
    assert rec["roomType"] == "gaming_room"


def test_v7_canonical_semantic_dedup_prevents_gym_duplicates():
    from actiscape_agent.generation_schemas import _enrich_autonomous_furniture
    from actiscape_agent.scene_registry import get_scene_registry

    gym_room = get_scene_registry().room("home_gym")
    assert gym_room is not None
    initial = [
        {"query": "双层哑铃架", "count": 1},
        {"query": "哑铃收纳架", "count": 1},
        {"query": "多功能卧推凳", "count": 1},
        {"query": "举重凳", "count": 1},
        {"query": "穿衣镜", "count": 1},
        {"query": "全身镜", "count": 1},
    ]
    enriched, _ = _enrich_autonomous_furniture(initial, gym_room, "4米乘3.2米现代家庭健身房", None)
    queries = [str(item.get("query") or "") for item in enriched]
    assert sum(1 for q in queries if "哑铃" in q) == 1, f"Duplicate dumbbellRack: {queries}"
    assert sum(1 for q in queries if any(k in q for k in ("卧推凳", "举重凳", "力量凳"))) == 1, f"Duplicate weightBench: {queries}"
    assert sum(1 for q in queries if "镜" in q) == 1, f"Duplicate mirror: {queries}"


def test_v7_no_domestic_rug_enriched_in_gym_or_nursery():
    from actiscape_agent.generation_schemas import _enrich_autonomous_furniture
    from actiscape_agent.scene_registry import get_scene_registry

    reg = get_scene_registry()
    for rt, prompt in [
        ("home_gym", "4米乘3.2米现代家庭健身房，哑铃架和瑜伽垫"),
        ("nursery", "3.5米乘3米温馨母婴房，婴儿床和护理台"),
        ("balcony", "3米乘1.6米阳台洗衣房"),
        ("utility", "2.5米乘2米家政储物间"),
    ]:
        rm = reg.room(rt)
        enriched, _ = _enrich_autonomous_furniture([], rm, prompt, None)
        queries = [str(item.get("query") or "") for item in enriched]
        assert not any("地毯" in q for q in queries), f"{rt} unexpectedly got domestic rug: {queries}"


def test_v7_wall_clock_manifest_yaw_and_no_duplicate_keys():
    import json
    from pathlib import Path

    manifest = json.loads(Path("apps/editor/public/hero-assets/manifest.json").read_text())
    entries = manifest.get("entries") or manifest.get("assets") or []
    clock = next((e for e in entries if e.get("id") == "wall-clock-01"), None)
    assert clock is not None, "wall-clock-01 missing from hero manifest"
    assert int(clock.get("yawOffsetDeg") or 0) == 0, f"Expected yawOffsetDeg=0 (+Z forward) on wall-clock-01, got {clock}"
