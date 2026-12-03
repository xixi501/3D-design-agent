---
name: seismic-nonstructural-anchor
description: 对标 GB 50011-2010 §13.2 非结构构件抗震要求：自动识别高宽比超限的高大衣柜/书柜，规避砸床与封堵逃生门风险并规划 304 不锈钢 L 型防震墙锚。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.review；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: modifier
  activation: active
  judgement_refs: J-STA-01,J-DOOR-01,J-CIR-01,J-WALL-01
  capabilities: scene.read,catalog.search,candidate.review
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 7/8度抗震区高柜防倾覆墙锚规划

## 什么时候用
当项目位于 7/8 度抗震设防区或家庭画像包含「7度防震」约束时，用于审计并消除高大柜体地震倾覆隐患。

## 第 1 步 资产与硬件清单
1. 扫描所有高度 ≥1400mm 且高宽比超限的衣柜、书柜、仪器柜、餐边高柜。
2. 为每件高危柜体规划顶部 304 不锈钢加厚 L 型防倾覆固定器（含 M8 膨胀螺栓对装），在 3D 场景中落位金属墙锚支架。

## 第 2 步 空间布置原则
- 高柜前向倾覆扫掠包络严禁覆盖睡眠床区或封堵房间唯一逃生门开启扇区。
- 未加装墙锚的高柜须在 Rapier3D 8 秒地震波刚体演练中呈现真实倾覆告警，加装 FixedJoint 墙锚后稳固不倒。

## 第 7 步 冲突修复
若高柜无法远离床头或门洞，强制写入 `opt.wallAnchored = true` 并平移柜体远离门扇 350mm 以上。

## 怎么验证
运行 7/8 度地震波刚体演练与安全审计，确认 `SEISMIC_TOPPLE_BED_HAZARD` 与 `SEISMIC_TOPPLE_EXIT_BLOCKED` 全部清零。
