"""Household safety, lifestyle & preference memory (AgentArts Memory SDK + local JSON mirror)."""

from __future__ import annotations

import asyncio
import json
import os
import re
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

from .config import state_directory
from .telemetry import trace_stage


def _extract_profile_cues(text: str) -> dict[str, Any]:
    cues: dict[str, Any] = {}
    if any(k in text for k in ("轮椅", "无障碍", "适老", "老人", "高龄", "独居", "助行器", "长辈")):
        cues["elderlyWheelchair"] = True
    m_width = re.search(
        r"(?:轮椅[^\d]{0,10}(\d{3,4})\s*(?:mm|毫米)|(\d{3,4})\s*(?:mm|毫米)[^。，,\n]{0,10}轮椅)",
        text,
    )
    if m_width:
        cues["wheelchairWidthMm"] = int(m_width.group(1) or m_width.group(2))
    if any(k in text for k in ("地震", "防震", "抗震", "防倾倒", "防倾覆", "砸床")):
        cues["seismicProtection"] = True
        m_deg = re.search(r"([678])\s*度", text)
        cues["seismicIntensity"] = int(m_deg.group(1)) if m_deg else 7
    if any(k in text for k in ("毫米波", "雷达", "防跌倒", "超感传感器", "鸿蒙智家", "全屋智能", "盲区", "鸿蒙")):
        cues["harmonyRadar"] = True
    if any(k in text for k in ("养猫", "猫咪", "猫爬架", "养狗", "宠物")):
        cues["hasPets"] = True
    if any(k in text for k in ("儿童", "宝宝", "婴儿", "母婴", "二胎")):
        cues["hasKids"] = True
    if "胡桃木" in text:
        cues["preferredMaterial"] = "胡桃木"
    elif "原木" in text or "橡木" in text:
        cues["preferredMaterial"] = "暖原木"
    elif "微水泥" in text or "侘寂" in text:
        cues["preferredMaterial"] = "侘寂微水泥"
    return cues


def format_memory_chips(profile: dict[str, Any]) -> list[dict[str, str]]:
    chips: list[dict[str, str]] = []
    if profile.get("elderlyWheelchair"):
        w = profile.get("wheelchairWidthMm")
        chips.append({
            "key": "elderlyWheelchair",
            "label": f"适老无障碍 · 轮椅{f'{w}mm' if w else '≥1500mm'}",
        })
    if profile.get("seismicProtection"):
        deg = profile.get("seismicIntensity") or 7
        chips.append({
            "key": "seismicProtection",
            "label": f"{deg}度抗震高柜防倾覆",
        })
    if profile.get("harmonyRadar"):
        chips.append({
            "key": "harmonyRadar",
            "label": "鸿蒙毫米波看护≥85%",
        })
    if profile.get("hasPets"):
        chips.append({"key": "hasPets", "label": "宠物友好防抓"})
    if profile.get("hasKids"):
        chips.append({"key": "hasKids", "label": "儿童防撞圆角"})
    if profile.get("preferredMaterial"):
        chips.append({
            "key": "preferredMaterial",
            "label": f"偏爱{profile['preferredMaterial']}",
        })
    for k, v in (profile.get("customTags") or {}).items():
        if isinstance(v, str) and v.strip():
            chips.append({"key": f"custom:{k}", "label": v.strip()})
    return chips


def _local_memory_path() -> Path:
    d = state_directory()
    d.mkdir(parents=True, exist_ok=True)
    return d / "household_memory.json"


def _read_local_memory(scope_key: str) -> dict[str, Any]:
    p = _local_memory_path()
    if not p.exists():
        return {}
    try:
        all_mem = json.loads(p.read_text(encoding="utf-8"))
        key = scope_key.strip() if isinstance(scope_key, str) and scope_key.strip() else "default"
        return dict(all_mem.get(key) or {})
    except Exception:
        return {}


def _write_local_memory(scope_key: str, profile: dict[str, Any], replace: bool = False) -> dict[str, Any]:
    p = _local_memory_path()
    try:
        all_mem = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    except Exception:
        all_mem = {}
    key = scope_key.strip() if isinstance(scope_key, str) and scope_key.strip() else "default"
    if replace:
        merged = dict(profile)
    else:
        merged = {**(all_mem.get(key) or {}), **profile}
    all_mem[key] = merged
    p.write_text(json.dumps(all_mem, ensure_ascii=False, indent=2), encoding="utf-8")
    return merged


def _sync_agentarts_memory(action: str, scope_key: str, payload: dict[str, Any]) -> dict[str, Any]:
    endpoint = os.environ.get("AGENTARTS_MEMORY_URL", "").strip()
    token = os.environ.get("AGENTARTS_MEMORY_TOKEN", "").strip()
    if not endpoint:
        return {}
    req_body = json.dumps(
        {"action": action, "namespace": "actiscape_household", "userId": scope_key, **payload},
        ensure_ascii=False,
    ).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(endpoint, data=req_body, headers=headers, method="POST")
    with urlopen(req, timeout=3.0) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


def get_household_memory(scope_key: str = "default") -> dict[str, Any]:
    profile = _read_local_memory(scope_key)
    cloud_configured = bool(os.environ.get("AGENTARTS_MEMORY_URL", "").strip())
    return {
        "scopeKey": scope_key,
        "provider": "agentarts-memory-sdk" if cloud_configured else "local-persistent-mirror",
        "profile": profile,
        "chips": format_memory_chips(profile),
    }


async def upsert_household_memory(
    scope_key: str = "default",
    patch: dict[str, Any] | None = None,
    text_note: str | None = None,
) -> dict[str, Any]:
    updates = dict(patch or {})
    if text_note and text_note.strip():
        extracted = _extract_profile_cues(text_note)
        if extracted:
            updates.update(extracted)
        else:
            existing = _read_local_memory(scope_key)
            custom = dict(existing.get("customTags") or {})
            slug = re.sub(r"\W+", "_", text_note.strip())[:24] or "tag"
            custom[slug] = text_note.strip()[:28]
            updates["customTags"] = custom
    merged = _write_local_memory(scope_key, updates, replace=False)
    if os.environ.get("AGENTARTS_MEMORY_URL", "").strip():
        try:
            await asyncio.to_thread(
                _sync_agentarts_memory, "upsert", scope_key, {"profile": merged}
            )
        except Exception:
            pass
    return get_household_memory(scope_key)


async def delete_household_memory_key(scope_key: str, key: str) -> dict[str, Any]:
    existing = _read_local_memory(scope_key)
    if key.startswith("custom:"):
        sub = key.split(":", 1)[1]
        custom = dict(existing.get("customTags") or {})
        custom.pop(sub, None)
        existing["customTags"] = custom
    else:
        existing.pop(key, None)
        if key == "elderlyWheelchair":
            existing.pop("wheelchairWidthMm", None)
        if key == "seismicProtection":
            existing.pop("seismicIntensity", None)
    _write_local_memory(scope_key, existing, replace=True)
    if os.environ.get("AGENTARTS_MEMORY_URL", "").strip():
        try:
            await asyncio.to_thread(
                _sync_agentarts_memory, "upsert", scope_key, {"profile": existing}
            )
        except Exception:
            pass
    return get_household_memory(scope_key)


async def recall_and_update_household_memory(
    user_input: str, scope_key: str = "default"
) -> dict[str, Any]:
    """Recall persisted household constraints and merge new cues from user_input."""
    with trace_stage("memory.recall_and_update", {"memory_scope": scope_key}) as span:
        stored = _read_local_memory(scope_key)
        if os.environ.get("AGENTARTS_MEMORY_URL", "").strip():
            try:
                cloud_res = await asyncio.to_thread(
                    _sync_agentarts_memory, "search", scope_key, {"query": user_input}
                )
                if isinstance(cloud_res.get("profile"), dict):
                    stored.update(cloud_res["profile"])
            except Exception:
                pass

        new_cues = _extract_profile_cues(user_input or "")
        if new_cues:
            stored = _write_local_memory(scope_key, {**stored, **new_cues})
            if os.environ.get("AGENTARTS_MEMORY_URL", "").strip():
                try:
                    await asyncio.to_thread(
                        _sync_agentarts_memory, "upsert", scope_key, {"profile": stored}
                    )
                except Exception:
                    pass
        if span is not None:
            span.set_attribute("actiscape.memory.cues_found", bool(stored))
        return stored
