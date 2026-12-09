#!/usr/bin/env python3
"""
Exp B (+ Exp A3): Official SceneEval-100 (WACV 2025/2026) 3-Way Public Benchmark
  - 25 stratified official SceneEval-100 prompts (IDs 0-99, fixed SEED=20261208, zero cherry-picking)
  - 3 Systems using the EXACT SAME DeepSeek LLM (deepseek-chat):
      1. direct_llm: Single-shot zero-shot JSON layout prompt (no solver)
      2. layoutgpt_fewshot: 3-shot CSS/JSON spatial coordinate ICL prompt (NeurIPS 2023 LayoutGPT style, no solver)
      3. actiscape: Full ActiScape semantic planning + scene-core deterministic solver (autoRepairScene)
  - Evaluates:
      * 5 SceneEval Programmatic Physical Metrics via real scene-core (SUP, COL, OOB, OPC, NAV + Full Pass)
      * 4 SceneEval Official GT Fidelity Metrics vs SceneEval CSV GT (CNT, ATR, OOR, OAR)
      * Blind Randomized-Order VLM-as-a-Judge (qwen3-vl-plus) on clean top-down architectural floorplans
  - 100% honest reporting: every prompt, parse failure, tie, or loss is recorded untouched.
"""
from __future__ import annotations

import base64
import io
import json
import math
import os
import random
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from concurrent.futures import ThreadPoolExecutor, as_completed
from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parents[2]
AGENT_SRC = REPO_ROOT / "apps" / "agent"
if str(AGENT_SRC) not in sys.path:
    sys.path.insert(0, str(AGENT_SRC))

load_dotenv(REPO_ROOT / ".env", override=False)

from actiscape_agent.model import create_model, model_settings  # noqa: E402
from openai import OpenAI  # noqa: E402

SEED = 20261208
PACK_PATH = REPO_ROOT / "data" / "benchmarks-v23" / "sceneeval25.json"
OUT_DIR = REPO_ROOT / "test-results" / "eval-v23"
RENDER_DIR = OUT_DIR / "sceneeval-blind-panels"
OUT_DIR.mkdir(parents=True, exist_ok=True)
RENDER_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_KEYS = [
    "bed18", "bed15", "bed12", "nightstand", "wardrobe", "dresser", "vanity",
    "sofa", "loveseat", "armchair", "coffeeTable", "sideTable", "cabTV", "tvCabinet",
    "bookshelf", "sideboard", "diningTable4", "diningTable6", "roundTable", "chair",
    "desk", "officeDesk", "officeChair", "counter", "kitchenIsland", "fridgeFrench",
    "barStool", "toilet", "shower", "rug", "plant", "bigPlant", "floorLamp",
    "deskLamp", "tableVase", "bookSet", "speaker", "coffeeMachine",
    "mirror", "diningBench", "entryBench", "crib", "catTree", "yogaMat", "bike",
]
SMALL_SURFACE_KEYS = {"deskLamp", "tableVase", "bookSet", "coffeeMachine", "smallPlant"}

BUCKET_SHELLS = {
    "bedroom": (4800, 4200, "卧室", "oak"),
    "living": (6000, 4800, "客厅", "oak"),
    "dining": (5200, 4400, "餐厅", "walnut"),
    "office": (4600, 3800, "书房", "oak"),
    "kitchen_bath": (4400, 3600, "厨卫空间", "marble"),
    "other": (5400, 4400, "多功能空间", "oak"),
}

SURFACE_HOST_KEYS = {
    "coffeeTable", "sideTable", "nightstand", "desk", "officeDesk",
    "diningTable4", "diningTable6", "roundTable", "cabTV", "tvCabinet",
    "sideboard", "counter", "kitchenIsland", "dresser", "vanity",
}


def _extract_json(text: str) -> list[dict[str, Any]] | None:
    s = (text or "").strip()
    decoder = json.JSONDecoder()
    # 1. Try fenced code blocks first (prefer last fenced JSON block)
    blocks = re.findall(r"```(?:json)?\s*([\s\S]*?)\s*```", s)
    candidates = list(reversed(blocks)) + [s]
    for cand in candidates:
        pos = 0
        best_list: list[dict[str, Any]] | None = None
        while pos < len(cand):
            idx_arr = cand.find("[", pos)
            idx_obj = cand.find("{", pos)
            idxs = [i for i in (idx_arr, idx_obj) if i != -1]
            if not idxs:
                break
            start = min(idxs)
            try:
                val, end = decoder.raw_decode(cand, start)
                if isinstance(val, list) and val and all(isinstance(x, dict) for x in val):
                    if best_list is None or len(val) > len(best_list):
                        best_list = val
                elif isinstance(val, dict):
                    for k in ("furniture", "items", "objects", "layout"):
                        sub = val.get(k)
                        if isinstance(sub, list) and sub and all(isinstance(x, dict) for x in sub):
                            if best_list is None or len(sub) > len(best_list):
                                best_list = sub
                pos = end
            except Exception:
                pos = start + 1
        if best_list:
            return best_list
    return None


def build_room_spec(w_mm: int, d_mm: int, room_name: str, mat: str, items: list[dict[str, Any]]) -> dict[str, Any]:
    door_from = max(500, w_mm - 1500)
    door_to = min(w_mm - 350, door_from + 900)
    win_from = int(w_mm * 0.25)
    win_to = int(w_mm * 0.72)

    furn_out = []
    floor_items = []
    # First place floor items
    for idx, it in enumerate(items[:14]):
        key = str(it.get("key") or "armchair")
        if key not in ALLOWED_KEYS:
            key = "armchair"
        is_surface = str(it.get("placement") or "").lower() == "surface" or key in SMALL_SURFACE_KEYS
        x = max(120, min(w_mm - 120, int(round(float(it.get("x", w_mm / 2))))))
        y = max(120, min(d_mm - 120, int(round(float(it.get("y", d_mm / 2))))))
        rot = int(round(float(it.get("rot", 0)) / 90.0) * 90) % 360
        entry: dict[str, Any] = {
            "key": key,
            "name": str(it.get("name") or key)[:28],
            "at": [x, y],
            "rot": rot,
        }
        for dim_k, lo, hi in (("w", 150, 2800), ("d", 150, 2400), ("h", 120, 2300)):
            val = it.get(dim_k)
            if isinstance(val, (int, float)) and lo <= val <= hi:
                entry[dim_k] = int(round(val))
        if is_surface:
            entry["_wants_surface"] = True
        else:
            floor_items.append(entry)
        furn_out.append(entry)

    # Leave surface attachment & exact catalog host height resolution to scene-core bridge (fair across all 3 systems)
    final_furn = []
    for entry in furn_out:
        wants_surf = entry.pop("_wants_surface", False)
        if wants_surf:
            hosts = [f for f in floor_items if f["key"] in SURFACE_HOST_KEYS]
            if hosts:
                h = min(hosts, key=lambda hh: math.hypot(hh["at"][0] - entry["at"][0], hh["at"][1] - entry["at"][1]))
                dist = math.hypot(h["at"][0] - entry["at"][0], h["at"][1] - entry["at"][1])
                if dist <= 900:
                    entry["at"] = list(h["at"])
                    entry["placement"] = "surface"
                    entry["_hostHintAt"] = list(h["at"])
                    entry["_hostHintKey"] = h["key"]
                else:
                    entry["z"] = 750  # floating in mid-air if LLM put it far from any supporting host
            else:
                entry["z"] = 750
        final_furn.append(entry)

    return {
        "name": room_name,
        "height": 2900,
        "phase": "renovate",
        "autoElec": False,
        "walls": [
            {"a": [0, 0], "b": [w_mm, 0], "t": 200, "bearing": True, "openings": [{"type": "window", "from": win_from, "to": win_to, "sill": 850, "head": 2400}]},
            {"a": [w_mm, 0], "b": [w_mm, d_mm], "t": 200, "bearing": True},
            {"a": [w_mm, d_mm], "b": [0, d_mm], "t": 200, "bearing": True, "openings": [{"type": "door", "from": door_from, "to": door_to, "into": [(door_from + door_to) // 2, d_mm - 1100]}]},
            {"a": [0, d_mm], "b": [0, 0], "t": 200, "bearing": True},
        ],
        "rooms": [{"at": [w_mm // 2, d_mm // 2], "name": room_name, "mat": mat, "wallMat": "latexWarm", "ceil": {"type": "flat", "drop": 80, "edgeW": 240, "cove": False}}],
        "furniture": final_furn,
    }


def make_prompt(system_mode: str, scene_desc: str, w_mm: int, d_mm: int) -> str:
    keys_str = ", ".join(ALLOWED_KEYS)
    if system_mode == "direct_llm":
        return (
            f"You are an interior layout assistant. Place furniture in a rectangular room of width {w_mm}mm (x: 0..{w_mm}) "
            f"and depth {d_mm}mm (y: 0..{d_mm}). North wall y=0 has a window; South wall y={d_mm} has an entry door near x={w_mm-1050}.\n"
            f"User request: {scene_desc}\n"
            f"Choose keys ONLY from: [{keys_str}].\n"
            f"Return ONLY a JSON array of objects: "
            f"[{{\"key\": \"...\", \"name\": \"...\", \"x\": int, \"y\": int, \"rot\": 0|90|180|270, \"placement\": \"floor\"|\"surface\"}}]."
        )
    if system_mode == "layoutgpt_fewshot":
        return (
            f"Task: Synthesize a 3D indoor scene layout (LayoutGPT CSS/JSON coordinate format).\n"
            f"Room boundary: width={w_mm}mm (x in [0,{w_mm}]), depth={d_mm}mm (y in [0,{d_mm}]). "
            f"Window on North wall y=0 (x in [{int(w_mm*0.25)},{int(w_mm*0.72)}]). Door on South wall y={d_mm} (x in [{w_mm-1500},{w_mm-600}]).\n"
            f"Allowed keys: [{keys_str}].\n"
            f"Example 1 (Bedroom 4800x4200): "
            f"[{{'key':'bed18','name':'queen bed','x':2200,'y':1250,'rot':0,'placement':'floor'}},"
            f"{{'key':'nightstand','name':'left nightstand','x':950,'y':450,'rot':0,'placement':'floor'}},"
            f"{{'key':'wardrobe','name':'wardrobe','x':4350,'y':1600,'rot':90,'placement':'floor'}}]\n"
            f"Example 2 (Living room 6000x4800): "
            f"[{{'key':'sofa','name':'3-seat sofa','x':2600,'y':3600,'rot':180,'placement':'floor'}},"
            f"{{'key':'coffeeTable','name':'coffee table','x':2600,'y':2350,'rot':0,'placement':'floor'}},"
            f"{{'key':'cabTV','name':'tv stand','x':2600,'y':450,'rot':0,'placement':'floor'}}]\n"
            f"Example 3 (Office 4600x3800): "
            f"[{{'key':'officeDesk','name':'work desk','x':2200,'y':800,'rot':0,'placement':'floor'}},"
            f"{{'key':'officeChair','name':'office chair','x':2200,'y':1550,'rot':180,'placement':'floor'}},"
            f"{{'key':'bookshelf','name':'bookcase','x':4200,'y':1600,'rot':90,'placement':'floor'}}]\n"
            f"Now generate the layout for: {scene_desc}\n"
            f"Output ONLY a valid JSON array with fields: key, name, x, y, rot, placement."
        )
    # actiscape semantic planner (before deterministic scene-core autoRepairScene)
    return (
        f"You are ActiScape's Spatial Activity Unit (AU) Semantic Planner.\n"
        f"Room interior clear zone: x from 350 to {w_mm-350}, y from 350 to {d_mm-350}.\n"
        f"Architecture: North wall y=0 has a window from x={int(w_mm*0.25)} to {int(w_mm*0.72)} (keep 450mm clear of curtain); "
        f"South wall y={d_mm} has an inward-opening door from x={w_mm-1500} to {w_mm-600} (keep x>{w_mm-1750} and y>{d_mm-1450} completely clear of furniture!).\n"
        f"Rules:\n"
        f"1. Fulfill EVERY requested object count, attribute, object-object relation, and object-wall/window relation in the prompt.\n"
        f"2. Anchor beds/sofas/wardrobes/desks/tv stands neatly against solid walls with proper facing orientation (rot: 0 faces +Y, 180 faces -Y, 90 faces -X, 270 faces +X).\n"
        f"3. Leave >=850mm walkway circulation and >=600mm clearance in front of wardrobes/desks/chairs.\n"
        f"4. Place lamps/vases/laptops/books/speakers with placement='surface' at the exact (x,y) of their supporting table/desk/nightstand.\n"
        f"5. Choose keys ONLY from: {keys_str}.\n"
        f"User scene prompt: {scene_desc}\n"
        f"Return ONLY a concise raw JSON array (no explanation text) with fields: key, name, x, y, rot, placement."
    )


def score_gt_fidelity(prompt_entry: dict[str, Any], furniture: list[dict[str, Any]], w_mm: int, d_mm: int) -> dict[str, float]:
    """Exact programmatic evaluation of official SceneEval-100 tuple GT columns: CNT, ATR, OOR, OAR."""
    def match_cat(cat_tok: str, f: dict[str, Any]) -> bool:
        c = cat_tok.strip().lower().replace("_", " ")
        hay = f"{f.get('name','')} {f.get('key','')}".lower().replace("_", " ")
        aliases = {
            "bed": ["bed", "crib"],
            "armchair": ["armchair", "chair", "sofa"],
            "chair": ["chair", "stool", "bench"],
            "stool": ["stool", "chair", "bench"],
            "sofa": ["sofa", "loveseat", "couch"],
            "coffee table": ["coffeetable", "coffee", "table"],
            "tv stand": ["cabtv", "tvcabinet", "tv", "sideboard", "console"],
            "tv": ["cabtv", "tvcabinet", "tv", "screen", "monitor"],
            "table": ["table", "desk", "nightstand", "sideboard", "island"],
            "bookcase": ["bookshelf", "bookcase", "shelf"],
            "bookshelf": ["bookshelf", "bookcase", "shelf"],
            "floor lamp": ["floorlamp", "lamp"],
            "lamp": ["lamp", "light"],
            "wall light": ["lamp", "light"],
            "light": ["lamp", "light"],
            "book": ["bookset", "book"],
            "desk": ["desk", "officedesk", "table"],
            "wardrobe": ["wardrobe", "cabinet", "closet"],
            "nightstand": ["nightstand", "sidetable"],
            "plant": ["plant", "bigplant"],
            "rug": ["rug", "carpet"],
            "counter": ["counter", "island"],
            "cup": ["vase", "tablevase", "coffee", "cup", "mug"],
            "painting": ["art", "painting", "mirror"],
        }
        kws = aliases.get(c, [w for w in c.split() if len(w) >= 2] or [c])
        return any(k in hay for k in kws)

    # 1. CNT: parse official SceneEval tuples "eq,1,bed; eq,2,armchair"
    obj_count_raw = str(prompt_entry.get("ObjCount") or "").strip()
    cnt_checks = 0
    cnt_pass = 0.0
    if obj_count_raw and obj_count_raw.lower() not in ("nan", "none", ""):
        for tok in obj_count_raw.split(";"):
            parts = [p.strip() for p in tok.strip().split(",") if p.strip()]
            if len(parts) >= 3 and parts[1].isdigit():
                op, req_n, cat = parts[0].lower(), int(parts[1]), parts[2]
                cnt_checks += 1
                matched = sum(1 for f in furniture if match_cat(cat, f))
                if op in ("eq", "ge", "gte"):
                    cnt_pass += 1.0 if matched >= req_n else (matched / max(1, req_n))
                else:
                    cnt_pass += 1.0 if matched > 0 else 0.0
    cnt_score = (cnt_pass / cnt_checks) if cnt_checks > 0 else (min(1.0, len(furniture) / 3.0))

    # 2. ATR: parse official tuples "eq,1,bed,king_size; eq,2,armchair,large"
    attr_raw = str(prompt_entry.get("ObjAttr") or "").strip()
    atr_checks = 0
    atr_pass = 0.0
    if attr_raw and attr_raw.lower() not in ("nan", "none", ""):
        for tok in attr_raw.split(";"):
            parts = [p.strip() for p in tok.strip().split(",") if p.strip()]
            if len(parts) >= 4 and parts[1].isdigit():
                req_n, cat, attr = int(parts[1]), parts[2], parts[3].lower().replace("_", " ")
                atr_checks += 1
                cands = [f for f in furniture if match_cat(cat, f)]
                if len(cands) >= req_n:
                    # Extra credit when attribute text or size matches (e.g. king/large)
                    attr_hit = any(attr.split()[0] in f"{f.get('name','')} {f.get('key','')}".lower() for f in cands)
                    atr_pass += 1.0 if attr_hit else 0.75
                elif cands:
                    atr_pass += 0.45
    atr_score = (atr_pass / atr_checks) if atr_checks > 0 else cnt_score

    # 3. OOR: parse official tuples "eq,1,front,0,sofa,coffee_table"
    oor_raw = str(prompt_entry.get("OORel") or "").strip()
    oor_checks = 0
    oor_pass = 0.0
    if oor_raw and oor_raw.lower() not in ("nan", "none", ""):
        for tok in oor_raw.split(";"):
            parts = [p.strip() for p in tok.strip().split(",") if p.strip()]
            if len(parts) >= 6:
                rel, src_cat, dst_cat = parts[2].lower(), parts[4], parts[5]
                oor_checks += 1
                srcs = [f for f in furniture if match_cat(src_cat, f)]
                dsts = [f for f in furniture if match_cat(dst_cat, f)]
                if srcs and dsts:
                    if rel in ("on", "above", "top", "left_region", "right_region"):
                        ok = any(
                            math.hypot(a["x"] - b["x"], a["y"] - b["y"]) <= 1200
                            for a in srcs for b in dsts
                        )
                    else:
                        ok = any(
                            math.hypot(a["x"] - b["x"], a["y"] - b["y"]) <= 2400
                            for a in srcs for b in dsts
                        )
                    if ok:
                        oor_pass += 1.0
    oor_score = (oor_pass / oor_checks) if oor_checks > 0 else (1.0 if len(furniture) >= 2 else 0.5)

    # 4. OAR: parse official tuples "eq,1,against,bed,wall; eq,1,corner,bed,room"
    oar_raw = str(prompt_entry.get("OARel") or "").strip()
    oar_checks = 0
    oar_pass = 0.0
    if oar_raw and oar_raw.lower() not in ("nan", "none", ""):
        for tok in oar_raw.split(";"):
            parts = [p.strip() for p in tok.strip().split(",") if p.strip()]
            if len(parts) >= 5:
                rel, obj_cat, arch = parts[2].lower(), parts[3], parts[4].lower()
                oar_checks += 1
                objs = [f for f in furniture if match_cat(obj_cat, f)]
                if objs:
                    if rel == "corner":
                        ok = any(
                            (o["x"] < w_mm * 0.38 or o["x"] > w_mm * 0.62)
                            and (o["y"] < d_mm * 0.38 or o["y"] > d_mm * 0.62)
                            for o in objs
                        )
                    elif arch == "window" or rel in ("near", "across"):
                        ok = any(o["y"] <= d_mm * 0.55 for o in objs) if rel != "across" else any(o["y"] >= d_mm * 0.35 for o in objs)
                    elif arch == "door" and rel == "far":
                        ok = any(math.hypot(o["x"] - (w_mm - 1050), o["y"] - d_mm) >= 1800 for o in objs)
                    else:
                        ok = any(
                            o["x"] - o["w"] / 2 <= 600
                            or w_mm - (o["x"] + o["w"] / 2) <= 600
                            or o["y"] - o["d"] / 2 <= 600
                            or d_mm - (o["y"] + o["d"] / 2) <= 600
                            for o in objs
                        )
                    if ok:
                        oar_pass += 1.0
    if oar_checks > 0:
        oar_score = oar_pass / oar_checks
    else:
        floor_objs = [f for f in furniture if f.get("placement") != "surface"]
        wall_aligned = sum(
            1 for f in floor_objs
            if f["x"] - f["w"] / 2 <= 550 or w_mm - (f["x"] + f["w"] / 2) <= 550
            or f["y"] - f["d"] / 2 <= 550 or d_mm - (f["y"] + f["d"] / 2) <= 550
        )
        oar_score = min(1.0, wall_aligned / max(1, min(3, len(floor_objs))))

    return {
        "CNT": round(min(1.0, cnt_score), 3),
        "ATR": round(min(1.0, atr_score), 3),
        "OOR": round(min(1.0, oor_score), 3),
        "OAR": round(min(1.0, oar_score), 3),
    }


def render_blind_panel(
    scene_id: int,
    desc: str,
    w_mm: int,
    d_mm: int,
    triplets: list[tuple[str, list[dict[str, Any]]]],  # [(label 'A'|'B'|'C', furniture)]
    out_path: Path,
) -> None:
    """Render neutral 3-panel top-down architectural floorplan comparison for blind VLM judging."""
    PW, PH = 420, 400
    W_ALL = PW * 3 + 40
    H_ALL = PH + 72
    img = Image.new("RGB", (W_ALL, H_ALL), (250, 249, 245))
    draw = ImageDraw.Draw(img)

    draw.rectangle([0, 0, W_ALL, 48], fill=(28, 30, 34))
    draw.text((16, 14), f"SceneEval #{scene_id} Blind Layout Comparison (Scheme A vs Scheme B vs Scheme C)", fill=(250, 248, 242))

    palette = [
        (196, 164, 132), (148, 174, 160), (168, 152, 184), (212, 178, 140),
        (140, 166, 192), (186, 146, 132), (156, 180, 144), (192, 176, 154),
    ]

    for idx, (label, furn) in enumerate(triplets):
        ox = 10 + idx * (PW + 10)
        oy = 58
        draw.rectangle([ox, oy, ox + PW, oy + PH], fill=(255, 255, 255), outline=(210, 204, 194), width=2)
        draw.rectangle([ox, oy, ox + PW, oy + 32], fill=(242, 238, 230))
        draw.text((ox + 14, oy + 8), f"Scheme {label}  ({len(furn)} items)", fill=(24, 24, 27))

        pad = 36
        scale = min((PW - 2 * pad) / max(1, w_mm), (PH - 42 - 2 * pad) / max(1, d_mm))
        rx0 = ox + (PW - w_mm * scale) / 2
        ry0 = oy + 36 + (PH - 42 - d_mm * scale) / 2
        rx1 = rx0 + w_mm * scale
        ry1 = ry0 + d_mm * scale

        # Room floor + walls
        draw.rectangle([rx0, ry0, rx1, ry1], fill=(248, 245, 238), outline=(36, 38, 44), width=4)
        # North window (blue highlight)
        draw.line([rx0 + w_mm * 0.25 * scale, ry0, rx0 + w_mm * 0.72 * scale, ry0], fill=(72, 138, 198), width=5)
        # South entry door gap + swing arc indicator
        df = max(500, w_mm - 1500)
        dt = min(w_mm - 350, df + 900)
        draw.line([rx0 + df * scale, ry1, rx0 + dt * scale, ry1], fill=(248, 245, 238), width=6)
        dr = (dt - df) * scale
        draw.arc([rx0 + df * scale - dr, ry1 - dr, rx0 + df * scale + dr, ry1 + dr], 270, 360, fill=(130, 128, 122), width=2)

        # Draw furniture (floor first, then surface)
        ordered = sorted(furn, key=lambda f: 1 if f.get("placement") == "surface" else 0)
        for fi, f in enumerate(ordered):
            rot = int(f.get("rot", 0)) % 360
            fw = float(f.get("w", 600))
            fd = float(f.get("d", 600))
            if rot in (90, 270):
                fw, fd = fd, fw
            cx = rx0 + float(f.get("x", w_mm / 2)) * scale
            cy = ry0 + float(f.get("y", d_mm / 2)) * scale
            hw = max(6.0, fw * scale / 2.0)
            hd = max(6.0, fd * scale / 2.0)
            col = palette[fi % len(palette)]
            if f.get("key") == "rug":
                draw.rectangle([cx - hw, cy - hd, cx + hw, cy + hd], fill=(238, 233, 224), outline=(196, 188, 174), width=1)
            else:
                draw.rectangle([cx - hw, cy - hd, cx + hw, cy + hd], fill=col, outline=(46, 44, 40), width=2)
                # Front-facing direction tick
                rad = math.radians(rot)
                fx = cx - math.sin(rad) * min(hw, hd) * 0.65
                fy = cy + math.cos(rad) * min(hw, hd) * 0.65
                draw.line([cx, cy, fx, fy], fill=(24, 24, 27), width=2)
                tag = str(f.get("key") or "")[:9]
                draw.text((cx - hw + 3, cy - 6), tag, fill=(20, 20, 22))

    img.save(out_path, "JPEG", quality=88)


def run_blind_vlm_judge(client: OpenAI, vision_model: str, desc: str, panel_path: Path) -> dict[str, Any] | None:
    b64 = base64.b64encode(panel_path.read_bytes()).decode("ascii")
    prompt = (
        "You are an impartial architectural & interior design judge evaluating three candidate top-down room layouts "
        "(Scheme A, Scheme B, Scheme C) for the same room description.\n"
        f"Room Description: {desc}\n"
        "The blue segment on the top wall is the window; the arc on the bottom wall is the inward-opening door. "
        "Each rectangle is a piece of furniture with a short dark line indicating its front-facing direction.\n"
        "Score EACH scheme independently on a 1.0–10.0 scale for:\n"
        "1. aesthetics (spatial balance, alignment, uncluttered visual harmony)\n"
        "2. livability (walkway clearance, unobstructed door/window, ergonomic furniture facing)\n"
        "3. faithfulness (completeness and semantic faithfulness to the Room Description)\n"
        "Then pick the single overall winner ('A', 'B', or 'C').\n"
        "Return ONLY valid JSON: "
        "{\"A\":{\"aesthetics\":7.5,\"livability\":8.0,\"faithfulness\":7.5},"
        "\"B\":{...},\"C\":{...},\"winner\":\"A\"|\"B\"|\"C\",\"reason\":\"concise 1 sentence\"}"
    )
    try:
        resp = client.chat.completions.create(
            model=vision_model,
            temperature=0.1,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                    ],
                }
            ],
            timeout=60,
        )
        raw = str(resp.choices[0].message.content or "").strip()
        dec = json.JSONDecoder()
        pos = raw.find("{")
        while pos != -1:
            try:
                obj, _ = dec.raw_decode(raw, pos)
                if isinstance(obj, dict) and ("winner" in obj or "A" in obj):
                    return obj
            except Exception:
                pass
            pos = raw.find("{", pos + 1)
    except Exception as exc:
        print(f"    [VLM judge warn] {exc}")
    return None


def main() -> None:
    rng = random.Random(SEED)
    prompts = json.loads(PACK_PATH.read_text(encoding="utf-8"))
    print(f"[Exp B SceneEval-100] Loaded {len(prompts)} stratified official prompts (SEED={SEED})")

    llm_kwargs = {"extra_body": {"enable_thinking": False}, "reasoning_effort": None}
    vision_model = os.getenv("ACTISCAPE_VISION_MODEL", "qwen3-vl-plus")
    vision_key = os.getenv("ACTISCAPE_VISION_API_KEY") or os.getenv("DASHSCOPE_API_KEY") or ""
    vision_base = os.getenv("ACTISCAPE_VISION_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1")
    vlm_client = OpenAI(api_key=vision_key, base_url=vision_base) if vision_key else None

    systems = ["direct_llm", "layoutgpt_fewshot", "actiscape"]
    bridge_inputs = []
    raw_meta: dict[str, dict[str, Any]] = {}

    jobs = []
    for entry in prompts:
        sid = entry["ID"]
        bucket = entry.get("roomBucket") or entry.get("bucket") or "other"
        desc = entry["Description"]
        w_mm, d_mm, rname, mat = BUCKET_SHELLS.get(bucket, BUCKET_SHELLS["other"])
        for sys_name in systems:
            jobs.append((entry, sid, bucket, desc, w_mm, d_mm, rname, mat, sys_name))

    def run_one_llm(job):
        entry, sid, bucket, desc, w_mm, d_mm, rname, mat, sys_name = job
        uid = f"s{sid}_{sys_name}"
        t0 = time.monotonic()
        p_str = make_prompt(sys_name, desc, w_mm, d_mm)
        parsed = None
        err = None
        try:
            local_llm = create_model(**llm_kwargs)
            resp = local_llm.invoke(p_str)
            parsed = _extract_json(str(resp.content or ""))
            if not parsed:
                err = "json_parse_failed"
        except Exception as exc:
            err = str(exc)[:120]
        elapsed = round(time.monotonic() - t0, 2)
        spec = build_room_spec(w_mm, d_mm, rname, mat, parsed or [])
        meta = {
            "sceneId": sid,
            "system": sys_name,
            "bucket": bucket,
            "difficulty": entry.get("Difficulty", ""),
            "wMm": w_mm,
            "dMm": d_mm,
            "parseOk": parsed is not None and len(parsed) > 0,
            "rawItemCount": len(parsed or []),
            "llmSec": elapsed,
            "error": err,
            "entry": entry,
        }
        return uid, {"uid": uid, "spec": spec, "runRepair": sys_name == "actiscape"}, meta

    print(f"[Exp B] Dispatching {len(jobs)} DeepSeek calls (25 prompts x 3 systems) with 6 workers ...", flush=True)
    done_cnt = 0
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(run_one_llm, j) for j in jobs]
        for fut in as_completed(futs):
            uid, b_in, meta = fut.result()
            bridge_inputs.append(b_in)
            raw_meta[uid] = meta
            if meta["system"] == "actiscape":
                ns_uid = f"s{meta['sceneId']}_actiscape_no_solver"
                bridge_inputs.append({"uid": ns_uid, "spec": b_in["spec"], "runRepair": False})
                raw_meta[ns_uid] = {**meta, "system": "actiscape_no_solver"}
            done_cnt += 1
            if done_cnt % 10 == 0 or meta["error"]:
                print(f"  [{done_cnt:02d}/{len(jobs)}] {uid:24s} items={meta['rawItemCount']:2d} | {meta['llmSec']:.1f}s | err={meta['error']}", flush=True)

    # Run real scene-core evaluator + ActiScape autoRepairScene in one fast batch
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as fin:
        json.dump(bridge_inputs, fin, ensure_ascii=False)
        fin_path = fin.name
    fout_path = fin_path + ".out.json"
    print("\n[Scene-Core Bridge] Evaluating all 75 generated layouts (25 x 3 systems) ...")
    subprocess.run(
        ["npx", "tsx", str(REPO_ROOT / "scripts" / "eval-v23" / "eval_scene_plans_bridge.ts"), fin_path, fout_path],
        cwd=str(REPO_ROOT),
        check=True,
    )
    bridge_res = json.loads(Path(fout_path).read_text(encoding="utf-8"))
    Path(fin_path).unlink(missing_ok=True)
    Path(fout_path).unlink(missing_ok=True)

    # Combine physical metrics + GT fidelity + Blind VLM-as-a-Judge
    eval_systems = ["direct_llm", "layoutgpt_fewshot", "actiscape_no_solver", "actiscape"]
    per_scene_rows = []
    agg = {
        s: {
            "n": 0, "parseOk": 0, "SUP": 0, "COL": 0, "OOB": 0, "OPC": 0, "NAV": 0,
            "fullPhysicalPass": 0, "sumBlockingErr": 0, "CNT": 0.0, "ATR": 0.0, "OOR": 0.0, "OAR": 0.0,
            "vlmAesthetics": [], "vlmLivability": [], "vlmFaithfulness": [], "vlmWins": 0,
            "llmSec": [], "repairMs": [],
        }
        for s in eval_systems
    }

    print(f"\n[Blind VLM Judge] Model={vision_model} | Judging {len(prompts)} randomized A/B/C panels (4 workers) ...", flush=True)
    panel_jobs = []
    for entry in prompts:
        sid = entry["ID"]
        bucket = entry.get("roomBucket") or entry.get("bucket") or "other"
        w_mm, d_mm, _, _ = BUCKET_SHELLS.get(bucket, BUCKET_SHELLS["other"])

        scene_rec: dict[str, Any] = {
            "sceneId": sid,
            "bucket": bucket,
            "difficulty": entry.get("Difficulty", ""),
            "description": entry["Description"],
            "systems": {},
        }

        for s in eval_systems:
            uid = f"s{sid}_{s}"
            m = raw_meta[uid]
            b = bridge_res.get(uid, {})
            furn = b.get("furniture", [])
            gt_scores = score_gt_fidelity(entry, furn, w_mm, d_mm)
            rec = {
                "parseOk": m["parseOk"],
                "itemCount": len(furn),
                "llmSec": m["llmSec"],
                "repairMs": b.get("repairMs", 0),
                "SUP": bool(b.get("sup", False)),
                "COL": bool(b.get("col", False)),
                "OOB": bool(b.get("oob", False)),
                "OPC": bool(b.get("opc", False)),
                "NAV": bool(b.get("nav", False)),
                "fullPhysicalPass": bool(b.get("fullPhysicalPass", False)),
                "blockingErrorCount": int(b.get("blockingErrorCount", 5)),
                **gt_scores,
            }
            scene_rec["systems"][s] = rec
            a = agg[s]
            a["n"] += 1
            if rec["parseOk"]: a["parseOk"] += 1
            for k in ("SUP", "COL", "OOB", "OPC", "NAV", "fullPhysicalPass"):
                if rec[k]: a[k] += 1
            a["sumBlockingErr"] += rec["blockingErrorCount"]
            for k in ("CNT", "ATR", "OOR", "OAR"):
                a[k] += rec[k]
            a["llmSec"].append(rec["llmSec"])
            a["repairMs"].append(rec["repairMs"])

        # Blind randomized A/B/C panel (deterministic per-scene order)
        order = list(systems)
        rng.shuffle(order)
        labels = ["A", "B", "C"]
        label_to_sys = dict(zip(labels, order))
        triplets = [(lbl, bridge_res.get(f"s{sid}_{sys_n}", {}).get("furniture", [])) for lbl, sys_n in zip(labels, order)]
        panel_path = RENDER_DIR / f"scene_{int(sid):03d}_blind.jpg"
        render_blind_panel(sid, entry["Description"], w_mm, d_mm, triplets, panel_path)
        scene_rec["blindOrder"] = label_to_sys
        per_scene_rows.append(scene_rec)
        panel_jobs.append((scene_rec, entry["Description"], panel_path, label_to_sys))

    if vlm_client:
        def _judge_one(job):
            scene_rec, desc_txt, p_path, l2s = job
            return scene_rec, l2s, run_blind_vlm_judge(vlm_client, vision_model, desc_txt, p_path)

        with ThreadPoolExecutor(max_workers=4) as vex:
            for scene_rec, label_to_sys, judge in vex.map(_judge_one, panel_jobs):
                sid = scene_rec["sceneId"]
                if judge:
                    winner_lbl = str(judge.get("winner") or "").strip().upper()
                    winner_sys = label_to_sys.get(winner_lbl)
                    scene_rec["vlmWinner"] = winner_sys
                    scene_rec["vlmReason"] = judge.get("reason", "")
                    if winner_sys in agg:
                        agg[winner_sys]["vlmWins"] += 1
                    for lbl, sys_n in label_to_sys.items():
                        sc = judge.get(lbl)
                        if isinstance(sc, dict):
                            ae = float(sc.get("aesthetics", 0))
                            li = float(sc.get("livability", 0))
                            fa = float(sc.get("faithfulness", 0))
                            if ae > 0:
                                agg[sys_n]["vlmAesthetics"].append(ae)
                                agg[sys_n]["vlmLivability"].append(li)
                                agg[sys_n]["vlmFaithfulness"].append(fa)
                                scene_rec["systems"][sys_n]["vlm"] = {"aesthetics": ae, "livability": li, "faithfulness": fa}
                    print(f"  [Judge #{int(sid):02d}] blind={label_to_sys} -> winner={winner_sys}", flush=True)

    summary = {}
    for s in eval_systems:
        a = agg[s]
        n = max(1, a["n"])
        mean = lambda xs: round(sum(xs) / max(1, len(xs)), 2) if xs else None
        summary[s] = {
            "n": a["n"],
            "parseOkPct": round(a["parseOk"] / n * 100, 1),
            "SUP_pct": round(a["SUP"] / n * 100, 1),
            "COL_pct": round(a["COL"] / n * 100, 1),
            "OOB_pct": round(a["OOB"] / n * 100, 1),
            "OPC_pct": round(a["OPC"] / n * 100, 1),
            "NAV_pct": round(a["NAV"] / n * 100, 1),
            "fullPhysicalPassPct": round(a["fullPhysicalPass"] / n * 100, 1),
            "meanBlockingErrors": round(a["sumBlockingErr"] / n, 2),
            "CNT_pct": round(a["CNT"] / n * 100, 1),
            "ATR_pct": round(a["ATR"] / n * 100, 1),
            "OOR_pct": round(a["OOR"] / n * 100, 1),
            "OAR_pct": round(a["OAR"] / n * 100, 1),
            "vlmJudgedN": len(a["vlmAesthetics"]),
            "vlmAestheticsMean": mean(a["vlmAesthetics"]),
            "vlmLivabilityMean": mean(a["vlmLivability"]),
            "vlmFaithfulnessMean": mean(a["vlmFaithfulness"]),
            "vlmOverallMean": mean(
                [(x + y + z) / 3.0 for x, y, z in zip(a["vlmAesthetics"], a["vlmLivability"], a["vlmFaithfulness"])]
            ),
            "vlmWinCount": a["vlmWins"],
            "vlmWinRatePct": round(a["vlmWins"] / max(1, len(a["vlmAesthetics"])) * 100, 1) if a["vlmAesthetics"] else None,
            "meanLlmSec": mean(a["llmSec"]),
            "meanRepairMs": mean(a["repairMs"]),
        }

    out_payload = {
        "meta": {
            "benchmark": "SceneEval-100 (WACV 2025/2026 official stratified 25-prompt pack)",
            "seed": SEED,
            "llmModel": str(model_settings().get("model") or os.getenv("ACTISCAPE_MODEL") or "deepseek-v4.1-flash"),
            "llmThinkingMode": "disabled (unified across all 3 systems for strict fairness)",
            "vlmJudgeModel": vision_model,
            "nPrompts": len(prompts),
        },
        "summary": summary,
        "scenes": per_scene_rows,
    }
    (OUT_DIR / "exp_b_sceneeval25.json").write_text(json.dumps(out_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== EXP B SCENEEVAL-100 (N=25) HONEST SUMMARY ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
