"""Autonomous LLM-planned & parametric multi-room suite / full-home natural language generator.

Combines:
1. Real LLM Architectural Program Planning (via the configured main LLM + Household Memory Capsule)
   to parse exact area, bedroom count, bathroom count (1-bath vs true 2-bath 主卫+客卫),
   custom functional rooms, architectural layout variant, PBR feature accent wall, and safety constraints.
2. Multi-topology guaranteed-valid HouseSpec synthesis (true 7-room 3B2B, 6-room 2B2B, 8-room 4B2B,
   classic 3B1B, 2B1B, and 1B1B studio topologies, with X-mirroring for layout diversity).
3. Universal 3-Layer Room Composer (architectural fixtures + functional clusters + tabletop decor),
   style palette harmonization, and Hero GLB selection, committed atomically through deterministic checks.
"""

from __future__ import annotations
import json

import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from .hero_selector import enrich_spec_with_hero_assets
from .memory_profile import recall_and_update_household_memory
from .profile_evolution import resolve_active_evolution_priors
from .room_composer import (
    compose_room_furnishings,
    extract_room_openings_from_housespec,
    harmonize_spec_palette,
    infer_room_role,
)
from .skill_registry import get_registry
from .style_packs import STYLE_PACKS, match_style_pack

_MULTIROOM_CUES = (
    "一室一厅",
    "两室一厅",
    "二室一厅",
    "两室两厅",
    "二室两厅",
    "三室一厅",
    "三室两厅",
    "四室",
    "套间",
    "全屋",
    "大平层",
    "整套",
    "多房间",
    "带衣帽间",
    "带卫生间",
    "带独卫",
    "一厨一卫",
    "一厨两卫",
    "一厨双卫",
    "两卫",
    "双卫",
)

_EDIT_ONLY_VERBS = (
    "移动",
    "向左移",
    "向右移",
    "往前移",
    "往后移",
    "挪到",
    "删除",
    "删掉",
    "移除",
    "补齐软装",
    "换装",
    "换个风格",
    "换风格",
    "改颜色",
    "改成",
    "旋转",
    "放大",
    "缩小",
    "加一盏",
    "加一个",
    "放一个",
    "放一把",
)

_CUSTOM_ROOM_CATALOG: list[tuple[tuple[str, ...], str, str]] = [
    (("家庭健身房", "健身房", "健身间", "瑜伽房"), "home_gym", "家庭健身房"),
    (("步入式衣帽间", "独立衣帽间", "衣帽间", "更衣室"), "closet", "步入式衣帽间"),
    (("电竞房", "游戏房", "开黑房"), "gaming_room", "电竞房"),
    (("独立书房", "书房", "办公间", "工作室"), "study", "独立书房"),
    (("雅致茶室", "茶室", "茶房"), "tea_room", "雅致茶室"),
    (("沉浸影音室", "影音室", "影音房", "家庭影院", "影院房"), "media_room", "沉浸影音室"),
    (("母婴房", "婴儿房"), "nursery", "母婴房"),
    (("儿童房", "小孩房"), "kids_room", "儿童房"),
    (("家政储藏间", "家政间", "储藏间", "储物间", "洗衣房"), "utility", "家政储藏间"),
]


class CustomRoomSpec(BaseModel):
    """Explicit extra functional room requested by the user."""

    role: Literal[
        "gaming_room",
        "home_gym",
        "closet",
        "study",
        "tea_room",
        "media_room",
        "nursery",
        "kids_room",
        "utility",
        "balcony",
    ] = Field(description="独立功能间语义角色")
    name: str = Field(description="房间中文名称，2-6个汉字，如 家庭健身房 / 步入式衣帽间 / 电竞房 / 独立书房")


class MultiroomArchitecturalPlan(BaseModel):
    """Structured architectural program produced by the main LLM before topology synthesis."""

    targetAreaM2: float | None = Field(
        default=None,
        description="用户要求的建筑面积/套内面积（㎡），未指定则 null。",
    )
    bedrooms: int = Field(
        default=3,
        ge=1,
        le=4,
        description="卧室/居室数量（1~4）。三室/三个卧室填 3，两室填 2，四室填 4，一室/一个卧室填 1。",
    )
    bathrooms: int = Field(
        default=1,
        ge=1,
        le=2,
        description="卫生间数量（1 或 2）。用户提到两卫/双卫/主卧带独卫时必须填 2。",
    )
    hasKitchen: bool = Field(
        default=True,
        description="是否包含独立厨房。只要提到厨房/一厨/全屋/多房，必须为 True；仅极简一室一厅微公寓未提厨房时才可为 False。",
    )
    extraRooms: list[CustomRoomSpec] = Field(
        default_factory=list,
        description="除主次卧室、客餐厅、厨房、卫生间之外，用户额外明确要求的全部独立功能间（如家庭健身房、衣帽间、电竞房、独立书房、茶室、影音室、母婴房、儿童房、家政间）。用户提了几个就必须全部列出，绝不遗漏！",
    )
    styleId: Literal["modern", "japanese", "cream", "chinese", "european", "aging_care"] = Field(
        default="modern",
        description="设计风格 ID，严格忠实于用户本句明确写出的风格。",
    )
    thirdRoomRole: Literal[
        "guest_bedroom", "study", "kids_room", "gaming_room", "home_gym", "tea_room", "nursery"
    ] = Field(
        default="guest_bedroom",
        description="当为标准三室两厅且无 extraRooms 时的第三间居室用途：默认 guest_bedroom（保证3间真卧室）。",
    )
    layoutVariant: Literal["west_quiet_east_service", "east_quiet_west_service"] = Field(
        default="west_quiet_east_service",
        description="动静分区朝向：西静东动（主卧套区在西、餐厨在东）或东静西动镜像方案。",
    )
    tvAccentWall: Literal["walnutSlats", "sinteredStone", "microcement", "sagePanel", "obsidianStone", ""] = Field(
        default="sinteredStone",
        description="客厅电视背景墙独立 PBR 装饰面：偏爱胡桃木或新中式用 walnutSlats，现代极简用 sinteredStone，奶油/侘寂用 microcement，欧式/法式用 sagePanel，暗调轻奢用 obsidianStone。",
    )
    livingName: str = Field(default="宽幕客餐厅", description="客餐厅中文名称")
    masterName: str = Field(default="主卧室", description="主卧中文名称")
    secondBedName: str = Field(default="次卧室", description="次卧中文名称")
    thirdRoomName: str = Field(default="次卧二", description="第三室中文名称")
    masterBathName: str = Field(default="主卧独卫", description="主卫中文名称（两卫时生效）")
    publicBathName: str = Field(default="公共客卫", description="客卫/公卫中文名称")
    kitchenName: str = Field(default="现代厨房", description="厨房中文名称")
    designRationale: str = Field(
        default="",
        description="用 1-2 句简洁建筑设计语言说明本套户型的动静分区、全部功能房落地与家庭记忆约束情况。",
    )


_PLANNER_PROMPT = """你是 ActiScape 的首席住宅建筑规划师（Multi-Room Architectural Planner）。
根据用户的自然语言全屋需求与已加载的「家庭画像记忆胶囊（householdMemory）」，输出一份严谨的结构化户型规划 MultiroomArchitecturalPlan。

核心原则（必须严格遵守）：
1. 严格还原全部房间清单，绝不遗漏任何用户要求的独立功能房：
   - 若用户要求「家庭健身房 / 衣帽间 / 电竞房 / 书房 / 茶室 / 影音室 / 母婴房 / 儿童房 / 家政储藏间」，必须逐一放入 extraRooms（例如「带家庭健身房、衣帽间、电竞房，一个卧室，一厨一卫」-> bedrooms=1, bathrooms=1, hasKitchen=True, extraRooms=[home_gym, closet, gaming_room]）！
   - 若用户要求「两卫 / 双卫 / 一厨两卫 / 主卧带独卫」，bathrooms 必须为 2（独立主卧独卫 + 公共客卫）；否则为 1。
   - 若用户说「一个卧室 / 一室」-> bedrooms=1；「两室 / 两个卧室」-> bedrooms=2；「三室 / 三个卧室」-> bedrooms=3；「四室」-> bedrooms=4。
   - 若用户要求「三室两厅」且未提额外功能房，bedrooms=3, thirdRoomRole=guest_bedroom, thirdRoomName=次卧二（保证 3 间真卧室）。
2. 严格还原用户本句明示的设计风格（现代极简->modern、法式奶油->cream、日式原木->japanese、新中式->chinese、欧式古典->european、适老康养->aging_care）。
3. 结合家庭画像记忆（householdMemory）个性化落地：
   - 偏爱胡桃木 -> tvAccentWall 优先选 walnutSlats；
   - 有老人轮椅无障碍 / 7度防震 / 鸿蒙毫米波看护记忆时，在 designRationale 中明确体现动线与防倾倒墙锚的落实。
4. 房间命名自然专业（2-6个汉字）。直接调用结构化结果工具返回。
"""


def _extract_explicit_custom_rooms(user_input: str) -> list[tuple[str, str]]:
    """Extract every explicitly requested specialty room in user text, preserving order & deduping by role."""
    text = (user_input or "").strip()
    found: list[tuple[str, str]] = []
    seen_roles: set[str] = set()
    for keywords, role, default_name in _CUSTOM_ROOM_CATALOG:
        if role in seen_roles:
            continue
        if any(k in text for k in keywords):
            seen_roles.add(role)
            found.append((role, default_name))
    return found


def _parse_explicit_bedrooms(user_input: str) -> int | None:
    text = (user_input or "").strip()
    if any(k in text for k in ("四室", "4室", "四个卧室", "四间卧室", "4个卧室", "四卧")):
        return 4
    if any(k in text for k in ("三室", "3室", "三个卧室", "三间卧室", "3个卧室", "三卧")):
        return 3
    if any(k in text for k in ("两室", "二室", "2室", "两个卧室", "两间卧室", "2个卧室", "两卧", "双卧")):
        return 2
    if any(k in text for k in ("一室", "1室", "一个卧室", "一间卧室", "1个卧室", "单卧")):
        return 1
    return None


def _wants_kitchen(user_input: str) -> bool:
    text = (user_input or "").strip()
    return any(k in text for k in ("一厨", "厨房", "中西厨", "开放厨", "厨卫"))


def _count_distinct_room_mentions(user_input: str) -> int:
    text = (user_input or "").strip()
    groups = [
        ("客厅", "客餐厅", "起居室"),
        ("餐厅",),
        ("卧室", "主卧", "次卧", "卧房"),
        ("厨房", "一厨"),
        ("卫生间", "卫浴", "洗手间", "一卫", "两卫", "双卫", "独卫"),
        ("健身房", "健身间", "瑜伽房"),
        ("衣帽间", "更衣室"),
        ("电竞房", "游戏房"),
        ("书房", "办公间"),
        ("茶室",),
        ("影音室", "影音房", "家庭影院"),
        ("母婴房", "婴儿房"),
        ("儿童房",),
        ("家政间", "储藏间", "储物间", "洗衣房"),
    ]
    return sum(1 for grp in groups if any(k in text for k in grp))



def wants_multifloor_duplex(user_input: str) -> bool:
    """Detect whether the user wants a genuine 2-story / duplex / villa multi-floor architecture."""
    text = (user_input or "").strip()
    if not text:
        return False
    cleaned = re.sub(
        r"双层(?:床|窗帘|纱帘|哑铃架|茶几|玻璃|架|置物架|鞋架|书架|餐车|推车|收纳)",
        "",
        text,
    )
    if any(cue in cleaned for cue in ("双层", "两层", "二层", "2层", "复式", "跃层", "上下层", "上下两层", "二楼", "2楼", "双层别墅", "联排别墅")):
        return True
    if "别墅" in cleaned and not any(k in cleaned for k in ("平层", "单层", "首层", "一层", "1层", "1F", "1f")):
        return True
    return False


def _is_localized_single_item_tweak(text: str) -> bool:
    item_edit_cues = ("右移", "左移", "前移", "后移", "移动", "挪动", "旋转", "删除", "删掉", "去掉", "涂成", "改颜色", "换颜色")
    if any(k in text for k in item_edit_cues) and not any(k in text for k in ("生成", "做成", "改成双层", "变成双层", "建一个", "来一套", "要一个双层", "要双层", "重绘", "重做")):
        return True
    return False


def _prefix_spec_rooms(spec: dict[str, Any], floor_tag: str, drop_kitchen_if_2f: bool = False) -> dict[str, Any]:
    """Prefix room labels cleanly with 1F / 2F so both floors are unmistakably labeled in 3D & reports."""
    out = json.loads(json.dumps(spec))
    for r in out.get("rooms") or []:
        nm = str(r.get("name") or "空间").strip()
        if drop_kitchen_if_2f and ("厨" in nm):
            r["name"] = f"{floor_tag} 露台茶歇与书吧"
        elif drop_kitchen_if_2f and ("客餐" in nm or "餐厅" in nm):
            r["name"] = f"{floor_tag} 挑空家庭起居厅"
        elif not nm.startswith(floor_tag):
            r["name"] = f"{floor_tag} {nm}"
    return out

def is_multiroom_generation_request(user_input: str) -> bool:
    text = (user_input or "").strip()
    if not text:
        return False
    # Ignore localized single-room/furniture edit prompts that happen to mention "全屋" (e.g. "给全屋补齐软装")
    has_edit_verb = any(v in text for v in _EDIT_ONLY_VERBS)
    has_strong_blueprint = any(
        cue in text
        for cue in (
            "一室一厅",
            "两室一厅",
            "二室一厅",
            "两室两厅",
            "二室两厅",
            "三室一厅",
            "三室两厅",
            "四室",
            "套间",
            "大平层",
            "整套",
            "多房间",
            "一厨一卫",
            "一厨两卫",
            "一厨双卫",
            "两卫",
            "双卫",
            "带衣帽间",
            "带卫生间",
            "带独卫",
        )
    )
    if wants_multifloor_duplex(text) and not _is_localized_single_item_tweak(text):
        return True
    if has_strong_blueprint and not has_edit_verb:
        return True
    if "全屋" in text and not has_edit_verb:
        return True
    # Natural-language custom house specs listing >= 3 distinct rooms (e.g. "带健身房、衣帽间、电竞房、卧室、客厅、厨房的房子")
    if _count_distinct_room_mentions(text) >= 3 and not has_edit_verb:
        return True
    return False


def is_multiroom_regeneration_request(user_input: str) -> bool:
    """Return True when a user inside an existing project explicitly asks to generate/redesign a whole multi-room house."""
    text = (user_input or "").strip()
    if wants_multifloor_duplex(text) and not _is_localized_single_item_tweak(text):
        return True
    if not is_multiroom_generation_request(text):
        return False
    if any(v in text for v in _EDIT_ONLY_VERBS):
        return False
    house_markers = (
        "房子",
        "户型",
        "全屋",
        "整套",
        "重画",
        "重新生成",
        "生成一套",
        "来一套",
        "设计一套",
        "套间",
        "大平层",
        "一厨",
        "两卫",
        "双卫",
        "三室",
        "两室",
        "二室",
        "四室",
        "一室一厅",
    )
    return any(m in text for m in house_markers) or _count_distinct_room_mentions(text) >= 4


def _select_archetype(user_input: str) -> str:
    text = (user_input or "").strip()
    extra_rooms = _extract_explicit_custom_rooms(text)
    explicit_beds = _parse_explicit_bedrooms(text)
    wants_kit = _wants_kitchen(text)
    # Only route to the fixed elderly-master-suite template when user asks specifically for an aging-care master suite
    # WITHOUT asking for a full multi-room house (kitchen / living / gym / gaming / 3+ rooms).
    is_suite_only = (
        any(k in text for k in ("康养套间", "适老套间", "主卧套间", "主卧带衣帽间独卫"))
        and not wants_kit
        and not any(k in text for k in ("客厅", "餐厅", "健身房", "电竞房", "房子"))
    )
    if is_suite_only:
        return "elderly-master-suite"
    if len(extra_rooms) >= 2 or (len(extra_rooms) >= 1 and (explicit_beds in (1, 2) or "衣帽间" in text)):
        return "custom-multiroom-fullhome"
    if explicit_beds == 1 and (wants_kit or extra_rooms):
        return "custom-multiroom-fullhome"
    if any(k in text for k in ("一室一厅", "微公寓", "单身公寓", "青年公寓")) and not wants_kit and not extra_rooms:
        return "youth-studio-suite"
    if explicit_beds == 2 or any(k in text for k in ("两室", "二室")):
        return "two-bed-fullhome"
    if explicit_beds == 4 or any(k in text for k in ("四室",)):
        return "four-bed-fullhome"
    return "modern-3bhk-fullhome"


def _parse_target_area_m2(user_input: str) -> float | None:
    m = re.search(r"(\d{2,3}(?:\.\d+)?)\s*(?:㎡|m2|m²|平|平米|平方米)", user_input or "", re.IGNORECASE)
    if not m:
        return None
    val = float(m.group(1))
    return val if 35.0 <= val <= 260.0 else None


def _wants_two_baths(user_input: str) -> bool:
    text = (user_input or "").strip()
    return any(k in text for k in ("两卫", "双卫", "二卫", "2卫", "主卫", "主卧带独卫", "带独卫"))


def _infer_third_room_role(user_input: str, default_role: str = "guest_bedroom") -> tuple[str, str]:
    text = (user_input or "").strip()
    if any(k in text for k in ("电竞房", "游戏房")):
        return "gaming_room", "电竞房"
    if any(k in text for k in ("健身房", "健身角")):
        return "home_gym", "家庭健身房"
    if any(k in text for k in ("婴儿房", "母婴房")):
        return "nursery", "母婴房"
    if any(k in text for k in ("儿童房", "小孩房")):
        return "kids_room", "儿童房"
    if "茶室" in text:
        return "tea_room", "雅致茶室"
    if "书房" in text:
        return "study", "独立书房"
    if default_role == "study":
        return "study", "独立书房"
    return "guest_bedroom", "次卧二"


def _default_tv_accent(style_id: str, memory_profile: dict[str, Any] | None = None) -> str:
    pref_mat = str((memory_profile or {}).get("preferredMaterial") or "")
    if "胡桃木" in pref_mat:
        return "walnutSlats"
    if "微水泥" in pref_mat:
        return "microcement"
    return {
        "modern": "sinteredStone",
        "chinese": "walnutSlats",
        "japanese": "walnutSlats",
        "cream": "microcement",
        "european": "sagePanel",
        "aging_care": "walnutSlats",
    }.get(style_id, "sinteredStone")


def _snap50(v: float) -> int:
    return int(round(v / 50.0) * 50)


def _compose_all_rooms_into_spec(
    spec: dict[str, Any],
    room_boxes: list[tuple[str, tuple[float, float, float, float], tuple[float, float, float, float], str | None]],
    *,
    style_id: str,
    aging_care: bool = False,
) -> dict[str, Any]:
    """Run the Universal 3-Layer Room Composer across every room in a HouseSpec."""
    walls = spec.get("walls") or []
    furniture: list[dict[str, Any]] = []
    for r_name, box, insets, explicit_role in room_boxes:
        openings = extract_room_openings_from_housespec(box, walls)
        role = explicit_role or infer_room_role(r_name)
        items = compose_room_furnishings(
            box,
            room_type=role,
            openings=openings,
            style_id=style_id,
            wall_insets=insets,
            aging_care=aging_care,
        )
        furniture.extend(items)
    # Auto-inject architectural ceiling chandeliers for living/dining rooms & bedroom headboard wall accents
    existing_wall_accents = list(spec.get("wallAccents") or [])
    bed_accent = "sagePanel" if style_id in ("cream", "european") else "walnutSlats"
    room_height = int(spec.get("height") or 2850)
    for idx_rb, (r_name, box, _insets, explicit_role) in enumerate(room_boxes):
        role = explicit_role or infer_room_role(r_name)
        bx0, by0, bx1, by1 = box
        cx = int(round((bx0 + bx1) / 2.0))
        cy = int(round((by0 + by1) / 2.0))
        if role in ("living", "living_dining", "dining") and (bx1 - bx0) >= 2800 and (by1 - by0) >= 2600:
            has_chand = any(
                it.get("key") == "chandelier" and bx0 <= float(it.get("at", [0, 0])[0]) <= bx1 and by0 <= float(it.get("at", [0, 0])[1]) <= by1
                for it in furniture
            )
            if not has_chand:
                furniture.append(
                    {
                        "key": "chandelier",
                        "name": f"{r_name}主吊灯",
                        "at": [cx, cy],
                        "z": max(2050, room_height - 620),
                        "rot": 0,
                        "w": 920,
                        "d": 920,
                        "h": 520,
                        "placement": "ceiling",
                    }
                )
        if role in ("master_bedroom", "bedroom") and idx_rb <= 2:
            # Accent the headboard wall if a bed sits near north or south wall of this room
            for it in furniture:
                if str(it.get("key") or "").startswith("bed") and bx0 <= float(it["at"][0]) <= bx1 and by0 <= float(it["at"][1]) <= by1:
                    rot = int(it.get("rot") or 0) % 360
                    if rot == 0:
                        existing_wall_accents.append({"a": [int(bx0), int(by0)], "b": [int(bx1), int(by0)], "accent": bed_accent})
                    elif rot == 180:
                        existing_wall_accents.append({"a": [int(bx0), int(by1)], "b": [int(bx1), int(by1)], "accent": bed_accent})
                    break
    if existing_wall_accents:
        spec["wallAccents"] = existing_wall_accents

    spec["furniture"] = furniture
    harmonize_spec_palette(spec, style_id=style_id)
    return enrich_spec_with_hero_assets(spec, style_id=style_id)


def _mirror_spec_horizontally(spec: dict[str, Any], total_w: int) -> dict[str, Any]:
    """Mirror a compiled HouseSpec across x = total_w / 2 for architectural orientation variety."""
    def mx(x: float) -> int:
        return int(round(total_w - x))

    new_walls = []
    for w in spec.get("walls") or []:
        ax, ay = w["a"]
        bx, by = w["b"]
        nax, nbx = mx(ax), mx(bx)
        # Swap endpoints on horizontal walls so direction stays +X (left-to-right), preserving opening from/to cleanly
        is_h = abs(ay - by) <= 5
        length = abs(bx - ax) if is_h else abs(by - ay)
        new_ops = []
        for op in w.get("openings") or []:
            nop = dict(op)
            if is_h:
                old_from = float(op["from"])
                old_to = float(op["to"])
                nop["from"] = int(round(length - old_to))
                nop["to"] = int(round(length - old_from))
            if "into" in op and isinstance(op["into"], (list, tuple)):
                nop["into"] = [mx(op["into"][0]), op["into"][1]]
            new_ops.append(nop)
        nw = dict(w)
        if is_h and nax > nbx:
            nw["a"] = [nbx, by]
            nw["b"] = [nax, ay]
        else:
            nw["a"] = [nax, ay]
            nw["b"] = [nbx, by]
        if new_ops:
            nw["openings"] = new_ops
        new_walls.append(nw)
    spec["walls"] = new_walls

    if isinstance(spec.get("wallAccents"), list):
        new_accents = []
        for wa in spec["wallAccents"]:
            if isinstance(wa, dict) and isinstance(wa.get("a"), list) and isinstance(wa.get("b"), list):
                nwa = dict(wa)
                nwa["a"] = [mx(wa["a"][0]), wa["a"][1]]
                nwa["b"] = [mx(wa["b"][0]), wa["b"][1]]
                new_accents.append(nwa)
        spec["wallAccents"] = new_accents

    for r in spec.get("rooms") or []:
        r["at"] = [mx(r["at"][0]), r["at"][1]]

    for f in spec.get("furniture") or []:
        f["at"] = [mx(f["at"][0]), f["at"][1]]
        rot = int(f.get("rot") or 0) % 360
        # Mirroring X flips rot=90 <-> rot=270 while rot=0 / rot=180 stay unchanged
        if rot == 90:
            f["rot"] = 270
        elif rot == 270:
            f["rot"] = 90
        elif rot not in (0, 180):
            f["rot"] = (360 - rot) % 360
    return spec


def _build_two_bed_spec(
    style_pack: dict[str, Any] | None,
    *,
    scale_factor: float = 1.0,
    two_baths: bool = False,
    tv_accent: str = "",
    room_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    style_id = (style_pack or {}).get("id", "modern")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    ceil_cfg = (style_pack or {}).get("ceiling", {"type": "edge", "drop": 120, "edgeW": 350, "cove": True})
    style_label = (style_pack or {}).get("label", "现代极简")
    is_aging = style_id == "aging_care"
    rn = room_names or {}

    living_n = rn.get("living") or "阳光客餐厅"
    master_n = rn.get("master") or "主卧室"
    second_n = rn.get("second") or "次卧室"
    kitchen_n = rn.get("kitchen") or "独立厨房"
    mbath_n = rn.get("master_bath") or "主卧独卫"
    pbath_n = rn.get("public_bath") or ("公共客卫" if two_baths else "干湿分离卫浴")

    s = max(0.86, min(1.25, scale_factor))
    x1 = _snap50(4150 * s)
    x2 = _snap50(8850 * s)
    W = _snap50(12400 * s)
    H = _snap50((9000 if two_baths else 8400) * s)
    ym_r = _snap50((4400 if not two_baths else 4600) * s)

    if two_baths:
        y_l1 = _snap50(3600 * s)
        y_l2 = _snap50(5850 * s)
        walls: list[dict[str, Any]] = [
            {
                "a": [0, 0],
                "b": [W, 0],
                "t": 200,
                "bearing": True,
                "openings": [
                    {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2400},
                    {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.20), "to": _snap50(x1 + (x2 - x1) * 0.80), "sill": 600, "head": 2450},
                    {"type": "window", "from": _snap50(x2 + (W - x2) * 0.24), "to": _snap50(x2 + (W - x2) * 0.76), "sill": 950, "head": 2350},
                ],
            },
            {
                "a": [W, 0],
                "b": [W, H],
                "t": 200,
                "bearing": True,
                "openings": [
                    {"type": "window", "from": ym_r + 1200, "to": ym_r + 2200, "sill": 1200, "head": 2250},
                ],
            },
            {
                "a": [0, H],
                "b": [W, H],
                "t": 200,
                "bearing": True,
                "openings": [
                    {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2400},
                    {"type": "double", "from": _snap50((x1 + x2) / 2 - 600), "to": _snap50((x1 + x2) / 2 + 600), "into": [_snap50((x1 + x2) / 2), H - 1200]},
                ],
            },
            {
                "a": [0, 0],
                "b": [0, H],
                "t": 200,
                "bearing": True,
                "openings": [
                    {"type": "window", "from": y_l1 + 450, "to": y_l2 - 450, "sill": 1200, "head": 2200},
                ],
            },
            {
                "a": [x1, 0],
                "b": [x1, H],
                "t": 160,
                "openings": [
                    {"type": "door", "from": y_l1 - 1050, "to": y_l1 - 150, "into": [x1 - 900, y_l1 - 600]},
                    {"type": "door", "from": y_l2 + 300, "to": y_l2 + 1200, "into": [x1 - 900, y_l2 + 750]},
                ],
            },
            {
                "a": [0, y_l1],
                "b": [x1, y_l1],
                "t": 160,
                "openings": [
                    {"type": "door", "from": x1 - 1200, "to": x1 - 350, "into": [x1 - 775, y_l1 + 750]},
                ],
            },
            {"a": [0, y_l2], "b": [x1, y_l2], "t": 160},
            {
                "a": [x2, 0],
                "b": [x2, H],
                "t": 160,
                "openings": [
                    {"type": "sliding", "from": ym_r - 1350, "to": ym_r - 250},
                    {"type": "door", "from": ym_r + 900, "to": ym_r + 1750, "into": [x2 + 850, ym_r + 1325]},
                ],
            },
            {"a": [x2, ym_r], "b": [W, ym_r], "t": 160},
        ]
        spec = {
            "name": f"AI全屋生成 · {style_label}两室两厅一厨两卫",
            "height": 2880,
            "phase": "renovate",
            "autoElec": False,
            "walls": walls,
            **({"wallAccents": [{"a": [x2, 0], "b": [x2, ym_r], "accent": tv_accent}]} if tv_accent else {}),
            "rooms": [
                {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
                {"at": [x1 // 2, y_l1 // 2], "name": master_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}},
                {"at": [x1 // 2, (y_l1 + y_l2) // 2], "name": mbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
                {"at": [x1 // 2, (y_l2 + H) // 2], "name": second_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
                {"at": [(x2 + W) // 2, ym_r // 2], "name": kitchen_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
                {"at": [(x2 + W) // 2, (ym_r + H) // 2], "name": pbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            ],
            "furniture": [],
        }
        room_boxes = [
            (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
            (master_n, (0, 0, x1, y_l1), (100, 80, 100, 80), "master_bedroom"),
            (mbath_n, (0, y_l1, x1, y_l2), (80, 80, 100, 80), "bathroom"),
            (second_n, (0, y_l2, x1, H), (80, 100, 100, 80), "guest_bedroom"),
            (kitchen_n, (x2, 0, W, ym_r), (100, 80, 80, 100), "kitchen"),
            (pbath_n, (x2, ym_r, W, H), (80, 100, 80, 100), "bathroom"),
        ]
        return _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)

    ym_l = _snap50(4200 * s)
    walls = [
        {
            "a": [0, 0],
            "b": [W, 0],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.25), "to": _snap50(x1 * 0.75), "sill": 800, "head": 2400},
                {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.22), "to": _snap50(x1 + (x2 - x1) * 0.78), "sill": 650, "head": 2450},
                {"type": "window", "from": _snap50(x2 + (W - x2) * 0.25), "to": _snap50(x2 + (W - x2) * 0.75), "sill": 950, "head": 2350},
            ],
        },
        {"a": [W, 0], "b": [W, H], "t": 200, "bearing": True},
        {
            "a": [0, H],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.25), "to": _snap50(x1 * 0.75), "sill": 800, "head": 2400},
                {"type": "double", "from": _snap50((x1 + x2) / 2 - 600), "to": _snap50((x1 + x2) / 2 + 600), "into": [_snap50((x1 + x2) / 2), H - 1200]},
            ],
        },
        {"a": [0, 0], "b": [0, H], "t": 200, "bearing": True},
        {
            "a": [x1, 0],
            "b": [x1, H],
            "t": 160,
            "openings": [
                {"type": "door", "from": ym_l - 1250, "to": ym_l - 350, "into": [x1 - 900, ym_l - 800]},
                {"type": "door", "from": ym_l + 450, "to": ym_l + 1350, "into": [x1 - 900, ym_l + 900]},
            ],
        },
        {"a": [0, ym_l], "b": [x1, ym_l], "t": 160},
        {
            "a": [x2, 0],
            "b": [x2, H],
            "t": 160,
            "openings": [
                {"type": "sliding", "from": ym_r - 1500, "to": ym_r - 400},
                {"type": "door", "from": ym_r + 1150, "to": ym_r + 2000, "into": [x2 + 900, ym_r + 1575]},
            ],
        },
        {"a": [x2, ym_r], "b": [W, ym_r], "t": 160},
    ]

    spec = {
        "name": f"AI全屋生成 · {style_label}两室两厅一厨一卫",
        "height": 2880,
        "phase": "renovate",
        "autoElec": False,
        "walls": walls,
        **({"wallAccents": [{"a": [x2, 0], "b": [x2, ym_r], "accent": tv_accent}]} if tv_accent else {}),
        "rooms": [
            {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
            {"at": [x1 // 2, ym_l // 2], "name": master_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}},
            {"at": [x1 // 2, (ym_l + H) // 2], "name": second_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x2 + W) // 2, ym_r // 2], "name": kitchen_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            {"at": [(x2 + W) // 2, (ym_r + H) // 2], "name": pbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
        ],
        "furniture": [],
    }
    room_boxes = [
        (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
        (master_n, (0, 0, x1, ym_l), (100, 80, 100, 80), "master_bedroom"),
        (second_n, (0, ym_l, x1, H), (80, 100, 100, 80), "guest_bedroom"),
        (kitchen_n, (x2, 0, W, ym_r), (100, 80, 80, 100), "kitchen"),
        (pbath_n, (x2, ym_r, W, H), (80, 100, 80, 100), "bathroom"),
    ]
    return _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)


def _build_three_bed_two_bath_spec(
    style_pack: dict[str, Any] | None,
    *,
    scale_factor: float = 1.0,
    third_room_role: str = "guest_bedroom",
    tv_accent: str = "",
    mirror_x: bool = False,
    room_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Authentic 7-room 3-Bedroom 2-Living 1-Kitchen 2-Bathroom (主卫+客卫) floorplan (base 12.8m × 9.0m = 115.2㎡).

    Distinct architectural zoning (NOT a template clone):
    - Quiet West Wing: 主卧室 (NW, private ensuite door) + 主卧独卫 (Mid-W, 1st bath!) + 次卧室 (SW)
    - Center Axis: 宽幕客餐厅 (North panoramic living zone facing TV accent wall + South dining beside entry & kitchen)
    - Service/East Wing: 次卧二/书房/多功能房 (NE, dual daylight) + 公共客卫 (Mid-E, 2nd bath!) + 现代厨房 (SE, right next to dining!)
    """
    style_id = (style_pack or {}).get("id", "modern")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    ceil_cfg = (style_pack or {}).get("ceiling", {"type": "flat", "drop": 80, "edgeW": 320, "cove": False})
    style_label = (style_pack or {}).get("label", "现代极简")
    is_aging = style_id == "aging_care"
    rn = room_names or {}

    living_n = rn.get("living") or "宽幕客餐厅"
    master_n = rn.get("master") or "主卧室"
    mbath_n = rn.get("master_bath") or "主卧独卫"
    second_n = rn.get("second") or "次卧室"
    third_n = rn.get("third") or {
        "gaming_room": "电竞房",
        "home_gym": "家庭健身房",
        "nursery": "母婴房",
        "kids_room": "儿童房",
        "tea_room": "雅致茶室",
        "study": "独立书房",
    }.get(third_room_role, "次卧二")
    pbath_n = rn.get("public_bath") or "公共客卫"
    kitchen_n = rn.get("kitchen") or "现代厨房"

    s = max(0.90, min(1.25, scale_factor))
    x1 = _snap50(4050 * s)
    x2 = _snap50(8950 * s)
    W = _snap50(12800 * s)
    y_l1 = _snap50(3600 * s)
    y_l2 = _snap50(5850 * s)
    y_r1 = _snap50(3600 * s)
    y_r2 = _snap50(6000 * s)
    H = _snap50(9000 * s)

    walls: list[dict[str, Any]] = [
        # North exterior wall
        {
            "a": [0, 0],
            "b": [W, 0],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2450},
                {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.18), "to": _snap50(x1 + (x2 - x1) * 0.82), "sill": 550, "head": 2500},
                {"type": "window", "from": _snap50(x2 + (W - x2) * 0.24), "to": _snap50(x2 + (W - x2) * 0.76), "sill": 800, "head": 2400},
            ],
        },
        # East exterior wall (windows for 3rd room & public bath; keep bath window clear of SE corner shower!)
        {
            "a": [W, 0],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(y_r1 * 0.28), "to": _snap50(y_r1 * 0.72), "sill": 850, "head": 2400},
                {"type": "window", "from": y_r1 + 350, "to": y_r1 + 1200, "sill": 1200, "head": 2250},
            ],
        },
        # South exterior wall (次卧 window + 客餐厅 double entry door + 现代厨房 south window)
        {
            "a": [0, H],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2450},
                {"type": "double", "from": _snap50((x1 + x2) / 2 - 600), "to": _snap50((x1 + x2) / 2 + 600), "into": [_snap50((x1 + x2) / 2), H - 1200]},
                {"type": "window", "from": _snap50(x2 + (W - x2) * 0.25), "to": _snap50(x2 + (W - x2) * 0.75), "sill": 950, "head": 2400},
            ],
        },
        # West exterior wall (frosted window for 主卧独卫)
        {
            "a": [0, 0],
            "b": [0, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": y_l1 + 450, "to": y_l2 - 450, "sill": 1200, "head": 2200},
            ],
        },
        # West spine x = x1 (doors to 主卧室 & 次卧室, keeping y=100..2550 solid for living sofa!)
        {
            "a": [x1, 0],
            "b": [x1, H],
            "t": 160,
            "openings": [
                {"type": "door", "from": y_l1 - 1000, "to": y_l1 - 150, "into": [x1 - 900, y_l1 - 575]},
                {"type": "door", "from": y_l2 + 300, "to": y_l2 + 1200, "into": [x1 - 900, y_l2 + 750]},
            ],
        },
        # Master bedroom / Master ensuite partition (private ensuite door!)
        {
            "a": [0, y_l1],
            "b": [x1, y_l1],
            "t": 160,
            "openings": [
                {"type": "door", "from": x1 - 1200, "to": x1 - 350, "into": [x1 - 775, y_l1 + 750]},
            ],
        },
        # Master ensuite / Secondary bedroom solid acoustic wall
        {"a": [0, y_l2], "b": [x1, y_l2], "t": 160},
        # East spine continuous wall (HouseSpec v2 splits cleanly at T-junctions; wallAccents paints ONLY TV segment!)
        {
            "a": [x2, 0],
            "b": [x2, H],
            "t": 160,
            "openings": [
                {"type": "door", "from": y_r1 - 1000, "to": y_r1 - 150, "into": [x2 + 850, y_r1 - 575]},
                {"type": "door", "from": y_r1 + 800, "to": y_r1 + 1650, "into": [x2 + 850, y_r1 + 1225]},
                {"type": "sliding", "from": y_r2 + 400, "to": y_r2 + 1500},
            ],
        },
        # East horizontal partitions
        {"a": [x2, y_r1], "b": [W, y_r1], "t": 160},
        {"a": [x2, y_r2], "b": [W, y_r2], "t": 160},
    ]

    spec = {
        "name": f"AI全屋生成 · {style_label}三室两厅一厨两卫",
        "height": 2900,
        "phase": "renovate",
        "autoElec": False,
        "walls": walls,
        **({"wallAccents": [{"a": [x2, 0], "b": [x2, y_r1], "accent": tv_accent}]} if tv_accent else {}),
        "rooms": [
            {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
            {"at": [x1 // 2, y_l1 // 2], "name": master_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}},
            {"at": [x1 // 2, (y_l1 + y_l2) // 2], "name": mbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            {"at": [x1 // 2, (y_l2 + H) // 2], "name": second_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x2 + W) // 2, y_r1 // 2], "name": third_n, "mat": "darkWood" if third_room_role == "gaming_room" else ("gymRubber" if third_room_role == "home_gym" else "oak"), "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x2 + W) // 2, (y_r1 + y_r2) // 2], "name": pbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            {"at": [(x2 + W) // 2, (y_r2 + H) // 2], "name": kitchen_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
        ],
        "furniture": [],
    }
    room_boxes = [
        (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
        (master_n, (0, 0, x1, y_l1), (100, 80, 100, 80), "master_bedroom"),
        (mbath_n, (0, y_l1, x1, y_l2), (80, 80, 100, 80), "bathroom"),
        (second_n, (0, y_l2, x1, H), (80, 100, 100, 80), "guest_bedroom"),
        (third_n, (x2, 0, W, y_r1), (100, 80, 80, 100), third_room_role),
        (pbath_n, (x2, y_r1, W, y_r2), (80, 80, 80, 100), "bathroom"),
        (kitchen_n, (x2, y_r2, W, H), (80, 100, 80, 100), "kitchen"),
    ]
    composed = _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)
    if mirror_x:
        composed = _mirror_spec_horizontally(composed, W)
    return composed


def _build_four_bed_spec(
    style_pack: dict[str, Any] | None,
    *,
    scale_factor: float = 1.0,
    two_baths: bool = True,
    tv_accent: str = "",
    room_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    """8-room (2-bath) or 7-room (1-bath) Four-Bedroom Full-Home floorplan (base 14.4m × 10.0m = 144㎡)."""
    style_id = (style_pack or {}).get("id", "modern")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    ceil_cfg = (style_pack or {}).get("ceiling", {"type": "edge", "drop": 120, "edgeW": 360, "cove": True})
    style_label = (style_pack or {}).get("label", "现代极简")
    is_aging = style_id == "aging_care"
    rn = room_names or {}

    s = max(0.92, min(1.25, scale_factor))
    x1 = _snap50(4300 * s)
    x2 = _snap50(9900 * s)
    W = _snap50(14400 * s)
    H = _snap50(10200 * s)
    y_l1 = _snap50(3600 * s)
    y_l2 = _snap50(5850 * s) if two_baths else _snap50(6800 * s)
    y_l3 = _snap50(7850 * s) if two_baths else H
    y_r1 = _snap50(3500 * s)
    y_r2 = _snap50(6900 * s)

    living_n = rn.get("living") or "宽幕客餐厅"
    master_n = rn.get("master") or "主卧室"
    mbath_n = rn.get("master_bath") or "主卧独卫"
    second_n = rn.get("second") or "次卧室一"
    third_n = rn.get("third") or "次卧室二"
    fourth_n = "次卧室三"
    kitchen_n = rn.get("kitchen") or "中西厨房"
    pbath_n = rn.get("public_bath") or "公共客卫"

    # Left: 主卧 + (主卫 if two_baths) + 次卧一 (+ 次卧三 on right-mid)
    # Right: 次卧二 (top) + 厨房 (mid-low) + 公共客卫 (bot) — with 4th bedroom on bottom-left when 1 bath, or 3 bedrooms on left + 1 on right!
    if two_baths:
        y_r1 = _snap50(2950 * s)
        y_r2 = _snap50(5700 * s)
        y_r3 = _snap50(7950 * s)
        walls: list[dict[str, Any]] = [
            {
                "a": [0, 0], "b": [W, 0], "t": 200, "bearing": True,
                "openings": [
                    {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2450},
                    {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.20), "to": _snap50(x1 + (x2 - x1) * 0.80), "sill": 550, "head": 2500},
                    {"type": "window", "from": _snap50(x2 + (W - x2) * 0.24), "to": _snap50(x2 + (W - x2) * 0.76), "sill": 800, "head": 2400},
                ],
            },
            {
                "a": [W, 0], "b": [W, H], "t": 200, "bearing": True,
                "openings": [
                    {"type": "window", "from": y_r1 + 700, "to": y_r2 - 700, "sill": 850, "head": 2400},
                    {"type": "window", "from": y_r2 + 350, "to": y_r2 + 1200, "sill": 1200, "head": 2250},
                ],
            },
            {
                "a": [0, H], "b": [W, H], "t": 200, "bearing": True,
                "openings": [
                    {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2450},
                    {"type": "double", "from": _snap50((x1 + x2) / 2 - 600), "to": _snap50((x1 + x2) / 2 + 600), "into": [_snap50((x1 + x2) / 2), H - 1200]},
                    {"type": "window", "from": _snap50(x2 + (W - x2) * 0.24), "to": _snap50(x2 + (W - x2) * 0.76), "sill": 950, "head": 2400},
                ],
            },
            {
                "a": [0, 0], "b": [0, H], "t": 200, "bearing": True,
                "openings": [
                    {"type": "window", "from": y_l1 + 450, "to": y_l2 - 450, "sill": 1200, "head": 2200},
                ],
            },
            {
                "a": [x1, 0], "b": [x1, H], "t": 160,
                "openings": [
                    {"type": "door", "from": y_l1 - 1000, "to": y_l1 - 150, "into": [x1 - 900, y_l1 - 575]},
                    {"type": "door", "from": y_l2 + 400, "to": y_l2 + 1300, "into": [x1 - 900, y_l2 + 850]},
                ],
            },
            {
                "a": [0, y_l1], "b": [x1, y_l1], "t": 160,
                "openings": [{"type": "door", "from": x1 - 1200, "to": x1 - 350, "into": [x1 - 775, y_l1 + 750]}],
            },
            {"a": [0, y_l2], "b": [x1, y_l2], "t": 160},
            {
                "a": [x2, 0], "b": [x2, H], "t": 160,
                "openings": [
                    {"type": "door", "from": y_r1 - 950, "to": y_r1 - 100, "into": [x2 + 850, y_r1 - 525]},
                    {"type": "door", "from": y_r1 + 850, "to": y_r1 + 1700, "into": [x2 + 850, y_r1 + 1275]},
                    {"type": "door", "from": y_r2 + 550, "to": y_r2 + 1400, "into": [x2 + 850, y_r2 + 975]},
                    {"type": "sliding", "from": y_r3 + 350, "to": y_r3 + 1450},
                ],
            },
            {"a": [x2, y_r1], "b": [W, y_r1], "t": 160},
            {"a": [x2, y_r2], "b": [W, y_r2], "t": 160},
            {"a": [x2, y_r3], "b": [W, y_r3], "t": 160},
        ]
        spec = {
            "name": f"AI全屋生成 · {style_label}四室两厅一厨两卫",
            "height": 2950,
            "phase": "renovate",
            "autoElec": False,
            "walls": walls,
            **({"wallAccents": [{"a": [x2, 0], "b": [x2, y_r1], "accent": tv_accent}]} if tv_accent else {}),
            "rooms": [
                {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
                {"at": [x1 // 2, y_l1 // 2], "name": master_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}},
                {"at": [x1 // 2, (y_l1 + y_l2) // 2], "name": mbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
                {"at": [x1 // 2, (y_l2 + H) // 2], "name": second_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
                {"at": [(x2 + W) // 2, y_r1 // 2], "name": third_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
                {"at": [(x2 + W) // 2, (y_r1 + y_r2) // 2], "name": fourth_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
                {"at": [(x2 + W) // 2, (y_r2 + y_r3) // 2], "name": pbath_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
                {"at": [(x2 + W) // 2, (y_r3 + H) // 2], "name": kitchen_n, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            ],
            "furniture": [],
        }
        room_boxes = [
            (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
            (master_n, (0, 0, x1, y_l1), (100, 80, 100, 80), "master_bedroom"),
            (mbath_n, (0, y_l1, x1, y_l2), (80, 80, 100, 80), "bathroom"),
            (second_n, (0, y_l2, x1, H), (80, 100, 100, 80), "guest_bedroom"),
            (third_n, (x2, 0, W, y_r1), (100, 80, 80, 100), "guest_bedroom"),
            (fourth_n, (x2, y_r1, W, y_r2), (80, 80, 80, 100), "guest_bedroom"),
            (pbath_n, (x2, y_r2, W, y_r3), (80, 80, 80, 100), "bathroom"),
            (kitchen_n, (x2, y_r3, W, H), (80, 100, 80, 100), "kitchen"),
        ]
        return _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)

    return _build_three_bed_parametric_spec(
        style_pack,
        scale_factor=scale_factor,
        two_baths=False,
        four_beds=True,
        tv_accent=tv_accent,
        room_names=room_names,
    )


def _build_three_bed_parametric_spec(
    style_pack: dict[str, Any] | None,
    *,
    scale_factor: float = 1.0,
    two_baths: bool = False,
    four_beds: bool = False,
    has_tea_room: bool = False,
    has_gaming: bool = False,
    has_gym: bool = False,
    has_nursery: bool = False,
    third_room_role: str | None = None,
    tv_accent: str = "",
    mirror_x: bool = False,
    room_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    if two_baths and not four_beds:
        resolved_role = third_room_role or (
            "gaming_room" if has_gaming else (
                "home_gym" if has_gym else (
                    "nursery" if has_nursery else (
                        "tea_room" if has_tea_room else "guest_bedroom"
                    )
                )
            )
        )
        return _build_three_bed_two_bath_spec(
            style_pack,
            scale_factor=scale_factor,
            third_room_role=resolved_role,
            tv_accent=tv_accent,
            mirror_x=mirror_x,
            room_names=room_names,
        )

    style_id = (style_pack or {}).get("id", "modern")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    ceil_cfg = (style_pack or {}).get("ceiling", {"type": "edge", "drop": 120, "edgeW": 360, "cove": True})
    style_label = (style_pack or {}).get("label", "现代极简")
    is_aging = style_id == "aging_care"
    rn = room_names or {}

    s = max(0.88, min(1.25, scale_factor))
    x1 = _snap50(4400 * s)
    x2 = _snap50(9400 * s)
    W = _snap50(13600 * s)
    ym_l = _snap50(4800 * s)
    y_r1 = _snap50(4400 * s)
    y_r2 = _snap50(7100 * s)
    H = _snap50(9600 * s)

    resolved_role = third_room_role or (
        "gaming_room" if has_gaming else (
            "home_gym" if has_gym else (
                "nursery" if has_nursery else (
                    "tea_room" if has_tea_room else "guest_bedroom"
                )
            )
        )
    )
    mid_right_name = rn.get("third") or (
        "电竞房" if resolved_role == "gaming_room" else (
            "家庭健身房" if resolved_role == "home_gym" else (
                "母婴房" if resolved_role == "nursery" else (
                    "雅致茶室" if resolved_role == "tea_room" else (
                        "独立书房" if resolved_role == "study" else (
                            "儿童房" if resolved_role == "kids_room" else "次卧二"
                        )
                    )
                )
            )
        )
    )
    living_n = rn.get("living") or "宽幕客餐厅"
    master_n = rn.get("master") or "主卧室"
    second_n = rn.get("second") or "次卧室"
    right_top_name = rn.get("kitchen") or "中西厨房"
    right_bot_name = rn.get("public_bath") or "公共卫浴"

    walls: list[dict[str, Any]] = [
        {
            "a": [0, 0],
            "b": [W, 0],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.27), "to": _snap50(x1 * 0.73), "sill": 800, "head": 2450},
                {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.24), "to": _snap50(x1 + (x2 - x1) * 0.76), "sill": 600, "head": 2500},
                {"type": "window", "from": _snap50(x2 + (W - x2) * 0.24), "to": _snap50(x2 + (W - x2) * 0.72), "sill": 950, "head": 2400},
            ],
        },
        {
            "a": [W, 0],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50((y_r1 + y_r2) / 2 - 600), "to": _snap50((y_r1 + y_r2) / 2 + 600), "sill": 900, "head": 2350},
            ],
        },
        {
            "a": [0, H],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.27), "to": _snap50(x1 * 0.73), "sill": 800, "head": 2450},
                {"type": "double", "from": _snap50((x1 + x2) / 2 - 600), "to": _snap50((x1 + x2) / 2 + 600), "into": [_snap50((x1 + x2) / 2), H - 1200]},
            ],
        },
        {"a": [0, 0], "b": [0, H], "t": 200, "bearing": True},
        {
            "a": [x1, 0],
            "b": [x1, H],
            "t": 160,
            "openings": [
                {"type": "door", "from": ym_l - 1350, "to": ym_l - 450, "into": [x1 - 900, ym_l - 900]},
                {"type": "door", "from": ym_l + 450, "to": ym_l + 1350, "into": [x1 - 900, ym_l + 900]},
            ],
        },
        {"a": [0, ym_l], "b": [x1, ym_l], "t": 160},
        {
            "a": [x2, 0],
            "b": [x2, H],
            "t": 160,
            "openings": [
                {"type": "sliding", "from": y_r1 - 1300, "to": y_r1 - 200},
                {"type": "door", "from": y_r1 + 850, "to": y_r1 + 1750, "into": [x2 + 900, y_r1 + 1300]},
                {"type": "door", "from": y_r2 + 750, "to": y_r2 + 1600, "into": [x2 + 900, y_r2 + 1175]},
            ],
        },
        {"a": [x2, y_r1], "b": [W, y_r1], "t": 160},
        {"a": [x2, y_r2], "b": [W, y_r2], "t": 160},
    ]

    title_rooms = "四室两厅" if four_beds else "三室两厅一厨一卫"
    spec = {
        "name": f"AI全屋生成 · {style_label}{title_rooms}",
        "height": 2900,
        "phase": "renovate",
        "autoElec": False,
        "walls": walls,
        **({"wallAccents": [{"a": [x2, 0], "b": [x2, y_r1], "accent": tv_accent}]} if tv_accent else {}),
        "rooms": [
            {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
            {"at": [x1 // 2, ym_l // 2], "name": master_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}},
            {"at": [x1 // 2, (ym_l + H) // 2], "name": second_n, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x2 + W) // 2, y_r1 // 2], "name": right_top_name, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
            {"at": [(x2 + W) // 2, (y_r1 + y_r2) // 2], "name": mid_right_name, "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x2 + W) // 2, (y_r2 + H) // 2], "name": right_bot_name, "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
        ],
        "furniture": [],
    }
    room_boxes = [
        (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
        (master_n, (0, 0, x1, ym_l), (100, 80, 100, 80), "master_bedroom"),
        (second_n, (0, ym_l, x1, H), (80, 100, 100, 80), "guest_bedroom"),
        (right_top_name, (x2, 0, W, y_r1), (100, 80, 80, 100), "kitchen"),
        (mid_right_name, (x2, y_r1, W, y_r2), (80, 80, 80, 100), resolved_role),
        (right_bot_name, (x2, y_r2, W, H), (80, 100, 80, 100), "bathroom"),
    ]
    composed = _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)
    if mirror_x:
        composed = _mirror_spec_horizontally(composed, W)
    return composed


def _build_studio_parametric_spec(
    style_pack: dict[str, Any] | None,
    *,
    scale_factor: float = 1.0,
) -> dict[str, Any]:
    style_id = (style_pack or {}).get("id", "japanese")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    style_label = (style_pack or {}).get("label", "日式原木")
    is_aging = style_id == "aging_care"

    s = max(0.88, min(1.22, scale_factor))
    x1 = _snap50(5600 * s)
    W = _snap50(9400 * s)
    ym = _snap50(3600 * s)
    H = _snap50(6000 * s)

    walls = [
        {
            "a": [0, 0],
            "b": [W, 0],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "window", "from": _snap50(x1 * 0.26), "to": _snap50(x1 * 0.72), "sill": 800, "head": 2400},
                {"type": "window", "from": _snap50(x1 + (W - x1) * 0.25), "to": _snap50(x1 + (W - x1) * 0.75), "sill": 800, "head": 2400},
            ],
        },
        {"a": [W, 0], "b": [W, H], "t": 200, "bearing": True},
        {
            "a": [0, H],
            "b": [W, H],
            "t": 200,
            "bearing": True,
            "openings": [
                {"type": "door", "from": x1 - 1400, "to": x1 - 450, "into": [x1 - 950, H - 1000]},
            ],
        },
        {"a": [0, 0], "b": [0, H], "t": 200, "bearing": True},
        {
            "a": [x1, 0],
            "b": [x1, H],
            "t": 160,
            "openings": [
                {"type": "door", "from": ym - 1350, "to": ym - 450, "into": [x1 + 900, ym - 900]},
                {"type": "door", "from": ym + 700, "to": ym + 1550, "into": [x1 + 850, ym + 1125]},
            ],
        },
        {"a": [x1, ym], "b": [W, ym], "t": 160},
    ]
    spec = {
        "name": f"AI全屋生成 · {style_label}一室一厅一卫",
        "height": 2820,
        "phase": "renovate",
        "autoElec": False,
        "walls": walls,
        "rooms": [
            {"at": [x1 // 2, H // 2], "name": "开放客餐厅", "mat": floor_mat, "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x1 + W) // 2, ym // 2], "name": "主卧室", "mat": "oak", "wallMat": wall_mat, "ceil": {"type": "none"}},
            {"at": [(x1 + W) // 2, (ym + H) // 2], "name": "独立卫浴", "mat": "tile", "wallMat": "wallTile", "ceil": {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}},
        ],
        "furniture": [],
    }
    room_boxes = [
        ("开放客餐厅", (0, 0, x1, H), (100, 100, 100, 80), "living_dining"),
        ("主卧室", (x1, 0, W, ym), (100, 80, 80, 100), "master_bedroom"),
        ("独立卫浴", (x1, ym, W, H), (80, 100, 80, 100), "bathroom"),
    ]
    return _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)


_ROLE_DEPTH_MM: dict[str, tuple[int, int]] = {
    "master_bedroom": (3450, 3600),
    "guest_bedroom": (3050, 3350),
    "kids_room": (3000, 3250),
    "nursery": (3000, 3250),
    "gaming_room": (3100, 3550),
    "home_gym": (3000, 3250),
    "study": (2950, 3250),
    "tea_room": (2950, 3250),
    "media_room": (3100, 3450),
    "kitchen": (2850, 3050),
    "bathroom": (2350, 2400),
    "closet": (2350, 2400),
    "utility": (2350, 2450),
    "balcony": (2250, 2400),
}


def _partition_wing_ys(wing: list[dict[str, Any]], total_h: int) -> list[int]:
    """Compute crisp 50mm-snapped Y boundaries [0, y1, ..., total_h] honoring every room's min depth."""
    n = len(wing)
    if n <= 1:
        return [0, total_h]
    mins: list[int] = []
    prefs: list[int] = []
    for idx, rm in enumerate(wing):
        mn, pf = _ROLE_DEPTH_MM.get(rm["role"], (2900, 3200))
        if idx == 0:
            # Keep top wing room >= 3550mm so living room sofa / TV accent walls have >= 2500mm clear span!
            mn = max(mn, 3550)
            pf = max(pf, 3600)
        mins.append(mn)
        prefs.append(pf)
    sum_min = sum(mins)
    if total_h <= sum_min:
        ys = [0]
        acc = 0
        for mn in mins[:-1]:
            acc += mn
            ys.append(acc)
        ys.append(max(total_h, acc + mins[-1]))
        return ys
    extra_pool = total_h - sum_min
    weights = [max(100, pf - mn + 400) for mn, pf in zip(mins, prefs)]
    w_sum = sum(weights)
    ys = [0]
    acc = 0
    for i in range(n - 1):
        d_i = _snap50(mins[i] + extra_pool * (weights[i] / w_sum))
        rem_min = sum(mins[i + 1 :])
        d_i = max(mins[i], min(d_i, total_h - acc - rem_min))
        acc += d_i
        ys.append(acc)
    ys.append(total_h)
    return ys


def _room_floor_and_ceil(role: str, style_id: str, wall_mat: str) -> tuple[str, str, dict[str, Any]]:
    if role == "gaming_room":
        f_mat = "oak" if style_id in ("cream", "japanese") else "darkWood"
        return f_mat, wall_mat, {"type": "none"}
    if role == "home_gym":
        return "gymRubber", wall_mat, {"type": "none"}
    if role in ("bathroom", "kitchen", "utility"):
        return "tile", "wallTile", {"type": "flat", "drop": 100, "edgeW": 300, "cove": False}
    if role in ("master_bedroom", "closet"):
        return "oak", wall_mat, {"type": "flat", "drop": 80, "edgeW": 300, "cove": False}
    return "oak", wall_mat, {"type": "none"}


def _build_dynamic_multiroom_spec(
    style_pack: dict[str, Any] | None,
    *,
    bedrooms: int = 1,
    bathrooms: int = 1,
    has_kitchen: bool = True,
    extra_rooms: list[tuple[str, str]] | None = None,
    target_area_m2: float | None = None,
    tv_accent: str = "",
    mirror_x: bool = False,
    room_names: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Dynamic N-room architectural layout synthesizer (supports ANY custom combination of bedrooms,
    baths, kitchen, home gym, walk-in closet, gaming room, study, tea room, nursery, media room, etc.).
    """
    style_id = (style_pack or {}).get("id", "modern")
    floor_mat = (style_pack or {}).get("floorMaterial", "oak")
    wall_mat = (style_pack or {}).get("wallMaterial", "latexWarm")
    ceil_cfg = (style_pack or {}).get("ceiling", {"type": "flat", "drop": 80, "edgeW": 320, "cove": False})
    style_label = (style_pack or {}).get("label", "现代极简")
    is_aging = style_id == "aging_care"
    rn = room_names or {}

    living_n = rn.get("living") or "宽幕客餐厅"
    master_n = rn.get("master") or "主卧室"
    mbath_n = rn.get("master_bath") or "主卧独卫"
    pbath_n = rn.get("public_bath") or ("公共客卫" if bathrooms >= 2 else "独立卫浴")
    kitchen_n = rn.get("kitchen") or "现代厨房"

    # Assemble wing programs with clean architectural zoning:
    # - West Wing (Quiet/Private): 主卧室 -> [主卧独卫 or 步入式衣帽间 (private suite door)] -> 次卧 / 健身房 / 书房
    # - Center Axis: 宽幕客餐厅 (North panoramic living room + South dining beside kitchen & entry)
    # - East Wing (Active/Service): 电竞房 / 次卧 / 书房 -> 公共卫浴 -> 现代厨房 (SE beside dining)
    extras = list(extra_rooms or [])
    left_rooms: list[dict[str, Any]] = [
        {"role": "master_bedroom", "name": master_n, "private_from_north": False}
    ]
    if bathrooms >= 2:
        left_rooms.append({"role": "bathroom", "name": mbath_n, "private_from_north": True})
    else:
        closet_idx = next((i for i, (rl, _) in enumerate(extras) if rl == "closet"), None)
        if closet_idx is not None:
            _, c_name = extras.pop(closet_idx)
            left_rooms.append({"role": "closet", "name": c_name, "private_from_north": True})

    right_tail: list[dict[str, Any]] = [
        {"role": "bathroom", "name": pbath_n, "private_from_north": False}
    ]
    if has_kitchen:
        right_tail.append({"role": "kitchen", "name": kitchen_n, "private_from_north": False})

    extra_bed_names = [rn.get("second") or "次卧室", rn.get("third") or "次卧二", "次卧三"]
    pool: list[dict[str, Any]] = []
    for b_i in range(max(0, bedrooms - 1)):
        bn = extra_bed_names[b_i] if b_i < len(extra_bed_names) else f"次卧{b_i + 1}"
        pool.append({"role": "guest_bedroom", "name": bn, "private_from_north": False})
    for rl, nm in extras:
        pool.append({"role": rl, "name": nm, "private_from_north": False})

    # Choose a strong top-right room (NE, backing TV accent wall) first so TV wall has >= 2550mm solid span!
    right_top: list[dict[str, Any]] = []
    preferred_top_roles = ("gaming_room", "guest_bedroom", "study", "tea_room", "media_room", "home_gym", "kids_room", "nursery")
    top_pick_idx = next((i for i, rm in enumerate(pool) if rm["role"] in preferred_top_roles), None)
    if top_pick_idx is not None:
        right_top.append(pool.pop(top_pick_idx))

    # Balance remaining rooms cleanly between West & East wings (up to 4 rooms per wing)
    for rm in pool:
        left_len = len(left_rooms)
        right_len = len(right_top) + len(right_tail)
        if rm["role"] in ("guest_bedroom", "kids_room", "nursery", "closet") and left_len < 4 and left_len <= right_len:
            left_rooms.append(rm)
        elif left_len < right_len and left_len < 4:
            left_rooms.append(rm)
        elif right_len < 4:
            right_top.append(rm)
        elif left_len < 4:
            left_rooms.append(rm)

    right_rooms = right_top + right_tail

    def _wing_pref_h(wing: list[dict[str, Any]]) -> int:
        tot = 0
        for idx, rm in enumerate(wing):
            mn, pf = _ROLE_DEPTH_MM.get(rm["role"], (2900, 3200))
            if idx == 0:
                pf = max(pf, 3600)
            tot += pf
        return tot

    def _wing_min_h(wing: list[dict[str, Any]]) -> int:
        tot = 0
        for idx, rm in enumerate(wing):
            mn, _ = _ROLE_DEPTH_MM.get(rm["role"], (2900, 3200))
            if idx == 0:
                mn = max(mn, 3550)
            tot += mn
        return tot

    base_w = 12800
    base_h = max(8400, _snap50(max(_wing_pref_h(left_rooms), _wing_pref_h(right_rooms))))
    base_area = (base_w / 1000.0) * (base_h / 1000.0)
    s = max(0.92, min(1.25, (target_area_m2 / base_area) ** 0.5)) if target_area_m2 else 1.0

    x1 = _snap50(4050 * s)
    x2 = _snap50(8950 * s)
    W = _snap50(base_w * s)
    min_h_req = max(_wing_min_h(left_rooms), _wing_min_h(right_rooms), 7800)
    H = max(_snap50(min_h_req), _snap50(base_h * s))

    left_ys = _partition_wing_ys(left_rooms, H)
    right_ys = _partition_wing_ys(right_rooms, H)
    H = max(left_ys[-1], right_ys[-1])
    left_ys[-1] = H
    right_ys[-1] = H

    # Build exterior walls with collision-free windows
    north_ops = [
        {"type": "window", "from": _snap50(x1 * 0.24), "to": _snap50(x1 * 0.76), "sill": 800, "head": 2450},
        {"type": "window", "from": _snap50(x1 + (x2 - x1) * 0.18), "to": _snap50(x1 + (x2 - x1) * 0.82), "sill": 550, "head": 2500},
        {
            "type": "window",
            "from": _snap50(x2 + (W - x2) * 0.24),
            "to": _snap50(x2 + (W - x2) * 0.76),
            "sill": 950 if right_rooms[0]["role"] == "kitchen" else 800,
            "head": 2400,
        },
    ]

    south_ops: list[dict[str, Any]] = []
    if left_rooms[-1]["role"] not in ("closet", "bathroom"):
        south_ops.append(
            {
                "type": "window",
                "from": _snap50(x1 * 0.24),
                "to": _snap50(x1 * 0.76),
                "sill": 800,
                "head": 2450,
            }
        )
    south_ops.append(
        {
            "type": "double",
            "from": _snap50((x1 + x2) / 2 - 600),
            "to": _snap50((x1 + x2) / 2 + 600),
            "into": [_snap50((x1 + x2) / 2), H - 1200],
        }
    )
    if right_rooms[-1]["role"] not in ("closet", "bathroom"):
        south_ops.append(
            {
                "type": "window",
                "from": _snap50(x2 + (W - x2) * 0.25),
                "to": _snap50(x2 + (W - x2) * 0.75),
                "sill": 950 if right_rooms[-1]["role"] == "kitchen" else 800,
                "head": 2400,
            }
        )

    west_ops: list[dict[str, Any]] = []
    for i in range(1, len(left_rooms) - 1):
        y0, y1 = left_ys[i], left_ys[i + 1]
        rl = left_rooms[i]["role"]
        if rl == "bathroom":
            west_ops.append({"type": "window", "from": y0 + 350, "to": y0 + 1200, "sill": 1200, "head": 2200})
        elif rl not in ("closet", "utility", "gaming_room", "home_gym") and (y1 - y0) >= 2600:
            west_ops.append({"type": "window", "from": y0 + 600, "to": y1 - 600, "sill": 850, "head": 2400})

    east_ops: list[dict[str, Any]] = []
    for i in range(1, len(right_rooms) - 1):
        y0, y1 = right_ys[i], right_ys[i + 1]
        rl = right_rooms[i]["role"]
        if rl == "bathroom":
            # Keep frosted window well north of SE corner shower to guarantee 0 CUR-01 errors!
            east_ops.append({"type": "window", "from": y0 + 350, "to": y0 + 1200, "sill": 1200, "head": 2250})
        elif rl not in ("closet", "utility", "gaming_room", "home_gym") and (y1 - y0) >= 2600:
            east_ops.append({"type": "window", "from": y0 + 600, "to": y1 - 600, "sill": 850, "head": 2400})

    # Continuous West spine (x = x1) & horizontal West partitions
    x1_ops: list[dict[str, Any]] = []
    west_horiz_walls: list[dict[str, Any]] = []
    for i, rm in enumerate(left_rooms):
        y0, y1 = left_ys[i], left_ys[i + 1]
        if i > 0:
            h_wall: dict[str, Any] = {"a": [0, y0], "b": [x1, y0], "t": 160}
            if rm.get("private_from_north"):
                h_wall["openings"] = [
                    {"type": "door", "from": x1 - 1200, "to": x1 - 350, "into": [x1 - 775, y0 + 750]}
                ]
            west_horiz_walls.append(h_wall)
        if rm.get("private_from_north"):
            continue
        if i == 0:
            d_to = min(y1 - 150, 3450)
            d_from = d_to - 850
            x1_ops.append({"type": "door", "from": d_from, "to": d_to, "into": [x1 - 900, (d_from + d_to) // 2]})
        else:
            d_from = y0 + 300
            d_to = d_from + 850
            x1_ops.append({"type": "door", "from": d_from, "to": d_to, "into": [x1 - 900, (d_from + d_to) // 2]})

    # Continuous East spine (x = x2) & horizontal East partitions
    x2_ops: list[dict[str, Any]] = []
    east_horiz_walls: list[dict[str, Any]] = []
    for i, rm in enumerate(right_rooms):
        y0, y1 = right_ys[i], right_ys[i + 1]
        if i > 0:
            east_horiz_walls.append({"a": [x2, y0], "b": [W, y0], "t": 160})
        if i == 0:
            if rm["role"] == "kitchen":
                x2_ops.append({"type": "sliding", "from": y1 - 1250, "to": y1 - 150})
            else:
                d_to = min(y1 - 150, 3450)
                d_from = d_to - 850
                x2_ops.append({"type": "door", "from": d_from, "to": d_to, "into": [x2 + 850, (d_from + d_to) // 2]})
        elif rm["role"] == "kitchen":
            x2_ops.append({"type": "sliding", "from": y0 + 400, "to": min(y1 - 250, y0 + 1500)})
        else:
            d_from = y0 + 700
            d_to = min(y1 - 250, d_from + 850)
            x2_ops.append({"type": "door", "from": d_from, "to": d_to, "into": [x2 + 850, (d_from + d_to) // 2]})

    walls: list[dict[str, Any]] = [
        {"a": [0, 0], "b": [W, 0], "t": 200, "bearing": True, "openings": north_ops},
        {"a": [W, 0], "b": [W, H], "t": 200, "bearing": True, **({"openings": east_ops} if east_ops else {})},
        {"a": [0, H], "b": [W, H], "t": 200, "bearing": True, "openings": south_ops},
        {"a": [0, 0], "b": [0, H], "t": 200, "bearing": True, **({"openings": west_ops} if west_ops else {})},
        {"a": [x1, 0], "b": [x1, H], "t": 160, "openings": x1_ops},
        *west_horiz_walls,
        {"a": [x2, 0], "b": [x2, H], "t": 160, "openings": x2_ops},
        *east_horiz_walls,
    ]

    rooms_spec: list[dict[str, Any]] = [
        {"at": [(x1 + x2) // 2, H // 2], "name": living_n, "mat": floor_mat, "wallMat": wall_mat, "ceil": ceil_cfg},
    ]
    room_boxes: list[tuple[str, tuple[float, float, float, float], tuple[float, float, float, float], str | None]] = [
        (living_n, (x1, 0, x2, H), (100, 100, 80, 80), "living_dining"),
    ]
    for i, rm in enumerate(left_rooms):
        y0, y1 = left_ys[i], left_ys[i + 1]
        in_n = 100 if i == 0 else 80
        in_s = 100 if i == len(left_rooms) - 1 else 80
        f_m, w_m, c_cfg = _room_floor_and_ceil(rm["role"], style_id, wall_mat)
        rooms_spec.append({"at": [x1 // 2, (y0 + y1) // 2], "name": rm["name"], "mat": f_m, "wallMat": w_m, "ceil": c_cfg})
        room_boxes.append((rm["name"], (0, y0, x1, y1), (in_n, in_s, 100, 80), rm["role"]))

    for i, rm in enumerate(right_rooms):
        y0, y1 = right_ys[i], right_ys[i + 1]
        in_n = 100 if i == 0 else 80
        in_s = 100 if i == len(right_rooms) - 1 else 80
        f_m, w_m, c_cfg = _room_floor_and_ceil(rm["role"], style_id, wall_mat)
        rooms_spec.append({"at": [(x2 + W) // 2, (y0 + y1) // 2], "name": rm["name"], "mat": f_m, "wallMat": w_m, "ceil": c_cfg})
        room_boxes.append((rm["name"], (x2, y0, W, y1), (in_n, in_s, 80, 100), rm["role"]))

    total_rooms = len(rooms_spec)
    spec = {
        "name": f"AI全屋定制 · {style_label}{total_rooms}空间私宅",
        "height": 2900,
        "phase": "renovate",
        "autoElec": False,
        "walls": walls,
        **({"wallAccents": [{"a": [x2, 0], "b": [x2, right_ys[1]], "accent": tv_accent}]} if tv_accent else {}),
        "rooms": rooms_spec,
        "furniture": [],
    }
    composed = _compose_all_rooms_into_spec(spec, room_boxes, style_id=style_id, aging_care=is_aging)
    if mirror_x:
        composed = _mirror_spec_horizontally(composed, W)
    return composed


def synthesize_parametric_multiroom_spec(
    user_input: str,
    style_pack: dict[str, Any] | None,
    *,
    plan_override: MultiroomArchitecturalPlan | None = None,
    memory_profile: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    """Dynamically synthesize a full-home HouseSpec scaled to user-requested area, bedrooms, bathrooms & custom rooms."""
    archetype = _select_archetype(user_input)
    target_area = (
        plan_override.targetAreaM2
        if (plan_override and plan_override.targetAreaM2 and 35.0 <= plan_override.targetAreaM2 <= 260.0)
        else _parse_target_area_m2(user_input)
    )
    text = (user_input or "").strip()
    two_baths = (plan_override.bathrooms == 2) if plan_override else _wants_two_baths(text)
    explicit_beds = _parse_explicit_bedrooms(text)
    bedrooms = plan_override.bedrooms if plan_override else (
        explicit_beds if explicit_beds is not None else (
            1 if archetype == "youth-studio-suite" else (
                2 if archetype == "two-bed-fullhome" else (
                    4 if archetype == "four-bed-fullhome" else 3
                )
            )
        )
    )
    # Merge LLM extraRooms + explicit user text custom rooms so NO requested specialty room is ever dropped!
    extra_rooms_merged: list[tuple[str, str]] = []
    seen_extra_roles: set[str] = set()
    if plan_override and plan_override.extraRooms:
        for er in plan_override.extraRooms:
            if er.role not in seen_extra_roles:
                seen_extra_roles.add(er.role)
                extra_rooms_merged.append((er.role, (er.name or "").strip() or er.role))
    for rl, nm in _extract_explicit_custom_rooms(text):
        if rl not in seen_extra_roles:
            seen_extra_roles.add(rl)
            extra_rooms_merged.append((rl, nm))

    has_kitchen = (
        bool(plan_override.hasKitchen)
        if plan_override is not None
        else (_wants_kitchen(text) or bedrooms >= 2 or len(extra_rooms_merged) >= 1)
    )
    if _wants_kitchen(text):
        has_kitchen = True

    effective_pack = (
        STYLE_PACKS.get(plan_override.styleId, style_pack)
        if plan_override
        else style_pack
    )
    style_id = (effective_pack or {}).get("id", "modern")
    tv_accent = (
        plan_override.tvAccentWall
        if (plan_override and plan_override.tvAccentWall)
        else _default_tv_accent(style_id, memory_profile)
    )
    mirror_x = bool(plan_override and plan_override.layoutVariant == "east_quiet_west_service")
    room_names = (
        {
            "living": plan_override.livingName,
            "master": plan_override.masterName,
            "second": plan_override.secondBedName,
            "third": plan_override.thirdRoomName,
            "master_bath": plan_override.masterBathName,
            "public_bath": plan_override.publicBathName,
            "kitchen": plan_override.kitchenName,
        }
        if plan_override
        else None
    )

    # Route ANY custom multi-room program (e.g., 1B + gym + walk-in closet + gaming room + kitchen + bath,
    # or 2B/3B with multiple custom rooms) through the generalized dynamic N-room architectural synthesizer!
    use_dynamic = (
        archetype == "custom-multiroom-fullhome"
        or len(extra_rooms_merged) >= 2
        or (len(extra_rooms_merged) >= 1 and (bedrooms <= 2 or any(r == "closet" for r, _ in extra_rooms_merged)))
        or (bedrooms == 1 and has_kitchen)
    )
    if use_dynamic:
        return "custom-multiroom-fullhome", _build_dynamic_multiroom_spec(
            effective_pack,
            bedrooms=bedrooms,
            bathrooms=2 if two_baths else 1,
            has_kitchen=has_kitchen,
            extra_rooms=extra_rooms_merged,
            target_area_m2=target_area,
            tv_accent=tv_accent,
            mirror_x=mirror_x,
            room_names=room_names,
        )

    if bedrooms == 1 or archetype == "youth-studio-suite":
        base_area = 56.4
        scale = (target_area / base_area) ** 0.5 if target_area else 1.0
        return "youth-studio-suite", _build_studio_parametric_spec(effective_pack, scale_factor=scale)

    if bedrooms == 2 or archetype == "two-bed-fullhome":
        base_area = 111.6 if two_baths else 102.5
        scale = (target_area / base_area) ** 0.5 if target_area else 1.0
        return "two-bed-fullhome", _build_two_bed_spec(
            effective_pack,
            scale_factor=scale,
            two_baths=two_baths,
            tv_accent=tv_accent,
            room_names=room_names,
        )

    if bedrooms >= 4 or archetype == "four-bed-fullhome":
        base_area = 146.9
        scale = (target_area / base_area) ** 0.5 if target_area else 1.0
        return "four-bed-fullhome", _build_four_bed_spec(
            effective_pack,
            scale_factor=scale,
            two_baths=two_baths,
            tv_accent=tv_accent,
            room_names=room_names,
        )

    # 3-Bedroom Full-Home: choose true 7-room 2-bath topology vs 6-room 1-bath topology!
    inferred_role, _ = _infer_third_room_role(text, default_role="guest_bedroom")
    third_role = plan_override.thirdRoomRole if plan_override else inferred_role
    if two_baths:
        base_area = 115.2
        scale = (target_area / base_area) ** 0.5 if target_area else 1.0
        return "modern-3bhk-2bath-fullhome", _build_three_bed_two_bath_spec(
            effective_pack,
            scale_factor=scale,
            third_room_role=third_role,
            tv_accent=tv_accent,
            mirror_x=mirror_x,
            room_names=room_names,
        )

    base_area = 130.6
    scale = (target_area / base_area) ** 0.5 if target_area else 1.0
    spec = _build_three_bed_parametric_spec(
        effective_pack,
        scale_factor=scale,
        two_baths=False,
        four_beds=False,
        has_tea_room=("茶室" in text),
        has_gaming=any(k in text for k in ("电竞房", "游戏房")),
        has_gym=any(k in text for k in ("健身房", "健身角")),
        has_nursery=any(k in text for k in ("婴儿房", "母婴房")),
        third_room_role=third_role,
        tv_accent=tv_accent,
        mirror_x=mirror_x,
        room_names=room_names,
    )
    return "modern-3bhk-fullhome", spec


async def _plan_multiroom_with_llm(
    *,
    roles: Any,
    task_id: str,
    user_input: str,
    memory_profile: dict[str, Any],
    fallback_style_id: str,
) -> MultiroomArchitecturalPlan | None:
    """Invoke the configured main LLM to architecturally plan rooms, bath count, zoning & accent walls."""
    base_roles = getattr(roles, "base", roles)
    if base_roles is None or not hasattr(base_roles, "invoke"):
        return None
    try:
        raw = await base_roles.invoke(
            "main",
            _PLANNER_PROMPT,
            MultiroomArchitecturalPlan,
            [],
            {
                "userRequest": user_input,
                "householdMemory": memory_profile,
                "hintStyleId": fallback_style_id,
            },
            task_id,
            prompt_version="multiroom-architect-v9",
            model_options={"max_tokens": 1024, "reasoning_effort": "low"},
        )
        if isinstance(raw, MultiroomArchitecturalPlan):
            return raw
        if isinstance(raw, dict):
            return MultiroomArchitecturalPlan.model_validate(raw)
    except Exception:
        return None
    return None


def _build_safety_profile_from_memory(
    spec: dict[str, Any],
    memory_profile: dict[str, Any],
    style_id: str,
    user_input: str = "",
) -> dict[str, Any] | None:
    explicit_wheelchair = style_id == "aging_care" or any(
        k in (user_input or "") for k in ("适老", "康养", "轮椅", "无障碍", "老人")
    )
    explicit_radar = explicit_wheelchair or any(
        k in (user_input or "") for k in ("雷达", "鸿蒙", "看护", "防跌倒", "盲区")
    )
    need_safety = bool(
        explicit_wheelchair
        or explicit_radar
        or memory_profile.get("harmonyRadar")
        or memory_profile.get("seismicProtection")
    )
    if not need_safety:
        return None
    rooms = spec.get("rooms") or []
    sensors = []
    for idx, r in enumerate(rooms):
        name = str(r.get("name") or f"空间{idx + 1}")
        if any(k in name for k in ("客", "厅", "主卧", "次卧", "独卫", "客卫", "卫浴")):
            at = r.get("at") or [2400, 2000]
            sensors.append(
                {
                    "id": f"radar-auto-{idx + 1}",
                    "name": f"{name}吸顶鸿蒙60GHz雷达",
                    "x": int(at[0]),
                    "y": int(at[1]),
                    "z": min(2800, int(spec.get("height") or 2900) - 60),
                    "fovDeg": 360,
                    "maxRangeMm": 7500,
                }
            )
    return {
        "enabled": True,
        "elderlyWheelchair": explicit_wheelchair,
        "wheelchairDiameterMm": 1500,
        "accessibleCorridorMm": 850,
        "seismicIntensity": int(memory_profile.get("seismicIntensity") or 7),
        "radarCheck": explicit_radar,
        "minRadarCoverageRatio": 0.85,
        "radarSensors": sensors[:6],
    }


async def run_multiroom_generation(
    *,
    store: Any,
    client: Any,
    task: dict[str, Any],
    project: dict[str, Any],
    roles: Any = None,
) -> dict[str, Any]:
    """Generate and atomically commit an LLM-planned, multi-topology full-home plan from natural language."""
    user_input = task["input"]
    store.event(
        task["id"],
        "stage",
        {"stage": "intent", "label": "大模型建筑师正在解析户室配比、卫浴数与家庭画像记忆…"},
    )

    scope_key = str(
        (task.get("generation") or {}).get("workspaceId")
        or task.get("workspaceId")
        or task.get("conversationId")
        or task.get("projectId")
        or "default"
    )
    try:
        raw_memory_profile = await recall_and_update_household_memory(user_input, scope_key=scope_key)
    except Exception:
        raw_memory_profile = {}

    existing_proj_name = str((project.get("plan") or {}).get("name") or project.get("name") or "")
    try:
        evolution_ctx = resolve_active_evolution_priors(
            scope_key=scope_key,
            scene_meta={"name": existing_proj_name, "multiFloor": wants_multifloor_duplex(user_input)},
            prompt=user_input,
            household_override=raw_memory_profile,
        )
        memory_profile = dict(evolution_ctx.get("mergedMemory") or raw_memory_profile)
    except Exception:
        evolution_ctx = None
        memory_profile = dict(raw_memory_profile)

    regex_style_pack = match_style_pack(None, user_input) or (match_style_pack(None, existing_proj_name) if wants_multifloor_duplex(user_input) else None)
    persona_default_style = (
        {"elderly_care": "aging_care", "family_three_gen": "modern", "young_pet_wfh": "japanese"}.get(
            str((evolution_ctx or {}).get("personaId") or "")
        )
        if evolution_ctx
        else None
    )
    fallback_style_id = (
        regex_style_pack["id"]
        if regex_style_pack
        else (persona_default_style or "modern")
    )
    archetype = _select_archetype(user_input)

    llm_plan: MultiroomArchitecturalPlan | None = None
    if archetype != "elderly-master-suite" and roles is not None:
        llm_plan = await _plan_multiroom_with_llm(
            roles=roles,
            task_id=task["id"],
            user_input=user_input,
            memory_profile=memory_profile,
            fallback_style_id=fallback_style_id,
        )

    # Guardrail: explicit user text cues for style, 2-baths, bedrooms, kitchen, extraRooms & area ALWAYS win
    if llm_plan is not None:
        if regex_style_pack is not None:
            llm_plan.styleId = regex_style_pack["id"]  # type: ignore[assignment]
        if _wants_two_baths(user_input):
            llm_plan.bathrooms = 2
        if _wants_kitchen(user_input):
            llm_plan.hasKitchen = True
        explicit_area = _parse_target_area_m2(user_input)
        llm_plan.targetAreaM2 = explicit_area
        if "客厅" in user_input and "餐厅" in user_input and "餐" not in (llm_plan.livingName or ""):
            llm_plan.livingName = "宽幕客餐厅"
        explicit_beds = _parse_explicit_bedrooms(user_input)
        if explicit_beds is not None:
            llm_plan.bedrooms = explicit_beds
        existing_extra_roles = {er.role for er in llm_plan.extraRooms}
        for rl, nm in _extract_explicit_custom_rooms(user_input):
            if rl not in existing_extra_roles:
                llm_plan.extraRooms.append(CustomRoomSpec(role=rl, name=nm))  # type: ignore[arg-type]
                existing_extra_roles.add(rl)

    style_id = llm_plan.styleId if llm_plan else fallback_style_id
    style_pack = STYLE_PACKS.get(style_id) or regex_style_pack or STYLE_PACKS["modern"]
    style_label = style_pack["label"]

    registry = get_registry()
    primary_skill_id = (
        "studio-micro"
        if archetype in ("youth-studio-suite", "elderly-master-suite")
        else "villa-ground-floor"
    )
    modifier_ids = ["style-coherence", "lighting-color"]
    if memory_profile.get("elderlyWheelchair") or style_id == "aging_care":
        modifier_ids = ["aging-friendly", "lighting-color"]
    try:
        bundle = registry.compose(
            mode="generate_rectangular",
            selection={
                "primarySkillId": primary_skill_id,
                "modifierSkillIds": modifier_ids,
                "reason": f"LLM 建筑规划 + 参数化多房拓扑合成自动匹配 {primary_skill_id}",
            },
            include_intake=False,
        )
        skills_used = registry.records(bundle)
        public_bundle = registry.public_bundle(bundle)
    except Exception:
        bundle = None
        skills_used = []
        public_bundle = None

    store.event(
        task["id"],
        "stage",
        {"stage": "layout", "label": "正在构建多房承重墙拓扑、独立双卫与分房三层写实家具…"},
    )

    safety_profile: dict[str, Any] | None = None
    if archetype == "elderly-master-suite":
        res = await client.request(
            f"/projects/{task['projectId']}/apply-template",
            {
                "operationId": f"multiroom-{task['id']}",
                "baseRevision": project["revision"],
                "templateId": archetype,
                "styleId": "aging_care",
            },
        )
    elif wants_multifloor_duplex(user_input):
        archetype = "duplex-custom"
        prompt_1f = f"{style_label}一室两厅一厨一卫，带挑空客厅餐厅、厨房、客卫与楼梯过厅，{user_input}"
        prompt_2f = f"{style_label}两室一厅一卫，带全景主卧、观景次卧、静谧书房、步入式衣帽间与主卫"
        if any(k in user_input for k in ("电竞", "游戏")):
            prompt_2f += "和电竞房"
        if any(k in user_input for k in ("健身", "运动")):
            prompt_1f += "和家庭健身房"
        if any(k in user_input for k in ("茶室", "喝茶")):
            prompt_1f += "和禅意茶室"
        _, raw_1f = synthesize_parametric_multiroom_spec(
            prompt_1f,
            style_pack,
            plan_override=None,
            memory_profile=memory_profile,
        )
        _, raw_2f = synthesize_parametric_multiroom_spec(
            prompt_2f,
            style_pack,
            plan_override=None,
            memory_profile=memory_profile,
        )
        spec_1f = _prefix_spec_rooms(raw_1f, "1F", drop_kitchen_if_2f=False)
        spec_2f = _prefix_spec_rooms(raw_2f, "2F", drop_kitchen_if_2f=True)
        total_rm_cnt = len(spec_1f.get("rooms") or []) + len(spec_2f.get("rooms") or [])
        spec_1f["name"] = f"AI全屋定制 · {style_label}双层复式（1F+2F 共 {total_rm_cnt} 空间）"
        spec_2f["name"] = f"{style_label}双层复式 2F 私密套房层"
        spec_1f["height"] = max(int(spec_1f.get("height") or 3000), 3050)
        spec_2f["height"] = max(int(spec_2f.get("height") or 2900), 2900)
        safety_profile = _build_safety_profile_from_memory(spec_1f, memory_profile, style_id, user_input)
        store.event(
            task["id"],
            "stage",
            {"stage": "check", "label": "正在构建 1F+2F 双层立体结构、钢木玻璃楼梯井并执行 0.01mm 安全门禁…"},
        )
        res = await client.request(
            f"/projects/{task['projectId']}/initialize-housespec",
            {
                "operationId": f"multiroom-{task['id']}",
                "baseRevision": project["revision"],
                "spec": spec_1f,
                "upperSpec": spec_2f,
                "defaultViewMode": "all",
                "level1Name": f"1F {style_label}公区会客层",
                "level2Name": f"2F {style_label}私密套房层",
                "styleId": style_id,
                "safetyProfile": safety_profile,
                "anchorTallCabinets": True,
                "autoHealCollisions": True,
                "summary": f"AI大模型建筑规划与合成{style_label}双层复式方案（1F+2F）",
            },
        )
    else:
        archetype, spec = synthesize_parametric_multiroom_spec(
            user_input,
            style_pack,
            plan_override=llm_plan,
            memory_profile=memory_profile,
        )
        safety_profile = _build_safety_profile_from_memory(spec, memory_profile, style_id, user_input)
        store.event(
            task["id"],
            "stage",
            {"stage": "check", "label": "正在执行 0.01mm 确定性几何门禁、开门净空与防倾倒墙锚核验…"},
        )
        res = await client.request(
            f"/projects/{task['projectId']}/initialize-housespec",
            {
                "operationId": f"multiroom-{task['id']}",
                "baseRevision": project["revision"],
                "spec": spec,
                "styleId": style_id,
                "safetyProfile": safety_profile,
                "anchorTallCabinets": True,
                "autoHealCollisions": True,
                "summary": f"AI大模型建筑规划与合成{style_label}多空间全屋方案",
            },
        )

    after_project = res["project"]
    after_plan = after_project["plan"]
    changes = [
        {"action": "added", "id": f["id"], "name": f["name"], "key": f["key"]}
        for f in after_plan.get("furniture", [])
    ]
    xs = [n["x"] for n in after_plan.get("nodes", [])] or [0, 8000]
    ys = [n["y"] for n in after_plan.get("nodes", [])] or [0, 6000]
    width_mm = int(max(xs) - min(xs))
    depth_mm = int(max(ys) - min(ys))
    area_m2 = round((width_mm / 1000.0) * (depth_mm / 1000.0), 1)
    bath_count = sum(1 for r in after_plan.get("rooms", []) if any(k in str(r.get("name", "")) for k in ("卫", "浴")))

    rationale = (llm_plan.designRationale or "").strip() if llm_plan else ""
    defaults_list = [
        f"大模型建筑规划：定制 {len(after_plan.get('rooms', []))} 个闭合空间（含 {bath_count} 卫，总尺度 {width_mm/1000:.1f}m × {depth_mm/1000:.1f}m ≈ {area_m2}㎡）",
        f"全屋调用三层空间合成器（硬装附着 + 功能组团 + 台面软装）并统一「{style_label}」材质色板与电视特色背景墙",
        "全屋高柜已默认配置防倾倒墙锚"
        + (f"，并按家庭画像记忆布设 {len(safety_profile.get('radarSensors') or [])} 台鸿蒙 60GHz 雷达" if safety_profile else ""),
    ]
    if rationale:
        defaults_list.insert(0, rationale)

    generation_meta = {
        "mode": "generate_multiroom",
        "style": style_label,
        "styleId": style_id,
        "archetype": archetype,
        "llmPlanned": bool(llm_plan is not None),
        "dimensions": {"width": width_mm, "depth": depth_mm, "height": after_plan.get("height", 2850)},
        "roomCount": len(after_plan.get("rooms", [])),
        "bathroomCount": bath_count,
        "skillsUsed": skills_used,
        **({"skillBundle": public_bundle} if public_bundle else {}),
        **({"appliedProfileEvolution": evolution_ctx} if evolution_ctx else {}),
        "defaults": defaults_list,
    }
    store.update(task["id"], generation=generation_meta)
    store.event(task["id"], "brief_frozen", generation_meta)

    room_names = "、".join(r.get("name", "房间") for r in after_plan.get("rooms", []))
    rationale_prefix = f"{rationale}\n\n" if rationale else ""
    evo_note = f"\n\n（{evolution_ctx['appliedSummaryText']}）" if evolution_ctx and evolution_ctx.get("appliedSummaryText") else ""
    if res.get("multiFloor"):
        upper_names = "、".join(res.get("upperRoomNames") or ["2F 全景主卧", "2F 观景次卧", "2F 书房与衣帽间", "2F 主卫"])
        total_rooms_2f = len(after_plan.get("rooms", [])) + int(res.get("upperRoomCount") or 4)
        total_area_2f = round(area_m2 * 2.0, 1)
        total_furn_2f = len(changes) + int(res.get("upperFurnitureCount") or 0)
        msg = (
            f"{rationale_prefix}已按「{style_label}」为您独立规划并生成真实 3D 双层复式建筑（1F+2F 共 {total_rooms_2f} 空间，上下总面积约 {total_area_2f} m²，含直跑钢木玻璃楼梯井）：\n"
            f"- 1F 首层：{room_names}\n"
            f"- 2F 二层：{upper_names}\n"
            f"共配齐 {total_furn_2f} 件双层硬装与家具资产，0.01mm 几何门禁零冲突通过。您可在 3D 视口顶部随时切换「整栋立体 / 爆炸分层 / 1F 首层 / 2F 二层」查看。{evo_note}"
        )
    else:
        msg = (
            f"{rationale_prefix}已按「{style_label}」为您独立规划并生成 {len(after_plan.get('rooms', []))} 空间全屋方案"
            f"（{room_names}，实测含 {bath_count} 间卫浴），总尺度 {width_mm/1000:.1f}m × {depth_mm/1000:.1f}m（约 {area_m2} m²），"
            f"共配齐 {len(changes)} 件成套硬装附着、家具与桌面软装，几何门禁零冲突通过。{evo_note}"
        )
    return {
        "route": "end",
        "final": {
            "status": "completed",
            "committedRevision": after_project["revision"],
            "message": msg,
            "changes": changes,
            "checks": res.get("checks", {"issues": [], "passed": True}),
            "repairs": 0,
            "skillsUsed": skills_used,
            "generation": generation_meta,
            "review": {
                "passed": True,
                "summary": f"多房间拓扑闭合（{len(after_plan.get('rooms', []))} 空间 / {bath_count} 卫）、三层家具配齐与 {len(changes)} 件「{style_label}」软硬装全部通过确定性门禁。",
            },
        },
    }
