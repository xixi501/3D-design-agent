# `@actiscape/scene-core` — 共享三维几何与连续时空物理内核

本包是 **演境 ActiScape**（北京师范大学人工智能学院 **BnuAgent** 团队）的零浏览器依赖纯 TypeScript 几何与连续时空计算内核，被端侧 WebGL 工作台（`apps/editor`）与权威场景服务（`apps/service`）共同引用，确保前后端在毫米级空间裁决与动态推演上保持严格一致。

---

## 1. 坐标系与精度约定

- **权威存储与计算单位**：毫米（`mm`，内部几何容差支持 `0.01 mm`），地面平面为 `(x, y)`，离地高程为 `z`，平面偏航角为 `rot`（度）。
- **Three.js / glTF 渲染映射**：导出与渲染时按 `1 m = 1000 mm` 映射至右手米制坐标 `(x / 1000, z / 1000, y / 1000)`，偏航角映射为 `-rot`。
- **纯净性约束**：本包严禁引用 `window`、`document`、`localStorage` 或 `IndexedDB`，由 `npm run test:reference` 自动门禁校验。

---

## 2. 核心源码模块导览

| 源码文件 | 核心职责与算法实现 |
| :--- | :--- |
| `src/types.ts` / `src/scene-contracts.ts` | 正式场景快照、墙体节点、门窗洞口、参数化与外部 GLB 家具、房间标签档案及事务命令类型定义 |
| `src/au-xau.ts` | **静态活动单元（AU）→ 可执行活动单元（XAU）编译器**：将家具主从聚类与居住者画像编译为带时间序列的一日生活剧本与四项可执行时空契约 |
| `src/nav-pathfinder.ts` | **欧氏距离变换场与多尺度 `A*` 时空寻路器**：在 `50 mm` 离散栅格上按 `260 / 320 / 425 mm` 人体与轮椅膨胀半径执行连续轨迹通行核验 |
| `src/safety-audit.ts` | **四维安全与智家感知审计**：门扇/柜门/抽屉全开合动态包络、`Ø1500 mm` 轮椅无障碍回转圆、Housner 7 度地震高柜倾覆判据与 60GHz 雷达三维 `Slab` 射线遮挡场计算 |
| `src/auto-repair.ts` / `src/placement.ts` | **多目标向量化落位与有界自修复求解器**：`100 mm` 离散网格寻优、主从围合朝向校正、台面支撑高程吸附，按「挡门 → 碰撞 → 遮窗与通道」优先级微调冲突单件 |
| `src/remy-ply-slicer.ts` | **华为鸿蒙 Remy 3DGS 点云重建器**：解析二进制高斯点云 `.ply`，提取 `1.2–2.1 m` 胸高水平高程切片，滤噪拟合闭合正交墙体与既有家具包围盒 |
| `src/floorplan.ts` / `src/floorplan-measurement.ts` | **2D 户型图正交重建与尺寸链标定**：连通域墙体提取、`≤130 px` 断口闭合、毫米尺寸链线性回归比例拟合（误差 `≤1.0 mm`） |
| `src/candidate.ts` / `src/validation.ts` | **`EditScope` 候选命令重放与确定性几何门禁**：校验目标白名单、属性掩码、`SAT-OBB` 有向包围盒穿模与房间多边形越界 |
| `src/mujoco-export.ts` | **具身智能 `MuJoCo (.xml)` 物理场景编译器**：生成带门柜铰链可动关节、刚体碰撞箱与传感器位点的标准 MJCF 仿真文件 |

---

## 3. 验证命令

```bash
# 运行类型检查与核心几何/时空/点云/防倒单元测试
npm run typecheck
npm test
```
