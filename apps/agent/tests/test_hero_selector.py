"""Tests for coherent VLM-annotated 3D hero asset selection."""

from actiscape_agent.hero_selector import (
    enrich_spec_with_hero_assets,
    hero_catalog_summary_for_keys,
    load_hero_manifest,
    recommend_hero_for_item,
    select_room_hero_ensemble,
)


def test_manifest_purged_ugly_props_and_has_vlm_cards():
    assets = load_hero_manifest()
    ids = {a["id"] for a in assets}
    assert len(assets) >= 25
    for retired in ("coffee-table-01", "dining-table-01", "chair-01", "bed-01", "bed-02", "sofa-01", "sofa-02", "desk-01", "shelf-01"):
        assert retired not in ids
    for a in assets:
        assert a.get("aestheticScore", 0) >= 7.0
        assert a.get("materialFamily")
        assert a.get("nativeSizeMm")


def test_nordic_room_selects_light_oak_coherent_ensemble():
    items = [
        {"id": "f1", "key": "sofa", "w": 2200, "d": 900, "h": 820},
        {"id": "f2", "key": "coffeeTable", "w": 1200, "d": 600, "h": 420},
        {"id": "f3", "key": "tvCabinet", "w": 1800, "d": 450, "h": 480},
        {"id": "f4", "key": "bed18", "w": 1800, "d": 2000, "h": 950},
    ]
    ensemble = select_room_hero_ensemble(items, style_id="nordic", floor_mat="oak")
    assert ensemble["f1"]["heroId"] == "modern-sofa-01"
    assert ensemble["f2"]["heroId"] == "modern-coffee-table-04"
    assert ensemble["f3"]["heroId"] == "modern-tv-cabinet-01"
    assert ensemble["f4"]["heroId"] == "modern-bed-02"


def test_chinese_room_selects_chinese_rosewood_set():
    rec_sofa = recommend_hero_for_item("sofa", style_id="chinese", floor_mat="walnut", w=2100, d=850, h=850)
    rec_table = recommend_hero_for_item("teaTable", style_id="chinese", floor_mat="walnut", w=1200, d=650, h=450)
    assert rec_sofa and rec_sofa["heroId"] == "chinese-sofa-01"
    assert rec_table and rec_table["heroId"] == "chinese-table-01"


def test_severe_aspect_drift_falls_back_to_procedural_millwork():
    # Extreme custom 3800mm x 350mm wall-to-wall TV console should NOT distort a GLB
    rec = recommend_hero_for_item("tvCabinet", style_id="modern", floor_mat="oak", w=3800, d=350, h=480)
    assert rec is None


def test_hero_catalog_summary_and_spec_enrichment():
    summary = hero_catalog_summary_for_keys(["coffeeTable", "tvCabinet"], style_id="modern")
    assert "coffeeTable" in summary and summary["coffeeTable"]
    assert all(c["heroId"] != "coffee-table-01" for c in summary["coffeeTable"])

    spec = {
        "rooms": [{"name": "阳光客餐厅", "mat": "oak"}],
        "furniture": [
            {"key": "sofa", "w": 2200, "d": 900, "h": 820},
            {"key": "coffeeTable", "w": 1200, "d": 600, "h": 420},
        ],
    }
    enriched = enrich_spec_with_hero_assets(spec, style_id="nordic")
    assert enriched["furniture"][0]["opt"]["heroId"] == "modern-sofa-01"
    assert enriched["furniture"][1]["opt"]["heroId"] == "modern-coffee-table-04"
