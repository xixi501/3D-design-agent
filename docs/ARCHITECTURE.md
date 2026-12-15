# 演境 ActiScape 全栈系统架构说明

本文档定义**演境 ActiScape**（北京师范大学人工智能学院 **BnuAgent** 团队作品）的生产级模块边界、双层演进 Harness、六大专职 Agent 编排契约、华为云 AgentArts 端云协同拓扑以及共享几何内核职责。

---

## 1. 全栈分层拓扑与双层演进 Harness

![演境 ActiScape 全栈系统架构](assets/readme/architecture_fullstack.png)

系统按职责解耦为五个核心运行时单元，所有正式场景状态统一由 Node/Fastify 权威服务裁决落库：

1. **共享三维几何与连续时空内核（`packages/scene-core`）**：零 DOM / 浏览器依赖的纯 TypeScript 核心库，统一维护 `0.01 mm` 精度场景数据模型、`HouseSpec` 编译、有向包围盒 `SAT-OBB` 相交检测、台面支撑关系核验、门扇/衣柜门/抽屉旋转抽拉动态包络、欧氏距离变换场多尺度 `A*` 寻路、Housner 7 度地震高柜摇摆判据以及顶装 60GHz 雷达三维 `Slab` 射线遮挡场计算。
2. **端侧交互工作台（`apps/editor`）**：基于 `Three.js`、`Rapier3D` 与路径追踪渲染器构建的 2D/3D 分屏同步编辑器，提供实时拖拽旋转改色、`XAU` 虚拟化身一日生活剧本漫游、地震防倒左右同屏推演、华为全屋智能中控屏 S2 数字孪生面板与相机视锥锁定的同机位实景渲染出图。每个视图绑定显式项目修订号（`revision`），通过 `HTTP REST + SSE` 接收权威版本广播，杜绝并发覆盖。
3. **权威场景与工程交付服务（`apps/service`）**：唯一拥有 SQLite 正式场景数据库写权限的服务端。负责 200 步跨会话事务历史（`store.ts`）、`EditScope` 版本授权登记与 SHA-256 受保护状态摘要校核（`edit-authorizations.ts`）、华为云 AgentArts API Key 优先路由与单次只读本地兜底代理（`agent-proxy.ts`）、云端 MCP Bearer 安全回调（`/api/mcp/*`），以及一键导出标准 `.glb`、毫米级 AutoCAD `.dxf`、具身仿真 `MuJoCo (.xml)` 与六章 PDF 交付方案书。
4. **多智能体与双层 Harness 服务（`apps/agent`）**：基于 `FastAPI + LangGraph` 编排确定性快路径与六大专职 Agent，管理 **42 项模块化领域 Skill**（含内容 SHA-256 清单锁），并持久化外层 Harness 跨户型经验提炼与历史户型几何回归门禁。
5. **GPU 三维资产锻造服务（`apps/asset-service`）**：独立异步幂等建模服务（`:3133`），支持 Tesla V100 GPU 实机推理与本地 Demo 双模式，串联 `rembg` 自动前景去背、开源 `Hunyuan3D-2 / 2mv` 几何纹理扩散生成、连通分量浮块净化、`QEM` 二次误差网格减面（`50 万面 → 2 万面`）及底面中心与毫米高度物理标定。

---

## 2. 六大专职 Agent 流水线与 `EditScope` 事务边界

![六大专职 Agent 最小权限接力流水线](assets/readme/architecture_agents_xau.png)

系统严格分离**大模型的空间语义规划能力**与**底层代码的确定性几何裁决权限**：

- **确定性刚体微调快路径（`deterministic.py`）**：针对明确数值型单件平移、旋转、改色与开关门灯指令，直接绕过大模型推理并交由几何代码计算，平均耗时约 `0.35 s`。
- **先建壳立清单、再按尺度检索、后锁白名单落位（`workflow.py`）**：
  - 自然语言新建或改图时，由**角色 01 主控规划与路由 Agent**（`generation_flow.py`）先行冻结单室/多房/复式房间外壳与待配家具品类清单；上传 2D 户型图或鸿蒙 Remy 3DGS 点云时，切换至**角色 02 结构重建 Agent** 与**角色 03 视觉感知 Agent** 提取正交墙体门窗与原图家具聚类清单。
  - **角色 04 资产检索 Agent** 依据已确定的房间尺度检索 266 项标准构件、PBR 英雄资产及自定义拍照重建 GLB 模型，返回带真实毫米尺寸的候选资产池（`≤25` 项；局部改图无新增家具时自动跳过）。
  - 服务端在进入布局求解前独立编译并冻结 **`EditScope` 白名单**，锁定房间外壳、获准资产池与目标可改属性掩码，同时计算其余非目标家具的 SHA-256 保护摘要。
  - **角色 05 活动单元设计 Agent** 仅在 `EditScope` 授权边界内求解静态活动单元（`AU`）主从围合毫米坐标、台面吸附高程，并结合居住者画像编排可执行活动单元（`XAU`）一日生活时间剧本。
  - **角色 06 空间与视觉审查 Agent** 严格只读，联合俯视图/`45°` 斜视渲染快照与时空几何引擎核验穿模、悬空、门柜开合包络及 `XAU` 动态试住轨迹。检出摆位冲突时按「挡门 → 碰撞 → 遮窗与通道」优先级退回角色 05 微调；检出模型尺寸过大无法容身时退回角色 04 换选紧凑规格（最多 3 轮）。任何角色均无权绕过 `apps/service` 直接写正式数据库。

---

## 3. 华为云 AgentArts 端云协同链路

在生产环境中，`apps/service` 与华为云 **AgentArts（西南-贵阳一 `cn-southwest-2`）** 通过双向安全协议协同：

1. **正向智能体调度**：`agent-proxy.ts` 优先通过 API Key 通道调用云端 **SWR ARM64 运行时** `actiscape-apikey`（`Latest → v9`），并支持与 Studio 原生编排的 **A2A 采购顾问子智能体** `actiscape-procurement-advisor` 按强类型 JSON 契约协同核算防震五金与鸿蒙智家设备配单。
2. **反向 MCP 工具网关与盘古 RAG**：云端运行时通过华为云 **IAM `V11-HMAC-SHA256` 签名**（含 HKDF 派生签名密钥与 `text/event-stream` SSE JSON-RPC 帧解析）调用 `actiscape-tools` MCP 网关挂载的 8 项场景几何体检与三维重建工具，并实时检索基于 `pangu_embedding + pangu_rerank` 构建的 `actiscape-safety-standards` 盘古国标向量知识库（41 条权威规范切片）。

---

## 4. 基础画布模块提取与可追溯性

`packages/scene-core/src/inherited/` 与 `apps/editor/src/modeling/` 中的基础参数化家具绘制及墙体闭合辅助函数由固定上游 `house-plan-designer@b94183f9`（MIT）经 Babel 语法作用域闭包工具（`scripts/analyze-upstream.mjs`、`scripts/extract-upstream.mjs`）结构化提取，并统一映射至模块化 `three@0.160.0` 与类型化 TypeScript 接口：

| 上游符号 | 模块化语义职责 |
| :--- | :--- |
| `Hc / q0 / yu` | 家具实例结构、标准参数化目录定义与分组元数据 |
| `Wc / D4 / nM` | 墙体正交几何闭合、房间多边形拓扑识别与 `roomLabelArchive` 标签恢复 |
| `Gb / xd` | `HouseSpec` 场景结构导入与空白工程初始化 |
| `Zg / Ts` | 二维占地多边形分解与分离轴定理（SAT）相交检测 |
| `Fh / Ov` | 二维平面构件符号绘制与三维参数化网格生成 |
| `Ns / yi / Pt` | 定制柜体参数归一化、分段切分与门扇抽屉部件构建 |
| `Ko / Qu / Sv / qC` | 地面材质、墙面涂装与自定义铺砖纹理映射 |

提取清单固化于 [extraction-manifest.json](extraction-manifest.json)，由 `npm run test:reference` 自动校验上游十份基准文件哈希、零残余捆绑 Three.js 块以及 `scene-core` 的零浏览器环境依赖；完整第三方许可声明详见 [THIRD_PARTY.md](THIRD_PARTY.md)。
