# `scripts/` — 基准评测套件、云端打包与自动化验收脚本导览

本目录汇集 **演境 ActiScape**（北京师范大学人工智能学院 **BnuAgent** 团队）的论文/技术报告对比实验复现脚本、华为云 AgentArts ARM64 部署包构建工具及全链路自动化回归门禁。

---

## 1. 六大定量对比实验复现入口（`scripts/eval-v23/`）

技术文档与 README 中的定量实验指标均由 `scripts/eval-v23/` 与 `scripts/eval-ict-benchmark.mjs` 自动评测产出：

| 实验专题 | 对应评测脚本 | 评测指标与对照基线说明 |
| :--- | :--- | :--- |
| **实验 A1：2D 户型图正交重建精度** | `scripts/eval-v23/exp_a1_cubicasa10.py` | 基于 `CubiCasa5K` 样本测试墙体连通闭合率与毫米尺寸链比例标定误差（`≤1.0 mm`） |
| **实验 A2：鸿蒙 Remy 3DGS 点云切片消融** | `scripts/eval-v23/exp_a2_remy_ablation.ts` | 验证 `1.2–2.1 m` 胸高水平切片相比全高投影在滤除天花吊灯/地面杂物噪点上的墙体拟合收益 |
| **实验 B：SceneEval-25 整屋布局对比** | `scripts/eval-v23/exp_b_sceneeval25.py` | 对比单次大模型直接输出三维坐标基线 vs 本系统内层动静态几何裁决 + 有界回退（一次合格率 `25.0% → 80.0%`） |
| **实验 C：大规模几何与物理防撞压测** | `scripts/eval-v23/exp_c_physics_200.ts` | 在 200 组扰动场景上测试 `SAT-OBB` 防穿模、台面零悬空与 `autoRepairScene` 收敛耗时 |
| **实验 D：`EditScope` 单件局改零漂移** | `scripts/eval-v23/exp_d_editscope_v23.mjs` | 50 组自然语言局部改图指令评测非目标家具原位零误改率（`94.0%`）与确定性快路径耗时开销（降至约 `3%`） |
| **实验 E：`XAU` 连续时空动态隐患拦截** | `scripts/eval-v23/exp_e_xau_dynamic_30.ts` | 30 组动态生活剧本评测静态检查漏检的开门撞柜、夜间轮椅卡阻与高柜倒伏堵门主动拦截率 |
| **实验 F：外层 Harness 跨未见新户型迁移** | `scripts/eval-v23/run_exp_f2_24pairs_exact.py` <br /> `scripts/eval-v23/exp_f3_persona_and_stats.py` | 24 组跨户型迁移对评测外层习惯 Skill 补丁注入前后的居住者画像满足率（`57.9% → 74.0%`）与零新增碰撞门禁 |
| **实验 G：华为云 AgentArts 与鸿蒙生态实测** | `scripts/eval-v23/exp_g_huawei_ecosystem.ts` <br /> `scripts/eval-v23/exp_g3_live_health.mjs` | 核验 AgentArts 运行时 `v9`、IAM `V11-HMAC-SHA256` MCP 网关、盘古向量 RAG 命中分值与 60GHz 雷达覆盖率增益 |

---

## 2. 华为云 AgentArts 打包与评测集导出

| 脚本路径 | 用途说明 |
| :--- | :--- |
| `scripts/prepare-agentarts-bundle.mjs` | 构建自包含的华为云 AgentArts SWR ARM64 容器部署包（含 42 项领域 Skill 与盘古知识库语料） |
| `scripts/export-agentarts-evalset.mjs` | 导出 `deliverables/agentarts-eval/ict_track2_evalset_20.{csv,jsonl}` 标准化云端评测集 |
| `scripts/verify-agentarts-live.mjs` | 端到端验证线上 AgentArts 运行时与 MCP 工具网关连通性 |

---

## 3. 开发构建与质量门禁脚本

| 脚本路径 | 对应 NPM 命令与作用 |
| :--- | :--- |
| `scripts/run-all.mjs` | `npm run dev`：一键并行拉起场景服务、前端 Vite 开发服务与本地 Python Agent |
| `scripts/setup-agent.mjs` | `npm run agent:setup`：创建隔离 Python `.venv` 并安装 `apps/agent/requirements.lock` |
| `scripts/verify-reference.mjs` | `npm run test:reference`：校验上游基准提取清单 `docs/extraction-manifest.json` 完整性与 `scene-core` 零 DOM 依赖 |
| `scripts/modeling-parity.mjs` | `npm run test:parity`：校验 266 项参数化目录构件三维尺寸与几何建模一致性 |
