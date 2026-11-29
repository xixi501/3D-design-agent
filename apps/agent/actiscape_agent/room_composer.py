"""Universal Neuro-Symbolic 3-Layer Room Composer & Whole-Room Palette Harmonizer.

Empowers all 4 ActiScape Interior Design Agent workflows (single-room generation,
parametric multi-room generation, floorplan-to-3D auto-furnishing, and conversational
room styling/enrichment) to synthesize rich, lived-in, collision-free, style-coherent
rooms with:
  - Layer 1: Architectural shell attachments (window-aligned curtains, under-group rugs,
             wall panels, kitchen wall cabinets + range hood, bathroom mirror cabinet + towel warmer)
  - Layer 2: Functional activity groups (strict door swing & cabinet opening clearances)
  - Layer 3: Surface-hosted micro-decor (lamps, art books, ceramic vases, espresso machines)
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

# Unified architectural palette per style (keeps doors, bespoke wardrobes, kitchen millwork,
# curtains, rugs, and accent panels visually cohesive instead of clashing random defaults).
STYLE_PALETTES: dict[str, dict[str, str]] = {
    "modern": {
        "doorColor": "#b89f82",
        "wardrobeColor": "#ded8ce",
        "cabinetColor": "#c9b59c",
        "kitchenCounterColor": "#d7d1c7",
        "kitchenWallCabColor": "#e3ded5",
        "wallPanelColor": "#b59672",
        "rugColor": "#ebe5db",
        "curtainColor": "#f0ebe1",
        "accentColor": "#59483b",
    },
    "japanese": {
        "doorColor": "#c2a580",
        "wardrobeColor": "#e6dfd3",
        "cabinetColor": "#cfa97e",
        "kitchenCounterColor": "#dfd7ca",
        "kitchenWallCabColor": "#ebe4d8",
        "wallPanelColor": "#c7a67b",
        "rugColor": "#ece6da",
        "curtainColor": "#f3eee4",
        "accentColor": "#8c6d4f",
    },
    "cream": {
        "doorColor": "#d8ccbc",
        "wardrobeColor": "#ece5d8",
        "cabinetColor": "#dfd5c5",
        "kitchenCounterColor": "#e6dfd4",
        "kitchenWallCabColor": "#f0eae0",
        "wallPanelColor": "#d8cbb8",
        "rugColor": "#f0e9de",
        "curtainColor": "#f6f1e8",
        "accentColor": "#b8a690",
    },
    "chinese": {
        "doorColor": "#6e4c36",
        "wardrobeColor": "#ddd4c6",
        "cabinetColor": "#694732",
        "kitchenCounterColor": "#cfc6b8",
        "kitchenWallCabColor": "#dfd8cc",
        "wallPanelColor": "#6f4d37",
        "rugColor": "#e3dacb",
        "curtainColor": "#ece4d6",
        "accentColor": "#5c3b28",
    },
    "european": {
        "doorColor": "#7d5c43",
        "wardrobeColor": "#e5ded2",
        "cabinetColor": "#7f5d44",
        "kitchenCounterColor": "#dfd8cc",
        "kitchenWallCabColor": "#ebe5da",
        "wallPanelColor": "#8b694e",
        "rugColor": "#e8e1d5",
        "curtainColor": "#efe9dd",
        "accentColor": "#6b4d37",
    },
    "aging_care": {
        "doorColor": "#bfa280",
        "wardrobeColor": "#e5dfd4",
        "cabinetColor": "#cbb294",
        "kitchenCounterColor": "#ddd7cc",
        "kitchenWallCabColor": "#e9e4da",
        "wallPanelColor": "#c2a480",
        "rugColor": "#eae4d9",
        "curtainColor": "#f2ede4",
        "accentColor": "#8a7158",
    },
}

# Standard nominal catalog dimensions (mm) used when catalogue dict is not passed directly
DEFAULT_DIMS: dict[str, tuple[int, int, int]] = {
    "rug": (2400, 1800, 12),
    "roundRug": (1800, 1800, 12),
    "doormat": (800, 500, 10),
    "sofa": (2200, 950, 820),
    "loveseat": (1600, 900, 820),
    "fourSofa": (2800, 1000, 820),
    "coffeeTable": (1200, 600, 400),
    "roundCoffee": (900, 900, 380),
    "sideTable": (500, 500, 550),
    "tvCabinet": (2000, 420, 460),
    "armchair": (850, 850, 800),
    "readingChair": (750, 800, 950),
    "floorLamp": (400, 400, 1650),
    "bigPlant": (720, 720, 1700),
    "plant": (480, 480, 1400),
    "smallPlant": (280, 280, 460),
    "floorVase": (340, 340, 860),
    "diningTable4": (1350, 820, 750),
    "diningTable": (1600, 900, 750),
    "roundTable": (1300, 1300, 750),
    "chair": (460, 520, 880),
    "armDiningChair": (560, 560, 820),
    "chandelier": (780, 780, 540),
    "consoleTable": (1400, 380, 780),
    "sideboard": (1500, 400, 850),
    "shoeCabinet": (1100, 350, 980),
    "entryBench": (900, 350, 450),
    "bed18": (1800, 2100, 1050),
    "bed15": (1500, 2050, 1000),
    "bed12": (1200, 2000, 950),
    "kidsBed": (1000, 1900, 900),
    "nightstand": (500, 420, 500),
    "cabSlide": (2000, 620, 2500),
    "wardrobe": (1800, 600, 2350),
    "wardrobe3": (1500, 600, 2300),
    "dresser": (1000, 450, 750),
    "stool": (380, 380, 450),
    "desk": (1250, 600, 750),
    "officeChair": (580, 580, 1020),
    "bookshelf": (900, 350, 2000),
    "bookshelfLow": (1200, 320, 900),
    "counter": (2100, 600, 900),
    "lCounter": (2400, 1800, 900),
    "cabWall": (1600, 340, 680),
    "hood": (860, 480, 520),
    "kitchenIsland": (1600, 820, 900),
    "barStool": (380, 380, 750),
    "fridge": (680, 680, 1850),
    "fridgeDouble": (900, 700, 1780),
    "vanity": (900, 500, 850),
    "doubleVanity": (1350, 520, 850),
    "mirrorCabinet": (880, 150, 700),
    "towelWarmer": (500, 100, 780),
    "toilet": (400, 700, 780),
    "shower": (920, 920, 2000),
    "bathShelf": (520, 260, 1550),
    "curtain": (2200, 160, 2650),
    "sheer": (2200, 120, 2650),
    "wallArt": (900, 40, 650),
    "wallArt3": (1500, 40, 600),
    "wallPanel": (2200, 45, 2550),
    "deskLamp": (220, 200, 360),
    "bookSet": (360, 240, 180),
    "tableVase": (170, 170, 260),
    "coffeeMachine": (340, 320, 380),
    "microwave": (460, 360, 270),
    "teaTable": (1600, 800, 700),
    "displayCabinet": (1000, 400, 2000),
    "dayBed": (1900, 800, 750),
    "gamingDesk": (1600, 750, 750),
    "gamingChair": (660, 660, 1280),
    "dualMonitorSetup": (1080, 260, 480),
    "studioSpeaker": (200, 240, 320),
    "pcTower": (240, 460, 480),
    "wallPegboard": (1200, 60, 750),
    "collectibleCabinet": (900, 420, 1950),
    "rgbLightBar": (260, 260, 1450),
    "bike": (1100, 960, 1200),
    "dumbbellRack": (1150, 560, 820),
    "weightBench": (1350, 620, 460),
    "mirror": (620, 120, 1780),
    "yogaMat": (1800, 650, 12),
    "airPurifier": (340, 340, 620),
}

_NON_BLOCKING_KEYS = {
    "yogaMat",
    "babyPlayMat",
    "wallPegboard",
    "acousticPanel",
    "rug",
    "roundRug",
    "doormat",
    "chandelier",
    "curtain",
    "sheer",
    "wallArt",
    "wallArt3",
    "wallPanel",
    "cabWall",
    "hood",
    "mirrorCabinet",
    "towelWarmer",
    "deskLamp",
    "bookSet",
    "tableVase",
    "coffeeMachine",
    "microwave",
    "smallPlant",
    "hangingPlant",
    "wallClock",
    "acWall",
}

_SURFACE_KEYS = {"deskLamp", "bookSet", "tableVase", "coffeeMachine", "microwave", "smallPlant"}


@dataclass
class WallOpening:
    side: str  # "north" | "south" | "west" | "east"
    kind: str  # "door" | "window" | "sliding"
    start: float  # coordinate along wall axis (x for N/S, y for W/E)
    end: float


def palette_for_style(style_id: str | None) -> dict[str, str]:
    s = (style_id or "modern").strip().lower()
    if s in ("luxury",):
        s = "european"
    elif s in ("nordic",):
        s = "japanese"
    return STYLE_PALETTES.get(s, STYLE_PALETTES["modern"])


# Room-specific cohesive material & palette overrides so specialized rooms
# (gaming_room, home_gym, nursery, balcony, utility) do not inherit a stark white domestic rug or bright oak floor.
ROOM_THEME_OVERRIDES: dict[str, dict[str, Any]] = {
    "gaming_room": {
        "floorMat": "darkWood",
        "rugColor": "#353942",
        "curtainColor": "#4c515c",
        "cabinetColor": "#2c3038",
        "wardrobeColor": "#393e47",
        "wallPanelColor": "#59483b",
        "accentColor": "#4ecbff",
        "paletteTone": "dark-tech",
        "useRug": True,
    },
    "home_gym": {
        "floorMat": "gymRubber",
        "rugColor": "#383d46",
        "curtainColor": "#dcdad4",
        "cabinetColor": "#3b4048",
        "paletteTone": "sport-minimal",
        "useRug": False,
    },
    "nursery": {
        "floorMat": "softOak",
        "rugColor": "#efe7da",
        "curtainColor": "#f5f0e7",
        "paletteTone": "cream-soft",
        "useRug": False,
    },
    "balcony": {
        "floorMat": "matteTile",
        "curtainColor": "#ece8e0",
        "paletteTone": "clean-utility",
        "useRug": False,
    },
    "utility": {
        "floorMat": "matteTile",
        "cabinetColor": "#dcd7ce",
        "paletteTone": "clean-utility",
        "useRug": False,
    },
}


def palette_for_room(style_id: str | None, room_type: str | None = None) -> dict[str, Any]:
    """Return unified style + room-aware palette (preserving explicit cream/japanese requests)."""
    base: dict[str, Any] = dict(palette_for_style(style_id))
    base.setdefault("floorMat", "walnut" if (style_id or "").lower() == "chinese" else "oak")
    base.setdefault("useRug", True)
    base.setdefault("paletteTone", "warm-wood")
    raw_rt = str(room_type or "").strip().lower()
    if raw_rt in ROOM_THEME_OVERRIDES:
        rt = raw_rt
    elif any(k in raw_rt for k in ("gaming", "esport", "电竞", "游戏")):
        rt = "gaming_room"
    elif any(k in raw_rt for k in ("gym", "fitness", "健身", "运动")):
        rt = "home_gym"
    elif any(k in raw_rt for k in ("nursery", "baby", "母婴", "婴儿")):
        rt = "nursery"
    elif any(k in raw_rt for k in ("balcony", "laundry", "阳台", "洗衣")):
        rt = "balcony"
    elif any(k in raw_rt for k in ("utility", "storage", "家务", "储物")):
        rt = "utility"
    else:
        rt = raw_rt
    override = ROOM_THEME_OVERRIDES.get(rt)
    if override:
        # Respect explicit light style requests on gaming rooms (e.g. "奶油风电竞房")
        if rt == "gaming_room" and (style_id or "").lower() in ("cream", "japanese"):
            base["rugColor"] = "#ddd6cb"
            base["paletteTone"] = "light-tech"
        else:
            base.update(override)
    return base


def _eff_size(w: float, d: float, rot: float) -> tuple[float, float]:
    r = int(round(rot)) % 360
    if r in (90, 270):
        return d, w
    return w, d


def _dims(key: str, catalogue: dict[str, Any] | None = None) -> tuple[float, float, float]:
    if catalogue and key in catalogue:
        item = catalogue[key]
        return float(item.get("w") or 600), float(item.get("d") or 600), float(item.get("h") or 750)
    w, d, h = DEFAULT_DIMS.get(key, (600, 600, 750))
    return float(w), float(d), float(h)


def _aabb(cx: float, cy: float, w: float, d: float, rot: float) -> tuple[float, float, float, float]:
    ew, ed = _eff_size(w, d, rot)
    return (cx - ew / 2.0, cy - ed / 2.0, cx + ew / 2.0, cy + ed / 2.0)


def _boxes_overlap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
    margin: float = 40.0,
) -> bool:
    return not (
        a[2] + margin <= b[0]
        or b[2] + margin <= a[0]
        or a[3] + margin <= b[1]
        or b[3] + margin <= a[1]
    )


def _inside_clear_box(
    box: tuple[float, float, float, float],
    clear: tuple[float, float, float, float],
    tol: float = 5.0,
) -> bool:
    return (
        box[0] >= clear[0] - tol
        and box[1] >= clear[1] - tol
        and box[2] <= clear[2] + tol
        and box[3] <= clear[3] + tol
    )


def _door_clearance_zones(
    clear: tuple[float, float, float, float],
    openings: list[WallOpening],
    depth: float = 950.0,
) -> list[tuple[float, float, float, float]]:
    x0, y0, x1, y1 = clear
    zones: list[tuple[float, float, float, float]] = []
    for op in openings:
        if op.kind not in ("door", "sliding", "double", "unequal"):
            continue
        pad = 120.0
        if op.side == "north":
            zones.append((op.start - pad, y0, op.end + pad, y0 + depth))
        elif op.side == "south":
            zones.append((op.start - pad, y1 - depth, op.end + pad, y1))
        elif op.side == "west":
            zones.append((x0, op.start - pad, x0 + depth, op.end + pad))
        elif op.side == "east":
            zones.append((x1 - depth, op.start - pad, x1, op.end + pad))
    return zones


def _wall_openings_on(openings: list[WallOpening], side: str, kinds: set[str] | None = None) -> list[WallOpening]:
    return [op for op in openings if op.side == side and (kinds is None or op.kind in kinds)]


def _segment_clear_of_openings(
    side: str,
    c_start: float,
    c_end: float,
    openings: list[WallOpening],
    pad: float = 80.0,
    ignore_windows: bool = False,
) -> bool:
    for op in openings:
        if op.side != side:
            continue
        if ignore_windows and op.kind == "window":
            continue
        if min(c_end, op.end + pad) - max(c_start, op.start - pad) > 0:
            return False
    return True


def _pick_clear_wall_span(
    clear: tuple[float, float, float, float],
    side: str,
    span_len: float,
    openings: list[WallOpening],
    *,
    preferred_center: float | None = None,
    ignore_windows: bool = False,
    edge_margin: float = 90.0,
) -> float | None:
    x0, y0, x1, y1 = clear
    lo, hi = (x0, x1) if side in ("north", "south") else (y0, y1)
    avail_lo = lo + edge_margin + span_len / 2.0
    avail_hi = hi - edge_margin - span_len / 2.0
    if avail_lo > avail_hi:
        return None
    mid = preferred_center if preferred_center is not None else (lo + hi) / 2.0
    mid = max(avail_lo, min(avail_hi, mid))
    candidates = [
        mid,
        avail_lo,
        avail_hi,
        (avail_lo + mid) / 2.0,
        (mid + avail_hi) / 2.0,
        lo + (hi - lo) * 0.32,
        lo + (hi - lo) * 0.68,
    ]
    for c in candidates:
        c = max(avail_lo, min(avail_hi, c))
        if _segment_clear_of_openings(side, c - span_len / 2.0, c + span_len / 2.0, openings, ignore_windows=ignore_windows):
            return c
    return None


def _wall_placement_xy(
    clear: tuple[float, float, float, float],
    side: str,
    along: float,
    depth_mm: float,
    wall_gap: float = 20.0,
) -> tuple[float, float, int]:
    x0, y0, x1, y1 = clear
    offset = depth_mm / 2.0 + wall_gap
    if side == "north":
        return along, y0 + offset, 0
    if side == "south":
        return along, y1 - offset, 180
    if side == "west":
        return x0 + offset, along, 270
    return x1 - offset, along, 90


def _opposite_side(side: str) -> str:
    return {"north": "south", "south": "north", "west": "east", "east": "west"}[side]


def _adjacent_sides(side: str) -> list[str]:
    return ["west", "east"] if side in ("north", "south") else ["north", "south"]


def extract_room_openings_from_housespec(
    room_box: tuple[float, float, float, float],
    walls: list[dict[str, Any]],
    tol: float = 120.0,
) -> list[WallOpening]:
    """Extract door/window spans touching a room's 4 perimeter walls in HouseSpec coordinates."""
    rx0, ry0, rx1, ry1 = room_box
    found: list[WallOpening] = []
    for w in walls:
        a = w.get("a") or [0, 0]
        b = w.get("b") or [0, 0]
        ax, ay = float(a[0]), float(a[1])
        bx, by = float(b[0]), float(b[1])
        is_h = abs(ay - by) <= 20.0
        is_v = abs(ax - bx) <= 20.0
        for op in w.get("openings") or []:
            o_type = str(op.get("type") or "door")
            kind = "window" if "win" in o_type.lower() or "bay" in o_type.lower() else ("sliding" if o_type == "sliding" else "door")
            f_val = float(op.get("from") or 0.0)
            t_val = float(op.get("to") or f_val + 900.0)
            if is_h:
                wy = (ay + by) / 2.0
                dir_s = 1.0 if bx >= ax else -1.0
                p1, p2 = sorted([ax + dir_s * f_val, ax + dir_s * t_val])
                if p2 <= rx0 + 40 or p1 >= rx1 - 40:
                    continue
                if abs(wy - ry0) <= tol:
                    found.append(WallOpening("north", kind, max(rx0, p1), min(rx1, p2)))
                elif abs(wy - ry1) <= tol:
                    found.append(WallOpening("south", kind, max(rx0, p1), min(rx1, p2)))
            elif is_v:
                wx = (ax + bx) / 2.0
                dir_s = 1.0 if by >= ay else -1.0
                p1, p2 = sorted([ay + dir_s * f_val, ay + dir_s * t_val])
                if p2 <= ry0 + 40 or p1 >= ry1 - 40:
                    continue
                if abs(wx - rx0) <= tol:
                    found.append(WallOpening("west", kind, max(ry0, p1), min(ry1, p2)))
                elif abs(wx - rx1) <= tol:
                    found.append(WallOpening("east", kind, max(ry0, p1), min(ry1, p2)))
    return found


def infer_room_role(name: str) -> str:
    n = (name or "").strip().lower()
    if any(k in n for k in ("电竞", "游戏", "gaming", "直播")):
        return "gaming_room"
    if any(k in n for k in ("健身", "gym", "瑜伽")):
        return "home_gym"
    if any(k in n for k in ("婴儿", "母婴", "月嫂", "nursery")):
        return "nursery"
    if any(k in n for k in ("家政", "储藏", "杂物", "utility", "storage")):
        return "utility"
    if any(k in n for k in ("厨", "kitchen")):
        return "kitchen"
    if any(k in n for k in ("卫", "浴", "厕", "bath")):
        return "bathroom"
    if any(k in n for k in ("书房", "办公", "study", "office")):
        return "study"
    if any(k in n for k in ("主卧", "master")):
        return "master_bedroom"
    if any(k in n for k in ("儿童", "kids")):
        return "kids_room"
    if any(k in n for k in ("次卧", "长辈", "客卧", "卧", "bed")):
        return "guest_bedroom"
    if any(k in n for k in ("茶室", "tea")):
        return "tea_room"
    if any(k in n for k in ("影音", "media")):
        return "media_room"
    if any(k in n for k in ("衣帽", "closet")):
        return "closet"
    if any(k in n for k in ("阳台", "露台", "balcony", "terrace")):
        return "balcony"
    if any(k in n for k in ("玄关", "门厅", "entry")):
        return "entry"
    if any(k in n for k in ("餐厅", "dining")) and "客" not in n:
        return "dining_hall"
    if any(k in n for k in ("客", "厅", "living")):
        return "living_dining"
    return "guest_bedroom"


class _RoomPlacer:
    def __init__(
        self,
        clear: tuple[float, float, float, float],
        openings: list[WallOpening],
        style_id: str,
        catalogue: dict[str, Any] | None = None,
        existing_boxes: list[tuple[float, float, float, float]] | None = None,
        aging_care: bool = False,
    ):
        self.clear = clear
        self.openings = openings
        self.style_id = style_id
        self.palette = palette_for_style(style_id)
        self.catalogue = catalogue
        self.aging_care = aging_care
        self.door_zones = _door_clearance_zones(clear, openings, depth=980.0 if aging_care else 880.0)
        self.occupied: list[tuple[float, float, float, float]] = list(existing_boxes or [])
        self.items: list[dict[str, Any]] = []

    def try_place(
        self,
        key: str,
        x: float,
        y: float,
        rot: int,
        *,
        w: float | None = None,
        d: float | None = None,
        h: float | None = None,
        z: float | None = None,
        placement: str | None = None,
        color: str | None = None,
        name: str | None = None,
        check_collision: bool = True,
        check_doors: bool = True,
        margin: float = 40.0,
        allow_outside_margin: float = 10.0,
    ) -> dict[str, Any] | None:
        dw, dd, dh = _dims(key, self.catalogue)
        fw = float(w if w is not None else dw)
        fd = float(d if d is not None else dd)
        fh = float(h if h is not None else dh)
        box = _aabb(x, y, fw, fd, rot)
        if not _inside_clear_box(box, self.clear, tol=allow_outside_margin):
            return None
        is_blocking = check_collision and key not in _NON_BLOCKING_KEYS and placement != "surface"
        if is_blocking:
            if check_doors and any(_boxes_overlap(box, dz, margin=0.0) for dz in self.door_zones):
                return None
            if any(_boxes_overlap(box, occ, margin=margin) for occ in self.occupied):
                return None
            self.occupied.append(box)
        spec: dict[str, Any] = {
            "key": key,
            "at": [int(round(x)), int(round(y))],
            "rot": int(rot) % 360,
        }
        if w is not None:
            spec["w"] = int(round(fw))
        if d is not None:
            spec["d"] = int(round(fd))
        if h is not None:
            spec["h"] = int(round(fh))
        if z is not None:
            spec["z"] = int(round(z))
        if placement:
            spec["placement"] = placement
        if color:
            spec["color"] = color
        if name:
            spec["name"] = name
        self.items.append(spec)
        return spec

    def add_window_curtains(self):
        """Layer 1: Mount double-layered curtain / sheer aligned to each exterior window."""
        curtain_key = "sheer" if self.style_id == "cream" else "curtain"
        x0, y0, x1, y1 = self.clear
        for op in self.openings:
            if op.kind != "window":
                continue
            span = op.end - op.start
            if span < 700:
                continue
            wall_len = (x1 - x0) if op.side in ("north", "south") else (y1 - y0)
            cw = min(wall_len - 160.0, max(span + 260.0, 1400.0))
            center = (op.start + op.end) / 2.0
            lo, hi = (x0, x1) if op.side in ("north", "south") else (y0, y1)
            center = max(lo + cw / 2.0 + 60.0, min(hi - cw / 2.0 - 60.0, center))
            cx, cy, rot = _wall_placement_xy(self.clear, op.side, center, 140.0, wall_gap=18.0)
            self.try_place(
                curtain_key,
                cx,
                cy,
                rot,
                w=cw,
                color=self.palette["curtainColor"],
                check_collision=False,
                check_doors=False,
            )

    def place_surface_item(
        self,
        key: str,
        host: dict[str, Any],
        *,
        local_dx: float = 0.0,
        local_dy: float = 0.0,
        rot_offset: int = 0,
        w: float | None = None,
        d: float | None = None,
        h: float | None = None,
        name: str | None = None,
    ) -> dict[str, Any] | None:
        """Layer 3: Place tabletop decor directly onto a placed host surface."""
        hx, hy = float(host["at"][0]), float(host["at"][1])
        hrot = int(host.get("rot") or 0) % 360
        _, _, default_hh = _dims(host["key"], self.catalogue)
        hh = float(host.get("h") or default_hh)
        hz = float(host.get("z") or 0.0)
        rad = math.radians(hrot)
        # Rotate local offset (+x right, +y front) into plan space
        wx = hx + local_dx * math.cos(rad) - local_dy * math.sin(rad)
        wy = hy + local_dx * math.sin(rad) + local_dy * math.cos(rad)
        return self.try_place(
            key,
            wx,
            wy,
            (hrot + rot_offset) % 360,
            w=w,
            d=d,
            h=h,
            z=hz + hh,
            placement="surface",
            name=name,
            check_collision=False,
            check_doors=False,
        )

    def add_wall_art_above(
        self,
        side: str,
        along: float,
        *,
        prefer_triptych: bool = True,
        z: float = 1420.0,
    ):
        key = "wallArt3" if prefer_triptych else "wallArt"
        aw, _, _ = _dims(key, self.catalogue)
        if not _segment_clear_of_openings(side, along - aw / 2.0, along + aw / 2.0, self.openings, pad=60.0):
            key = "wallArt"
            aw, _, _ = _dims(key, self.catalogue)
            if not _segment_clear_of_openings(side, along - aw / 2.0, along + aw / 2.0, self.openings, pad=60.0):
                return None
        cx, cy, rot = _wall_placement_xy(self.clear, side, along, 40.0, wall_gap=10.0)
        return self.try_place(
            key,
            cx,
            cy,
            rot,
            z=z,
            check_collision=False,
            check_doors=False,
        )

    def add_corner_accent(self, key: str, *, margin: float = 80.0) -> dict[str, Any] | None:
        x0, y0, x1, y1 = self.clear
        dw, dd, _ = _dims(key, self.catalogue)
        inset_x = dw / 2.0 + 90.0
        inset_y = dd / 2.0 + 90.0
        corners = [
            (x1 - inset_x, y0 + inset_y, 0),
            (x0 + inset_x, y0 + inset_y, 0),
            (x0 + inset_x, y1 - inset_y, 0),
            (x1 - inset_x, y1 - inset_y, 0),
        ]
        for cx, cy, rot in corners:
            placed = self.try_place(key, cx, cy, rot, margin=margin)
            if placed:
                return placed
        return None


def compose_room_furnishings(
    room_box: tuple[float, float, float, float],
    *,
    room_type: str,
    openings: list[WallOpening],
    style_id: str = "modern",
    wall_insets: tuple[float, float, float, float] = (0.0, 0.0, 0.0, 0.0),  # (N, S, W, E)
    catalogue: dict[str, Any] | None = None,
    existing_items: list[dict[str, Any]] | None = None,
    aging_care: bool = False,
) -> list[dict[str, Any]]:
    """Synthesize a rich 3-layer set of HouseSpec furniture items for any rectangular room.

    Args:
        room_box: (x0, y0, x1, y1) in mm.
        room_type: Semantic room role (living_dining, master_bedroom, guest_bedroom, kitchen, bathroom, study, ...).
        openings: Door/window openings along the 4 perimeter walls.
        style_id: Theme pack id ("modern", "japanese", "cream", "chinese", "european", "aging_care").
        wall_insets: Half-wall thicknesses (north, south, west, east) when room_box is wall-centerline grid.
        existing_items: Optional existing furniture specs inside this room to preserve & avoid overlapping.
    """
    in_n, in_s, in_w, in_e = wall_insets
    clear = (
        room_box[0] + in_w,
        room_box[1] + in_n,
        room_box[2] - in_e,
        room_box[3] - in_s,
    )
    rw = clear[2] - clear[0]
    rd = clear[3] - clear[1]
    if rw < 1200 or rd < 1200:
        return []
    area_m2 = (rw * rd) / 1_000_000.0
    x0, y0, x1, y1 = clear
    cx_mid, cy_mid = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    is_aging = aging_care or style_id == "aging_care"
    pal = palette_for_style(style_id)

    existing_boxes: list[tuple[float, float, float, float]] = []
    existing_keys: set[str] = set()
    for ex in existing_items or []:
        k = str(ex.get("key") or "")
        existing_keys.add(k)
        if k in _NON_BLOCKING_KEYS:
            continue
        at = ex.get("at") or [ex.get("x", 0), ex.get("y", 0)]
        dw, dd, _ = _dims(k, catalogue)
        ew = float(ex.get("w") or dw)
        ed = float(ex.get("d") or dd)
        existing_boxes.append(_aabb(float(at[0]), float(at[1]), ew, ed, float(ex.get("rot") or 0)))

    placer = _RoomPlacer(
        clear,
        openings,
        style_id=style_id,
        catalogue=catalogue,
        existing_boxes=existing_boxes,
        aging_care=is_aging,
    )

    # Identify best solid walls (sorted by fewest doors/windows and longest span)
    def _wall_score(side: str) -> tuple[int, int, float]:
        doors = len(_wall_openings_on(openings, side, {"door", "sliding"}))
        wins = len(_wall_openings_on(openings, side, {"window"}))
        span = rw if side in ("north", "south") else rd
        return (doors, wins, -span)

    walls_ranked = sorted(["west", "east", "north", "south"], key=_wall_score)
    window_walls = [s for s in ("north", "south", "east", "west") if _wall_openings_on(openings, s, {"window"})]

    # ------------------------- KITCHEN -------------------------

    # ---------- V5 Gaming Room (gaming-room skill) ----------
    if room_type == "gaming_room":
        placer.add_window_curtains()
        dw, dd, _ = _dims("gamingDesk", catalogue)
        desk_item = None
        desk_side = walls_ranked[0]
        d_along: float | None = None
        for side in walls_ranked:
            cand_along = _pick_clear_wall_span(clear, side, dw + 140.0, openings)
            if cand_along is not None:
                dx, dy, drot = _wall_placement_xy(clear, side, cand_along, dd, wall_gap=24.0)
                desk_item = placer.try_place("gamingDesk", dx, dy, drot, check_doors=True, margin=60.0)
                if desk_item:
                    desk_side = side
                    d_along = cand_along
                    break
        if desk_item is None:
            dw2, dd2, _ = _dims("desk", catalogue)
            for side in walls_ranked:
                cand_along = _pick_clear_wall_span(clear, side, dw2 + 120.0, openings)
                if cand_along is not None:
                    dx, dy, drot = _wall_placement_xy(clear, side, cand_along, dd2, wall_gap=24.0)
                    desk_item = placer.try_place("desk", dx, dy, drot, check_doors=True, margin=60.0)
                    if desk_item:
                        desk_side = side
                        d_along = cand_along
                        dw, dd = dw2, dd2
                        break
        if desk_item and d_along is not None:
            hx, hy = float(desk_item["at"][0]), float(desk_item["at"][1])
            hrot = int(desk_item["rot"]) % 360
            front_map = {0: (0, 1), 90: (-1, 0), 180: (0, -1), 270: (1, 0)}
            fx_u, fy_u = front_map[hrot]
            placer.try_place(
                "gamingChair",
                hx + fx_u * (dd / 2.0 + 420.0),
                hy + fy_u * (dd / 2.0 + 420.0),
                (hrot + 180) % 360,
                margin=40.0,
            )
            # Place PC tower beside desk on clear side
            for sign in (1.0, -1.0):
                p_along = d_along + sign * (dw / 2.0 + 280.0)
                if _segment_clear_of_openings(desk_side, p_along - 240.0, p_along + 240.0, openings, pad=60.0):
                    px, py, prot = _wall_placement_xy(clear, desk_side, p_along, 460.0, wall_gap=26.0)
                    if placer.try_place("pcTower", px, py, prot, margin=40.0):
                        break
            placer.place_surface_item("dualMonitorSetup", desk_item, local_dx=0.0, local_dy=-110.0)
            placer.place_surface_item("studioSpeaker", desk_item, local_dx=-560.0, local_dy=-130.0)
            placer.place_surface_item("deskLamp", desk_item, local_dx=560.0, local_dy=-110.0, w=200, d=190, h=350, name="电竞氛围台灯")
            wx, wy, wrot = _wall_placement_xy(clear, desk_side, d_along, 80.0, wall_gap=14.0)
            placer.try_place("wallPegboard", wx, wy, wrot, z=1380.0, check_collision=False, check_doors=False)
        cw, cd, _ = _dims("collectibleCabinet", catalogue)
        for side in [_opposite_side(desk_side)] + [s for s in walls_ranked if s not in (desk_side, _opposite_side(desk_side))]:
            c_along = _pick_clear_wall_span(clear, side, cw + 120.0, openings)
            if c_along is not None:
                cx, cy, crot = _wall_placement_xy(clear, side, c_along, cd, wall_gap=24.0)
                if placer.try_place("collectibleCabinet", cx, cy, crot, margin=70.0):
                    break
        placer.add_corner_accent("rgbLightBar", margin=60.0)
        placer.add_corner_accent("plant", margin=70.0)
        if not is_aging:
            placer.try_place(
                "rug",
                cx_mid,
                cy_mid,
                0,
                w=min(2200.0, rw - 700.0),
                d=min(1700.0, rd - 700.0),
                color="#353942" if style_id not in ("cream", "japanese") else pal["rugColor"],
                check_collision=False,
                check_doors=False,
            )
        return placer.items

    # ---------- V5 Home Gym (home-gym skill) ----------
    if room_type == "home_gym":
        placer.add_window_curtains()

        def _place_wall_item_multi(key: str, pref_sides: list[str], wall_gap: float, margin: float, prefer_ends: bool = False) -> str | None:
            iw, id_, _ = _dims(key, catalogue)
            for side in pref_sides:
                lo, hi = (x0, x1) if side in ("north", "south") else (y0, y1)
                avail_lo = lo + 90.0 + iw / 2.0
                avail_hi = hi - 90.0 - iw / 2.0
                if avail_lo > avail_hi:
                    continue
                mid = (lo + hi) / 2.0
                cands = [avail_lo, avail_hi, mid] if prefer_ends else [mid, avail_lo, avail_hi]
                for c in cands:
                    c = max(avail_lo, min(avail_hi, c))
                    if not _segment_clear_of_openings(side, c - iw / 2.0 - 40.0, c + iw / 2.0 + 40.0, openings):
                        continue
                    ix, iy, irot = _wall_placement_xy(clear, side, c, max(id_, 140.0), wall_gap=wall_gap)
                    if placer.try_place(key, ix, iy, irot, margin=margin):
                        return side
            return None

        bike_side = _place_wall_item_multi("bike", walls_ranked, wall_gap=60.0, margin=80.0, prefer_ends=False)
        rack_sides = [s for s in walls_ranked if s != bike_side] + ([bike_side] if bike_side else [])
        rack_side = _place_wall_item_multi("dumbbellRack", rack_sides, wall_gap=45.0, margin=70.0, prefer_ends=True)
        bench_sides = ([rack_side] if rack_side else []) + [s for s in walls_ranked if s != rack_side]
        _place_wall_item_multi("weightBench", bench_sides, wall_gap=55.0, margin=70.0, prefer_ends=True)
        _place_wall_item_multi("mirror", walls_ranked, wall_gap=20.0, margin=50.0, prefer_ends=True)
        placer.try_place("yogaMat", cx_mid, cy_mid, 0 if rw >= rd else 90, check_collision=False, check_doors=False)
        placer.add_corner_accent("airPurifier", margin=60.0)
        placer.add_corner_accent("plant", margin=70.0)
        return placer.items

    # ---------- V5 Nursery (nursery skill) ----------
    if room_type == "nursery":
        _, cd, _ = _dims("crib", catalogue)
        cx, cy, crot = _wall_placement_xy(clear, "west", y0 + rd * 0.48, cd, wall_gap=30.0)
        placer.try_place("crib", cx, cy, crot)
        _, chd, _ = _dims("changingTable", catalogue)
        chx, chy, chrot = _wall_placement_xy(clear, "east", y0 + rd * 0.34, chd, wall_gap=24.0)
        ch = placer.try_place("changingTable", chx, chy, chrot)
        if ch:
            placer.place_surface_item("deskLamp", ch, local_dx=-260.0, local_dy=-80.0)
        _, trd, _ = _dims("toyStorageRack", catalogue)
        tx, ty, trot = _wall_placement_xy(clear, "east", y0 + rd * 0.74, trd, wall_gap=24.0)
        placer.try_place("toyStorageRack", tx, ty, trot)
        placer.try_place("rockingChair", x0 + 680, y1 - 620, 210)
        if not is_aging:
            placer.try_place("babyPlayMat", cx_mid, cy_mid, 0, check_collision=False, check_doors=False)
        return placer.items

    # ---------- V5 Utility Storage (utility-storage skill) ----------
    if room_type == "utility":
        _, wd, _ = _dims("washerDryerStack", catalogue)
        wx, wy, wrot = _wall_placement_xy(clear, "west", y0 + rd * 0.42, wd, wall_gap=24.0)
        placer.try_place("washerDryerStack", wx, wy, wrot)
        _, ud, _ = _dims("utilityCabinet", catalogue)
        ux, uy, urot = _wall_placement_xy(clear, "east", y0 + rd * 0.46, ud, wall_gap=24.0)
        placer.try_place("utilityCabinet", ux, uy, urot)
        _, sd, _ = _dims("storageShelf", catalogue)
        sx, sy, srot = _wall_placement_xy(clear, "north", x0 + rw * 0.52, sd, wall_gap=24.0)
        placer.try_place("storageShelf", sx, sy, srot)
        placer.try_place("robotVacuumDock", x1 - 380, y1 - 380, 90)
        return placer.items

    if room_type == "kitchen":
        # Choose longest clear wall for main counter run + aligned upper wall cabinets + range hood
        counter_wall = walls_ranked[0]
        counter_item = None
        along: float | None = None
        counter_w = 2100.0
        if "counter" not in existing_keys and "lCounter" not in existing_keys:
            for cand_wall in walls_ranked:
                if counter_item:
                    break
                w_len = rw if cand_wall in ("north", "south") else rd
                lo, hi = (x0, x1) if cand_wall in ("north", "south") else (y0, y1)
                pref_w = min(max(1800.0, w_len - 500.0), 2800.0)
                for try_w in (pref_w, 2400.0, 2100.0, 1800.0):
                    if try_w > w_len - 160.0:
                        continue
                    avail_lo = lo + 70.0 + try_w / 2.0
                    avail_hi = hi - 70.0 - try_w / 2.0
                    if avail_lo > avail_hi:
                        continue
                    mid = (lo + hi) / 2.0
                    for cand_c in (mid, avail_hi, avail_lo):
                        cand_c = max(avail_lo, min(avail_hi, cand_c))
                        if not _segment_clear_of_openings(
                            cand_wall, cand_c - try_w / 2.0, cand_c + try_w / 2.0, openings, ignore_windows=True
                        ):
                            continue
                        cx, cy, rot = _wall_placement_xy(clear, cand_wall, cand_c, 600.0, wall_gap=15.0)
                        placed_c = placer.try_place(
                            "counter",
                            cx,
                            cy,
                            rot,
                            w=try_w,
                            d=600,
                            h=900,
                            color=pal["kitchenCounterColor"],
                        )
                        if placed_c:
                            counter_item = placed_c
                            counter_wall = cand_wall
                            counter_w = try_w
                            along = cand_c
                            break
                    if counter_item:
                        break
        if counter_item and along is not None:
            if True:
                # Layer 1: Upper wall cabinets (cabWall) + range hood aligned above counter (if wall has no window)
                if not _wall_openings_on(openings, counter_wall, {"window"}):
                    hood_w = 860.0
                    side_space = (counter_w - hood_w) / 2.0 - 60.0
                    if side_space >= 560.0:
                        hcx, hcy, hrot = _wall_placement_xy(clear, counter_wall, along, 480.0, wall_gap=12.0)
                        placer.try_place("hood", hcx, hcy, hrot, z=1580, check_collision=False, check_doors=False)
                        cab_w = min(900.0, side_space)
                        for sign in (-1, 1):
                            w_along = along + sign * (hood_w / 2.0 + cab_w / 2.0 + 60.0)
                            wcx, wcy, wrot = _wall_placement_xy(clear, counter_wall, w_along, 340.0, wall_gap=12.0)
                            placer.try_place(
                                "cabWall",
                                wcx,
                                wcy,
                                wrot,
                                w=cab_w,
                                d=340,
                                h=680,
                                z=1560,
                                color=pal["kitchenWallCabColor"],
                                check_collision=False,
                                check_doors=False,
                            )
                    else:
                        h_along = along + max(260.0, (counter_w - hood_w) / 2.0 - 60.0)
                        hcx, hcy, hrot = _wall_placement_xy(clear, counter_wall, h_along, 480.0, wall_gap=12.0)
                        placer.try_place("hood", hcx, hcy, hrot, z=1580, check_collision=False, check_doors=False)
                        cab_w = max(620.0, min(1100.0, counter_w - hood_w - 120.0))
                        w_along = h_along - hood_w / 2.0 - cab_w / 2.0 - 70.0
                        wcx, wcy, wrot = _wall_placement_xy(clear, counter_wall, w_along, 340.0, wall_gap=12.0)
                        placer.try_place(
                            "cabWall",
                            wcx,
                            wcy,
                            wrot,
                            w=cab_w,
                            d=340,
                            h=680,
                            z=1560,
                            color=pal["kitchenWallCabColor"],
                            check_collision=False,
                            check_doors=False,
                        )
                # Layer 3: Countertop espresso machine + microwave
                placer.place_surface_item(
                    "coffeeMachine",
                    counter_item,
                    local_dx=-counter_w * 0.33,
                    local_dy=-40.0,
                    w=320,
                    d=300,
                    h=360,
                    name="台面意式咖啡机",
                )
                if counter_w >= 2000:
                    placer.place_surface_item(
                        "microwave",
                        counter_item,
                        local_dx=counter_w * 0.33,
                        local_dy=-40.0,
                        w=440,
                        d=340,
                        h=270,
                        name="台面微波炉",
                    )

        # Secondary prep counter or fridge on adjacent / opposite clear wall
        fridge_key = "fridgeDouble" if area_m2 >= 9.0 else "fridge"
        if "fridge" not in existing_keys and "fridgeDouble" not in existing_keys:
            fw, fd, _ = _dims(fridge_key, catalogue)
            for side in [s for s in walls_ranked if s != counter_wall]:
                f_along = _pick_clear_wall_span(clear, side, fw + 80.0, openings)
                if f_along is not None:
                    fx, fy, frot = _wall_placement_xy(clear, side, f_along, fd, wall_gap=20.0)
                    if placer.try_place(fridge_key, fx, fy, frot):
                        break

        # Large kitchen (>= 12.5㎡): add central island + 2 bar stools + pendant light!
        if area_m2 >= 12.5 and min(rw, rd) >= 3200 and not is_aging:
            isl_rot = 0 if rw >= rd else 90
            isl_w = min(1600.0, max(rw, rd) - 1900.0)
            isl = placer.try_place(
                "kitchenIsland",
                cx_mid,
                cy_mid,
                isl_rot,
                w=isl_w,
                d=760,
                h=900,
                color=pal["kitchenCounterColor"],
                margin=750.0,
            )
            if isl:
                # Add bar stools on open side of island & vase on island top
                placer.place_surface_item(
                    "tableVase",
                    isl,
                    local_dx=0.0,
                    local_dy=0.0,
                    w=170,
                    d=170,
                    h=260,
                    name="中岛陶瓷花器",
                )
                for offset in (-340.0, 340.0):
                    rad = math.radians(isl_rot)
                    sx = cx_mid + offset * math.cos(rad) - 580.0 * math.sin(rad)
                    sy = cy_mid + offset * math.sin(rad) + 580.0 * math.cos(rad)
                    placer.try_place("barStool", sx, sy, (isl_rot + 180) % 360, margin=50.0)
        return placer.items

    # ------------------------- BATHROOM -------------------------
    if room_type == "bathroom":
        # Corner shower in farthest corner from door
        if "shower" not in existing_keys:
            sw, sd, _ = _dims("shower", catalogue)
            corners = [
                (x1 - sw / 2.0 - 20.0, y1 - sd / 2.0 - 20.0, 180),
                (x1 - sw / 2.0 - 20.0, y0 + sd / 2.0 + 20.0, 0),
                (x0 + sw / 2.0 + 20.0, y1 - sd / 2.0 - 20.0, 180),
                (x0 + sw / 2.0 + 20.0, y0 + sd / 2.0 + 20.0, 0),
            ]
            for sx, sy, srot in corners:
                if placer.try_place("shower", sx, sy, srot, margin=40.0):
                    break

        # Vanity + aligned mirrorCabinet + bath doormat
        vanity_item = None
        vanity_wall: str | None = None
        if "vanity" not in existing_keys and "doubleVanity" not in existing_keys:
            v_key = "doubleVanity" if (area_m2 >= 9.5 and max(rw, rd) >= 3400) else "vanity"
            vw, vd, _ = _dims(v_key, catalogue)
            for side in walls_ranked:
                v_along = _pick_clear_wall_span(clear, side, vw + 120.0, openings)
                if v_along is not None:
                    vx, vy, vrot = _wall_placement_xy(clear, side, v_along, vd, wall_gap=18.0)
                    vanity_item = placer.try_place(v_key, vx, vy, vrot, margin=80.0)
                    if vanity_item:
                        vanity_wall = side
                        # Layer 1: Mirror cabinet directly above vanity
                        mx, my, mrot = _wall_placement_xy(clear, side, v_along, 150.0, wall_gap=12.0)
                        placer.try_place(
                            "mirrorCabinet",
                            mx,
                            my,
                            mrot,
                            w=min(vw, 1100.0),
                            z=1220,
                            check_collision=False,
                            check_doors=False,
                        )
                        # Floor doormat right in front of vanity
                        if not is_aging:
                            rad = math.radians(vrot)
                            dx = vx - math.sin(rad) * (vd / 2.0 + 280.0)
                            dy = vy + math.cos(rad) * (vd / 2.0 + 280.0)
                            # rot=0 faces +y, rot=90 faces -x, rot=180 faces -y, rot=270 faces +x
                            front_map = {0: (0, 1), 90: (-1, 0), 180: (0, -1), 270: (1, 0)}
                            fx_u, fy_u = front_map[vrot]
                            placer.try_place(
                                "doormat",
                                vx + fx_u * (vd / 2.0 + 300.0),
                                vy + fy_u * (vd / 2.0 + 300.0),
                                vrot,
                                w=min(760.0, vw),
                                d=460,
                                color=pal["rugColor"],
                                check_collision=False,
                                check_doors=False,
                            )
                        break

        # Toilet on clear wall
        if "toilet" not in existing_keys:
            tw, td, _ = _dims("toilet", catalogue)
            for side in walls_ranked:
                t_along = _pick_clear_wall_span(clear, side, tw + 260.0, openings)
                if t_along is not None:
                    tx, ty, trot = _wall_placement_xy(clear, side, t_along, td, wall_gap=20.0)
                    if placer.try_place("toilet", tx, ty, trot, margin=160.0):
                        break

        # Layer 1: Wall-mounted towelWarmer on a wall distinct from vanity/mirrorCabinet and clear of shower/toilet
        tw_walls = [s for s in walls_ranked if s != vanity_wall] + ([vanity_wall] if vanity_wall else [])
        tw_placed = False
        for side in tw_walls:
            lo, hi = (x0, x1) if side in ("north", "south") else (y0, y1)
            for frac in (0.5, 0.26, 0.74, 0.18, 0.82):
                tw_along = lo + (hi - lo) * frac
                if not _segment_clear_of_openings(side, tw_along - 280.0, tw_along + 280.0, openings, pad=60.0):
                    continue
                wx, wy, wrot = _wall_placement_xy(clear, side, tw_along, 100.0, wall_gap=16.0)
                tbox = _aabb(wx, wy, 520.0, 100.0, wrot)
                if not _inside_clear_box(tbox, clear, tol=2.0):
                    continue
                if any(_boxes_overlap(tbox, occ, margin=60.0) for occ in placer.occupied):
                    continue
                if placer.try_place("towelWarmer", wx, wy, wrot, z=1050, check_collision=False, check_doors=False):
                    tw_placed = True
                    break
            if tw_placed:
                break
        return placer.items

    # ------------------------- BALCONY -------------------------
    if room_type == "balcony":
        placer.add_corner_accent("plant", margin=70.0)
        return placer.items

    # ------------------------- BEDROOMS (Master / Guest / Kids) -------------------------
    if room_type in ("master_bedroom", "guest_bedroom", "kids_room"):
        placer.add_window_curtains()
        if room_type == "master_bedroom":
            bed_candidates = ["bed18", "bed15", "bed12"]
        elif room_type == "kids_room":
            bed_candidates = ["kidsBed", "bed12"]
        else:
            bed_candidates = ["bed15", "bed12"]

        head_wall = walls_ranked[0]
        b_along: float | None = None
        bed_item = None
        bw, bd = 1500.0, 2050.0
        if not any(k.startswith("bed") or k == "kidsBed" for k in existing_keys):
            for allow_near_door in (False, True):
                if bed_item:
                    break
                for cand_key in bed_candidates:
                    if bed_item:
                        break
                    cw, cd, _ = _dims(cand_key, catalogue)
                    # Rank walls preferring solid walls AND walls with sufficient perpendicular depth for the bed
                    def _bed_wall_rank(side: str) -> tuple[int, int, int, float]:
                        perp = rd if side in ("north", "south") else rw
                        fits_depth = 0 if perp >= cd + 120.0 else 1
                        doors = len(_wall_openings_on(openings, side, {"door", "sliding"}))
                        wins = len(_wall_openings_on(openings, side, {"window"}))
                        span = rw if side in ("north", "south") else rd
                        return (fits_depth, doors, wins, -span)

                    for side in sorted(["west", "east", "north", "south"], key=_bed_wall_rank):
                        lo, hi = (x0, x1) if side in ("north", "south") else (y0, y1)
                        avail_lo = lo + 70.0 + cw / 2.0
                        avail_hi = hi - 70.0 - cw / 2.0
                        if avail_lo > avail_hi:
                            continue
                        mid = (lo + hi) / 2.0
                        try_positions = [
                            max(avail_lo, min(avail_hi, mid)),
                            avail_lo,
                            avail_hi,
                            (avail_lo + max(avail_lo, min(avail_hi, mid))) / 2.0,
                            (max(avail_lo, min(avail_hi, mid)) + avail_hi) / 2.0,
                        ]
                        for cand_along in try_positions:
                            if not allow_near_door and not _segment_clear_of_openings(
                                side, cand_along - cw / 2.0, cand_along + cw / 2.0, openings, pad=50.0
                            ):
                                continue
                            bx, by, brot = _wall_placement_xy(clear, side, cand_along, cd, wall_gap=18.0)
                            placed = placer.try_place(
                                cand_key,
                                bx,
                                by,
                                brot,
                                margin=40.0,
                                check_doors=not allow_near_door,
                            )
                            if placed:
                                bed_item = placed
                                head_wall = side
                                b_along = cand_along
                                bw, bd = cw, cd
                                break
                        if bed_item:
                            break

        if bed_item and b_along is not None:
            bx, by, brot = float(bed_item["at"][0]), float(bed_item["at"][1]), int(bed_item["rot"])
            if bed_item:
                # Layer 1: Under-bed rug (non-aging) & headboard triptych art
                if not is_aging:
                    rw_rug = min(bw + 700.0, (rw if head_wall in ("north", "south") else rd) - 450.0)
                    rd_rug = min(bd + 400.0, (rd if head_wall in ("north", "south") else rw) - 450.0)
                    front_map = {0: (0, 1), 90: (-1, 0), 180: (0, -1), 270: (1, 0)}
                    fx_u, fy_u = front_map[brot]
                    placer.try_place(
                        "rug",
                        bx + fx_u * 240.0,
                        by + fy_u * 240.0,
                        brot,
                        w=rw_rug,
                        d=rd_rug,
                        color=pal["rugColor"],
                        check_collision=False,
                        check_doors=False,
                    )
                placer.add_wall_art_above(head_wall, b_along, prefer_triptych=(room_type == "master_bedroom"))

                # Layer 2 + 3: Flanking nightstands + warm bedside deskLamp
                nw, nd, _ = _dims("nightstand", catalogue)
                ns_offsets = [-bw / 2.0 - nw / 2.0 - 90.0, bw / 2.0 + nw / 2.0 + 90.0]
                if room_type == "kids_room":
                    ns_offsets = ns_offsets[:1]
                lamps_placed = 0
                for idx_ns, off in enumerate(ns_offsets):
                    nx, ny, nrot = _wall_placement_xy(clear, head_wall, b_along + off, nd, wall_gap=20.0)
                    ns = placer.try_place("nightstand", nx, ny, nrot, margin=40.0)
                    if ns:
                        if lamps_placed == 0:
                            placer.place_surface_item(
                                "deskLamp",
                                ns,
                                w=210,
                                d=190,
                                h=350,
                                name="床头暖光台灯",
                            )
                            lamps_placed += 1
                        elif idx_ns == 1:
                            placer.place_surface_item(
                                "tableVase",
                                ns,
                                w=140,
                                d=140,
                                h=220,
                                name="床头陶瓷小花瓶",
                            )

        # Wardrobe on best non-headboard solid wall (preferring adjacent or opposite wall)
        if not any(k in existing_keys for k in ("cabSlide", "wardrobe", "wardrobe2", "wardrobe3")):
            w_key = "cabSlide" if max(rw, rd) >= 3800 else "wardrobe3"
            ww, wd, _ = _dims(w_key, catalogue)
            for side in [s for s in walls_ranked if s != head_wall]:
                w_along = _pick_clear_wall_span(clear, side, ww + 120.0, openings)
                if w_along is not None:
                    wx, wy, wrot = _wall_placement_xy(clear, side, w_along, wd, wall_gap=25.0)
                    if placer.try_place(w_key, wx, wy, wrot, color=pal["wardrobeColor"], margin=80.0):
                        break

        # Extra enrichment for generous bedrooms (>= 15㎡): reading armchair or dresser + floorLamp + plant
        if area_m2 >= 15.0:
            placer.add_corner_accent("floorLamp", margin=100.0)
            placer.add_corner_accent("plant", margin=100.0)
        elif area_m2 >= 11.0:
            placer.add_corner_accent("plant", margin=90.0)
        return placer.items

    # ------------------------- STUDY / HOME OFFICE -------------------------
    if room_type == "study":
        placer.add_window_curtains()
        desk_wall = next((s for s in walls_ranked if not _wall_openings_on(openings, s, {"door", "sliding"})), walls_ranked[0])
        dw, dd, _ = _dims("desk", catalogue)
        d_along = _pick_clear_wall_span(clear, desk_wall, dw + 140.0, openings, ignore_windows=True)
        desk_item = None
        if d_along is not None and "desk" not in existing_keys:
            dx, dy, drot = _wall_placement_xy(clear, desk_wall, d_along, dd, wall_gap=25.0)
            desk_item = placer.try_place("desk", dx, dy, drot, margin=60.0)
            if desk_item:
                front_map = {0: (0, 1), 90: (-1, 0), 180: (0, -1), 270: (1, 0)}
                fx_u, fy_u = front_map[drot]
                # Office chair facing desk
                placer.try_place(
                    "officeChair",
                    dx + fx_u * (dd / 2.0 + 360.0),
                    dy + fy_u * (dd / 2.0 + 360.0),
                    (drot + 180) % 360,
                    margin=40.0,
                )
                if not is_aging:
                    placer.try_place(
                        "rug",
                        dx + fx_u * 420.0,
                        dy + fy_u * 420.0,
                        drot,
                        w=min(1800.0, rw - 500.0),
                        d=min(1400.0, rd - 500.0),
                        color=pal["rugColor"],
                        check_collision=False,
                        check_doors=False,
                    )
                # Layer 3: Desk lamp + reference books on desk
                placer.place_surface_item("deskLamp", desk_item, local_dx=-dw * 0.34, local_dy=-80.0, w=220, d=200, h=370, name="书房护眼台灯")
                placer.place_surface_item("bookSet", desk_item, local_dx=dw * 0.30, local_dy=-60.0, w=340, d=220, h=180, name="书桌精装画册")
                placer.add_wall_art_above(desk_wall, d_along, prefer_triptych=False)

        # Bookshelf on opposite/adjacent solid wall
        if "bookshelf" not in existing_keys:
            bsw, bsd, _ = _dims("bookshelf", catalogue)
            for side in [_opposite_side(desk_wall)] + _adjacent_sides(desk_wall):
                b_along = _pick_clear_wall_span(clear, side, bsw + 100.0, openings)
                if b_along is not None:
                    bx, by, brot = _wall_placement_xy(clear, side, b_along, bsd, wall_gap=20.0)
                    if placer.try_place("bookshelf", bx, by, brot, margin=80.0):
                        break
        placer.add_corner_accent("plant", margin=90.0)
        return placer.items

    # ------------------------- LIVING / LIVING-DINING -------------------------
    if room_type in ("living_dining", "reading_lounge", "media_room"):
        placer.add_window_curtains()
        # Determine axis: if room is deeper along Y (classic Chinese north-south living-dining),
        # split North half = Living Lounge, South half = Dining Zone!
        north_south_split = (rd >= 5600 and rw >= 3400 and room_type == "living_dining")
        if north_south_split:
            living_y = y0 + min(2200.0, rd * 0.28)
            dining_y = y1 - min(2550.0, rd * 0.30)
            # Pick West wall for sofa, East wall for TV (or swap if West has more doors)
            sofa_wall = "west" if len(_wall_openings_on(openings, "west", {"door", "sliding"})) <= len(_wall_openings_on(openings, "east", {"door", "sliding"})) else "east"
            tv_wall = _opposite_side(sofa_wall)
            front_sign = 1.0 if sofa_wall == "west" else -1.0

            # Pick clear sofa span on sofa_wall (avoiding bedroom/corridor door swing zones!)
            sofa_item = None
            sofa_along = living_y
            sw, sd = 2200.0, 950.0
            sx, sy, srot = _wall_placement_xy(clear, sofa_wall, living_y, sd, wall_gap=80.0)
            for cand_sofa in ("sofa", "loveseat"):
                csw, csd, _ = _dims(cand_sofa, catalogue)
                picked_s = _pick_clear_wall_span(
                    clear,
                    sofa_wall,
                    csw + 80.0,
                    openings,
                    preferred_center=living_y,
                    edge_margin=100.0,
                )
                if picked_s is not None:
                    csx, csy, csrot = _wall_placement_xy(clear, sofa_wall, picked_s, csd, wall_gap=80.0)
                    placed_s = placer.try_place(cand_sofa, csx, csy, csrot, margin=50.0)
                    if placed_s:
                        sofa_item = placed_s
                        sofa_along = picked_s
                        sw, sd = csw, csd
                        sx, sy, srot = csx, csy, csrot
                        break

            # Seating rug under sofa+coffee table
            if not is_aging:
                placer.try_place(
                    "rug",
                    cx_mid,
                    sofa_along,
                    0,
                    w=min(2800.0, rw - 900.0),
                    d=min(2200.0, rd * 0.36),
                    color=pal["rugColor"],
                    check_collision=False,
                    check_doors=False,
                )
            if sofa_item:
                placer.add_wall_art_above(sofa_wall, sofa_along, prefer_triptych=True)
                # Sofa side table next to clear armrest + warm lamp
                for st_sign in (-1.0, 1.0):
                    st_x, st_y, st_rot = _wall_placement_xy(
                        clear, sofa_wall, sofa_along + st_sign * (sw / 2.0 + 320.0), 500.0, wall_gap=120.0
                    )
                    st_item = placer.try_place("sideTable", st_x, st_y, st_rot, margin=40.0)
                    if st_item:
                        placer.place_surface_item("deskLamp", st_item, w=200, d=190, h=340, name="边几暖光台灯")
                        break
                # Coffee table centered in front of sofa
                ct_x = sx + front_sign * (sd / 2.0 + 480.0 + 300.0)
                ct_item = placer.try_place("coffeeTable", ct_x, sofa_along, 90 if sofa_wall == "west" else 270, margin=50.0)
                if ct_item:
                    placer.place_surface_item("bookSet", ct_item, local_dx=-220.0, local_dy=0.0, w=360, d=240, h=180, name="茶几艺术画册托盘")
                    placer.place_surface_item("tableVase", ct_item, local_dx=260.0, local_dy=20.0, w=160, d=160, h=240, name="茶几哑光陶瓷花器")

            # TV cabinet + architectural fluted wood wallPanel on opposite wall (avoiding door swing zones!)
            tw, td, _ = _dims("tvCabinet", catalogue)
            tv_item = None
            tv_along: float | None = None
            for cand_w in (tw, 1750.0, 1500.0):
                picked = _pick_clear_wall_span(
                    clear,
                    tv_wall,
                    cand_w + 80.0,
                    openings,
                    preferred_center=sofa_along,
                    edge_margin=100.0,
                )
                if picked is not None:
                    tx, ty, trot = _wall_placement_xy(clear, tv_wall, picked, td, wall_gap=20.0)
                    placed_tv = placer.try_place("tvCabinet", tx, ty, trot, w=cand_w, margin=50.0)
                    if placed_tv:
                        tv_item = placed_tv
                        tv_along = picked
                        tw = cand_w
                        break
            if tv_item and tv_along is not None:
                panel_w = min(2200.0, tw + 200.0)
                if not _segment_clear_of_openings(tv_wall, tv_along - panel_w / 2.0, tv_along + panel_w / 2.0, openings, pad=40.0):
                    panel_w = tw
                px, py, prot = _wall_placement_xy(clear, tv_wall, tv_along, 40.0, wall_gap=4.0)
                placer.try_place(
                    "wallPanel",
                    px,
                    py,
                    prot,
                    w=panel_w,
                    d=40,
                    h=2600,
                    color=pal["wallPanelColor"],
                    check_collision=False,
                    check_doors=False,
                )

            # Accent lounge chair near window + bigPlant + floorLamp
            placer.try_place("armchair", cx_mid + front_sign * 260.0, y0 + 680.0, 0, margin=80.0)
            placer.add_corner_accent("bigPlant", margin=80.0)
            placer.add_corner_accent("floorLamp", margin=80.0)

            # Dining group in South zone
            dt_key = "roundTable" if style_id == "european" else "diningTable4"
            dtw, dtd, _ = _dims(dt_key, catalogue)
            dt_x = cx_mid
            if not is_aging:
                placer.try_place(
                    "rug",
                    dt_x,
                    dining_y,
                    0,
                    w=min(2300.0, rw - 1100.0),
                    d=1850.0,
                    color=pal["rugColor"],
                    check_collision=False,
                    check_doors=False,
                )
            dt_item = placer.try_place(dt_key, dt_x, dining_y, 0, margin=80.0)
            if dt_item:
                placer.place_surface_item("tableVase", dt_item, w=180, d=180, h=270, name="餐桌陶瓷插花器")
                placer.try_place(
                    "chandelier",
                    dt_x,
                    dining_y,
                    0,
                    w=780,
                    d=780,
                    h=540,
                    check_collision=False,
                    check_doors=False,
                )
                ch_key = "armDiningChair" if style_id in ("european", "chinese") else "chair"
                for dx_c in (-340.0, 340.0):
                    placer.try_place(ch_key, dt_x + dx_c, dining_y - dtd / 2.0 - 330.0, 0, margin=30.0)
                    placer.try_place(ch_key, dt_x + dx_c, dining_y + dtd / 2.0 + 330.0, 180, margin=30.0)

            # Sideboard / consoleTable on sofa wall in dining zone + art
            c_along = _pick_clear_wall_span(clear, sofa_wall, 1450.0, openings, preferred_center=dining_y)
            if c_along is not None:
                csx, csy, csrot = _wall_placement_xy(clear, sofa_wall, c_along, 400.0, wall_gap=20.0)
                if placer.try_place("consoleTable", csx, csy, csrot, w=1450, d=400, h=780, color=pal["cabinetColor"], margin=80.0):
                    placer.add_wall_art_above(sofa_wall, c_along, prefer_triptych=True)
            # Entry shoe cabinet near south wall clear of entry door
            sh_along = _pick_clear_wall_span(clear, "south", 1150.0, openings, preferred_center=x0 + 850.0)
            if sh_along is not None:
                shx, shy, shrot = _wall_placement_xy(clear, "south", sh_along, 350.0, wall_gap=20.0)
                placer.try_place("shoeCabinet", shx, shy, shrot, color=pal["cabinetColor"], margin=80.0)
        else:
            # Compact single-zone living lounge
            sofa_wall = next((s for s in walls_ranked if not _wall_openings_on(openings, s)), walls_ranked[0])
            tv_wall = _opposite_side(sofa_wall)
            sw, sd, _ = _dims("sofa", catalogue)
            s_along = _pick_clear_wall_span(clear, sofa_wall, sw + 100.0, openings)
            if s_along is not None:
                sx, sy, srot = _wall_placement_xy(clear, sofa_wall, s_along, sd, wall_gap=80.0)
                front_map = {0: (0, 1), 90: (-1, 0), 180: (0, -1), 270: (1, 0)}
                fx_u, fy_u = front_map[srot]
                if not is_aging:
                    placer.try_place(
                        "rug",
                        sx + fx_u * 800.0,
                        sy + fy_u * 800.0,
                        srot,
                        w=min(2600.0, rw - 700.0),
                        d=min(2000.0, rd - 700.0),
                        color=pal["rugColor"],
                        check_collision=False,
                        check_doors=False,
                    )
                if placer.try_place("sofa", sx, sy, srot, margin=60.0):
                    placer.add_wall_art_above(sofa_wall, s_along, prefer_triptych=True)
                    ct = placer.try_place("coffeeTable", sx + fx_u * (sd / 2.0 + 760.0), sy + fy_u * (sd / 2.0 + 760.0), srot, margin=50.0)
                    if ct:
                        placer.place_surface_item("bookSet", ct, local_dx=-200.0, w=360, d=240, h=180, name="茶几艺术画册托盘")
                        placer.place_surface_item("tableVase", ct, local_dx=240.0, w=160, d=160, h=240, name="茶几陶瓷小花器")
                t_along = _pick_clear_wall_span(clear, tv_wall, 1900.0, openings, preferred_center=s_along)
                if t_along is not None:
                    tx, ty, trot = _wall_placement_xy(clear, tv_wall, t_along, 420.0, wall_gap=20.0)
                    placer.try_place("tvCabinet", tx, ty, trot, margin=60.0)
            placer.add_corner_accent("floorLamp", margin=80.0)
            placer.add_corner_accent("bigPlant", margin=80.0)
        return placer.items

    # ------------------------- DINING HALL / TEA ROOM / ENTRY / CLOSET -------------------------
    if room_type == "closet":
        # Walk-in closet: dual facing sliding wardrobes along long walls (maintaining >= 850mm center aisle)
        # plus vanity dresser, full-length dressing mirror, warm rug, and chandelier.
        long_sides = ["south", "north"] if rw >= rd else ["west", "east"]
        short_sides = ["west", "east"] if rw >= rd else ["north", "south"]
        # Rank long sides by fewest openings first
        long_ranked = sorted(long_sides, key=_wall_score)
        wardrobe_count = 0
        for side in long_ranked:
            span = rw if side in ("north", "south") else rd
            w_try = min(2000.0, span - 500.0)
            if w_try < 1400.0:
                continue
            w_along = _pick_clear_wall_span(clear, side, w_try + 100.0, openings)
            if w_along is not None:
                wx, wy, wrot = _wall_placement_xy(clear, side, w_along, 600.0, wall_gap=20.0)
                # Ensure opposing wardrobe keeps >= 800mm open aisle
                req_margin = 780.0 if wardrobe_count >= 1 else 80.0
                if placer.try_place("cabSlide", wx, wy, wrot, w=w_try, color=pal["wardrobeColor"], margin=req_margin):
                    wardrobe_count += 1
        # Dressing table / vanity on best short solid wall with tabletop lamp + vase
        for side in sorted(short_sides, key=_wall_score):
            d_along = _pick_clear_wall_span(clear, side, 1060.0, openings)
            if d_along is not None:
                dx, dy, drot = _wall_placement_xy(clear, side, d_along, 450.0, wall_gap=20.0)
                dr_item = placer.try_place("dresser", dx, dy, drot, w=1000, d=450, color=pal["cabinetColor"], margin=80.0)
                if dr_item:
                    placer.place_surface_item("deskLamp", dr_item, local_dx=-280.0, local_dy=-40.0, w=200, d=190, h=340, name="梳妆暖光台灯")
                    placer.place_surface_item("tableVase", dr_item, local_dx=280.0, local_dy=-20.0, w=140, d=140, h=220, name="饰品托盘花器")
                    break
        # Full-length mirror on remaining clear wall
        mw, md, _ = _dims("mirror", catalogue)
        for side in sorted(short_sides + long_sides, key=_wall_score):
            m_along = _pick_clear_wall_span(clear, side, mw + 100.0, openings)
            if m_along is not None:
                mx, my, mrot = _wall_placement_xy(clear, side, m_along, max(md, 140.0), wall_gap=18.0)
                if placer.try_place("mirror", mx, my, mrot, margin=60.0):
                    break
        if not is_aging:
            placer.try_place(
                "rug",
                cx_mid,
                cy_mid,
                0,
                w=min(1800.0, rw - 900.0),
                d=min(900.0, rd - 900.0),
                color=pal["rugColor"],
                check_collision=False,
                check_doors=False,
            )
        return placer.items

    if room_type == "entry":
        for side in walls_ranked:
            s_along = _pick_clear_wall_span(clear, side, 1200.0, openings)
            if s_along is not None:
                sx, sy, srot = _wall_placement_xy(clear, side, s_along, 360.0, wall_gap=20.0)
                if placer.try_place("shoeCabinet", sx, sy, srot, color=pal["cabinetColor"], margin=80.0):
                    placer.add_wall_art_above(side, s_along, prefer_triptych=False)
                    break
        placer.add_corner_accent("plant", margin=70.0)
        return placer.items

    # Fallback: dining_hall / tea_room
    placer.add_window_curtains()
    main_key = "teaTable" if room_type == "tea_room" else ("roundTable" if style_id == "european" else "diningTable")
    mw, md, _ = _dims(main_key, catalogue)
    if not is_aging:
        placer.try_place("rug", cx_mid, cy_mid, 0, w=min(2400.0, rw - 700.0), d=min(1900.0, rd - 700.0), color=pal["rugColor"], check_collision=False, check_doors=False)
    main_item = placer.try_place(main_key, cx_mid, cy_mid, 0, margin=80.0)
    if main_item:
        placer.place_surface_item("tableVase", main_item, w=180, d=180, h=270, name="台面陶瓷花器")
        placer.try_place("chandelier", cx_mid, cy_mid, 0, w=780, d=780, h=540, check_collision=False, check_doors=False)
        ch_key = "armDiningChair" if style_id in ("european", "chinese") else "chair"
        for dx_c in (-360.0, 360.0):
            placer.try_place(ch_key, cx_mid + dx_c, cy_mid - md / 2.0 - 330.0, 0, margin=30.0)
            placer.try_place(ch_key, cx_mid + dx_c, cy_mid + md / 2.0 + 330.0, 180, margin=30.0)
    placer.add_corner_accent("bigPlant", margin=80.0)
    placer.add_corner_accent("floorLamp", margin=80.0)
    return placer.items


def harmonize_spec_palette(spec: dict[str, Any], style_id: str | None = "modern") -> dict[str, Any]:
    """Unify door colors, bespoke cabinetry, kitchen millwork, curtains, and rugs in a HouseSpec."""
    pal = palette_for_style(style_id)
    for w in spec.get("walls") or []:
        for op in w.get("openings") or []:
            if op.get("type") in ("door", "double", "unequal"):
                op.setdefault("color", pal["doorColor"])
    for item in spec.get("furniture") or []:
        k = str(item.get("key") or "")
        if k in ("cabSlide", "wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe"):
            item["color"] = pal["wardrobeColor"]
        elif k in ("counter", "lCounter", "uCounter", "kitchenIsland"):
            item["color"] = pal["kitchenCounterColor"]
        elif k in ("cabWall",):
            item["color"] = pal["kitchenWallCabColor"]
        elif k in ("shoeCabinet", "consoleTable", "sideboard", "cabSideboard", "cabShoe"):
            item["color"] = pal["cabinetColor"]
        elif k in ("wallPanel",):
            item["color"] = pal["wallPanelColor"]
        elif k in ("rug", "roundRug", "doormat"):
            item.setdefault("color", pal["rugColor"])
        elif k in ("curtain", "sheer"):
            item.setdefault("color", pal["curtainColor"])
    return spec
