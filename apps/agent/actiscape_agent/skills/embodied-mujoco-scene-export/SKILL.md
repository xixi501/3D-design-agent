---
name: embodied-mujoco-scene-export
description: 校验三维空间门洞墙体切分、铰链可动关节（门扇/柜门）、家具刚体碰撞箱与雷达传感器位点，一键导出标准 MuJoCo MJCF (.xml) 物理仿真环境。
license: MIT
compatibility: 需要 scene.read / catalog.search / candidate.review；仅声明语义 capability，由固定代码门禁完成校验与提交。
metadata:
  version: 1.0.0
  status: verified
  level: structure
  owner: actiscape-v15
  kind: modifier
  activation: active
  judgement_refs: J-OVER-01,J-DOOR-01,J-WALL-01
  capabilities: scene.read,catalog.search,candidate.review
---

> v1 接入说明：本 Skill 只声明语义 capability，不能直接写正式场景、提交项目或执行任意脚本。所有修改必须形成候选，并由固定代码预检、渲染、审核和提交。

# MuJoCo 具身智能物理仿真导出规范

## 什么时候用
当高校科研团队或机器人开发者需要将设计完成的三维室内空间直接导出为具身智能训练与物理仿真环境时启用。

## 第 1 步 资产与硬件清单
1. 墙体按门窗洞口自动分段为独立静态 `geom`，保证机器人可真实穿越开启门洞。
2. 房门与可开启柜门生成标准 `hinge` 旋转关节，未锚固家具赋予 `freejoint`，墙锚与毫米波雷达写入标准 `site`。

## 第 2 步 空间布置原则
- 导出前必须确认全部家具无明显悬空与穿墙碰撞，地面标高统一为 `z = 0`。

## 第 7 步 冲突修复
若存在局部家具轻微交叠导致仿真初始排斥飞出，先执行确定性 `auto-repair` 消解穿插后再导出 `.xml`。

## 怎么验证
验证生成的 `.xml` 满足标准 `<mujoco>` XML 语法、包含完整 `<worldbody>` 墙体/家具/关节与传感器站点。
