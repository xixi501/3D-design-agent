---
name: medical-rehab-accessibility
description: 针对智慧医养结合康复照护中心与适老病区：强制保障 Ø1500mm 轮椅回转圆、≥1200mm 护理转运通道、双床护距与全覆盖 60GHz 防跌倒监测。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.propose / candidate.preflight / candidate.review / candidate.render；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: layout
  activation: active
  judgement_refs: J-CIR-01,J-CIR-04,J-BATH-01,J-BATH-02,J-LIGHT-03,J-STA-01
  capabilities: scene.read,catalog.search,candidate.propose,candidate.preflight,candidate.review,candidate.render
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 医养康复病区无障碍与毫米波守护布局

## 什么时候用
面向双层智慧医养中心、社区康养驿站与高龄照护病房，落实 GB 50763-2012 无障碍规范与华为鸿蒙 60GHz 毫米波非接触跌倒/呼吸守护。

## 第 1 步 资产与硬件清单
1. 1F 康复与分诊区：低位无障碍护士接待台、康复平行训练区、等候休闲沙发组与轮椅停放位。
2. 2F 看护病房与助浴间：双侧留足 ≥1000mm 护理转移带的适老病床、床头呼叫中控面板、助浴扶手与防滑零高差卫浴。
3. 鸿蒙守护阵列：每间病房及助浴间吸顶布设 60GHz 防跌倒毫米波雷达，联动护士站告警大屏与夜间 2700K 循迹灯带。

## 第 2 步 空间布置原则
- 所有主通道净宽 ≥1200mm，病房及助浴间核心留出完整 Ø1500mm 轮椅回转净空圆。
- 所有高于 1400mm 的药品柜与储物衣柜必须加装 L 型防震墙锚，严禁高柜临床摆放。

## 第 7 步 冲突修复
一旦检测到 `WHEELCHAIR_TURNING_BLOCKED` 或 `SENSOR_BLIND_SPOT`，优先重排可移动座椅与茶几并优化吸顶雷达坐标。

## 怎么验证
执行三重安全审计，确认无障碍回转圆 ≥Ø1500mm、零高柜倾覆隐患、60GHz 雷达全区覆盖率 ≥90%。
