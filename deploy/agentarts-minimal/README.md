# 华为云 AgentArts 运行时与 MCP 网关部署指南

本目录封装了 **演境 ActiScape** 在华为云 AgentArts（`cn-southwest-2` 西南-贵阳一）上的 ARM64 智能体运行时入口与 MCP 网关调用客户端。

---

## 1. 组件概览

| 文件 | 职责 |
| --- | --- |
| `app.py` / `agent.py` | 基于 `agentarts.sdk.AgentArtsRuntimeApp` 的双入口，暴露 `/ping` 与 `/invocations`，兼容官方 `agentarts configure` 与手动容器启动 |
| `task_runtime.py` | 负责容器内执行 `action="run_task"`（完整 `apps/agent` 多智能体 `Workflow`）与只读 `mode="check"` 路由 |
| `mcp_gateway.py` | 华为云 AgentArts MCP 网关客户端，内置 IAM **`V11-HMAC-SHA256`** 派生签名、`/mcp/` 规范路径、SSE（`text/event-stream`）JSON-RPC 解析与重试错误处理 |
| `Dockerfile` | 面向 ARM64 Linux 的精简运行时构建模板（不打包 `.env` 或本地数据目录） |

### 支持的调用动作

- **`action="probe"`**：平台连通性与场景工具冒烟测试。
- **`action="run_task"`（编辑/生成）**：运行完整多智能体 `Workflow`，通过受控场景 API 读取项目、生成候选、校验并原子提交。
- **`action="run_task"`（`mode="check"` 只读检查）**：调用华为云 AgentArts MCP 网关 `actiscape-tools` 的 `actiscape-scene_get_scene_checks` 工具，执行无副作用的几何与门窗净空检查，返回真实 `mcpRequestId`、场景 `revision` 与冲突列表。

---

## 2. 当前生产部署基线（已端到端验证）

- **部署区域**：华为云西南-贵阳一（`cn-southwest-2`）
- **智能体运行时**：`actiscape-apikey`（入站认证：API Key）
- **线上镜像**：`swr.cn-southwest-2.myhuaweicloud.com/bnuagent/actiscape-agentarts:v0.10.1-ict`（原生 `linux/arm64`）
- **线上版本**：`v9`，访问方式 `Latest` 指向 `v9`，运行状态正常
- **MCP 网关**：`actiscape-tools`（入站认证：IAM 认证，工具：`actiscape-scene_get_scene_checks`）

### MCP 网关协议关键要求（已在 `mcp_gateway.py` 实现）

1. **签名算法**：使用华为云 IAM **`V11-HMAC-SHA256`**（HKDF-SHA256 派生密钥，范围 `<YYYYMMDD>/<region>/agentarts`），而非旧版 APIG `SDK-HMAC-SHA256`。
2. **规范路径**：`CanonicalURI` 必须保留尾斜杠 `/mcp/`。
3. **必需请求头**：携带 `Accept: application/json, text/event-stream` 与 `X-Sdk-Content-Sha256: UNSIGNED-PAYLOAD`（且规范请求体哈希使用 `UNSIGNED-PAYLOAD`）。
4. **流式响应解析**：网关成功响应为 SSE 格式（`event: message` + `data: {"jsonrpc":"2.0",...}`），客户端需从 SSE 帧中提取 JSON-RPC 负载并在 `HTTPError` 时透传服务端诊断详情。

---

## 3. 环境变量清单

> 所有密钥类环境变量仅在华为云 AgentArts 控制台或宿主机的受控 `.env` 中配置，严禁硬编码或提交至 Git。

### 3.1 AgentArts 运行时容器内环境变量

| 变量名 | 必填 | 说明 |
| --- | :---: | --- |
| `ACTISCAPE_SCENE_URL` | 是 | 运行时可达的场景服务 HTTPS 入口地址 |
| `ACTISCAPE_TOOL_TOKEN` | 是 | 场景服务 Bearer 鉴权令牌 |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` | 是 | 推理模型凭据与模型名（或对应的 MaaS `MODEL_*` 配置） |
| `AGENTARTS_MCP_URL` | 否 | AgentArts MCP 网关 `/mcp` 地址（默认指向 `actiscape-tools`） |
| `AGENTARTS_MCP_AK` / `AGENTARTS_MCP_SK` | 是（启用 MCP 时） | 调用 IAM 认证 MCP 网关的华为云访问密钥（兼容 `HUAWEICLOUD_SDK_AK` / `SK`） |
| `AGENTARTS_MCP_SECURITY_TOKEN` | 否 | 临时安全令牌（使用 STS 临时凭据时提供） |
| `AGENTARTS_MCP_REGION` | 否 | IAM 签名区域（默认自动从网关域名提取，如 `cn-southwest-2`） |
| `AGENTARTS_MCP_SERVICE` | 否 | IAM 签名服务名（默认 `agentarts`） |
| `AGENTARTS_TASK_TIMEOUT` | 否 | 单次任务超时秒数（默认 `240`） |
| `RUNTIME_PORT` / `AGENT_RUN_PORT` | 否 | 容器监听端口（AgentArts 默认 `8080`） |

### 3.2 演境场景服务端（`apps/service`）云端代理环境变量

| 变量名 | 说明 |
| --- | --- |
| `AGENTARTS_INVOCATIONS_URL` | 华为云 AgentArts Runtime `Latest` 的 `/invocations` 调用地址 |
| `AGENTARTS_BEARER_TOKEN` | 调用 `actiscape-apikey` 所使用的 API Key / Bearer 令牌 |
| `AGENTARTS_TIMEOUT_MS` | 服务端转发至云端运行时的超时毫秒数 |

---

## 4. 构建与发布流程

### 方式 A：生成自包含 ARM64 部署包（推荐）

在仓库根目录执行：

```bash
npm run build:agentarts-bundle
# 产物目录：dist/agentarts-bundle/
```

产物包含 `app.py`、`agent.py`、`task_runtime.py`、`mcp_gateway.py`、`actiscape_agent/`（含完整 42 个 Skills）、`requirements.txt`、`Dockerfile` 与 `DEPLOY_RUNBOOK.md`。

### 方式 B：通过 GitHub Actions 构建 ARM64 镜像

仓库内置 `.github/workflows/build-agentarts-arm64.yml`，可在 CI 中构建 `linux/arm64` 镜像并推送至华为云 SWR。

> 注意：华为云 AgentArts 仅支持 **ARM64 (`linux/arm64`)** 镜像；上传 x86_64 镜像会导致启动或调用失败。镜像推送完成后，在 AgentArts 控制台编辑 `actiscape-apikey`，切换至新镜像标签并保存为新版本，确保 `访问方式 -> Latest` 指向最新版本号且状态显示为 `正常`。

---

## 5. 本地联调与真云验收

### 本机启动运行时冒烟

```bash
RUNTIME_PORT=3080 .venv/bin/python deploy/agentarts-minimal/app.py
curl -s http://127.0.0.1:3080/ping
node scripts/platform-probe.mjs
```

### 线上端到端校验

1. **检查代理状态**：请求 `GET /api/agentarts/status`（携带场景服务 Bearer 令牌），确认 `configured: true` 且 `endpoint` 指向 `Latest`。
2. **真云只读 MCP 巡检**：通过工作台或 `POST /api/agent/conversations/:cid/tasks` 发送只读检查指令（例如「只检查鞋柜有没有挡门」），正常情况下应返回：
   - `status: "completed"`
   - `cloud: true`
   - `result.fallback: null`
   - `result.tool: "actiscape-scene_get_scene_checks"`
   - 真实的云端 `result.mcpRequestId` 与检出的空间冲突码（如 `DOORWAY_BLOCKED`、`DOOR_CABINET_CONFLICT`）。
3. **容错降级说明**：若云端 MCP 网关临时出现凭据缺失或网络波动，`apps/service/src/agent-proxy.ts` 会仅对该次只读检查自动降级到本地 `checkScene` 引擎，返回 `cloud: false` 与 `fallback: "local_checks"`，且不会误触发全局熔断；待云端恢复后下一次请求即自动回归真云链路。
