"""Unit tests for V20 Dual-Profile Self-Evolution Engine (User Persona x Scene Archetype)."""

from __future__ import annotations

import os
from pathlib import Path

from actiscape_agent.profile_evolution import (
    get_active_persona_state,
    record_persona_habit,
    resolve_active_evolution_priors,
    set_active_persona,
)


def test_persona_switch_and_habit_distillation_persistence(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("ACTISCAPE_PERSONA_STORE", str(tmp_path / "personas.json"))
    monkeypatch.setenv("ACTISCAPE_EXPERIENCE_LEDGER", str(tmp_path / "ledger.json"))

    # Default persona is family_three_gen
    st0 = get_active_persona_state("ws-test:proj-1")
    assert st0["activePersonaId"] == "family_three_gen"
    assert len(st0["presets"]) == 3

    # Switch to elderly_care and verify workspace-level persistence across projects
    st1 = set_active_persona("ws-test:proj-1", "elderly_care")
    assert st1["activePersonaId"] == "elderly_care"
    st1_other_proj = get_active_persona_state("ws-test:proj-2")
    assert st1_other_proj["activePersonaId"] == "elderly_care"

    # Record a learned habit distilled from manual 3D furniture tweak
    st2 = record_persona_habit(
        "ws-test:proj-1",
        title="书桌靠采光窗并预留 820mm 退椅深",
        summary="用户手动将书桌移近窗户",
        spatial_prior={"preferWindowDesk": True, "deskChairCenterOffsetMm": 820, "doorClearanceMm": 1120},
    )
    assert st2["learnedHabitCount"] == 1
    assert st2["learnedHabits"][0]["title"] == "书桌靠采光窗并预留 820mm 退椅深"

    # Resolve combined User Persona + Scene Archetype priors
    evo = resolve_active_evolution_priors(
        scope_key="ws-test:proj-2",
        scene_meta={"name": "68 m² 父母适老五区改造公寓"},
        prompt="优化卧室轮椅过道",
        household_override={},
    )
    assert evo["personaId"] == "elderly_care"
    assert evo["sceneArchetype"] == "elderly_suite"
    assert evo["mergedMemory"].get("elderlyWheelchair") is True
    assert evo["mergedMemory"].get("harmonyRadar") is True
    assert evo["solverPriors"]["doorClearanceMm"] >= 1120
    assert evo["solverPriors"].get("preferWindowDesk") is True
    assert evo["userHabitsApplied"] >= 4
    assert evo["scenePriorsApplied"] >= 1
    assert "独居长辈适老家庭" in evo["appliedSummaryText"]

    # Switch to young_pet_wfh -> elderlyWheelchair should NOT force-enable by default
    set_active_persona("ws-test:proj-1", "young_pet_wfh")
    evo_young = resolve_active_evolution_priors(
        scope_key="ws-test:proj-3",
        scene_meta={"name": "78 m² 两室一厅小户型"},
        prompt="设计一个小书房和客厅",
        household_override={},
    )
    assert evo_young["personaId"] == "young_pet_wfh"
    assert evo_young["mergedMemory"].get("hasPets") is True
    assert evo_young["mergedMemory"].get("elderlyWheelchair") is None
