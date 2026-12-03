---
name: harmonyos-whole-home-plc
description: 在全屋与多层空间统一规划华为 PLC 主机、智能中控屏 S2、Sound X 空间音频、60GHz 毫米波传感器与智能磁吸无主灯/电动帘联动布点。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.review；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: modifier
  activation: active
  judgement_refs: J-LIGHT-03,J-CIR-01,J-WALL-01
  capabilities: scene.read,catalog.search,candidate.review
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# 鸿蒙全屋智能 PLC 与五模声光组网

## 什么时候用
当用户需要为住宅、复式别墅、医养中心或智慧展厅部署华为鸿蒙智家（HarmonyOS 全屋智能）PLC 边缘网关、智能中控屏 S2、Sound X 空间音频、60GHz 康养雷达及五大场景声光帘联动时启用。

## 第 1 步 资产与硬件清单
1. 玄关或弱电核心墙面布设华为全屋智能主机（PLC）与智能中控屏 S2（安装中心高度 1400mm，避开门扇开启净空区）。
2. 主活动区配置华为智慧屏 V5 Pro 与 Sound X 空间音频节点，保证 360° 声场覆盖主沙发与会客区。
3. 卧室、卫浴与走廊顶角布设华为 AI 辅助康养传感器（60GHz 毫米波，安装高度 2600-2800mm），覆盖率 ≥85%。
4. 落地窗内侧预留 180mm 电动梦幻帘盒空间，天棚采用 2700K-5000K 可调无主灯磁吸轨道灯。

## 第 2 步 空间布置原则
- 保持中控屏前方 ≥900mm 操作净空，严禁被高柜遮挡。
- 五大场景模式（归家迎宾、专注办公、影院沉浸、适老起夜、离家布防）须在灯光色温、窗帘开合度、影音与雷达告警间保持一致联动。

## 第 7 步 冲突修复
若高柜遮挡 60GHz 毫米波主视距导致覆盖率 <85%，优先平移高柜至次要实墙或调整吸顶传感器安装坐标，直至地面跌倒监测面无盲区。

## 怎么验证
核对全屋 PLC 连线连通性、中控屏净空、无主灯色温切换与毫米波热力图覆盖率 ≥85%。
