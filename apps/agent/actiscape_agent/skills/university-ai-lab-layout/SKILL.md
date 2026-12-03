---
name: university-ai-lab-layout
description: 针对高校双层科创实训中心与跨学科实验室：兼顾具身机器人演练净空区、双排实验工位 ≥1400mm 疏散通道、智慧研讨屏视距与安全护栏。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.propose / candidate.preflight / candidate.review / candidate.render；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: layout
  activation: active
  judgement_refs: J-CIR-01,J-CIR-02,J-DOOR-01,J-LIGHT-03,J-OVER-01
  capabilities: scene.read,catalog.search,candidate.propose,candidate.preflight,candidate.review,candidate.render
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 高校 AI 与具身智能实训空间规范

## 什么时候用
用于规划高校开源鸿蒙实训工坊、具身智能仿真实验大厅、跨学科研讨室及教师科研工位。

## 第 1 步 资产与硬件清单
1. 1F 实训测试区：中央预留 ≥3200×3200mm 机器人移动演练无障碍场地，周边排布防静电实训桌、仪器储物柜与总控白板。
2. 2F 研讨与导师区：阶梯或分组研讨长桌、华为智慧屏协作大屏、书架墙与舒适讨论休闲区。
3. 照明与智能管控：5000K 高显色护眼无主灯 + 华为中控屏 S2 一键切换「实训授课 / 研讨答辩 / 节能离室」。

## 第 2 步 空间布置原则
- 实训台间主通行与疏散通道 ≥1400mm，所有高大仪器柜贴实体承重墙并强制防震锚固。
- 演练场地边界清晰无悬空穿模，可直接导出标准 MuJoCo MJCF `.xml` 用于具身仿真训练。

## 第 7 步 冲突修复
若工位座椅侵占疏散主通道或遮挡紧急逃生门，自动缩减单排工位数量并外扩通道至 ≥1400mm。

## 怎么验证
检查通道净宽、仪器柜锚固状态、智慧屏观演视距与 MuJoCo 导出几何完整性。
