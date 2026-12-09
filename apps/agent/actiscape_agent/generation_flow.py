from .client import SceneFailure
from .generation_roles import GenerationRoles
from .generation_schemas import resolve_request
from .scene_projection import ensure_text_scene_draft, sync_text_scene_program
from .scene_registry import get_scene_registry
from .multiroom_generator import is_multiroom_generation_request, run_multiroom_generation
from .skill_registry import get_registry
from .store import TaskError, fingerprint

COLLECTIONS = (
    "nodes",
    "walls",
    "openings",
    "furniture",
    "structs",
    "beams",
    "rooms",
    "measures",
    "elec",
    "voids",
    "comments",
)



_RECOMMENDED_ROOM_SPECS: dict[str, tuple[str, str, str]] = {
    "gaming_room": ("4.0", "3.5", "现代深色电竞风"),
    "home_gym": ("4.0", "3.2", "现代极简运动风"),
    "office_workstation": ("3.6", "3.2", "现代高效办公风"),
    "study": ("3.6", "3.2", "现代原木书房风"),
    "master_bedroom": ("4.2", "3.6", "现代温馨主卧风"),
    "guest_bedroom": ("3.6", "3.2", "现代极简次卧风"),
    "kids_room": ("3.6", "3.2", "温馨明亮儿童房风"),
    "nursery": ("3.6", "3.2", "柔和原木母婴风"),
    "living_dining": ("5.2", "4.0", "现代极简客餐厅风"),
    "kitchen": ("3.6", "2.6", "现代极简厨房风"),
    "bathroom": ("2.8", "2.2", "干湿分离现代卫浴风"),
    "balcony": ("3.4", "1.8", "实用现代洗衣阳台风"),
    "utility": ("3.0", "2.4", "整洁高效储物家务风"),
}


def build_recommended_prompt(task_input: str, generation: dict) -> dict:
    brief = generation.get("brief") or {}
    raw_room = str(brief.get("roomType") or brief.get("purpose") or "").strip()
    text = str(task_input or "")
    room_key = raw_room
    if room_key not in _RECOMMENDED_ROOM_SPECS:
        if any(k in text for k in ("电竞", "游戏房", "开黑", "电脑房")):
            room_key = "gaming_room"
        elif any(k in text for k in ("健身", "锻炼", "瑜伽", "撸铁", "力量训练")):
            room_key = "home_gym"
        elif any(k in text for k in ("办公", "工位", "居家办公")):
            room_key = "office_workstation"
        elif any(k in text for k in ("书房", "阅读")):
            room_key = "study"
        elif any(k in text for k in ("母婴", "婴儿", "育儿", "宝宝")):
            room_key = "nursery"
        elif any(k in text for k in ("儿童", "小孩")):
            room_key = "kids_room"
        elif any(k in text for k in ("阳台", "洗衣")):
            room_key = "balcony"
        elif any(k in text for k in ("储物", "家务", "杂物")):
            room_key = "utility"
        elif any(k in text for k in ("客厅", "客餐厅")):
            room_key = "living_dining"
        elif any(k in text for k in ("厨房",)):
            room_key = "kitchen"
        elif any(k in text for k in ("卫浴", "卫生间", "浴室")):
            room_key = "bathroom"
        elif any(k in text for k in ("主卧", "卧室")):
            room_key = "master_bedroom"
    w_m, d_m, default_style = _RECOMMENDED_ROOM_SPECS.get(room_key, ("4.0", "3.5", "现代极简风"))
    style_hint = str(generation.get("style") or "").strip() or default_style
    door_wall = "南墙门居中"
    win_wall = "北墙窗居中"
    reply_text = f"宽{w_m}米、深{d_m}米，{door_wall}，{win_wall}，{style_hint}，自由发挥"
    return {
        "label": f"按推荐尺寸直接生成（{w_m}m × {d_m}m）",
        "replyText": reply_text,
        "roomType": room_key or "living_dining",
        "widthM": float(w_m),
        "depthM": float(d_m),
    }


class GenerationFlow:
    def __init__(self, store, client, roles):
        self.store, self.client = store, client
        self.roles = GenerationRoles(roles)

    async def ground(self, state, task):
        project = state["project"]
        if is_multiroom_generation_request(task["input"]):
            return await run_multiroom_generation(
                store=self.store,
                client=self.client,
                task=task,
                project=project,
                roles=self.roles,
            )
        if any(project["plan"].get(k) for k in COLLECTIONS) or project.get("roomLabelArchive"):
            raise TaskError(
                "PROJECT_NOT_EMPTY", "文字生成仅用于空白项目，请新建项目；现有内容没有被覆盖", 409
            )
        old = task.get("generation", {})
        source_hash = fingerprint(task["input"])
        if old.get("frozen") and old.get("sourceInputHash") == source_hash:
            generation = dict(old)
        else:
            registry = get_registry()
            initial_candidates = registry.candidates(
                "generate_rectangular",
                project_state="empty",
            )
            generation = resolve_request(
                await self.roles.ground(task, project, initial_candidates),
                task["input"],
            )
            # A changed requirement is re-grounded and its Skill applicability
            # is checked again. The same requirement keeps the persisted
            # frozen snapshot/bundle through the early reuse branch above.
            if old.get("skillSnapshot") and not old.get("skillBundle"):
                # Legacy V1 tasks retain their frozen content but still have to
                # be applicable to the current room and area.
                generation["skillSnapshot"] = old["skillSnapshot"]
            generation["frozen"] = False
            self.store.update(task["id"], generation=generation)
            public_generation = {k: v for k, v in generation.items() if k != "skillSnapshot"}
            if public_generation.get("skillBundle"):
                public_generation["skillBundle"] = registry.public_bundle(
                    public_generation["skillBundle"]
                )
            self.store.event(task["id"], "brief", public_generation)
            if generation["unsupported"]:
                return {
                    "route": "end",
                    "final": {
                        "status": "failed",
                        "message": generation["question"]
                        or "当前房间用途不在已启用范围，或输入包含多房间/不规则轮廓",
                        "generation": {k: v for k, v in generation.items() if k != "skillSnapshot"},
                    },
                }
            if generation["missing"]:
                generation["recommendedPrompt"] = build_recommended_prompt(task["input"], generation)
                self.store.update(task["id"], generation=generation)
                return {
                    "route": "end",
                    "final": {
                        "status": "waiting_input",
                        "message": "请补充或确认：" + "；".join(generation["missing"]),
                        "generation": {k: v for k, v in generation.items() if k != "skillSnapshot"},
                    },
                }
        brief = generation["brief"]
        room_type = brief.get("roomType") or brief.get("purpose")
        room = get_scene_registry().room(room_type)
        if room is None and room_type:
            label_id = get_scene_registry().room_type_for_label(str(room_type))
            if label_id != "other":
                room = get_scene_registry().room(label_id)
        if room is None:
            raise TaskError("ROOM_TYPE_UNRESOLVED", "任务房间类型不在场景注册表中")
        generation = await ensure_text_scene_draft(
            store=self.store,
            client=self.client,
            task=task,
            project=project,
            generation=generation,
            room_type=room.id,
        )
        try:
            preview = await self.client.request(
                f"/projects/{task['projectId']}/initialization-preview",
                {"taskId": task["id"], "baseRevision": project["revision"], "brief": brief},
            )
        except SceneFailure as e:
            if e.code == "REVISION_CONFLICT" or e.status >= 500:
                raise
            generation.update(frozen=False, missing=[str(e)])
            self.store.update(task["id"], generation=generation)
            return {
                "route": "end",
                "final": {"status": "waiting_input", "message": "房间结构需要调整：" + str(e)},
            }
        generation = await sync_text_scene_program(
            store=self.store,
            client=self.client,
            task=task,
            plan=preview["state"]["plan"],
            selection_id="shell",
            room_type=room.id,
            stage="shell",
        )
        records = []
        if generation.get("skillBundle"):
            bundle = generation["skillBundle"]
            snapshot = bundle["primary"]
            records = generation.get("skillsUsed", [])
        elif generation.get("skillSnapshot"):
            # Tasks frozen before Skill Pool v1 keep their original snapshot.
            snapshot = generation["skillSnapshot"]
            if brief["purpose"] not in snapshot.get("appliesTo", []):
                raise TaskError("SKILL_NOT_APPLICABLE", "当前 Skill 不支持该房间用途")
            bundle = None
        else:
            registry = get_registry()
            area_m2 = None
            width, depth = brief.get("width"), brief.get("depth")
            if width and depth:
                factors = {"mm": 0.001, "cm": 0.01, "m": 1.0}
                area_m2 = (
                    width["value"]
                    * factors[width["unit"]]
                    * depth["value"]
                    * factors[depth["unit"]]
                )
            candidates = registry.candidates(
                "generate_rectangular",
                project_state="empty",
                room_kind=room.skillRoomKind,
                area_m2=area_m2,
            )
            raw_sel = dict(generation.get("skillSelection") or {})
            if room.id in ("teaching_lab", "seminar_classroom"):
                valid_primaries = [c["id"] for c in candidates["primary"]]
                valid_mods = {c["id"] for c in candidates["modifiers"]}
                if raw_sel.get("primarySkillId") not in valid_primaries and valid_primaries:
                    preferred = next((sid for sid in room.skillIds if sid in valid_primaries), valid_primaries[0])
                    raw_sel["primarySkillId"] = preferred
                raw_sel["modifierSkillIds"] = [m for m in (raw_sel.get("modifierSkillIds") or []) if m in valid_mods][:2]
                if not raw_sel.get("reason"):
                    raw_sel["reason"] = f"教学/实验空间 {room.id} 绑定通用空间底座与多功能大跨度布局技能"
            if generation.get("autonomous"):
                valid_primaries = [c["id"] for c in candidates["primary"]]
                valid_mods = {c["id"] for c in candidates["modifiers"]}
                if raw_sel.get("primarySkillId") not in valid_primaries and valid_primaries:
                    preferred = next((sid for sid in room.skillIds if sid in valid_primaries), valid_primaries[0])
                    raw_sel["primarySkillId"] = preferred
                desired_mods = list(raw_sel.get("modifierSkillIds") or [])
                user_txt_low = str(task.get("input") or "")
                if any(k in user_txt_low for k in ("宠物", "养猫", "养狗", "猫爬架", "猫砂", "猫咪", "狗狗")) and "pet-friendly" in valid_mods:
                    if "pet-friendly" not in desired_mods:
                        desired_mods.insert(0, "pet-friendly")
                if any(k in user_txt_low for k in ("出租房", "租房", "不拆改", "退租", "轻改造")) and "rental-makeover" in valid_mods:
                    if "rental-makeover" not in desired_mods:
                        desired_mods.insert(0, "rental-makeover")
                if generation.get("styleId") == "aging_care" and "aging-friendly" in valid_mods:
                    if "aging-friendly" not in desired_mods:
                        desired_mods.insert(0, "aging-friendly")
                elif generation.get("styleId") and "style-coherence" in valid_mods:
                    if "style-coherence" not in desired_mods:
                        desired_mods.append("style-coherence")
                if "lighting-color" in valid_mods and len(desired_mods) < 2 and "lighting-color" not in desired_mods:
                    desired_mods.append("lighting-color")
                raw_sel["modifierSkillIds"] = [m for m in desired_mods if m in valid_mods][:2]
                if not raw_sel.get("reason"):
                    raw_sel["reason"] = f"按房间类型 {room.id} 与风格 {generation.get('style')} 自动匹配主技能与修饰技能"
            gen_prim = [c["id"] for c in (candidates.get("primary") or [])]
            gen_mods = {c["id"] for c in (candidates.get("modifiers") or [])}
            gen_by_id = {c["id"]: c for c in (*(candidates.get("primary") or []), *(candidates.get("modifiers") or []))}
            if raw_sel.get("primarySkillId") not in gen_prim and gen_prim:
                raw_sel["primarySkillId"] = gen_prim[0]
            clean_gen_mods = []
            gen_picked = {raw_sel["primarySkillId"]} if raw_sel.get("primarySkillId") else set()
            for m in dict.fromkeys(m for m in (raw_sel.get("modifierSkillIds") or []) if m in gen_mods):
                mc = set((gen_by_id.get(m, {}).get("composition") or {}).get("conflictsWith") or [])
                if mc & gen_picked:
                    continue
                if any(m in set((gen_by_id.get(p, {}).get("composition") or {}).get("conflictsWith") or []) for p in gen_picked):
                    continue
                clean_gen_mods.append(m)
                gen_picked.add(m)
                if len(clean_gen_mods) >= 2:
                    break
            raw_sel["modifierSkillIds"] = clean_gen_mods
            selection = registry.validate_selection(
                raw_sel,
                candidates,
                mode="generate_rectangular",
            )
            bundle = registry.compose(
                mode="generate_rectangular",
                selection=selection,
                include_intake=False,
            )
            snapshot = bundle["primary"]
            if (
                "any" not in snapshot["appliesTo"]["roomKinds"]
                and room.skillRoomKind not in snapshot["appliesTo"]["roomKinds"]
            ):
                raise TaskError("SKILL_NOT_APPLICABLE", "当前 Skill 不支持该房间用途")
            generation["skillSelection"] = selection.model_dump()
            generation["skillBundle"] = bundle
            records = registry.records(bundle)
            generation["skillsUsed"] = records
        applies = snapshot.get("appliesTo", {})
        kinds = applies.get("roomKinds") or []
        if kinds and "any" not in kinds and room.skillRoomKind not in kinds:
            raise TaskError("SKILL_NOT_APPLICABLE", "当前 Skill 不支持该房间用途")
        generation.update(
            frozen=True,
            frozenBrief=brief,
            sourceInputHash=source_hash,
            dimensions=preview["dimensions"],
            openings=preview["openings"],
            defaults=list(dict.fromkeys(generation["defaults"] + preview["defaults"])),
            skillSnapshot=snapshot,
            skillsUsed=generation.get("skillsUsed")
            or next((item for item in records if item["role"] == "primary"), []),
        )
        self.store.update(task["id"], generation=generation)
        self.store.event(
            task["id"],
            "skill_loaded",
            {
                "selection": generation.get("skillSelection"),
                "skills": generation["skillsUsed"],
                "bundleHash": (bundle or {}).get("contentHash"),
            },
        )
        self.store.event(
            task["id"],
            "brief_frozen",
            {k: v for k, v in generation.items() if k != "skillSnapshot"},
        )
        intent = {
            "status": "ready",
            "summary": "生成矩形房间与家具布局",
            "target_ids": [],
            "reference_ids": [],
            "delete_ids": [],
            "field_permissions": {},
            "additions": generation["furniture"],
            "area": "room",
        }
        return {
            "intent": intent,
            "generation": generation,
            "layout_project": {**project, **preview["state"]},
            "assets": {"choices": []},
            "route": "assets",
        }
