---
name: agentarts-a2a-bom-advisor
description: 通过华为云 AgentArts A2A 协议联动采购子智能体，依据安全审计结果与预算上限，自动生成含国标条文溯源的华为商城 VMALL 与防震五金精确 BOM 报价单。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.review；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: modifier
  activation: active
  judgement_refs: J-STA-01,J-LIGHT-03,J-CIR-04
  capabilities: scene.read,catalog.search,candidate.review
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# AgentArts 跨智能体硬件选型与预算配单

## 什么时候用
在安全体检或鸿蒙智家空间规划完成后，需要将改造方案转化为可落地采购的真实 SKU 清单、分项小计与预算校验报告时启用。

## 第 1 步 资产与硬件清单
1. 统计空间待整改项与已落位硬件：60GHz 康养雷达数量、中控屏 S2、PLC 主机 SE、无主灯/电动帘套件、304 不锈钢 L 型防震墙锚套数、助力扶手与零高差门槛条。
2. 对接华为云 AgentArts A2A 采购子智能体（`actiscape-procurement-advisor`）及 30 项真实价目目录进行选型。

## 第 2 步 空间布置原则
- 预算充裕时优先推荐主力旗舰套装；预算紧凑时自动切换高性价比降级方案并明确标注差额与分批采购建议。
- 每条 SKU 均须回溯至对应盘古知识库国标/鸿蒙切片编号（`KB-ACC-*` / `KB-SEI-*` / `KB-HMS-*`）。

## 第 7 步 冲突修复
若云端 A2A 子智能体因网络波动超 11s 未响应，自动无缝降级为同源本地精准价目引擎并保证 100% 算术核验无误。

## 怎么验证
核对所有 SKU 单价×数量=小计、分项合计=总价、预算状态判定与国标引用条文完整。
