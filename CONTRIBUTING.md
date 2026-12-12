# 参与贡献（Contributing Guide）

欢迎为 **演境 ActiScape** 提交代码、领域 Skill、评测样例或文档改进。为了保证多人并行开发与云端部署的稳定性，请遵循以下协作规范。

---

## 1. 分支策略

仓库维护一条主交付分支与三条长期模块分支：

| 分支 | 职责定位 |
| --- | --- |
| `main` | 主交付与最新稳定集成基线，保持随时可运行、可复测 |
| `dev/core` | 主前端工作台、`packages/scene-core`、`apps/service`、多智能体编排、双层 Harness 与云端代理 |
| `dev/assets` | `apps/asset-service` 外部 3D 资产生成与归一化管线 |
| `dev/skills-deploy` | 领域 Skill 池维护、知识库语料与 AgentArts 云端部署 |

### 推荐同步与提交流程

```bash
# 1. 拉取最新远端并同步 main 到当前开发分支
git fetch origin
git switch <your-branch>
git merge origin/main

# 2. 完成改动后在本地跑通相关测试并提交
git add <changed-files>
git commit -m "fix(scope): concise summary of change"

# 3. 推送分支并向 main 发起 Pull Request
git push origin <your-branch>
```

> 合入 `main` 后，请及时将最新的 `origin/main` 同步回个人开发分支，避免长期分叉。

---

## 2. 提交信息规范

建议使用 Conventional Commits 风格，便于自动生成变更记录与定位回归：

- `feat(scope): ...`：新增功能或能力
- `fix(scope): ...`：缺陷修复或协议兼容修正
- `perf(scope): ...`：渲染、计算或构建性能优化
- `docs(scope): ...`：文档、注释或示例更新
- `test(scope): ...`：新增或完善测试与评测集
- `chore(scope): ...`：工程配置、CI 或依赖维护

---

## 3. 提交前验证门禁

请根据修改范围至少执行以下检查，并在 PR 描述中附上实际运行结果：

```bash
# TypeScript 类型检查与前端构建
npm run build

# TypeScript 核心与服务测试
npm test

# Python 多智能体单元测试（修改 apps/agent 或 deploy/agentarts-minimal 时必跑）
npm run test:agent

# 涉及 deploy/agentarts-minimal 时做语法校验
python3 -m py_compile deploy/agentarts-minimal/*.py
```

若改动涉及接口结构、场景状态格式或 AgentArts 运行时，请同步更新对应文档（`docs/API.md`、`docs/AGENT_API.md`、`deploy/agentarts-minimal/README.md`）并注明是否需要重新构建 ARM64 镜像。

---

## 4. 交接清单要求

每次模块交付或 PR 说明建议写清以下 4 点：

1. **改动内容与边界**：实现了什么、未覆盖或仍处于降级/模拟状态的部分有哪些。
2. **运行与依赖条件**：新增了哪些环境变量、系统依赖或云端配置项（仅写变量名与说明，不写明文密钥）。
3. **验证证据**：运行了哪些自动化测试或真实场景案例，关键输出指标与截图/请求 ID 是什么。
4. **兼容性影响**：是否改动了场景 Schema、API 协议、端口约定或数据库迁移逻辑。

---

## 5. 安全与凭据红线

- **严禁提交任何敏感信息**：包括但不限于 `.env`、华为云 AK/SK、模型 API Key、Bearer 鉴权令牌、内网/服务器私密 IP、数据库文件、大体积模型权重或临时生成的调试目录。
- 新增配置项必须以空值或占位符形式登记在 `.env.example` 中。
- 复用第三方开源代码、模型或素材时，必须保留原作者版权与许可协议，并同步记录至 [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md)。
