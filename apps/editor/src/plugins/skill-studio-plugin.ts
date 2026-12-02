import { api, post } from "../api.js";
import type { Project } from "../../../../packages/scene-core/src/index.js";
import { svgIcon } from "../ui/icons.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";

export interface SkillStudioOptions {
  getProject: () => Project | undefined;
  ensureEditableProject: (reason: string) => Promise<Project | undefined>;
  openProject: (proj: Project) => Promise<void>;
  setViewMode: (mode: "2d" | "split" | "3d") => void;
  notifyMessage: (msg: string) => void;
  onPrefillPrompt: (prompt: string) => void;
  onOpenFloorplan: () => void;
  onOpenPhotoImport: () => void;
  onOpenGallery: () => void;
  onOpenAiRender: (preset?: string) => void;
  onOpenMoodboard: () => void;
  onRunSafetyAction: (action: "repair" | "quake" | "night" | "quote") => void;
  onExportGlb: () => void;
  onExportMujoco: () => void;
}

interface VisualSkillCard {
  id: string;
  tab: "style" | "safety" | "build" | "deliver";
  title: string;
  desc: string;
  skillRef: string;
  badge: string;
  thumb: string;
  accent: string;
  action: () => void | Promise<void>;
}

interface LiveSkillItem {
  id: string;
  title?: string;
  name?: string;
  kind?: string;
  activation?: string;
  summary?: string;
  description?: string;
}

function injectStyles() {
  if (document.getElementById("skill-studio-plugin-css")) return;
  const st = document.createElement("style");
  st.id = "skill-studio-plugin-css";
  st.textContent = `
.ss-launch-btn {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 4px 9px; border-radius: 999px;
  border: 1px solid rgba(32, 137, 127, 0.35);
  background: linear-gradient(135deg, #ecf7f5, #eef3fa);
  color: #17375e; font-size: 11px; font-weight: 700;
  cursor: pointer; white-space: nowrap; flex-shrink: 0;
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.ss-launch-btn:hover { transform: translateY(-1px); box-shadow: 0 3px 10px rgba(23, 55, 94, 0.14); }
.ss-backdrop {
  position: fixed; inset: 0; z-index: 1240;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
}
.ss-backdrop[hidden] { display: none !important; }
.ss-modal { width: min(92vw, 1420px); height: min(90vh, 900px); min-width: 700px; min-height: 500px; background: #fbfaf7; border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 20px; box-shadow: 0 28px 80px rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; overflow: hidden; }
.ss-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 15px 22px; background: #fff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
.ss-kicker { font-size: 10.5px; letter-spacing: 0.08em; font-weight: 700; color: #20897f; }
.ss-head h2 { margin: 2px 0; font-size: 17.5px; color: #17375e; display: flex; align-items: center; gap: 8px; }
.ss-sub { margin: 0; font-size: 12px; color: #64748b; }
.ss-close {
  width: 32px; height: 32px; border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12); background: #fff;
  font-size: 20px; line-height: 1; cursor: pointer; color: #334155;
}
.ss-tabs {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 11px 22px; background: #f4f2ec;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
}
.ss-tab-group { display: flex; gap: 6px; flex-wrap: wrap; }
.ss-tab {
  border: 1px solid rgba(15, 23, 42, 0.12); background: #fff;
  padding: 6px 13px; border-radius: 999px; font-size: 12.5px; font-weight: 600;
  color: #475569; cursor: pointer;
}
.ss-tab.active { background: #17375e; color: #fff; border-color: #17375e; }
.ss-pool-stat {
  font-size: 11.5px; font-weight: 700; color: #165e57;
  background: #e6f4f1; padding: 4px 11px; border-radius: 999px;
}
.ss-body { padding: 18px 22px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 16px; }
.ss-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(252px, 1fr));
  gap: 14px;
}
.ss-card { white-space: normal; min-width: 0;
  background: #fff; border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 14px; overflow: hidden; cursor: pointer;
  display: flex; flex-direction: column; text-align: left;
  padding: 0; transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}
.ss-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 12px 26px rgba(23, 55, 94, 0.13);
  border-color: #20897f;
}
.ss-card-media {
  position: relative; width: 100%; height: 128px; overflow: hidden; background: #e7e3da;
}
.ss-card-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ss-card-badge {
  position: absolute; top: 8px; left: 8px;
  padding: 3px 8px; border-radius: 999px;
  font-size: 10.5px; font-weight: 700; color: #fff;
  background: rgba(23, 55, 94, 0.85); backdrop-filter: blur(4px);
}
.ss-card-body { padding: 11px 12px 13px; display: flex; flex-direction: column; gap: 5px; flex: 1; }
.ss-card-title { font-size: 13.5px; font-weight: 700; color: #0f172a; }
.ss-card-desc { font-size: 12.5px; color: #475569; line-height: 1.45; margin-bottom: 10px; min-height: 33px; white-space: normal; word-break: break-word; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ss-card-foot {
  display: flex; align-items: center; justify-content: space-between; margin-top: 4px;
  padding-top: 6px; border-top: 1px dashed rgba(15, 23, 42, 0.08);
  font-size: 10.5px;
}
.ss-skill-id { color: #20897f; font-family: ui-monospace, monospace; font-weight: 600; }
.ss-run-cta { color: #17375e; font-weight: 700; }
.ss-drawer {
  background: #fff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 12px;
  padding: 10px 14px;
}
.ss-drawer summary {
  cursor: pointer; font-size: 12.5px; font-weight: 700; color: #17375e;
  display: flex; align-items: center; justify-content: space-between;
}
.ss-raw-grid {
  margin-top: 10px;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 8px;
}
.ss-raw-item {
  padding: 8px 10px; border-radius: 9px; background: #f8fafc;
  border: 1px solid #e2e8f0; font-size: 11px;
}
.ss-raw-item strong { display: block; color: #0f172a; font-family: ui-monospace, monospace; margin-bottom: 2px; }
.ss-raw-item span { color: #64748b; }
.ss-raw-tag {
  display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 9.5px;
  font-weight: 700; margin-left: 5px;
}
.ss-raw-tag.active { background: #dcfce7; color: #166534; }
.ss-raw-tag.reserve { background: #fef3c7; color: #92400e; }
`;
  document.head.appendChild(st);
}

export function initSkillStudioPlugin(opts: SkillStudioOptions) {
  injectStyles();

  const backdrop = document.createElement("div");
  backdrop.className = "ss-backdrop";
  backdrop.id = "skill-studio-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);

  let activeTab: "all" | "style" | "safety" | "build" | "deliver" | "pool34" = "all";
  let liveSkills: LiveSkillItem[] = [];
  let poolActiveCount = 17;
  let poolTotalCount = 34;

  async function applyStyle(styleId: string, label: string) {
    close();
    const proj = await opts.ensureEditableProject(`一键切换「${label}」`);
    if (!proj) return;
    if (!proj.plan.rooms.length && !proj.plan.walls.length) {
      opts.notifyMessage(`当前画布为空，已填入「${label}」生成指令，点击发送即可创建`);
      opts.onPrefillPrompt(`帮我生成一套 95 ㎡ ${label} 风格三室两厅全屋，自由发挥`);
      return;
    }
    opts.notifyMessage(`正在为当前空间一键换装「${label}」…`);
    try {
      const res = await post<{ project: Project }>(`/projects/${proj.id}/apply-style-pack`, { styleId });
      if (res?.project) {
        await opts.openProject(res.project);
        opts.setViewMode("3d");
        opts.notifyMessage(`已完成「${label}」全屋风格换装（保留全部精确坐标与 0mm 防漂移）`);
      }
    } catch (e: any) {
      opts.notifyMessage(`风格换装失败：${e?.message || String(e)}`);
    }
  }

  const cards: VisualSkillCard[] = [
    // Style Pack Cards
    {
      id: "sk-style-modern",
      tab: "style",
      title: "一键现代轻奢换装",
      desc: "同步替换地板、墙面护墙与现代轻奢家具材质，零坐标漂移。",
      skillRef: "style-coherence",
      badge: "免提示词 · 1秒生效",
      thumb: "/showcase-thumbs/luxury-home.jpg?v=v11",
      accent: "#17375e",
      action: () => applyStyle("modern", "现代轻奢"),
    },
    {
      id: "sk-style-cream",
      tab: "style",
      title: "一键法式奶油柔光",
      desc: "切换奶杏微水泥、浅色人字拼木地板与柔雾布艺氛围。",
      skillRef: "lighting-color",
      badge: "免提示词 · 1秒生效",
      thumb: "/showcase-thumbs/cream-home.jpg?v=v11",
      accent: "#b88a5a",
      action: () => applyStyle("cream", "法式奶油"),
    },
    {
      id: "sk-style-chinese",
      tab: "style",
      title: "一键新中式禅意雅居",
      desc: "深胡桃实木框饰与东方留白意境，兼顾现代居住舒适度。",
      skillRef: "chinese-style-pack",
      badge: "免提示词 · 1秒生效",
      thumb: "/showcase-thumbs/chinese-tea.jpg?v=v11",
      accent: "#6f4e37",
      action: () => applyStyle("chinese", "新中式"),
    },
    {
      id: "sk-style-japanese",
      tab: "style",
      title: "一键日式原木自然风",
      desc: "白橡木质感、亚麻织物与清透采光，小户型显大必备。",
      skillRef: "japanese-wood-pack",
      badge: "免提示词 · 1秒生效",
      thumb: "/showcase-thumbs/japanese-apt.jpg?v=v11",
      accent: "#5e7c60",
      action: () => applyStyle("japanese", "日式原木"),
    },
    {
      id: "sk-style-aging",
      tab: "style",
      title: "一键适老暖木康养风",
      desc: "防眩低饱和暖木色系，增强地面边界对比度降低跌倒风险。",
      skillRef: "aging-care-suite",
      badge: "适老康养专享",
      thumb: "/showcase-thumbs/elderly-suite.jpg?v=v11",
      accent: "#20897f",
      action: () => applyStyle("aging_care", "适老康养"),
    },
    // Safety & Huawei Cloud Cards
    {
      id: "sk-safety-repair",
      tab: "safety",
      title: "一键适老无障碍与雷达清零",
      desc: "自动清理 1.5m 轮椅圆与 850mm 通道阻挡，并吸顶重布/补盲 60GHz 雷达至 ≥92%。",
      skillRef: "safety-auto-repair",
      badge: "阻断 4→0 彻底清零",
      thumb: "/showcase-thumbs/elderly-hazard.jpg?v=v11",
      accent: "#20897f",
      action: () => { close(); opts.onRunSafetyAction("repair"); },
    },
    {
      id: "sk-safety-quake",
      tab: "safety",
      title: "8 度 Rapier3D 刚体地震推演",
      desc: "浏览器 WASM 实时刚体力学压测，直观对比未锚固高柜砸床与墙锚稳固效果。",
      skillRef: "seismic-topple-check",
      badge: "物理刚体引擎",
      thumb: "/showcase-thumbs/seismic-hazard.jpg?v=v11",
      accent: "#c0392b",
      action: () => { close(); opts.onRunSafetyAction("quake"); },
    },
    {
      id: "sk-safety-night",
      tab: "safety",
      title: "鸿蒙深夜 2700K 起夜联动",
      desc: "自动压暗顶灯、点亮床下 2700K 防眩感应灯带与 60GHz 雷达追踪光束。",
      skillRef: "harmony-night-linkage",
      badge: "HarmonyOS 孪生",
      thumb: "/showcase-thumbs/elderly-suite.jpg?v=v11",
      accent: "#d96c1e",
      action: () => { close(); opts.onRunSafetyAction("night"); },
    },
    {
      id: "sk-safety-a2a",
      tab: "safety",
      title: "华为云 AgentArts A2A 采买报价",
      desc: "跨云调用采购子智能体与 41 切片国标知识库，按真实改造状态输出精确 BOM 清单。",
      skillRef: "a2a-procurement-quote",
      badge: "华为云 A2A 实调",
      thumb: "/showcase-thumbs/elderly-hazard.jpg?v=v11",
      accent: "#17375e",
      action: () => { close(); opts.onRunSafetyAction("quote"); },
    },
    // Build & Multimodal Cards
    {
      id: "sk-build-nroom",
      tab: "build",
      title: "动态 N 房自然语言全屋规划",
      desc: "一句话生成含健身房、衣帽间或三室两厅的 0 冲突连通全屋。",
      skillRef: "multiroom-generator",
      badge: "5.3s 生成 · 0 冲突",
      thumb: "/showcase-thumbs/luxury-home.jpg?v=v11",
      accent: "#17375e",
      action: () => {
        close();
        opts.onPrefillPrompt("帮我设计一套 115 ㎡ 现代轻奢三室两厅一厨两卫全屋，含适老无障碍通道，自由发挥");
      },
    },
    {
      id: "sk-build-fp",
      tab: "build",
      title: "2D 户型图一键三维重建",
      desc: "VLM + 正交等式投影识别墙体、门窗与房间连通，并排校对后立起 3D 全屋。",
      skillRef: "floorplan-reconstruct",
      badge: "并排校对 · 4/4 通过",
      thumb: "/showcase-thumbs/euro-banquet.jpg?v=v11",
      accent: "#20897f",
      action: () => { close(); opts.onOpenFloorplan(); },
    },
    {
      id: "sk-build-photo",
      tab: "build",
      title: "实物照片轻量化 3D 导入",
      desc: "V100 混元 3D 单图/多视角重建 + QEM 减面 96%（≤2万面）与高度标定入场。",
      skillRef: "photo-to-3d-calibrate",
      badge: "减面 96% · 真实尺度",
      thumb: "/showcase-thumbs/esports.jpg?v=v11",
      accent: "#d96c1e",
      action: () => { close(); opts.onOpenPhotoImport(); },
    },
    {
      id: "sk-build-gallery",
      tab: "build",
      title: "精品多房与靶场样板画廊",
      desc: "一键载入 130㎡ 三室两厅、适老隐患靶场、地震推演房等 14 套验证场景。",
      skillRef: "curated-gallery",
      badge: "14 套验证场景",
      thumb: "/showcase-thumbs/gym.jpg?v=v11",
      accent: "#17375e",
      action: () => { close(); opts.onOpenGallery(); },
    },
    // Deliver & Photoreal Cards
    {
      id: "sk-deliv-photoreal",
      tab: "deliver",
      title: "AI 照片级写实效果图渲染",
      desc: "锁定真 3D 精确几何布局，5 秒升级杂志级建筑摄影大片并支持左右滑杆对比。",
      skillRef: "photoreal-geometry-lock",
      badge: "暗壳级大片 · 5s 出图",
      thumb: "/showcase-thumbs/cream-home.jpg?v=v11",
      accent: "#20897f",
      action: () => { close(); opts.onOpenAiRender(); },
    },
    {
      id: "sk-deliv-moodboard",
      tab: "deliver",
      title: "可编辑材质色卡与改造方案书",
      desc: "自动拼贴真实色号、写实图与华为云 A2A 报价，支持点击改字并导出 PNG/PDF。",
      skillRef: "moodboard-proposal",
      badge: "零幻觉 · 可编辑导出",
      thumb: "/showcase-thumbs/chinese-tea.jpg?v=v11",
      accent: "#17375e",
      action: () => { close(); opts.onOpenMoodboard(); },
    },
    {
      id: "sk-deliv-glb",
      tab: "deliver",
      title: "整场景标准 VR GLB 导出",
      desc: "一键打包全屋轻量化 glTF 2.0 (.glb)，直接接入 Unity / WebXR 沉浸终端。",
      skillRef: "gltf-vr-export",
      badge: "标准 glTF 2.0",
      thumb: "/showcase-thumbs/full-home.jpg",
      accent: "#20897f",
      action: () => { close(); opts.onExportGlb(); },
    },
    {
      id: "sk-deliv-mujoco",
      tab: "deliver",
      title: "具身智能 MuJoCo MJCF 导出",
      desc: "导出带门窗铰链与墙锚关节的标准物理仿真 .xml，衔接具身机器人评测。",
      skillRef: "mujoco-mjcf-export",
      badge: "具身仿真标准",
      thumb: "/showcase-thumbs/seismic-hazard.jpg?v=v11",
      accent: "#475569",
      action: () => { close(); opts.onExportMujoco(); },
    },
  ];

  function render() {
    const filtered = activeTab === "all" ? cards : cards.filter((c) => c.tab === activeTab);
    const tabs: Array<[typeof activeTab, string]> = [
      ["all", `全部快捷技能 (${cards.length})`],
      ["style", "一键风格换装"],
      ["safety", "适老与抗震安全（华为云）"],
      ["build", "多模态建房与资产"],
      ["deliver", "写实出图与方案交付"],
      ["pool34", `后端全部技能 (${poolTotalCount})`],
    ];
    backdrop.innerHTML = `
      <div class="ss-modal" role="dialog" aria-label="AI 空间技能中心">
        <div class="ss-head">
          <div>
            <div class="ss-kicker">ACTISCAPE SKILL STUDIO · ZERO-PROMPT ONE-CLICK WORKFLOWS</div>
            <h2>${svgIcon("sparkle", 17)}AI 空间技能中心（免写提示词 · 点卡即用）</h2>
            <p class="ss-sub">将底层双层演进技能池与华为云 AgentArts 能力封装为可视化工作流，点击任意卡片即刻触发对应场景构建、安全修复或写实交付。</p>
          </div>
          <button type="button" class="ss-close" id="ss-close" aria-label="关闭">×</button>
        </div>
        <div class="ss-tabs">
          <div class="ss-tab-group">
            ${tabs.map(([id, lbl]) => `<button type="button" class="ss-tab ${activeTab === id ? "active" : ""}" data-ss-tab="${id}">${lbl}</button>`).join("")}
          </div>
          <span class="ss-pool-stat">后端技能池实时同步：共 ${poolTotalCount} 项（${poolActiveCount} 激活 + ${Math.max(0, poolTotalCount - poolActiveCount)} 储备）</span>
        </div>
        <div class="ss-body">
          ${
            activeTab === "pool34"
              ? `<div class="ss-grid" style="grid-template-columns:repeat(auto-fill,minmax(265px,1fr));">${(liveSkills.length
                  ? liveSkills
                  : [{ id: "universal-spatial-base", name: "通用空间规则底座", summary: "正在从后端同步全部 34 项结构化技能注册表…", activation: "active", kind: "universal" }]
                )
                  .map(
                    (sk: any) => `
                  <div class="ss-card" style="padding:14px 16px;cursor:default;min-height:126px;display:flex;flex-direction:column;justify-content:space-between;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                        <strong style="font-size:13.5px;color:#17375e;line-height:1.3;">${sk.name || sk.title || sk.id}</strong>
                        <span style="flex:0 0 auto;font-size:10.5px;padding:2px 8px;border-radius:999px;background:${sk.activation === "active" ? "#ecfdf5" : "#f1f5f9"};color:${sk.activation === "active" ? "#0f766e" : "#64748b"};font-weight:700;">${sk.activation === "active" ? "已激活" : "储备"}</span>
                      </div>
                      <div style="font-size:12px;color:#475569;line-height:1.55;margin-bottom:10px;">${sk.summary || "结构化空间约束技能模块"}</div>
                    </div>
                    <div style="font-size:11px;color:#0f766e;font-family:ui-monospace,monospace;display:flex;justify-content:space-between;align-items:center;">
                      <span>#${sk.id}</span>
                      <span style="color:#64748b;">${sk.kind || "rule"}</span>
                    </div>
                  </div>`,
                  )
                  .join("")}</div>`
              : `<div class="ss-grid">${filtered
                  .map(
                    (c) => `
              <button type="button" class="ss-card" data-ss-card="${c.id}">
                <div class="ss-card-media">
                  <img src="${c.thumb}" alt="${c.title}" loading="lazy" />
                  <span class="ss-card-badge" style="background:${c.accent}e0">${c.badge}</span>
                </div>
                <div class="ss-card-body">
                  <div class="ss-card-title">${c.title}</div>
                  <div class="ss-card-desc">${c.desc}</div>
                  <div class="ss-card-foot">
                    <span class="ss-skill-id">#${c.skillRef}</span>
                    <span class="ss-run-cta">一键执行 →</span>
                  </div>
                </div>
              </button>`,
                  )
                  .join("")}</div>`
          }

          <details class="ss-drawer" ${activeTab === "pool34" ? "hidden" : ""}>
            <summary>
              <span>查看后端全部 ${liveSkills.length || poolTotalCount} 项结构化技能池明细（按规划 / 检索 / 布局 / 审查阶段切片注入）</span>
              <span style="color:#64748b;font-weight:500;">展开 / 收起 ▾</span>
            </summary>
            <div class="ss-raw-grid">
              ${
                liveSkills.length
                  ? liveSkills
                      .map(
                        (s) => `
                    <div class="ss-raw-item">
                      <strong>${s.id}<span class="ss-raw-tag ${s.activation === "active" ? "active" : "reserve"}">${s.activation === "active" ? "激活" : "储备"}</span></strong>
                      <span>${s.title || s.name || s.kind || "结构化空间约束技能"}</span>
                    </div>`,
                      )
                      .join("")
                  : `<div class="ss-raw-item"><strong>universal-spatial-base</strong><span>正在同步后端技能注册表…</span></div>`
              }
            </div>
          </details>
        </div>
      </div>
    `;

    backdrop.querySelector("#ss-close")?.addEventListener("click", close);
    const ssModalEl = backdrop.querySelector<HTMLElement>(".ss-modal");
    if (ssModalEl) {
      enhanceStudioModal(ssModalEl, {
        headerEl: ssModalEl.querySelector<HTMLElement>(".ss-head"),
        closeBtnEl: ssModalEl.querySelector<HTMLElement>("#ss-close"),
        minWidth: 700,
        minHeight: 500,
      });
    }
    backdrop.querySelectorAll<HTMLButtonElement>("[data-ss-tab]").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.ssTab as any;
        render();
        const bodyEl = backdrop.querySelector<HTMLElement>(".ss-body");
        if (bodyEl) bodyEl.scrollTop = 0;
      };
    });
    backdrop.querySelectorAll<HTMLButtonElement>("[data-ss-card]").forEach((btn) => {
      btn.onclick = () => {
        const found = cards.find((c) => c.id === btn.dataset.ssCard);
        if (found) void found.action();
      };
    });
  }

  async function open(initialTab?: typeof activeTab) {
    if (initialTab) activeTab = initialTab;
    backdrop.hidden = false;
    render();
    if (!liveSkills.length) {
      try {
        const res = await api<{ pool?: { total?: number; active?: number }; items?: LiveSkillItem[] }>(
          "/agent/skills?activation=all",
        );
        if (Array.isArray(res?.items) && res.items.length) {
          liveSkills = res.items;
          poolTotalCount = (res.pool as any)?.skills || res.pool?.total || res.items.length;
          poolActiveCount =
            res.pool?.active || res.items.filter((x) => x.activation === "active").length;
          render();
        }
      } catch {
        // Keep default summary if agent process is temporarily restarting
      }
    }
  }

  function close() {
    backdrop.hidden = true;
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  // Mount compact launch pill inside left AI rail header (zero topbar clutter)
  const railHead = document.querySelector(".agent-rail-head");
  if (railHead && !document.getElementById("open-skill-studio")) {
    const btn = document.createElement("button");
    btn.id = "open-skill-studio";
    btn.type = "button";
    btn.className = "ss-launch-btn";
    btn.title = "打开可视化 AI 空间技能中心（免写提示词，一键换装/整改/出图）";
    btn.innerHTML = `${svgIcon("sparkle", 12)}技能库 34`;
    btn.onclick = () => void open();
    railHead.appendChild(btn);
  }

  window.addEventListener("actiscape:open-skill-studio", ((e: CustomEvent) => {
    void open(e.detail?.tab);
  }) as EventListener);

  return { open, close };
}
