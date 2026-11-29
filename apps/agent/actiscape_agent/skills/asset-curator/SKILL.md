---
name: asset-curator
description: 通用资产策展与三层选品技能：确保每个房间在资产阶段配齐 L1 主功能大件、L2 核心设备与台面功能件、L3 软装收纳氛围件，优先命中高精 Hero GLB，并只在目录真缺失用户明确点名的长尾物件时触发实时同步 3D 锻造。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.review；作为资产阶段通用约束自动叠加，不直接写正式场景。
metadata:
  version: 0.1.0
  status: verified
  level: structure
  owner: core
  kind: modifier
  activation: active
  judgement_refs: J-ASSET-02,J-COL-01,J-COL-02,J-PROP-01,J-STY-01,J-STY-02,J-STY-03,J-VER-01,J-VER-02
---

# 策展型资产选品与三层补全

> v1 接入说明：本 Skill 为通用资产选品约束，不直接写正式场景。所有选品、补全与长尾锻造均经由真实目录检索与候选预检门禁落地。

## 什么时候用

✅ 适用：
- 任意空白房间生成或已有房间软硬装改造的 `assets` 选品阶段；
- 需要核查领域核心设备是否齐全（如电竞房必配双屏电脑+电竞桌+主机+电竞椅+音箱，健身房必配器械+瑜伽垫+穿衣镜，婴儿房必配婴儿床+尿布台，宠物家庭配猫爬架/宠物窝）。

❌ 不适用：
- 仅做几何平移/旋转微调而不涉及新增或替换资产的局部修正任务。

## 怎么做

**第 1 步 · 三层完整性核查（L1 / L2 / L3）**
对照当前房型主 Skill，逐层检查待选清单是否齐备：
- **L1 主功能大件**：决定房间身份的核心载体（如电竞桌+电竞椅、床+衣柜、沙发+电视柜、动感单车+哑铃架、洗烘套装+洗衣柜）；
- **L2 核心设备与台面功能件**：赋予空间真实使用场景的关键设备（如电竞房的双屏显示器键鼠套装 `dualMonitorSetup` + 侧透主机 `pcTower` + 监听音箱 `studioSpeaker`；书房的 `laptop` / `desktopMonitor` + `deskLamp`；厨房的 `cabWall` + `hood` + `coffeeMachine`），并明确标注 `preferredHostKey`；
- **L3 软装收纳与氛围件**：窗帘 `curtain`、地毯 `rug`（适老模式豁免）、展示柜/洞洞板/绿植/挂画/氛围灯柱等。若上游清单遗漏核心层，使用 `supplements` 主动补全（单次最多补 6 项，避免堆砌拥挤）。

**第 2 步 · 语义精准匹配与 Hero GLB 审美优先**
使用 `catalog.search` 批量检索语义标签与同义词，优先选择 `matchConfidence == "high"` 且拥有风格匹配 Hero GLB（`heroModels` 非空且无 `excludeStyles` 冲突）的目录 key [J-STY-01] [J-STY-02]。禁止把通用基础款当成领域专精件敷衍了事（例如电竞房不得用普通餐桌/影音沙发替代 `gamingDesk` + `gamingChair` + `dualMonitorSetup`）[J-ASSET-02]。

**第 3 步 · 尺度比例与宿主承载对齐**
核对每件资产真实毫米尺寸与空间净面积比例 [J-PROP-01]：台面件（显示器、笔记本、音箱、台灯、咖啡机、黑胶唱片机、小盆栽）必须确保房间内已选定合法台面宿主（`gamingDesk` / `desk` / `lDesk` / `coffeeTable` / `diningTable` / `changingTable` / `laundryCabinet` / `cabLine`）；墙面件（洞洞板、装饰画、镜柜、吊柜）须匹配实墙可用跨度。

**第 4 步 · 长尾缺件实时同步 3D 锻造判定**
仅当**用户原话明确点名**某具体物品、且 `catalog.search` 对扩展目录返回 `matchConfidence` 为 `low` 或 `none` 时，才将该物品加入 `forgeRequests`（单次任务最多 2 件），填写精确的中文概念名、白底棚拍英文视觉描述、真实估算毫米长宽高、`placement`（`floor` 或 `surface`）、`preferredHostKey` 以及兜底目录 `fallbackCatalogKey`。严禁对目录中已有高置信匹配的常见家具发起重复锻造。

## 依赖什么

| 能力 | 用途 |
| --- | --- |
| `scene.read` | 读取房间面积、门窗、已有家具与台面宿主 |
| `catalog.search` | 检索 298 项扩充目录、语义标签与 Hero GLB 卡片 |
| `candidate.review` | 核对最终资产组合是否齐全、无风格串戏、无尺度失调 |

## 怎么验证

- 房间主 Skill 要求的核心 L1/L2 资产全部落地，无“电竞房没电脑”“健身房没器械”等语义空洞；
- 所有目录选品均为真实 key，所有长尾 `forgeRequests` 均来自用户显式点名且不超过上限；
- `candidate.review` 通过，色彩材质与主风格一致 [J-COL-01] [J-COL-02] [J-STY-03] [J-VER-01] [J-VER-02]。

## V6 场景材质色板协调与 L3 软装氛围包规则
- **色板协调（Palette Tone）**：同一房间内选品保持材质色调一致——电竞房优先 `dark-tech`（深色桌/黑玻璃手办柜/胡桃木声学墙板 `acousticPanel`/深灰地毯），健身房优先 `sport-minimal`（绝不配客厅白地毯，保留 `yogaMat` + `airPurifier` + `wallClock` + `mirror`），母婴房优先 `cream-soft`（`babyPlayMat` 替代地毯）。
- **L3 软装氛围补齐**：在不过载的前提下，优先为垂类空间补齐至少 2 件墙面/桌面/角落层次软装：
  - 电竞房：`wallPegboard` / `acousticPanel`、`rgbLightBar`、`deskLamp`、`consoleDock` 或 `wallClock`；
  - 家庭健身房：`mirror`（落地全身镜）、`airPurifier`（立式净化器）、`wallClock`（运动挂钟）、`plant`；
  - 卧室/书房/客厅：`wallArt`/`wallClock`、台灯/落地灯、书堆/绿植，避免大面积素白空墙。
- **长尾锻造去重**：当某具体物件列入 `forgeRequests` 进行 V100 实时锻造时，系统在锻造成功后会自动剔除对应兜底占位 key，严禁在 `supplements` 中再重复添加同位小摆件（如 `tableVase`）。
