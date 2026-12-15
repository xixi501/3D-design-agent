# 演境 ActiScape 技术文档中心

本目录汇集**北京师范大学人工智能学院 BnuAgent 团队**开源项目 **演境 ActiScape** 的全栈架构设计、三维时空几何契约、REST/Agent 接口规范、42 项领域 Skill 体系以及华为云 AgentArts 生产部署手册。建议先阅读仓库根目录的 [README.md](../README.md)（英文版见 [README_EN.md](../README_EN.md)），再按需查阅以下专题文档或各子包导览。

---

## 1. 核心架构与协议契约

| 文档 | 内容说明 |
| :--- | :--- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 全栈系统拓扑、双层演进 Harness、六大专职 Agent 编排边界、SSE 同步与上游模块提取映射 |
| [SCENE_ARCHITECTURE.md](SCENE_ARCHITECTURE.md) | `0.01 mm` 参数化场景数据模型、坐标系约定、几何防碰撞与连续时空检查架构 |
| [API.md](API.md) | 权威场景服务 REST API、乐观锁事务版本控制、资产接口与 [openapi.json](openapi.json) |
| [AGENT_API.md](AGENT_API.md) | 多智能体对话会话、异步任务状态机、`EditScope` 授权登记与候选提交协议（附 [agent-openapi.json](agent-openapi.json)） |
| [PHASE1_EDIT_PROTOCOL.md](PHASE1_EDIT_PROTOCOL.md) | `EditScope` 局部精确编辑白名单、SHA-256 受保护状态摘要与冲突回退边界 |
| [SKILL_POOL_V1.md](SKILL_POOL_V1.md) | 42 项模块化领域 Skill 候选池、Strict Manifest 哈希锁与运行期三步按需筛选规范 |
| [ASSET_PROVIDER.md](ASSET_PROVIDER.md) | 标准参数化构件、PBR 写实资产与照片重建 GLB 模型入场及物理尺寸归一化约定 |

---

## 2. 核心代码包与评测脚本导览

| 子包文档 | 内容说明 |
| :--- | :--- |
| [packages/scene-core/README.md](../packages/scene-core/README.md) | 共享三维几何与连续时空物理内核源码结构（`AU→XAU`、距离场 `A*`、防撞、地震、60GHz 雷达、Remy 点云、MuJoCo） |
| [apps/agent/README.md](../apps/agent/README.md) | `LangGraph` 六大专职 Agent 编排、42 项领域 Skill 注册器与外层经验演化 Harness 实现导览 |
| [apps/service/README.md](../apps/service/README.md) | Fastify/SQLite 权威场景服务、`EditScope` 授权门控与华为云 AgentArts 路由代理模块导览 |
| [apps/editor/README.md](../apps/editor/README.md) | `Three.js` 二三维分屏工作台、数字孪生物理可视化与整屋 `.glb` / `.dxf` / 六章方案册导出导览 |
| [apps/asset-service/README.md](../apps/asset-service/README.md) | `rembg` 去背 + `Hunyuan3D-2 / 2mv` + `QEM` 网格减面独立服务部署与接口调用指南 |
| [scripts/README.md](../scripts/README.md) | 6 大定量对比实验一键复现脚本映射（`scripts/eval-v23/`）与自动化质量门禁说明 |

---

## 3. 华为云 AgentArts 部署、知识库与开源许可

| 文档 | 内容说明 |
| :--- | :--- |
| [华为云 AgentArts 部署手册](../deploy/agentarts-minimal/README.md) | SWR ARM64 运行时镜像构建、IAM `V11-HMAC-SHA256` MCP 工具网关签名与在线联调验证 |
| [盘古国标知识库与 A2A 子智能体](../deliverables/agentarts-kb-a2a/README.md) | 4 份国标/鸿蒙传感规范（41 条切片）语料清单与 Studio `actiscape-procurement-advisor` 契约 |
| [网关 ECS 反向代理说明](../ops/gateway-ecs/README.md) | 公网 HTTPS 反向代理网关与云端 MCP 安全回调通道搭建指南 |
| [RUNBOOK.md](RUNBOOK.md) | 本地与服务端全栈一键启停、SQLite 备份恢复与健康检查排障手册 |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Node.js 24 / Python 3.11 / 无头浏览器渲染 / GPU 依赖与 `.env` 环境变量参考 |
| [VISION_PROVIDERS.md](VISION_PROVIDERS.md) | 多模态视觉感知提供方配置与切换说明 |
| [TEAM_WORKFLOW.md](TEAM_WORKFLOW.md) | 多服务端口约定、分支规范与团队联调流程 |
| [贡献指南](../CONTRIBUTING.md) | 代码提交规范、自动化测试门禁与云端凭据安全红线 |
| [THIRD_PARTY.md](THIRD_PARTY.md) | 上游参考画布、第三方开源依赖库与三维材质资源许可声明（附 [extraction-manifest.json](extraction-manifest.json)） |

> 本地自动化测试与基准评测产生的临时报告默认输出至 `.gitignore` 忽略的 `test-results/` 目录；请勿将临时日志、运行缓存、服务器私网地址或任何云端 AK/SK 密钥提交至代码仓库。
