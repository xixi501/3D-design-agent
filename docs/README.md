# 文档中心

本目录汇集 **演境 ActiScape** 的系统架构、接口契约、运维手册、华为云部署指南以及阶段性开发验收档案。建议新贡献者先阅读仓库根目录的 [README.md](../README.md)，再按需查阅以下专题文档。

---

## 核心架构与契约

| 文档 | 内容说明 |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 前后端模块边界、状态流转、SSE 版本同步与源码提取说明 |
| [SCENE_ARCHITECTURE.md](SCENE_ARCHITECTURE.md) | 场景数据模型、坐标系约定、几何约束与确定性检查架构 |
| [API.md](API.md) | 权威场景服务 REST API、事务版本控制、资产接口与 `openapi.json` |
| [AGENT_API.md](AGENT_API.md) | 对话会话、多智能体任务状态机、编辑授权与候选提交协议 |
| [SKILL_POOL_V1.md](SKILL_POOL_V1.md) | 领域 Skill 池设计、Strict Manifest、短名单路由与技能加载规范 |
| [ASSET_PROVIDER.md](ASSET_PROVIDER.md) | 3D GLB 资产提供方接口规范与自定义模型入场约定 |
| [PHASE1_EDIT_PROTOCOL.md](PHASE1_EDIT_PROTOCOL.md) | 场景局部精确编辑协议与冲突校验边界 |

---

## 运维、部署与团队协作

| 文档 | 内容说明 |
| --- | --- |
| [华为云 AgentArts 部署手册](../deploy/agentarts-minimal/README.md) | ARM64 运行时、IAM `V11-HMAC-SHA256` MCP 网关配置与真云验收 |
| [网关 ECS 部署说明](../ops/gateway-ecs/README.md) | 反向代理网关与 HTTPS 入口搭建指南 |
| [RUNBOOK.md](RUNBOOK.md) | 全栈启动、数据备份、健康检查与故障恢复手册 |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Node.js / Python / Chrome / GPU 依赖与环境变量要求 |
| [VISION_PROVIDERS.md](VISION_PROVIDERS.md) | 视觉大模型提供方切换与配置说明 |
| [TEAM_WORKFLOW.md](TEAM_WORKFLOW.md) | 团队端口约定、多工作区布局与日常联调流程 |
| [资产服务说明](../apps/asset-service/README.md) | 照片转 3D GLB 独立服务部署与接口调用指南 |
| [贡献指南](../CONTRIBUTING.md) | 分支策略、提交规范、测试门禁与凭据安全红线 |

---

## 知识库、评测集与第三方声明

| 位置 | 内容说明 |
| --- | --- |
| [deliverables/member3/README.md](../deliverables/member3/README.md) | 华为云 AgentArts 知识库语料（GB 50763 / GB 50096 / 抗震 / 鸿蒙传感）与 A2A 采购顾问说明 |
| `deliverables/agentarts-eval/` | 20 题标准化评测集（`ict_track2_evalset_20.csv` / `.jsonl`） |
| [THIRD_PARTY.md](THIRD_PARTY.md) | 第三方开源代码、模型与资源许可声明 |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | 阶段能力实现状态记录 |

---

## 历史里程碑与验收档案

为保持自动化回放脚本与评审追踪链路的完整性，早期开发阶段的文档保留原路径归档：

- **早期阶段验收**：`P0_ACCEPTANCE_*` 至 `P4_ACCEPTANCE_*`、`PHASE1_ACCEPTANCE_*`、`GENERATION_ACCEPTANCE_*`、`ACCEPTANCE.md`
- **S2 阶段演进与矩阵证据**：`S2A_*`、`S2B_*`、`S2C_*` 及 `evidence/` 目录
- **评审与交接记录**：带日期后缀的 `*_REVIEW_*.md`、`*_HANDOFF_*.md` 与 `member2-*.md`

> 新增的本地测试输出默认写入被 `.gitignore` 忽略的 `test-results/` 目录，请勿将临时日志、运行缓存或密钥文件提交至仓库。
