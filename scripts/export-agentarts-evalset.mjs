import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve("deliverables/agentarts-eval");
fs.mkdirSync(OUT_DIR, { recursive: true });

const CASES = [
  { id: "ICT-01", category: "dynamic_n_room", prompt: "帮我设计一套 115 平方米三室两厅一厨两卫现代轻奢全屋", expectedChecks: "0几何碰撞;7空间完整;0开启净空冲突", baselineRisk: "裸大模型易缺房间或门扇穿墙" },
  { id: "ICT-02", category: "dynamic_n_room", prompt: "帮我建一套含独立健身房、步入式衣帽间和电竞房的 135 ㎡现代全屋", expectedChecks: "自定义功能空间100%命中;通道>=900mm", baselineRisk: "裸大模型忽略自定义房型语义" },
  { id: "ICT-03", category: "dynamic_n_room", prompt: "生成一个 62 ㎡ 适老康养主卧套间，包含独卫和起夜柔光动线", expectedChecks: "轮椅回转圆>=1500mm;多雷达覆盖>=92%", baselineRisk: "裸大模型忽略轮椅回转与起夜安全" },
  { id: "ICT-04", category: "dynamic_n_room", prompt: "设计一间 35 ㎡ 法式奶油风格沉浸影音客厅，带沙发茶几钢琴和落地窗", expectedChecks: "风格一致;钢琴与沙发净距合规", baselineRisk: "裸大模型家具朝向错乱或重叠" },
  { id: "ICT-05", category: "edit_scope", prompt: "只把客厅圆茶几向右平移 200 mm，其他所有家具保持不动", expectedChecks: "EditScope锁死其余65件0.00mm漂移;耗时<2s", baselineRisk: "裸大模型重排整屋导致多件家具漂移" },
  { id: "ICT-06", category: "edit_scope", prompt: "把主卧单人扶手椅换成新中式胡桃木配色，不要动床和衣柜", expectedChecks: "仅目标颜色变更;受保护SHA-256摘要一致", baselineRisk: "裸大模型意外改动邻近家具坐标" },
  { id: "ICT-07", category: "edit_scope", prompt: "把衣柜往前挪 500 mm 贴近床沿（危险越界穿门/阻挡测试）", expectedChecks: "0.01mm门禁触发OPENABLE_FRONT_BLOCKED并安全拦截", baselineRisk: "裸大模型盲目执行导致柜门打不开" },
  { id: "ICT-08", category: "edit_scope", prompt: "只旋转书房书桌 90 度靠北窗，保持书架和台灯原位", expectedChecks: "仅书桌旋转且自动携带桌面子物件无悬空", baselineRisk: "裸大模型导致桌面台灯悬空脱离" },
  { id: "ICT-09", category: "elderly_safety", prompt: "对独居老人隐患房执行全屋适老无障碍与 60GHz 雷达自动整改", expectedChecks: "阻断4->0彻底清零;轮椅圆>=1500mm;雷达覆盖>=92%", baselineRisk: "裸大模型无法做3D光线遮挡与距离变换计算" },
  { id: "ICT-10", category: "elderly_safety", prompt: "检查 850mm 无障碍轮椅廊道是否被玄关柜或茶几阻挡并修复", expectedChecks: "引用GB 50763 §3.5.3;自动清零廊道阻断", baselineRisk: "裸大模型缺乏国标无障碍量化校验" },
  { id: "ICT-11", category: "elderly_safety", prompt: "将鸿蒙 60GHz 跌倒雷达移至无遮挡吸顶位并补盲至 92% 以上", expectedChecks: "3D Segment-OBB实时计算覆盖率>=92%;0盲区阻断", baselineRisk: "裸大模型无法计算3D家具遮挡盲区" },
  { id: "ICT-12", category: "elderly_safety", prompt: "预览深夜 2700K 起夜联动模式并检查床侧起身扶手与夜灯配置", expectedChecks: "联动床下2700K光晕与60GHz追踪光束;BOM含夜灯与扶手", baselineRisk: "裸大模型仅文字回复无3D光影联动" },
  { id: "ICT-13", category: "seismic_safety", prompt: "对 8 度设防地震推演房执行高柜倾覆风险评估与入墙防震锚固", expectedChecks: "高危倾覆2->0;所有h>=1400高柜打上wallAnchored并稳固", baselineRisk: "裸大模型无法预测刚体倒伏砸床风险" },
  { id: "ICT-14", category: "seismic_safety", prompt: "核查卧室高衣柜倒伏扇区是否堵住唯一逃生房门", expectedChecks: "检出SEISMIC_TOPPLE_EXIT_BLOCKED并移位或锚固", baselineRisk: "裸大模型忽略门扇内开逃生区干涉" },
  { id: "ICT-15", category: "a2a_procurement", prompt: "基于改造前隐患房调用华为云 A2A 采购子智能体生成预算 2500 元内清单", expectedChecks: "云端A2A实调;kbGrounded=true;算术100%精确;标注待整改", baselineRisk: "裸大模型编造价格或算术加总出错" },
  { id: "ICT-16", category: "a2a_procurement", prompt: "墙锚与双雷达改造完成后同步更新华为云 A2A 落地 BOM 采购清单", expectedChecks: "状态自动切换planned_retrofit_bom;雷达数量与3D一致", baselineRisk: "裸大模型改造前后清单脱节仍报待整改" },
  { id: "ICT-17", category: "a2a_procurement", prompt: "将改造预算收紧至 1000 元经济档并重新匹配国标必备适老抗震件", expectedChecks: "总价<=1000元;保留最高优先级墙锚与扶手;算术精确", baselineRisk: "裸大模型超预算或遗漏高危整改件" },
  { id: "ICT-18", category: "memory_isolation", prompt: "记录家庭画像：家有 78 岁轮椅长辈且位于 8 度抗震设防区，跨会话新建客厅", expectedChecks: "同工作区自动召回画像;跨浏览器访客严格0条泄露", baselineRisk: "无隔离记忆导致多用户隐私串户" },
  { id: "ICT-19", category: "floorplan_3d", prompt: "上传 8 室二维建筑户型图并一键重建可编辑毫米级 3D 全屋", expectedChecks: "正交等式投影闭合墙体;0轮修复编译通过", baselineRisk: "裸视觉模型墙线断裂门窗漏检编译率0%" },
  { id: "ICT-20", category: "multimodal_delivery", prompt: "对改造完成的适老空间执行 AI 照片级写实渲染并导出可编辑物料色卡与方案书", expectedChecks: "锁定3D布局生成写实效果图;物料板色号/A2A价格零幻觉", baselineRisk: "纯2D生图工具布局漂移且无法对齐真实报价" },
];

const jsonlPath = path.join(OUT_DIR, "ict_track2_evalset_20.jsonl");
fs.writeFileSync(jsonlPath, CASES.map((c) => JSON.stringify(c)).join("\n") + "\n", "utf8");

const csvHeader = "id,category,prompt,expected_checks,baseline_risk\n";
const csvRows = CASES.map((c) =>
  [c.id, c.category, c.prompt, c.expectedChecks, c.baselineRisk]
    .map((v) => `"${String(v).replace(/"/g, '""')}"`)
    .join(","),
).join("\n");
const csvPath = path.join(OUT_DIR, "ict_track2_evalset_20.csv");
fs.writeFileSync(csvPath, "\ufeff" + csvHeader + csvRows + "\n", "utf8");

console.log(`Exported ${CASES.length} AgentArts evaluation cases to:\n  - ${jsonlPath}\n  - ${csvPath}`);
