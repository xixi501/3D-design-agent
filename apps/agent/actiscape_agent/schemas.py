from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .skill_registry import SkillSelection


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Addition(StrictModel):
    query: str = Field(description="用户要求新增的家具类型，例如落地灯")
    count: int = Field(ge=1, le=6, description="需要新增的件数，不是已有总数")


class ExactOperation(StrictModel):
    """A code-executable operation extracted from an unambiguous request.

    Values are deliberately kept separate from the prose summary.  The
    workflow may execute these values directly after checking the target and
    field authorization, so a design model does not get a second chance to
    reinterpret an already precise number.
    """

    target_id: str
    action: Literal["update", "delete"]
    values: dict[str, FiniteFloat | str] = Field(default_factory=dict)
    deltas: dict[str, FiniteFloat] = Field(default_factory=dict)
    source_quote: str = Field(default="", max_length=500)


class Intent(StrictModel):
    status: Literal["ready", "clarify", "unsupported"]
    summary: str
    question: str = Field(default="", description="不明确时向用户提出的问题")
    target_ids: list[str] = Field(
        default_factory=list, description="明确获得本次修改授权的已有家具 ID"
    )
    reference_ids: list[str] = Field(
        default_factory=list, description="定位区域的只读参考对象 ID，不授权修改它们"
    )
    delete_ids: list[str] = Field(default_factory=list)
    field_permissions: dict[str, list[Literal["x", "y", "z", "rot", "w", "d", "h", "color"]]] = (
        Field(
            default_factory=dict,
            description="每个目标本次获准修改的字段。移动只给 x/y，旋转给 rot，不额外授权尺寸或颜色",
        )
    )
    additions: list[Addition] = Field(default_factory=list)
    operations: list[ExactOperation] = Field(
        default_factory=list,
        max_length=100,
        description="已完成解析、可由代码直接执行的精确编辑；无法完整解析时留空",
    )
    area: Literal["local", "room"] = "local"
    skillSelection: SkillSelection = Field(default_factory=SkillSelection)

    @model_validator(mode="after")
    def consistent_authorization(self):
        if self.status != "ready":
            return self
        if any(id not in self.target_ids for id in self.delete_ids):
            raise ValueError("删除 ID 必须同时出现在 target_ids 和 delete_ids，不能仅填 delete_ids")
        if not self.target_ids and not self.additions:
            raise ValueError("ready 需要明确目标或新增请求；不明确请返回 clarify")
        if any(id not in self.target_ids for id in self.field_permissions):
            raise ValueError("字段授权不能超出 target_ids")
        if any(
            id not in self.delete_ids and not self.field_permissions.get(id)
            for id in self.target_ids
        ):
            raise ValueError("非删除目标需要明确字段授权；只作参考的对象放 reference_ids")
        operation_targets = {operation.target_id for operation in self.operations}
        if not operation_targets.issubset(set(self.target_ids)):
            raise ValueError("精确操作目标必须已经获得目标授权")
        for operation in self.operations:
            if operation.action == "delete":
                if (
                    operation.target_id not in self.delete_ids
                    or operation.values
                    or operation.deltas
                ):
                    raise ValueError("删除精确操作必须对应删除授权且不能带字段")
            elif not operation.values and not operation.deltas:
                raise ValueError("更新精确操作至少需要一个绝对值或相对变化")
            if set(operation.values) & set(operation.deltas):
                raise ValueError("同一字段不能同时给绝对值和相对变化")
        return self


class AssetChoice(StrictModel):
    request_index: int = Field(ge=0)
    key: str
    reason: str


class AssetSupplement(StrictModel):
    key: str = Field(min_length=1, max_length=64)
    count: int = Field(default=1, ge=1, le=4)
    layer: Literal["L1_major", "L2_core_device", "L3_decor"] = "L2_core_device"
    preferredHostKey: str | None = Field(default=None, max_length=64)
    reason: str = Field(min_length=1, max_length=200)


class ForgeAssetRequest(StrictModel):
    conceptName: str = Field(min_length=1, max_length=80)
    englishVisualPrompt: str = Field(min_length=4, max_length=300)
    category: str = Field(default="decor", max_length=40)
    targetWidthMm: int = Field(default=420, ge=60, le=3200)
    targetDepthMm: int = Field(default=360, ge=60, le=3200)
    targetHeightMm: int = Field(default=380, ge=50, le=2600)
    placement: Literal["floor", "surface"] = "surface"
    preferredHostKey: str | None = Field(default=None, max_length=64)
    fallbackCatalogKey: str = Field(default="tableVase", max_length=64)
    sourceQuote: str = Field(default="", max_length=120)


class AssetSelection(StrictModel):
    choices: list[AssetChoice]
    candidate_keys: list[str] = Field(default_factory=list, max_length=25)
    supplements: list[AssetSupplement] = Field(default_factory=list, max_length=6)
    forgeRequests: list[ForgeAssetRequest] = Field(default_factory=list, max_length=2)


class Patch(StrictModel):
    x: FiniteFloat | None = None
    y: FiniteFloat | None = None
    z: FiniteFloat | None = None
    rot: FiniteFloat | None = None
    w: FiniteFloat | None = Field(default=None, ge=1, le=50000)
    d: FiniteFloat | None = Field(default=None, ge=1, le=50000)
    h: FiniteFloat | None = Field(default=None, ge=1, le=50000)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    parentObjectId: str | None = Field(default=None, min_length=1, max_length=200)
    placement: Literal["floor", "surface", "wall", "ceiling"] | None = None


class CreateEdit(StrictModel):
    type: Literal["create"]
    key: str
    values: Patch


class UpdateEdit(StrictModel):
    type: Literal["update"]
    id: str
    values: Patch


class DeleteEdit(StrictModel):
    type: Literal["delete"]
    id: str


class PlaceAssetPatch(StrictModel):
    x: FiniteFloat
    y: FiniteFloat
    z: FiniteFloat | None = None
    rot: FiniteFloat | None = None
    placement: Literal["floor", "surface"] = "floor"
    parentObjectId: str | None = Field(default=None, min_length=1, max_length=200)


class PlaceAssetEdit(StrictModel):
    type: Literal["placeAsset"]
    assetId: str = Field(min_length=1, max_length=200)
    values: PlaceAssetPatch


Edit = Annotated[
    CreateEdit | UpdateEdit | DeleteEdit | PlaceAssetEdit, Field(discriminator="type")
]


class ActivityGroupProposal(StrictModel):
    name: str = Field(min_length=1, max_length=100)
    memberIds: list[str] = Field(min_length=1, max_length=50)


class Proposal(StrictModel):
    summary: str = Field(max_length=200)
    edits: list[Edit] = Field(min_length=1, max_length=100)
    activityGroups: list[ActivityGroupProposal] = Field(default_factory=list, max_length=100)


class ReviewIssue(StrictModel):
    object_ids: list[str]
    description: str


class Review(StrictModel):
    passed: bool
    summary: str
    issues: list[ReviewIssue]


FloorplanFunctionalArea = Literal[
    "living",
    "dining",
    "kitchen",
    "bedroom",
    "bathroom",
    "entry",
    "balcony",
    "storage",
    "circulation",
    "study",
    "utility",
    "multipurpose",
    "other",
]


class FloorplanScope(StrictModel):
    roomSelection: Literal["all_visible", "functional_areas"] = "all_visible"
    functionalAreas: list[FloorplanFunctionalArea] = Field(default_factory=list, max_length=13)
    excludeFunctionalAreas: list[FloorplanFunctionalArea] = Field(
        default_factory=list, max_length=13
    )


class TaskInput(StrictModel):
    requestId: str = Field(min_length=1, max_length=200)
    input: str = Field(min_length=1, max_length=4000)
    selectedIds: list[str] = Field(default_factory=list, max_length=20)
    allowedRoomIds: list[str] = Field(default_factory=list, max_length=20)
    mode: Literal[
        "edit",
        "interactive_action",
        "photo_to_scene",
        "generate_rectangular",
        "reconstruct_floorplan",
        "repair_layout",
    ] = "edit"
    imageId: str | None = Field(default=None, min_length=1, max_length=200)
    assetId: str | None = Field(default=None, min_length=1, max_length=200)
    hostId: str | None = Field(default=None, min_length=1, max_length=200)
    floorplanScope: FloorplanScope | None = None


class ResumeInput(StrictModel):
    requestId: str = Field(min_length=1, max_length=200)
    input: str = Field(default="", max_length=4000)
    selectedIds: list[str] = Field(default_factory=list, max_length=20)
