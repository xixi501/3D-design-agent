# `@actiscape/service` — 权威场景服务、`EditScope` 事务门控与云端网关代理

本包是 **演境 ActiScape**（北京师范大学人工智能学院 **BnuAgent** 团队）唯一拥有正式场景数据库写权限的后端权威服务（默认监听 `:3131`），基于 `Fastify 5 + better-sqlite3` 构建，负责乐观锁版本事务、`EditScope` 作用域安全裁决、华为云 AgentArts 端云协同路由以及多格式工程交付。

---

## 1. 核心源码模块导览

| 源码文件 | 核心职责 |
| :--- | :--- |
| `src/app.ts` / `src/main.ts` | Fastify HTTP + SSE 服务主入口、静态工作台托管、访客工作区隔离与 `/api/openapi.json` 暴露 |
| `src/store.ts` / `src/migrations.ts` | SQLite 持久化引擎（`projects.sqlite`），维护完整场景快照、幂等 `operationId` 与 200 步可回溯撤销/重做事务游标 |
| `src/edit-authorizations.ts` | **`EditScope` 独立授权门控**：在候选执行前冻结目标 ID 白名单、字段掩码、房间边界与非目标对象 SHA-256 保护摘要 |
| `src/candidates.ts` / `src/candidate-evaluator.ts` | 候选方案重放校验、双视角取证渲染绑定（`render-worker.ts`）、几何与开合包络门禁复核及原子提交 |
| `src/agent-proxy.ts` / `src/agentarts-proxy.ts` | **华为云 AgentArts 优先路由代理**：优先通过 API Key 调用云端 ARM64 运行时 `actiscape-apikey`（`v9`），支持单次只读本地兜底 |
| `src/agentarts-hub-routes.ts` / `src/mcp-openapi.ts` | 暴露给华为云 AgentArts MCP 工具网关（`actiscape-tools`）的 Bearer 鉴权场景体检接口、盘古知识库检索与评测中心路由 |
| `src/harness-routes.ts` | 外层演进 Harness 轨迹记录、按「居住者画像 × 房型原型」习惯沉淀查询与结构化 Skill 补丁晋升接口 |
| `src/remy-routes.ts` / `src/floorplan-routes.ts` | 华为手机鸿蒙 Remy 3DGS 点云上传切片建壳接口与 2D 户型图版本化场景草稿（`scene-drafts`）接口 |
| `src/safety-routes.ts` / `src/ai-render-routes.ts` | `XAU` 时空体检、7 度地震防倒一键加固、60GHz 雷达覆盖计算以及相机视锥对齐的同机位实景渲染接口 |
| `src/assets.ts` / `src/asset-provider.ts` | 自包含 `.glb` 资产顶点包围盒解析、底面中心对齐归一化及远端 GPU 三维资产锻造服务（`:3133`）异步作业调度 |

---

## 2. 接口契约文档

- 权威场景 REST API 详见 [../../docs/API.md](../../docs/API.md)（OpenAPI 规范：[../../docs/openapi.json](../../docs/openapi.json)）
- 多智能体任务与 `EditScope` 候选协议详见 [../../docs/AGENT_API.md](../../docs/AGENT_API.md) 与 [../../docs/PHASE1_EDIT_PROTOCOL.md](../../docs/PHASE1_EDIT_PROTOCOL.md)
