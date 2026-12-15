# 团队开发与服务协同规范

本文档定义 **北京师范大学人工智能学院 BnuAgent 团队** 在开发与维护 **演境 ActiScape** 过程中的服务端口约定、分支流程、共享守护脚本与质量门禁规范。

---

## 1. 标准服务端口

| 服务组件 | 默认端口 | 说明 |
| :--- | :---: | :--- |
| **工作台前端 + 权威场景服务** | `3131` | 对外统一 HTTP / SSE 服务入口（可通过 `PORT` 或 `ACTISCAPE_URL` 配置） |
| **Python 多智能体服务** | `3132` | 由场景服务 `/api/agent/*` 同源反向代理，默认仅监听本地回环地址 |
| **GPU 三维资产锻造服务** | `3133` | 托管 `rembg + Hunyuan3D-2 / 2mv + QEM` 异步建模管线（`ASSET_SERVICE_URL`） |

---

## 2. 分支与提交规范

- **`main`**：稳定发布分支，与对外演示环境及开源镜像保持同步，所有提交必须通过类型检查与自动化回归测试。
- **`dev/core`**：主干集成开发分支，承载场景内核、多智能体流水线、双层 Harness 与工作台交互迭代。
- **特性分支（`feat/*` / `fix/*`）**：针对独立算法模块、新增领域 Skill 或云端适配器开发，完成后经测试门禁合入主线。

### 日常提交流程

```bash
# 1. 同步主线最新基线
git fetch origin
git rebase origin/main

# 2. 运行提交前质量门禁
npm run typecheck
npm test
npm run test:agent

# 3. 显式暂存目标文件（严禁使用 git add -A 把临时实验产物或凭据带入仓库）
git add <explicit-paths>
git commit -m "feat(scope): concise engineering summary"
```

---

## 3. 全栈一键管理脚本（`ops/`）

仓库 `ops/` 目录提供了标准化的多服务生命周期管理脚本：

- `bash ops/start-stack.sh`：自动备份 SQLite 数据库至 `logs/projects.sqlite.bak`，拉起场景服务（`:3131`）、多智能体服务（`:3132`）与三维资产服务（`:3133`），并将当前运行分支与提交摘要写入 `logs/stack-status.json`。
- `bash ops/status.sh`：汇总当前运行提交、三项服务健康探针（`/api/health`）以及 GPU 显存状态。
- `bash ops/bootstrap.sh`：面向全新容器环境的自动化系统依赖校验、虚拟环境检查与服务恢复脚本。

---

## 4. 安全与仓库卫生红线

1. **凭据零入库**：严禁提交 `.env`、`*.csv` 密钥表、华为云 IAM `AK/SK`、API Token、个人账号 ID 或内网/宿主机私密 IP 地址。
2. **大文件管控**：GitHub 与 Gitee 单文件体积上限为 `100 MB`；模型权重、运行期生成的缓存资产（`data/`）及评测渲染产物（`test-results/`）均须保持在仓库之外。
3. **领域 Skill 严格清单校验**：新增或修改 `apps/agent/actiscape_agent/skills/` 下的领域技能后，必须通过 `SkillManifest` 模式校验与 `npm run test:agent`，确保 `index.v1.json` 索引与内容哈希一致。
