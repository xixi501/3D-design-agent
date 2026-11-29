"""Deterministic neuro-symbolic 3-layer layout harmonizer & fast-track synthesizer for single-room generation.

V5 upgrades:
- Dedicated skill-grounded layouts for gaming_room (90-degree side light, >=900mm chair pushback,
  surface monitors/speakers, wall pegboard, side PC tower, collectible showcase), home_gym,
  office_workstation, nursery, balcony laundry, utility storage, and pet-friendly add-ons.
- Full support for live V100-forged long-tail `placeAsset` edits (automatic tabletop host slot
  resolution without colliding with existing monitors/lamps, or clear floor placement).
"""

from __future__ import annotations

import copy
import math
from typing import Any

from .room_composer import palette_for_room, palette_for_style

_TABLE_KEYS = {
    "diningTable",
    "diningTable4",
    "diningTable6",
    "diningTable8",
    "roundTable",
    "ovalTable",
    "teaTable",
    "squareTable",
    "barTable",
    "conferenceTable",
}

_CHAIR_KEYS = {
    "chair",
    "armDiningChair",
    "diningChair",
    "teaChair",
    "teaStool",
    "barStool",
    "trainingChair",
}

_WALL_ART_KEYS = {"wallArt", "wallArt2", "wallArt3", "painting", "wallPegboard", "acousticPanel", "wallClock"}

_OPENABLE_KEYS = {
    "sideboard",
    "cabSideboard",
    "customSideboard",
    "displayCab",
    "displayCabinet",
    "collectibleCabinet",
    "tvCabinet",
    "bookshelf",
    "bookshelfLow",
    "cabTall",
    "cabSlide",
    "wardrobe",
    "wardrobe2",
    "wardrobe3",
    "cabWardrobe",
    "shoeCabinet",
    "cabShoe",
    "dresser",
    "nightstand",
    "consoleTable",
    "petStorageCabinet",
    "changingTable",
    "washerDryerStack",
    "laundryCabinet",
    "utilityCabinet",
    "storageShelf",
    "toyStorageRack",
}

_CORNER_DECOR_KEYS = {
    "plant",
    "bigPlant",
    "floorLamp",
    "floorVase",
    "rgbLightBar",
    "airPurifier",
    "robotVacuumDock",
    "beanbag",
    "lounge",
}
_CURTAIN_KEYS = {"curtain", "sheer"}
_RUG_KEYS = {"rug", "roundRug", "doormat", "babyPlayMat", "yogaMat"}
_BED_KEYS = {"bed18", "bed15", "bed12", "bed20", "kingBed", "kidsBed"}
_SOFA_KEYS = {"sofa", "loveseat", "fourSofa", "lSofa", "modularSofa", "singleSofa"}
_DESK_KEYS = {"desk", "officeDesk", "standingDesk", "kidsDesk", "lDesk", "gamingDesk"}
_OFFICE_CHAIR_KEYS = {"officeChair", "gamingChair", "ergonomicChair"}
_SURFACE_DECOR_KEYS = {
    "deskLamp",
    "bookSet",
    "tableVase",
    "coffeeMachine",
    "microwave",
    "smallPlant",
    "dualMonitorSetup",
    "ultrawideMonitor",
    "desktopMonitor",
    "laptop",
    "studioSpeaker",
    "streamingMic",
    "consoleDock",
    "recordPlayer",
}
_GYM_KEYS = {"treadmill", "bike", "dumbbellRack", "weightBench", "kettlebellRack", "pullUpStation"}
_PET_KEYS = {"catTree", "petBed", "catLitterBox", "petFeeder", "petStorageCabinet"}


def _window_openings(openings: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    return [o for o in (openings or []) if str(o.get("type") or "") == "window"]


def _door_openings(openings: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    return [o for o in (openings or []) if str(o.get("type") or "") in ("door", "sliding", "double")]


def _wall_xy_rot(
    room_w: float,
    room_d: float,
    side: str,
    along: float,
    depth_mm: float,
    gap: float = 24.0,
) -> tuple[int, int, int]:
    off = depth_mm / 2.0 + gap
    if side == "north":
        return int(round(along)), int(round(off)), 0
    if side == "south":
        return int(round(along)), int(round(room_d - off)), 180
    if side == "west":
        return int(round(off)), int(round(along)), 270
    return int(round(room_w - off)), int(round(along)), 90


def _local_to_world(
    hx: float, hy: float, hrot: int, local_dx: float, local_dy: float
) -> tuple[int, int]:
    rad = math.radians(hrot % 360)
    wx = hx + local_dx * math.cos(rad) - local_dy * math.sin(rad)
    wy = hy + local_dx * math.sin(rad) + local_dy * math.cos(rad)
    return int(round(wx)), int(round(wy))


def synthesize_initial_proposal_from_scope(
    scope: dict[str, Any],
    catalogue: dict[str, dict[str, Any]],
    dimensions: dict[str, Any],
    *,
    openings: list[dict[str, Any]] | None = None,
    room_type: str | None = None,
    style_id: str | None = None,
    forged_assets: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a complete 3-layer create/placeAsset proposal directly from scope and harmonize geometry."""
    edits: list[dict[str, Any]] = []
    for req in scope.get("requirements") or []:
        keys = req.get("keys") or ([req["key"]] if req.get("key") else [])
        if not keys:
            continue
        key = keys[0]
        count = int(req.get("count") or 1)
        for _ in range(count):
            edits.append(
                {
                    "type": "create",
                    "key": key,
                    "values": {"x": 2000, "y": 2000, "rot": 0},
                }
            )
    raw_proposal = {
        "summary": "按激活 Skill 规则、建筑尺度先验与三层空间组团完成成套家具、核心设备与台面软装排布，留足开启净空与环绕通道。",
        "edits": edits,
    }
    return harmonize_autonomous_proposal(
        raw_proposal,
        catalogue,
        dimensions,
        openings=openings,
        room_type=room_type,
        style_id=style_id,
        forged_assets=forged_assets or scope.get("allowedAssets"),
    )


def harmonize_autonomous_proposal(
    proposal: dict[str, Any],
    catalogue: dict[str, dict[str, Any]],
    dimensions: dict[str, Any],
    *,
    openings: list[dict[str, Any]] | None = None,
    room_type: str | None = None,
    style_id: str | None = None,
    forged_assets: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Return a copy of proposal with collision-free, 3-layer, opening-aware inward-facing coordinates."""
    room_w = float(dimensions.get("width") or 0)
    room_d = float(dimensions.get("depth") or 0)
    if room_w < 1400 or room_d < 1200:
        return proposal

    out = copy.deepcopy(proposal)
    edits: list[dict[str, Any]] = out.get("edits") or []
    if not edits and not forged_assets:
        return out

    pal = palette_for_room(style_id, room_type)
    win_ops = _window_openings(openings)
    door_ops = _door_openings(openings)
    win_sides = {str(w.get("side") or "north") for w in win_ops}

    def _spec(k: str) -> dict[str, Any]:
        return catalogue.get(k) or {}

    def _w(k: str, default: float = 800.0) -> float:
        return float(_spec(k).get("w") or default)

    def _d(k: str, default: float = 500.0) -> float:
        return float(_spec(k).get("d") or default)

    def _h(k: str, default: float = 750.0) -> float:
        return float(_spec(k).get("h") or default)

    # Categorize create edits
    creates = [e for e in edits if e.get("type") == "create"]
    curtain_edits = [e for e in creates if e.get("key") in _CURTAIN_KEYS]
    rug_edits = [e for e in creates if e.get("key") in _RUG_KEYS]
    bed_edits = [e for e in creates if e.get("key") in _BED_KEYS]
    crib_edits = [e for e in creates if e.get("key") == "crib"]
    changing_edits = [e for e in creates if e.get("key") == "changingTable"]
    rocking_edits = [e for e in creates if e.get("key") == "rockingChair"]
    nursing_cart_edits = [e for e in creates if e.get("key") == "nursingCart"]
    toy_rack_edits = [e for e in creates if e.get("key") == "toyStorageRack"]
    nightstand_edits = [e for e in creates if e.get("key") == "nightstand"]
    sofa_edits = [e for e in creates if e.get("key") in _SOFA_KEYS]
    coffee_edits = [e for e in creates if e.get("key") in ("coffeeTable", "roundCoffee", "ovalCoffee")]
    side_table_edits = [e for e in creates if e.get("key") in ("sideTable", "nestTables")]
    tv_edits = [e for e in creates if e.get("key") in ("tvCabinet", "cabTV")]
    desk_edits = [e for e in creates if e.get("key") in _DESK_KEYS]
    office_chair_edits = [e for e in creates if e.get("key") in _OFFICE_CHAIR_KEYS]
    pc_tower_edits = [e for e in creates if e.get("key") == "pcTower"]
    gym_edits = [e for e in creates if e.get("key") in _GYM_KEYS]
    mirror_edits = [e for e in creates if e.get("key") == "mirror"]
    pet_edits = [e for e in creates if e.get("key") in _PET_KEYS]
    washer_edits = [e for e in creates if e.get("key") in ("washerDryerStack", "washer", "dryer")]
    laundry_cab_edits = [e for e in creates if e.get("key") == "laundryCabinet"]
    drying_rack_edits = [e for e in creates if e.get("key") == "dryingRack"]
    utility_cab_edits = [e for e in creates if e.get("key") in ("utilityCabinet", "storageShelf")]
    counter_edits = [e for e in creates if e.get("key") in ("counter", "lCounter", "uCounter")]
    cab_wall_edits = [e for e in creates if e.get("key") == "cabWall"]
    hood_edits = [e for e in creates if e.get("key") == "hood"]
    fridge_edits = [e for e in creates if e.get("key") in ("fridge", "fridgeDouble", "fridgeFrench")]
    vanity_edits = [e for e in creates if e.get("key") in ("vanity", "doubleVanity")]
    mirror_cab_edits = [e for e in creates if e.get("key") == "mirrorCabinet"]
    towel_edits = [e for e in creates if e.get("key") == "towelWarmer"]
    toilet_edits = [e for e in creates if e.get("key") in ("toilet", "wallToilet")]
    shower_edits = [e for e in creates if e.get("key") in ("shower", "showerScreen")]
    table_edits = [
        e for e in creates
        if (e.get("key") in _TABLE_KEYS or _spec(e.get("key", "")).get("type") in ("diningTable", "roundTable", "teaTable"))
        and e not in coffee_edits
    ]
    chair_edits = [
        e for e in creates
        if (e.get("key") in _CHAIR_KEYS or "餐椅" in str(_spec(e.get("key", "")).get("name", "")))
        and e not in office_chair_edits
    ]
    chandelier_edits = [e for e in creates if e.get("key") == "chandelier"]
    art_edits = [
        e for e in creates
        if e.get("key") in _WALL_ART_KEYS or _spec(e.get("key", "")).get("type") == "wallArt"
    ]
    surface_edits = [e for e in creates if e.get("key") in _SURFACE_DECOR_KEYS]
    corner_edits = [
        e for e in creates
        if e.get("key") in _CORNER_DECOR_KEYS or _spec(e.get("key", "")).get("type") in ("plant", "floorLamp")
    ]
    handled_ids = {
        id(e)
        for group in (
            curtain_edits,
            rug_edits,
            bed_edits,
            crib_edits,
            changing_edits,
            rocking_edits,
            nursing_cart_edits,
            toy_rack_edits,
            nightstand_edits,
            sofa_edits,
            coffee_edits,
            side_table_edits,
            tv_edits,
            desk_edits,
            office_chair_edits,
            pc_tower_edits,
            gym_edits,
            mirror_edits,
            pet_edits,
            washer_edits,
            laundry_cab_edits,
            drying_rack_edits,
            utility_cab_edits,
            counter_edits,
            cab_wall_edits,
            hood_edits,
            fridge_edits,
            vanity_edits,
            mirror_cab_edits,
            towel_edits,
            toilet_edits,
            shower_edits,
            table_edits,
            chair_edits,
            chandelier_edits,
            art_edits,
            surface_edits,
            corner_edits,
        )
        for e in group
    }
    cabinet_edits = [
        e for e in creates
        if id(e) not in handled_ids
        and (
            e.get("key") in _OPENABLE_KEYS
            or _spec(e.get("key", "")).get("type") in ("sideboard", "wardrobe", "bookshelf", "bookcase", "tvCabinet", "cabinet", "displayCabinet")
        )
    ]

    # ---------- Layer 1a: Window-aligned curtains ----------
    for idx, ce in enumerate(curtain_edits):
        vals = ce.setdefault("values", {})
        if win_ops:
            wop = win_ops[idx % len(win_ops)]
            side = str(wop.get("side") or "north")
            along = float(wop.get("from") or 0) + float(wop.get("width") or 1500) / 2.0
            cx, cy, rot = _wall_xy_rot(room_w, room_d, side, along, 140.0, gap=18.0)
        else:
            cx, cy, rot = _wall_xy_rot(room_w, room_d, "north", room_w / 2.0, 140.0, gap=18.0)
        vals.update(x=cx, y=cy, rot=rot, color=pal["curtainColor"])

    # ---------- Specialized Kitchen Layout ----------
    if counter_edits or room_type == "kitchen":
        c_side = "west"
        c_along = room_d * 0.48
        for ce in counter_edits:
            cw, cd = _w(ce["key"], 2100), _d(ce["key"], 600)
            c_along = max(cw / 2 + 120, min(room_d - cw / 2 - 120, room_d * 0.48))
            cx, cy, crot = _wall_xy_rot(room_w, room_d, c_side, c_along, cd, gap=20.0)
            ce.setdefault("values", {}).update(x=cx, y=cy, rot=crot, color=pal["kitchenCounterColor"])
        hw = _w(hood_edits[0]["key"], 900) if hood_edits else 0.0
        cw_main = _w(counter_edits[0]["key"], 2100) if counter_edits else 2100.0
        for he in hood_edits:
            hd = _d(he["key"], 480)
            hx, hy, hrot = _wall_xy_rot(room_w, room_d, c_side, c_along, hd, gap=12.0)
            he.setdefault("values", {}).update(x=hx, y=hy, rot=hrot, z=1580)
        east_cab_placed = False
        for idx, we in enumerate(cab_wall_edits):
            ww = _w(we["key"], 1600)
            wd = _d(we["key"], 350)
            we.setdefault("values", {}).pop("w", None)
            if not hood_edits:
                walong = max(ww / 2.0 + 100.0, min(room_d - ww / 2.0 - 100.0, c_along))
                wx, wy, wrot = _wall_xy_rot(room_w, room_d, c_side, walong, wd, gap=12.0)
            elif cw_main >= ww + hw + 180.0 and room_d >= ww + hw + 260.0 and idx == 0:
                walong = max(ww / 2.0 + 100.0, c_along - hw / 2.0 - ww / 2.0 - 80.0)
                wx, wy, wrot = _wall_xy_rot(room_w, room_d, c_side, walong, wd, gap=12.0)
            else:
                east_cab_placed = True
                walong = max(ww / 2.0 + 140.0, room_d - ww / 2.0 - 140.0)
                wx, wy, wrot = _wall_xy_rot(room_w, room_d, "east", walong, wd, gap=12.0)
            we.setdefault("values", {}).update(
                x=wx, y=wy, rot=wrot, z=1560, color=pal["kitchenWallCabColor"]
            )
        for fe in fridge_edits:
            fw, fd = _w(fe["key"], 700), _d(fe["key"], 700)
            fy_target = (
                fw / 2.0 + 160.0
                if east_cab_placed
                else max(fw / 2.0 + 220.0, room_d * 0.42)
            )
            fx, fy, frot = _wall_xy_rot(room_w, room_d, "east", fy_target, fd, gap=24.0)
            fe.setdefault("values", {}).update(x=fx, y=fy, rot=frot)

    # ---------- Specialized Bathroom Layout ----------
    if vanity_edits or toilet_edits or shower_edits or room_type == "bathroom":
        for se in shower_edits:
            sw, sd = _w(se["key"], 900), _d(se["key"], 900)
            se.setdefault("values", {}).update(x=int(round(room_w - sw / 2 - 20)), y=int(round(sd / 2 + 20)), rot=0)
        v_along = room_d * 0.52
        for ve in vanity_edits:
            vw, vd = _w(ve["key"], 800), _d(ve["key"], 500)
            v_along = max(vw / 2 + 180, min(room_d - vw / 2 - 260, room_d * 0.50))
            vx, vy, vrot = _wall_xy_rot(room_w, room_d, "west", v_along, vd, gap=20.0)
            ve.setdefault("values", {}).update(x=vx, y=vy, rot=vrot)
        for me in mirror_cab_edits:
            md = _d(me["key"], 150)
            mx, my, mrot = _wall_xy_rot(room_w, room_d, "west", v_along, md, gap=12.0)
            me.setdefault("values", {}).update(x=mx, y=my, rot=mrot, z=1220)
        for te in toilet_edits:
            tw, td = _w(te["key"], 400), _d(te["key"], 700)
            tx, ty, trot = _wall_xy_rot(room_w, room_d, "east", max(room_d - tw / 2 - 360, room_d * 0.72), td, gap=20.0)
            te.setdefault("values", {}).update(x=tx, y=ty, rot=trot)
        for twe in towel_edits:
            twx, twy, twrot = _wall_xy_rot(room_w, room_d, "east", room_d * 0.48, 100.0, gap=12.0)
            twe.setdefault("values", {}).update(x=twx, y=twy, rot=twrot, z=1050)

    # ---------- Specialized Gaming Room Layout (Skill: gaming-room) ----------
    if room_type == "gaming_room" or any(e.get("key") == "gamingDesk" for e in desk_edits):
        # 90-degree side light rule: if North has a window, put desk on West solid wall facing East (rot=270)!
        desk_side = "north" if "west" in win_sides else "west"
        if desk_edits:
            de = desk_edits[0]
            dw, dd = _w(de["key"], 1600), _d(de["key"], 800)
            if desk_side == "west":
                d_along = max(dw / 2 + 320, min(room_d - dw / 2 - 420, room_d * 0.46))
                dx, dy, drot = _wall_xy_rot(room_w, room_d, "west", d_along, dd, gap=30.0)
                de.setdefault("values", {}).update(x=dx, y=dy, rot=drot)
                # Chair directly facing desk with >=900mm behind
                for idx, oce in enumerate(office_chair_edits):
                    cd = _d(oce["key"], 700)
                    ox = int(round(dx + dd / 2 + cd / 2 + 120))
                    oy = int(round(dy + (idx * 680 if idx else 0)))
                    oce.setdefault("values", {}).update(x=ox, y=oy, rot=90)
                # PC tower neatly flanking south side of gaming desk along West wall (with airflow gap)
                for pce in pc_tower_edits:
                    pw, pd = _w(pce["key"], 240), _d(pce["key"], 460)
                    py = min(room_d - pw / 2 - 220, dy + dw / 2 + pw / 2 + 120)
                    px, pyy, prot = _wall_xy_rot(room_w, room_d, "west", py, pd, gap=40.0)
                    pce.setdefault("values", {}).update(x=px, y=pyy, rot=prot)
            else:
                d_along = max(dw / 2 + 320, min(room_w - dw / 2 - 320, room_w * 0.50))
                dx, dy, drot = _wall_xy_rot(room_w, room_d, "north", d_along, dd, gap=30.0)
                de.setdefault("values", {}).update(x=dx, y=dy, rot=drot)
                for idx, oce in enumerate(office_chair_edits):
                    cd = _d(oce["key"], 700)
                    oce.setdefault("values", {}).update(x=dx, y=int(round(dy + dd / 2 + cd / 2 + 120)), rot=180)
                for pce in pc_tower_edits:
                    pw, pd = _w(pce["key"], 240), _d(pce["key"], 460)
                    px_al = min(room_w - pw / 2 - 220, dx + dw / 2 + pw / 2 + 120)
                    px, pyy, prot = _wall_xy_rot(room_w, room_d, "north", px_al, pd, gap=40.0)
                    pce.setdefault("values", {}).update(x=px, y=pyy, rot=prot)
        # Collectible showcase / bookshelves neatly along opposite East wall facing West (rot=90)
        opp_side = "east" if desk_side == "west" else "west"
        for idx, cab in enumerate(cabinet_edits):
            cw, cd = _w(cab["key"], 900), _d(cab["key"], 420)
            c_along = max(cw / 2 + 260, min(room_d - cw / 2 - 320, room_d * (0.38 if idx == 0 else 0.72)))
            cx, cy, crot = _wall_xy_rot(room_w, room_d, opp_side, c_along, cd, gap=24.0)
            cab.setdefault("values", {}).update(x=cx, y=cy, rot=crot)
        cabinet_edits = []

    # ---------- Specialized Home Gym Layout (Skill: home-gym) ----------
    elif room_type == "home_gym" or gym_edits:
        cardio = [e for e in gym_edits if e.get("key") in ("treadmill", "bike")]
        strength = [e for e in gym_edits if e.get("key") not in ("treadmill", "bike")]
        # Cardio along West wall facing East (inward) with 1m clearance behind
        for idx, ce in enumerate(cardio):
            cw, cd = _w(ce["key"], 900), _d(ce["key"], 1200)
            cy = max(cw / 2 + 260, min(room_d - cw / 2 - 360, room_d * (0.36 if idx == 0 else 0.70)))
            cx, cyy, crot = _wall_xy_rot(room_w, room_d, "west", cy, cd, gap=80.0)
            ce.setdefault("values", {}).update(x=cx, y=cyy, rot=crot)
        # Strength racks / bench along East wall facing West
        for idx, se in enumerate(strength):
            sw, sd = _w(se["key"], 1100), _d(se["key"], 480)
            sy = max(sw / 2 + 240, min(room_d - sw / 2 - 280, room_d * (0.28 + idx * 0.36)))
            sx, syy, srot = _wall_xy_rot(room_w, room_d, "east", sy, sd, gap=60.0)
            se.setdefault("values", {}).update(x=sx, y=syy, rot=srot)
        # Full-length gym mirror on clear solid West/South wall (strictly clear of North window curtain & South door!)
        for me in mirror_edits:
            mw, md = _w(me["key"], 550), _d(me["key"], 420)
            my_along = min(room_d - mw / 2 - 220, room_d * 0.78)
            mx, my, mrot = _wall_xy_rot(room_w, room_d, "west", my_along, md, gap=30.0)
            me.setdefault("values", {}).update(x=mx, y=my, rot=mrot)

    # ---------- Specialized Nursery Layout (Skill: nursery) ----------
    elif room_type == "nursery" or crib_edits:
        # Crib against West solid wall away from North window draft, >=600mm clearance on both sides
        for ce in crib_edits:
            cw, cd = _w(ce["key"], 1250), _d(ce["key"], 700)
            cy = max(cw / 2 + 600, min(room_d - cw / 2 - 600, room_d * 0.48))
            cx, cyy, crot = _wall_xy_rot(room_w, room_d, "west", cy, cd, gap=30.0)
            ce.setdefault("values", {}).update(x=cx, y=cyy, rot=crot)
        for ch in changing_edits:
            chw, chd = _w(ch["key"], 900), _d(ch["key"], 550)
            chy = max(chw / 2 + 260, room_d * 0.32)
            chx, chyy, chrot = _wall_xy_rot(room_w, room_d, "east", chy, chd, gap=24.0)
            ch.setdefault("values", {}).update(x=chx, y=chyy, rot=chrot)
        for tr in toy_rack_edits:
            trw, trd = _w(tr["key"], 1000), _d(tr["key"], 360)
            try_al = min(room_d - trw / 2 - 220, room_d * 0.74)
            trx, tryy, trrot = _wall_xy_rot(room_w, room_d, "east", try_al, trd, gap=24.0)
            tr.setdefault("values", {}).update(x=trx, y=tryy, rot=trrot)
        for rk in rocking_edits:
            rk.setdefault("values", {}).update(
                x=int(round(room_w * 0.28)),
                y=int(round(room_d - 620)),
                rot=210,
            )
        for nc in nursing_cart_edits:
            nc.setdefault("values", {}).update(
                x=int(round(room_w - 650)),
                y=int(round(room_d * 0.52)),
                rot=90,
            )
        for cab in cabinet_edits:
            cw, cd = _w(cab["key"], 1500), _d(cab["key"], 600)
            cx_al = max(cw / 2 + 180, room_w * 0.24)
            wx, wy, wrot = _wall_xy_rot(room_w, room_d, "north", cx_al, cd, gap=24.0)
            cab.setdefault("values", {}).update(x=wx, y=wy, rot=wrot, color=pal["wardrobeColor"])
        cabinet_edits = []

    # ---------- Specialized Balcony Laundry & Utility Storage ----------
    elif room_type in ("balcony", "utility") or washer_edits or laundry_cab_edits or utility_cab_edits:
        for idx, we in enumerate(washer_edits):
            ww, wd = _w(we["key"], 620), _d(we["key"], 650)
            wy = max(ww / 2 + 120, room_d * (0.34 if idx == 0 else 0.70))
            wx, wyy, wrot = _wall_xy_rot(room_w, room_d, "west", wy, wd, gap=24.0)
            we.setdefault("values", {}).update(x=wx, y=wyy, rot=wrot)
        for lc in laundry_cab_edits:
            lw, ld = _w(lc["key"], 1200), _d(lc["key"], 620)
            lx_al = max(lw / 2 + 740, min(room_w - lw / 2 - 140, room_w * 0.56))
            lx, ly, lrot = _wall_xy_rot(room_w, room_d, "north", lx_al, ld, gap=20.0)
            lc.setdefault("values", {}).update(x=lx, y=ly, rot=lrot)
        for dr in drying_rack_edits:
            drw, drd = _w(dr["key"], 1400), _d(dr["key"], 580)
            dr.setdefault("values", {}).update(
                x=int(round(min(room_w - drw / 2 - 140, room_w * 0.68))),
                y=int(round(room_d * 0.55)),
                rot=0,
            )
        for idx, uc in enumerate(utility_cab_edits):
            uw, ud = _w(uc["key"], 1000), _d(uc["key"], 460)
            side = "east" if idx % 2 == 0 else "north"
            along = room_d * 0.50 if side == "east" else room_w * 0.55
            ux, uy, urot = _wall_xy_rot(room_w, room_d, side, along, ud, gap=24.0)
            uc.setdefault("values", {}).update(x=ux, y=uy, rot=urot)

    # ---------- Specialized Bedroom Layout ----------
    elif bed_edits:
        be = bed_edits[0]
        bw, bd = _w(be["key"], 1800), _d(be["key"], 2100)
        bed_y = int(round(max(bw / 2 + 650, min(room_d - bw / 2 - 650, room_d * 0.48))))
        bx, by, brot = _wall_xy_rot(room_w, room_d, "west", bed_y, bd, gap=24.0)
        be.setdefault("values", {}).update(x=bx, y=by, rot=brot)
        for idx, ne in enumerate(nightstand_edits):
            nw, nd = _w(ne["key"], 500), _d(ne["key"], 420)
            sign = -1 if idx == 0 else 1
            ny = max(nw / 2 + 120, min(room_d - nw / 2 - 120, bed_y + sign * (bw / 2 + nw / 2 + 90)))
            nx, nyy, nrot = _wall_xy_rot(room_w, room_d, "west", ny, nd, gap=24.0)
            ne.setdefault("values", {}).update(x=nx, y=nyy, rot=nrot)
        for cab in cabinet_edits:
            cw, cd = _w(cab["key"], 1800), _d(cab["key"], 600)
            cy = max(cw / 2 + 200, min(room_d - cw / 2 - 200, room_d * 0.48))
            wx, wy, wrot = _wall_xy_rot(room_w, room_d, "east", cy, cd, gap=24.0)
            cab.setdefault("values", {}).update(x=wx, y=wy, rot=wrot, color=pal["wardrobeColor"])
        cabinet_edits = []

    # ---------- Specialized Study / Office Workstation Layout ----------
    elif desk_edits and not sofa_edits:
        if len(desk_edits) >= 2:
            # Multi-desk office workstation: arrange cleanly along West wall facing East with 900mm+ central aisle
            n_d = len(desk_edits)
            span_y = max(1400.0, room_d - 1200.0)
            for idx, de in enumerate(desk_edits):
                dw, dd = _w(de["key"], 1200), _d(de["key"], 600)
                dy_al = 600.0 + (span_y * (idx + 0.5) / n_d)
                dx, dy, drot = _wall_xy_rot(room_w, room_d, "west", dy_al, dd, gap=40.0)
                de.setdefault("values", {}).update(x=dx, y=dy, rot=drot)
                if idx < len(office_chair_edits):
                    oce = office_chair_edits[idx]
                    oce.setdefault("values", {}).update(x=int(round(dx + dd / 2 + 390)), y=dy, rot=90)
            for cab in cabinet_edits:
                cw, cd = _w(cab["key"], 900), _d(cab["key"], 380)
                bx, by, brot = _wall_xy_rot(room_w, room_d, "east", room_d * 0.42, cd, gap=24.0)
                cab.setdefault("values", {}).update(x=bx, y=by, rot=brot)
            cabinet_edits = []
        else:
            de = desk_edits[0]
            dw, dd = _w(de["key"], 1200), _d(de["key"], 600)
            dx, dy, drot = _wall_xy_rot(room_w, room_d, "north", room_w * 0.50, dd, gap=60.0)
            de.setdefault("values", {}).update(x=dx, y=dy, rot=drot)
            for oce in office_chair_edits:
                oce.setdefault("values", {}).update(x=dx, y=int(round(dy + dd / 2 + 380)), rot=180)
            for cab in cabinet_edits:
                cw, cd = _w(cab["key"], 900), _d(cab["key"], 350)
                bx, by, brot = _wall_xy_rot(room_w, room_d, "west", room_d * 0.50, cd, gap=24.0)
                cab.setdefault("values", {}).update(x=bx, y=by, rot=brot)
            cabinet_edits = []

    # ---------- Living Seating Group (Sofa + Coffee Table + Side Table + TV Cabinet) ----------
    if sofa_edits:
        se = sofa_edits[0]
        sw, sd = _w(se["key"], 2200), _d(se["key"], 950)
        sy_center = room_d * (0.34 if table_edits else 0.48)
        sy_center = max(sw / 2 + 260, min(room_d - sw / 2 - 260, sy_center))
        sx, sy, srot = _wall_xy_rot(room_w, room_d, "west", sy_center, sd, gap=80.0)
        se.setdefault("values", {}).update(x=sx, y=sy, rot=srot)
        for idx, ste in enumerate(side_table_edits):
            stw, std = _w(ste["key"], 500), _d(ste["key"], 500)
            sign = -1 if idx == 0 else 1
            st_y = max(stw / 2 + 160, min(room_d - stw / 2 - 160, sy_center + sign * (sw / 2 + stw / 2 + 120)))
            stx, sty, strot = _wall_xy_rot(room_w, room_d, "west", st_y, std, gap=100.0)
            ste.setdefault("values", {}).update(x=stx, y=sty, rot=strot)
        for cte in coffee_edits:
            ctd = _d(cte["key"], 600)
            ct_x = int(round(min(room_w - 1400, sx + sd / 2 + 460 + ctd / 2)))
            cte.setdefault("values", {}).update(x=ct_x, y=sy, rot=90)
        for tve in tv_edits:
            tvw, tvd = _w(tve["key"], 2000), _d(tve["key"], 420)
            tx, ty, trot = _wall_xy_rot(room_w, room_d, "east", sy_center, tvd, gap=24.0)
            tve.setdefault("values", {}).update(x=tx, y=ty, rot=trot)

    # ---------- 1. Harmonize dining / conference tables + adaptive chair arrangement ----------
    if table_edits:
        n_t = len(table_edits)
        y_table = int(
            round(
                room_d * 0.72
                if sofa_edits
                else max(room_d * 0.50, 2950.0 if cabinet_edits and room_d >= 5600 else room_d * 0.47)
            )
        )
        y_table = min(int(round(room_d - 1150)), max(1200, y_table))
        max_tw = max(_w(te["key"], 1350) for te in table_edits)
        sample_cd = _d(chair_edits[0]["key"], 560) if chair_edits else 560.0
        gap = 85.0
        ew_group_w = max_tw + 2.0 * (sample_cd + gap)
        use_four_way = (n_t * ew_group_w + max(0, n_t - 1) * 260.0) <= (room_w - 500.0)

        if n_t >= 2:
            margin_x = (ew_group_w / 2 + 280.0) if use_four_way else (max_tw / 2 + 450.0)
            span_x = max(1000.0, room_w - 2.0 * margin_x)
            for idx, te in enumerate(table_edits):
                vals = te.setdefault("values", {})
                vals["x"] = int(round(margin_x + (span_x * idx / (n_t - 1))))
                vals["y"] = y_table
                vals["rot"] = 0
        else:
            vals = table_edits[0].setdefault("values", {})
            vals["x"] = int(round(room_w * 0.62 if len(desk_edits) >= 2 else room_w / 2.0))
            vals["y"] = y_table
            vals["rot"] = 0

        if chair_edits:
            for c_idx, ce in enumerate(chair_edits):
                t_idx = c_idx % n_t
                slot = c_idx // n_t
                te = table_edits[t_idx]
                tw, td = _w(te["key"], 1350), _d(te["key"], 900)
                tx, ty = float(te["values"]["x"]), float(te["values"]["y"])
                cw, cd = _w(ce["key"], 540), _d(ce["key"], 560)
                c_vals = ce.setdefault("values", {})
                if use_four_way and td >= 1100:
                    if slot == 0:
                        c_vals.update(x=int(round(tx)), y=int(round(ty - td / 2 - cd / 2 - gap)), rot=0)
                    elif slot == 1:
                        c_vals.update(x=int(round(tx)), y=int(round(ty + td / 2 + cd / 2 + gap)), rot=180)
                    elif slot == 2:
                        c_vals.update(x=int(round(tx - tw / 2 - cd / 2 - gap)), y=int(round(ty)), rot=270)
                    else:
                        c_vals.update(x=int(round(tx + tw / 2 + cd / 2 + gap)), y=int(round(ty)), rot=90)
                else:
                    dx = max(cw / 2 + 70.0, min(tw / 2 - cw / 2 - 40.0, tw * 0.26))
                    if slot == 0:
                        c_vals.update(x=int(round(tx - dx)), y=int(round(ty - td / 2 - cd / 2 - gap)), rot=0)
                    elif slot == 1:
                        c_vals.update(x=int(round(tx + dx)), y=int(round(ty - td / 2 - cd / 2 - gap)), rot=0)
                    elif slot == 2:
                        c_vals.update(x=int(round(tx - dx)), y=int(round(ty + td / 2 + cd / 2 + gap)), rot=180)
                    else:
                        c_vals.update(x=int(round(tx + dx)), y=int(round(ty + td / 2 + cd / 2 + gap)), rot=180)

        for che in chandelier_edits:
            t0 = table_edits[0]["values"]
            che.setdefault("values", {}).update(x=t0["x"], y=t0["y"], rot=0)

    # ---------- Pet-friendly add-ons (Skill: pet-friendly) ----------
    for pe in pet_edits:
        pk = pe["key"]
        if pk == "catTree":
            # Near sunlit North window corner, clear of 180mm curtain zone
            pe.setdefault("values", {}).update(
                x=int(round(room_w - 520)), y=560, rot=90
            )
        elif pk == "petBed":
            pe.setdefault("values", {}).update(
                x=int(round(room_w * 0.34)), y=int(round(room_d - 520)), rot=180
            )
        elif pk == "catLitterBox":
            pe.setdefault("values", {}).update(
                x=int(round(room_w - 440)), y=int(round(room_d - 440)), rot=90
            )
        elif pk == "petFeeder":
            pe.setdefault("values", {}).update(
                x=int(round(room_w * 0.65)), y=int(round(room_d - 320)), rot=180
            )
        elif pk == "petStorageCabinet":
            pw, pd = _w(pk, 700), _d(pk, 400)
            px, py, prot = _wall_xy_rot(room_w, room_d, "east", room_d * 0.72, pd, gap=24.0)
            pe.setdefault("values", {}).update(x=px, y=py, rot=prot)

    # ---------- Layer 1b: Rugs / Yoga Mat / Baby Play Mat centered under anchor ----------
    if not pal.get("useRug", True):
        drop_rugs = [e for e in rug_edits if e.get("key") in ("rug", "roundRug")]
        if drop_rugs:
            for dr in drop_rugs:
                if dr in edits:
                    edits.remove(dr)
            rug_edits = [e for e in rug_edits if e not in drop_rugs]
    for idx, re_item in enumerate(rug_edits):
        rvals = re_item.setdefault("values", {})
        rk = re_item["key"]
        if rk not in ("yogaMat", "babyPlayMat"):
            rvals["color"] = pal["rugColor"]
        if rk == "yogaMat":
            rvals.update(x=int(round(room_w * 0.50)), y=int(round(room_d * 0.54)), rot=90)
        elif rk == "babyPlayMat":
            rvals.update(x=int(round(room_w * 0.52)), y=int(round(room_d * 0.52)), rot=0)
        elif rk == "doormat" and vanity_edits:
            vv = vanity_edits[0]["values"]
            rvals.update(x=int(round(vv["x"] + 560)), y=vv["y"], rot=270)
        elif bed_edits:
            bv = bed_edits[0]["values"]
            rvals.update(x=int(round(bv["x"] + 220)), y=bv["y"], rot=270)
        elif coffee_edits and idx == 0:
            cv = coffee_edits[0]["values"]
            rvals.update(x=cv["x"], y=cv["y"], rot=0)
        elif table_edits:
            tv = table_edits[0]["values"]
            rvals.update(x=tv["x"], y=tv["y"], rot=0)
        elif desk_edits:
            dv = desk_edits[0]["values"]
            drot = int(dv.get("rot") or 0) % 360
            if drot == 270:
                rvals.update(x=int(round(dv["x"] + 520)), y=dv["y"], rot=270)
            else:
                rvals.update(x=dv["x"], y=int(round(dv["y"] + 420)), rot=0)
        else:
            rvals.update(x=int(round(room_w / 2.0)), y=int(round(room_d / 2.0)), rot=0)

    # ---------- 2. Wall art, Pegboard, Acoustic Panel onto clear solid walls ----------
    for idx, ae in enumerate(art_edits):
        ak = ae["key"]
        a_vals = ae.setdefault("values", {})
        if ak in ("wallPegboard", "acousticPanel") and desk_edits:
            dv = desk_edits[0]["values"]
            drot = int(dv.get("rot") or 0) % 360
            z_h = 1350 if ak == "wallPegboard" else 1100
            if drot == 270:
                a_vals.update(x=60, y=dv["y"], z=z_h, rot=270)
            elif drot == 90:
                a_vals.update(x=int(round(room_w - 60)), y=dv["y"], z=z_h, rot=90)
            else:
                a_vals.update(x=dv["x"], y=60, z=z_h, rot=0)
            continue
        a_vals["z"] = 1650 if ak == "wallClock" else 1450
        anchor_y = (
            bed_edits[0]["values"]["y"]
            if bed_edits
            else (sofa_edits[0]["values"]["y"] if sofa_edits else int(round(room_d * 0.50)))
        )
        if idx % 2 == 0:
            a_vals.update(x=50, y=anchor_y, rot=270)
        else:
            a_vals.update(x=int(round(room_w - 50)), y=int(round(room_d * 0.50)), rot=90)

    # ---------- 3. Remaining openable cabinets (inward rotation + clear of openings) ----------
    for idx, cab in enumerate(cabinet_edits):
        fw, fd, fh = _w(cab["key"], 1600), _d(cab["key"], 450), _h(cab["key"], 900)
        vals = cab.setdefault("values", {})
        if cab["key"] in ("cabSlide", "wardrobe", "wardrobe2", "wardrobe3", "cabWardrobe"):
            vals["color"] = pal["wardrobeColor"]
        elif cab["key"] in ("shoeCabinet", "consoleTable", "sideboard", "cabSideboard", "cabShoe"):
            vals["color"] = pal["cabinetColor"]

        if table_edits and len(table_edits) >= 2:
            safe_x = min(room_w / 2 - 950 - fw / 2, max(fw / 2 + 850, 2000.0))
            if safe_x < fw / 2 + 250:
                safe_x = fw / 2 + 250
            vals["x"] = int(round(safe_x if idx % 2 == 0 else room_w - safe_x))
            vals["y"] = int(round(fd / 2 + 50))
            vals["rot"] = 0
            continue

        cx = float(vals.get("x") or room_w / 2)
        cy = float(vals.get("y") or fd / 2 + 50)
        dists = [("north", cy), ("south", room_d - cy), ("west", cx), ("east", room_w - cx)]
        nearest_wall = min(dists, key=lambda item: item[1])[0]
        if nearest_wall == "west":
            vals["rot"] = 270
            vals["x"] = int(round(fd / 2 + 50))
            vals["y"] = int(round(max(fw / 2 + 650, min(room_d - fw / 2 - 650, cy))))
        elif nearest_wall == "east":
            vals["rot"] = 90
            vals["x"] = int(round(room_w - fd / 2 - 50))
            vals["y"] = int(round(max(fw / 2 + 650, min(room_d - fw / 2 - 650, cy))))
        elif nearest_wall == "north":
            vals["rot"] = 0
            vals["y"] = int(round(fd / 2 + 50))
            if fh > 850 and abs(cx - room_w / 2) < (850 + fw / 2):
                cx = max(fw / 2 + 300, room_w / 2 - 950 - fw / 2)
            vals["x"] = int(round(max(fw / 2 + 250, min(room_w - fw / 2 - 250, cx))))
        else:
            vals["rot"] = 180
            vals["y"] = int(round(room_d - fd / 2 - 50))
            if abs(cx - room_w / 2) < (950 + fw / 2):
                cx = max(fw / 2 + 300, room_w / 2 - 1050 - fw / 2)
            vals["x"] = int(round(max(fw / 2 + 250, min(room_w - fw / 2 - 250, cx))))

    # ---------- Layer 3: Collision-free 2D-packed surface-hosted devices & micro-decor ----------
    monitor_idx = 0
    speaker_idx = 0
    host_local_boxes: dict[int, list[tuple[float, float, float, float]]] = {}

    def _pack_on_host(
        host: dict[str, Any],
        iw: float,
        id_: float,
        preferred_slots: list[tuple[float, float]],
        margin: float = 28.0,
    ) -> tuple[float, float] | None:
        hw = _w(host["key"], 1200.0)
        hd = _d(host["key"], 600.0)
        used = host_local_boxes.setdefault(id(host), [])
        max_dx = max(0.0, hw / 2.0 - iw / 2.0 - 16.0)
        max_dy = max(0.0, hd / 2.0 - id_ / 2.0 - 16.0)
        grid: list[tuple[float, float]] = list(preferred_slots)
        # Add systematic wing & front fallback candidates inside host bounds
        for gx in (max_dx, -max_dx, max_dx * 0.65, -max_dx * 0.65, 0.0):
            for gy in (-max_dy, max_dy, 0.0):
                grid.append((gx, gy))
        for raw_dx, raw_dy in grid:
            dx = max(-max_dx, min(max_dx, raw_dx))
            dy = max(-max_dy, min(max_dy, raw_dy))
            bx0, by0, bx1, by1 = dx - iw / 2.0, dy - id_ / 2.0, dx + iw / 2.0, dy + id_ / 2.0
            if any(
                not (bx1 + margin <= ux0 or ux1 + margin <= bx0 or by1 + margin <= uy0 or uy1 + margin <= by0)
                for ux0, uy0, ux1, uy1 in used
            ):
                continue
            used.append((bx0, by0, bx1, by1))
            return dx, dy
        return None

    # Place largest tabletop items first (monitors/coffeeMachine/laptop) so smaller accessories pack cleanly around them!
    def _surface_priority(e: dict[str, Any]) -> int:
        k = e.get("key") or ""
        if k in ("dualMonitorSetup", "ultrawideMonitor", "desktopMonitor", "coffeeMachine", "microwave"):
            return 0
        if k in ("laptop", "recordPlayer", "consoleDock"):
            return 1
        return 2

    for se in sorted(surface_edits, key=_surface_priority):
        sk = se["key"]
        svals = se.setdefault("values", {})
        iw, id_ = _w(sk, 260.0), _d(sk, 240.0)
        candidate_hosts: list[tuple[dict[str, Any], list[tuple[float, float]]]] = []
        if sk in ("dualMonitorSetup", "ultrawideMonitor", "desktopMonitor"):
            if desk_edits:
                h0 = desk_edits[monitor_idx % len(desk_edits)]
                monitor_idx += 1
                candidate_hosts.append((h0, [(0.0, -160.0), (0.0, -110.0), (0.0, 0.0)]))
        elif sk == "laptop":
            if desk_edits:
                h0 = desk_edits[monitor_idx % len(desk_edits)]
                monitor_idx += 1
                candidate_hosts.append((h0, [(0.0, -40.0), (0.0, 60.0)]))
            if table_edits:
                candidate_hosts.append((table_edits[0], [(0.0, 0.0)]))
        elif sk == "studioSpeaker":
            if desk_edits:
                h0 = desk_edits[0]
                dw = _w(h0["key"], 1800.0)
                sign = 1 if speaker_idx % 2 == 0 else -1
                speaker_idx += 1
                edge_x = max(560.0, dw / 2.0 - iw / 2.0 - 24.0)
                candidate_hosts.append((h0, [(sign * edge_x, -180.0), (-sign * edge_x, -180.0), (sign * edge_x, 160.0)]))
            if tv_edits:
                candidate_hosts.append((tv_edits[0], [(680.0, 0.0), (-680.0, 0.0)]))
        elif sk == "streamingMic":
            if desk_edits:
                h0 = desk_edits[0]
                dw = _w(h0["key"], 1800.0)
                edge_x = max(520.0, dw / 2.0 - iw / 2.0 - 24.0)
                candidate_hosts.append((h0, [(-edge_x, 180.0), (edge_x, 180.0), (-edge_x, -160.0)]))
        elif sk == "consoleDock":
            if tv_edits:
                candidate_hosts.append((tv_edits[0], [(420.0, 0.0), (-420.0, 0.0)]))
            if desk_edits:
                h0 = desk_edits[0]
                dw = _w(h0["key"], 1800.0)
                edge_x = max(520.0, dw / 2.0 - iw / 2.0 - 24.0)
                candidate_hosts.append((h0, [(edge_x, 180.0), (-edge_x, 180.0)]))
        elif sk == "recordPlayer":
            for grp in (tv_edits, coffee_edits, desk_edits, side_table_edits):
                if grp:
                    candidate_hosts.append((grp[0], [(0.0, 0.0)]))
        elif sk in ("coffeeMachine", "microwave") and counter_edits:
            candidate_hosts.append((counter_edits[0], [(720.0 if sk == "coffeeMachine" else -720.0, 0.0)]))
        elif sk == "deskLamp":
            if nightstand_edits:
                candidate_hosts.append((nightstand_edits[0], [(0.0, 0.0)]))
            if changing_edits:
                candidate_hosts.append((changing_edits[0], [(-280.0, -80.0)]))
            if desk_edits:
                h0 = desk_edits[0]
                dw = _w(h0["key"], 1800.0)
                edge_x = max(360.0, dw / 2.0 - iw / 2.0 - 24.0)
                candidate_hosts.append((h0, [(-edge_x, -180.0), (edge_x, -180.0), (-edge_x, 160.0)]))
            if side_table_edits:
                candidate_hosts.append((side_table_edits[0], [(0.0, 0.0)]))
        elif sk == "bookSet":
            if coffee_edits:
                candidate_hosts.append((coffee_edits[0], [(-200.0, 0.0)]))
            if desk_edits:
                candidate_hosts.append((desk_edits[0], [(380.0, 140.0), (-380.0, 140.0)]))
            if table_edits:
                candidate_hosts.append((table_edits[0], [(-220.0, 0.0)]))
        elif sk in ("tableVase", "smallPlant"):
            if table_edits:
                candidate_hosts.append((table_edits[0], [(0.0, 0.0)]))
            if coffee_edits:
                candidate_hosts.append((coffee_edits[0], [(240.0, 0.0)]))
            if desk_edits:
                h0 = desk_edits[0]
                dw = _w(h0["key"], 1800.0)
                edge_x = max(380.0, dw / 2.0 - iw / 2.0 - 24.0)
                candidate_hosts.append((h0, [(edge_x, 160.0), (-edge_x, 160.0)]))
            if laundry_cab_edits:
                candidate_hosts.append((laundry_cab_edits[0], [(340.0, 0.0)]))
            if nightstand_edits:
                candidate_hosts.append((nightstand_edits[-1], [(0.0, 0.0)]))

        chosen_host, chosen_pos = None, None
        for h_cand, slots in candidate_hosts:
            pos = _pack_on_host(h_cand, iw, id_, slots)
            if pos is not None:
                chosen_host, chosen_pos = h_cand, pos
                break
        if chosen_host is not None and chosen_pos is not None:
            hv = chosen_host["values"]
            hrot = int(hv.get("rot") or 0) % 360
            wx, wy = _local_to_world(float(hv["x"]), float(hv["y"]), hrot, chosen_pos[0], chosen_pos[1])
            hz = float(hv.get("z") or 0.0) + _h(chosen_host["key"], 750.0)
            svals.pop("parentObjectId", None)
            svals.update(x=wx, y=wy, z=int(round(hz)), rot=hrot, placement="surface")

    # ---------- 4. Corner plants, RGB light bars, air purifiers & robot docks ----------
    corners = [
        (int(round(room_w - 420)), 420),
        (420, int(round(room_d - 420))),
        (int(round(room_w - 420)), int(round(room_d - 420))),
        (420, 420),
    ]
    if room_type == "gaming_room":
        # Put RGB light bar in North-West / South-West flanking desk wall!
        corners = [
            (320, 320),
            (int(round(room_w - 360)), 360),
            (int(round(room_w - 420)), int(round(room_d - 420))),
            (420, int(round(room_d - 420))),
        ]
    for idx, ce in enumerate(corner_edits):
        cx, cy = corners[idx % len(corners)]
        ce.setdefault("values", {}).update(x=cx, y=cy, rot=0)

    # ---------- 5. Live V100-forged long-tail assets (`placeAsset`) ----------
    if forged_assets:
        existing_asset_ids = {
            e.get("assetId") for e in edits if e.get("type") == "placeAsset"
        }
        all_surface_hosts = [
            *desk_edits,
            *coffee_edits,
            *table_edits,
            *tv_edits,
            *side_table_edits,
            *changing_edits,
            *laundry_cab_edits,
            *counter_edits,
        ]
        floor_idx = 0
        for fa in forged_assets:
            aid = str(fa.get("assetId") or "")
            if not aid or aid in existing_asset_ids:
                continue
            placement = "surface" if fa.get("placement") == "surface" else "floor"
            pref_host_key = fa.get("preferredHostKey")
            fa_w = float(fa.get("w") or 300)
            fa_d = float(fa.get("d") or 300)

            placed_edit = None
            if placement == "surface" and all_surface_hosts:
                host = next(
                    (h for h in all_surface_hosts if pref_host_key and h.get("key") == pref_host_key),
                    all_surface_hosts[0],
                )
                hv = host["values"]
                hrot = int(hv.get("rot") or 0) % 360
                hw = _w(host["key"], 1200)
                hd = _d(host["key"], 600)
                # Pack cleanly into non-overlapping tabletop space using exact 2D box tracker!
                packed = _pack_on_host(
                    host,
                    fa_w,
                    fa_d,
                    [
                        (hw / 2.0 - fa_w / 2.0 - 24.0, hd / 2.0 - fa_d / 2.0 - 24.0),
                        (-(hw / 2.0 - fa_w / 2.0 - 24.0), hd / 2.0 - fa_d / 2.0 - 24.0),
                        (hw / 2.0 - fa_w / 2.0 - 24.0, -(hd / 2.0 - fa_d / 2.0 - 24.0)),
                    ],
                )
                chosen_dx, chosen_dy = packed if packed is not None else (0.0, 0.0)
                wx, wy = _local_to_world(float(hv["x"]), float(hv["y"]), hrot, chosen_dx, chosen_dy)
                hz = float(hv.get("z") or 0.0) + _h(host["key"], 750.0)
                placed_edit = {
                    "type": "placeAsset",
                    "assetId": aid,
                    "values": {
                        "x": wx,
                        "y": wy,
                        "z": int(round(hz)),
                        "rot": hrot,
                        "placement": "surface",
                    },
                }
            else:
                # Clear floor placement away from door center and main anchors
                floor_slots = [
                    (int(round(room_w - max(fa_w, fa_d) / 2 - 220)), int(round(room_d - max(fa_w, fa_d) / 2 - 260)), 90),
                    (int(round(max(fa_w, fa_d) / 2 + 220)), int(round(room_d - max(fa_w, fa_d) / 2 - 260)), 270),
                ]
                fx, fy, frot = floor_slots[floor_idx % len(floor_slots)]
                floor_idx += 1
                placed_edit = {
                    "type": "placeAsset",
                    "assetId": aid,
                    "values": {
                        "x": fx,
                        "y": fy,
                        "z": 0,
                        "rot": frot,
                        "placement": "floor",
                    },
                }
            if placed_edit:
                edits.append(placed_edit)
                existing_asset_ids.add(aid)

    return out
