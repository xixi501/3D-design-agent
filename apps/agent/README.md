# `actiscape_agent` — 多智能体编排、42 项领域 Skill 池与双层演进 Harness

本目录承载 **演境 ActiScape**（北京师范大学人工智能学院 **BnuAgent** 团队）的 Python 多智能体推理核心，基于 `FastAPI + LangGraph` 构建，同时运行于本地开发栈（`:3132`）与**华为云 AgentArts SWR ARM64 生产运行时**（`actiscape-apikey` `v9`）。

---

## 1. 六大专职 Agent 真实代码流水线

系统将空间推理拆分为**确定性刚体微调快路径**与**六大最小权限专职 Agent**，严格按「先定房间外壳与功能清单 → 再按真实尺度检索模型 → 编译冻结 `EditScope` 白名单 → 求解精确毫米坐标与 `XAU` 生活剧本 → 只读审查与分路回退」接力执行：

| 流水线阶段 | 核心模块文件 | 职责与权限边界 |
| :--- | :--- | :--- |
| **确定性快路径** | `exact_edits.py` / `deterministic_layout.py` | 拦截明确数值型刚体微调（单件平移、旋转、改色、开关门灯），绕过大模型直通底层几何计算（约 `0.35 s`） |
| **角色 01 主控规划与路由** | `workflow.py` / `generation_flow.py` | 解析自然语言与居住者画像；无图纸时规划单室/多房/复式建筑外壳与待配清单；局改时锁定目标 ID |
| **角色 02 结构重建** | `floorplan_flow.py` / `floorplan_v4_2.py` | 调用像素墙线掩膜、断口闭合与尺寸链拟合工具，从 2D 图纸恢复闭合正交墙体与门窗洞口 |
| **角色 03 视觉感知** | `vision_client.py` / `floorplan_vision/` | 识别原图家具符号、朝向与主从围合聚类，输出结构化待匹配清单，不越权写墙体 |
| **角色 04 资产检索** | `catalog_search.py` / `hero_selector.py` / `photo_flow.py` | 按建好的房间尺度从 266 项标准构件、PBR 写实资产与拍照重建 3D 模型库匹配带真实毫米尺寸的候选池（`≤25` 项） |
| **角色 05 活动单元设计** | `multiroom_generator.py` / `room_composer.py` / `sandbox_solver.py` | 仅在冻结的 `EditScope` 白名单内划分主走廊、求解 `AU` 主从围合坐标与台面吸附高程，并编排 `XAU` 一日生活时间剧本 |
| **角色 06 空间与视觉审查** | `edit_execution.py` / `autonomous_harmonizer.py` | **严格只读**：结合俯视/`45°` 斜视快照与几何时空体检核验结果；摆位冲突退回角色 05 微调，模型尺寸过大退回角色 04 换选紧凑款（`≤3` 轮） |

---

## 2. 双层演进 Harness、42 项领域 Skill 与华为云生态对接

- **42 项模块化领域 Skill（`actiscape_agent/skills/`）**：由 `skill_registry.py` 统一加载并校验 `SkillManifest` 与内容 SHA-256 哈希锁，涵盖 **26 项空间主布局 + 10 项横断修饰 + 6 项全链路专项**。运行期按「代码短名单初筛 → 主控锁定 `1 主布局 + ≤2 横断修饰` → 遇冲突按需挂载 `layout-check-repair`」三步筛选。
- **外层经验自演化 Harness（`experience_harness.py` / `profile_evolution.py`）**：从用户有效的 2D/3D 手调与多轮冲突修复轨迹中按 **「居住者画像 × 房型空间原型」** 提炼通道净宽、门前留白与靠墙锚固偏好，通过历史户型几何回归门禁后晋升为结构化 Skill 补丁。
- **盘古向量 RAG 与 Studio A2A 协同（`rag_standards.py` / `procurement_client.py`）**：对接华为云盘古国标向量知识库 `actiscape-safety-standards`（本地语料同步存放于 `deliverables/agentarts-kb-a2a/task1-kb-corpus/`）与 Studio 原生 A2A 采购顾问子智能体 `actiscape-procurement-advisor`。

---

## 3. 本地开发与单元测试

```bash
# 初始化虚拟环境并安装锁定依赖
npm run agent:setup

# 运行全部 275+ 项多智能体路由、Skill 清单哈希锁与户型重建单元测试
npm run test:agent
```
