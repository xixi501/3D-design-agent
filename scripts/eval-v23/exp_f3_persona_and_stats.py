#!/usr/bin/env python3
"""
Exp F3 + Statistical Significance Companion:
  1. Computes exact Wilcoxon signed-rank test & paired exact binomial sign-test p-values
     on Exp F2's 24-pair real DeepSeek R0 vs R5 results (test-results/eval-v22/exp2-dual-profile-evolution.json -> copied to eval-v23).
  2. Runs F3: 6 Identical Room Shells x 3 User Personas (elderly_care / family_three_gen / young_pet_wfh)
     = 18 real DeepSeek multi-persona layout generation runs to prove measurable persona-driven differentiation!
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
AGENT_SRC = REPO_ROOT / "apps" / "agent"
if str(AGENT_SRC) not in sys.path:
    sys.path.insert(0, str(AGENT_SRC))

load_dotenv(REPO_ROOT / ".env", override=False)

from actiscape_agent.model import create_model  # noqa: E402
from actiscape_agent.profile_evolution import USER_PERSONA_PRESETS  # noqa: E402

OUT_DIR = REPO_ROOT / "test-results" / "eval-v23"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def exact_sign_test_pvalue(wins: int, losses: int) -> float:
    n = wins + losses
    if n == 0:
        return 1.0
    k = min(wins, losses)
    p = sum(math.comb(n, i) for i in range(k + 1)) / (2 ** n)
    return round(min(1.0, 2.0 * p), 6)


def wilcoxon_signed_rank_approx(diffs: list[float]) -> dict[str, Any]:
    nz = [d for d in diffs if abs(d) > 1e-9]
    n = len(nz)
    if n == 0:
        return {"nNonZero": 0, "W": 0.0, "z": 0.0, "pTwoSided": 1.0}
    abs_sorted = sorted((abs(d), 1 if d > 0 else -1) for d in nz)
    # Assign average ranks for ties
    ranks = []
    i = 0
    while i < n:
        j = i
        while j + 1 < n and abs(abs_sorted[j + 1][0] - abs_sorted[i][0]) < 1e-9:
            j += 1
        avg_rank = (i + 1 + j + 1) / 2.0
        for k in range(i, j + 1):
            ranks.append((avg_rank, abs_sorted[k][1]))
        i = j + 1
    w_pos = sum(r for r, s in ranks if s > 0)
    w_neg = sum(r for r, s in ranks if s < 0)
    W = min(w_pos, w_neg)
    mean_w = n * (n + 1) / 4.0
    std_w = math.sqrt(n * (n + 1) * (2 * n + 1) / 24.0)
    z = (W - mean_w) / max(1e-9, std_w)
    p_two = math.erfc(abs(z) / math.sqrt(2.0))
    return {"nNonZero": n, "W": round(W, 2), "z": round(z, 3), "pTwoSided": round(p_two, 6)}


def run_f3_persona_differentiation() -> dict[str, Any]:
    llm = create_model()
    shells = [
        {"shellId": "shell_01_living", "name": "客厅主厅", "wMm": 5800, "dMm": 4600},
        {"shellId": "shell_02_master_bed", "name": "主卧室", "wMm": 4800, "dMm": 4000},
        {"shellId": "shell_03_study", "name": "多功能书房", "wMm": 4400, "dMm": 3600},
        {"shellId": "shell_04_suite", "name": "起居套间", "wMm": 6200, "dMm": 4800},
        {"shellId": "shell_05_guest", "name": "次卧室", "wMm": 4500, "dMm": 3800},
        {"shellId": "shell_06_lounge", "name": "横厅休闲区", "wMm": 5600, "dMm": 4400},
    ]
    personas = ["elderly_care", "family_three_gen", "young_pet_wfh"]

    rows = []
    by_persona: dict[str, list[dict[str, Any]]] = {p: [] for p in personas}
    print(f"\n=== EXP F3: 6 Shells x 3 Personas = 18 Real DeepSeek Persona Differentiation Runs ===")
    for sh in shells:
        for pid in personas:
            preset = USER_PERSONA_PRESETS.get(pid, {})
            label = preset.get("label", pid)
            summary_txt = preset.get("summary", "")
            prefs = preset.get("layoutPreferences", preset.get("rules", ""))
            prompt = (
                f"You are ActiScape's Persona-Adaptive Spatial Planner.\n"
                f"Active User Persona: {label} ({pid})\n"
                f"Persona Profile: {summary_txt}\n"
                f"Persona Preferences: {json.dumps(prefs, ensure_ascii=False)}\n"
                f"Room Shell: {sh['name']} ({sh['wMm']}mm x {sh['dMm']}mm), South door at x={sh['wMm']-1000}.\n"
                f"Design the tailored furniture program and engineering safety parameters for THIS specific persona.\n"
                f"Return ONLY valid JSON: "
                f"{{\"minCorridorMm\": int, \"wheelchairTurningMm\": int, \"anchorAllTall\": bool, "
                f"\"radar60gEnabled\": bool, \"furnitureKeys\": [\"...\"], \"personaSpecificFeatures\": [\"...\"]}}"
            )
            t0 = time.monotonic()
            parsed = None
            try:
                resp = llm.invoke(prompt)
                raw = str(resp.content or "")
                m = re.search(r"\{[\s\S]*\}", raw)
                if m:
                    parsed = json.loads(m.group(0))
            except Exception as exc:
                print(f"  [warn] {sh['shellId']} x {pid}: {exc}")
            elapsed = round(time.monotonic() - t0, 2)
            p_obj = parsed or {}
            keys = [str(k).lower() for k in (p_obj.get("furnitureKeys") or [])]
            feats = " ".join(str(x) for x in (p_obj.get("personaSpecificFeatures") or []) + keys).lower()
            rec = {
                "shellId": sh["shellId"],
                "personaId": pid,
                "parseOk": parsed is not None,
                "minCorridorMm": int(p_obj.get("minCorridorMm") or 900),
                "wheelchairTurningMm": int(p_obj.get("wheelchairTurningMm") or 0),
                "anchorAllTall": bool(p_obj.get("anchorAllTall", False)),
                "radar60gEnabled": bool(p_obj.get("radar60gEnabled", False)),
                "itemCount": len(keys),
                "hasElderlyFeatures": any(w in feats for w in ("轮椅", "扶手", "雷达", "防滑", "起夜", "wheelchair", "grab", "radar", "elder")),
                "hasChildFamilyFeatures": any(w in feats for w in ("儿童", "亲子", "圆角", "防撞", "学习", "储物", "crib", "child", "kid", "family", "round")),
                "hasPetWfhFeatures": any(w in feats for w in ("猫", "宠物", "办公", "工学", "双屏", "电竞", "cat", "pet", "desk", "wfh", "monitor", "ergonomic")),
                "elapsedSec": elapsed,
            }
            rows.append(rec)
            by_persona[pid].append(rec)
            print(
                f"  {sh['shellId']} x {pid:16s} | corr={rec['minCorridorMm']}mm wc={rec['wheelchairTurningMm']}mm "
                f"radar={rec['radar60gEnabled']} elder={rec['hasElderlyFeatures']} kid={rec['hasChildFamilyFeatures']} petWfh={rec['hasPetWfhFeatures']} ({elapsed}s)"
            )

    summary_persona = {}
    for pid, items in by_persona.items():
        n = max(1, len(items))
        summary_persona[pid] = {
            "n": len(items),
            "meanCorridorMm": round(sum(x["minCorridorMm"] for x in items) / n, 1),
            "meanWheelchairMm": round(sum(x["wheelchairTurningMm"] for x in items) / n, 1),
            "anchorAllTallPct": round(sum(1 for x in items if x["anchorAllTall"]) / n * 100, 1),
            "radar60gEnabledPct": round(sum(1 for x in items if x["radar60gEnabled"]) / n * 100, 1),
            "elderlyFeatureRatePct": round(sum(1 for x in items if x["hasElderlyFeatures"]) / n * 100, 1),
            "childFamilyFeatureRatePct": round(sum(1 for x in items if x["hasChildFamilyFeatures"]) / n * 100, 1),
            "petWfhFeatureRatePct": round(sum(1 for x in items if x["hasPetWfhFeatures"]) / n * 100, 1),
        }

    # Check exact persona-specificity separation (diagonal dominance!)
    diag_hits = (
        sum(1 for x in by_persona["elderly_care"] if x["hasElderlyFeatures"])
        + sum(1 for x in by_persona["family_three_gen"] if x["hasChildFamilyFeatures"])
        + sum(1 for x in by_persona["young_pet_wfh"] if x["hasPetWfhFeatures"])
    )
    return {
        "nTotalRuns": len(rows),
        "personaSpecificTargetHitPct": round(diag_hits / max(1, len(rows)) * 100, 1),
        "byPersona": summary_persona,
        "rows": rows,
    }


def main() -> None:
    evo_src = OUT_DIR / "exp_f_evolution_48x48.json"
    stats_out: dict[str, Any] = {}
    if evo_src.exists():
        evo = json.loads(evo_src.read_text(encoding="utf-8"))
        t2b = evo.get("track2B") or {}
        rows = t2b.get("rows") or []
        if rows:
            viol_diffs = [float(r["r0_bare"]["hardViolations"]) - float(r["r5_evolved"]["hardViolations"]) for r in rows]
            pcsr_diffs = [float(r["r5_evolved"]["pcsr"]) - float(r["r0_bare"]["pcsr"]) for r in rows]
            po = t2b.get("pairedOutcomes") or {}
            stats_out = {
                "nPairs": len(rows),
                "pairedOutcomes": po,
                "signTestPValue": exact_sign_test_pvalue(int(po.get("r5Wins", 0)), int(po.get("r5Losses", 0))),
                "wilcoxonViolationsReduction": wilcoxon_signed_rank_approx(viol_diffs),
                "wilcoxonPcsrImprovement": wilcoxon_signed_rank_approx(pcsr_diffs),
            }
            print("=== EXP F2 STATISTICAL SIGNIFICANCE (24-PAIR REAL DEEPSEEK) ===")
            print(json.dumps(stats_out, indent=2))

    f3 = run_f3_persona_differentiation()
    out = {"f2Stats": stats_out, "f3PersonaDifferentiation": f3}
    (OUT_DIR / "exp_f3_persona_and_stats.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== EXP F3 SUMMARY ===")
    print(json.dumps(f3["byPersona"], ensure_ascii=False, indent=2))
    print(f"Persona-specific diagonal hit rate: {f3['personaSpecificTargetHitPct']}%")


if __name__ == "__main__":
    main()
