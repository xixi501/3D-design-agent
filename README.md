<div align="center">

<img src="docs/assets/readme/hero_banner.png" alt="演境 ActiScape — 北京师范大学人工智能学院 BnuAgent 团队开源作品" width="100%" />

# 演境 ActiScape

### 面向鸿蒙智家与「好房子」营造的多智能体 3D 空间设计系统

**北京师范大学人工智能学院（School of Artificial Intelligence, Beijing Normal University） | BnuAgent 团队原创开源作品**  
*第十一届华为 ICT 大赛中国创新赛（AgentArts 智能体赛道）参赛项目*

[![简体中文](https://img.shields.io/badge/文档-简体中文-0F766E?style=flat-square)](README.md)
[![English](https://img.shields.io/badge/Docs-English-1E3A8A?style=flat-square)](README_EN.md)
[![Institution](https://img.shields.io/badge/Institution-北京师范大学人工智能学院-122B4E?style=flat-square)](https://ai.bnu.edu.cn/)
[![Team](https://img.shields.io/badge/Team-BnuAgent-B46218?style=flat-square)](#研发团队与作品归属)
[![Huawei Cloud AgentArts](https://img.shields.io/badge/Huawei_Cloud-AgentArts_ARM64_v9-BE122C?style=flat-square)](#华为云-agentarts-与鸿蒙智家全栈协同)
[![MCP & A2A](https://img.shields.io/badge/Protocol-MCP_2025--03--26_%2B_Studio_A2A-0D9488?style=flat-square)](deploy/agentarts-minimal/README.md)
[![Pangu RAG](https://img.shields.io/badge/RAG-盘古向量知识库_(41条国标)-C2410C?style=flat-square)](deliverables/member3/README.md)
[![3D Kernel](https://img.shields.io/badge/3D_Engine-Three.js_%2B_Rapier3D_%2B_PathTracer-1D4ED8?style=flat-square)](docs/SCENE_ARCHITECTURE.md)

[实机动态演示](#实机动态演示) | [核心技术突破](#核心技术突破) | [系统架构设计](#系统架构设计) | [多业态实景展示](#多业态三维空间与实景光影对齐展示) | [华为云 AgentArts 底座](#华为云-agentarts-与鸿蒙智家全栈协同) | [基准评测数据](#基准评测与对比实验) | [快速启动](#快速启动) | [研发团队](#研发团队与作品归属)

</div>

---

## 项目简介

**演境 ActiScape** 是由**北京师范大学人工智能学院 BnuAgent 团队**自主研发并开源的多智能体三维空间设计与连续时空数字孪生工作台。围绕国家「安全、舒适、绿色、智慧」好房子建设需求与**华为鸿蒙智家**空间智能化落地场景，系统打通了从**四源异构三维重建**（自然语言、2D 户型图、华为手机鸿蒙 Remy 3DGS 高斯点云、多视角实物照片）、**局部零漂移交互编辑（`EditScope`）**、**可执行活动单元（`XAU`）四维时空推演**到**工程级无损交付**的完整闭环。

不同于仅输出静态平面效果图或仅做单帧包围盒摆放的传统生成式方案，演境将空间合理性检验推进到**连续时间与人体行为维度**：在动工之前，系统即可按居住者画像编排一日生活时间剧本，驱动虚拟化身把家“先住一遍”，同步完成门柜全开合包络核验、7 度地震高柜倾覆动力学对比以及华为全屋智能中控屏 S2 的 60GHz 毫米波雷达盲区与 2700K 起夜暖光联动预演。

---

## 最新动态

- **[2026-12]** 华为云 **AgentArts**（西南-贵阳一 `cn-southwest-2`）生产底座完成 `actiscape-apikey` **ARM64 运行时 v9**、IAM `V11-HMAC-SHA256` 签名 **MCP 工具网关**、**盘古向量知识库**（41 条国标规范切片）与 Studio 原生 **A2A 采购顾问子智能体**全链路联调，近 30 天累计调度 **591 万 Tokens**，在线成功率 **99.07%**。
- **[2026-12]** 发布**双层演进 Harness** 与 **从静态活动单元（AU）到可执行活动单元（XAU）** 的连续时空推演内核，支持虚拟化身距离场 `A*` 动态试住、7 度地震刚体防倒与 60GHz 雷达三维射线遮挡场仿真。
- **[2026-11]** 打通四源异构三维建模入口与 **Tesla V100 GPU 三维资产锻造服务**（`rembg` 前景分割 + 开源 `Hunyuan3D-2 / 2mv` + `QEM` 二次误差网格减面 96%），支持自定义实物模型直接入场交互。

---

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

## 核心技术突破

| 对比维度 | 传统三维家装软件 | 单次大模型 / 静态 AI 生成方案 | 演境 ActiScape（北京师范大学 BnuAgent） |
| :--- | :--- | :--- | :--- |
| **三维输入模态** | 依赖人工 CAD 描图建模，耗时数小时 | 仅支持文本或生成不可编辑的平面死图 | **自然语言 / 2D 户型图 / 鸿蒙 Remy 3DGS 点云 / 实物照片**四源统一编译至 `0.01 mm` 参数化三维场景 |
| **局部修改稳定性** | 需手工逐件挪动并检查尺寸冲突 | 缺乏作用域隔离，改单件极易整屋重排漂移 | **`EditScope` 事务白名单 + SHA-256 状态摘要**，刚体微调约 `0.35 s` 直通执行，非目标家具 **94.0% 零误改** |
| **空间合理性检验** | 仅靠设计师肉眼查验静态平面间距 | 仅做静态单帧包围盒防重叠，漏检率高 | **`AU → XAU` 连续时空四维推演**：门柜开合扫掠 + 生活剧本 `A*` 试住 + 7 度地震倾覆 + 60GHz 雷达三维遮挡场 |
| **跨户型经验进化** | 完全依赖人工记忆，无法自动复用 | 无持久记忆或直接拼长提示词引发干扰 | **双层演进 Harness**：按「居住者画像 × 房型原型」提炼习惯，经历史户型几何回归门禁后晋升为结构化 Skill 补丁 |
| **华为软硬件生态** | 无原生云端智能体与全屋设备耦合 | 脱离真实传感器视场与国标规范约束 | 深度融合 **华为云 AgentArts + 盘古向量 RAG + 鸿蒙 Remy 点云 + 全屋中控 S2 雷达孪生 + MatePad 漫游谈单** |
| **工程交付闭环** | 效果图与施工预算表割裂 | 无法输出精确尺寸图纸与仿真器资产 | 一键无损导出 **六章 PDF 交付方案书、毫米级 AutoCAD `.dxf`、标准 `.glb` 与具身智能 `MuJoCo (.xml)`** |

---

## 系统架构设计

### 1. 全栈系统拓扑与双层演进 Harness

<div align="center">
  <img src="docs/assets/readme/architecture_fullstack.png" alt="演境 ActiScape 全栈系统架构与双层 Harness" width="100%" />
</div>

演境采用**端云分离、权威场景服务裁决、双层演进 Harness 协同**的工程架构：

1. **内层 Harness（当次生成的确定性几何与时空安全门禁）**：由权威场景服务 `apps/service` 与纯函数几何内核 `packages/scene-core` 构成。每次 AI 编辑前先编译冻结 `EditScope`（锁定目标白名单、可改属性掩码与房间边界）；落位方案必须通过 `SAT-OBB` 有向包围盒防穿模、台面支撑有向无环图（DAG）、门扇柜门旋转抽拉动态包络及 `XAU` 时空寻路核验，检出冲突则按 **「消解挡门 → 消除碰撞 → 优化遮窗与通道」** 优先级定向回退微调（最多 3 轮），最后核对乐观版本号与受保护状态 SHA-256 摘要原子落库。
2. **外层 Harness（跨户型的结构化空间经验自演化闭环）**：系统不依赖不稳定的在线参数微调，而是构建离线受控的符号规则演化闭环。外层从用户有效的 2D/3D 手动拖拽调整与多轮冲突修复轨迹中剥离单次偶然偏移，按 **「居住者画像 × 房型空间原型」** 双维度提炼通道净宽、门前留白与高柜靠墙等空间先验；候选规则必须在历史户型回归集上重跑内层动静态校验（确保零新增碰撞与零挡门），达标后自动晋升为结构化 `Skill` 补丁反哺后续新户型设计。**安全红线：外层只收紧偏好先验，绝不放宽内层几何安全底线。**

---

### 2. 六大专职 Agent 最小权限接力、42 项领域 Skill 与 `AU → XAU` 时空推演

<div align="center">
  <img src="docs/assets/readme/architecture_agents_xau.png" alt="六大专职 Agent 流水线、42项领域 Skill 与 AU-XAU 时空推演机制" width="100%" />
</div>

为杜绝单一全能大模型在复杂三维场景中“越权乱改家具”与“长提示词规则互相干扰”，系统基于 `LangGraph` 将内层智能体拆分为**确定性快路径 + 六大最小权限专职 Agent**，严格遵循 **「先定房间外壳与功能清单 → 再按真实尺度检索模型 → 编译冻结 `EditScope` 白名单 → 求解精确坐标与生活剧本 → 只读时空审查与分路回退」** 的真实代码流水线：

| 阶段 / 角色 | 代码模块定位 | 核心职责与输入 | 输出契约与最小权限边界 |
| :--- | :--- | :--- | :--- |
| **确定性快路径** | `deterministic.py` | 拦截明确数值型刚体微调（单件平移、旋转、改色、开关门灯） | 绕过大模型推理，直通底层几何代码计算（**约 `0.35 s` 完成**） |
| **角色 01 主控规划与路由 Agent** | `generation_flow.py` / `nodes.py` | 解析自然语言需求与居住者画像；无图纸时整体规划单室/多房/复式建筑外壳与待配清单；局部改图时锁定目标 ID | 冻结房间外壳与品类清单，准备授权范围，不直接写家具坐标 |
| **角色 02 结构重建 Agent** | `floorplan_flow.py` / `remy-ply-import.ts` | 面向 2D 户型图执行墙色掩膜、`≤130 px` 断口闭合与毫米尺寸链比例标定（误差 `≤1 mm`）；面向鸿蒙 Remy 点云执行 `1.2–2.1 m` 高程切片与正交墙体拟合 | 输出闭合正交墙体、门窗洞口与房间多边形外壳 |
| **角色 03 视觉感知 Agent** | `vision.py` | 识别上传图纸中的家具符号、朝向与主从围合聚类关系 | 输出结构化待匹配品类清单，不越权修改墙体结构 |
| **角色 04 资产检索 Agent** | `tools.py` + `asset-service` | 依据建好的房间尺寸，从 **266 项可交互标准目录、PolyHaven PBR 写实资产与拍照重建 3D 模型库**中匹配具体模型与真实毫米尺寸 | 仅返回精简候选资产池（`≤25` 项），无新增家具时自动跳过 |
| **角色 05 活动单元设计 Agent** | `multiroom_generator.py` / `spatial-solver.ts` | 在冻结的 `EditScope` 白名单内划分通行主走廊，按**静态活动单元（AU）**求解主从家具围合坐标与台面吸附高程，并结合居住者画像编排 **`XAU` 一日生活时间剧本** | 仅允许写入 `EditScope` 开放字段，任何越权写操作由服务端直接拒绝 |
| **角色 06 空间与视觉审查 Agent** | `spatial_Calculate.py` / `xau-kinematics.ts` | 联合俯视图与 `45°` 斜视快照执行动静态体检：核验防穿模、台面零悬空、门柜 `450–600 mm` 全开合包络，并驱动虚拟化身沿 `XAU` 时间剧本执行欧氏距离场多尺度 `A*` 动态试住 | **严格只读不改坐标**：摆位冲突退回角色 05 微调；模型尺寸过大退回角色 04 换选紧凑规格 |

#### 四类核心三维重建与空间布局算法

- **四源三维重建管线**：覆盖自然语言建筑外壳拓扑生成、2D 户型图连通域墙体提取与尺寸链线性回归标定、华为鸿蒙 **Remy 3DGS 点云** `1.2–2.1 m` 水平高程切片去噪建壳，以及 `rembg` 前景分割 + 开源 `Hunyuan3D-2 / 2mv` 几何纹理重建 + **二次误差度量（QEM）减面 96%**（`50 万面 → 2 万面`）与底部中心物理归一化。
- **42 项领域 Skill 三步按需筛选**：内置 **26 项空间主布局 Skill**、**10 项横断修饰 Skill**（适老无障碍、7 度抗震锚固、鸿蒙传感布设等）与 **6 项全链路专项 Skill**。运行期先由代码按房型与面积初筛短名单，再由主控锁定「`1` 项主布局 + `≤2` 项横断修饰」并注入外层习惯补丁，仅在检出冲突时临时挂载 `layout-check-repair`，彻底避免全量规则塞入提示词引发干扰。
- **从静态 `AU` 到可执行 `XAU` 的连续时空四维检验**：
  1. **门柜动态开合包络**：计算房门 `90°` 旋转扇区、衣柜双开门 `450–600 mm` 扫掠区与抽屉抽拉包络，以及 `Ø1500 mm` 轮椅无障碍回转圆；
  2. **一日生活剧本动态试住**：在 `50 mm` 栅格上构建欧氏距离变换场，以 `260 / 320 / 425 mm` 多尺度人体与轮椅膨胀半径执行起终点安全投影 `A*` 寻路；
  3. **7 度地震刚体防倒推演**：基于 Housner 倒立摆摇摆动力学（峰值地面加速度 `0.10 g–0.15 g`）识别细高柜倾覆风险并一键加装防倒墙锚；
  4. **鸿蒙 60GHz 雷达与 2700K 光场孪生**：采用三维 `Slab` 射线与有向包围盒求交算法实时计算高大柜体背后的毫米波雷达监护盲区，并预演起夜暖光渐亮轨迹。

---

## 多业态三维空间与实景光影对齐展示

通过**相机视锥可见性几何裁剪**与深度结构锁定的同机位渲染管线，演境实现了 `0.01 mm` 参数化三维白模/PBR 视图与照片级建筑光影实景图的严格空间对齐，广泛覆盖现代轻奢大平层、东方宋韵茶室、阳光主卧套间、鸿蒙居家运动康养、干湿分离卫浴及智慧研发办公等多元空间：

<div align="center">
  <img src="docs/assets/readme/showcase_6scenes.jpg" alt="演境 ActiScape 六大典型场景 3D 结构与同机位实景渲染对照" width="100%" />
</div>

---

## 华为云 AgentArts 与鸿蒙智家全栈协同

本项目在**华为云智莱 AgentArts 智能体平台（西南-贵阳一 `cn-southwest-2`）**完成了全组件生产级上线，并与华为终端硬件形成端云闭环：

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

## 基准评测与对比实验

团队在 `scripts/eval-v23/` 与 `deliverables/agentarts-eval/` 下构建了可复现的多维自动化评测套件，核心实测结果如下：

| 评测专题与数据基准 | 对照基线（Baseline） | 对照组表现 | **演境 ActiScape（本项目）** | 核心增益说明 |
| :--- | :--- | :---: | :---: | :--- |
| **SceneEval-25 整屋布局零碰撞且不挡门一次合格率** | Holodeck 式单次大模型直接输出三维坐标（无内层几何门禁与回退） | 25.0% | **80.0%** | 内层动静态几何裁决 + 有界定向回退将一次可用率提升 **3.2 倍** |
| **EditScope 单件局改非目标家具零漂移率（50 组指令）** | 无 `EditScope` 全场景重生成基线 | 34.0% | **94.0%** | SHA-256 作用域门控锁定无关家具，确定性微调开销降至全量重生成的 **约 3%** |
| **CubiCasa5K 户型图重建尺寸标定精度** | 无毫米尺寸链拟合的像素固定比例换算 | 误差 `>120 mm` | **误差 `≤1.0 mm`** | 尺寸链 OCR + 连通域墙体断口闭合精确恢复正交建筑外壳 |
| **XAU 连续时空隐患主动拦截率（30 组动态场景）** | 仅执行静态单帧 OBB 包围盒防重叠检查 | 仅检出静态穿模 | **拦截开门撞柜 / 轮椅卡阻 / 高柜倒伏 / 雷达盲区** | 提前暴露传统静态检查完全不可见的四类入住返工隐患 |
| **外层 Harness 跨未见新户型画像满足率（24 组迁移对）** | 关闭外层经验补丁的零记忆冷启动生成 | 57.9% | **74.0% (+16.1 pp)** | 跨新户型自动复用用户通道净宽、靠墙锚固与起夜留白习惯，且 **零新增碰撞** |
| **顶装 60GHz 毫米波雷达有效监护覆盖率** | 高大衣柜遮挡引发监护盲区的初始布置 | 存在显著背面盲区 | **有效覆盖率提升 2 倍以上** | 三维 `Slab` 射线求交引导高柜避让与双雷达互补布点 |

---

## 仓库目录结构

```text
3D-design-agent/
├── apps/
│   ├── editor/                 # 端侧交互式 2D/3D 分屏工作台、XAU 时空预演、地震与鸿蒙中控孪生 UI (Three.js + Vite)
│   ├── service/                # 权威场景服务：REST/SSE 同步、EditScope 事务门控、SQLite 持久化、PDF/DXF/GLB/MuJoCo 导出
│   ├── agent/                  # 多智能体核心：LangGraph 六大专职 Agent、42 项领域 Skill 池、内/外层 Harness (FastAPI)
│   └── asset-service/          # GPU 三维资产锻造服务：rembg 去背 + Hunyuan3D-2 / 2mv + QEM 减面与物理归一化
├── packages/
│   └── scene-core/             # 纯函数三维几何与连续时空内核（0.01 mm 坐标系、SAT-OBB、距离场 A*、门柜包络、地震与雷达场）
├── deploy/
│   └── agentarts-minimal/      # 华为云 AgentArts ARM64 运行时容器构建与 IAM V11-HMAC-SHA256 MCP 网关适配器
├── deliverables/
│   ├── agentarts-eval/         # 华为云 AgentArts 20 题标准化评测集 (CSV / JSONL)
│   └── member3/                # 盘古国标向量知识库语料（4 份规范 41 条切片）与 Studio A2A 采购顾问契约定义
├── ops/                        # 全栈一键启停脚本 (start-stack.sh) 与反向代理网关配置
├── scripts/                    # 自动化构建、基准评测 (eval-v23 / eval-ict-benchmark) 与端到端验收脚本
├── tests/                      # 场景几何、EditScope 协议、户型重建、外层 Harness 与多格式导出自动化测试套件
└── docs/                       # 架构设计、OpenAPI 契约、Skill 规范与运维部署文档中心
```

---

## 快速启动

### 1. 环境准备

- **Node.js**：`24.x`（参见 `.nvmrc`）
- **Python**：`3.11+`（用于 `apps/agent` 与 `apps/asset-service`）
- **操作系统**：Linux（Ubuntu 22.04+ 推荐）、macOS 或 Windows WSL2

```bash
# 1. 克隆仓库（GitHub 或 Gitee 镜像均可）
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

### 3. 运行自动化测试与基准验证

```bash
# TypeScript 类型检查 + 核心几何/EditScope/导出回归测试
npm run typecheck
npm test

# Python 多智能体路由、42 项 Skill 严格清单与户型重建单元测试
npm run test:agent
```

---

## 技术文档导航

- **文档总览**：[docs/README.md](docs/README.md)
- **系统与前后端状态架构**：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **三维场景坐标系与时空几何内核**：[docs/SCENE_ARCHITECTURE.md](docs/SCENE_ARCHITECTURE.md)
- **权威场景服务 REST API 契约**：[docs/API.md](docs/API.md)（附 [docs/openapi.json](docs/openapi.json)）
- **多智能体任务状态机与 `EditScope` 授权协议**：[docs/AGENT_API.md](docs/AGENT_API.md) | [docs/PHASE1_EDIT_PROTOCOL.md](docs/PHASE1_EDIT_PROTOCOL.md)
- **42 项领域 Skill 候选池规范**：[docs/SKILL_POOL_V1.md](docs/SKILL_POOL_V1.md)
- **华为云 AgentArts ARM64 与 V11 MCP 网关部署手册**：[deploy/agentarts-minimal/README.md](deploy/agentarts-minimal/README.md)
- **盘古国标知识库语料与 Studio A2A 采购顾问契约**：[deliverables/member3/README.md](deliverables/member3/README.md)
- **实物照片转 3D GLB 资产服务手册**：[apps/asset-service/README.md](apps/asset-service/README.md)
- **运维手册与团队协作规范**：[docs/RUNBOOK.md](docs/RUNBOOK.md) | [CONTRIBUTING.md](CONTRIBUTING.md)

---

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

如果本项目的多智能体空间编排、`EditScope` 局部零漂移编辑或 `AU → XAU` 连续时空推演机制对您的研究或工程有所启发，欢迎引用：

```bibtex
@software{bnuagent2026actiscape,
  title        = {ActiScape: Multi-Agent 3D Spatial Design Workbench and Continuous Spatiotemporal Digital Twin Powered by Huawei Cloud AgentArts},
  author       = {Zhong, Kaixi and Wang, Ruohan and Zhou, Hongqing and Guo, Jianwei},
  organization = {Team BnuAgent, School of Artificial Intelligence, Beijing Normal University},
  year         = {2026},
  url          = {https://github.com/xixi501/3D-design-agent}
}
```

---

## 开源许可与致谢

本项目原创架构、多智能体编排、连续时空几何内核与工程交付代码采用 [MIT License](LICENSE) 开源；早期 WebGL 画布参考层与部分第三方三维模型/材质资产遵循其原始开源协议，完整声明详见 [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md)。感谢**华为云智莱 AgentArts 平台**、**盘古大模型知识库**与**华为鸿蒙智家生态**提供的算力与技术底座支持。
