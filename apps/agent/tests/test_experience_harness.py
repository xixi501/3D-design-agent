from __future__ import annotations

import pytest

from actiscape_agent.experience_harness import (
    build_solver_priors,
    distill_experience_entry,
    load_experience_ledger,
    promote_experience_to_skill_patch,
    retrieve_applicable_experiences,
    run_ab_evolution_benchmark,
    summarize_ledger,
)


def test_seed_ledger_and_summary(tmp_path, monkeypatch):
    ledger_file = tmp_path / "experience_ledger.v1.json"
    monkeypatch.setenv("ACTISCAPE_EXPERIENCE_LEDGER", str(ledger_file))

    rules = load_experience_ledger()
    assert len(rules) >= 6
    summary = summarize_ledger(rules)
    assert summary["totalRules"] == len(rules)
    assert summary["promotedPatches"] >= 3
    assert summary["bySource"]["gate_repair"] >= 1
    assert summary["bySource"]["user_3d_tweak"] >= 1


def test_gate_verified_distillation_blocks_unverified_and_records_valid(tmp_path, monkeypatch):
    monkeypatch.setenv("ACTISCAPE_EXPERIENCE_LEDGER", str(tmp_path / "ledger.json"))
    load_experience_ledger()

    with pytest.raises(ValueError, match="Unverified"):
        distill_experience_entry(
            title="错误轨迹不应入库",
            summary="未通过几何门禁",
            source_kind="user_3d_tweak",
            applicable_domains=["general"],
            trigger_codes=["COLLISION"],
            spatial_prior={"doorClearanceMm": 500},
            prompt_guidance="bad",
            verified_by_gate=False,
        )

    entry = distill_experience_entry(
        title="茶室博古架强制贴承重内墙并预留 1100mm 品茗动线",
        summary="用户手动将博古架内推贴墙并通过 0.01mm 碰撞与 7 度防倾覆校验。",
        source_kind="user_3d_tweak",
        applicable_domains=["duplex", "general"],
        trigger_codes=["SEISMIC_TOPPLE_RISK"],
        spatial_prior={"doorClearanceMm": 1100, "autoWallAnchorMinHeightMm": 1300},
        prompt_guidance="茶室高博古架一律靠实墙锚固并留足 1100mm 通道。",
        target_skill_id="tea-room",
        verified_by_gate=True,
    )
    assert entry.id.startswith("EXP-USR-")
    assert entry.verifiedByGate is True

    # Calling again with identical title increments hitCount instead of duplicating
    entry2 = distill_experience_entry(
        title="茶室博古架强制贴承重内墙并预留 1100mm 品茗动线",
        summary="二次命中",
        source_kind="user_3d_tweak",
        applicable_domains=["duplex", "general"],
        trigger_codes=["SEISMIC_TOPPLE_RISK"],
        spatial_prior={"doorClearanceMm": 1100, "autoWallAnchorMinHeightMm": 1300},
        prompt_guidance="茶室高博古架一律靠实墙锚固并留足 1100mm 通道。",
        target_skill_id="tea-room",
        verified_by_gate=True,
    )
    assert entry2.id == entry.id
    assert entry2.hitCount == 2


def test_ab_evolution_benchmark_and_canary_promotion(tmp_path, monkeypatch):
    monkeypatch.setenv("ACTISCAPE_EXPERIENCE_LEDGER", str(tmp_path / "ledger.json"))
    rules = load_experience_ledger()

    matched = retrieve_applicable_experiences({"domain": "medical_rehab", "multiFloor": True}, "医养病房门洞净空")
    priors = build_solver_priors(matched)
    assert priors["doorClearanceMm"] >= 1080

    for cid in ("elderly_wardrobe_door", "medical_hall_radar", "commercial_desk_swing"):
        ab = run_ab_evolution_benchmark(cid)
        assert ab["evolved"]["firstPassViolations"] == 0
        assert ab["evolved"]["firstPassViolations"] < ab["baseline"]["firstPassViolations"]
        assert ab["evolved"]["sandboxRetries"] < ab["baseline"]["sandboxRetries"]
        assert ab["evolved"]["firstPassSuccess"] is True

    cand = next(r for r in rules if r.promotedPatchStatus == "candidate")
    promoted = promote_experience_to_skill_patch(cand.id)
    assert promoted.promotedPatchStatus == "promoted"
    assert len(promoted.patchHash) == 12
