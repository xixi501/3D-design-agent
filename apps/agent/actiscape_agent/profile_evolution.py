"""Unified Dual-Profile Self-Evolution Engine (User Persona x Scene Archetype).

Bridges:
1. User Persona Profile (switchable household presets + learned habits distilled from 3D manual tweaks & chat edits)
2. Scene Archetype Profile (gate-verified spatial experience priors from experience_harness.py)

Injected directly into multiroom_generator.py and flows/edit_handler.py so that switching
a user persona or distilling a habit genuinely changes live generated layouts and edits.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import state_directory
from .experience_harness import build_solver_priors, retrieve_applicable_experiences
from .memory_profile import get_household_memory

USER_PERSONA_PRESETS: dict[str, dict[str, Any]] = {
    "elderly_care": {
        "id": "elderly_care",
        "label": "独居长辈适老家庭",
        "shortLabel": "独居长辈适老",
        "summary": "强调 1.5 米轮椅转身净空、高柜靠墙防倒固定、60GHz 顶装康养看护与 2700K 起夜柔和地脚灯。",
        "defaultStyleId": "aging_care",
        "constraints": {
            "elderlyWheelchair": True,
            "wheelchairWidthMm": 1500,
            "seismicProtection": True,
            "seismicIntensity": 7,
            "harmonyRadar": True,
            "preferredMaterial": "暖原木",
            "doorClearanceMm": 1080,
            "preferLowNightLight": True,
        },
        "tags": ["1.5m 轮椅转身", "高柜靠墙防倒", "起夜 2700K 柔光", "60GHz 跌倒看护"],
    },
    "family_three_gen": {
        "id": "family_three_gen",
        "label": "三代同堂品质宅",
        "shortLabel": "三代同堂品质宅",
        "summary": "兼顾长辈起居顺畅、儿童圆角防撞与一家人宽敞客餐厅聚会，偏好温润胡桃木与柔和自然光。",
        "defaultStyleId": "modern",
        "constraints": {
            "elderlyWheelchair": True,
            "seismicProtection": True,
            "seismicIntensity": 7,
            "harmonyRadar": True,
            "hasKids": True,
            "preferredMaterial": "胡桃木",
            "doorClearanceMm": 980,
        },
        "tags": ["长辈房无障碍", "儿童圆角防撞", "温润胡桃木", "高柜防倒固定"],
    },
    "young_pet_wfh": {
        "id": "young_pet_wfh",
        "label": "年轻养宠居家办公",
        "shortLabel": "年轻养宠办公",
        "summary": "偏好书桌靠采光窗并预留 ≥ 800mm 退椅深、耐抓宠物友好面料与轻松明快的原木色调。",
        "defaultStyleId": "japanese",
        "constraints": {
            "hasPets": True,
            "preferWindowDesk": True,
            "deskChairCenterOffsetMm": 800,
            "preferredMaterial": "暖原木",
            "doorClearanceMm": 920,
        },
        "tags": ["书桌靠窗采光", "退椅 ≥ 800mm", "宠物耐抓友好", "清爽原木色调"],
    },
}

DEFAULT_PERSONA_ID = "family_three_gen"


def _persona_store_path() -> Path:
    env_p = os.environ.get("ACTISCAPE_PERSONA_STORE", "").strip()
    if env_p:
        return Path(env_p)
    repo_data = Path(__file__).resolve().parents[3] / "data" / "user_personas.v1.json"
    if repo_data.parent.exists():
        return repo_data
    return state_directory() / "user_personas.v1.json"


def _normalize_workspace_scope(scope_key: str | None) -> str:
    raw = str(scope_key or "default").strip()
    if not raw:
        return "default"
    # Bind User Persona across projects inside the same browser workspace (`ws:...` prefix)
    return raw.split(":", 1)[0] if ":" in raw else raw


def _read_store() -> dict[str, Any]:
    path = _persona_store_path()
    if not path.exists():
        return {"workspaces": {}}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("workspaces"), dict):
            return data
    except Exception:
        pass
    return {"workspaces": {}}


def _write_store(data: dict[str, Any]) -> None:
    path = _persona_store_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    data["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def get_active_persona_state(scope_key: str = "default") -> dict[str, Any]:
    ws_key = _normalize_workspace_scope(scope_key)
    store = _read_store()
    ws = store.get("workspaces", {}).get(ws_key) or {}
    persona_id = str(ws.get("activePersonaId") or DEFAULT_PERSONA_ID)
    if persona_id not in USER_PERSONA_PRESETS:
        persona_id = DEFAULT_PERSONA_ID
    preset = USER_PERSONA_PRESETS[persona_id]
    habits_by_persona = ws.get("learnedHabitsByPersona") or {}
    learned_habits = list(habits_by_persona.get(persona_id) or [])
    all_habits: list[dict[str, Any]] = []
    for pid, hlist in habits_by_persona.items():
        if isinstance(hlist, list):
            for h in hlist:
                if isinstance(h, dict):
                    all_habits.append({**h, "personaId": pid})
    return {
        "workspaceScope": ws_key,
        "activePersonaId": persona_id,
        "activePersona": preset,
        "learnedHabits": learned_habits,
        "learnedHabitCount": len(learned_habits),
        "allLearnedHabits": all_habits,
        "presets": list(USER_PERSONA_PRESETS.values()),
    }


def set_active_persona(scope_key: str, persona_id: str) -> dict[str, Any]:
    if persona_id not in USER_PERSONA_PRESETS:
        raise ValueError(f"Unknown persona preset: {persona_id}")
    ws_key = _normalize_workspace_scope(scope_key)
    store = _read_store()
    workspaces = store.setdefault("workspaces", {})
    ws = workspaces.setdefault(ws_key, {"activePersonaId": persona_id, "learnedHabitsByPersona": {}})
    ws["activePersonaId"] = persona_id
    ws.setdefault("learnedHabitsByPersona", {})
    _write_store(store)
    return get_active_persona_state(scope_key)


def record_persona_habit(
    scope_key: str,
    *,
    title: str,
    summary: str = "",
    persona_id: str | None = None,
    spatial_prior: dict[str, Any] | None = None,
    source_kind: str = "user_3d_tweak",
) -> dict[str, Any]:
    ws_key = _normalize_workspace_scope(scope_key)
    store = _read_store()
    workspaces = store.setdefault("workspaces", {})
    ws = workspaces.setdefault(
        ws_key,
        {"activePersonaId": DEFAULT_PERSONA_ID, "learnedHabitsByPersona": {}},
    )
    pid = persona_id if persona_id in USER_PERSONA_PRESETS else str(ws.get("activePersonaId") or DEFAULT_PERSONA_ID)
    habits_map = ws.setdefault("learnedHabitsByPersona", {})
    plist: list[dict[str, Any]] = list(habits_map.get(pid) or [])

    clean_title = title.strip()[:80]
    existing = next((h for h in plist if h.get("title") == clean_title), None)
    if existing:
        existing["hitCount"] = int(existing.get("hitCount") or 1) + 1
        existing["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if spatial_prior:
            existing["spatialPrior"] = {**(existing.get("spatialPrior") or {}), **spatial_prior}
    else:
        plist.insert(
            0,
            {
                "id": f"HAB-{pid[:3].upper()}-{len(plist) + 1:02d}",
                "title": clean_title,
                "summary": summary.strip()[:180] or clean_title,
                "sourceKind": source_kind,
                "spatialPrior": dict(spatial_prior or {}),
                "hitCount": 1,
                "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        )
    habits_map[pid] = plist[:16]
    _write_store(store)
    return get_active_persona_state(scope_key)


def detect_scene_archetype(scene_meta: dict[str, Any] | None, prompt: str = "") -> tuple[str, str]:
    meta = scene_meta or {}
    text = f"{meta.get('name', '')} {meta.get('domain', '')} {prompt}".lower()
    if any(k in text for k in ("适老", "老人", "长辈", "康养", "轮椅", "康复", "elder")):
        return ("elderly_suite", "适老康养住宅")
    if meta.get("multiFloor") or any(k in text for k in ("双层", "复式", "别墅", "合院", "跃层", "2f")):
        return ("duplex", "双层挑空别墅与合院")
    if any(k in text for k in ("实训", "高校", "具身", "实验", "研讨", "教室")):
        return ("edu_ai_lab", "高校教研与实训空间")
    if any(k in text for k in ("书房", "办公", "工作室", "茶室")):
        return ("study_office", "书房办公与茶室")
    if any(k in text for k in ("展厅", "旗舰", "商业")):
        return ("commercial_harmony", "展厅与智能体验空间")
    return ("three_bedroom_home", "三室两厅标准住宅")


def resolve_active_evolution_priors(
    scope_key: str = "default",
    scene_meta: dict[str, Any] | None = None,
    prompt: str = "",
    household_override: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Fuse User Persona + Learned Habits + Scene Archetype Experience Ledger into actionable priors."""
    persona_state = get_active_persona_state(scope_key)
    preset = persona_state["activePersona"]
    learned_habits: list[dict[str, Any]] = persona_state["learnedHabits"]

    archetype_key, archetype_label = detect_scene_archetype(scene_meta, prompt)
    matched_rules = retrieve_applicable_experiences(
        scene_meta={**(scene_meta or {}), "domain": archetype_key},
        prompt=f"{prompt} {preset['label']}",
        top_k=3,
        increment_hits=False,
    )
    solver_priors = build_solver_priors(matched_rules)

    # Layer 1: Persona preset base constraints
    merged_memory: dict[str, Any] = dict(preset.get("constraints") or {})
    # Layer 2: Learned habits from user's manual 3D tweaks
    for h in learned_habits:
        sp = h.get("spatialPrior") or {}
        if isinstance(sp, dict):
            for k, v in sp.items():
                if k == "doorClearanceMm":
                    solver_priors["doorClearanceMm"] = max(int(solver_priors.get("doorClearanceMm", 900)), int(v))
                elif k == "deskChairCenterOffsetMm":
                    solver_priors["deskChairCenterOffsetMm"] = max(
                        int(solver_priors.get("deskChairCenterOffsetMm", 750)), int(v)
                    )
                elif k == "preferWindowDesk":
                    solver_priors["preferWindowDesk"] = bool(v)
                elif k == "preferredMaterial" and v:
                    merged_memory["preferredMaterial"] = str(v)
    # Apply persona door clearance prior into solver_priors too
    if "doorClearanceMm" in merged_memory:
        solver_priors["doorClearanceMm"] = max(
            int(solver_priors.get("doorClearanceMm", 900)),
            int(merged_memory["doorClearanceMm"]),
        )
    if merged_memory.get("preferWindowDesk"):
        solver_priors["preferWindowDesk"] = True
    if merged_memory.get("deskChairCenterOffsetMm"):
        solver_priors["deskChairCenterOffsetMm"] = int(merged_memory["deskChairCenterOffsetMm"])

    # Layer 3: Explicit project-level household memory overrides
    project_mem = household_override if household_override is not None else get_household_memory(scope_key).get("profile") or {}
    if isinstance(project_mem, dict):
        merged_memory.update(project_mem)

    user_habit_labels = list(preset.get("tags") or [])[:3] + [h["title"] for h in learned_habits[:3]]
    scene_prior_labels = [r.title for r in matched_rules]
    applied_summary = (
        f"已自动沿用当前画像（{preset['label']}）{len(user_habit_labels)} 条习惯"
        f"与「{archetype_label}」场景 {len(scene_prior_labels)} 条高分经验"
    )

    return {
        "personaId": preset["id"],
        "personaLabel": preset["label"],
        "personaShortLabel": preset["shortLabel"],
        "sceneArchetype": archetype_key,
        "sceneArchetypeLabel": archetype_label,
        "userHabitsApplied": len(user_habit_labels),
        "learnedHabitsCount": len(learned_habits),
        "userHabitItems": user_habit_labels,
        "scenePriorsApplied": len(scene_prior_labels),
        "scenePriorItems": [
            {"id": r.id, "title": r.title, "targetSkillId": r.targetSkillId} for r in matched_rules
        ],
        "mergedMemory": merged_memory,
        "solverPriors": solver_priors,
        "appliedSummaryText": applied_summary,
    }
