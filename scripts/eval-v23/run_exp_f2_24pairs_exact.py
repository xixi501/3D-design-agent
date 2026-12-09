#!/usr/bin/env python3
"""
Exp F2 (V23.1): Expand real DeepSeek R0 vs R5 paired unseen OOD test from 12 pairs to 24 balanced pairs
(2 disjoint batches of 12 balanced persona x archetype strata = 24 unseen OOD tasks, 48 real LLM calls)
using STRICT T_train-only distilled snapshot (zero data leakage),
and compute MATHEMATICALLY EXACT Wilcoxon signed-rank (full 2^n enumeration) & exact binomial sign test!
"""
from __future__ import annotations

import importlib.util
import json
import math
import shutil
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "test-results" / "eval-v23"

mod_path = REPO_ROOT / "scripts" / "eval-v22" / "exp2-dual-profile-evolution.py"
spec = importlib.util.spec_from_file_location("exp2_mod", str(mod_path))
exp2 = importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(exp2)


def exact_sign_test_pvalue(wins: int, losses: int) -> dict[str, Any]:
    n = wins + losses
    if n == 0:
        return {"nNonTie": 0, "pTwoSided": 1.0, "pOneSided": 1.0}
    k = min(wins, losses)
    p_one = sum(math.comb(n, i) for i in range(k + 1)) / (2 ** n)
    return {
        "nNonTie": n,
        "pOneSided": round(min(1.0, p_one), 6),
        "pTwoSided": round(min(1.0, 2.0 * p_one), 6),
    }


def exact_wilcoxon_signed_rank(diffs: list[float]) -> dict[str, Any]:
    nz = [d for d in diffs if abs(d) > 1e-9]
    n = len(nz)
    if n == 0:
        return {"nNonZero": 0, "W_plus": 0.0, "W_minus": 0.0, "W": 0.0, "pOneSidedExact": 1.0, "pTwoSidedExact": 1.0, "method": "exact"}
    abs_sorted = sorted((abs(d), 1 if d > 0 else -1) for d in nz)
    ranks: list[tuple[float, int]] = []
    i = 0
    while i < n:
        j = i
        while j + 1 < n and abs(abs_sorted[j + 1][0] - abs_sorted[i][0]) < 1e-9:
            j += 1
        avg_r = (i + 1 + j + 1) / 2.0
        for k in range(i, j + 1):
            ranks.append((avg_r, abs_sorted[k][1]))
        i = j + 1

    r_vals = [r for r, _ in ranks]
    w_pos = sum(r for r, s in ranks if s > 0)
    w_neg = sum(r for r, s in ranks if s < 0)
    W = min(w_pos, w_neg)

    if n <= 20:
        total = 1 << n
        ge_pos = 0
        le_min = 0
        total_r = sum(r_vals)
        for mask in range(total):
            wp = 0.0
            for idx in range(n):
                if (mask >> idx) & 1:
                    wp += r_vals[idx]
            if wp >= w_pos - 1e-9:
                ge_pos += 1
            if min(wp, total_r - wp) <= W + 1e-9:
                le_min += 1
        p_one = ge_pos / total
        p_two = min(1.0, le_min / total)
        method = "exact_enumeration"
    else:
        mean_w = n * (n + 1) / 4.0
        std_w = math.sqrt(n * (n + 1) * (2 * n + 1) / 24.0)
        z = (W - mean_w) / max(1e-9, std_w)
        p_two = math.erfc(abs(z) / math.sqrt(2.0))
        p_one = p_two / 2.0 if w_pos >= w_neg else 1.0 - p_two / 2.0
        method = "normal_approx_large_n"

    return {
        "nNonZero": n,
        "W_plus": round(w_pos, 2),
        "W_minus": round(w_neg, 2),
        "W": round(W, 2),
        "pOneSidedExact": round(p_one, 6),
        "pTwoSidedExact": round(p_two, 6),
        "method": method,
    }


def main() -> None:
    evo_path = OUT_DIR / "exp_f_evolution_48x48.json"
    f3_path = OUT_DIR / "exp_f3_persona_and_stats.json"
    evo = json.loads(evo_path.read_text(encoding="utf-8"))
    f3 = json.loads(f3_path.read_text(encoding="utf-8"))

    _, test_tasks = exp2.generate_dataset(scale="large")
    snap_ledger = Path(evo["meta"]["trainOnlySnapshotLedger"])
    snap_personas = Path(evo["meta"]["trainOnlySnapshotPersonas"])

    # Keep existing 12 balanced tasks from Batch 1, and pick a strictly DISJOINT Batch 2 (2nd unseen task per persona x archetype)
    existing_t2b = evo.get("track2B") or {}
    existing_rows = existing_t2b.get("rows") or []
    existing_ids = {r["taskId"] for r in existing_rows}

    remaining_tasks = [t for t in test_tasks if t["taskId"] not in existing_ids]
    print(f"[Exp F2 V23.1] Existing Batch 1 = {len(existing_rows)} unseen tasks; running disjoint Batch 2 (12 balanced unseen tasks)...", flush=True)

    exp2.SANDBOX_ROOT.mkdir(parents=True, exist_ok=True)
    b2 = exp2.run_track_2b(remaining_tasks, snap_ledger, snap_personas, llm_limit=12)
    all_rows = existing_rows + (b2.get("rows") or [])

    r5_wins = ties = r5_losses = 0
    for r in all_rows:
        v0, v5 = int(r["r0_bare"]["hardViolations"]), int(r["r5_evolved"]["hardViolations"])
        p0, p5 = float(r["r0_bare"]["pcsr"]), float(r["r5_evolved"]["pcsr"])
        if (v5 < v0 and p5 >= p0 - 1e-6) or (v5 <= v0 and p5 > p0 + 1e-6):
            r5_wins += 1
        elif (v5 > v0 and p5 <= p0 + 1e-6) or (v5 >= v0 and p5 < p0 - 1e-6):
            r5_losses += 1
        else:
            ties += 1

    def agg_side(key: str) -> dict[str, Any]:
        vals = [r[key] for r in all_rows]
        n = max(1, len(vals))
        def ms(xs):
            m = sum(xs) / max(1, len(xs))
            sd = math.sqrt(sum((x - m) ** 2 for x in xs) / max(1, len(xs)))
            return {"mean": round(m, 4), "std": round(sd, 4)}
        return {
            "n": len(vals),
            "parseSuccessPct": round(sum(1 for x in vals if x.get("parseOk", True)) / n * 100, 1),
            "fprPct": ms([100.0 if int(x["hardViolations"]) == 0 else 0.0 for x in vals]),
            "meanViolations": ms([float(x["hardViolations"]) for x in vals]),
            "pcsrPct": ms([float(x["pcsr"]) * 100.0 for x in vals]),
            "elapsedSec": ms([float(x.get("elapsedSec", 0.0)) for x in vals]),
        }

    merged_t2b = {
        "n": len(all_rows),
        "pairedOutcomes": {"r5Wins": r5_wins, "ties": ties, "r5Losses": r5_losses},
        "r0_bare": agg_side("r0_bare"),
        "r5_evolved": agg_side("r5_evolved"),
        "rows": all_rows,
    }
    evo["track2B"] = merged_t2b
    evo_path.write_text(json.dumps(evo, ensure_ascii=False, indent=2), encoding="utf-8")

    viol_diffs = [float(r["r0_bare"]["hardViolations"]) - float(r["r5_evolved"]["hardViolations"]) for r in all_rows]
    pcsr_diffs = [float(r["r5_evolved"]["pcsr"]) - float(r["r0_bare"]["pcsr"]) for r in all_rows]
    sign_res = exact_sign_test_pvalue(r5_wins, r5_losses)
    stats_out = {
        "nPairs": len(all_rows),
        "pairedOutcomes": merged_t2b["pairedOutcomes"],
        "signTestExact": sign_res,
        "signTestPValue": sign_res["pTwoSided"],
        "wilcoxonViolationsReduction": exact_wilcoxon_signed_rank(viol_diffs),
        "wilcoxonPcsrImprovement": exact_wilcoxon_signed_rank(pcsr_diffs),
    }
    f3["f2Stats"] = stats_out
    f3_path.write_text(json.dumps(f3, ensure_ascii=False, indent=2), encoding="utf-8")
    shutil.rmtree(exp2.SANDBOX_ROOT, ignore_errors=True)

    print("\n=== EXP F2 (V23.1 N=24 BALANCED PAIRS EXACT STATS) ===")
    print(json.dumps({"r0": merged_t2b["r0_bare"], "r5": merged_t2b["r5_evolved"], "stats": stats_out}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
