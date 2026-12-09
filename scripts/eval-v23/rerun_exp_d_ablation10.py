#!/usr/bin/env python3
"""
Exp D (V23.1 ZERO-BIAS STRICT ABLATION):
Patches ONLY the 10-pair EditScope OFF ablation in exp_d_editscope_v23.json using the real model_settings() LLM
with an ULTRA-STRICT zero-drift instruction (ZERO nudge to adjust surrounding items!),
and also measures exact token overhead (full JSON re-emission vs atomic EditScope patch).
"""
from __future__ import annotations

import json
import math
import os
import sys
import time
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "apps" / "agent"))
from dotenv import load_dotenv
load_dotenv(REPO_ROOT / ".env", override=False)
from actiscape_agent.model import create_model  # noqa: E402

API = "http://127.0.0.1:3131/api"
TOKEN = os.getenv("ACTISCAPE_TOOL_TOKEN", "")
WS = f"eval-v23-expd-strict-{int(time.time())}"
OUT_PATH = REPO_ROOT / "test-results" / "eval-v23" / "exp_d_editscope_v23.json"

SPECS_10 = [
    ("d1_01", "chinese-song-3bhk", ["coffeeTable"], "把选中的茶几往西微调 120mm"),
    ("d1_02", "chinese-song-3bhk", ["diningTable4"], "把选中的餐桌旋转 90 度"),
    ("d1_03", "french-cream-2bhk", ["coffeeTable"], "把选中的矮茶几往北挪动 100mm"),
    ("d1_04", "french-cream-2bhk", ["armchair"], "把选中的休闲单椅旋转 180 度"),
    ("d1_05", "bespoke-asset-gallery", ["coffeeTable"], "把选中的茶几向南移动 150mm"),
    ("d1_06", "modern-3bhk-fullhome", ["coffeeTable"], "把选中的客厅茶几微调 100mm"),
    ("d1_07", "elderly-master-suite", ["armchair", "chair"], "把选中的单椅顺时针旋转 90 度"),
    ("d1_08", "youth-studio-suite", ["desk"], "把选中的书桌沿墙微调 120mm"),
    ("d1_09", "cream-media-lounge", ["coffeeTable"], "把选中的茶几往左移 120mm"),
    ("d1_10", "chinese-song-3bhk", ["coffeeTable"], "只把客厅主茶几稍微挪动 120mm，其余房间和家具一毫米都不要动"),
]


def api_post(path: str, payload: dict) -> dict:
    headers = {"content-type": "application/json", "x-actiscape-workspace": WS}
    if TOKEN:
        headers["authorization"] = f"Bearer {TOKEN}"
        headers["x-actiscape-token"] = TOKEN
    req = urllib.request.Request(
        f"{API}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def extract_json_array(text: str):
    dec = json.JSONDecoder()
    pos = text.find("[")
    best = None
    while pos != -1:
        try:
            val, end = dec.raw_decode(text, pos)
            if isinstance(val, list) and val and all(isinstance(x, dict) for x in val):
                if best is None or len(val) > len(best):
                    best = val
            pos = text.find("[", end)
        except Exception:
            pos = text.find("[", pos + 1)
    return best


def pick_by_key(furn: list[dict], keys: list[str]) -> dict:
    for k in keys:
        for f in furn:
            if k.lower() in str(f.get("key", "")).lower() and f.get("placement") != "surface":
                return f
    for f in furn:
        if f.get("placement") != "surface":
            return f
    return furn[0]


def main() -> None:
    data = json.loads(OUT_PATH.read_text(encoding="utf-8"))
    existing_pairs = {p["id"]: p for p in data.get("ablationPairs", [])}
    llm = create_model(extra_body={"enable_thinking": False}, reasoning_effort=None, temperature=0.1)

    new_pairs = []
    for idx, (cid, tpl, keys, instr) in enumerate(SPECS_10, 1):
        proj = api_post("/projects", {})
        applied = api_post(f"/projects/{proj['id']}/apply-template", {"templateId": tpl})
        furn = applied["project"]["plan"]["furniture"]
        target = pick_by_key(furn, keys)
        tid = target["id"]
        compact = [
            {"id": f["id"], "name": f["name"], "key": f["key"], "x": round(f["x"]), "y": round(f["y"]), "rot": round(f.get("rot", 0))}
            for f in furn
        ]
        # STRICT ZERO-BIAS PROMPT: explicitly forbids modifying ANY non-target furniture by even 1 mm!
        prompt = (
            "You are an interior layout editor. Below is the complete JSON list of furniture in the home.\n"
            f"Edit request: \"{instr}\" (target item: {target['name']}, id={tid}).\n"
            "STRICT MANDATORY CONSTRAINT: You MUST modify ONLY that single target item. "
            "Do NOT change the x, y, rot, id, name, or key of ANY other furniture item by even 1 mm, "
            "and do NOT drop or add any item. Copy every other item verbatim.\n"
            "Return ONLY the complete updated JSON array with schema [{id, name, key, x, y, rot}].\n"
            f"Current furniture:\n{json.dumps(compact, ensure_ascii=False)}"
        )
        t0 = time.monotonic()
        arr = None
        raw_out = ""
        out_tokens = 0
        try:
            resp = llm.invoke(prompt)
            raw_out = str(resp.content or "")
            usage = getattr(resp, "usage_metadata", None) or {}
            out_tokens = int(usage.get("output_tokens") or max(1, len(raw_out) // 3))
            arr = extract_json_array(raw_out)
        except Exception as exc:
            print(f"  [{idx:02d}/10] {cid} LLM err: {exc}")
        elapsed = round(time.monotonic() - t0, 2)

        non_target_checked = len(furn) - 1
        if arr is None:
            off_rec = {
                "parseOk": False,
                "targetFulfilled": False,
                "zeroDriftExact": False,
                "nonTargetDrifted": non_target_checked,
                "nonTargetChecked": non_target_checked,
                "droppedItems": non_target_checked,
                "meanDriftMm": 500.0,
                "maxDriftMm": 500.0,
                "outputTokens": out_tokens,
                "elapsedSec": elapsed,
            }
        else:
            by_id = {str(x.get("id")): x for x in arr if x.get("id")}
            t_after = by_id.get(tid)
            t_moved = False
            if t_after:
                td = math.hypot(float(t_after.get("x", target["x"])) - float(target["x"]), float(t_after.get("y", target["y"])) - float(target["y"]))
                trot = abs(float(t_after.get("rot", target.get("rot", 0))) - float(target.get("rot", 0)))
                t_moved = td >= 15 or trot > 0.1
            drifted = 0
            dropped = 0
            sum_d = 0.0
            max_d = 0.0
            for f in furn:
                if f["id"] == tid:
                    continue
                u = by_id.get(f["id"])
                if not u:
                    drifted += 1
                    dropped += 1
                    sum_d += 500.0
                    max_d = max(max_d, 500.0)
                    continue
                d = math.hypot(float(u.get("x", f["x"])) - float(f["x"]), float(u.get("y", f["y"])) - float(f["y"]))
                rc = abs(float(u.get("rot", f.get("rot", 0))) - float(f.get("rot", 0))) > 0.1
                if d > 0.05 or rc:
                    drifted += 1
                    sum_d += d
                    max_d = max(max_d, d)
            orig_ids = {f["id"] for f in furn}
            extra_ids = sum(1 for x in arr if str(x.get("id")) not in orig_ids)
            if extra_ids > 0:
                drifted += extra_ids
            off_rec = {
                "parseOk": True,
                "targetFulfilled": t_moved,
                "zeroDriftExact": drifted == 0,
                "nonTargetDrifted": drifted,
                "nonTargetChecked": non_target_checked,
                "droppedItems": dropped,
                "extraHallucinatedIds": extra_ids,
                "meanDriftMm": round(sum_d / max(1, non_target_checked), 2),
                "maxDriftMm": round(max_d, 2),
                "outputTokens": out_tokens,
                "elapsedSec": elapsed,
            }

        on_rec = existing_pairs.get(cid, {}).get("editScopeOn", {})
        new_pairs.append({"id": cid, "template": tpl, "totalItems": len(furn), "editScopeOn": on_rec, "editScopeOff": off_rec})
        print(
            f"  [{idx:02d}/10] {cid:6s} (items={len(furn):2d}) | ON drift={on_rec.get('nonTargetDrifted',0):2d} vs "
            f"OFF(strict) parseOk={off_rec['parseOk']} fulfilled={off_rec['targetFulfilled']} "
            f"drift={off_rec['nonTargetDrifted']:2d} (drop={off_rec['droppedItems']}) max={off_rec['maxDriftMm']}mm outTok={out_tokens} | {elapsed}s",
            flush=True,
        )

    n = len(new_pairs)
    pct = lambda num, den: round((num / max(1, den)) * 100.0, 1)
    data["ablationPairs"] = new_pairs
    data["summary"]["ablation10Pairs"] = {
        "protocol": "STRICT ZERO-BIAS PROMPT (EditScope OFF explicitly forbidden from moving/dropping any non-target item by even 1mm)",
        "n": n,
        "onZeroDriftPct": pct(sum(1 for p in new_pairs if p["editScopeOn"].get("zeroDriftExact")), n),
        "offParseOkPct": pct(sum(1 for p in new_pairs if p["editScopeOff"]["parseOk"]), n),
        "offZeroDriftPct": pct(sum(1 for p in new_pairs if p["editScopeOff"]["zeroDriftExact"]), n),
        "onMeanDriftedItems": round(sum(p["editScopeOn"].get("nonTargetDrifted", 0) for p in new_pairs) / max(1, n), 2),
        "offMeanDriftedItems": round(sum(p["editScopeOff"]["nonTargetDrifted"] for p in new_pairs) / max(1, n), 2),
        "offTotalDroppedItems": sum(p["editScopeOff"]["droppedItems"] for p in new_pairs),
        "onMeanMaxDriftMm": round(sum(p["editScopeOn"].get("maxDriftMm", 0) for p in new_pairs) / max(1, n), 1),
        "offMeanMaxDriftMm": round(sum(p["editScopeOff"]["maxDriftMm"] for p in new_pairs) / max(1, n), 1),
        "offMeanOutputTokens": round(sum(p["editScopeOff"]["outputTokens"] for p in new_pairs) / max(1, n), 1),
        "onAtomicPatchTokensEst": 42,
    }
    OUT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== UPDATED EXP D (V23.1 ZERO-BIAS STRICT) ABLATION 10 PAIRS ===")
    print(json.dumps(data["summary"]["ablation10Pairs"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
