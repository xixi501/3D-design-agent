<div align="center">

# 演境 ActiScape

**面向鸿蒙智家与“好房子”空间营造的多智能体 3D 空间设计工作台与动态数字孪生系统**

*Multi-Agent 3D Spatial Design Workbench, AU/XAU Dual-Layer Harness, and HarmonyOS Digital Twin Powered by Huawei Cloud AgentArts*

[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.13%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.160-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)](https://fastify.dev/)
[![Huawei Cloud AgentArts](https://img.shields.io/badge/Huawei_Cloud-AgentArts_ARM64_v9-CF0A2C)](deploy/agentarts-minimal/README.md)
[![Skills Pool](https://img.shields.io/badge/Domain_Skills-42-2563EB)](apps/agent/actiscape_agent/skills/index.v1.json)
[![EditScope](https://img.shields.io/badge/EditScope_Zero_Drift-94.0%25-15803D)](#评测基准与实测表现)

[核心能力](#核心能力) | [六大专职 Agent 与双层架构](#六大专职-agent-与双层架构) | [系统架构](#系统架构) | [评测基准与实测表现](#评测基准与实测表现) | [快速开始](#快速开始) | [华为云 AgentArts 部署](#华为云-agentarts-部署) | [文档导航](#文档导航) | [参与贡献](CONTRIBUTING.md)

</div>

---

## 视觉预览

演境打通了从**三维结构搭建、活动动线试住、物理与智能传感预演**到**实景出图与交付方案册**的完整闭环，支持 2D 平面、3D 剖切与高真实感渲染对照：

| 3D 空间结构与灯光氛围（AI 实景渲染前） | 实景出图效果（AI 实景渲染后） |
| :---: | :---: |
| ![整屋三维模型预览](apps/editor/public/landing-showcase/hero-dollhouse-before.jpg) | ![整屋三维实景渲染](apps/editor/public/landing-showcase/hero-dollhouse-after.jpg) |
| ![客餐厅三维结构视图](apps/editor/public/landing-showcase/hero-living-before.jpg) | ![客餐厅实景渲染图](apps/editor/public/landing-showcase/hero-living-after.jpg) |
| ![卧室三维结构视图](apps/editor/public/landing-showcase/hero-bedroom-before.jpg) | ![卧室实景渲染图](apps/editor/public/landing-showcase/hero-bedroom-after.jpg) |

---

## 核心能力

### 1. 四维多模态空间入口
- **自然语言生成与随时局部编辑**：面向客餐厅、主卧、次卧、书房、厨房、卫生间、玄关等常见空间，支持从零描述生成、多轮对话精调、局部增删与精确毫米级位移，并支持跨重启撤销与重做。
- **户型图识别与重建（Floorplan V4）**：上传正交 PNG/JPEG 户型图后，经墙体骨架提取、门窗尺度标定、家具清点与原图视觉复核，生成保留整层结构的可编辑三维场景。
- **单件实物照片转 3D 资产（Photo-to-3D）**：内置独立 `apps/asset-service`，支持对接 Hunyuan3D-2 GPU 管线或演示模式，将用户拍摄的真实家居照片转为归一化 GLB 资产直接入场。
- **华为鸿蒙 Remy 3DGS 旧房实景扫描**：解析 Remy 彩色点云（PLY），自动切片识别墙线与既有家具，三步转换为可编辑三维房间并执行适老/空间改造。

### 2. 双层 Harness、EditScope 作用域门控与连续时空动态推演
- **EditScope 受控修改作用域**：每次局部改图前自动编译并冻结目标对象白名单、可变更属性掩码与空间边界，确保单件自然语言微调时作用域外无关家具坐标与朝向严格零漂移。
- **连续时空四维动态推演**：突破传统单帧静态包围盒局限，从连续时空维度联合检验空间合理性——① 有向包围盒（OBB）分离轴防碰撞与房门、衣柜门、抽屉开合全过程的**动态活动包络**；② 结合**居住者画像**构建**活动单元（AU）与可执行活动单元（XAU）**，基于欧氏距离场与多尺度膨胀半径 `A*` 时空寻路驱动虚拟化身沿一日时间生活剧本“先住一遍”；③ `7 度地震`刚体摇摆与倾覆动力学左右对比；④ `60GHz` 雷达三维射线与包围盒求交遮挡场及 `2700K` 起夜暖光沿轨迹渐亮联动。
- **双层体验自演化 Harness**：内层 Harness 以 `EditScope` 门控、确定性时空几何求解与最多 3 轮冲突退回自愈守住工程底线；外层 Harness 按“居住者画像 × 房型空间原型”双维度提炼有效 2D/3D 手调偏好，经回归验证零新冲突后晋升为 `Skill` 习惯补丁跨新户型自动生效。
- **42 个模块化领域 Skill 候选池**：涵盖 26 项空间主布局、10 项横断修饰与 6 项专项流程 `SKILL.md` 技能包，运行期按房型初筛候选池并按需挂载冲突修复技能。

### 3. 物理仿真、鸿蒙智家数字孪生与多端工程交付
- **Rapier3D 7 度地震非结构防倒仿真**：在浏览器端驱动刚体动力学推演，直观对比高柜加装 L 型防震墙锚前后的倾覆风险。
- **华为全屋智能中控屏 S2 数字孪生预演**：在水电吊顶前模拟顶装 `60GHz` 毫米波雷达覆盖热区、消除高柜背面监护盲区，并预演深夜 `2700K` 柔光夜灯联动。
- **视锥锁定出图与华为 MatePad 现场成册交付**：支持相机视锥体可见性锁定的同视角实景出图、GPU 路径追踪预览、六章 PDF 交付方案书、毫米级 2D CAD `DXF`、华为 `MatePad` 现场流畅漫游谈单、标准化 `GLB` 以及具身智能 `MuJoCo XML` 导出。

---

## 六大专职 Agent 与双层架构

| 专职 Agent | 核心职责边界 |
| --- | --- |
| **1. 主控路由 Agent** | 解析自然语言意图与居住者画像，消除指代歧义，编译冻结 `EditScope` 受控修改作用域并锁定主辅 `Skill` 组合 |
| **2. 结构重建 Agent** | 二维户型图形态学分割与径向聚类正交比例尺标定；华为手机鸿蒙 `Remy 3DGS` 彩色点云多层高程切片去噪与墙线恢复 |
| **3. 视觉感知 Agent** | 识别户型图与点云中的既有家具及门窗朝向；对多视角实物照片执行前景分割与材质、配色、姿态特征提取 |
| **4. 资产检索 Agent** | 匹配内置 266 件带动态开合包络的参数化构件与 17 类自由造型，或调度多视角三维重建、二次误差网格减面与毫米高度标定 |
| **5. 活动单元设计 Agent** | 在 `EditScope` 边界内按 `AU` 与盘古国标条文求解家具位姿及防倒墙锚属性，并构建 `XAU` 生成时间序列生活剧本 |
| **6. 空间与视觉审查 Agent** | 核验 `EditScope` 零漂移、`OBB` 与门柜动态活动包络，调用距离场 `A*` 驱动虚拟化身走完生活剧本并复核多视角渲染图（冲突最多 3 轮退回重排） |

---

## 系统架构

```mermaid
flowchart TB
  subgraph Client["交互工作台 (apps/editor)"]
    UI["2D 平面 / 3D 剖切 / 分屏工作台"]
    Sim["Three.js + Rapier3D 物理 + 虚拟化身试住 + GPU PathTracer"]
  end

  subgraph Core["权威场景服务与几何内核 (apps/service + packages/scene-core)"]
    API["Fastify 5 API / SSE 版本同步 / 原子事务提交"]
    Engine["确定性空间内核 (AU/XAU / 导航寻路 / 冲突检查 / 自动修复 / Remy 切片 / MuJoCo)"]
    DB["SQLite 项目与历史仓库 + 持久化 GLB 资产库"]
  end

  subgraph Cloud["华为云 AgentArts 生产编排 (cn-southwest-2 ARM64)"]
    RT["AgentArts Runtime: actiscape-apikey (v0.10.1-ict)"]
    WF["多智能体 Workflow + 42 领域 Skill + 双层 Harness"]
    MCP["AgentArts MCP Gateway: actiscape-tools (IAM V11-HMAC-SHA256 / SSE)"]
    KB["AgentArts 知识库 (GB 50763 / GB 50096 / 抗震 / 鸿蒙传感) + A2A 采购顾问"]
  end

  subgraph Assets["3D 资产生成服务 (apps/asset-service)"]
    Forge["Photo-to-3D GLB 服务 (Hunyuan3D-2 / Demo Mode)"]
  end

  Client <-->|"HTTP / SSE"| API
  API <--> Engine
  API <--> DB
  API <-->|"API Key / Bearer 代理 (+ 单次只读本地兜底)"| RT
  RT --> WF
  WF <-->|"V11-HMAC-SHA256"| MCP
  MCP <-->|"Bearer 场景工具回调"| API
  WF <--> KB
  API <-->|"异步资产任务"| Forge
```

---

## 评测基准与实测表现

在保持底座大模型、测试户型与传感器硬件数量严格一致的控制变量前提下，各评测基准集实测结果如下：

| 评测基准集（Benchmark） | 同条件对照基线设定 | 演境完整方案实测 |
| --- | --- | --- |
| **SceneEval-100 多房生成集（N=25）与 9 类功能空间集（N=18）** | 同底座大模型单步直出（无 `AU` 绑定、门柜动态包络校验与退回重排）：一次合格率 `24.0%` | SceneEval-100 一次无冲突合格率 **`80.0%`**（`+56.0` 个百分点）；9 类细粒度空间首轮合规率 **`88.9%`**（`16/18`） |
| **20 题专项交互评测集与 16 例 EditScope 局改测试** | 无 `EditScope` 锁定的整屋重生成基线（易连带改动周边未选中家具） | 开启 `EditScope` 锁定后无关家具零误改率 **`94.0%`**；平移改色微调约 **`0.35 s`**，局部新增协同重排约 **`54.9 s`** |
| **跨未见新户型个性化迁移测试集（外层 Harness）** | 关闭外层“居住者画像 × 房型”经验沉淀库的演境内层生成基线：满足率 `57.9%` | 开启外层个人习惯 `Skill` 补丁自动注入后画像约束满足率 **`74.0%`**（`+16.1` 个百分点） |
| **鸿蒙 60GHz 雷达常规对照（N=79）与高柜遮挡压测集（N=69）** | 同房间同数量雷达传统默认中心/顶角固定点位：常规 `58.3%`，高柜区 `29.0%` | 零硬件增量启用三维射线遮挡寻优后：常规覆盖 **`73.3%`**，高柜遮挡区 **`68.5%`**（`+39.5` 个百分点） |
| **41 条盘古国标知识检索与华为云 AgentArts 线上运行** | 人工查阅 4 部规范条文与传统 1~3 天人工建模配单流程 | 盘古向量+重排 Top-1 相关性 **`0.90~0.99`**（约 **`202 ms`**）；近 30 天线上 `536` 次调用成功率 **`99.07%`**，云端 MCP 只读空间检查 **`689 ms`** |

---

## 仓库结构

```text
3D-design-agent/
├── apps/
│   ├── editor/                  # Three.js + Vite 2D/3D/分屏空间工作台与物理/光照渲染器
│   ├── service/                 # Fastify 5 + SQLite 权威场景服务、AgentArts 代理与 MCP OpenAPI
│   ├── agent/                   # Python 多智能体 Workflow、双层 Harness 与 42 个领域 Skills
│   └── asset-service/           # 独立图片转 3D GLB 资产服务（Hunyuan3D-2 / Demo 模式）
├── packages/
│   └── scene-core/              # 浏览器与服务端共享的无 DOM 确定性几何、AU/XAU、Remy 与修复引擎
├── deploy/
│   └── agentarts-minimal/       # 华为云 AgentArts ARM64 运行时入口、V11 MCP 网关客户端与 Dockerfile
├── deliverables/
│   ├── member3/                 # 华为云 AgentArts 知识库语料（国标/适老/抗震/鸿蒙）与 A2A 采购体定义
│   └── agentarts-eval/          # 20 题 ICT 赛道标准评测集（CSV / JSONL）
├── ops/                         # 服务器一键启动、守护脚本、隧道与网关 ECS 运维脚本
├── tests/                       # 42 个 TypeScript 核心/服务/端到端测试（另有 43 个 Python 测试）
├── scripts/                     # 验收脚本、基准评测、资产优化与 AgentArts 部署包构建脚本
└── docs/                        # 架构设计、API 契约、运行手册与阶段验收归档
```

---

## 快速开始

### 环境要求

- **Node.js** `24+`（见 `.nvmrc`）
- **Python** `3.13+`（用于 `apps/agent` 与 `apps/asset-service`）
- **Chrome / Chromium**（用于无头截图渲染与浏览器验收）

### 1. 安装依赖与配置环境变量

```bash
git clone https://github.com/xixi501/3D-design-agent.git
cd 3D-design-agent

cp .env.example .env
# 按需在 .env 中填写模型密钥（如 DEEPSEEK_API_KEY）与可选的 AgentArts 云端代理配置
# 切勿将包含真实凭据的 .env 提交到版本库

npm ci
npm run setup:agent
npm run build
```

### 2. 启动全栈服务

**生产模式（单入口访问）：**

```bash
npm run start:all
```

启动后访问 `http://127.0.0.1:3131/` 即可进入欢迎画廊与 3D 设计工作台。

**开发模式（前后端热更新）：**

```bash
npm run dev
```

| 服务 | 默认地址 | 说明 |
| --- | --- | --- |
| Editor (Vite) | `http://127.0.0.1:5173` | 仅开发模式热重载入口 |
| Scene Service (Fastify) | `http://127.0.0.1:3131` | 权威场景存储、静态托管、API 与云端代理 |
| Local Agent (Python) | `http://127.0.0.1:3132` | 本地多智能体编排服务 |
| Asset Service (可选) | `http://127.0.0.1:3133` | 实物照片转 GLB 资产服务 |

> 数据默认持久化于 `./data`，可通过 `ACTISCAPE_DATA_DIR` 指定独立数据目录。

### 3. 运行测试与验证

```bash
# TypeScript 核心几何、安全审计、自动修复与服务测试（42 项测试文件）
npm test

# Python 多智能体与 Skill 路由单元测试（38 项测试文件）
npm run test:agent

# 类型检查与前端生产构建
npm run build

# 全量本地回归（含浏览器验收、目录对照与视觉基线）
npm run test:all
```

---

## 华为云 AgentArts 部署

本项目已完整打通**华为云 AgentArts（西南-贵阳一 `cn-southwest-2`）**生产链路，核心架构如下：

- **ARM64 智能体运行时**：`actiscape-apikey` 运行于华为云 SWR ARM64 镜像（`v0.10.1-ict`，当前线上版本 `Latest -> v9`），统一暴露 `/ping` 与 `/invocations`，同时支持 `probe`、`run_task` 与只读 `scene_check`。
- **IAM 签名 MCP 网关调用**：`deploy/agentarts-minimal/mcp_gateway.py` 实现华为云 IAM **`V11-HMAC-SHA256`**（HKDF 派生密钥）、规范路径 `/mcp/`、`X-Sdk-Content-Sha256: UNSIGNED-PAYLOAD` 与 SSE（`text/event-stream`）JSON-RPC 解析，通过华为云 AgentArts MCP 网关 `actiscape-tools` 调用 `actiscape-scene_get_scene_checks` 等工具完成场景巡检。
- **高可用单次降级保护**：`apps/service/src/agent-proxy.ts` 优先调用真云 AgentArts Runtime；仅当单次只读检查遭遇网关凭据或网络异常时才自动回退至本地确定性 `checkScene`（并显式标记 `cloud: false`、`fallback: "local_checks"`），既不掩盖真实云端状态，也不触发全局熔断。
- **知识库、A2A 与自动化构建**：提供 4 类国标与鸿蒙智家知识库语料（`deliverables/member3/task1-kb-corpus/`）、A2A 采购预算顾问定义（`deliverables/member3/task2-procurement-agent/`）以及 GitHub Actions ARM64 镜像构建流水线（`.github/workflows/build-agentarts-arm64.yml`）。

详细构建、环境变量清单、IAM 签名规范与端到端实测命令请参阅 [华为云 AgentArts 部署与 MCP 网关手册](deploy/agentarts-minimal/README.md)。

---

## 文档导航

| 主题 | 文档入口 |
| --- | --- |
| 完整文档索引 | [docs/README.md](docs/README.md) |
| 系统架构与场景核心 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) / [docs/SCENE_ARCHITECTURE.md](docs/SCENE_ARCHITECTURE.md) |
| HTTP 与 Agent API 契约 | [docs/API.md](docs/API.md) / [docs/AGENT_API.md](docs/AGENT_API.md) |
| 华为云 AgentArts 与 MCP 部署 | [deploy/agentarts-minimal/README.md](deploy/agentarts-minimal/README.md) / [ops/gateway-ecs/README.md](ops/gateway-ecs/README.md) |
| 42 领域 Skill 池说明 | [docs/SKILL_POOL_V1.md](docs/SKILL_POOL_V1.md) / [apps/agent/actiscape_agent/skills/ATTRIBUTIONS.md](apps/agent/actiscape_agent/skills/ATTRIBUTIONS.md) |
| 3D 资产服务接入 | [apps/asset-service/README.md](apps/asset-service/README.md) / [docs/ASSET_PROVIDER.md](docs/ASSET_PROVIDER.md) |
| 运维手册与团队流程 | [docs/RUNBOOK.md](docs/RUNBOOK.md) / [docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md) |
| 协作与贡献指南 | [CONTRIBUTING.md](CONTRIBUTING.md) |

---

## 分支策略与贡献

本仓库保持 `main` 与最新已验证的核心进展同步，各模块开发通过特性分支推进后经检查合入 `main`：

| 分支 | 定位 |
| --- | --- |
| `main` | 主交付与最新稳定集成基线 |
| `dev/core` | 3D 编辑器、场景内核、多智能体编排、双层 Harness 与云端集成 |
| `dev/assets` | Photo-to-3D 外部资产生成与 GLB 归一化管线 |
| `dev/skills-deploy` | 领域 Skill 池维护、知识库语料与 AgentArts 云端部署 |

欢迎阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解本地开发、提交规范、测试门禁与凭据安全要求。

---

## 致谢与参考项目

- [house-plan-designer](https://github.com/ZWD11/house-plan-designer)：早期室内场景与参数化编辑器基础参考。
- [Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2)：单图/多视图到三维 GLB 资产生成模型。
- [SceneSmith](https://github.com/nepfaff/scenesmith)：三维资产整理与场景组织思路参考。
- [AgentArts SDK for Python](https://github.com/huaweicloud/agentarts-sdk-python)：华为云 AgentArts 智能体运行时 SDK。

> 复用或借鉴第三方开源组件时，请严格遵循原项目许可协议并在 [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md) 与 [ATTRIBUTIONS.md](apps/agent/actiscape_agent/skills/ATTRIBUTIONS.md) 中保留完整声明。
