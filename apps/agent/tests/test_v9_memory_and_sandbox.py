import pytest
from actiscape_agent.memory_profile import (
    delete_household_memory_key,
    get_household_memory,
    recall_and_update_household_memory,
    upsert_household_memory,
)
from actiscape_agent.sandbox_solver import solve_safe_placements_local


@pytest.mark.asyncio
async def test_v9_household_memory_capsule_crud(tmp_path, monkeypatch):
    monkeypatch.setenv("ACTISCAPE_AGENT_STATE_DIR", str(tmp_path))
    monkeypatch.delenv("AGENTARTS_MEMORY_URL", raising=False)

    res = await upsert_household_memory(
        "test-scope",
        text_note="家里有高龄老人坐轮椅，养猫，偏爱胡桃木，7度防震",
    )
    keys = {c["key"] for c in res["chips"]}
    assert "elderlyWheelchair" in keys
    assert "hasPets" in keys
    assert "preferredMaterial" in keys
    assert "seismicProtection" in keys

    after_del = await delete_household_memory_key("test-scope", "hasPets")
    keys_after = {c["key"] for c in after_del["chips"]}
    assert "hasPets" not in keys_after
    assert "elderlyWheelchair" in keys_after

    recalled = await recall_and_update_household_memory("把书桌往左移一点", scope_key="test-scope")
    assert recalled.get("elderlyWheelchair") is True

    # Strict workspace isolation: another visitor scope must NOT inherit test-scope tags
    other_view = get_household_memory("visitor-b-isolated")
    assert other_view["chips"] == []
    assert other_view["profile"] == {}


@pytest.mark.asyncio
async def test_v10_procurement_distinguishes_unanchored_vs_planned_anchored(monkeypatch):
    from actiscape_agent.procurement_client import generate_procurement_quote

    monkeypatch.delenv("PROCUREMENT_AGENT_URL", raising=False)
    base_plan = {
        "source": {"safetyProfile": {"enabled": True, "elderlyWheelchair": True, "radarCheck": True}},
        "furniture": [
            {"id": "w1", "name": "床侧衣柜", "key": "wardrobe", "w": 1200, "d": 550, "h": 2100, "opt": {}},
            {"id": "w2", "name": "示范锚固柜", "key": "bookcase", "w": 900, "d": 350, "h": 2000, "opt": {"wallAnchored": True}},
        ],
    }
    before = await generate_procurement_quote(
        "p-before", base_plan, issue_codes=["SEISMIC_TOPPLE_BED_HAZARD", "WHEELCHAIR_CORRIDOR_BLOCKED"]
    )
    assert before["retrofitMode"] == "hazard_remediation"
    anchor_before = next(i for i in before["lineItems"] if i["category"] == "seismic_anchor")
    assert anchor_before["quantity"] == 1
    assert anchor_before["retrofitStatus"] == "unanchored_hazard"
    assert any(i["category"] == "threshold_ramp" for i in before["lineItems"])
    assert any(i["category"] == "night_motion_light" for i in before["lineItems"])

    anchored_plan = {
        **base_plan,
        "furniture": [
            {**base_plan["furniture"][0], "opt": {"wallAnchored": True}},
            base_plan["furniture"][1],
        ],
    }
    after = await generate_procurement_quote("p-after", anchored_plan, issue_codes=[])
    assert after["retrofitMode"] == "planned_retrofit_bom"
    anchor_after = next(i for i in after["lineItems"] if i["category"] == "seismic_anchor")
    assert anchor_after["quantity"] == 2
    assert anchor_after["retrofitStatus"] == "planned_anchored"


def test_v9_sandbox_solver_produces_wall_anchored_safe_poses():
    plan = {
        "nodes": [
            {"id": "n1", "x": 0, "y": 0},
            {"id": "n2", "x": 4200, "y": 0},
            {"id": "n3", "x": 4200, "y": 3800},
            {"id": "n4", "x": 0, "y": 3800},
        ],
        "walls": [
            {"id": "w1", "a": "n1", "b": "n2", "t": 200},
            {"id": "w2", "a": "n2", "b": "n3", "t": 200},
            {"id": "w3", "a": "n3", "b": "n4", "t": 200},
            {"id": "w4", "a": "n4", "b": "n1", "t": 200},
        ],
        "openings": [
            {"id": "d1", "wall": "w3", "type": "door", "pos": 2100, "width": 900},
        ],
        "furniture": [
            {"id": "bed1", "key": "bed18", "type": "bed", "name": "双人床", "x": 2100, "y": 1400, "w": 1800, "d": 2000, "h": 950, "rot": 0},
            {"id": "bk1", "key": "bookcase", "type": "bookcase", "name": "高书柜", "x": 2100, "y": 3300, "w": 900, "d": 350, "h": 2100, "rot": 180},
        ],
    }
    solved = solve_safe_placements_local(plan, target_ids=["bk1"])
    assert len(solved["recommendations"]) == 1
    rec = solved["recommendations"][0]
    assert rec["id"] == "bk1"
    assert rec.get("wallAnchored") is True
