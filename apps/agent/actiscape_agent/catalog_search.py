"""Structured semantic search & Asset Curator metadata engine for ActiScape's 298-item catalog.

Replaces naive substring lookup with multi-signal scoring across:
1. Exact key / Chinese name hits
2. Comprehensive CN/EN domain synonym mappings (esports, office, gym, pet, nursery, laundry, decor)
3. Room-type affinity & 3-layer taxonomy (L1_major / L2_core_device / L3_decor)
4. Live VLM-vetted Hero GLB availability & style coherence (from hero_selector.py)
"""

from __future__ import annotations

import re
from typing import Any

from .hero_selector import hero_catalog_summary_for_keys, normalize_style_id

# Canonical synonym / colloquial phrase -> ordered list of matching catalog keys
SYNONYM_TO_KEYS: dict[str, list[str]] = {
    # Esports & Digital Office
    "电竞桌": ["gamingDesk", "lDesk", "standingDesk", "desk"],
    "游戏桌": ["gamingDesk", "lDesk", "desk"],
    "电脑桌": ["gamingDesk", "desk", "lDesk", "standingDesk"],
    "双屏电脑": ["dualMonitorSetup", "ultrawideMonitor", "desktopMonitor"],
    "双屏显示器": ["dualMonitorSetup", "ultrawideMonitor"],
    "双屏": ["dualMonitorSetup", "ultrawideMonitor"],
    "带鱼屏": ["ultrawideMonitor", "dualMonitorSetup"],
    "曲面屏": ["ultrawideMonitor", "dualMonitorSetup"],
    "电脑": ["dualMonitorSetup", "desktopMonitor", "laptop"],
    "台式机": ["dualMonitorSetup", "desktopMonitor", "pcTower"],
    "台式电脑": ["dualMonitorSetup", "desktopMonitor", "pcTower"],
    "显示器": ["dualMonitorSetup", "desktopMonitor", "ultrawideMonitor"],
    "电竞屏": ["dualMonitorSetup", "ultrawideMonitor"],
    "键鼠": ["dualMonitorSetup", "desktopMonitor"],
    "机械键盘": ["dualMonitorSetup", "desktopMonitor"],
    "主机": ["pcTower"],
    "电脑主机": ["pcTower"],
    "机箱": ["pcTower"],
    "电竞主机": ["pcTower"],
    "侧透机箱": ["pcTower"],
    "rgb主机": ["pcTower"],
    "笔记本": ["laptop"],
    "笔记本电脑": ["laptop"],
    "macbook": ["laptop"],
    "电竞椅": ["gamingChair", "ergonomicChair"],
    "游戏椅": ["gamingChair", "ergonomicChair"],
    "人体工学椅": ["ergonomicChair", "officeChair", "gamingChair"],
    "工学椅": ["ergonomicChair", "officeChair"],
    "办公椅": ["ergonomicChair", "officeChair"],
    "转椅": ["ergonomicChair", "officeChair"],
    "监听音箱": ["studioSpeaker", "speaker"],
    "桌面音箱": ["studioSpeaker", "speaker"],
    "音箱": ["studioSpeaker", "speaker"],
    "音响": ["studioSpeaker", "speaker"],
    "洞洞板": ["wallPegboard"],
    "挂钟": ["wallClock"],
    "时钟": ["wallClock"],
    "钟表": ["wallClock"],
    "豆袋": ["beanbag", "lounge"],
    "豆袋沙发": ["beanbag", "lounge"],
    "豆袋椅": ["beanbag", "lounge"],
    "净化器": ["airPurifier", "purifier"],
    "空气净化器": ["airPurifier", "purifier"],
    "收纳墙": ["wallPegboard"],
    "氛围灯": ["rgbLightBar", "floorLamp"],
    "氛围灯柱": ["rgbLightBar", "floorLamp"],
    "rgb灯": ["rgbLightBar", "floorLamp"],
    "电竞灯": ["rgbLightBar", "floorLamp"],
    "麦克风": ["streamingMic"],
    "悬臂麦": ["streamingMic"],
    "耳机架": ["streamingMic"],
    "直播麦": ["streamingMic"],
    "吸音板": ["acousticPanel"],
    "隔音板": ["acousticPanel"],
    "声学板": ["acousticPanel"],
    "手办柜": ["collectibleCabinet", "displayCabinet"],
    "展示柜": ["collectibleCabinet", "displayCabinet"],
    "玻璃展示柜": ["collectibleCabinet", "displayCabinet"],
    "潮玩柜": ["collectibleCabinet", "displayCabinet"],
    "游戏机": ["consoleDock"],
    "ps5": ["consoleDock"],
    "switch": ["consoleDock"],
    "手柄": ["consoleDock"],
    # Home Gym & Fitness
    "跑步机": ["treadmill"],
    "动感单车": ["bike"],
    "健身车": ["bike"],
    "单车": ["bike"],
    "哑铃": ["dumbbellRack"],
    "哑铃架": ["dumbbellRack"],
    "撸铁": ["dumbbellRack", "weightBench"],
    "卧推凳": ["weightBench"],
    "哑铃凳": ["weightBench"],
    "健身凳": ["weightBench"],
    "壶铃": ["kettlebellRack"],
    "瑜伽垫": ["yogaMat"],
    "健身垫": ["yogaMat"],
    "拉伸垫": ["yogaMat"],
    "单杠": ["pullUpStation"],
    "引体向上架": ["pullUpStation"],
    "引体架": ["pullUpStation"],
    "龙门架": ["pullUpStation"],
    "穿衣镜": ["mirror"],
    "全身镜": ["mirror"],
    "健身镜": ["mirror"],
    "落地镜": ["mirror"],
    # Pet-Friendly
    "猫爬架": ["catTree"],
    "猫树": ["catTree"],
    "猫跳台": ["catTree"],
    "猫窝": ["petBed"],
    "狗窝": ["petBed"],
    "宠物窝": ["petBed"],
    "宠物床": ["petBed"],
    "猫砂盆": ["catLitterBox"],
    "智能猫砂盆": ["catLitterBox"],
    "猫厕所": ["catLitterBox"],
    "宠物食盆": ["petFeeder"],
    "喂食器": ["petFeeder"],
    "宠物饮水机": ["petFeeder"],
    "宠物柜": ["petStorageCabinet"],
    "宠物收纳柜": ["petStorageCabinet"],
    # Nursery & Kids
    "婴儿床": ["crib"],
    "宝宝床": ["crib"],
    "尿布台": ["changingTable"],
    "护理台": ["changingTable"],
    "抚触台": ["changingTable"],
    "哺乳椅": ["rockingChair", "armchair"],
    "摇椅": ["rockingChair"],
    "母婴推车": ["nursingCart"],
    "置物推车": ["nursingCart"],
    "小推车": ["nursingCart"],
    "爬行垫": ["babyPlayMat", "rug"],
    "游戏垫": ["babyPlayMat", "rug"],
    "玩具架": ["toyStorageRack", "bookshelfLow"],
    "玩具收纳架": ["toyStorageRack"],
    # Balcony & Utility & Laundry
    "洗烘套装": ["washerDryerStack", "washer"],
    "洗烘一体": ["washerDryerStack", "washer"],
    "洗衣机烘干机": ["washerDryerStack", "washer"],
    "洗衣机": ["washer", "washerDryerStack"],
    "烘干机": ["dryer", "washerDryerStack"],
    "洗衣柜": ["laundryCabinet"],
    "阳台柜": ["laundryCabinet"],
    "晾衣架": ["dryingRack"],
    "落地晾衣架": ["dryingRack"],
    "家政柜": ["utilityCabinet", "cabTall"],
    "清洁柜": ["utilityCabinet"],
    "工具柜": ["utilityCabinet"],
    "储物架": ["storageShelf", "bookshelf"],
    "货架": ["storageShelf"],
    "置物架": ["storageShelf", "bookshelf"],
    "扫地机": ["robotVacuumDock"],
    "扫地机器人": ["robotVacuumDock"],
    "扫地机基站": ["robotVacuumDock"],
    "空气净化器": ["airPurifier"],
    "净化器": ["airPurifier"],
    # Core interior aliases (preserving all legacy V4 aliases!)
    "书柜": ["bookshelf", "bookshelfLow", "cabTall"],
    "书架": ["bookshelf", "bookshelfLow"],
    "餐椅": ["chair", "armDiningChair", "diningChair"],
    "吧台椅": ["barStool"],
    "吧椅": ["barStool"],
    "高脚凳": ["barStool"],
    "阅读椅": ["armchair", "singleSofa", "loungeChair"],
    "黑板": ["slidingBoard"],
    "上下升降黑板": ["slidingBoard"],
    "白板": ["whiteboard"],
    "幕布": ["projScreen"],
    "讲台": ["lectern"],
    "实验台": ["kitchenIsland", "workbench"],
    "实验操作台": ["kitchenIsland"],
    "演示台": ["kitchenIsland"],
    "圆凳": ["stool"],
    "实验凳": ["stool"],
    "器材柜": ["displayCabinet", "cabTall"],
    "玻璃门展示柜": ["displayCabinet", "collectibleCabinet"],
    "玻璃门器材柜": ["displayCabinet"],
    "标本柜": ["displayCabinet"],
    "研讨桌": ["conferenceTable", "trainingDesk"],
    "研讨椅": ["trainingChair", "chair"],
    "吊柜": ["cabWall"],
    "油烟机": ["hood"],
    "镜柜": ["mirrorCabinet"],
    "电热毛巾架": ["towelWarmer"],
    "门口地垫": ["doormat"],
    "地垫": ["doormat", "rug"],
    "咖啡机": ["coffeeMachine"],
    "花瓶": ["tableVase", "floorVase"],
    "书摆": ["bookSet"],
    "边几": ["sideTable"],
    "落地窗帘": ["curtain"],
    "窗帘": ["curtain", "sheer"],
    "台灯": ["deskLamp"],
    "吊灯": ["chandelier", "pendant"],
    "落地灯": ["floorLamp", "rgbLightBar"],
    "黑胶唱片机": ["recordPlayer"],
    "唱片机": ["recordPlayer"],
    "留声机": ["recordPlayer"],
    "装饰画": ["wallArt3", "wallArt"],
    "挂画": ["wallArt3", "wallArt"],
    "小盆栽": ["smallPlant"],
    "桌面绿植": ["smallPlant"],
    "大型绿植": ["bigPlant", "plant"],
    "绿植": ["plant", "bigPlant", "smallPlant"],
}

# Structural metadata for 3-layer curation, mounting, host binding, and room affinity
ITEM_ROLES: dict[str, dict[str, Any]] = {
    # Esports & Office
    "gamingDesk": {"layer": "L1_major", "mount": "floor", "rooms": ["gaming_room", "study", "office_workstation"]},
    "lDesk": {"layer": "L1_major", "mount": "floor", "rooms": ["gaming_room", "study", "office_workstation"]},
    "standingDesk": {"layer": "L1_major", "mount": "floor", "rooms": ["gaming_room", "study", "office_workstation"]},
    "desk": {"layer": "L1_major", "mount": "floor", "rooms": ["study", "office_workstation", "gaming_room", "kids_room"]},
    "gamingChair": {"layer": "L1_major", "mount": "floor", "rooms": ["gaming_room"]},
    "ergonomicChair": {"layer": "L1_major", "mount": "floor", "rooms": ["study", "office_workstation", "gaming_room"]},
    "officeChair": {"layer": "L1_major", "mount": "floor", "rooms": ["study", "office_workstation"]},
    "dualMonitorSetup": {"layer": "L2_core_device", "mount": "surface", "hosts": ["gamingDesk", "desk", "lDesk", "standingDesk"], "rooms": ["gaming_room", "office_workstation", "study"]},
    "ultrawideMonitor": {"layer": "L2_core_device", "mount": "surface", "hosts": ["gamingDesk", "desk", "lDesk", "standingDesk"], "rooms": ["gaming_room", "office_workstation", "study"]},
    "desktopMonitor": {"layer": "L2_core_device", "mount": "surface", "hosts": ["desk", "gamingDesk", "lDesk", "standingDesk"], "rooms": ["office_workstation", "study", "gaming_room"]},
    "pcTower": {"layer": "L2_core_device", "mount": "floor", "hosts": ["gamingDesk", "desk", "lDesk"], "rooms": ["gaming_room", "study", "office_workstation"]},
    "laptop": {"layer": "L2_core_device", "mount": "surface", "hosts": ["desk", "gamingDesk", "lDesk", "standingDesk", "diningTable"], "rooms": ["study", "office_workstation", "master_bedroom", "living_dining"]},
    "studioSpeaker": {"layer": "L2_core_device", "mount": "surface", "hosts": ["gamingDesk", "desk", "lDesk", "tvCabinet"], "rooms": ["gaming_room", "study", "media_room"]},
    "streamingMic": {"layer": "L2_core_device", "mount": "surface", "hosts": ["gamingDesk", "desk", "lDesk"], "rooms": ["gaming_room", "study"]},
    "wallPegboard": {"layer": "L3_decor", "mount": "wall", "rooms": ["gaming_room", "study", "utility", "office_workstation"]},
    "acousticPanel": {"layer": "L3_decor", "mount": "wall", "rooms": ["gaming_room", "media_room", "study"]},
    "rgbLightBar": {"layer": "L3_decor", "mount": "floor", "rooms": ["gaming_room", "media_room"]},
    "collectibleCabinet": {"layer": "L3_decor", "mount": "floor", "rooms": ["gaming_room", "living_dining", "study"]},
    "consoleDock": {"layer": "L2_core_device", "mount": "surface", "hosts": ["tvCabinet", "gamingDesk"], "rooms": ["gaming_room", "media_room", "living_dining"]},
    # Gym
    "treadmill": {"layer": "L1_major", "mount": "floor", "rooms": ["home_gym"]},
    "bike": {"layer": "L1_major", "mount": "floor", "rooms": ["home_gym"]},
    "dumbbellRack": {"layer": "L1_major", "mount": "floor", "rooms": ["home_gym"]},
    "weightBench": {"layer": "L1_major", "mount": "floor", "rooms": ["home_gym"]},
    "kettlebellRack": {"layer": "L2_core_device", "mount": "floor", "rooms": ["home_gym"]},
    "pullUpStation": {"layer": "L1_major", "mount": "floor", "rooms": ["home_gym"]},
    "yogaMat": {"layer": "L2_core_device", "mount": "floor", "rooms": ["home_gym", "multipurpose"]},
    "mirror": {"layer": "L2_core_device", "mount": "floor", "rooms": ["home_gym", "master_bedroom", "entry"]},
    # Pet
    "catTree": {"layer": "L2_core_device", "mount": "floor", "rooms": ["living_dining", "balcony", "study", "gaming_room"]},
    "petBed": {"layer": "L2_core_device", "mount": "floor", "rooms": ["living_dining", "master_bedroom", "study"]},
    "catLitterBox": {"layer": "L2_core_device", "mount": "floor", "rooms": ["balcony", "bathroom", "utility"]},
    "petFeeder": {"layer": "L3_decor", "mount": "floor", "rooms": ["living_dining", "kitchen", "balcony"]},
    "petStorageCabinet": {"layer": "L3_decor", "mount": "floor", "rooms": ["living_dining", "entry", "balcony"]},
    # Nursery
    "crib": {"layer": "L1_major", "mount": "floor", "rooms": ["nursery", "master_bedroom"]},
    "changingTable": {"layer": "L1_major", "mount": "floor", "rooms": ["nursery"]},
    "rockingChair": {"layer": "L1_major", "mount": "floor", "rooms": ["nursery", "reading_lounge", "living_dining"]},
    "nursingCart": {"layer": "L2_core_device", "mount": "floor", "rooms": ["nursery"]},
    "babyPlayMat": {"layer": "L3_decor", "mount": "floor", "rooms": ["nursery", "kids_room", "living_dining"]},
    "toyStorageRack": {"layer": "L2_core_device", "mount": "floor", "rooms": ["nursery", "kids_room"]},
    # Balcony & Utility
    "washerDryerStack": {"layer": "L1_major", "mount": "floor", "rooms": ["balcony", "utility", "bathroom"]},
    "laundryCabinet": {"layer": "L1_major", "mount": "floor", "rooms": ["balcony", "utility"]},
    "dryingRack": {"layer": "L2_core_device", "mount": "floor", "rooms": ["balcony"]},
    "utilityCabinet": {"layer": "L1_major", "mount": "floor", "rooms": ["utility", "balcony"]},
    "storageShelf": {"layer": "L1_major", "mount": "floor", "rooms": ["utility"]},
    "robotVacuumDock": {"layer": "L2_core_device", "mount": "floor", "rooms": ["utility", "living_dining", "entry", "balcony"]},
    # Common Surface & Wall Decor
    "recordPlayer": {"layer": "L3_decor", "mount": "surface", "hosts": ["sideboard", "tvCabinet", "desk", "coffeeTable", "sideTable"], "rooms": ["living_dining", "study", "gaming_room", "reading_lounge"]},
    "deskLamp": {"layer": "L3_decor", "mount": "surface", "hosts": ["desk", "gamingDesk", "nightstand", "sideTable", "changingTable"], "rooms": ["study", "master_bedroom", "guest_bedroom", "nursery", "gaming_room"]},
    "coffeeMachine": {"layer": "L2_core_device", "mount": "surface", "hosts": ["cabLine", "cabL", "kitchenIsland", "sideboard"], "rooms": ["kitchen", "dining_hall", "living_dining"]},
    "bookSet": {"layer": "L3_decor", "mount": "surface", "hosts": ["coffeeTable", "desk", "sideTable", "diningTable"], "rooms": ["living_dining", "study", "reading_lounge"]},
    "tableVase": {"layer": "L3_decor", "mount": "surface", "hosts": ["diningTable", "coffeeTable", "sideboard", "sideTable"], "rooms": ["living_dining", "dining_hall", "master_bedroom"]},
    "smallPlant": {"layer": "L3_decor", "mount": "surface", "hosts": ["desk", "gamingDesk", "sideTable", "coffeeTable", "laundryCabinet"], "rooms": ["study", "gaming_room", "office_workstation", "living_dining", "balcony"]},
    "barStool": {"layer": "L2_core_device", "mount": "floor", "rooms": ["kitchen", "dining_hall", "living_dining"]},
    "curtain": {"layer": "L3_decor", "mount": "wall", "rooms": ["living_dining", "master_bedroom", "guest_bedroom", "study", "gaming_room", "home_gym", "nursery", "office_workstation", "balcony"]},
    "rug": {"layer": "L3_decor", "mount": "floor", "rooms": ["living_dining", "master_bedroom", "guest_bedroom", "study", "gaming_room", "nursery"]},
}


def _infer_mount(key: str, item: dict[str, Any]) -> str:
    meta = ITEM_ROLES.get(key)
    if meta and meta.get("mount"):
        return str(meta["mount"])
    if item.get("ceil"):
        return "ceiling"
    itype = str(item.get("type") or "")
    z = float(item.get("z") or 0)
    if itype in ("wallArt", "mirrorCabinet", "towelWarmer") or key in ("cabWall", "hood", "curtain", "sheer", "wallPegboard", "acousticPanel"):
        return "wall"
    if z >= 350 and float(item.get("h") or 0) <= 650:
        return "surface"
    return "floor"


def _infer_layer(key: str, item: dict[str, Any]) -> str:
    meta = ITEM_ROLES.get(key)
    if meta and meta.get("layer"):
        return str(meta["layer"])
    mount = _infer_mount(key, item)
    if mount in ("wall", "ceiling", "surface"):
        return "L3_decor"
    w = float(item.get("w") or 0)
    d = float(item.get("d") or 0)
    if w >= 900 or d >= 900:
        return "L1_major"
    return "L2_core_device"


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[（）()\[\]【】,，、。/+\-_]+", " ", (text or "").strip().casefold())
    raw_tokens = [t for t in cleaned.split() if t]
    # Also add 2-char bigrams for CJK phrases without spaces so "电竞主机" finds "电竞"+"主机"
    tokens = list(raw_tokens)
    for tok in raw_tokens:
        if len(tok) >= 4 and any("\u4e00" <= ch <= "\u9fff" for ch in tok):
            for i in range(0, len(tok) - 1):
                bg = tok[i : i + 2]
                if bg not in tokens:
                    tokens.append(bg)
    return tokens


def _synonym_hits(query: str) -> dict[str, float]:
    q = (query or "").strip().casefold()
    if not q:
        return {}
    hits: dict[str, float] = {}
    for phrase, keys in SYNONYM_TO_KEYS.items():
        pl = phrase.casefold()
        bonus = 0.0
        if q == pl:
            bonus = 92.0
        elif pl in q and len(pl) >= 2:
            # Prefer longer phrase matches ("双屏电脑" > "电脑")
            bonus = 76.0 + min(14.0, len(pl) * 2.5)
        elif q in pl and len(q) >= 2:
            bonus = 68.0
        if bonus > 0:
            for rank, k in enumerate(keys):
                score = bonus - rank * 5.0
                if score > hits.get(k, 0.0):
                    hits[k] = score
    return hits


def search_catalog_semantic(
    query: str,
    catalogue: dict[str, dict[str, Any]],
    *,
    room_type: str | None = None,
    style_id: str | None = None,
    allowed_keys: set[str] | None = None,
    limit: int = 15,
) -> dict[str, Any]:
    """Rank catalog items for a natural-language query using synonym, room, and Hero GLB signals."""
    q = (query or "").strip().casefold()
    norm_style = normalize_style_id(style_id) if style_id else None
    syn_scores = _synonym_hits(q)
    tokens = _tokenize(q)

    # Preload hero summary for fast aesthetic scoring
    all_keys = [k for k in catalogue if not allowed_keys or k in allowed_keys]
    hero_cards = hero_catalog_summary_for_keys(all_keys)

    scored: list[tuple[float, float, str, dict[str, Any]]] = []
    for key in all_keys:
        item = catalogue[key]
        name = str(item.get("name") or "")
        itype = str(item.get("type") or "")
        nl = name.casefold()
        kl = key.casefold()
        tl = itype.casefold()

        base = 0.0
        if q and (q == kl or q == nl):
            base = 100.0
        elif key in syn_scores:
            base = syn_scores[key]
        elif q and (q in nl or (len(nl) >= 2 and nl in q)):
            base = 74.0 if q in nl else 66.0
        elif q and (q in kl or q in tl):
            base = 60.0
        else:
            token_hits = sum(
                1 for tok in tokens if len(tok) >= 2 and (tok in nl or tok in kl or tok in tl)
            )
            if token_hits > 0:
                base = min(62.0, 26.0 + token_hits * 14.0)

        if base <= 0.0:
            continue

        # Context bonuses (keep base semantic match separate for confidence calculation!)
        context_bonus = 0.0
        role_meta = ITEM_ROLES.get(key) or {}
        if room_type and room_type in (role_meta.get("rooms") or []):
            context_bonus += 14.0

        heroes = hero_cards.get(key) or []
        if heroes:
            compatible_heroes = [
                h
                for h in heroes
                if not norm_style or norm_style not in set(h.get("excludeStyles") or [])
            ]
            if compatible_heroes:
                context_bonus += 10.0
                if any(norm_style and norm_style in (h.get("styles") or []) for h in compatible_heroes):
                    context_bonus += 5.0
            else:
                context_bonus -= 8.0

        total = base + context_bonus
        scored.append((total, base, key, item))

    scored.sort(key=lambda row: (-row[0], -row[1], row[2]))
    top = scored[:limit]

    if not top:
        confidence = "none"
    elif top[0][1] >= 72.0:
        confidence = "high"
    elif top[0][1] >= 48.0:
        confidence = "medium"
    else:
        confidence = "low"

    items_out = []
    for total, base, key, item in top:
        role_meta = ITEM_ROLES.get(key) or {}
        entry: dict[str, Any] = {
            **{k: item[k] for k in ("key", "name", "type", "w", "d", "h", "z", "ceil") if k in item},
            "layer": _infer_layer(key, item),
            "mount": _infer_mount(key, item),
            "matchScore": round(total, 1),
        }
        if role_meta.get("hosts"):
            entry["preferredHosts"] = role_meta["hosts"]
        if key in hero_cards:
            entry["heroModels"] = hero_cards[key]
        items_out.append(entry)

    return {
        "query": query,
        "matchConfidence": confidence,
        "bestKey": top[0][2] if top else None,
        "items": items_out,
    }


def resolve_best_catalog_key(
    query: str,
    catalogue: dict[str, dict[str, Any]],
    *,
    room_type: str | None = None,
    style_id: str | None = None,
    min_confidence: str = "medium",
) -> str | None:
    """Resolve a single best catalog key for deterministic fallbacks and scope normalization."""
    res = search_catalog_semantic(
        query, catalogue, room_type=room_type, style_id=style_id, limit=3
    )
    rank = {"none": 0, "low": 1, "medium": 2, "high": 3}
    if rank.get(res["matchConfidence"], 0) >= rank.get(min_confidence, 2):
        return res["bestKey"]
    return None
