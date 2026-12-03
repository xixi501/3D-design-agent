---
name: commercial-flagship-showroom
description: 面向品牌智能家居旗舰体验店与现代智慧办公空间：构建「主入口迎宾—沉浸体验舱—智慧会议协作—开放工位」环形高转化展陈动线。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.propose / candidate.preflight / candidate.review / candidate.render；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: layout
  activation: active
  judgement_refs: J-CIR-01,J-CIR-02,J-DOOR-01,J-LIGHT-03,J-WALL-01
  capabilities: scene.read,catalog.search,candidate.propose,candidate.preflight,candidate.review,candidate.render
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 鸿蒙商业体验展厅与智慧办公动线

## 什么时候用
用于鸿蒙智家全屋智能旗舰体验厅、科技企业展厅、协作会议室及复合办公空间的快速方案构建与演示。

## 第 1 步 资产与硬件清单
1. 前场沉浸体验区：旗舰接待台、全景全屋智能样板体验客厅（含华为智慧屏 V5 Pro、Sound X 空间音频、中控屏 S2 体验墙）。
2. 中场交互演示区：PLC 智控模块展示台与开放洽谈圆桌组，主客流环形通道净宽 ≥1500mm。
3. 后场智慧办公区：8-10 人视频会议长桌、无线投屏大屏、高隔音办公工位与茶水吧台。

## 第 2 步 空间布置原则
- 入口第一视觉落点对准品牌主形象与智慧屏体验客厅，严禁杂物堆堵入口 2000mm 缓冲带。
- 展陈照明采用 3500K 重点洗墙与 4500K 办公区防眩照明分区控制，支持中控屏一键演示全场景切换。

## 第 7 步 冲突修复
若洽谈座椅或展台压缩主环形客流通道至 <1350mm，优先收窄非核心边柜并拉开岛台间距。

## 怎么验证
核查环形主通道宽度、入口视线通透度、五模场景联动与多机位写实展示构图。
