<div align="center">
  <img src="docs/assets/readme/hero_banner.png" alt="演境 ActiScape — 北京师范大学人工智能学院 BnuAgent 团队开源作品" width="100%" />

  <h1>演境 ActiScape</h1>
  <h3>面向鸿蒙智家与「好房子」营造的多智能体 3D 空间设计系统</h3>

  <p>
    <b>北京师范大学人工智能学院（School of Artificial Intelligence, Beijing Normal University） | BnuAgent 团队原创开源作品</b><br />
    <i>第十一届华为 ICT 大赛中国创新赛（AgentArts 智能体赛道）参赛项目</i>
  </p>

  <p>
    <a href="README.md"><img src="https://img.shields.io/badge/文档-简体中文-0F766E?style=flat-square" alt="简体中文" /></a>
    <a href="README_EN.md"><img src="https://img.shields.io/badge/Docs-English-1E3A8A?style=flat-square" alt="English" /></a>
    <a href="https://ai.bnu.edu.cn/"><img src="https://img.shields.io/badge/Institution-北京师范大学人工智能学院-122B4E?style=flat-square" alt="北京师范大学人工智能学院" /></a>
    <a href="#sec-team"><img src="https://img.shields.io/badge/Team-BnuAgent-B46218?style=flat-square" alt="BnuAgent" /></a>
    <a href="https://github.com/xixi501/3D-design-agent/releases"><img src="https://img.shields.io/badge/Release-v1.0.0--ict-15803D?style=flat-square" alt="v1.0.0-ict" /></a>
    <a href="#sec-agentarts"><img src="https://img.shields.io/badge/Huawei_Cloud-AgentArts_ARM64_v9-BE122C?style=flat-square" alt="Huawei Cloud AgentArts" /></a>
    <a href="deploy/agentarts-minimal/README.md"><img src="https://img.shields.io/badge/Protocol-MCP_2025--03--26_%2B_Studio_A2A-0D9488?style=flat-square" alt="MCP & A2A" /></a>
    <a href="deliverables/agentarts-kb-a2a/README.md"><img src="https://img.shields.io/badge/RAG-盘古向量知识库_(41条国标)-C2410C?style=flat-square" alt="盘古向量知识库" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563EB?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    <a href="#sec-demos"><b>实机动态演示</b></a> |
    <a href="#sec-highlights"><b>核心技术突破</b></a> |
    <a href="#sec-arch"><b>系统架构设计</b></a> |
    <a href="#sec-showcase"><b>多业态实景展示</b></a> |
    <a href="#sec-delivery"><b>工程与平板交付</b></a> |
    <a href="#sec-agentarts"><b>华为云 AgentArts 底座</b></a> |
    <a href="#sec-benchmarks"><b>基准评测数据</b></a> |
    <a href="#sec-quickstart"><b>快速启动</b></a> |
    <a href="#sec-team"><b>研发团队</b></a>
  </p>
</div>

---

## 项目简介

**演境 ActiScape** 是由**北京师范大学人工智能学院 BnuAgent 团队**自主研发并开源的多智能体三维空间设计与连续时空数字孪生工作台。围绕国家「安全、舒适、绿色、智慧」好房子建设需求与**华为鸿蒙智家**空间智能化落地场景，系统打通了从**四源异构三维重建**（自然语言、2D 户型图、华为手机鸿蒙 Remy 3DGS 高斯点云、多视角实物照片）、**局部零漂移交互编辑（`EditScope`）**、**可执行活动单元（`XAU`）四维时空推演**到**工程级无损交付**的完整闭环。

不同于仅输出静态平面效果图或仅做单帧包围盒摆放的传统生成式方案，演境将空间合理性检验推进到**连续时间与人体行为维度**：在动工之前，系统即可按居住者画像编排一日生活时间剧本，驱动虚拟化身把家“先住一遍”，同步完成门柜全开合包络核验、7 度地震高柜倾覆动力学对比以及华为全屋智能中控屏 S2 的 60GHz 毫米波雷达盲区与 2700K 起夜暖光联动预演。

---

## 最新动态

- **[2026-12]** 发布 **`v1.0.0-ict` 正式开源版本**：华为云 **AgentArts 智能体平台**（西南-贵阳一 `cn-southwest-2`）完成 `actiscape-apikey` **ARM64 运行时 v9**、IAM `V11-HMAC-SHA256` 签名 **MCP 工具网关**、**盘古向量知识库**（41 条国标规范切片）与 Studio 原生 **A2A 采购顾问子智能体**全链路在线闭环，近 30 天累计调度 **591 万 Tokens**，在线成功率 **99.07%**。
- **[2026-12]** 发布**双层演进 Harness** 与 **从静态活动单元（AU）到可执行活动单元（XAU）** 的连续时空推演内核，支持虚拟化身距离场 `A*` 动态试住、7 度地震刚体防倒与 60GHz 雷达三维射线遮挡场仿真。
- **[2026-11]** 打通四源异构三维建模入口与 **Tesla V100 GPU 三维资产锻造服务**（`rembg` 前景分割 + 开源 `Hunyuan3D-2 / 2mv` + `QEM` 二次误差网格减面 96%），支持自定义实物模型直接入场交互。

---

<a id="sec-demos"></a>

## 实机动态演示

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/readme/demo_build_and_edit.gif" alt="四源建模、二三维同步与 EditScope 零漂移局改" width="100%" />
      <br />
      <b>四源生成 + 2D/3D 实时联动 + EditScope 单件局改</b>
      <br />
      <sub>一句话生成宋韵三居并点亮同机位实景光影；3D 拖拽二维实时同步；自然语言局改单件家具，其余 65 件原位零漂移。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/readme/demo_spatiotemporal_twin.gif" alt="XAU 连续时空试住、7度地震防倒与鸿蒙智家雷达孪生" width="100%" />
      <br />
      <b>XAU 连续时空试住 + 7 度地震推演 + 鸿蒙雷达光场</b>
      <br />
      <sub>虚拟化身沿一日生活剧本把家先住一遍；左未加固高柜倾倒 vs 右墙锚稳立；60GHz 雷达联动 2700K 暖光沿步态渐亮。</sub>
    </td>
  </tr>
</table>

---

<a id="sec-highlights"></a>

## 核心技术突破

| 对比维度 | 传统三维家装软件 | 单次大模型 / 静态 AI 生成方案 | 演境 ActiScape（北京师范大学 BnuAgent） |
| :--- | :--- | :--- | :--- |
| **三维输入模态** | 依赖人工 CAD 描图建模，耗时数小时 | 仅支持文本或生成不可编辑的平面死图 | **自然语言 / 2D 户型图 / 鸿蒙 Remy 3DGS 点云 / 实物照片**四源统一编译至 `0.01 mm` 参数化三维场景 |
| **局部修改稳定性** | 需手工逐件挪动并检查尺寸冲突 | 缺乏作用域隔离，改单件极易整屋重排漂移 | **`EditScope` 事务白名单 + SHA-256 状态摘要**，刚体微调约 `0.35 s` 直通执行，非目标家具 **94.0% 零误改** |
| **空间合理性检验** | 仅靠设计师肉眼查验静态平面间距 | 仅做静态单帧包围盒防重叠，漏检率高 | **`AU → XAU` 连续时空四维推演**：门柜开合扫掠 + 生活剧本 `A*` 试住 + 7 度地震倾覆 + 60GHz 雷达三维遮挡场 |
| **跨户型经验进化** | 完全依赖人工记忆，无法自动复用 | 无持久记忆或直接拼长提示词引发干扰 | **双层演进 Harness**：按「居住者画像 × 房型原型」提炼习惯，经历史户型几何回归门禁后晋升为结构化 Skill 补丁 |
| **华为软硬件生态** | 无原生云端智能体与全屋设备耦合 | 脱离真实传感器视场与国标规范约束 | 深度融合 **华为云 AgentArts + 盘古向量 RAG + 鸿蒙 Remy 点云 + 全屋中控 S2 雷达孪生 + MatePad 漫游谈单** |
| **工程交付闭环** | 效果图与施工预算表割裂 | 无法输出精确尺寸图纸与仿真器资产 | 一键无损导出 **六章 PDF 交付方案书、毫米级 AutoCAD `.dxf`、整屋 `1:1` 标准 `.glb` 与具身智能 `MuJoCo (.xml)`** |

---

<a id="sec-arch"></a>

## 系统架构设计

### 1. 全栈系统拓扑与双层演进 Harness

<div align="center">
  <img src="docs/assets/readme/architecture_fullstack.png" alt="演境 ActiScape 全栈系统架构与双层 Harness" width="100%" />
</div>

演境采用**端云分离、权威场景服务裁决、双层演进 Harness 协同**的工程架构：

1. **内层 Harness（当次生成的确定性几何与时空安全门禁）**：由权威场景服务 [`apps/service`](apps/service/README.md) 与纯函数几何内核 [`packages/scene-core`](packages/scene-core/README.md) 构成。每次 AI 编辑前先编译冻结 `EditScope`（锁定目标白名单、可改属性掩码与房间边界）；落位方案必须通过 `SAT-OBB` 有向包围盒防穿模、台面支撑有向无环图（DAG）、门扇柜门旋转抽拉动态包络及 `XAU` 时空寻路核验，检出冲突则按 **「消解挡门 → 消除碰撞 → 优化遮窗与通道」** 优先级定向回退微调（最多 3 轮），最后核对乐观版本号与受保护状态 SHA-256 摘要原子落库。
2. **外层 Harness（跨户型的结构化空间经验自演化闭环）**：系统不依赖不稳定的在线参数微调，而是构建离线受控的符号规则演化闭环。外层从用户有效的 2D/3D 手动拖拽调整与多轮冲突修复轨迹中剥离单次偶然偏移，按 **「居住者画像 × 房型空间原型」** 双维度提炼通道净宽、门前留白与高柜靠墙等空间先验；候选规则必须在历史户型回归集上重跑内层动静态校验（确保零新增碰撞与零挡门），达标后自动晋升为结构化 `Skill` 补丁反哺后续新户型设计。**安全红线：外层只收紧偏好先验，绝不放宽内层几何安全底线。**

---

### 2. 六大专职 Agent 最小权限接力、42 项领域 Skill 与 `AU → XAU` 时空推演

<div align="center">
  <img src="docs/assets/readme/architecture_agents_xau.png" alt="六大专职 Agent 流水线、42项领域 Skill 与 AU-XAU 时空推演机制" width="100%" />
</div>

为杜绝单一全能大模型在复杂三维场景中“越权乱改家具”与“长提示词规则互相干扰”，系统基于 `LangGraph`（详见 [`apps/agent/README.md`](apps/agent/README.md)）将内层智能体拆分为**确定性快路径 + 六大最小权限专职 Agent**，严格遵循 **「先定房间外壳与功能清单 → 再按真实尺度检索模型 → 编译冻结 `EditScope` 白名单 → 求解精确坐标与生活剧本 → 只读时空审查与分路回退」** 的真实代码流水线：

| 阶段 / 角色 | 代码模块定位 | 核心职责与输入 | 输出契约与最小权限边界 |
| :--- | :--- | :--- | :--- |
| **确定性快路径** | `exact_edits.py` | 拦截明确数值型刚体微调（单件平移、旋转、改色、开关门灯） | 绕过大模型推理，直通底层几何代码计算（**约 `0.35 s` 完成**） |
| **角色 01 主控规划与路由 Agent** | `workflow.py` / `generation_flow.py` | 解析自然语言需求与居住者画像；无图纸时整体规划单室/多房/复式建筑外壳与待配清单；局部改图时锁定目标 ID | 冻结房间外壳与品类清单，准备授权范围，不直接写家具坐标 |
| **角色 02 结构重建 Agent** | `floorplan_flow.py` / `remy-ply-slicer.ts` | 面向 2D 户型图执行墙色掩膜、`≤130 px` 断口闭合与毫米尺寸链比例标定（误差 `≤1 mm`）；面向鸿蒙 Remy 点云执行 `1.2–2.1 m` 高程切片与正交墙体拟合 | 输出闭合正交墙体、门窗洞口与房间多边形外壳 |
| **角色 03 视觉感知 Agent** | `vision_client.py` / `floorplan_vision/` | 识别上传图纸中的家具符号、朝向与主从围合聚类关系 | 输出结构化待匹配品类清单，不越权修改墙体结构 |
| **角色 04 资产检索 Agent** | `catalog_search.py` / `asset-service` | 依据建好的房间尺寸，从 **266 项可交互标准目录、PolyHaven PBR 写实资产与拍照重建 3D 模型库**中匹配具体模型与真实毫米尺寸 | 仅返回精简候选资产池（`≤25` 项），无新增家具时自动跳过 |
| **角色 05 活动单元设计 Agent** | `multiroom_generator.py` / `au-xau.ts` | 在冻结的 `EditScope` 白名单内划分通行主走廊，按**静态活动单元（AU）**求解主从家具围合坐标与台面吸附高程，并结合居住者画像编排 **`XAU` 一日生活时间剧本** | 仅允许写入 `EditScope` 开放字段，任何越权写操作由服务端直接拒绝 |
| **角色 06 空间与视觉审查 Agent** | `edit_execution.py` / `safety-audit.ts` | 联合俯视图与 `45°` 斜视快照执行动静态体检：核验防穿模、台面零悬空、门柜 `450–600 mm` 全开合包络，并驱动虚拟化身沿 `XAU` 时间剧本执行欧氏距离场多尺度 `A*` 动态试住 | **严格只读不改坐标**：摆位冲突退回角色 05 微调；模型尺寸过大退回角色 04 换选紧凑规格 |

#### 四类核心三维重建与空间布局算法

- **四源三维重建管线**：覆盖自然语言建筑外壳拓扑生成、2D 户型图连通域墙体提取与尺寸链线性回归标定、华为鸿蒙 **Remy 3DGS 点云** `1.2–2.1 m` 水平高程切片去噪建壳，以及 `rembg` 前景分割 + 开源 `Hunyuan3D-2 / 2mv` 几何纹理重建 + **二次误差度量（QEM）减面 96%**（`50 万面 → 2 万面`）与底部中心物理归一化。
- **42 项领域 Skill 三步按需筛选**：内置 **26 项空间主布局 Skill**、**10 项横断修饰 Skill** 与 **6 项全链路专项 Skill**。运行期先由代码按房型与面积初筛短名单，再由主控锁定「`1` 项主布局 + `≤2` 项横断修饰」并注入外层习惯补丁，仅在检出冲突时临时挂载 `layout-check-repair`，彻底避免全量规则塞入提示词引发干扰。
- **从静态 `AU` 到可执行 `XAU` 的连续时空四维检验**：涵盖① 门扇/柜门/抽屉旋转抽拉动态包络与 `Ø1500 mm` 轮椅回转圆；② `50 mm` 欧氏距离场 + `260 / 320 / 425 mm` 多尺度膨胀半径 `A*` 生活剧本动态试住；③ Housner 7 度地震细高柜摇摆防倒推演；④ 三维 `Slab` 射线与有向包围盒求交的 60GHz 雷达监护盲区与 2700K 起夜暖光联动。

<details>
<summary><b>点击展开：42 项模块化领域 Skill 完整分类清单（apps/agent/actiscape_agent/skills/）</b></summary>
<br />

| 类别 | Skill ID | 中文名称 | 核心空间约束与工程职责 |
| :--- | :--- | :--- | :--- |
| **空间主布局 (26)** | `living-dining-open` | LDK 一体大空间的分区与动线 | 30–60 m² 会客/用餐/西厨三段分区与环形主通道组织 |
| **空间主布局** | `living-dining-small` | 小空间客餐厅布置 | 8–25 m² 主墙锁定与 ≥700 mm 贯通走廊取舍 |
| **空间主布局** | `rectangular-living-reading` | 矩形客餐厅与阅读会客组合 | 保留净尺寸门窗，生成可确定性核验的会客阅读成组布局 |
| **空间主布局** | `master-bedroom` | 主卧：睡眠区、收纳与梳妆取舍 | 10–20 m² 床侧双通道与衣柜双开门柜前净空优先规划 |
| **空间主布局** | `guest-bedroom` | 次卧 / 客房布置 | 6–14 m² 临住/长住模式切换及门扇窗帘避让 |
| **空间主布局** | `kids-room` | 儿童房：成长性、安全与学习区 | 睡眠/学习/活动三组解耦与高柜防撞安全净空 |
| **空间主布局** | `nursery` | 婴儿房 / 月嫂房 | 婴儿床双侧 600 mm 照护通道、避风口与单手操作尿布台 |
| **空间主布局** | `home-office` | 书房 / 居家办公 | 屏幕 90° 侧光防眩、窗帘暖气留白与座椅后退起身净空 |
| **空间主布局** | `tea-room` | 茶室 / 东方雅集静区 | 远离主动线、坐席不对门不背窗与茶台主客围合 |
| **空间主布局** | `kitchen-line-l-u` | 一字 / L / U 形厨房布置 | 按开间选型，洗切炒操作三角、吊柜避窗与开门防撞 |
| **空间主布局** | `dining-island` | 餐厨一体与中岛 | 岛台对橱柜双人错身净宽与餐岛并台/分离拓扑 |
| **空间主布局** | `bathroom-standard` | 卫生间干湿分离与洁具排布 | 排水立管约束下马桶、淋浴房与浴室柜前操作净空 |
| **空间主布局** | `entry-storage` | 玄关 / 过道与入户收纳 | 开门→落尘→换鞋→挂衣动线与 ≥450 mm 鞋柜开门净空 |
| **空间主布局** | `balcony-laundry` | 生活阳台与家政 | 洗烘叠放/并排决策、机器前操作面与晾晒净高 |
| **空间主布局** | `utility-storage` | 家政间 / 储藏间 | 洗烘/清洁/囤货三区分行与 400/600 mm 柜深适配 |
| **空间主布局** | `tatami-multipurpose` | 榻榻米 / 多功能房 | 地台占比、上翻/侧抽开启净空与台阶通道留白 |
| **空间主布局** | `studio-micro` | 开间 / 一居多功能合一 | 20–40 m² 睡眠>收纳>会客>工作优先级与软隔断 |
| **空间主布局** | `gaming-room` | 电竞房 / 游戏空间 | 700 mm 深桌面、60–80 cm 双屏视距与侧光声学排布 |
| **空间主布局** | `media-room` | 影音 / 家庭娱乐室 | 屏幕对角线 × 1.2–1.6 视距、环绕声轴线与遮光控制 |
| **空间主布局** | `home-gym` | 健身角 / 家庭健身房 | 器械后 1.0 m / 侧 0.5 m 安全缓冲区与镜面正对空地 |
| **空间主布局** | `villa-ground-floor` | 独栋别墅首层 | 公共会客与家政服务双动线分离、垂直交通核靠边不挡光 |
| **空间主布局** | `duplex-vertical-circulation` | 双层复式楼梯净空与垂直动线 | 120–400 m² 复式挑空、梯段上下口缓冲平台与公私分区 |
| **空间主布局** | `office-workstation` | 研发办公工位与会议室 | 1400×700 mm 标准工位阵列与 ≥900 mm 东西向主走廊 |
| **空间主布局** | `commercial-flagship-showroom` | 鸿蒙商业体验展厅与智慧办公 | 迎宾→沉浸体验舱→智慧协作→开放工位环形商业动线 |
| **空间主布局** | `medical-rehab-accessibility` | 医养康复病区无障碍与雷达守护 | 强制 Ø1500 mm 轮椅回转圆、≥1200 mm 护理通道与顶装跌倒监护 |
| **空间主布局** | `university-ai-lab-layout` | 高校 AI 与具身智能实训空间 | 双排实验台 ≥1400 mm 通道、器材台面吸附与演练净空区 |
| **横断修饰 (10)** | `aging-friendly` | 适老化无障碍增强 | GB 50763 通道 ≥800 mm、零高差、床卫转移位与起夜柔光 |
| **横断修饰** | `seismic-nonstructural-anchor` | 7/8 度抗震区高柜防倾覆墙锚 | 对标 GB 50011 §13.2 自动识别高宽比超限高柜并配防倒角码 |
| **横断修饰** | `harmonyos-whole-home-plc` | 鸿蒙全屋智能 PLC 与声光传感组网 | 规划华为 PLC 主机、中控屏 S2、60GHz 雷达与空间音频点位 |
| **横断修饰** | `agentarts-a2a-bom-advisor` | AgentArts 跨智能体选型与预算配单 | 通过华为云 A2A 协议联动采购子智能体核算五金与智家清单 |
| **横断修饰** | `embodied-mujoco-scene-export` | MuJoCo 具身智能物理仿真导出规范 | 校验门柜铰链可动关节、刚体碰撞箱与传感器位点一致性 |
| **横断修饰** | `asset-curator` | 策展型资产选品与三层补全 | 按 L1 主家具 / L2 核心设备 / L3 软装台面件三层配齐 |
| **横断修饰** | `lighting-color` | 照明分层与色温联动 | 环境/任务/重点三层布光与餐桌吊灯、阅读落地灯对位 |
| **横断修饰** | `style-coherence` | 全屋材质与色彩统一 | 60-30-10 配色法则、主材 ≤3 种实现硬软装风格收敛 |
| **横断修饰** | `pet-friendly` | 养宠家庭人宠动线分流 | 猫爬架避窗帘带、清洁点与餐厨主动线隔离 |
| **横断修饰** | `rental-makeover` | 出租房可逆轻改造 | 零拆改可复原约束下的三档预算软装与微布局优化 |
| **全链路专项 (6)** | `universal-spatial-base` | L0 通用空间几何与物理公理底座 | 全阶段强制挂载：毫米坐标、旋转宽深互换、门洞净空底线 |
| **全链路专项** | `floorplan-intake` | 户型图 / 自然语言需求进场确认 | 整理空间要素表、容量可行性预判与缺失假设清单 |
| **全链路专项** | `floorplan-reconstruction` | 2D 户型图正交结构与家具忠实复现 | 墙线闭合、尺寸链标定与全部可见房间目录家具还原 |
| **全链路专项** | `photo-object-import` | 实物照片转 3D 入场与台面摆放 | 单/多视角照片异步建模、物理尺寸标定与支撑面落位 |
| **全链路专项** | `social-reading-zone` | 功能活动单元分组与局部精调 | 声明活动单元边界，仅对目标功能组执行无漂移局部重排 |
| **全链路专项** | `layout-check-repair` | 冲突分级诊断与有界修复（≤3 轮） | 按挡门→碰撞→遮窗与过道偏窄顺序逐轮定向消解几何冲突 |

</details>

---

<a id="sec-showcase"></a>

## 多业态三维空间与实景光影对齐展示

通过**相机视锥可见性几何裁剪**与深度结构锁定的同机位渲染管线，演境实现了 `0.01 mm` 参数化三维结构与照片级建筑光影实景图的严格空间对齐，覆盖现代轻奢大平层、东方宋韵茶室、阳光套间主卧、鸿蒙居家运动康养、干湿分离卫浴及智慧研发办公等多元空间：

<div align="center">
  <img src="docs/assets/readme/showcase_6scenes.jpg" alt="演境 ActiScape 六大典型场景 3D 结构与同机位实景渲染对照" width="100%" />
</div>

---

<a id="sec-delivery"></a>

## 全链路工程方案册与华为 MatePad 现场交付

空间方案通过连续时空体检定稿后，系统直接打通施工交底、智能配单、跨端漫游与多格式三维导出：

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/readme/delivery_proposal_book.jpg" alt="六章空间设计交付方案册（含主材色号、平面尺寸、动线检验与全屋智能预算）" width="100%" />
      <br />
      <b>一键生成六章 PDF 空间设计交付方案册</b>
      <br />
      <sub>自动汇总天地墙主材色号、毫米级平面尺寸、动线与防倒检验结论、同机位实景图及鸿蒙智家与防震五金精确预算单。</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/readme/matepad_roaming.jpg" alt="华为 MatePad Pro 真机触控三维漫游与现场谈单" width="100%" />
      <br />
      <b>华为 MatePad 真机触控漫游与多格式无损导出</b>
      <br />
      <sub>支持平板端流畅剖切漫游与自然语言当面改图；同时一键导出整屋 <code>1:1</code> 标准 <code>.glb</code>（对接 Unity / VR）、AutoCAD <code>.dxf</code> 施工图与 <code>MuJoCo (.xml)</code>。</sub>
    </td>
  </tr>
</table>

---

<a id="sec-agentarts"></a>

## 华为云 AgentArts 与鸿蒙智家全栈协同

本项目在**华为云 AgentArts 智能体平台（西南-贵阳一 `cn-southwest-2`）**完成了全组件生产级上线，并与华为终端硬件形成端云闭环：

<div align="center">
  <img src="docs/assets/readme/agentarts_cloud_proof.jpg" alt="华为云 AgentArts 四大在线组件实机运行实证（已脱敏）" width="100%" />
</div>

| 华为生态层级 | 在线实例 / 核心组件 | 技术实现与实测指标 |
| :--- | :--- | :--- |
| **AgentArts 智能体运行时** | `actiscape-apikey` (`Latest → v9`) | 华为云 SWR **ARM64 容器镜像** `v0.10.1-ict` 独享规格托管 `LangGraph` 六智能体与 42 项领域 Skill；近 30 天在线调用 **591 万 Tokens**，成功率 **99.07%** |
| **AgentArts MCP 工具网关** | `actiscape-tools` (`MCP 2025-03-26`) | 实现华为云 **IAM `V11-HMAC-SHA256` 签名**、HKDF 密钥派生与 `text/event-stream` JSON-RPC 帧解析，挂载 8 项三维空间几何体检与照片转 3D 工具 |
| **盘古国标向量知识库 RAG** | `actiscape-safety-standards` | 基于 `pangu_embedding` 与 `pangu_rerank` 构建《无障碍设计规范》GB 50763、《住宅设计规范》GB 50096、非结构构件抗震及鸿蒙传感器规范共 **41 条权威切片**，Top-1 命中相关性 **0.90–0.99** |
| **Studio 原生 A2A 子智能体** | `actiscape-procurement-advisor` | 由 `DeepSeek-V4.1-Flash` 在线驱动，通过跨智能体 **Agent-to-Agent（A2A）强类型 JSON 契约**实时生成防倾倒五金与鸿蒙智家设备精确配单 |
| **鸿蒙终端软硬件协同** | 鸿蒙 Remy 点云 / 中控屏 S2 / MatePad | 华为手机 **Remy 3DGS** 实景扫房入场；**全屋智能中控屏 S2** 60GHz 雷达与夜灯联动预演；**华为 MatePad** 真机触控漫游与现场谈单交付 |

---

<a id="sec-benchmarks"></a>

## 基准评测与对比实验

团队在 [`scripts/eval-v23/`](scripts/README.md) 与 `deliverables/agentarts-eval/` 下构建了可复现的多维自动化评测套件，核心实测结果如下：

| 评测专题与数据基准 | 对照基线（Baseline） | 对照组表现 | **演境 ActiScape（本项目）** | 核心增益说明 |
| :--- | :--- | :---: | :---: | :--- |
| **SceneEval-25 整屋布局零碰撞且不挡门一次合格率** | Holodeck 式单次大模型直接输出三维坐标（无内层几何门禁与回退） | 25.0% | **80.0%** | 内层动静态几何裁决 + 有界定向回退将一次可用率提升 **3.2 倍** |
| **EditScope 单件局改非目标家具零漂移率（50 组指令）** | 无 `EditScope` 全场景重生成基线 | 34.0% | **94.0%** | SHA-256 作用域门控锁定无关家具，确定性微调开销降至全量重生成的 **约 3%** |
| **CubiCasa5K 户型图重建尺寸标定精度** | 无毫米尺寸链拟合的像素固定比例换算 | 误差 `>120 mm` | **误差 `≤1.0 mm`** | 尺寸链 OCR + 连通域墙体断口闭合精确恢复正交建筑外壳 |
| **XAU 连续时空隐患主动拦截率（30 组动态场景）** | 仅执行静态单帧 OBB 包围盒防重叠检查 | 仅检出静态穿模 | **拦截开门撞柜 / 轮椅卡阻 / 高柜倒伏 / 雷达盲区** | 提前暴露传统静态检查完全不可见的四类入住返工隐患 |
| **外层 Harness 跨未见新户型画像满足率（24 组迁移对）** | 关闭外层经验补丁的零记忆冷启动生成 | 57.9% | **74.0% (+16.1 pp)** | 跨新户型自动复用用户通道净宽、靠墙锚固与起夜留白习惯，且 **零新增碰撞** |
| **顶装 60GHz 毫米波雷达有效监护覆盖率** | 高大衣柜遮挡引发监护盲区的初始布置 | 存在显著背面盲区 | **有效覆盖率提升 2 倍以上** | 三维 `Slab` 射线求交引导高柜避让与双雷达互补布点 |

<details>
<summary><b>点击展开：各组定量实验的一键复现脚本映射（详见 scripts/README.md）</b></summary>
<br />

```bash
# 实验 A1 & A2：CubiCasa5K 2D 户型图尺寸链标定与鸿蒙 Remy 3DGS 点云高程切片消融
python3 scripts/eval-v23/exp_a1_cubicasa10.py
npx tsx scripts/eval-v23/exp_a2_remy_ablation.ts

# 实验 B & C：SceneEval-25 整屋一次合格率与 200 组物理防穿模修复压测
python3 scripts/eval-v23/exp_b_sceneeval25.py
npx tsx scripts/eval-v23/exp_c_physics_200.ts

# 实验 D：EditScope 50 组单件局部编辑零漂移率评测
node scripts/eval-v23/exp_d_editscope_v23.mjs

# 实验 E：30 组 XAU 连续时空生活剧本动态隐患拦截评测
npx tsx scripts/eval-v23/exp_e_xau_dynamic_30.ts

# 实验 F：外层演进 Harness 24 组跨未见新户型偏好迁移与几何回归验证
python3 scripts/eval-v23/run_exp_f2_24pairs_exact.py
python3 scripts/eval-v23/exp_f3_persona_and_stats.py

# 实验 G：华为云 AgentArts 在线运行时、V11 MCP 网关、盘古 RAG 与 60GHz 雷达场联调评测
npx tsx scripts/eval-v23/exp_g_huawei_ecosystem.ts
node scripts/eval-v23/exp_g3_live_health.mjs
```

</details>

---

## 仓库目录与子模块导览

每个核心子包均配备独立架构与源码导览 `README.md`，点击下表链接可直接查阅模块实现细节：

| 子模块路径 | 模块定位 | 导览文档入口 |
| :--- | :--- | :--- |
| `packages/scene-core/` | 零浏览器依赖三维几何内核（`0.01 mm` 坐标、`AU→XAU`、距离场 `A*`、防撞、地震、雷达、Remy 点云、MuJoCo） | [packages/scene-core/README.md](packages/scene-core/README.md) |
| `apps/agent/` | 多智能体核心（`LangGraph` 六大专职 Agent、42 项领域 Skill 候选池、外层经验演化 Harness） | [apps/agent/README.md](apps/agent/README.md) |
| `apps/service/` | 权威场景服务（`EditScope` 事务门控、SQLite 200 步历史、华为云 AgentArts 代理与 MCP 回调） | [apps/service/README.md](apps/service/README.md) |
| `apps/editor/` | 二三维分屏同步工作台、时空数字孪生可视化、整屋 `.glb` / `.dxf` 导出与六章交付方案册前端 | [apps/editor/README.md](apps/editor/README.md) |
| `apps/asset-service/` | GPU 三维资产锻造服务（`rembg` 去背 + `Hunyuan3D-2 / 2mv` + `QEM` 二次误差减面 96%） | [apps/asset-service/README.md](apps/asset-service/README.md) |
| `deploy/agentarts-minimal/` | 华为云 AgentArts ARM64 运行时容器镜像与 IAM `V11-HMAC-SHA256` MCP 工具网关适配器 | [deploy/agentarts-minimal/README.md](deploy/agentarts-minimal/README.md) |
| `deliverables/agentarts-kb-a2a/` | 盘古国标向量知识库语料（4 份规范 41 条切片）与 Studio 原生 A2A 采购顾问子智能体契约 | [deliverables/agentarts-kb-a2a/README.md](deliverables/agentarts-kb-a2a/README.md) |
| `scripts/` | 论文/设计书 6 组定量评测套件（`eval-v23/`）、云端打包与全链路自动化回归脚本 | [scripts/README.md](scripts/README.md) |
| `docs/` | 全栈架构说明、REST / Agent OpenAPI 契约、`EditScope` 协议、Skill 规范与运维手册中心 | [docs/README.md](docs/README.md) |

---

<a id="sec-quickstart"></a>

## 快速启动

### 1. 环境准备

- **Node.js**：`24.x`（参见 `.nvmrc`）
- **Python**：`3.11+`（用于 `apps/agent` 与 `apps/asset-service`）
- **操作系统**：Linux（Ubuntu 22.04+ 推荐）、macOS 或 Windows WSL2

```bash
# 1. 克隆仓库（GitHub 或 Gitee 国内镜像均可）
git clone https://github.com/xixi501/3D-design-agent.git
# 或国内高速克隆：git clone https://gitee.com/kxzhong/3D-design-agent.git
cd 3D-design-agent

# 2. 安装前端与场景服务依赖
npm ci

# 3. 初始化 Python 多智能体虚拟环境
npm run agent:setup

# 4. 复制环境变量模板并按需填入大模型 / 华为云 AgentArts 凭据
cp .env.example .env
```

### 2. 启动本地全栈工作台

```bash
# 同时启动权威场景服务 (:3131)、前端 3D 编辑器开发服务与本地 Agent 服务 (:3132)
npm run dev
```

生产构建与守护进程模式启动：

```bash
npm run build
bash ops/start-stack.sh
bash ops/status.sh
```

启动完成后在浏览器访问 `http://127.0.0.1:3131` 即可进入 **演境 ActiScape** 三维空间工作台；可通过 `curl http://127.0.0.1:3131/api/health` 核验场景服务、AgentArts 云端代理与三维资产服务连通状态。

### 3. 运行自动化测试与质量门禁

```bash
# 上游提取清单核验 + TypeScript 类型检查 + 160 项核心几何/EditScope/点云/导出测试
npm run test:reference
npm run typecheck
npm test

# 275 项 Python 多智能体路由、42 项 Skill 哈希锁与户型重建单元测试
npm run test:agent
```

---

<a id="sec-team"></a>

## 研发团队与作品归属

本项目为**北京师范大学人工智能学院（School of Artificial Intelligence, Beijing Normal University）** **BnuAgent** 团队原创研发成果，面向**第十一届华为 ICT 大赛中国创新赛**开源发布：

| 项目信息 | 详细归属 |
| :--- | :--- |
| **研发单位** | **北京师范大学人工智能学院**（School of Artificial Intelligence, Beijing Normal University） |
| **参赛队名** | **BnuAgent** |
| **团队成员** | **钟凯熙**（队长）、**王若涵**、**周泓庆** |
| **指导教师** | **郭建伟** 教授 |
| **开源主页** | GitHub: [https://github.com/xixi501/3D-design-agent](https://github.com/xixi501/3D-design-agent) <br /> Gitee（国内同步镜像）: [https://gitee.com/kxzhong/3D-design-agent](https://gitee.com/kxzhong/3D-design-agent) |

### 引用格式（Citation）

仓库根目录已提供标准学术引用元数据 [`CITATION.cff`](CITATION.cff)（可在 GitHub 右侧栏直接点击 **Cite this repository** 导出）：

```bibtex
@software{bnuagent2026actiscape,
  title        = {ActiScape: Multi-Agent 3D Spatial Design Workbench and Continuous Spatiotemporal Digital Twin Powered by Huawei Cloud AgentArts},
  author       = {Zhong, Kaixi and Wang, Ruohan and Zhou, Hongqing and Guo, Jianwei},
  organization = {Team BnuAgent, School of Artificial Intelligence, Beijing Normal University},
  version      = {1.0.0-ict},
  year         = {2026},
  url          = {https://github.com/xixi501/3D-design-agent}
}
```

---

## 开源许可与致谢

本项目原创架构、多智能体编排、连续时空几何内核与工程交付代码采用 [MIT License](LICENSE) 开源；早期 WebGL 画布参考层与部分第三方三维模型/材质资产遵循其原始开源协议，完整声明详见 [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md)。感谢**华为云 AgentArts 智能体平台**、**盘古大模型知识库**与**华为鸿蒙智家生态**提供的算力与技术底座支持。
