---
name: duplex-vertical-circulation
description: 面向 120-400㎡ 双层复式别墅与跃层公寓：科学组织 1F 公区与 2F 私区垂直动线、楼梯上下口 ≥1200mm 缓冲净空与挑空玻璃护栏安全规范。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.propose / candidate.preflight / candidate.review / candidate.render；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: layout
  activation: active
  judgement_refs: J-CIR-01,J-CIR-02,J-CIR-04,J-DOOR-01,J-OVER-01
  capabilities: scene.read,catalog.search,candidate.propose,candidate.preflight,candidate.review,candidate.render
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 双层复式楼梯净空与垂直动线规划

## 什么时候用
当方案为双层复式别墅、新中式合院、法式奶油跃层 Loft 或双层公共建筑时，作为主布局技能组织上下楼层功能分区与楼梯垂直交通核。

## 第 1 步 资产与硬件清单
1. 1F 公区：挑高会客沙发组、岛台餐厨、玄关换鞋区与智能中控屏 S2，楼梯起步处留足 ≥1200mm 缓冲前室。
2. 垂直交通核：净宽 ≥1050mm 实木钢梁楼梯 + 1050mm 高钢化玻璃挑空护栏，楼梯下方优先规划储物柜或端景造景。
3. 2F 私区：主卧康养套间、全景书房/露台及独立衣帽卫浴，二层走廊与楼梯洞口护栏保持 ≥1000mm 通行净宽。

## 第 2 步 空间布置原则
- 动静分层：1F 承担会客、用餐、社交与公共接待；2F 承担睡眠、研学与私密看护。
- 上下水对齐：1F 客卫/厨房与 2F 主卫尽量垂直对齐，楼梯口严禁正对门扇摆幅或高柜边角。

## 第 7 步 冲突修复
若楼梯起步区或二层回廊净宽不足 1000mm，自动微调沙发与边柜进深并收紧岛台边缘距离。

## 怎么验证
在整栋立体剖析与爆炸分层轴测视角下，检查 1F/2F 楼梯上下口净空、护栏连续性与零穿模碰撞。
