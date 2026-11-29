"""Unit tests for V4 Universal Room Composer, surface Patch schema, parametric multi-room synthesis & style guardrails."""

from actiscape_agent.autonomous_harmonizer import harmonize_autonomous_proposal
from actiscape_agent.hero_selector import recommend_hero_for_item
from actiscape_agent.multiroom_generator import synthesize_parametric_multiroom_spec
from actiscape_agent.room_composer import (
    WallOpening,
    compose_room_furnishings,
    harmonize_spec_palette,
)
from actiscape_agent.schemas import CreateEdit, Patch
from actiscape_agent.style_packs import STYLE_PACKS


def test_patch_schema_allows_surface_hosting_fields():
    edit = CreateEdit(
        type="create",
        key="deskLamp",
        values=Patch(x=1200, y=900, z=500, rot=0, placement="surface", parentObjectId="ns-1"),
    )
    dumped = edit.model_dump(exclude_none=True)
    assert dumped["values"]["placement"] == "surface"
    assert dumped["values"]["parentObjectId"] == "ns-1"


def test_room_composer_synthesizes_rich_3_layer_kitchen_and_bathroom():
    kitchen_ops = [
        WallOpening("south", "door", 1400, 2300),
        WallOpening("north", "window", 1200, 2600),
    ]
    k_items = compose_room_furnishings(
        (0, 0, 4200, 3400),
        room_type="kitchen",
        openings=kitchen_ops,
        style_id="modern",
    )
    k_keys = {i["key"] for i in k_items}
    assert {"counter", "cabWall", "hood", "coffeeMachine"}.issubset(k_keys)
    assert any(i["key"] == "coffeeMachine" and i.get("placement") == "surface" and i.get("z") == 900 for i in k_items)

    bath_ops = [WallOpening("west", "door", 1400, 2250)]
    b_items = compose_room_furnishings(
        (0, 0, 3000, 2600),
        room_type="bathroom",
        openings=bath_ops,
        style_id="modern",
    )
    b_keys = {i["key"] for i in b_items}
    assert {"vanity", "mirrorCabinet", "towelWarmer", "toilet", "shower", "doormat"}.issubset(b_keys)


def test_room_composer_omits_loose_rugs_in_aging_care_mode():
    bed_ops = [
        WallOpening("south", "door", 1600, 2500),
        WallOpening("north", "window", 1100, 2700),
    ]
    normal_items = compose_room_furnishings(
        (0, 0, 4200, 3800),
        room_type="master_bedroom",
        openings=bed_ops,
        style_id="japanese",
    )
    aging_items = compose_room_furnishings(
        (0, 0, 4200, 3800),
        room_type="master_bedroom",
        openings=bed_ops,
        style_id="aging_care",
        aging_care=True,
    )
    assert any(i["key"] == "rug" for i in normal_items)
    assert any(i["key"] == "deskLamp" and i.get("placement") == "surface" for i in normal_items)
    assert not any(i["key"] in ("rug", "roundRug", "doormat") for i in aging_items)


def test_parametric_multiroom_scales_with_area_and_furnishes_every_room():
    _, spec_small = synthesize_parametric_multiroom_spec("生成一套 85㎡ 日式原木两室两厅一厨一卫", STYLE_PACKS["japanese"])
    _, spec_large = synthesize_parametric_multiroom_spec("生成一套 150㎡ 现代极简三室两厅一厨一卫", STYLE_PACKS["modern"])

    w_small = max(max(w["a"][0], w["b"][0]) for w in spec_small["walls"])
    w_large = max(max(w["a"][0], w["b"][0]) for w in spec_large["walls"])
    assert w_large > w_small

    keys_large = {f["key"] for f in spec_large["furniture"]}
    # Verify ALL rooms received Layer 1 + Layer 2 + Layer 3 items
    assert {"sofa", "tvCabinet", "wallPanel", "counter", "cabWall", "hood", "coffeeMachine", "mirrorCabinet", "bed18", "deskLamp", "bookSet"}.issubset(keys_large)
    assert "vanity" in keys_large or "doubleVanity" in keys_large
    assert len(spec_large["furniture"]) >= 45


def test_modern_and_cream_styles_never_pick_european_chandelier():
    rec_mod = recommend_hero_for_item("chandelier", style_id="modern", floor_mat="oak")
    rec_cream = recommend_hero_for_item("chandelier", style_id="cream", floor_mat="herring")
    rec_euro = recommend_hero_for_item("chandelier", style_id="european", floor_mat="marble")
    assert rec_mod is not None and rec_mod["heroId"] == "modern-chandelier-01"
    assert rec_cream is not None and rec_cream["heroId"] == "modern-chandelier-01"
    assert rec_euro is not None and rec_euro["heroId"] == "chandelier-01"


def test_autonomous_harmonizer_hosts_kitchen_wall_cabs_and_surface_espresso():
    cat = {
        "counter": {"w": 2100, "d": 600, "h": 900, "type": "counter"},
        "cabWall": {"w": 1600, "d": 340, "h": 680, "type": "cabinet"},
        "hood": {"w": 860, "d": 480, "h": 520, "type": "hood"},
        "fridge": {"w": 700, "d": 700, "h": 1850, "type": "fridge"},
        "coffeeMachine": {"w": 360, "d": 340, "h": 400, "type": "coffeeMachine"},
    }
    prop = {
        "summary": "kitchen",
        "edits": [
            {"type": "create", "key": k, "values": {"x": 2000, "y": 1500, "rot": 0}}
            for k in cat
        ],
    }
    res = harmonize_autonomous_proposal(
        prop, cat, {"width": 4000, "depth": 3200}, room_type="kitchen", style_id="modern"
    )
    by_key = {e["key"]: e["values"] for e in res["edits"]}
    assert by_key["coffeeMachine"]["placement"] == "surface"
    assert by_key["coffeeMachine"]["z"] == 900
    assert "parentObjectId" not in by_key["coffeeMachine"]
    assert by_key["hood"]["z"] == 1580
    assert by_key["cabWall"]["z"] == 1560
    # Verify upper wall cabinet keeps catalog default size (no FURNITURE_SIZE_CHANGED) AND never overlaps hood or fridge
    assert "w" not in by_key["cabWall"]
    same_wall = abs(by_key["cabWall"]["x"] - by_key["hood"]["x"]) < 300
    if same_wall:
        gap_y = abs(by_key["cabWall"]["y"] - by_key["hood"]["y"]) - (cat["cabWall"]["w"] + cat["hood"]["w"]) / 2.0
        assert gap_y >= 50.0
    else:
        # Opposite East wall: verify clear of fridge
        gap_fridge = abs(by_key["cabWall"]["y"] - by_key["fridge"]["y"]) - (cat["cabWall"]["w"] + cat["fridge"]["w"]) / 2.0
        assert gap_fridge >= 100.0


def test_three_bed_two_bath_synthesizes_7_rooms_3_beds_and_2_full_bathrooms():
    from actiscape_agent.style_packs import match_style_pack

    prompt = "帮我生成一套 115㎡ 现代极简三室两厅一厨两卫，全屋，自由发挥\n\n设计方向：新中式"
    pack = match_style_pack(None, prompt)
    assert pack is not None and pack["id"] == "modern", f"Expected modern style priority, got {pack}"

    arch, spec = synthesize_parametric_multiroom_spec(prompt, pack)
    assert arch == "modern-3bhk-2bath-fullhome"
    room_names = [r["name"] for r in spec["rooms"]]
    assert len(room_names) == 7, f"Expected 7 rooms (3B2L1K2B), got {room_names}"
    baths = [n for n in room_names if "卫" in n or "浴" in n]
    assert len(baths) == 2, f"Expected 2 real bathrooms (主卫+客卫), got {room_names}"

    furn_keys = [f["key"] for f in spec["furniture"]]
    assert furn_keys.count("toilet") == 2, f"Expected 2 toilets, got {furn_keys.count('toilet')}"
    assert furn_keys.count("shower") == 2, f"Expected 2 showers, got {furn_keys.count('shower')}"
    assert sum(1 for k in furn_keys if k in ("vanity", "doubleVanity")) == 2
    assert sum(1 for k in furn_keys if k.startswith("bed")) == 3, "3B2B must have 3 real beds"


def test_custom_7room_gym_closet_gaming_1bed_1kitchen_1bath_house_and_policy_routing():
    from actiscape_agent.multiroom_generator import (
        is_multiroom_generation_request,
        is_multiroom_regeneration_request,
    )
    from actiscape_agent.policy import PolicyController

    prompt = "带家庭健身房、衣帽间、电竞房，然后一个卧室，一个客厅，一个餐厅，一厨一卫的房子"
    assert is_multiroom_generation_request(prompt) is True
    assert is_multiroom_regeneration_request(prompt) is True

    # Even inside an existing non-empty project (mode=edit), PolicyController must route whole-house blueprints to generate_rectangular!
    ctrl = PolicyController()
    fake_project = {"plan": {"rooms": [{"name": "开放客餐厅"}], "furniture": [{"id": "f1", "name": "沙发"}]}}
    dec_regen = ctrl.decide({"input": prompt, "mode": "edit", "selectedIds": []}, fake_project)
    assert dec_regen.route == "generate_rectangular"
    # Localized edits must stay in edit mode!
    dec_edit = ctrl.decide({"input": "把客厅沙发向左移 200mm", "mode": "edit", "selectedIds": []}, fake_project)
    assert dec_edit.route == "edit"
    dec_decor = ctrl.decide({"input": "给当前全屋补齐软装摆件", "mode": "edit", "selectedIds": []}, fake_project)
    assert dec_decor.route == "edit"

    arch, spec = synthesize_parametric_multiroom_spec(prompt, STYLE_PACKS["modern"])
    assert arch == "custom-multiroom-fullhome"
    room_names = [r["name"] for r in spec["rooms"]]
    assert len(room_names) == 7, f"Expected 7 rooms (living+bed+closet+gym+gaming+bath+kitchen), got {room_names}"
    joined = " ".join(room_names)
    for required in ("客餐厅", "主卧", "衣帽间", "健身房", "电竞房", "卫", "厨"):
        assert required in joined, f"Missing required room '{required}' in {room_names}"

    furn_keys = {f["key"] for f in spec["furniture"]}
    assert {"sofa", "diningTable4", "bed18", "cabSlide", "bike", "dumbbellRack", "gamingDesk", "dualMonitorSetup", "counter", "toilet", "shower"}.issubset(
        furn_keys
    ), f"Missing core specialty furniture in {sorted(furn_keys)}"


