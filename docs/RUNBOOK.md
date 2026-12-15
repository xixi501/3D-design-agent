# 演境 ActiScape 全栈运行、备份与排障手册

本文档提供 **演境 ActiScape** 生产环境与本地开发环境的服务启动、健康检查、SQLite 数据备份恢复及常见故障排查流程。

---

## 1. 运行环境与端口拓扑

- **Node.js**：`24.x`（参见 `.nvmrc`，由 `package-lock.json` 锁定依赖）
- **Python**：`3.11+`（多智能体服务依赖见 `apps/agent/requirements.lock`）
- **渲染与几何栈**：前端 `Three.js 0.160.0 + TypeScript + Vite`；权威场景服务 `Fastify 5 + better-sqlite3`

| 服务模块 | 默认端口 | 职责说明 |
| :--- | :---: | :--- |
| **权威场景服务 + WebGL 工作台** | `3131` | 对外统一 HTTP / SSE 入口，托管前端静态资源、`/api/*` 事务接口与云端代理 |
| **多智能体与双层 Harness 服务** | `3132` | `FastAPI + LangGraph` 编排服务，由 `3131` 同源代理（`/api/agent/*`） |
| **GPU 三维资产锻造服务** | `3133` | 实物照片前景去背、`Hunyuan3D-2 / 2mv` 建模与 `QEM` 减面服务 |

---

## 2. 启动与健康检查

### 开发热更新模式

```bash
npm ci
npm run agent:setup
cp .env.example .env
npm run dev
```

### 生产构建与后台守护启动

```bash
npm run build
bash ops/start-stack.sh
bash ops/status.sh
```

验证服务连通性：

```bash
curl --fail http://127.0.0.1:3131/api/health
```

正式项目数据库（`projects.sqlite`）与持久化三维模型资产（`assets/`）统一存放于 `ACTISCAPE_DATA_DIR` 指定的数据目录中（默认 `./data`）。请勿将运行期数据目录或 `.env` 提交至 Git 仓库。

---

## 3. 自动化回归验证

```bash
# 1. 上游基准模块提取哈希与零浏览器依赖核验
npm run test:reference

# 2. TypeScript 类型检查与场景几何 / EditScope / 导出单元测试
npm run typecheck
npm test

# 3. Python 多智能体工作流、42 项领域 Skill 清单与户型重建测试
npm run test:agent
```

所有新增测试输出与临时截图均写入 `.gitignore` 忽略的 `test-results/` 目录，不会污染业务数据目录。

---

## 4. 停服备份与数据恢复

1. 暂停写请求，向服务发送 `SIGTERM` 或执行停止脚本，确认进程正常退出。
2. 完整复制 `ACTISCAPE_DATA_DIR` 数据目录（含 `projects.sqlite`、可能存在的 `-wal` / `-shm` 日志文件及 `assets/` 目录），并记录当前 Git 提交哈希。
3. 恢复时将 `ACTISCAPE_DATA_DIR` 指向备份目录启动服务，访问 `/api/health` 并在工作台中核验历史版本撤销/重做及自定义 GLB 贴图加载。

```bash
cp -a data /var/backups/actiscape-backup-$(date +%Y%m%d)
ACTISCAPE_DATA_DIR=/var/backups/actiscape-backup-$(date +%Y%m%d) npm start
```

---

## 5. 常见错误码排障

- `REVISION_CONFLICT`（HTTP 409）：客户端所持 `baseRevision` 已过期，应重新拉取最新项目快照并基于新版本重放用户意图，严禁仅替换版本号强行覆盖。
- `OPERATION_CONFLICT`（HTTP 409）：同一 `operationId` 被用于不同负载内容，请检查调用方幂等请求 ID 生成逻辑。
- `MISSING_ASSETS`：导入 JSON 工程时缺少外部引用的自定义 GLB 文件，需先上传对应 GLB 资产并在导入时提供 `assetMap` 映射。
- `UNSUPPORTED_GLB`：系统接收具有有效三维体积、内嵌 PNG/JPEG 贴图的标准未压缩 glTF 2.0 `.glb` 模型（单文件上限 `50 MB` / `300 万` 顶点）。
- `better-sqlite3` 原生模块报错：确认当前 `node -v` 为 `v24.x` 后重新执行 `npm ci`。
