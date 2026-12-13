// v16FastDirectProjectBoot
import "./style.css";
import { api, post, toolToken, ApiError, type EditBase, workspaceId } from "./api.js";
import {
  catalogGroups,
  catalog,
  collections,
  createFurniture,
  clone,
  newId,
  type Project,
  type Command,
  type AssetRecord,
  type Plan,
  allDoorCabinetCommands,
  applyCommands,
  isSurfaceHost,
  isOpenableFurniture,
  isTogglableFurniture,
  isTogglableOpening,
  toggleActionCommand,
  rotatedAabb,
  compileUniversalAuXau,
  detectRooms,
  wallGeometry,
} from "../../../packages/scene-core/src/index.js";
import { PlanView, type Selection } from "./views/plan-view.js";
import { ThreeView } from "./views/three-view.js";
import { renderInspector, esc } from "./ui/inspector.js";
import { ChatPanel } from "./ui/chat.js";
import { displayProjectName, displayRoomName, roomArea } from "./ui/labels.js";
import { Ov } from "./modeling/furniture-3d.js";
import { Fh } from "./modeling/furniture-2d.js";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { initSafetyTwinPlugin } from "./plugins/safety-twin-plugin.js";
import { initAgentArtsCockpitPlugin } from "./plugins/agentarts-cockpit-plugin.js";
import { MultiFloor3DController, type MultiFloorViewMode } from "./views/multi-floor-3d.js";
import { XauActivityOverlayController } from "./plugins/xau-activity-overlay.js";
import { initTwinStageDock } from "./plugins/twin-stage-dock.js";
import { initSceneGalleryPlugin } from "./plugins/scene-gallery-plugin.js";
import { initAiRenderPlugin } from "./plugins/ai-render-plugin.js";
import { initSkillStudioPlugin } from "./plugins/skill-studio-plugin.js";
import { initMoodboardPlugin } from "./plugins/moodboard-plugin.js";
import { initRemy3dgsPlugin } from "./plugins/remy-3dgs-plugin.js";
import { computeSmartHomeHubSnapshot, initHarmonyPlcTwinDrawer } from "./plugins/harmony-plc-twin-drawer.js";
import { svgIcon } from "./ui/icons.js";
import { enableRailResizer } from "./ui/window-chrome.js";
import { exportPlanToDxf } from "./export-dxf.js";
import { heroVariantsFor, preloadHeroManifest, hasHeroAsset, heroPreviewUrlFor } from "./modeling/hero-assets.js";

const _v16EarlyProjId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("project") : null;
const _v16TopPrefetch: Promise<any> | null = _v16EarlyProjId ? api(`/projects/${_v16EarlyProjId}`).catch(() => null) : null;

// Close active EventSource streams cleanly before navigation
if (typeof window !== "undefined" && window.EventSource) {
  const NativeES = window.EventSource;
  const openStreams = new Set<EventSource>();
  const WrappedES = function (this: unknown, url: string | URL, init?: EventSourceInit) {
    const es = new NativeES(url, init);
    openStreams.add(es);
    es.addEventListener("error", () => {
      if (es.readyState === NativeES.CLOSED) openStreams.delete(es);
    });
    return es;
  } as unknown as typeof EventSource;
  Object.assign(WrappedES, NativeES);
  WrappedES.prototype = NativeES.prototype;
  window.EventSource = WrappedES;
  const closeAll = () => {
    for (const es of openStreams) {
      try { es.close(); } catch {}
    }
    openStreams.clear();
  };
  window.addEventListener("beforeunload", closeAll);
  window.addEventListener("pagehide", closeAll);
}
const root = document.querySelector("#app")!;
root.innerHTML = `<header class="app-bar">
  <div class="brand-project-island">
    <button id="toggle-left-rail" class="rail-toggle-btn" type="button" title="收起或展开左侧设计助手">${svgIcon("panelLeft", 15)}</button>
    <div class="brand-block">
      <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M6 8h17v5H11v19h18v-9h5v14H6z"/><path d="M23 4h11v11h-5V9h-6z"/><path d="M18 18h10v4H18z"/></svg></span>
      <div><b>演境</b><small>ActiScape</small></div>
    </div>
    <div class="project-block">
      <span class="eyebrow">当前空间</span>
      <input id="project-name" aria-label="项目名称">
      <button id="readonly-pill" class="readonly-pill" type="button" hidden title="编辑或发送需求时将自动创建可编辑副本"></button>
      <span id="save-state" role="status">正在连接…</span>
    </div>
  </div>
  <nav id="workspace-stage-nav" class="workspace-stage-nav" aria-label="工作台核心阶段">
    <button type="button" class="ws-stage-btn active" data-stage="build" id="stage-btn-build">
      <span class="ws-num">01</span><span>空间搭建</span>
    </button>
    <button type="button" class="ws-stage-btn" data-stage="hub" id="stage-btn-harmony-hub" title="进入华为全屋智能中控台，统一调度设备、康养雷达与行动剧本">
      <span class="ws-num">02</span><span>华为智家中控</span>
      <span class="ws-hub-badge" id="ws-hub-badge">就绪</span>
    </button>
    <button type="button" class="ws-stage-btn" data-stage="dossier" id="topbar-open-dossier" title="打开 6+1 章装前设计交付方案册">
      <span class="ws-num">03</span><span>交付方案册</span>
    </button>
  </nav>
  <div class="bar-actions">
    <button id="landing-nav-remy" class="landing-only-link" type="button">旧房扫描</button>
    <details class="export-actions"><summary>导出${svgIcon("chevronDown", 13)}</summary><div class="export-menu-list"><button id="export-moodboard">空间设计方案册 (6+1章 PDF/CAD)</button><button id="export-dxf">导出 CAD 平面图 (.dxf)</button><button id="export-image">导出平面尺寸图 PNG</button><button id="export-image-3d">导出当前三维视图 PNG</button><button id="export-glb">导出三维模型 GLB</button><button id="export-pdf">打印或另存为 PDF</button><button id="export-project">导出项目文件 (.json)</button></div></details>
    <details class="more-actions"><summary aria-label="更多项目操作">更多${svgIcon("chevronDown", 12)}</summary><div class="more-menu-list"><button id="new-project" type="button">新建空白空间</button><button id="open-project" type="button">打开历史项目</button><button id="import-project" type="button">导入项目文件 (.json)</button><button id="open-harness-flywheel" type="button">跨案例设计经验 (<span id="harness-exp-count">6</span>)</button><button id="open-guide" type="button">快速上手指引</button></div></details>
    <button id="mobile-agent" class="mobile-only" title="打开设计助手">助手</button>
    <button id="context-toggle" class="mobile-only" title="打开空间检视">检视</button>
    <details class="product-tour-menu" id="product-tour-menu"><summary id="product-tour-btn">案例导览 <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" style="margin-left:3px;vertical-align:-1px" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg></summary><div class="product-tour-pop"><div class="pt-head"><span>五大王牌样板与特色入口</span><span style="font-weight:500;">点击直达</span></div><button type="button" data-tour="duplex"><span class="pt-num">01</span><span class="pt-copy"><strong>265 m² 退台挑空双层别墅</strong><span>双层 A* 避障试住、步梯上下与华为全屋联动</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="modern-3bhk"><span class="pt-num">02</span><span class="pt-copy"><strong>130 m² 现代轻奢三室两厅全屋</strong><span>主力家庭六区全配与方案册实景图集</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="hazard-reversal"><span class="pt-num">03</span><span class="pt-copy"><strong>68 m² 父母适老五区改造公寓</strong><span>轮椅起夜受阻实测 -> 一键摆顺 -> 60GHz 康养守护</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="courtyard"><span class="pt-num">04</span><span class="pt-copy"><strong>240 m² 新中式 L 型合院雅墅</strong><span>双层东方雅集游园与茶室照明预调试</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="seminar-xau"><span class="pt-num">05</span><span class="pt-copy"><strong>360 m² 高校具身实训与研讨中心</strong><span>机器人通道净宽校验与多人拉椅空间检查</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="remy-3dgs"><span class="pt-num">06</span><span class="pt-copy"><strong>手机旧房扫描转三维（双样例）</strong><span>内置父母旧卧室与旧书房实拍点云，免找图纸</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="photo-3d"><span class="pt-num">07</span><span class="pt-copy"><strong>实物照片转 3D 单品入场（双样例）</strong><span>青瓷花瓶桌面落位 + 宝蓝单椅地面空位入场</span></span><span class="pt-arr" aria-hidden="true">→</span></button><button type="button" data-tour="plc-dossier"><span class="pt-num">08</span><span class="pt-copy"><strong>华为智家与康养空间预调试</strong><span>端边云联动体验与 6+1 章装前交付方案册</span></span><span class="pt-arr" aria-hidden="true">→</span></button></div></details>
    <button id="open-agentarts-hub" type="button" class="hub-bar-btn" title="查看底层多智能体协同、空间校验与知识库技术架构">技术内核</button>
    <button id="save-project" class="primary">保存</button>
    <button id="toggle-right-rail" class="rail-toggle-btn active" type="button" title="展开或收起右侧空间检视栏">${svgIcon("panelRight", 15)}</button>
  </div>
</header>
<div id="pathtrace-hud" class="pathtrace-hud" hidden>
  <span id="pathtrace-samples">光影采样中｜1 SPP</span>
  <button type="button" class="pt-save" id="pathtrace-save">保存高清图</button>
  <button type="button" id="pathtrace-exit">退出</button>
</div>
<div class="workbench right-collapsed" id="workbench">
  <aside class="agent-rail" id="agent-rail">
    <div class="agent-rail-head">
      <span class="agent-orb">境</span>
      <div class="agent-rail-title"><strong>空间设计助手</strong><span id="agent-live-status">在线｜直接说说房间需求或调整想法</span></div>
      <span class="live-dot" aria-hidden="true"></span>
    </div>
    <div id="harness-rail-strip" class="harness-rail-strip">
      <div class="harness-rail-top">
        <button type="button" class="harness-pill-btn" id="open-remy-quick" title="导入手机扫描的旧房间点云，自动提取墙线与三维家具">旧房扫描</button>
        <button type="button" class="harness-pill-btn" id="open-plc-quick" title="切入华为全屋智能中控屏 S2，统筹灯光、窗帘、康养雷达与行动剧本">华为中控</button>
        <button type="button" class="harness-pill-btn" id="open-dossier-quick" title="打开 6+1 章空间设计方案册（含平面图、效果图与预算表）">交付方案册</button>
      </div>
      <div id="harness-distill-bar" class="harness-distill-bar" hidden>
        <span id="harness-distill-msg">刚调整了家具位置：要记作同类户型的排布经验吗？</span>
        <div style="display:flex;align-items:center;gap:4px;">
          <button type="button" class="harness-distill-btn" id="harness-distill-btn">记住经验</button>
          <button type="button" id="harness-distill-close" style="border:0;background:transparent;color:#64748b;cursor:pointer;font-size:14px;line-height:1;padding:0 2px;" title="本次不记录">×</button>
        </div>
      </div>
    </div>
    <div id="agent-host" class="agent-host"></div>
  </aside>
  <section class="stage-shell">
    <div class="stage-toolbar">
      <button id="quick-structure-btn" class="studio-tool-pill" type="button" title="绘制墙体、房门与窗户">${svgIcon("cutaway", 13)}建墙</button>
      <button id="quick-catalog-btn" class="studio-tool-pill" type="button" title="挑选家具或导入三维模型">＋ 家具库</button>
      <button id="topbar-xau-btn" class="studio-tool-pill" type="button" title="检查各区域日常走动、开门拉椅与灯光联动是否顺畅">动线检查</button>
      <button id="topbar-ai-render" class="studio-tool-pill studio-photoreal-pill" type="button" title="一键生成全屋俯视与各房间实景效果图">${svgIcon("camera", 13)}实景出图</button>
      <span class="toolbar-sep" aria-hidden="true"></span>
      <div class="stage-title" hidden><span class="eyebrow">空间画布</span><strong id="stage-room-label">未命名空间</strong></div>
      <div class="stage-view"><button data-view="2d" class="active">2D</button><button data-view="split">分屏</button><button data-view="3d">3D</button></div>
      <div class="stage-space-nav" id="space-nav" hidden></div>
      <div class="stage-actions">
        <button id="toggle-cutaway" class="active" title="俯视时自动降低背向镜头的外墙，方便看清室内">${svgIcon("cutaway", 13)}剖切</button>
        <button id="toggle-mood" title="切换白昼自然采光或夜晚暖光氛围">${svgIcon("sun", 13)}日光</button>
        <button id="toggle-camera-preset" title="切换全局俯视或室内平视视角">${svgIcon("camera", 13)}鸟瞰</button>
        <span id="hero-load-pill" class="hero-load-pill" hidden>家具加载中…</span>
        <button id="source-image" hidden>原图</button>
        <button id="walk" title="以人眼高度在房间内自由走动查看">漫游</button>
        <span class="toolbar-sep" aria-hidden="true"></span>
        <button id="undo" title="撤销上一步 (Ctrl+Z)">${svgIcon("rotateCcw", 13)}撤销</button>
        <button id="redo" title="重做下一步 (Ctrl+Y)">${svgIcon("rotateCw", 13)}重做</button>
        <details class="stage-more" id="stage-more">
          <summary title="更多视图与检查选项">更多${svgIcon("chevronDown", 12)}</summary>
          <div class="stage-more-menu">
            <button id="frame" title="将户型居中对齐画布">居中视图</button>
            <button id="toggle-labels" class="active" title="显示或隐藏三维房间名称标签">房间名称</button>
            <button id="toggle-orbit" title="开启缓慢环绕展示">${svgIcon("rotateCw", 13)}自动环绕</button>
            <button id="toggle-quality" title="切换渲染画质：流畅 / 精绘">画质：流畅</button>
            <button id="open-all" data-testid="open-all">打开全部门柜检查</button>
            <button id="photoreal" title="在当前视角累积真实光影采样">光影精染</button>
          </div>
        </details>
      </div>
    </div>
    <div id="workflow-guide-strip" class="workflow-guide-strip" role="region" aria-label="三步上手流程" hidden><span class="wg-steps"><b>1</b> 选样板或画户型 <i>→</i> <b>2</b> 摆家具查动线 <i>→</i> <b>3</b> 出实景图与方案册</span><button type="button" class="wg-help-link" id="wg-open-guide">详细说明</button><button type="button" class="wg-dismiss-btn" id="wg-dismiss-guide" title="关闭提示" aria-label="关闭上手指引">×</button></div>
    <div id="viewport" data-mode="2d">
      <div id="plan-view"></div>
      <div id="three-view"></div>
      <div id="selection-actions" hidden>
        <span id="selection-name"></span>
        <span class="sel-sep" aria-hidden="true"></span>
        <span id="sel-gizmo-modes" class="sel-gizmo-modes" hidden>
          <button type="button" data-gizmo="translate" class="active" title="三维平移坐标轴">平移</button>
          <button type="button" data-gizmo="rotate" title="360° 自由旋转环">旋转环</button>
          <button type="button" data-gizmo="elevate" title="Z 轴离地高度调整">高度</button>
        </span>
        <span id="sel-wall-accents" class="sel-wall-accents" hidden>
          <button type="button" data-wall-accent="walnutSlats">胡桃木格栅</button>
          <button type="button" data-wall-accent="sinteredStone">暖灰岩板</button>
          <button type="button" data-wall-accent="microcement">微水泥</button>
          <button type="button" data-wall-accent="sagePanel">法式护墙</button>
          <button type="button" data-wall-accent="obsidianStone">曜石奢石</button>
          <button type="button" data-wall-accent="">还原白墙</button>
        </span>
        <button id="sel-rot-45" type="button" title="逆时针旋转 45°">${svgIcon("rotateCcw", 13)}45°</button>
        <button id="sel-rot-90" type="button" title="顺时针旋转 90° (快捷键 R)">${svgIcon("rotateCw", 13)}90°</button>
        <button id="sel-swap-variant" type="button" hidden title="切换同品类精选 3D 造型">${svgIcon("swap", 13)}换造型</button>
        <button id="selection-toggle" type="button" hidden>打开柜门</button>
        <span id="sel-swatches" class="sel-swatches" hidden aria-label="快捷配色">
          <button type="button" class="sel-swatch" data-color="#353942" style="--sw:#353942" title="炭黑岩灰"></button>
          <button type="button" class="sel-swatch" data-color="#6f4e37" style="--sw:#6f4e37" title="深胡桃木"></button>
          <button type="button" class="sel-swatch" data-color="#c8a982" style="--sw:#c8a982" title="暖原木"></button>
          <button type="button" class="sel-swatch" data-color="#ece6dc" style="--sw:#ece6dc" title="奶白米灰"></button>
          <button type="button" class="sel-swatch" data-color="#8c9e8a" style="--sw:#8c9e8a" title="鼠尾草绿"></button>
        </span>
        <button id="sel-ai-edit" type="button" hidden title="以 EditScope 锁死其余家具，将当前对象加入 AI 对话微调">${svgIcon("sparkle", 13)}锁定入对话</button>
        <button id="sel-wall-anchor" type="button" hidden title="一键为高柜加装/取消 L 型防震入墙锚固">${svgIcon("shield", 13)}入墙锚固</button>
        <button id="sel-ai-render" type="button" hidden title="聚焦当前区域并生成 AI 照片级写实效果图">${svgIcon("camera", 13)}写实出图</button>
        <button id="sel-focus" type="button" title="平滑拉近镜头聚焦观察">${svgIcon("focus", 13)}聚焦</button>
        <button id="sel-delete" type="button" class="sel-danger" title="删除对象 (Delete)">${svgIcon("trash", 13)}</button>
      </div>
      <div id="walk-hud" hidden><div class="walk-crosshair"></div><div class="walk-tip">WASD 移动 ｜ 拖动环顾 ｜ E 交互 ｜ Esc 退出</div><div id="walk-target" class="walk-target" hidden><kbd>E</kbd><span id="walk-target-text"></span></div><div id="walk-toast" class="walk-toast" hidden></div><div id="walk-map" class="walk-map"><div class="walk-map-head"><span>俯视导航</span><small>点击传送</small><button id="walk-map-toggle" class="walk-map-toggle" type="button" title="收起或展开小地图">收起</button></div><canvas id="walk-map-canvas" width="240" height="180"></canvas></div></div>
      <div id="stage-busy" class="stage-busy" hidden><div class="stage-busy-card"><span class="agent-orb mini">AI</span><div><strong>AI 正在构建空间</strong><span id="stage-busy-label">理解空间与需求…</span></div><i aria-hidden="true"></i></div></div>
      <div id="empty-state" class="empty-state ${new URLSearchParams(location.search).has('project') ? 'is-hidden' : ''}">
        <div class="landing-backdrop" aria-hidden="true"></div>
        <div class="landing-stage">
          <div class="landing-left">
            <div class="landing-kicker">
              <span class="landing-kicker-rule" aria-hidden="true"></span>
              <span>演境 ｜ 华为全屋智能装前中控</span>
            </div>

            <h1 class="landing-title">
              <span class="landing-title-line">装修之前，</span>
              <span class="landing-title-accent">先让家活起来。</span>
            </h1>

            <p class="landing-lede">
              从三维空间到全屋智控与康养守护，所见即所控。
            </p>

            <div class="landing-prompt-dock">
              <div class="landing-prompt-row">
                <input
                  id="landing-prompt-input"
                  type="text"
                  placeholder="描述你想设计的空间，如：115 m² 原木三室两厅"
                  autocomplete="off"
                />
                <button id="landing-prompt-go" type="button" class="landing-prompt-submit">
                  <span>生成空间</span>
                </button>
              </div>
              <div class="landing-prompt-chips">
                <span class="landing-chip-label">常用示例</span>
                <button type="button" class="landing-chip" data-landing-prompt="帮我生成一套 115 m² 现代原木风三室两厅一厨两卫，全屋自然采光，自由发挥">115 m² 原木三室两厅</button>
                <button type="button" class="landing-chip" data-landing-prompt="帮我生成一套 65 m² 适老康养无障碍一室一厅，轮椅通道宽敞、暖木色系，自由发挥">父母住的无障碍一居</button>
                <button type="button" class="landing-chip" data-landing-prompt="设计一套带独立书房、新中式茶室和宽敞客餐厅的大平层住宅，自由发挥">带书房和茶室的大平层</button>
              </div>
            </div>

            <div class="empty-hero-actions landing-actions">
              <button id="empty-floorplan" type="button" class="landing-entry-link">
                <span>上传户型图</span>
              </button>
              <button id="empty-remy-3dgs" type="button" class="landing-entry-link">
                <span>导入旧房扫描</span>
              </button>
              <button id="empty-example" type="button" class="landing-entry-link">
                <span>浏览 20 套样板</span>
              </button>
              <button id="empty-prompt" type="button" class="landing-entry-link">
                <span>空白画布</span>
              </button>
            </div>
          </div>

          <div class="landing-right">
            <div class="landing-showcase-frame" id="landing-showcase-frame">
              <div class="landing-compare-stage" id="landing-compare-stage" style="--split:52%;">
                <img
                  id="landing-img-after"
                  class="landing-compare-img"
                  loading="lazy" src="/landing-showcase/hero-living-after.jpg?v=v192"
                  alt="室内实景光影效果"
                  draggable="false"
                />
                <div class="landing-compare-before-clip" id="landing-before-clip">
                  <img
                    id="landing-img-before"
                    class="landing-compare-img"
                    loading="lazy" src="/landing-showcase/hero-living-before.jpg?v=v192"
                    alt="三维空间结构视图"
                    draggable="false"
                  />
                </div>
                <div class="landing-compare-divider" id="landing-compare-divider" aria-hidden="true">
                  <span class="landing-compare-knob">↔</span>
                </div>
                <span class="landing-tag-pill left">三维空间结构</span>
                <span class="landing-tag-pill right">实景光影效果</span>
              </div>

              <div class="landing-showcase-bar">
                <div class="landing-scene-tabs" role="tablist" aria-label="切换展示空间">
                  <button type="button" role="tab" aria-selected="true" class="landing-scene-tab active" data-hero-scene="living">01 宽幕客餐厅</button>
                  <button type="button" role="tab" aria-selected="false" class="landing-scene-tab" data-hero-scene="dollhouse">02 挑空木阶过厅</button>
                  <button type="button" role="tab" aria-selected="false" class="landing-scene-tab" data-hero-scene="bedroom">03 暖木静谧主卧</button>
                </div>
                <button type="button" class="landing-enter-3d" data-landing-template="modern-3bhk-fullhome" data-landing-name="现代全屋精装 6 房">
                  <span>进入三维空间</span><span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="view-caption">单层设计 ｜ mm</div>
    </div>
    <div class="stage-footer">
      <div class="tools"><button data-tool="select" class="active">选择</button><button id="structural-toggle" title="墙体、门窗、柱梁等结构工具">结构工具</button><span id="structural-tools"><button data-tool="select">选择</button><button data-tool="wall">自由画墙</button><button id="preset-l-room" type="button" title="一键生成标准可编辑 L 型大空间草图">＋L型户型</button><button data-tool="opening:door">加门</button><button data-tool="opening:window">加窗</button><button data-tool="struct:column">柱</button><button data-tool="beam">梁</button><button data-tool="room">标注房间</button><button data-tool="measure">标尺</button><button id="close-structural-tools" type="button" title="收起建墙工具栏">收起</button></span></div>
      <select id="openable-jump" title="定位可开启家具" aria-label="定位可开启家具"><option value="">可开启家具…</option></select>
      <button id="open-catalog" class="catalog-trigger">＋ 添加家具</button>
      <span class="stage-help">空格拖动画布 ｜ 滚轮缩放 ｜ E 开关柜门</span>
    </div>
  </section>
  <aside class="context-panel" id="context-panel">
    <div class="context-head"><span>空间检视</span><button id="context-close" class="icon-button" aria-label="关闭检视栏">×</button></div>
    <nav class="context-tabs"><button data-panel="overview" class="active">概览</button><button data-panel="properties">材质尺寸</button><button data-panel="checks">空间检查</button><button data-panel="twin" id="context-tab-twin">安全与灯光</button><button data-panel="history">历史</button><button data-panel="chat">助手</button></nav>
    <div id="inspector-body"></div>
    <div id="twin-panel-host" class="twin-panel-host" hidden></div>
  </aside>
</div>
<footer><span id="message" role="status">就绪</span><span class="footer-shortcuts">Ctrl+K 输入需求 ｜ Ctrl+Z 撤销 ｜ E 开关门柜</span><span id="revision"></span></footer>
<div id="catalog-drawer" class="drawer" hidden>
  <button class="drawer-scrim" id="close-catalog-scrim" aria-label="关闭家具目录"></button>
  <aside class="drawer-panel" aria-label="家具目录">
    <div class="drawer-head"><div><span class="eyebrow">精选家具与软装目录</span><h2>添加家具</h2></div><button id="close-catalog" class="icon-button" aria-label="关闭">×</button></div>
    <aside class="library"><div class="side-heading">全部家具 <span id="catalog-count"></span></div><input id="catalog-search" placeholder="搜索家具（如 沙发 / 餐桌 / 书柜 / 茶台）" aria-label="搜索家具"><div id="catalog-filters" class="catalog-filters"></div><button id="upload-model" class="wide subtle">＋ 导入三维模型 (.glb)</button><button id="upload-photo" class="wide subtle" data-testid="upload-photo">＋ 上传实物照片生成三维家具</button><div id="catalog"></div></aside>
  </aside>
</div>
<input id="json-file" type="file" accept=".json,application/json" hidden><input id="glb-file" type="file" accept=".glb" hidden><input id="photo-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><dialog id="dialog"><div id="dialog-body"></div><button id="close-dialog">关闭</button></dialog><dialog id="repair-confirm" class="repair-confirm"><div id="repair-confirm-body"></div></dialog><dialog id="guide-dialog" class="guide-dialog" aria-label="演境快速上手说明"><div class="guide-shell"><div class="guide-head"><div><span class="eyebrow">使用指南</span><h2>演境四步上手说明</h2></div><button id="close-guide" class="icon-button" type="button" aria-label="关闭指引">×</button></div><div class="guide-grid"><div class="guide-card"><span class="guide-step">01</span><h3>一句话或户型图生成三维房间</h3><p>在左侧输入房间面积与需求，或上传平面户型图、导入手机扫描的旧房间点云；也可点击「建墙 / 家具库」手动摆布，点选单面墙即可更换木格栅、岩板或微水泥材质。</p></div><div class="guide-card"><span class="guide-step">02</span><h3>按家庭习惯局部微调不乱动</h3><p>点选「居住偏好与要求」标签（如留足老人轮椅通道、高柜防倒固定、胡桃木色），修改单件家具时其余布置保持原位不跑偏。</p></div><div class="guide-card"><span class="guide-step">03</span><h3>走动开门与防倒安全检查</h3><p>点击工具栏「动线检查」，直观测试全屋房门、柜门打开会不会撞到家具，模拟地震时高柜是否稳固，发现拥挤或隐患可一键自动摆顺。</p></div><div class="guide-card"><span class="guide-step">04</span><h3>实景效果图与设计方案册</h3><p>点击「实景出图」生成各房间写实效果图，再打开「设计方案册」查看包含平面尺寸图、主材色卡、家具与全屋智能预算单的 6+1 章完整交付图册。</p></div></div><div class="guide-prompts"><div class="guide-prompts-head"><strong>常用空间需求示例</strong><button id="guide-open-twin" type="button" class="guide-action-btn">打开安全与灯光面板 →</button></div><div class="guide-prompt-list"><button type="button" class="guide-prompt-chip" data-guide-prompt="带家庭健身房、衣帽间、书房，再加主卧、客厅、餐厅和一厨一卫的房子"><span>多房间定制</span>带健身房、衣帽间、书房与客餐厨卫全屋</button><button type="button" class="guide-prompt-chip" data-guide-prompt="帮我生成一套 115 m² 现代原木三室两厅一厨两卫，全屋自然采光，自由发挥"><span>三室两厅住宅</span>115 m² 现代原木三室两厅一厨两卫</button><button type="button" class="guide-prompt-chip" data-guide-prompt="生成一个 9.0×6.6 米的高校研讨与教学实验室，自由发挥"><span>教研实验空间</span>9.0×6.6 米高校研讨与教学实验室</button><button type="button" class="guide-prompt-chip" data-guide-prompt="把客厅茶几向右移 200mm，其余家具保持不动"><span>单件家具微调</span>把客厅茶几向右移 200 毫米，其余保持不动</button></div></div></div></dialog>`;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
document.body.dataset.mode = "ai";
document.body.classList.add("is-empty-stage");
let project: Project | undefined,
  selection: Selection | undefined,
  busy = false,
  panel = "overview",
  events: EventSource | undefined,
  loadSequence = 0,
  inspectorSequence = 0,
  pendingRevision = -1,
  lastFailure = false,
  latestIssues: any[] = [],
  checkSequence = 0,
  pendingCheckAnnounce = false;
const message = (s: string) => {
  $("#message").textContent = s;
};
const saved = (s: string, error = false) => {
  $("#save-state").textContent = s;
  $("#save-state").classList.toggle("error", error);
};
const showWalkToast = (text: string) => {
  const toast = $("#walk-toast");
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout((toast as any)._timer);
  (toast as any)._timer = setTimeout(() => (toast.hidden = true), 1800);
};
function isOccludedBySolidWall(
  px: number,
  py: number,
  tx: number,
  ty: number,
  geo: ReturnType<typeof wallGeometry>,
  ignoreOpeningId?: string,
) {
  const dx = tx - px,
    dy = ty - py;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1) return false;
  for (const wall of geo.active) {
    const wx = wall.b.x - wall.a.x,
      wy = wall.b.y - wall.a.y;
    const denom = dx * wy - dy * wx;
    if (Math.abs(denom) < 1e-6) continue;
    const rx = wall.a.x - px,
      ry = wall.a.y - py;
    const t = (rx * wy - ry * wx) / denom;
    const u = (rx * dy - ry * dx) / denom;
    // Ignore intersections right at target (t >= 0.96) or camera (t <= 0.02)
    if (t <= 0.02 || t >= 0.96 || u < 0 || u > 1) continue;
    const hitPos = u * wall.len;
    const passable = wall.ops.some((op: any) => {
      const o = op.o;
      const half = (o.width || 900) / 2 + 40;
      if (Math.abs(hitPos - o.pos) > half) return false;
      if (ignoreOpeningId && o.id === ignoreOpeningId) return true;
      return o.open === true || o.type === "sliding" || o.type === "arch";
    });
    if (!passable) return true;
  }
  return false;
}

function findNearestWalkInteractive(
  plan: Plan,
  camPos: THREE.Vector3,
  yaw: number,
): { id: string; collection: "openings" | "furniture"; label: string } | undefined {
  const px = camPos.x * 1000,
    py = camPos.z * 1000,
    fx = -Math.sin(yaw),
    fy = -Math.cos(yaw),
    geo = wallGeometry(plan);
  let best:
    | {
        score: number;
        id: string;
        collection: "openings" | "furniture";
        label: string;
      }
    | undefined;
  for (const opening of plan.openings) {
    if (!toggleActionCommand(plan, "openings", opening.id)) continue;
    const wall =
      geo.active.find(
        (g: any) =>
          g.w.id === opening.wall ||
          g.ops.some((op: any) => op.o.id === opening.id),
      ) || geo.walls.get(opening.wall);
    if (!wall) continue;
    const cx = wall.a.x + wall.u.x * opening.pos,
      cy = wall.a.y + wall.u.y * opening.pos,
      half = (opening.width || 900) * 0.35,
      pts: [number, number][] = [
        [cx, cy],
        [cx - wall.u.x * half, cy - wall.u.y * half],
        [cx + wall.u.x * half, cy + wall.u.y * half],
      ];
    let minEff = Infinity;
    for (const [tx, ty] of pts) {
      const vx = tx - px,
        vy = ty - py,
        dist = Math.hypot(vx, vy);
      if (dist > 2300) continue;
      const dot = dist > 1 ? (vx * fx + vy * fy) / dist : 1;
      if (dot >= 0.84 && !isOccludedBySolidWall(px, py, tx, ty, geo, opening.id)) {
        const eff = dist / Math.max(0.5, dot);
        if (eff < minEff) minEff = eff;
      }
    }
    if (Number.isFinite(minEff) && (!best || minEff < best.score)) {
      const kindLabel = ["door", "double", "unequal"].includes(opening.type)
        ? "房门"
        : opening.type === "sliding"
          ? "推拉门"
          : "门窗";
      best = {
        score: minEff,
        id: opening.id,
        collection: "openings",
        label: `${kindLabel} · ${opening.open ? "关闭" : "打开"}`,
      };
    }
  }
  for (const f of plan.furniture) {
    if (!toggleActionCommand(plan, "furniture", f.id)) continue;
    const box = rotatedAabb(f),
      dx = Math.max(box.x0 - px, 0, px - box.x1),
      dy = Math.max(box.y0 - py, 0, py - box.y1),
      boxDist = Math.hypot(dx, dy);
    if (boxDist > 2100) continue;
    const vx = f.x - px,
      vy = f.y - py,
      d = Math.hypot(vx, vy),
      dot = d > 1 ? (vx * fx + vy * fy) / d : 1;
    if (dot >= 0.86 && !isOccludedBySolidWall(px, py, f.x, f.y, geo)) {
      const eff = boxDist / Math.max(0.5, dot);
      if (!best || eff < best.score) {
        const openable = isOpenableFurniture(f);
        const stateLabel = openable
          ? f.opt?.open
            ? "关闭"
            : "打开"
          : f.opt?.on === false
            ? "开启"
            : "关闭";
        best = {
          score: eff,
          id: f.id,
          collection: "furniture",
          label: `${f.name} · ${stateLabel}`,
        };
      }
    }
  }
  return best
    ? { id: best.id, collection: best.collection, label: best.label }
    : undefined;
}
const three = new ThreeView(
  $("#three-view"),
  (id, collection = "furniture") =>
    setSelection(id ? { id, collection: collection as any } : undefined),
  message,
  commands,
  (on) => {
    document.body.dataset.walking = on ? "true" : "false";
    $("#walk").textContent = on ? "退出漫游" : "漫游";
    $("#walk").classList.toggle("active", on);
    $("#walk-hud").hidden = !on;
    if (!on) {
      const target = $("#walk-target");
      target.hidden = true;
      target.dataset.fallback = "0";
    }
    startWalkMap(on);
  },
  (info) => {
    const target = $("#walk-target");
    if (!info) {
      if (target.dataset.fallback !== "1") target.hidden = true;
      return;
    }
    target.dataset.fallback = "0";
    target.hidden = false;
    $("#walk-target-text").textContent = info.label;
  },
  showWalkToast,
  { realism: true },
);
let walkMapTimer: ReturnType<typeof setInterval> | undefined;
function startWalkMap(on: boolean) {
  if (walkMapTimer) {
    clearInterval(walkMapTimer);
    walkMapTimer = undefined;
  }
  if (!on) return;
  drawWalkMap();
  walkMapTimer = setInterval(drawWalkMap, 220);
}
function walkMapTransform(plan: Plan) {
  const xs = plan.nodes.map((n) => n.x),
    ys = plan.nodes.map((n) => n.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs);
  const minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const canvas = $("#walk-map-canvas") as HTMLCanvasElement;
  const w = canvas.width,
    h = canvas.height,
    pad = 12;
  const sx = (x: number) =>
    pad + ((x - minX) / Math.max(1, maxX - minX)) * (w - pad * 2);
  const sy = (y: number) =>
    pad + ((y - minY) / Math.max(1, maxY - minY)) * (h - pad * 2);
  return { canvas, w, h, sx, sy, minX, minY, maxX, maxY };
}
function drawWalkMap() {
  if (!project) return;
  const plan = project.plan;
  if (!plan.nodes.length) return;
  const { canvas, w, h, sx, sy } = walkMapTransform(plan);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fffdf8e8";
  ctx.fillRect(0, 0, w, h);
  const geo = wallGeometry(plan),
    rooms = detectRooms(plan, geo).regions;
  ctx.fillStyle = "#e9e1d4";
  for (const room of rooms) {
    const bb = room.bb;
    ctx.fillRect(
      sx(bb.x),
      sy(bb.y),
      sx(bb.x + bb.w) - sx(bb.x),
      sy(bb.y + bb.h) - sy(bb.y),
    );
  }
  ctx.strokeStyle = "#5d625f";
  ctx.lineWidth = 2;
  for (const wall of geo.active) {
    ctx.beginPath();
    ctx.moveTo(sx(wall.a.x), sy(wall.a.y));
    ctx.lineTo(sx(wall.b.x), sy(wall.b.y));
    ctx.stroke();
  }
  ctx.fillStyle = "#5d625f";
  ctx.font = '500 9px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = "center";
  for (const room of rooms) {
    const label = room.labels[0];
    if (!label) continue;
    ctx.fillText(
      displayRoomName(label),
      sx(room.bb.x + room.bb.w / 2),
      sy(room.bb.y + room.bb.h / 2),
    );
  }
  const cam = three.camera.position;
  const px = sx(cam.x * 1000),
    py = sy(cam.z * 1000);
  const yaw = three.yaw;
  ctx.fillStyle = "#b8613c";
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#b8613c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px - Math.sin(yaw) * 13, py - Math.cos(yaw) * 13);
  ctx.stroke();
  const walkTarget = $("#walk-target");
  if (three.walking && (walkTarget.hidden || walkTarget.dataset.fallback === "1")) {
    const near = findNearestWalkInteractive(plan, three.camera.position, three.yaw);
    if (near) {
      walkTarget.dataset.fallback = "1";
      walkTarget.hidden = false;
      $("#walk-target-text").textContent = near.label;
    } else if (walkTarget.dataset.fallback === "1") {
      walkTarget.dataset.fallback = "0";
      walkTarget.hidden = true;
    }
  }
}
($("#walk-map-canvas") as HTMLElement).onclick = (event) => {
  if (!project || !three.walking) return;
  const canvas = event.currentTarget as HTMLCanvasElement;
  const rect = canvas.getBoundingClientRect();
  const x = ((event as MouseEvent).clientX - rect.left) / rect.width;
  const y = ((event as MouseEvent).clientY - rect.top) / rect.height;
  const plan = project.plan;
  const { minX, minY, maxX, maxY } = walkMapTransform(plan);
  const p = {
    x: minX + x * (maxX - minX),
    y: minY + y * (maxY - minY),
  };
  const room = detectRooms(plan, wallGeometry(plan)).regions.find((r: any) =>
    r.rects.some(
      (rect: any) =>
        p.x >= rect.x &&
        p.x <= rect.x + rect.w &&
        p.y >= rect.y &&
        p.y <= rect.y + rect.h,
    ),
  );
  if (room) {
    three.walkTo(room.bb.x + room.bb.w / 2, room.bb.y + room.bb.h / 2);
    drawWalkMap();
  }
};

const planView = new PlanView(
  $("#plan-view"),
  setSelection,
  commands,
  (f) => three.preview(f),
  message,
);
const chat = new ChatPanel(
  () => {
    const current = selection;
    return {
      projectId: project?.id,
      blank:
        !!project &&
        collections.every((k) => project!.plan[k].length === 0) &&
        !project.roomLabelArchive.length,
      selectedIds: current?.collection === "furniture" ? [current.id] : [],
      selectionLabel:
        current?.collection === "furniture"
          ? project?.plan.furniture.find((f) => f.id === current.id)?.name
          : undefined,
      readonly: Boolean((project as any)?.isPublic && workspaceId()),
    };
  },
  async (id, generated) => {
    if (project?.id === id) {
      await refresh();
      if (generated) {
        planView.frame();
        three.frame();
      }
    }
  },
  (state) => {
    $("#agent-live-status").textContent = state.label;
    $("#agent-rail").classList.toggle("is-working", state.active);
    $("#stage-busy").hidden = !state.active || !!state.waiting;
    $("#stage-busy-label").textContent = state.label;
    if (state.active || state.waiting)
      $("#empty-state").classList.add("is-hidden");
  },
);
chat.onPhotoImport = () => void openPhotoAssetHub();
chat.onBeforeMutate = async (reason) => (await ensureEditableProject(reason))?.id;
chat.onTaskSettled = (task) => {
  if (task.projectId && project?.id && task.projectId !== project.id) return;
  if (task.status === "completed") {
    const isReadonlyCheck =
      (task as any).mode === "check" ||
      (task.result as any)?.kind === "scene_check";
    message(
      isReadonlyCheck
        ? "只读检查已完成（当前场景未改动），可继续发送。"
        : task.result?.noChange
          ? "AI 检查完成：当前场景无需修改，当前可继续发送。"
          : "AI 修改已提交并保存至当前场景（可撤销），当前可继续发送。",
    );
  } else if (task.status === "failed") {
    message("本次 AI 修改未提交，当前场景保持原状；可重试或调整说明后继续发送。");
  } else if (task.status === "conflict") {
    message("场景已有新改动，本次 AI 修改未提交；可基于最新场景重新生成。");
  } else if (task.status === "cancelled") {
    message("AI 任务已取消，当前场景保持原状，可继续发送。");
  }
};
for (const event of ["pointerup", "pointercancel"])
  window.addEventListener(event, () =>
    queueMicrotask(() => {
      const stale = (base?: EditBase) =>
        base &&
        project &&
        (base.projectId !== project.id || base.revision !== project.revision);
      if (!busy && project && (stale(planView.base) || stale(three.base)))
        void refresh().catch(fail);
    }),
  );
function updateSelectionActions() {
  const host = $("#selection-actions");
  const item = selection
    ? project?.plan[selection.collection].find((o) => o.id === selection!.id)
    : undefined;
  if (!selection || !item) {
    host.hidden = true;
    return;
  }
  const isWall = selection.collection === "walls";
  host.hidden = false;
  const OPENING_ZH: Record<string, string> = {
    double: "双开门",
    single: "单开门",
    sliding: "推拉门",
    door: "室内门",
    entry: "入户门",
    window: "采光窗",
    french: "落地窗",
    bay: "飘窗",
    arch: "门洞拱门",
  };
  const rawType = String((item as any).type || "");
  const localizedName =
    (item as any).name || OPENING_ZH[rawType.toLowerCase()] || rawType || "对象";
  $("#selection-name").textContent = isWall ? "单面背景墙" : localizedName;
  const button = $<HTMLButtonElement>("#selection-toggle");
  const furniture =
    selection.collection === "furniture"
      ? (item as import("../../../packages/scene-core/src/index.js").Furniture)
      : undefined;
  const isFurn = Boolean(furniture);
  $("#sel-gizmo-modes").hidden = !isFurn;
  $("#sel-wall-accents").hidden = !isWall;
  if (isFurn) {
    document
      .querySelectorAll<HTMLButtonElement>("#sel-gizmo-modes [data-gizmo]")
      .forEach((b) => b.classList.toggle("active", b.dataset.gizmo === three.gizmoMode));
  }
  if (isWall) {
    const curAccent = String((item as any).accent || "");
    document
      .querySelectorAll<HTMLButtonElement>("#sel-wall-accents [data-wall-accent]")
      .forEach((b) => b.classList.toggle("active", (b.dataset.wallAccent || "") === curAccent));
  }
  $("#sel-rot-45").hidden = !isFurn;
  $("#sel-rot-90").hidden = !isFurn;
  $("#sel-focus").hidden = !isFurn;
  $("#sel-swatches").hidden = !isFurn;
  $("#sel-ai-edit").hidden = !isFurn;
  $("#sel-ai-render").hidden = !isFurn;
  const anchorBtn = document.getElementById("sel-wall-anchor") as HTMLButtonElement | null;
  if (anchorBtn) {
    const isTall = Boolean(furniture && Number(furniture.h || 0) >= 1400);
    anchorBtn.hidden = !isTall;
    if (isTall && furniture) {
      const anchored = Boolean((furniture.opt as any)?.wallAnchored);
      anchorBtn.classList.toggle("active", anchored);
      anchorBtn.innerHTML = anchored
        ? `${svgIcon("check", 13)}已入墙锚固`
        : `${svgIcon("shield", 13)}入墙锚固`;
    }
  }
  if (furniture) {
    const curHex = (furniture.color || (furniture.opt as any)?.tint || "").toLowerCase();
    document.querySelectorAll<HTMLButtonElement>("#sel-swatches .sel-swatch").forEach((sw) => {
      sw.classList.toggle("active", (sw.dataset.color || "").toLowerCase() === curHex);
    });
  }
  const swapBtn = $<HTMLButtonElement>("#sel-swap-variant");
  const variants = furniture ? heroVariantsFor(furniture) : [];
  swapBtn.hidden = variants.length < 2;
  if (variants.length >= 2) {
    swapBtn.title = `切换同品类精选 3D 造型（共 ${variants.length} 款）`;
  }
  const openingItem =
    selection.collection === "openings" ? (item as any) : undefined;
  const doorOpenable = !!openingItem && isTogglableOpening(openingItem);
  const openable = !!furniture && isOpenableFurniture(furniture);
  const togglable = !!furniture && !openable && isTogglableFurniture(furniture);
  const canOpen = doorOpenable || openable || togglable;
  button.hidden = !canOpen;
  if (canOpen) {
    if (doorOpenable) {
      const isOpen = !!openingItem.open;
      button.textContent = isOpen ? "关门" : "开门";
    } else {
      const isOpen = openable
        ? !!furniture!.opt?.open
        : (furniture!.opt as any)?.on !== false;
      const isCurtain = furniture!.key === "curtain" || furniture!.key === "sheer";
      button.textContent = openable
        ? isOpen
          ? "关柜门"
          : "开柜门"
        : isCurtain
          ? isOpen
            ? "拉合窗帘"
            : "拉开窗帘"
          : isOpen
            ? "关闭"
            : "开启";
    }
    button.title = "也可以按 E";
  }
}
function setSelection(s?: Selection) {
  selection = s;
  planView.selection = s;
  planView.vertex = -1;
  planView.draw();
  three.lastSelected =
    s && (s.collection === "furniture" || s.collection === "openings" || s.collection === "walls")
      ? { id: s.id, collection: s.collection as any }
      : undefined;
  three.highlight(
    s && (s.collection === "furniture" || s.collection === "walls") ? s.id : undefined,
    s?.collection,
  );
  if (s) {
    panel = "properties";
    if ($("#workbench").classList.contains("right-collapsed")) {
      $("#workbench").classList.remove("right-collapsed");
      $("#toggle-right-rail").classList.remove("active");
      if (window.innerWidth <= 1540) {
        $("#workbench").classList.add("left-collapsed");
        $("#toggle-left-rail")?.classList.add("active");
      }
      setTimeout(() => { three.resize(); planView.resize?.(); }, 60);
    }
  }
  if (!s && panel === "properties") panel = "overview";
  syncPanel();
  updateSelectionActions();
  if (project) chat.mount($("#agent-host"), project.id);
  if (s?.collection === "furniture") {
    const f = project?.plan.furniture.find((x) => x.id === s.id);
    if (f && isOpenableFurniture(f))
      message(
        `${f.name}已选中。按 E 或点上方“${f.opt?.open ? "关闭柜门" : "打开柜门"}”开关柜门。`,
      );
  } else if (s?.collection === "openings") {
    const o = project?.plan.openings.find((x) => x.id === s.id);
    if (o && isTogglableOpening(o))
      message(
        `门窗已选中。按 E 或点上方“${o.open ? "关闭房门" : "打开房门"}”开关门扇。`,
      );
  }
  void inspector().catch(fail);
}
async function inspector() {
  if (!project) return;
  const sequence = ++inspectorSequence;
  const host = $("#inspector-body");
  if (panel === "chat") {
    chat.focus();
    return;
  }
  if (panel === "overview") {
    await renderOverview(host);
    return;
  }
  if (panel === "properties") {
    const snapshot = project;
    renderInspector(host, snapshot.plan, selection, (items, summary) =>
      commands(items, summary, {
        projectId: snapshot.id,
        revision: snapshot.revision,
      }),
    );
    syncLiveCheckBanner();
  }
  if (panel === "history") {
    const p = project.id,
      data = await api(`/projects/${p}/history`);
    if (
      project.id !== p ||
      panel !== "history" ||
      sequence !== inspectorSequence
    )
      return;
    const undoCount = project.history.undo;
    const redoCount = project.history.redo;
    const fmtHistTime = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso || "");
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    const fmtHistSummary = (raw: string) =>
      String(raw || "调整空间布局")
        .replace(/（耗时\s*\d+\s*ms）/g, "")
        .replace(/重定位至\s*\([^)]+\)\s*mm/g, "调整至合适位置")
        .replace(/华为鸿蒙\s*60GHz\s*毫米波雷达|华为鸿蒙\s*60GHz\s*雷达|鸿蒙\s*60GHz\s*雷达|60GHz\s*毫米波雷达|60GHz\s*雷达/gi, "顶装人体感应器")
        .replace(/加装\s*L\s*型防震墙锚|L\s*型防震墙锚|防震墙锚|防倾倒墙锚/g, "加装靠墙防倒固定件")
        .replace(/(加装)+/g, "加装")
        .replace(/已自动修复全部\s*(\d+)\s*项冲突/g, "已自动摆顺 $1 处家具与通道问题")
        .replace(/XAU|A2A|Rapier3D/g, "")
        .trim();
    host.innerHTML =
      '<h2>修改记录</h2><p class="muted">保留最近修改步骤，随时可撤销或恢复（Ctrl+Z / Ctrl+Y）。</p>' +
      `<div class="history-toolbar"><button type="button" id="history-undo-btn" ${undoCount === 0 ? "disabled" : ""}>${svgIcon("rotateCcw", 13)}撤销上一步 (${undoCount})</button><button type="button" id="history-redo-btn" class="${redoCount > 0 ? "has-redo" : ""}" ${redoCount === 0 ? "disabled" : ""}>${svgIcon("rotateCw", 13)}恢复下一步 (${redoCount})</button></div>` +
      data.entries
        .map(
          (e: any, i: number) =>
            `<div class="history-item ${e.applied ? "" : "future"}"><b>${i + 1}. ${esc(fmtHistSummary(e.summary))}</b><small>${esc(fmtHistTime(e.at))} ｜ ${e.applied ? "当前生效" : "可恢复"}</small></div>`,
        )
        .join("");
    host.querySelector<HTMLButtonElement>("#history-undo-btn")?.addEventListener("click", () => {
      void mutate("undo");
    });
    host.querySelector<HTMLButtonElement>("#history-redo-btn")?.addEventListener("click", () => {
      void mutate("redo");
    });
  }
  if (panel === "checks") {
    const data = await api(`/projects/${project.id}/checks`);
    if (panel !== "checks" || sequence !== inspectorSequence) return;
    const issues = data.issues || [];
    const fixable = issues.filter(isFixableError);
    const structural = issues.filter(
      (issue: any) =>
        issue.level === "error" && issue.fixableByFurniture === false,
    );
    const tagFor = (issue: any) =>
      issue.category === "structure"
        ? "结构"
        : issue.category === "surface"
          ? "台面"
          : issue.category === "overlap" || issue.code === "POSSIBLE_OVERLAP"
            ? "重叠"
            : "家具";
    const buttonFor = (issue: any) => {
      const furnitureId = (issue.objectIds || []).find((id: string) =>
        project!.plan.furniture.some((item) => item.id === id),
      );
      const openingId = (issue.objectIds || []).find((id: string) =>
        project!.plan.openings.some((item) => item.id === id),
      );
      const wallId = (issue.objectIds || []).find((id: string) =>
        project!.plan.walls.some((item) => item.id === id),
      );
      const collection = furnitureId
        ? "furniture"
        : openingId
          ? "openings"
          : wallId
            ? "walls"
            : "";
      const id = furnitureId || openingId || wallId || "";
      const cleanMsg = String(issue.message || "")
        .replace(/OPENABLE_FRONT_BLOCKED/g, "柜门或房门开启受挡")
        .replace(/DOOR_CABINET_CONFLICT/g, "房门与柜门开合位置冲突")
        .replace(/WHEELCHAIR_TURNING_BLOCKED/g, "轮椅 1.5 米原地转身空间不足")
        .replace(/SEISMIC_TOPPLE_[A-Z_]+/g, "高柜未做靠墙防倒固定")
        .replace(/SENSOR_BLIND_SPOT|60GHz\s*毫米波/g, "顶装感应器视线受挡")
        .replace(/z\s*=\s*host\.z\s*\+\s*host\.h/g, "台面高度自动贴合")
        .replace(/POSSIBLE_OVERLAP/g, "家具摆放间距偏近").replace(/SAT\s*相交/g, "家具摆放位置重叠");
      return `<button class="issue ${issue.fixableByFurniture === false ? "structural" : ""}" data-id="${esc(id)}" data-collection="${collection}" data-room="${esc(issue.roomId || "")}"><span class="issue-tag">${tagFor(issue)}</span>${esc(cleanMsg)}</button>`;
    };
    host.innerHTML = `<h2>空间检查</h2><p class="muted">版本 ${data.revision} ｜ ${issues.length === 0 ? "全屋开门与过道顺畅" : `发现 ${issues.length} 处摆放或尺寸提示`}${structural.length ? `（含 ${structural.length} 处墙体门窗提示）` : ""}</p>${issues.map(buttonFor).join("") || "<p>当前全屋房门与衣柜门开合无遮挡，日常走动通道宽敞。</p>"}${fixable.length ? '<button id="repair-scene" class="repair-button wide">自动摆顺挡路家具并加固高柜</button>' : ""}${structural.length ? '<button id="go-structure" class="repair-button wide muted-repair">前往平面视图调整墙体门窗</button>' : ""}<h3>检查范围说明</h3><p class="muted">自动核对每扇房门与柜门的开合余量、日常走道与轮椅转身宽度、高柜靠墙防倒稳固度及顶装感应覆盖范围（可在画面底部体验台或「安全与灯光」页签查看动态演示）。</p>`;
    host.querySelectorAll<HTMLButtonElement>("[data-id]").forEach(
      (b) =>
        (b.onclick = () => {
          const collection = b.dataset.collection as any;
          if (collection && b.dataset.id) {
            panel = "properties";
            setSelection({ collection, id: b.dataset.id });
            return;
          }
          const room = (project?.plan.rooms || []).find(
            (item) => item.id === b.dataset.room,
          );
          if (room) focusRoom(room);
        }),
    );
    const repair = host.querySelector<HTMLButtonElement>("#repair-scene");
    if (repair) repair.onclick = () => void repairScene();
    const structure = host.querySelector<HTMLButtonElement>("#go-structure");
    if (structure)
      structure.onclick = () => {
        $<HTMLDialogElement>("#dialog").close();
        toggleStructureBar();
      };
  }
}
function openCatalog() {
  if (!$("#catalog").children.length) renderCatalog();
  const drawer = $("#catalog-drawer");
  drawer.hidden = false;
  document.body.classList.add("catalog-open");
  requestAnimationFrame(() => $("#catalog-search").focus());
}
function closeCatalog() {
  const drawer = $("#catalog-drawer");
  drawer.hidden = true;
  document.body.classList.remove("catalog-open");
}
function issuesInRoom(plan: Plan, room: any, issues: any[]) {
  const region = roomRegion(plan, room.id);
  const ids = furnitureInRegion(plan, region);
  return issues.filter(
    (issue) =>
      issue.roomId === room.id ||
      (issue.objectIds || []).some((id: string) => ids.has(id)),
  );
}
function isFixableError(issue: any) {
  return (
    (issue.level === "error" ||
      issue.code === "POSSIBLE_OVERLAP" ||
      issue.category === "overlap" ||
      String(issue.code || "").startsWith("SEISMIC_") ||
      issue.code === "WHEELCHAIR_TURNING_BLOCKED" ||
      issue.code === "SENSOR_BLIND_SPOT") &&
    issue.fixableByFurniture !== false
  );
}
function pickRelevantIssue(issues: any[]) {
  if (!issues.length) return undefined;
  if (selection?.id) {
    const hit = issues.find((issue) =>
      (issue.objectIds || []).includes(selection!.id),
    );
    if (hit) return hit;
  }
  return issues[0];
}
function syncLiveCheckBanner() {
  const checksTab = document.querySelector<HTMLButtonElement>(
    '.context-tabs [data-panel="checks"]',
  );
  if (checksTab) {
    checksTab.textContent = latestIssues.length
      ? `检查 (${latestIssues.length})`
      : "检查";
    checksTab.classList.toggle("has-issues", latestIssues.length > 0);
  }
  const host = document.querySelector<HTMLElement>("#inspector-body");
  if (!host) return;
  let banner = host.querySelector<HTMLElement>("#inspector-live-alert");
  if (panel !== "properties" || !latestIssues.length) {
    banner?.remove();
    return;
  }
  const relevant = pickRelevantIssue(latestIssues)!;
  const fixableCount = latestIssues.filter(isFixableError).length;
  const html = `<div><strong>实时自动检查发现 ${latestIssues.length} 项问题</strong><small>${esc(relevant.message || "存在碰撞或净空冲突")}</small></div><div class="live-check-actions"><button type="button" data-live-check="open">查看检查</button>${fixableCount ? '<button type="button" class="primary" data-live-check="repair">一键修复</button>' : ""}</div>`;
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "inspector-live-alert";
    banner.className = "live-check-alert";
    host.prepend(banner);
  }
  if (banner.dataset.sig !== html) {
    banner.dataset.sig = html;
    banner.innerHTML = html;
    banner
      .querySelector<HTMLButtonElement>('[data-live-check="open"]')
      ?.addEventListener("click", () => {
        panel = "checks";
        syncPanel();
        void inspector().catch(fail);
      });
    banner
      .querySelector<HTMLButtonElement>('[data-live-check="repair"]')
      ?.addEventListener("click", () => void repairScene());
  }
}
async function refreshLiveChecks(snapshot: Project, announceOnEdit = false) {
  const seq = ++checkSequence;
  try {
    const data = await api<{ issues?: any[] }>(
      `/projects/${snapshot.id}/checks`,
    );
    if (!project || project.id !== snapshot.id || seq !== checkSequence) return;
    latestIssues = Array.isArray(data?.issues) ? data.issues : [];
    syncLiveCheckBanner();
    if (latestIssues.length > 0) {
      if (announceOnEdit) {
        const relevant = pickRelevantIssue(latestIssues);
        if (relevant?.message)
          message(
            `⚠️ 自动检查发现 ${latestIssues.length} 项冲突：${relevant.message}`,
          );
      }
    }
  } catch {
    // Non-blocking background check
  }
}
async function renderOverview(host: HTMLElement) {
  if (!project) return;
  const snapshot = project;
  const plan = snapshot.plan;
  const rooms = plan.rooms || [];
  const lv2Entry = (((plan.source as any)?.multiFloor?.levels || []) as any[]).find((l) => l.level === 2);
  const lv2Plan: Plan | undefined = lv2Entry?.plan;
  const lv2Rooms: any[] = lv2Plan?.rooms || [];
  const totalRoomCount = rooms.length + lv2Rooms.length;
  const totalFurnCount = plan.furniture.length + (lv2Plan?.furniture?.length || 0);
  const selectedCount = selection ? 1 : 0;
  let health: any;
  try {
    health = await api(`/projects/${snapshot.id}/checks`);
  } catch {}
  const issues = health?.issues || [];
  const issueCount = issues.length;
  const fixableErrors = issues.filter(isFixableError);
  const structuralErrors = issues.filter(
    (issue: any) =>
      issue.level === "error" && issue.fixableByFurniture === false,
  );
  const firstIssue = issues[0]?.message;
  const auComp = rooms.length || plan.furniture.length ? compileUniversalAuXau(plan) : null;
  const auSectionHtml =
    auComp && auComp.units.length
      ? `<section class="overview-section">
          <div class="overview-section-head">
            <h3>各区域使用检查 (${auComp.summary.auCount})</h3>
            <span style="color:${auComp.summary.blockedUnitCount > 0 ? "#a63a2b" : "#3f624d"};font-weight:600;">${auComp.summary.blockedUnitCount > 0 ? `${auComp.summary.blockedUnitCount} 处待调整` : "全部顺畅"}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;">
            ${auComp.units
              .map(
                (u) => `
              <button type="button" data-focus-xau="${esc(u.id)}" style="text-align:left;padding:9px 11px;border-radius:9px;border:1px solid ${u.status === "blocked" ? "#e2c2bc" : "#e3dfd6"};background:${u.status === "blocked" ? "#faf3f1" : "#faf9f5"};cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:border-color 0.15s ease;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
                  <strong style="font-size:13px;font-weight:600;color:#18181b;">${esc(u.au.title)}</strong>
                  <span style="font-size:11px;font-weight:500;color:${u.status === "blocked" ? "#a63a2b" : "#3f624d"};white-space:nowrap;">${u.floor}F ｜ ${u.status === "blocked" ? "待调整" : "顺畅"}</span>
                </div>
                <small style="font-size:11px;color:#6e6d68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">家具配置：${esc(u.au.memberLabels.slice(0, 3).join("、"))}</small>
                <small style="font-size:10.5px;color:#57554f;">${esc(u.subContracts[0].status === "pass" ? "开门顺畅" : "开门受阻")} ｜ ${esc(u.subContracts[1].status === "pass" ? "过道宽裕" : "过道偏窄")} ｜ ${esc(u.subContracts[2].status === "pass" ? "高柜稳固" : "高柜待固定")} ｜ 灯光联动</small>
              </button>
            `,
              )
              .join("")}
          </div>
        </section>`
      : "";
  host.innerHTML = `<div class="overview">
    <div class="overview-hero"><h2>${esc(displayProjectName(plan.name))}</h2><p>${totalRoomCount ? `${totalRoomCount} 个房间 ｜ ${totalFurnCount} 件家具` : "从一个居住想法开始，生成你的第一套三维空间。"}</p></div>
    <div class="metric-grid">
      <div><b>${totalRoomCount}</b><span>房间</span></div>
      <div><b>${totalFurnCount}</b><span>家具</span></div>
      <div><b>${issueCount}</b><span>待调整</span></div>
    </div>
    ${health && totalRoomCount ? `<div class="health-row"><button class="health-card ${issueCount ? "has-issues" : "is-clear"}" data-overview-action="check"><span>${issueCount ? `${issueCount} 处尺寸或动线待调整` : "全屋尺寸与动线妥帖"}</span><small>${issueCount ? esc(firstIssue) : "房门、柜门与日常走动通道均无遮挡"}</small><b>查看</b></button>${fixableErrors.length ? `<button class="repair-button" data-overview-action="repair">自动摆顺</button>` : structuralErrors.length ? `<button class="repair-button muted-repair" data-overview-action="check">墙体提示</button>` : ""}</div>` : ""}
    ${
      totalRoomCount
        ? `<section class="overview-section"><div class="overview-section-head"><h3>房间列表 (${totalRoomCount})</h3><span>点击定位</span></div><div class="overview-rooms">${rooms
            .map((r) => {
              const area = roomArea(plan, r.id);
              const roomIssues = issuesInRoom(plan, r, issues);
              const fixable = roomIssues.filter(isFixableError).length;
              const structural = roomIssues.filter(
                (issue: any) =>
                  issue.level === "error" && issue.fixableByFurniture === false,
              ).length;
              const actionHtml = fixable
                ? `<button class="room-repair" data-repair-room="${esc(r.id)}">摆顺 (${fixable})</button>`
                : structural
                  ? `<button class="room-repair" disabled>结构 (${structural})</button>`
                  : `<span style="font-size:11px;color:#3f624d;background:#ecf2ee;border:1px solid #cfe0d4;padding:2px 8px;border-radius:999px;font-weight:500;white-space:nowrap;flex-shrink:0;">妥帖</span>`;
              return `<div class="overview-room-row"><button data-room="${esc(r.id)}"><b>${esc(displayRoomName(r))}</b><small>${area ? `${area} m²` : "定位"}</small></button>${actionHtml}</div>`;
            })
            .join("")}${lv2Rooms
            .map((r) => {
              const area2 = lv2Plan ? roomArea(lv2Plan, r.id) : 0;
              return `<div class="overview-room-row"><button data-room-2f="${esc(r.id)}"><b>${esc(displayRoomName(r))}</b><small>${area2 ? `${area2} m²` : "二层定位"}</small></button><span style="font-size:11px;color:#3f624d;background:#ecf2ee;border:1px solid #cfe0d4;padding:2px 8px;border-radius:999px;font-weight:500;white-space:nowrap;flex-shrink:0;">妥帖</span></div>`;
            })
            .join("")}</div></section>`
        : ""
    }
    ${auSectionHtml}
    <section class="overview-section"><div class="overview-section-head"><h3>常用操作</h3><span>快捷入口</span></div><div class="overview-actions">${rooms.length ? `<button data-overview-action="check">空间检查</button><button data-overview-action="catalog">添加家具</button><button data-overview-action="walk">室内漫游</button>` : `<button data-overview-action="start">输入房间需求</button><button data-overview-action="plan">上传户型图</button>`}</div></section>
    ${selectedCount ? `<p class="overview-note">已选中家具，可在「材质尺寸」页调整位置或颜色。</p>` : rooms.length ? `<p class="overview-note">点击任意家具可直接拖动或换色，也可在左侧输入修改想法。</p>` : `<p class="overview-note">先说说房间需求，或上传一张平面户型图。</p>`}
  </div>`;
  host.querySelectorAll<HTMLButtonElement>("[data-focus-xau]").forEach((button) => {
    button.onclick = () => {
      const uid = button.dataset.focusXau || "";
      if (!project) return;
      setView("3d", false);
      setXauOverlayActive(true);
      const hit = xauOverlay.focusUnit(uid, project.plan);
      (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(
        hit?.status === "blocked" ? "#a63a2b" : "#8c5a3c",
        hit?.status === "blocked",
      );
      if (hit) {
        message(`已定位至「${hit.title}」`);
      }
    };
  });
  host.querySelectorAll<HTMLButtonElement>("[data-room]").forEach((button) => {
    button.onclick = () => {
      const room = rooms.find((r) => r.id === button.dataset.room);
      if (room) {
        if (lv2Rooms.length) multiFloor3d.setViewMode(1);
        focusRoom(room);
      }
    };
  });
  host.querySelectorAll<HTMLButtonElement>("[data-room-2f]").forEach((button) => {
    button.onclick = () => {
      const room = lv2Rooms.find((r) => r.id === button.dataset.room2f);
      if (room) {
        setView("3d", false);
        multiFloor3d.setViewMode(2);
      }
    };
  });
  host
    .querySelectorAll<HTMLButtonElement>("[data-repair-room]")
    .forEach((button) => {
      button.onclick = () => void repairScene(button.dataset.repairRoom);
    });
  host
    .querySelectorAll<HTMLButtonElement>("[data-overview-action]")
    .forEach((button) => {
      button.onclick = () => {
        const action = button.dataset.overviewAction;
        if (action === "check") {
          panel = "checks";
          syncPanel();
          void inspector().catch(fail);
        } else if (action === "catalog") openCatalog();
        else if (action === "walk") $("#walk").click();
        else if (action === "start") chat.focus();
        else if (action === "plan") chat.openFloorplan();
        else if (action === "repair") void repairScene();
      };
    });
}
let repairing = false;
function roomRegion(plan: Plan, roomId: string) {
  const regions = detectRooms(plan, wallGeometry(plan)).regions;
  return (
    regions.find((region: any) =>
      region.labels.some((label: any) => label.id === roomId),
    ) ||
    regions.find((region: any) => {
      const room = plan.rooms.find((r) => r.id === roomId);
      return room
        ? region.rects.some(
            (rect: any) =>
              room.x >= rect.x &&
              room.x <= rect.x + rect.w &&
              room.y >= rect.y &&
              room.y <= rect.y + rect.h,
          )
        : false;
    })
  );
}
function furnitureInRegion(plan: Plan, region: any) {
  if (!region) return new Set<string>();
  return new Set(
    plan.furniture
      .filter((f) =>
        region.rects.some(
          (rect: any) =>
            f.x >= rect.x &&
            f.x <= rect.x + rect.w &&
            f.y >= rect.y &&
            f.y <= rect.y + rect.h,
        ),
      )
      .map((f) => f.id),
  );
}
async function openRepairScope() {
  if (!project) return;
  const target = project;
  const checks = await api(`/projects/${target.id}/checks`);
  const rows = target.plan.rooms
    .map((room) => {
      const roomIssues = issuesInRoom(target.plan, room, checks.issues || []);
      const fixable = roomIssues.filter(isFixableError);
      const structural = roomIssues.filter(
        (issue: any) =>
          issue.level === "error" && issue.fixableByFurniture === false,
      );
      return { room, roomIssues, fixable, structural };
    })
    .sort((a, b) => b.roomIssues.length - a.roomIssues.length);
  const dialog = $<HTMLDialogElement>("#dialog"),
    body = $("#dialog-body");
  body.innerHTML = `<div class="dialog-kicker">REPAIR SCOPE</div><h2>选择要修复的房间</h2><p class="muted">AI 只调整该房间内可移动的家具，不改墙体门窗。结构问题需要进入结构编辑。</p><div class="repair-room-list">${rows
    .map(({ room, fixable, structural, roomIssues }) => {
      const label = fixable.length
        ? "修复"
        : structural.length
          ? "结构"
          : "通过";
      const detail = fixable.length
        ? `${fixable.length} 项可修复`
        : structural.length
          ? `${structural.length} 项结构问题`
          : roomIssues.length
            ? `${roomIssues.length} 项提示`
            : "没有硬伤";
      return `<button data-scope-room="${esc(room.id)}" ${fixable.length ? "" : "disabled"}><span><b>${esc(displayRoomName(room))}</b><small>${detail}</small></span><b>${label}</b></button>`;
    })
    .join(
      "",
    )}</div><div class="actions"><button id="repair-scope-cancel">先不修</button></div>`;
  body.querySelectorAll<HTMLButtonElement>("[data-scope-room]").forEach(
    (button) =>
      (button.onclick = () => {
        dialog.close();
        void repairScene(button.dataset.scopeRoom);
      }),
  );
  body.querySelector<HTMLButtonElement>("#repair-scope-cancel")!.onclick = () =>
    dialog.close();
  dialog.showModal();
}
function confirmRepair(
  roomName: string | undefined,
  total: number,
  targetNames: string[],
  structural: number,
) {
  const dialog = $<HTMLDialogElement>("#repair-confirm");
  const body = $("#repair-confirm-body");
  const names = [...new Set(targetNames)];
  body.innerHTML = `<div class="dialog-kicker">SMART AUTO REPAIR</div>
    <h2>${roomName ? `修复「${esc(roomName)}」` : "一键智能修复"}</h2>
    <p class="muted">直接读取结构化检查结果与精确物体 ID，使用确定性几何求解引擎在房间内秒级消除重叠与净空冲突，并通过同一套检查门禁验收。</p>
    <div class="repair-confirm-block"><b>本次定位到的目标家具</b><ul>${names.map((name) => `<li>${esc(name)}</li>`).join("")}</ul></div>
    <p class="muted">${total} 项可移动家具问题。不会移动墙体、门窗，也不会新增房间；所有改动作为单次事务保存，支持上方随时「撤销」。${structural ? `另有 ${structural} 项结构问题需要进入结构编辑。` : ""}</p>
    <div class="actions"><button id="repair-confirm-cancel">取消</button><button id="repair-confirm-ai">交给 AI 深度重排</button><button id="repair-confirm-submit" class="primary">✦ 立即一键修复</button></div>`;
  dialog.showModal();
  return new Promise<"auto" | "ai" | false>((resolve) => {
    let settled = false;
    const finish = (value: "auto" | "ai" | false) => {
      if (settled) return;
      settled = true;
      dialog.oncancel = null;
      if (dialog.open) dialog.close();
      resolve(value);
    };
    $("#repair-confirm-cancel").onclick = () => finish(false);
    $("#repair-confirm-ai").onclick = () => finish("ai");
    $("#repair-confirm-submit").onclick = () => finish("auto");
    dialog.oncancel = (event) => {
      event.preventDefault();
      finish(false);
    };
  });
}
function buildStructuredRepairBrief(
  plan: Plan,
  issues: any[],
  repairIds: string[],
) {
  const MAX_REPAIR_ISSUES = 8;
  const repairSet = new Set(repairIds);
  const dirLabel = (rot: number) => {
    const r = (((Math.round((rot || 0) / 90) * 90) % 360) + 360) % 360;
    return r === 0 ? "朝南+Y" : r === 180 ? "朝北-Y" : r === 90 ? "朝西-X" : "朝东+X";
  };
  const detected = detectRooms(plan, wallGeometry(plan));
  const roomNameOf = (x: number, y: number) => {
    const reg = detected.regions.find((r: any) =>
      r.rects.some((rc: any) => x >= rc.x - 40 && x <= rc.x + rc.w + 40 && y >= rc.y - 40 && y <= rc.y + rc.h + 40),
    );
    return reg?.labels?.[0]?.name || reg?.key || "未标注区";
  };
  const targetLines = repairIds.map((id) => {
    const f = plan.furniture.find((item) => item.id === id);
    return f
      ? `- [ID:${f.id}] ${f.name}（原属房间：${roomNameOf(f.x, f.y)}，位置 ${Math.round(f.x)},${Math.round(f.y)}，尺寸 ${f.w}×${f.d}×${f.h} mm，角度 ${f.rot}°/${dirLabel(f.rot)}）`
      : `- [ID:${id}]`;
  });
  const contextLines = plan.furniture
    .filter((f) => !repairSet.has(f.id))
    .slice(0, 14)
    .map(
      (f) =>
        `- ${f.name}（${f.type}，位置 ${Math.round(f.x)},${Math.round(f.y)}，尺寸 ${f.w}×${f.d} mm，${dirLabel(f.rot)}）`,
    );
  const issueLines = issues.slice(0, MAX_REPAIR_ISSUES).map((iss: any) => {
    const ids = (iss.objectIds || [])
      .filter((id: string) => plan.furniture.some((f) => f.id === id))
      .join(", ");
    return `- [${iss.code || "ISSUE"}] ${iss.message}${ids ? `（涉及家具 ID: ${ids}）` : ""}`;
  });
  return `请作为室内空间深度重排与冲突修复专家，严格按室内设计功能分区常识消除以下冲突（不仅要不重叠，更要摆回符合生活动线与功能关系的合理位置）：
已授权可移动目标家具清单：
${targetLines.join("\n")}

房间内其他参考家具（请勿移动，用于判断客厅/餐厅/卧室等功能区与朝向）：
${contextLines.length ? contextLines.join("\n") : "（无其他参考家具）"}

待消除冲突：
${issueLines.join("\n")}

硬约束与室内设计原则：
1. 只能移动、旋转或加装墙锚于上述已授权目标家具 ID，不得修改参考家具、墙体或门窗；
2. 严格遵守“原属房间与功能分区锁定”：严禁把任何家具跨房塞到不相关的房间（例如严禁把餐椅放进卧室床边或卫生间）；沙发应面向茶几/电视柜（间距 450–650 mm）；餐桌与餐椅必须保持成组围合，不可把餐桌单独移走留下孤立餐椅；当餐椅数量超出餐桌可围合位时，多余餐椅须整齐靠放在本餐厅墙边；衣柜/书柜/高柜/床须背贴实墙并避开门窗；
3. 本次待消除冲突必须全部归零，且不能产生新的碰撞、跨房漂移、桌椅脱节、阻挡门洞或阻挡柜门开启问题。`;
}
async function repairScene(roomId?: string) {
  if (!project || busy || repairing) return;
  const target = project;
  const checks = await api(`/projects/${target.id}/checks`);
  const region = roomId ? roomRegion(target.plan, roomId) : undefined;
  const room = roomId
    ? target.plan.rooms.find((r) => r.id === roomId)
    : undefined;
  const roomFurniture = furnitureInRegion(target.plan, region);
  const allIssues = roomId
    ? issuesInRoom(target.plan, room!, checks.issues || [])
    : checks.issues || [];
  const issues = allIssues.filter(isFixableError);
  const structural = allIssues.filter(
    (issue: any) =>
      issue.level === "error" && issue.fixableByFurniture === false,
  );
  if (!issues.length) {
    message(
      structural.length
        ? "该范围内的结构问题无法靠移动家具修复，请使用结构编辑调整墙体或门窗。"
        : room
          ? `「${displayRoomName(room)}」没有需要修复的家具问题`
          : "当前场景没有需要修复的家具问题",
    );
    return;
  }
  const total = issues.length;
  if (!roomId && total > 12) {
    await openRepairScope();
    return;
  }
  const baseRepairIds: string[] = [
    ...new Set<string>(
      issues
        .slice(0, 12)
        .flatMap((i: any): string[] =>
          (i.objectIds || []).filter(
            (id: unknown): id is string => typeof id === "string",
          ),
        )
        .filter((id: string) => target.plan.furniture.some((f) => f.id === id))
        .filter((id: string) => !roomId || roomFurniture.has(id)),
    ),
  ];
  const expandedRepairIds = [...baseRepairIds];
  const expandedSet = new Set(expandedRepairIds);
  for (const id of baseRepairIds) {
    const tbl = target.plan.furniture.find((f) => f.id === id);
    if (!tbl || !/diningtable|roundtable|餐桌/i.test(`${tbl.key} ${tbl.type} ${tbl.name}`)) continue;
    const nearbyChairs = target.plan.furniture
      .filter(
        (o) =>
          !expandedSet.has(o.id) &&
          (!roomId || roomFurniture.has(o.id)) &&
          /chair|餐椅/i.test(`${o.key} ${o.type} ${o.name}`) &&
          !/officechair|deskchair|armchair|办公椅|休闲椅/i.test(`${o.key} ${o.type} ${o.name}`) &&
          Math.hypot(o.x - tbl.x, o.y - tbl.y) <= Math.max(tbl.w, tbl.d) * 0.75 + 850,
      )
      .sort((a, b) => Math.hypot(a.x - tbl.x, a.y - tbl.y) - Math.hypot(b.x - tbl.x, b.y - tbl.y));
    for (const ch of nearbyChairs) {
      if (expandedRepairIds.length >= 16) break;
      expandedSet.add(ch.id);
      expandedRepairIds.push(ch.id);
    }
  }
  const repairIds = expandedRepairIds.slice(0, 16);
  if (!repairIds.length) {
    message("当前问题没有可授权的家具目标，请在画布中选中家具后再试。");
    return;
  }
  const targetNames = repairIds.map((id) => {
    const item = target.plan.furniture.find((f) => f.id === id);
    return item?.name || item?.type || id;
  });
  const choice = await confirmRepair(
    room ? displayRoomName(room) : undefined,
    total,
    targetNames,
    structural.length,
  );
  if (!choice) return;

  repairing = true;
  try {
    if (choice === "auto") {
      busy = true;
      document.body.classList.add("saving");
      saved("正在精准求解无冲突位姿…");
      try {
        const res = await post<any>(`/projects/${target.id}/auto-repair`, {
          operationId: newId(),
          baseRevision: target.revision,
          ...(roomId ? { roomId } : {}),
          preferredMoveIds:
            selection?.collection === "furniture" ? [selection.id] : [],
          includeSafety: Boolean(target.plan.source?.safetyProfile?.enabled),
        });
        if (res.project) {
          await display(res.project);
          safetyTwinPlugin?.onProjectChanged();
          (window as any).__actiscapeTwinStageDock?.onProjectChanged?.();
          window.dispatchEvent(new CustomEvent("actiscape:scene-repaired", { detail: { project: res.project } }));
  if (project) multiFloor3d.syncFromPlan(project.plan);
        }
        message(
          res.applied
            ? `已自动修复：${res.summary}（可点上方「撤销」还原）`
            : `提示：${res.summary}`,
        );
        if (!res.applied || res.fixableAfter > 0) {
          saved(
            res.applied
              ? `已修复 ${res.fixableBefore - res.fixableAfter}/${res.fixableBefore} 项`
              : "未找到无冲突位姿",
            res.fixableAfter > 0,
          );
        }
      } finally {
        busy = false;
        document.body.classList.remove("saving");
      }
      return;
    }

    const brief = buildStructuredRepairBrief(target.plan, issues, repairIds);
    const started = await chat.requestRepair(
      brief,
      repairIds,
      roomId ? [roomId] : [],
    );
    if (started)
      message("AI 深度修复任务已提交，正在实时流式求解…");
  } catch (error) {
    fail(error);
  } finally {
    repairing = false;
  }
}
function focusRoom(room: any) {
  if (planView.centerOn) planView.centerOn(room.x, room.y);
  if (three.focusRoom) three.focusRoom(room);
}
function syncPanel() {
  document
    .querySelectorAll<HTMLButtonElement>("[data-panel]")
    .forEach((b) => b.classList.toggle("active", b.dataset.panel === panel));
  const isTwin = panel === "twin";
  const insp = document.getElementById("inspector-body");
  const twin = document.getElementById("twin-panel-host");
  if (insp) insp.hidden = isTwin;
  if (twin) twin.hidden = !isTwin;
}
function updateEmptyState() {
  const blank =
    !project ||
    (collections.every((k) => project!.plan[k].length === 0) &&
      !project.roomLabelArchive.length);
  $("#empty-state").classList.toggle("is-hidden", !blank);
  document.body.classList.toggle("is-empty-stage", blank);
}
function renderSpaceNav() {
  const nav = $("#space-nav");
  if (!project) return;
  const rooms = project.plan.rooms || [];
  nav.hidden = rooms.length < 2;
  nav.innerHTML = rooms
    .slice(0, 7)
    .map(
      (r) =>
        `<button data-space="${esc(r.id)}">${esc(displayRoomName(r))}</button>`,
    )
    .join("");
  nav.querySelectorAll<HTMLButtonElement>("[data-space]").forEach((b) => {
    b.onclick = () => {
      const room = rooms.find((r) => r.id === b.dataset.space);
      if (room) focusRoom(room);
    };
  });
}
async function display(next: Project, frame = false) {
  project = next;
  localStorage.setItem("actiscape-project", next.id);
  const projectLabel = displayProjectName(next.plan.name);
  $("#project-name").setAttribute("value", projectLabel);
  $<HTMLInputElement>("#project-name").value = projectLabel;
  const lv2FurnCount = (((next.plan.source as any)?.multiFloor?.levels || []).find((l: any) => l.level === 2)?.plan?.furniture?.length || 0);
  const totalFurnCount = next.plan.furniture.length + lv2FurnCount;
  $("#revision").textContent =
    `版本 ${next.revision} ｜ ${totalFurnCount} 件家具`;
  $("#stage-room-label").textContent = projectLabel;
  $("#open-all").textContent =
    allDoorCabinetCommands(next.plan, "toggle").mode === "close"
      ? "复位门柜"
      : "一键全开检验";
  const openables = next.plan.furniture.filter(
    (f) => isOpenableFurniture(f) || isTogglableFurniture(f),
  );
  $("#openable-jump").innerHTML =
    `<option value="">可开启家具…</option>` +
    openables
      .map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
      .join("");
  $("#openable-jump").hidden = openables.length === 0;
  const undoBtn = $<HTMLButtonElement>("#undo");
  const redoBtn = $<HTMLButtonElement>("#redo");
  undoBtn.disabled = next.history.undo === 0;
  redoBtn.disabled = next.history.redo === 0;
  undoBtn.title =
    next.history.undo > 0
      ? `撤销上一步 (Ctrl+Z)，可回退 ${next.history.undo} 步`
      : "当前没有可撤销的修改";
  redoBtn.title =
    next.history.redo > 0
      ? `重做下一步 (Ctrl+Y / Ctrl+Shift+Z)，可前进 ${next.history.redo} 步`
      : "当前已是最新一步，没有可重做的修改";
  redoBtn.classList.toggle("has-redo", next.history.redo > 0);
  if (
    selection &&
    !next.plan[selection.collection].some((o) => o.id === selection!.id)
  )
    selection = undefined;
  planView.selection = selection;
  const base = { projectId: next.id, revision: next.revision };
  planView.load(next.plan, base);
  planView.setSourceImage(next.plan.source);
  $("#source-image").hidden = next.plan.source?.kind !== "floorplan";
  if (frame) planView.frame();
  await three.rebuild(next.plan, base);
  if (frame) three.frame();
  three.highlight(
    selection?.collection === "furniture" ? selection.id : undefined,
  );
  updateSelectionActions();
  chat.mount($("#agent-host"), next.id, next.plan?.name || "");
  renderSpaceNav();
  updateEmptyState();
  syncPanel();
  const announceChecks = pendingCheckAnnounce;
  pendingCheckAnnounce = false;
  await inspector();
  await assetLibrary();
  const isPublicReadonly = Boolean((next as any).isPublic && workspaceId());
  if (!lastFailure) saved(isPublicReadonly ? "" : "已保存");
  void refreshLiveChecks(next, announceChecks);
  (window as any).__actiscapeSyncSmartHomeHub?.(next);
}
async function assetLibrary() {
  let host = document.querySelector("#asset-library");
  if (!host) {
    host = document.createElement("div");
    host.id = "asset-library";
    $(".library").append(host);
  }
  const rawAssets: AssetRecord[] = await api("/assets");
  const isLabProj = /实验|实训|具身|高校|科研/.test(project?.plan?.name || "");
  const friendlyAssetName = (rawName: string) =>
    String(rawName || "")
      .replace(/^blue-armchair-five-view\.glb$/i, "宝蓝丝绒休闲单椅（五视图重建）")
      .replace(/\.glb$/i, "");
  const assets = rawAssets.filter((a) => {
    const nm = String(a.name || "");
    if (/幂等|恢复后GPU|尺度归一|复验|微信图片|资产验收|forge:|test|qa/i.test(nm)) return false;
    if (!isLabProj && /锥形瓶|烧杯|试剂|显微镜/.test(nm)) return false;
    return true;
  });
  host.innerHTML = assets.length
    ? `<details open><summary>已上传模型 <small>${assets.length}</small></summary><div class="catalog-items">${assets.map((a) => `<button data-asset="${esc(a.id)}">${esc(friendlyAssetName(a.name))}<small>${Math.round(a.w)} × ${Math.round(a.d)}</small></button>`).join("")}</div></details>`
    : "";
  host.querySelectorAll<HTMLButtonElement>("[data-asset]").forEach(
    (b) =>
      (b.onclick = async () => {
        const a = assets.find((a) => a.id === b.dataset.asset)!;
        if (!project) return;
        const room = project.plan.rooms[0],
          id = newId();
        await commands(
          [
            {
              type: "add",
              collection: "furniture",
              object: {
                id,
                key: `model:${a.id}`,
                type: "model",
                modelId: a.id,
                name: a.name,
                x: room?.x || 0,
                y: room?.y || 0,
                z: 0,
                rot: 0,
                w: a.w,
                d: a.d,
                h: a.h,
                color: "#ffffff",
              },
            },
          ],
          "放置已上传模型",
        );
        setSelection({ collection: "furniture", id });
      }),
  );
}
async function refresh() {
  if (!project) return;
  const seq = ++loadSequence,
    id = project.id,
    next = await api<Project>(`/projects/${id}`);
  if (seq === loadSequence && id === project?.id) await display(next);
}
function closeEventsCleanly() {
  if (!events) return;
  events.onerror = null;
  events.onopen = null;
  events.close();
  events = undefined;
}
window.addEventListener("beforeunload", closeEventsCleanly);
let safetyTwinPlugin: ReturnType<typeof initSafetyTwinPlugin> | undefined;
async function open(next: Project) {
  const remyBarOnOpen = document.getElementById("remy-stage-bar");
  if (remyBarOnOpen && (next?.plan?.source as any)?.kind !== "remy-3dgs") remyBarOnOpen.hidden = true;
  closeEventsCleanly();
  pendingRevision = -1;
  lastFailure = false;
  await display(next, true);
  const cleanTitle = displayProjectName(next.plan.name || "三维空间方案");
  document.title = `演境 ActiScape — ${cleanTitle}`;
  document.body.classList.remove("is-landing-hero");
  if (next.plan.rooms.length > 0 || next.plan.furniture.length > 0) {
    $("#empty-state").classList.add("is-hidden");
    $("#workbench").classList.remove("left-collapsed");
  }
  chat.clearEditScopeLock();
  safetyTwinPlugin?.onProjectChanged();
  if (project) multiFloor3d.syncFromPlan(project.plan);
  const url = new URL(location.href);
  url.searchParams.set("project", next.id);
  window.history.replaceState(null, "", url);
  const sseParams = new URLSearchParams();
  if (toolToken()) sseParams.set("token", toolToken());
  if (workspaceId()) sseParams.set("workspace", workspaceId());
  const sseQs = sseParams.toString();
  const es = new EventSource(`/api/projects/${next.id}/events${sseQs ? `?${sseQs}` : ""}`);
  events = es;
  es.addEventListener("revision", (e) => {
    if (events !== es) return;
    const rev = JSON.parse((e as MessageEvent).data).revision;
    pendingRevision = Math.max(pendingRevision, rev);
    if (!busy && project && rev > project.revision) void refresh().catch(fail);
  });
  es.onerror = () => {
    if (events !== es || es.readyState === EventSource.CLOSED) return;
    /* calm SSE auto-reconnect without alarming save badge flicker */
  };
  es.onopen = () => {
    if (events !== es) return;
    const isPub = Boolean((project as any)?.isPublic && workspaceId());
    if (!isPub) saved("已保存");
    if (!busy && pendingRevision > (project?.revision ?? -1)) void refresh().catch(fail);
  };
  const isPublicReadonly = Boolean((next as any).isPublic && workspaceId());
  if (isPublicReadonly) {
    saved("");
    renderPublicReadonlyBar(next);
    message("当前为公共演示空间，可直接漫游与开关门柜；开始编辑或对话将自动为您派生专属副本。");
  } else {
    document.querySelector("#public-readonly-bar")?.remove();
    const pill = document.querySelector<HTMLButtonElement>("#readonly-pill");
    if (pill) pill.hidden = true;
    const saveBtn = document.querySelector<HTMLButtonElement>("#save-project");
    if (saveBtn) {
      saveBtn.textContent = "保存";
      delete saveBtn.dataset.forkMode;
    }
    message("项目已打开。选择家具开始编辑。");
  }
}
function fail(error: unknown) {
  const e = error as Error;
  lastFailure = true;
  saved("操作未完成", true);
  message(e.message || String(error));
  console.error(error);
}
function isInteractivePreviewCommands(items?: Command[]): boolean {
  if (!items?.length) return false;
  return items.every((cmd: any) => {
    if (cmd?.type !== "update" || !cmd.patch || typeof cmd.patch !== "object") {
      return false;
    }
    const keys = Object.keys(cmd.patch);
    if (!keys.length) return false;
    if (cmd.collection === "openings") {
      return keys.every((k) => k === "open");
    }
    if (cmd.collection === "furniture") {
      if (!keys.every((k) => k === "opt")) return false;
      const opt = cmd.patch.opt;
      if (!opt || typeof opt !== "object") return false;
      // Only permit interactive toggle state changes (open / on) while preserving all other opt keys unchanged.
      const existing = project?.plan.furniture.find((f) => f.id === cmd.id)?.opt || {};
      const allKeys = new Set([...Object.keys(existing), ...Object.keys(opt)]);
      for (const k of allKeys) {
        if (k === "open" || k === "on") continue;
        if (JSON.stringify((existing as any)[k]) !== JSON.stringify((opt as any)[k])) {
          return false;
        }
      }
      return "open" in opt || "on" in opt;
    }
    return false;
  });
}

async function ensureEditableProject(reason = "编辑"): Promise<Project | undefined> {
  if (!project) return undefined;
  const isPublicReadonly = Boolean((project as any).isPublic && workspaceId());
  if (!isPublicReadonly) return project;
  saved("正在自动派生专属副本…");
  const forked = await post<Project>(`/projects/${project.id}/fork`, {});
  await open(forked);
  message(`已自动为您派生专属可编辑副本并继续${reason}（仅当前浏览器可见）。`);
  return forked;
}

async function mutate(
  kind: "commands" | "undo" | "redo",
  items?: Command[],
  summary?: string,
  base?: EditBase,
) {
  if (!project || busy) return;
  if (base && base.projectId !== project.id) {
    await refresh().catch(fail);
    fail(new Error("项目已切换，请重新开始编辑"));
    return;
  }
  const isPublicReadonly = Boolean((project as any).isPublic && workspaceId());
  // Allow visitors to freely open/close doors, cabinets, lamps, TVs & curtains locally on public showcases without hitting 403.
  if (isPublicReadonly && kind === "commands" && isInteractivePreviewCommands(items)) {
    busy = true;
    lastFailure = false;
    try {
      const after = applyCommands(
        { plan: clone(project.plan), roomLabelArchive: [] },
        items!,
      );
      const previewProject: Project = {
        ...project,
        plan: after.plan,
      };
      project = previewProject;
      const nextBase = { projectId: previewProject.id, revision: previewProject.revision };
      $("#open-all").textContent =
        allDoorCabinetCommands(previewProject.plan, "toggle").mode === "close"
          ? "复位门柜"
          : "一键全开检验";
      planView.load(previewProject.plan, nextBase);
      await three.rebuild(previewProject.plan, nextBase);
      updateSelectionActions();
      saved("");
      if (summary) message(`${summary}（演示预览模式）`);
    } catch (error) {
      fail(error);
    } finally {
      busy = false;
    }
    return;
  }
  // Seamless Auto-Fork: any real edit on a public showcase automatically forks a private editable copy first!
  if (isPublicReadonly) {
    if (kind !== "commands") {
      message("公共只读演示暂不可撤销或重做，开始任意编辑时将自动为您派生专属副本。");
      return;
    }
    try {
      const forked = await ensureEditableProject(summary || "编辑");
      if (!forked) return;
      base = { projectId: forked.id, revision: forked.revision };
    } catch (error) {
      fail(error);
      return;
    }
  }
  if (kind === "undo" && project.history.undo === 0) {
    message("已回到最初一步，没有可撤销的记录");
    return;
  }
  if (kind === "redo" && project.history.redo === 0) {
    message("当前已是最新一步，没有可重做的记录");
    return;
  }
  busy = true;
  lastFailure = false;
  pendingCheckAnnounce = kind === "commands";
  document.body.classList.add("saving");
  saved(
    kind === "undo" ? "正在撤销…" : kind === "redo" ? "正在重做…" : "正在保存…",
  );
  try {
    const id = project.id,
      request = {
        operationId: newId(),
        baseRevision: base?.revision ?? project.revision,
        ...(items ? { commands: items } : {}),
        ...(summary ? { summary } : {}),
      };
    const result = await post<{ project?: Project }>(
      `/projects/${id}/${kind}`,
      request,
    );
    // The mutation response already contains the authoritative project. Using
    // it avoids a second GET round-trip and removes the visible undo/redo lag.
    if (result.project) await display(result.project);
    else await refresh();
    message(summary || `${kind === "undo" ? "撤销" : "重做"}完成`);
  } catch (error) {
    pendingCheckAnnounce = false;
    try {
      await refresh();
    } catch {}
    fail(error);
  } finally {
    busy = false;
    document.body.classList.remove("saving");
    if (project && pendingRevision > project.revision)
      await refresh().catch(fail);
  }
}
let _v16ManualEditSeq = 0;
async function commands(items: Command[], summary: string, base?: EditBase) {
  await mutate("commands", items, summary, base);
  _v16ManualEditSeq += 1;
}
function setView(mode: string, shouldFrame = true) {
  if (mode === "3d" && document.body.classList.contains("structure-open")) {
    document.body.classList.remove("structure-open");
    const openStructEl = document.querySelector("#open-structure");
    if (openStructEl) openStructEl.textContent = "结构编辑（2D 建墙）";
    document.querySelector("#quick-structure-btn")?.classList.remove("active");
    planView.setTool("select");
    document
      .querySelectorAll<HTMLButtonElement>("[data-tool]")
      .forEach((t) => t.classList.toggle("active", t.dataset.tool === "select"));
    message("已切换至 3D 空间视图");
  }
  $("#viewport").dataset.mode = mode;
  document
    .querySelectorAll<HTMLButtonElement>("[data-view]")
    .forEach((b) => b.classList.toggle("active", b.dataset.view === mode));
  if (mode === "split" && window.innerWidth <= 1560) {
    $("#workbench").classList.add("right-collapsed");
    $("#toggle-right-rail")?.classList.add("active");
    if (window.innerWidth <= 1460) {
      $("#workbench").classList.add("left-collapsed");
      $("#toggle-left-rail")?.classList.add("active");
    }
  }
  const syncViewportCanvases = (doFrame: boolean) => {
    planView.resize();
    if (doFrame || mode === "split") planView.frame();
    three.resize();
    if (doFrame || mode === "split") three.frame();
    three.invalidate();
  };
  requestAnimationFrame(() => syncViewportCanvases(shouldFrame));
  setTimeout(() => syncViewportCanvases(false), 180);
}
let catalogFilter = "all";
const CATALOG_FILTERS: Array<{ id: string; label: string; groupMatch?: RegExp }> = [
  { id: "all", label: "全部" },
  { id: "hero", label: "★ 3D精模" },
  { id: "esports", label: "电竞·影音", groupMatch: /电竞/ },
  { id: "gym", label: "健身·运动", groupMatch: /健身/ },
  { id: "pet", label: "宠物·母婴", groupMatch: /宠物|母婴/ },
  { id: "laundry", label: "阳台·家务", groupMatch: /阳台|家务/ },
  { id: "living", label: "客餐厅", groupMatch: /客餐厅/ },
  { id: "bedroom", label: "卧室", groupMatch: /卧室/ },
];

function renderCatalogFilters() {
  const host = document.querySelector<HTMLElement>("#catalog-filters");
  if (!host) return;
  host.innerHTML = CATALOG_FILTERS.map(
    (f) => `<button type="button" class="catalog-chip ${catalogFilter === f.id ? "active" : ""}" data-cfilter="${f.id}">${esc(f.label)}</button>`,
  ).join("");
  host.querySelectorAll<HTMLButtonElement>("[data-cfilter]").forEach((btn) => {
    btn.onclick = () => {
      catalogFilter = btn.dataset.cfilter || "all";
      renderCatalog($<HTMLInputElement>("#catalog-search").value);
    };
  });
}

function renderCatalog(query = "") {
  renderCatalogFilters();
  const q = query.trim().toLowerCase();
  const activeFilter = CATALOG_FILTERS.find((f) => f.id === catalogFilter);
  $("#catalog-count").textContent = String(Object.keys(catalog).length);
  let visibleCount = 0;
  $("#catalog").innerHTML = catalogGroups
    .map((group: any, gIdx: number) => {
      if (activeFilter?.groupMatch && !activeFilter.groupMatch.test(String(group.group || ""))) {
        return "";
      }
      const items = group.items.filter((f: any) => {
        if (catalogFilter === "hero" && !hasHeroAsset(f.key)) return false;
        return !q || `${f.name} ${f.key} ${group.group}`.toLowerCase().includes(q);
      });
      if (!items.length) return "";
      visibleCount += items.length;
      const shouldOpen = Boolean(q) || catalogFilter !== "all" || gIdx < 2;
      const cards = items
        .map((f: any) => {
          const thumb = heroPreviewUrlFor(f.key);
          const isHero = Boolean(thumb);
          const visual = isHero
            ? `<div class="catalog-thumb-wrap"><img class="catalog-thumb" src="${esc(thumb!)}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><i class="catalog-swatch-fb" style="display:none;background:${esc(f.color)}"></i><em class="hero-badge">3D精模</em></div>`
            : `<i style="background:${esc(f.color)}"></i>`;
          return `<button class="${isHero ? "is-hero-card" : ""}" data-key="${esc(f.key)}" title="${esc(f.name)} · ${esc(f.w)} × ${esc(f.d)} × ${esc(f.h)} mm">${visual}<span>${esc(f.name)}</span></button>`;
        })
        .join("");
      return `<details ${shouldOpen ? "open" : ""}><summary>${esc(group.group)} <small>${items.length}</small></summary><div class="catalog-items">${cards}</div></details>`;
    })
    .join("") || `<p class="muted" style="padding:14px 4px;font-size:12px;">没有找到匹配家具，可直接让左侧 AI 实时 3D 锻造！</p>`;
  $("#catalog")
    .querySelectorAll<HTMLButtonElement>("[data-key]")
    .forEach(
      (button) =>
        (button.onclick = async () => {
          if (!project) return;
          const room = project.plan.rooms[0],
            f = createFurniture(
              button.dataset.key!,
              room?.x || 2500,
              room?.y || 2500,
            );
          await commands(
            [{ type: "add", collection: "furniture", object: f }],
            "添加 " + f.name,
          );
          setSelection({ collection: "furniture", id: f.id });
        }),
    );
}
async function upload(file: Blob, name = "model.glb"): Promise<AssetRecord> {
  const form = new FormData();
  form.append("file", file, name);
  return api("/assets", { method: "POST", body: form });
}
interface AssetGeneration {
  job: {
    id: string;
    status: "queued" | "running" | "succeeded" | "failed";
    provider: "real-cache" | "remote-gpu" | "demo";
    name: string;
    assetId?: string;
    cached?: boolean;
    fallback?: boolean;
    remoteError?: string;
    error?: string;
  };
  asset?: AssetRecord;
  cached?: boolean;
  pollUrl?: string;
}

async function importPhotoAsset(file: File) {
  const target = project;
  if (!target) return;
  const dialog = $<HTMLDialogElement>("#dialog"),
    body = $("#dialog-body");
  if (dialog.open) dialog.close();
  body.innerHTML = `<h2>照片转 3D</h2><p>${esc(file.name)}</p><p id="photo-progress" class="muted">正在提交照片…</p>`;
  dialog.showModal();
  saved("正在生成 3D 资产…");
  try {
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("name", file.name.replace(/\.[^.]+$/, "") || "照片物品");
    let result = await api<AssetGeneration>("/assets/generate-from-image", {
      method: "POST",
      body: form,
    });
    if (result.job.status !== "succeeded" && result.job.id)
      result = await waitPhotoJob(result.job.id);
    if (!result.asset) throw new Error("资产服务没有返回可用模型");
    showPhotoPreview(result.asset, result.job, target, file);
  } catch (error) {
    body.innerHTML = `<h2>照片转 3D 未完成</h2><p class="muted">${esc((error as Error).message)}</p><p class="muted">可继续手工编辑；没有写入正式场景。</p>`;
    saved("资产生成未完成", true);
  }
}

async function waitPhotoJob(jobId: string): Promise<AssetGeneration> {
  for (let attempt = 0; attempt < 150; attempt++) {
    const result = await api<AssetGeneration>(`/assets/jobs/${jobId}`);
    const progress = document.querySelector("#photo-progress");
    if (progress)
      progress.textContent =
        result.job.status === "queued"
          ? "已排队，等待 GPU…"
          : result.job.status === "running"
            ? "GPU 正在生成模型…"
            : "正在接收模型…";
    if (result.job.status === "succeeded") return result;
    if (result.job.status === "failed")
      throw new Error(result.job.error || "远端 GPU 生成失败");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("资产任务等待超时，请稍后在资产库查看");
}

function rotatedHostDims(host: any) {
  const rot = Math.abs(Math.round(Number(host.rot) || 0)) % 180;
  return rot === 90 ? { w: host.d, d: host.w } : { w: host.w, d: host.d };
}

function surfaceSpot(host: any, asset: AssetRecord, plan: Plan) {
  const dims = rotatedHostDims(host),
    halfW = asset.w / 2,
    halfD = asset.d / 2,
    x0 = host.x - dims.w / 2 + 20,
    x1 = host.x + dims.w / 2 - 20,
    y0 = host.y - dims.d / 2 + 20,
    y1 = host.y + dims.d / 2 - 20,
    siblings = plan.furniture.filter((f) => f.parentObjectId === host.id),
    offsets = [
      [0, 0],
      [0.28, 0],
      [-0.28, 0],
      [0, 0.25],
      [0, -0.25],
      [0.32, 0.22],
      [-0.32, 0.22],
      [0.32, -0.22],
      [-0.32, -0.22],
      [0.38, 0],
      [-0.38, 0],
    ];
  for (const [ox, oy] of offsets) {
    const x = Math.round(host.x + dims.w * ox),
      y = Math.round(host.y + dims.d * oy),
      item = {
        x0: x - halfW,
        x1: x + halfW,
        y0: y - halfD,
        y1: y + halfD,
      };
    if (item.x0 < x0 || item.x1 > x1 || item.y0 < y0 || item.y1 > y1) continue;
    const overlap = siblings.some((sibling) => {
      const b = rotatedAabb(sibling);
      return (
        Math.min(item.x1, b.x1) - Math.max(item.x0, b.x0) > 20 &&
        Math.min(item.y1, b.y1) - Math.max(item.y0, b.y0) > 20
      );
    });
    if (!overlap) return { x, y };
  }
  return { x: host.x, y: host.y };
}

async function openPhotoAssetHub() {
  const target = project;
  if (!target) {
    message("请先打开或新建一个空间项目");
    return;
  }
  const dialog = $<HTMLDialogElement>("#dialog"),
    body = $("#dialog-body");
  if (dialog.open) dialog.close();
  body.innerHTML = `<style>
      .mv-hub-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 10px 0 16px; }
      @media (max-width: 860px) { .mv-hub-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      @media (max-width: 560px) { .mv-hub-grid { grid-template-columns: 1fr; } }
      .mv-card { border: 1px solid #dfd8ca; border-radius: 12px; background: #faf9f5; overflow: hidden; display: flex; flex-direction: column; transition: border-color 0.16s ease, box-shadow 0.16s ease; }
      .mv-card:hover { border-color: #8c5a3c; box-shadow: 0 10px 24px rgba(24,24,27,0.09); }
      .mv-media { background: #ffffff; padding: 10px; border-bottom: 1px solid #ebe5d9; display: flex; flex-direction: column; gap: 7px; }
      .mv-main-img { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; border-radius: 8px; background: #f8f6f1; display: block; }
      .mv-views { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
      .mv-views img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; border-radius: 6px; border: 1px solid #ebe5d9; background: #ffffff; }
      .mv-info { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
      .mv-badges { display: flex; flex-wrap: wrap; gap: 5px; }
      .mv-badge { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: #f3ece5; color: #6e4730; border: 1px solid #e2d5c6; font-weight: 600; }
      .mv-badge.floor { background: #ecf2ee; color: #3f624d; border-color: #cfe0d4; }
      .mv-card h4 { margin: 0; font-size: 13.5px; color: #18181b; line-height: 1.35; }
      .mv-meta { font-size: 11px; color: #6e6a62; }
      .mv-desc { font-size: 11.5px; color: #57554f; line-height: 1.48; flex: 1; margin: 0; }
    </style>
    <h2>${svgIcon("camera", 17)}多视角实物图转 3D 资产中心</h2>
    <p class="muted">基于 V100 实测部署的 <b>Hunyuan3D-2mv 多视角几何重建 + Multi-Reference PBR 贴图烘焙</b>管线：支持上传本地实物照片重建并校准真实毫米尺寸，或直接点选下方 6 件精选博物馆 / 设计经典多视角实测精模一键入场。</p>
    <div class="photo-hub-upload" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;">
      <button id="hub-upload-photo" class="primary">＋ 上传本地照片重建 3D（Hunyuan3D-2mv）</button>
      <span class="muted">支持 PNG / JPG / WebP，自动 U2Net 去背并标定真实毫米尺度</span>
    </div>
    <h3 class="gallery-heading">${svgIcon("sparkle")}精选多视角实测 3D 软装精品库（6 件）</h3>
    <div id="hub-multiview-grid" class="mv-hub-grid"><p class="muted">正在载入多视角 3D 精品库…</p></div>
    <h3 class="gallery-heading">${svgIcon("cube")}当前服务已标定三维模型库</h3>
    <div id="hub-asset-list" class="photo-hub-list"><p class="muted">正在读取资产库…</p></div>`;
  dialog.style.maxWidth = "960px";
  dialog.style.width = "min(92vw, 960px)";
  dialog.showModal();
  $("#hub-upload-photo").onclick = () => {
    dialog.close();
    $<HTMLInputElement>("#photo-file").click();
  };

  let cachedList: AssetRecord[] = [];
  type CuratedMvItem = {
    slug: string;
    title: string;
    placement: "floor" | "surface";
    styleTag?: string;
    description?: string;
    glbUrl: string;
    frontImageUrl: string;
    viewUrls?: Record<string, string>;
    faces?: number;
    bytes?: number;
    sizeMm?: { w: number; d: number; h: number };
    targetHeightMm?: number;
  };

  const FALLBACK_CURATED_MV: CuratedMvItem[] = [
    {
      slug: "eames-lcw-chair",
      title: "伊姆斯胡桃木胶合板休闲椅",
      placement: "floor",
      styleTag: "现代经典",
      description: "4 视角博物馆实拍多视图重建，贴合现代/法式会客休闲区地面落位。",
      glbUrl: "/hero-assets/multiview/eames-lcw-chair.glb",
      frontImageUrl: "/demo-samples/multiview/eames-lcw-chair/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/eames-lcw-chair/back.jpg",
        left: "/demo-samples/multiview/eames-lcw-chair/left.jpg",
        right: "/demo-samples/multiview/eames-lcw-chair/right.jpg",
      },
      faces: 45000,
      targetHeightMm: 680,
    },
    {
      slug: "ming-roundback-chair",
      title: "明式黄花梨禅意圈椅",
      placement: "floor",
      styleTag: "宋韵新中式",
      description: "克利夫兰艺术博物馆 CC0 正交四视图实测，还原弧形扶手与靠背纹理。",
      glbUrl: "/hero-assets/multiview/ming-roundback-chair.glb",
      frontImageUrl: "/demo-samples/multiview/ming-roundback-chair/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/ming-roundback-chair/back.jpg",
        left: "/demo-samples/multiview/ming-roundback-chair/left.jpg",
        right: "/demo-samples/multiview/ming-roundback-chair/right.jpg",
      },
      faces: 45000,
      targetHeightMm: 854,
    },
    {
      slug: "song-celadon-vase",
      title: "宋韵青瓷牡丹刻花梅瓶",
      placement: "surface",
      styleTag: "东方雅韵",
      description: "4×90° 馆藏青瓷多视角实测，自动匹配茶几 / 餐桌 / 玄关柜台面零碰撞落位。",
      glbUrl: "/hero-assets/multiview/song-celadon-vase.glb",
      frontImageUrl: "/demo-samples/multiview/song-celadon-vase/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/song-celadon-vase/back.jpg",
        left: "/demo-samples/multiview/song-celadon-vase/left.jpg",
        right: "/demo-samples/multiview/song-celadon-vase/right.jpg",
      },
      faces: 40000,
      targetHeightMm: 315,
    },
    {
      slug: "tiffany-peacock-lamp",
      title: "蒂芙尼孔雀彩绘玻璃台灯",
      placement: "surface",
      styleTag: "复古艺术灯饰",
      description: "多视角精细重建彩绘灯罩与铜雕底座，适合床头柜与边几氛围点睛。",
      glbUrl: "/hero-assets/multiview/tiffany-peacock-lamp.glb",
      frontImageUrl: "/demo-samples/multiview/tiffany-peacock-lamp/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/tiffany-peacock-lamp/back.jpg",
        left: "/demo-samples/multiview/tiffany-peacock-lamp/left.jpg",
        right: "/demo-samples/multiview/tiffany-peacock-lamp/right.jpg",
      },
      faces: 45000,
      targetHeightMm: 460,
    },
    {
      slug: "bugatti-tea-table",
      title: "布加迪雕塑实木茶艺边几",
      placement: "floor",
      styleTag: "艺术雕塑家具",
      description: "多层拱门雕花结构正交多视角实测，呈现高精度实木几何细节。",
      glbUrl: "/hero-assets/multiview/bugatti-tea-table.glb",
      frontImageUrl: "/demo-samples/multiview/bugatti-tea-table/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/bugatti-tea-table/back.jpg",
        left: "/demo-samples/multiview/bugatti-tea-table/left.jpg",
        right: "/demo-samples/multiview/bugatti-tea-table/right.jpg",
      },
      faces: 48000,
      targetHeightMm: 715,
    },
    {
      slug: "acoustic-smart-speaker",
      title: "极简声学全屋智能音箱",
      placement: "surface",
      styleTag: "鸿蒙全屋智家",
      description: "织物网面圆柱体多视角对称重建，自动吸附电视柜或书桌台面入场。",
      glbUrl: "/hero-assets/multiview/acoustic-smart-speaker.glb",
      frontImageUrl: "/demo-samples/multiview/acoustic-smart-speaker/front.jpg",
      viewUrls: {
        back: "/demo-samples/multiview/acoustic-smart-speaker/back.jpg",
        left: "/demo-samples/multiview/acoustic-smart-speaker/left.jpg",
        right: "/demo-samples/multiview/acoustic-smart-speaker/right.jpg",
      },
      faces: 36000,
      targetHeightMm: 172,
    },
  ];

  const openCuratedMvAsset = async (item: CuratedMvItem, triggerBtn: HTMLButtonElement) => {
    const prevTxt = triggerBtn.textContent;
    triggerBtn.disabled = true;
    triggerBtn.textContent = "正在载入精模…";
    try {
      let matched = cachedList.find(
        (a) =>
          String(a.name || "").includes(item.slug) ||
          String(a.name || "").includes(item.title),
      );
      if (!matched) {
        const resp = await fetch(item.glbUrl);
        if (!resp.ok) throw new Error(`模型文件暂未就绪（HTTP ${resp.status}）`);
        const blob = await resp.blob();
        const file = new File([blob], `${item.title} (${item.slug}).glb`, { type: "model/gltf-binary" });
        const uploaded = await upload(file, `${item.title}.glb`);
        const targetH = Math.round(item.sizeMm?.h || item.targetHeightMm || uploaded.h || 500);
        matched = (
          await post<{ asset: AssetRecord }>(
            `/assets/${encodeURIComponent(uploaded.id)}/calibrate`,
            { targetHeightMm: targetH },
          )
        ).asset;
        cachedList.unshift(matched);
      }
      showPhotoPreview(
        matched,
        { id: "", status: "succeeded", provider: "real-cache", name: item.title },
        target,
        undefined,
        item.placement,
        item.frontImageUrl,
      );
    } catch (e) {
      fail(e);
    } finally {
      triggerBtn.disabled = false;
      triggerBtn.textContent = prevTxt;
    }
  };

  const renderCuratedGrid = (items: CuratedMvItem[]) => {
    const grid = document.querySelector("#hub-multiview-grid");
    if (!grid) return;
    grid.innerHTML = items
      .map((item) => {
        const hMm = Math.round(item.sizeMm?.h || item.targetHeightMm || 0);
        const dimTxt = item.sizeMm
          ? `${Math.round(item.sizeMm.w)}×${Math.round(item.sizeMm.d)}×${hMm} mm`
          : `校准高度 ${hMm} mm`;
        const faceTxt = item.faces ? `${Math.round(item.faces / 1000)}K 面` : "多视角精模";
        const mbTxt = item.bytes ? ` ｜ ${(item.bytes / (1024 * 1024)).toFixed(2)} MB` : "";
        const sideUrls = [item.viewUrls?.back, item.viewUrls?.left, item.viewUrls?.right].filter(Boolean) as string[];
        return `<article class="mv-card" data-mv-slug="${esc(item.slug)}">
          <div class="mv-media">
            <img class="mv-main-img" src="${esc(item.frontImageUrl)}" alt="${esc(item.title)}" loading="eager" />
            ${
              sideUrls.length
                ? `<div class="mv-views">${sideUrls
                    .map((u, idx) => `<img src="${esc(u)}" alt="${esc(item.title)} 视角 ${idx + 2}" loading="lazy" />`)
                    .join("")}</div>`
                : ""
            }
          </div>
          <div class="mv-info">
            <div class="mv-badges">
              <span class="mv-badge">Hunyuan3D-2mv 4视角</span>
              <span class="mv-badge ${item.placement === "floor" ? "floor" : ""}">${
                item.placement === "floor" ? "地面入场" : "台面落位"
              }</span>
            </div>
            <h4>${esc(item.title)}</h4>
            <div class="mv-meta">${esc(dimTxt)} ｜ ${esc(faceTxt)}${esc(mbTxt)}</div>
            <p class="mv-desc">${esc(item.description || "")}</p>
            <button type="button" class="primary" data-mv-launch="${esc(item.slug)}" style="margin-top:auto;">校准并一键 3D 入场 →</button>
          </div>
        </article>`;
      })
      .join("");
    grid.querySelectorAll<HTMLButtonElement>("[data-mv-launch]").forEach((btn) => {
      btn.onclick = () => {
        const item = items.find((x) => x.slug === btn.dataset.mvLaunch);
        if (item) void openCuratedMvAsset(item, btn);
      };
    });
  };

  try {
    const [raw, mvReg] = await Promise.all([
      api<any>("/assets"),
      fetch("/hero-assets/multiview/curated-multiview-registry.json?v=v23")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    const rawList: AssetRecord[] = Array.isArray(raw) ? raw : raw?.assets || [];
    const list = rawList.filter((a) => !/幂等|恢复后GPU|尺度归一|复验|微信图片|资产验收|forge:|test|qa/i.test(String(a.name || "")));
    cachedList = list.length ? list : rawList;

    const rawMvArr = Array.isArray(mvReg) ? mvReg : Array.isArray(mvReg?.assets) ? mvReg.assets : [];
    const mvItems: CuratedMvItem[] = rawMvArr.length
      ? rawMvArr.map((entry: any) => {
          const fb = FALLBACK_CURATED_MV.find((x) => x.slug === entry.slug);
          const pv = entry.previewViews || entry.viewUrls || {};
          return {
            slug: entry.slug,
            title: entry.title || entry.name || fb?.title || entry.slug,
            placement: (entry.placement || entry.placementType) === "surface" ? "surface" : "floor",
            styleTag: entry.styleTag || fb?.styleTag,
            description: entry.description || fb?.description,
            glbUrl: entry.glbUrl || fb?.glbUrl || `/hero-assets/multiview/${entry.slug}.glb`,
            frontImageUrl: entry.frontImageUrl || pv.front || fb?.frontImageUrl || `/demo-samples/multiview/${entry.slug}/front.jpg`,
            viewUrls: {
              back: pv.back || fb?.viewUrls?.back || "",
              left: pv.left || fb?.viewUrls?.left || "",
              right: pv.right || fb?.viewUrls?.right || "",
            },
            faces: entry.faces || entry.stats?.faces || fb?.faces,
            bytes: entry.bytes || entry.stats?.fileSizeBytes,
            sizeMm: entry.sizeMm || entry.size_mm,
            targetHeightMm: entry.targetHeightMm || entry.size_mm?.h || fb?.targetHeightMm,
          };
        })
      : FALLBACK_CURATED_MV;
    renderCuratedGrid(mvItems);

    const container = $("#hub-asset-list");
    if (!list.length) {
      container.innerHTML = `<p class="muted">暂无额外自定义上传模型，可直接点选上方 6 件多视角实测精品或上传本地照片生成。</p>`;
      return;
    }
    const sorted = [...list].reverse().slice(0, 12);
    container.innerHTML = sorted
      .map((a) => {
        const bytes = (a as any).size ?? (a as any).byteLength ?? 0;
        const kb = bytes ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : "";
        const dims = `${Math.round(a.w)}×${Math.round(a.d)}×${Math.round(a.h)} mm`;
        const cleanNm = String(a.name || a.id)
          .replace(/^blue-armchair-five-view\.glb$/i, "北欧宝蓝丝绒休闲单椅（五视图重建）")
          .replace(/\.glb$/i, "");
        return `<div class="photo-asset-row" data-asset-id="${esc(a.id)}">
          <div class="photo-asset-info">
            <strong>${esc(cleanNm)}</strong>
            <small class="muted">${esc(dims)}${kb ? ` ｜ ${kb}` : ""}</small>
          </div>
          <div class="photo-asset-btns">
            <button type="button" class="primary" data-hub-auto="${esc(a.id)}">一键 AI 入场</button>
            <button type="button" class="subtle" data-hub-config="${esc(a.id)}">校准 / 选台面</button>
          </div>
        </div>`;
      })
      .join("");
    container.querySelectorAll<HTMLButtonElement>("[data-hub-auto]").forEach((btn) => {
      btn.onclick = async () => {
        const asset = sorted.find((a) => a.id === btn.dataset.hubAuto);
        if (!asset) return;
        btn.disabled = true;
        btn.textContent = "入场中…";
        try {
          dialog.close();
          await chat.submitPhotoPlacement(asset, "__auto__");
          message(`已发起「${asset.name}」AI 自动匹配台面与门禁校验入场…`);
        } catch (err) {
          message(`AI 入场未能启动（${(err as Error).message}），已切换至手动校准面板。`);
          showPhotoPreview(asset, { id: "", status: "succeeded", provider: "real-cache", name: asset.name }, target);
        }
      };
    });
    container.querySelectorAll<HTMLButtonElement>("[data-hub-config]").forEach((btn) => {
      btn.onclick = () => {
        const asset = sorted.find((a) => a.id === btn.dataset.hubConfig);
        if (!asset) return;
        showPhotoPreview(asset, { id: "", status: "succeeded", provider: "real-cache", name: asset.name }, target);
      };
    });
  } catch (err) {
    renderCuratedGrid(FALLBACK_CURATED_MV);
    const container = document.querySelector("#hub-asset-list");
    if (container) container.innerHTML = `<p class="muted">读取资产库失败：${esc((err as Error).message)}</p>`;
  }
}

function showPhotoPreview(
  asset: AssetRecord,
  job: AssetGeneration["job"],
  target: Project,
  file?: File,
  defaultPlacement?: "surface" | "floor",
  previewImageUrl?: string,
) {
  const body = $("#dialog-body"),
    dialog = $<HTMLDialogElement>("#dialog"),
    provider =
      job.provider === "real-cache"
        ? "Hunyuan3D-2mv 多视角精模库"
        : job.provider === "remote-gpu"
          ? "Hunyuan3D-2 实时重建"
          : "内置演示模型",
    hosts = target.plan.furniture.filter(isSurfaceHost),
    fitting = hosts.filter((host) => {
      const dims = rotatedHostDims(host);
      return dims.w >= asset.w + 40 && dims.d >= asset.d + 40;
    }),
    preferFloor =
      defaultPlacement === "floor" ||
      (defaultPlacement !== "surface" &&
        (Number(asset.h || 0) >= 600 || /chair|sofa|stool|cabinet|单椅|沙发|桌|柜/i.test(`${job.name || ""} ${asset.name || ""}`))),
    selected = preferFloor
      ? "__floor__"
      : selection?.collection === "furniture" &&
          fitting.some((host) => host.id === selection!.id)
        ? selection!.id
        : "__auto__",
    url = file ? URL.createObjectURL(file) : "",
    previewSrc = url || previewImageUrl || "";
  if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
  const assetBytes = (asset as any).size ?? (asset as any).byteLength ?? 0;
  const mb = assetBytes ? ` ｜ ${(assetBytes / (1024 * 1024)).toFixed(2)} MB` : "";
  body.innerHTML = `<h2>照片 3D 资产校准与一键入场</h2>
    <p class="muted">${esc(job.name || asset.name)} ｜ ${esc(provider)}${mb}${job.fallback ? " ｜ 已使用内置演示模型" : ""}</p>
    <div class="photo-preview">${previewSrc ? `<img src="${esc(previewSrc)}" alt="物品照片预览" style="object-fit:contain;background:#f8f6f1;">` : `<div class="photo-preview-placeholder" style="background:#f5f0e8;border:1px solid #dfd6c7;color:#6e4730;"><span>${svgIcon("cube", 28)}</span><small style="margin-top:6px;color:#57554f;">${preferFloor ? "地面家具" : "桌面摆件"} ｜ ${Math.round(asset.h)}mm</small></div>`}<div>
      <p>当前模型尺寸：<b>${Math.round(asset.w)} × ${Math.round(asset.d)} × ${Math.round(asset.h)} mm</b></p>
      <label>确认真实高度（mm）<input id="photo-height" type="number" min="10" max="5000" step="10" value="${Math.round(asset.h)}"></label>
      <label>放置位置<select id="photo-host">
        <option value="__floor__" ${selected === "__floor__" ? "selected" : ""}>地面空位（推荐大件家具）</option>
        <option value="__auto__" ${selected === "__auto__" ? "selected" : ""}>自动匹配最佳可用台面（推荐小摆件）</option>
        ${fitting
          .map((host) => {
            const dims = rotatedHostDims(host);
            return `<option value="${esc(host.id)}" ${host.id === selected ? "selected" : ""}>${esc(host.name)}（台面 ${Math.round(dims.w)}×${Math.round(dims.d)}，高 ${Math.round(host.h)}）</option>`;
          })
          .join("")}
      </select></label>
      <p class="muted">一键 AI 入场会先按输入高度等比标定，再经防悬空与零碰撞门禁校验后安全写入房间（随时可撤销）。</p>
    </div></div>
    <p id="photo-error" class="muted"></p>
    <div class="photo-preview-actions">
      <button id="place-photo" class="primary">${svgIcon("sparkle")}校准并一键 AI 校验入场（推荐）</button>
      <button id="place-photo-direct" class="subtle">直接落位（离线快速）</button>
    </div>`;

  const calibrateFromInput = async () => {
    const height = Number($<HTMLInputElement>("#photo-height").value);
    if (!Number.isFinite(height) || height < 10 || height > 5000) {
      throw new Error("请输入 10–5000 mm 的真实高度");
    }
    saved("正在校准物理高度…");
    const calibrated = (
      await post<{ asset: AssetRecord }>(
        `/assets/${encodeURIComponent(asset.id)}/calibrate`,
        { targetHeightMm: height },
      )
    ).asset;
    chat.setLastGeneratedAsset(calibrated);
    return calibrated;
  };

  $("#place-photo").onclick = async () => {
    const hostVal = $<HTMLSelectElement>("#photo-host").value;
    const hostObj =
      hostVal && hostVal !== "__auto__" && hostVal !== "__floor__"
        ? target.plan.furniture.find((f) => f.id === hostVal)
        : undefined;
    try {
      const calibrated = await calibrateFromInput();
      dialog.close();
      await chat.submitPhotoPlacement(calibrated, hostVal, hostObj?.name);
      message(
        `已校准「${calibrated.name}」（高 ${Math.round(calibrated.h)} mm），正在通过 AI 台面支撑校验自动入场…`,
      );
    } catch (error) {
      $("#photo-error").textContent = (error as Error).message;
    }
  };

  $("#place-photo-direct").onclick = async () => {
    const hostVal = $<HTMLSelectElement>("#photo-host").value;
    try {
      const calibrated = await calibrateFromInput();
      const host =
          hostVal === "__floor__"
            ? undefined
            : hostVal === "__auto__"
              ? fitting[0]
              : target.plan.furniture.find((f) => f.id === hostVal),
        room = target.plan.rooms[0],
        spot = host
          ? surfaceSpot(host, calibrated, target.plan)
          : { x: room?.x ?? 0, y: room?.y ?? 0 },
        id = newId(),
        object = {
          id,
          key: `model:${calibrated.id}`,
          type: "model",
          modelId: calibrated.id,
          name: calibrated.name,
          x: spot.x,
          y: spot.y,
          z: host ? (host.z || 0) + host.h : 0,
          rot: 0,
          w: calibrated.w,
          d: calibrated.d,
          h: calibrated.h,
          color: "#ffffff",
          placement: host ? "surface" : "floor",
          ...(host ? { parentObjectId: host.id } : {}),
        };
      await commands(
        [{ type: "add", collection: "furniture", object }],
        "照片物品入场",
      );
      dialog.close();
      setSelection({ id, collection: "furniture" });
      message(
        `已把 ${calibrated.name} 放到${host ? host.name + "台面" : "地面"}上，可在属性面板继续调整。`,
      );
    } catch (error) {
      $("#photo-error").textContent = (error as Error).message;
    }
  };
}

async function importDoc(document: any, assetMap: Record<string, string> = {}) {
  try {
    await open(await post("/projects", { document, assetMap }));
    $<HTMLDialogElement>("#dialog").close();
  } catch (error) {
    if (error instanceof ApiError && error.code === "MISSING_ASSETS") {
      const missing: string[] = error.details.missing;
      $("#dialog-body").innerHTML =
        `<h2>补齐模型文件</h2><p>此项目引用了 ${missing.length} 个尚未上传的模型。逐项选择对应 GLB，确认映射后完成导入。</p>${missing.map((id, i) => `<label class="mapping">${esc(id)}<input type="file" accept=".glb" data-missing="${i}"></label>`).join("")}<button id="confirm-mapping" class="primary">上传并确认映射</button><p id="mapping-error"></p>`;
      $<HTMLDialogElement>("#dialog").showModal();
      $("#confirm-mapping").onclick = async () => {
        try {
          for (let i = 0; i < missing.length; i++) {
            const file = $<HTMLInputElement>(`[data-missing="${i}"]`)
              .files?.[0];
            if (!file) throw new Error("每个缺失引用都需要对应 GLB");
            assetMap[missing[i]] = (await upload(file, file.name)).id;
          }
          await importDoc(document, assetMap);
        } catch (e) {
          $("#mapping-error").textContent = (e as Error).message;
        }
      };
    } else fail(error);
  }
}
async function examples(name: string) {
  const doc = await api(`/examples/${name}`);
  if (name === "glb-display") {
    const file = await fetch(`/api/example-asset${toolToken() ? `?token=${encodeURIComponent(toolToken())}` : ""}`).then((r) => r.blob()),
      asset = await upload(file, "textured-vase.glb");
    await importDoc(doc, { "fixture-vase": asset.id });
  } else await importDoc(doc);
}
function renderPublicReadonlyBar(p: Project) {
  document.querySelector("#public-readonly-bar")?.remove();
  const pill = document.querySelector<HTMLButtonElement>("#readonly-pill");
  const saveBtn = document.querySelector<HTMLButtonElement>("#save-project");
  const forkNow = async () => {
    try {
      saved("正在创建个人副本…");
      const forked = await post<Project>(`/projects/${p.id}/fork`, {});
      await open(forked);
      message(`已为你创建专属可编辑副本「${displayProjectName(forked.plan.name)}」，仅当前浏览器可见。`);
    } catch (e) {
      fail(e);
    }
  };
  if (pill) {
    pill.hidden = false;
    pill.innerHTML = `${svgIcon("lock", 12)}样板体验 · 编辑自动存副本`;
    pill.onclick = () => void forkNow();
  }
  if (saveBtn) {
    saveBtn.textContent = "存为副本";
    saveBtn.dataset.forkMode = "1";
  }
}

async function openProjectGallery(welcome = false) {
  try {
    if (!project) {
      $<HTMLInputElement>("#project-name").value = "";
      $("#save-state").textContent = "请选择或新建空间";
    }
    const ws = workspaceId();
    const allProjects = (await api<any[]>("/projects")).filter(
      (p) => !(p.name || "").startsWith("Evaluation only:"),
    );
    const mine = allProjects.filter(
      (p) =>
        !p.isPublic &&
        (p.revision > 0 || p.furnitureCount > 0 || p.roomCount > 0 || p.id === project?.id),
    );
    const pubByName = new Map<string, any>();
    for (const p of allProjects) {
      if (!p.isPublic) continue;
      if (!(p.furnitureCount > 0 || p.roomCount > 0)) continue;
      const name = String(p.name || "").trim();
      if (!name || name === "新户型") continue;
      if (
        /^(Evaluation only:|E2E-|M3-验收|方向二-MCP|AgentArts|资产验收|图5[A-Z]|中期图-|S2-开启净空冲突)/.test(
          name,
        ) ||
        /验证|局部编辑实证|（我的副本）|（编辑前）|（编辑后）/.test(name)
      ) {
        continue;
      }
      const prev = pubByName.get(name);
      if (
        !prev ||
        (p.furnitureCount || 0) > (prev.furnitureCount || 0) ||
        ((p.furnitureCount || 0) === (prev.furnitureCount || 0) &&
          (p.revision || 0) > (prev.revision || 0))
      ) {
        pubByName.set(name, p);
      }
    }
    const isProShowcase = (name: string) =>
      /实验室|研讨|推演|隐患|适老|看护|宴会|教学|医院|展台/.test(name);
    const homeScore = (x: any) => {
      const n = String(x.name || "");
      if (n === "现代电竞房") return 150;
      if (n === "现代家庭健身房") return 145;
      if (n.includes("现代轻奢三室两厅")) return 140;
      if (n.includes("法式奶油两室两厅")) return 135;
      if (n.includes("法式奶油沉浸影音")) return 130;
      if (n.includes("日式原木一室一厅")) return 125;
      if (n.includes("新中式雅致茶室")) return 120;
      if (n.includes("客餐厅基准")) return 115;
      if (n === "现代极简厨房") return 110;
      if (n.includes("全屋样板间")) return 100;
      if (n.includes("电竞房")) return 95;
      if (n.startsWith("AI全屋") || n.startsWith("AI户型图")) return 85;
      if (n.startsWith("演境")) return 75;
      return 50;
    };
    const proScore = (x: any) => {
      const n = String(x.name || "");
      if (n.includes("基础理化与生物教学实验室（混合资产实证）")) return 120;
      if (n.includes("跨学科多媒体研讨与虚拟教学室")) return 115;
      if (n.includes("7度地震")) return 110;
      if (n.includes("独居老人适老")) return 105;
      if (n.includes("欧式古典三桌宴会")) return 100;
      return 60;
    };
    const showcaseThumbFor = (rawName: string): string | null => {
      const n = String(rawName || "");
      if (n.includes("电竞")) return "/showcase-thumbs/esports.jpg";
      if (n.includes("健身")) return "/showcase-thumbs/gym.jpg";
      if (n.includes("现代轻奢") || n.includes("三室两厅")) return "/showcase-thumbs/luxury-home.jpg";
      if (n.includes("法式奶油")) return "/showcase-thumbs/cream-media.jpg";
      if (n.includes("日式原木")) return "/showcase-thumbs/japanese-apt.jpg";
      if (n.includes("新中式")) return "/showcase-thumbs/chinese-tea.jpg";
      if (n.includes("客餐厅") || n.includes("五视角")) return "/showcase-thumbs/luxury-home.jpg";
      if (n.includes("餐厅") || n.includes("欧式古典")) return "/showcase-thumbs/euro-banquet.jpg";
      if (n.includes("厨房")) return "/showcase-thumbs/luxury-home.jpg";
      if (n.includes("全屋")) return "/showcase-thumbs/luxury-home.jpg";
      if (n.includes("基础理化") || n.includes("实验室")) return "/showcase-thumbs/lab-bio.jpg";
      if (n.includes("多媒体研讨") || n.includes("教室")) return "/showcase-thumbs/classroom.jpg";
      if (n.includes("鸿蒙康养")) return "/showcase-thumbs/elderly-suite.jpg";
      if (n.includes("独居老人")) return "/showcase-thumbs/elderly-hazard.jpg";
      if (n.includes("地震")) return "/showcase-thumbs/seismic-hazard.jpg";
      return null;
    };
    const homePub = Array.from(pubByName.values())
      .filter((p) => !isProShowcase(String(p.name || "")))
      .sort((a, b) => homeScore(b) - homeScore(a) || (b.furnitureCount || 0) - (a.furnitureCount || 0));
    const proPub = Array.from(pubByName.values())
      .filter((p) => isProShowcase(String(p.name || "")))
      .sort((a, b) => proScore(b) - proScore(a) || (b.furnitureCount || 0) - (a.furnitureCount || 0));

    const wsNotice = ws
      ? `<p class="workspace-pill">${svgIcon("lock")}独立访客空间（<code>${esc(ws.slice(0, 11))}</code>）：你新建的场景与上传的 3D 资产仅当前浏览器可见，他人无法查看或修改。</p>`
      : `<p class="workspace-pill">${svgIcon("sliders")}管理员全视图模式（workspace=all）：显示所有工作空间项目。</p>`;
    const intro = welcome
      ? `<div class="dialog-kicker">WELCOME TO ACTISCAPE</div><h2>从一个空间开始</h2>${wsNotice}`
      : `<div class="dialog-kicker">YOUR SPACES</div><h2>打开项目</h2>${wsNotice}`;

    const renderCard = (p: any, i: number, isPublicCard: boolean) => {
      const thumb = showcaseThumbFor(p.name);
      const roomTag = p.roomCount ? `${p.roomCount} 室` : "空间";
      const furnTag = p.furnitureCount ? `${p.furnitureCount} 件家具` : "";
      const meta = [roomTag, furnTag].filter(Boolean).join(" · ");
      const coverInner = thumb
        ? `<img class="project-cover-img" src="${thumb}?v=v9" alt="" loading="lazy" onerror="this.remove()" /><span class="project-cover-badge">${esc(meta || displayProjectName(p.name).slice(0, 2))}</span>`
        : `<span>${esc(displayProjectName(p.name).slice(0, 2))}</span><i></i>`;
      return `<button data-project="${esc(p.id)}" data-public="${isPublicCard ? "1" : "0"}" class="project-card">
        <span class="project-cover cover-${i % 4}${thumb ? " has-thumb" : ""}">${coverInner}</span>
        <strong>${esc(displayProjectName(p.name))}</strong>
        <small>${isPublicCard ? "点开自动创建个人副本" : `我的空间 · 版本 ${p.revision}`} · ${new Date(p.updatedAt).toLocaleDateString("zh-CN")}</small>
      </button>`;
    };

    const mineHtml = mine.length
      ? `<h3 class="gallery-heading">我的私有空间（${mine.length}）</h3><div class="project-gallery">${mine.map((p, i) => renderCard(p, i, false)).join("")}</div>`
      : `<h3 class="gallery-heading">我的私有空间</h3><p class="muted">当前还没有私有项目，可新建空白空间或点选下方样板间自动创建个人副本。</p>`;

    const pubTabsHtml =
      homePub.length || proPub.length
        ? `<div class="gallery-tabs-head">
            <div class="gallery-tabs" role="tablist">
              <button type="button" class="gallery-tab active" data-gallery-tab="home" role="tab" aria-selected="true">精选家装样板<em>${homePub.length}</em></button>
              <button type="button" class="gallery-tab" data-gallery-tab="pro" role="tab" aria-selected="false">专业教学与商业空间<em>${proPub.length}</em></button>
            </div>
            <span class="gallery-tabs-hint">只读保护 · 点开即刻生成专属可编辑副本</span>
          </div>
          <div class="project-gallery" data-gallery-panel="home">${homePub.map((p, i) => renderCard(p, i, true)).join("")}</div>
          <div class="project-gallery" data-gallery-panel="pro" hidden>${proPub.map((p, i) => renderCard(p, i + 2, true)).join("")}</div>`
        : "";

    $("#dialog-body").innerHTML =
      `${intro}${mineHtml}${pubTabsHtml}<h3 class="gallery-heading">快捷模板</h3><div class="actions"><button data-example="living-dining">基础客餐厅</button><button data-example="full-home-showcase">全屋样板间</button><button data-example="modeling-gallery">家具展台</button><button data-example="glb-display">GLB 展台</button></div><div class="actions"><button id="gallery-new-project" class="primary">新建空白空间</button></div>`;
    $("#dialog-body")
      .querySelectorAll<HTMLButtonElement>("[data-gallery-tab]")
      .forEach((tabBtn) => {
        tabBtn.onclick = () => {
          const target = tabBtn.dataset.galleryTab;
          $("#dialog-body")
            .querySelectorAll<HTMLButtonElement>("[data-gallery-tab]")
            .forEach((b) => {
              const on = b.dataset.galleryTab === target;
              b.classList.toggle("active", on);
              b.setAttribute("aria-selected", on ? "true" : "false");
            });
          $("#dialog-body")
            .querySelectorAll<HTMLElement>("[data-gallery-panel]")
            .forEach((panelEl) => {
              panelEl.hidden = panelEl.dataset.galleryPanel !== target;
            });
        };
      });

    $("#dialog-body")
      .querySelectorAll<HTMLButtonElement>("[data-project]")
      .forEach(
        (b) =>
          (b.onclick = async () => {
            try {
              const pid = b.dataset.project!;
              const isPub = b.dataset.public === "1";
              if (isPub && workspaceId()) {
                b.disabled = true;
                saved("正在为你创建个人副本…");
                const forked = await post<Project>(`/projects/${pid}/fork`, {});
                setView("3d", false);
                await open(forked);
                $<HTMLDialogElement>("#dialog").close();
                message(`已基于公共演示创建你的专属副本「${displayProjectName(forked.plan.name)}」，可自由编辑！`);
              } else {
                const loaded = await api<Project>(`/projects/${pid}`);
                if (loaded.plan.rooms.length || loaded.plan.furniture.length) setView("3d", false);
    await open(loaded);
                $<HTMLDialogElement>("#dialog").close();
              }
            } catch (e) {
              b.disabled = false;
              fail(e);
            }
          }),
      );
    $("#dialog-body")
      .querySelectorAll<HTMLButtonElement>("[data-example]")
      .forEach(
        (b) =>
          (b.onclick = () => void examples(b.dataset.example!).catch(fail)),
      );
    $("#gallery-new-project").onclick = () => {
      $<HTMLDialogElement>("#dialog").close();
      void newProject().catch(fail);
    };
    $<HTMLDialogElement>("#dialog").showModal();
  } catch (e) {
    fail(e);
  }
}
async function newProject() {
  const next = await post<Project>("/projects", {});
  await open(next);
  panel = "overview";
  syncPanel();
  chat.focus();
  await inspector();
}
$("#open-project").onclick = () => void openProjectGallery(false);
$("#close-dialog").onclick = () => $<HTMLDialogElement>("#dialog").close();
$("#new-project").onclick = () => void newProject().catch(fail);
$("#save-project").onclick = () => {
  if ($("#save-project").dataset.forkMode === "1") {
    void ensureEditableProject("存为副本").catch(fail);
    return;
  }
  lastFailure = false;
  void refresh()
    .then(() => message("场景与撤销历史已保存"))
    .catch(fail);
};
$("#export-project").onclick = () => {
  if (project) window.location.href = `/api/projects/${project.id}/export${toolToken() ? `?token=${encodeURIComponent(toolToken())}` : ""}`;
};
function currentSnapshot(prefer?: "2d" | "3d") {
  if (!project) return undefined;
  const viewMode = $("#viewport").dataset.mode;
  const targetMode = prefer ?? (viewMode === "3d" ? "3d" : "2d");
  if (targetMode === "2d") {
    const full = planView.exportFullCanvas(2200);
    if (!full) return undefined;
    return {
      canvas: full,
      name: displayProjectName(project.plan.name),
      revision: project.revision,
      mode: "2d",
    };
  }
  three.renderSettledNow();
  const source = three.renderer.domElement;
  if (!source) return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f3efe7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0);
  return {
    canvas,
    name: displayProjectName(project.plan.name),
    revision: project.revision,
    mode: "3d",
  };
}
function download(name: string, url: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
}
$("#export-dxf").onclick = () => {
  if (!project) return;
  const dxf = exportPlanToDxf(project.plan);
  const safeName = displayProjectName(project.plan.name).replace(/[\\/:*?"<>|]/g, "-");
  const blob = new Blob([dxf], { type: "application/dxf;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  download(`${safeName}-cad-v${project.revision}.dxf`, url);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  message("已导出标准 AutoCAD 平面图 (.dxf，单位 mm，含墙厚、门窗摆幅、家具轮廓与房间面积)");
};
$("#export-image").onclick = () => {
  const shot = currentSnapshot("2d");
  if (!shot) return;
  download(
    `${shot.name.replace(/[\\/:*?"<>|]/g, "-")}-2d-v${shot.revision}.png`,
    shot.canvas.toDataURL("image/png"),
  );
  message("完整 2D 平面图已导出为高清 PNG");
};
$("#export-image-3d").onclick = () => {
  const shot = currentSnapshot("3d");
  if (!shot) return;
  download(
    `${shot.name.replace(/[\\/:*?"<>|]/g, "-")}-3d-v${shot.revision}.png`,
    shot.canvas.toDataURL("image/png"),
  );
  message("当前 3D 视图已导出为 PNG");
};
async function exportSceneGlbBuffer(): Promise<{ buffer: ArrayBuffer; filename: string; ms: number } | undefined> {
  if (!project) return undefined;
  const started = performance.now();
  const hidden: THREE.Object3D[] = [];
  three.root.traverse((obj) => {
    if ((obj as any).isSprite && obj.visible) {
      obj.visible = false;
      hidden.push(obj);
    }
  });
  try {
    const exporter = new GLTFExporter();
    const raw = await exporter.parseAsync(three.root, { binary: true, onlyVisible: true });
    if (!(raw instanceof ArrayBuffer)) throw new Error("GLB 导出未返回二进制数据");
    const safeName = displayProjectName(project.plan.name).replace(/[\\/:*?"<>|]/g, "-");
    return {
      buffer: raw,
      filename: `${safeName}-scene-v${project.revision}.glb`,
      ms: Math.round(performance.now() - started),
    };
  } finally {
    for (const obj of hidden) obj.visible = true;
  }
}
$("#export-glb").onclick = async () => {
  try {
    message("正在打包导出标准 glTF 2.0（GLB）三维场景…");
    const out = await exportSceneGlbBuffer();
    if (!out) return;
    const blob = new Blob([out.buffer], { type: "model/gltf-binary" });
    const url = URL.createObjectURL(blob);
    download(out.filename, url);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    message(`标准 3D 场景已导出为 GLB（${(out.buffer.byteLength / 1024 / 1024).toFixed(2)} MB，耗时 ${out.ms} ms），可供 VR / Unity 直接加载`);
  } catch (err) {
    fail(err);
  }
};
$("#export-pdf").onclick = () => {
  const shot = currentSnapshot();
  if (!shot) return;
  const win = window.open("", "_blank");
  if (!win) {
    message("浏览器拦截了打印窗口，请允许弹出窗口");
    return;
  }
  const data = shot.canvas.toDataURL("image/png");
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(shot.name)} · 演境</title><style>@page{size:A4;margin:12mm}body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:#1e2724;margin:0}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid #d9d1c4;padding-bottom:8px;margin-bottom:14px}h1{font-size:22px;margin:0}small{color:#81796c}img{display:block;width:100%;height:auto;border:1px solid #d9d1c4;border-radius:6px}p{color:#81796c;font-size:10px;margin-top:10px}</style></head><body><header><div><small>演境 ACTISCAPE · AI DESIGN</small><h1>${esc(shot.name)}</h1></div><small>版本 ${shot.revision} · ${new Date().toLocaleDateString("zh-CN")}</small></header><img src="${data}"><p>由演境 AI Studio 生成 · 当前视图 · ${shot.mode === "3d" ? "三维" : "二维"}</p><script>window.onload=()=>window.print()</script></body></html>`,
  );
  win.document.close();
};
$("#import-project").onclick = () => $<HTMLInputElement>("#json-file").click();
$<HTMLInputElement>("#json-file").onchange = async (e) => {
  try {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) await importDoc(JSON.parse(await file.text()));
  } catch (e) {
    fail(e);
  }
};
$("#upload-model").onclick = () => $<HTMLInputElement>("#glb-file").click();
$("#upload-photo").onclick = () => void openPhotoAssetHub();
$<HTMLInputElement>("#photo-file").onchange = async (e) => {
  const input = e.target as HTMLInputElement,
    file = input.files?.[0];
  input.value = "";
  if (file) await importPhotoAsset(file);
};
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement)?.closest?.("[data-photo-import]"))
    void openPhotoAssetHub();
});
$<HTMLInputElement>("#glb-file").onchange = async (e) => {
  const input = e.target as HTMLInputElement;
  try {
    const file = input.files?.[0];
    if (!file || !project) return;
    await placeDroppedGlb(file);
  } catch (e) {
    fail(e);
  } finally {
    input.value = "";
  }
};
async function placeDroppedGlb(file: File, worldPt?: { x: number; y: number }) {
  const editable = await ensureEditableProject("导入 GLB 模型");
  const target = editable || project;
  if (!target) return;
  saved("正在保存模型…");
  const asset = await upload(file, file.name);
  const room = target.plan.rooms[0];
  const id = newId();
  const px = worldPt ? Math.round(worldPt.x / 50) * 50 : room?.x || 2000;
  const py = worldPt ? Math.round(worldPt.y / 50) * 50 : room?.y || 2000;
  await commands(
    [
      {
        type: "add",
        collection: "furniture",
        object: {
          id,
          key: `model:${asset.id}`,
          type: "model",
          name: file.name.replace(/\.glb$/i, ""),
          modelId: asset.id,
          x: px,
          y: py,
          z: 0,
          rot: 0,
          w: asset.w,
          d: asset.d,
          h: asset.h,
          color: "#ffffff",
        },
      },
    ],
    "拖入 GLB 三维模型",
    { projectId: target.id, revision: target.revision },
  );
  setView("3d", false);
  setSelection({ collection: "furniture", id });
  message(`已将「${file.name}」直接置入三维空间（${asset.w}×${asset.d}×${asset.h} mm）`);
}
const viewportEl = $("#viewport");
viewportEl.addEventListener("dragover", (e) => {
  if (Array.from(e.dataTransfer?.items || []).some((it) => it.kind === "file")) {
    e.preventDefault();
    viewportEl.classList.add("is-dragover");
  }
});
viewportEl.addEventListener("dragleave", () => {
  viewportEl.classList.remove("is-dragover");
});
viewportEl.addEventListener("drop", async (e) => {
  viewportEl.classList.remove("is-dragover");
  const file = Array.from(e.dataTransfer?.files || []).find((f) =>
    /\.glb$/i.test(f.name),
  );
  if (!file) return;
  e.preventDefault();
  try {
    let dropPt: { x: number; y: number } | undefined;
    const hit = three
      .rayAt({ clientX: e.clientX, clientY: e.clientY })
      .ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.z)) {
      dropPt = { x: hit.x * 1000, y: hit.z * 1000 };
    }
    await placeDroppedGlb(file, dropPt);
  } catch (err) {
    fail(err);
  }
});
$("#preset-l-room").onclick = async () => {
  try {
    const editable = project ? await ensureEditableProject("创建 L 型空间") : await post<Project>("/projects", {});
    const target = editable || project;
    if (!target) return;
    if (!project || project.id !== target.id) await open(target);
    const n1 = newId(), n2 = newId(), n3 = newId(), n4 = newId(), n5 = newId(), n6 = newId();
    const w1 = newId(), w2 = newId(), w3 = newId(), w4 = newId(), w5 = newId(), w6 = newId();
    const lPlan: Plan = {
      version: 2,
      name: "L 型转角大横厅（自由编辑草图）",
      height: 2850,
      phase: "design",
      nodes: [
        { id: n1, x: 0, y: 0 },
        { id: n2, x: 7200, y: 0 },
        { id: n3, x: 7200, y: 3600 },
        { id: n4, x: 4200, y: 3600 },
        { id: n5, x: 4200, y: 6200 },
        { id: n6, x: 0, y: 6200 },
      ],
      walls: [
        { id: w1, a: n1, b: n2, t: 220, bearing: true, status: "existing", accent: "walnutSlats" } as any,
        { id: w2, a: n2, b: n3, t: 220, bearing: true, status: "existing" },
        { id: w3, a: n3, b: n4, t: 200, bearing: false, status: "existing" },
        { id: w4, a: n4, b: n5, t: 200, bearing: false, status: "existing" },
        { id: w5, a: n5, b: n6, t: 220, bearing: true, status: "existing" },
        { id: w6, a: n6, b: n1, t: 220, bearing: true, status: "existing" },
      ],
      openings: [
        { id: newId(), wall: w2, type: "window", pos: 1800, width: 2000, sill: 600, head: 2400 },
        { id: newId(), wall: w5, type: "window", pos: 2100, width: 2200, sill: 200, head: 2450 },
        { id: newId(), wall: w6, type: "door", pos: 4900, width: 950, sill: 0, head: 2150, side: 1, hinge: 0 },
      ],
      rooms: [
        { id: newId(), name: "L型客餐书横厅", x: 2600, y: 2400, mat: "oak", wallMat: "latexWarm", skirting: "wood", ceil: { type: "edge", drop: 180, edgeW: 360, cove: true } } as any,
      ],
      furniture: [],
      structs: [],
      beams: [],
      measures: [],
      elec: [],
      voids: [],
      comments: [],
    };
    await importDoc(lPlan);
    setView("split", true);
    message("已生成 34.5 m² 可自由拖拽顶点的 L 型转角横厅（北墙已预置胡桃木格栅背景墙）");
  } catch (err) {
    fail(err);
  }
};
document
  .querySelectorAll<HTMLButtonElement>("#sel-gizmo-modes [data-gizmo]")
  .forEach((btn) => {
    btn.onclick = () => {
      const mode = btn.dataset.gizmo as "translate" | "rotate" | "elevate";
      three.setGizmoMode(mode);
      updateSelectionActions();
      setView("3d", false);
      message(
        mode === "rotate"
          ? "已切换至 360° 水平旋转环手柄"
          : mode === "elevate"
            ? "已切换至 Z 轴垂直离地高度手柄"
            : "已切换至 X/Z 三维平移坐标轴",
      );
    };
  });
document
  .querySelectorAll<HTMLButtonElement>("#sel-wall-accents [data-wall-accent]")
  .forEach((btn) => {
    btn.onclick = async () => {
      if (!selection || selection.collection !== "walls" || !project) return;
      const accent = btn.dataset.wallAccent || "";
      try {
        await commands(
          [
            {
              type: "update",
              collection: "walls",
              id: selection.id,
              patch: { accent: accent || null },
            },
          ],
          accent ? `设置单面背景墙材质 (${btn.textContent})` : "还原单面墙体默认乳胶漆",
        );
        updateSelectionActions();
      } catch (err) {
        fail(err);
      }
    };
  });
$("#project-name").onchange = () =>
  void commands(
    [
      {
        type: "project",
        patch: { name: $<HTMLInputElement>("#project-name").value },
      },
    ],
    "修改项目名称",
  );
$("#catalog-search").oninput = () =>
  renderCatalog($<HTMLInputElement>("#catalog-search").value);
$("#undo").onclick = () => void mutate("undo");
$("#redo").onclick = () => void mutate("redo");
$("#source-image").onclick = () => {
  planView.sourceImageVisible = !planView.sourceImageVisible;
  $("#source-image").textContent = planView.sourceImageVisible
    ? "隐藏原图"
    : "显示原图";
  planView.draw();
};
$("#frame").onclick = () => {
  setTimeout(() => syncCameraPresetBtn(), 0);
  planView.frame();
  three.frame();
};
const syncActiveToolButtons = (toolName: string) => {
  document
    .querySelectorAll<HTMLButtonElement>("[data-tool]")
    .forEach((t) => t.classList.toggle("active", t.dataset.tool === toolName));
};
const toggleStructureBar = () => {
  const open = document.body.classList.toggle("structure-open");
  const openStructEl = document.querySelector("#open-structure");
  if (openStructEl) openStructEl.textContent = open ? "收起建墙工具" : "结构编辑（2D 建墙）";
  document.querySelector("#quick-structure-btn")?.classList.toggle("active", open);
  if (open) {
    $("#workbench").classList.add("right-collapsed");
    $("#toggle-right-rail")?.classList.add("active");
    setView("2d", true);
    planView.setTool("wall");
    message("已切换至 2D 户型建墙画布：点击起点与终点即可绘制墙体，完成后可随时切回 3D");
    syncActiveToolButtons("wall");
    setTimeout(() => {
      planView.resize?.();
      three.resize();
    }, 40);
    message("已开启户型建墙（当前：自由画墙）：在 2D 平面点击起点和终点即可画墙，按住 Shift 正交对齐");
  } else {
    planView.setTool("select");
    syncActiveToolButtons("select");
  }
};
document.querySelector<HTMLButtonElement>("#open-structure")?.addEventListener("click", toggleStructureBar);
document.querySelector<HTMLButtonElement>("#close-structural-tools")?.addEventListener("click", () => {
  if (document.body.classList.contains("structure-open")) toggleStructureBar();
});
$("#quick-structure-btn").onclick = toggleStructureBar;
$("#quick-catalog-btn").onclick = openCatalog;
document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement | null;
  document
    .querySelectorAll<HTMLDetailsElement>("details.export-actions, details.more-actions, details.stage-more")
    .forEach((d) => {
      if (!d.open) return;
      if (!d.contains(target) || target?.closest("button")) d.open = false;
    });
});
$("#open-catalog").onclick = openCatalog;
$("#close-catalog").onclick = closeCatalog;
$("#close-catalog-scrim").onclick = closeCatalog;
$("#mobile-agent").onclick = () => {
  $("#context-panel").classList.remove("open");
  $("#agent-rail").classList.toggle("mobile-open");
};
$("#context-toggle").onclick = () => {
  $("#agent-rail").classList.remove("mobile-open");
  $("#context-panel").classList.toggle("open");
};
$("#context-close").onclick = () =>
  $("#context-panel").classList.remove("open");
const dismissLandingForCreation = () => {
  document.body.classList.remove("is-landing-hero");
  $("#empty-state").classList.add("is-hidden");
  $("#workbench").classList.remove("left-collapsed");
  $("#toggle-left-rail")?.classList.remove("active");
  setTimeout(() => { three.resize(); planView.resize?.(); }, 60);
};
$("#empty-prompt").onclick = () => {
  dismissLandingForCreation();
  if (!project)
    void newProject()
      .then(() => {
        dismissLandingForCreation();
        chat.focus();
      })
      .catch(fail);
  else chat.focus();
};
$("#empty-floorplan").onclick = () => {
  dismissLandingForCreation();
  if (!project)
    void newProject()
      .then(() => {
        dismissLandingForCreation();
        chat.openFloorplan();
      })
      .catch(fail);
  else chat.openFloorplan();
};
$("#empty-example").onclick = () => document.getElementById("scene-gallery-btn")?.click();

// Interactive Landing Studio: Direct AI Prompt Dock, Draggable 3D <-> Photoreal Split & Bento Quick-Launch
{
  const HERO_SCENES: Record<string, { before: string; after: string }> = {
    living: {
      before: "/landing-showcase/hero-living-before.jpg?v=v192",
      after: "/landing-showcase/hero-living-after.jpg?v=v192",
    },
    dollhouse: {
      before: "/landing-showcase/hero-dollhouse-before.jpg?v=v192",
      after: "/landing-showcase/hero-dollhouse-after.jpg?v=v192",
    },
    bedroom: {
      before: "/landing-showcase/hero-bedroom-before.jpg?v=v192",
      after: "/landing-showcase/hero-bedroom-after.jpg?v=v192",
    },
  };
  const stage = document.getElementById("landing-compare-stage");
  const imgBefore = document.getElementById("landing-img-before") as HTMLImageElement | null;
  const imgAfter = document.getElementById("landing-img-after") as HTMLImageElement | null;
  if (stage) {
    let dragging = false;
    const setSplit = (clientX: number) => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100));
      stage.style.setProperty("--split", `${pct.toFixed(1)}%`);
    };
    stage.addEventListener("pointerdown", (ev) => {
      dragging = true;
      stage.setPointerCapture?.(ev.pointerId);
      setSplit(ev.clientX);
    });
    stage.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      setSplit(ev.clientX);
    });
    const endDrag = () => { dragging = false; };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
  }
  document.querySelectorAll<HTMLButtonElement>("[data-hero-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.heroScene || "living";
      const pair = HERO_SCENES[key];
      if (!pair) return;
      document.querySelectorAll("[data-hero-scene]").forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", b === btn ? "true" : "false");
      });
      if (imgBefore) imgBefore.src = pair.before;
      if (imgAfter) imgAfter.src = pair.after;
    });
  });

  const launchLandingPrompt = (rawText: string) => {
    const promptText = rawText.trim();
    dismissLandingForCreation();
    if (!promptText) {
      if (!project) void newProject().then(() => { dismissLandingForCreation(); chat.focus(); }).catch(fail);
      else chat.focus();
      return;
    }
    const run = () => {
      dismissLandingForCreation();
      setTimeout(() => chat.runPrompt(promptText), 80);
    };
    if (!project) void newProject().then(run).catch(fail);
    else run();
  };

  const lpInput = document.getElementById("landing-prompt-input") as HTMLInputElement | null;
  const lpGo = document.getElementById("landing-prompt-go");
  lpGo?.addEventListener("click", () => launchLandingPrompt(lpInput?.value || ""));
  lpInput?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) {
      ev.preventDefault();
      launchLandingPrompt(lpInput.value);
    }
  });
  document.querySelectorAll<HTMLButtonElement>("[data-landing-prompt]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const text = chip.dataset.landingPrompt || "";
      if (lpInput) lpInput.value = text;
      launchLandingPrompt(text);
    });
  });

  let landingLaunching = false;
  document.querySelectorAll<HTMLButtonElement>("[data-landing-template]").forEach((card) => {
    card.addEventListener("click", async () => {
      if (landingLaunching) return;
      const tplId = card.dataset.landingTemplate;
      const tplName = card.dataset.landingName || "精品样板间";
      const openTwin = card.dataset.openTwin === "1";
      if (!tplId) return;
      landingLaunching = true;
      card.classList.add("is-loading");
      message(`正在载入「${tplName}」…`);
      try {
        const created = await post<Project>("/projects", {});
        const res = await post<{ project: Project }>(`/projects/${created.id}/apply-template`, { templateId: tplId });
        document.body.classList.remove("is-landing-hero");
        $("#empty-state").classList.add("is-hidden");
        setView("3d", false);
        await open(res.project);
        setView("3d", false);
        if (openTwin) {
          setTimeout(() => document.getElementById("safety-twin-btn")?.click(), 180);
        }
        message(`已载入「${tplName}」（${res.project.plan.rooms.length} 空间 · ${res.project.plan.furniture.length} 件资产）`);
      } catch (err) {
        fail(err);
      } finally {
        landingLaunching = false;
        card.classList.remove("is-loading");
      }
    });
  });
}
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
    e.preventDefault();
    chat.focus();
  }
  if (e.code === "Escape" && !$("#catalog-drawer").hidden) {
    e.preventDefault();
    closeCatalog();
  }
});
$("#structural-toggle").onclick = () => {
  const tools = $(".tools");
  const open = tools.classList.toggle("open");
  $("#structural-toggle").textContent = open ? "收起工具" : "结构工具";
  $("#structural-toggle").classList.toggle("active", open);
};
$("#openable-jump").onchange = () => {
  const id = $<HTMLSelectElement>("#openable-jump").value;
  if (!id || !project) return;
  const f = project.plan.furniture.find((x) => x.id === id);
  if (!f) return;
  setView("3d", false);
  setSelection({ id, collection: "furniture" });
  three.focusFurniture(id);
  message(`已定位 ${f.name}；按 E 或点“打开柜门”即可操作。`);
};
$("#selection-toggle").onclick = () => {
  if (
    !selection ||
    (selection.collection !== "furniture" &&
      selection.collection !== "openings")
  )
    return;
  const ok = three.toggleInteractive(selection.id, selection.collection);
  if (!ok) message("该对象没有可开启的柜门、抽屉或电器状态");
};
let ptTimer = 0;
function stopInPlacePathTrace() {
  if (ptTimer) {
    clearInterval(ptTimer);
    ptTimer = 0;
  }
  three.setPathTracing(false);
  const hud = document.getElementById("pathtrace-hud");
  if (hud) hud.hidden = true;
}
$("#photoreal").onclick = () => {
  if (!project) return;
  setView("3d", false);
  if (three.isPathTracing()) {
    stopInPlacePathTrace();
    return;
  }
  if (three.setPathTracing(true)) {
    const hud = document.getElementById("pathtrace-hud");
    const lbl = document.getElementById("pathtrace-samples");
    if (hud) hud.hidden = false;
    if (ptTimer) clearInterval(ptTimer);
    ptTimer = window.setInterval(() => {
      if (!three.isPathTracing()) {
        stopInPlacePathTrace();
        return;
      }
      if (lbl) lbl.textContent = `影棚光追累积采样 · ${Math.max(1, three.getPathTraceSamples())} SPP`;
    }, 350);
    message("已开启页内渐进路径追踪（转动视角自动重置采样，随时可保存 PNG 或退出）");
  }
};
$("#pathtrace-exit").onclick = () => {
  stopInPlacePathTrace();
  message("已退出光追，恢复 60FPS 实时影棚交互");
};
$("#pathtrace-save").onclick = () => {
  $("#export-image-3d").click();
};
$("#toggle-labels").onclick = () => {
  const next = !three.labelsVisible;
  three.setLabelsVisible(next);
  safetyTwinPlugin?.setBadgesVisible?.(next);
  $("#toggle-labels").classList.toggle("active", next);
  message(next ? "已显示 3D 房间名与安全标注标签" : "已切换至纯净无标注摄影模式（隐藏 3D 悬浮标签）");
};
three.onAutoOrbitChange = (on) => {
  const btn = document.querySelector<HTMLButtonElement>("#toggle-orbit");
  if (!btn) return;
  btn.classList.toggle("active", on);
  btn.innerHTML = `${svgIcon("rotateCw", 13)}${on ? "停转" : "环绕"}`;
};
$("#toggle-orbit").onclick = () => {
  if ($("#viewport").dataset.mode === "2d") {
    setView("3d", false);
  }
  const next = !three.isAutoOrbit();
  three.setAutoOrbit(next);
  message(next ? "已开启电影感缓慢自动环绕展示（轻触画布随时交还控制）" : "已停止自动环绕");
};
three.onHeroLoadProgress = (loaded, total) => {
  const pill = $("#hero-load-pill");
  if (!pill) return;
  if (total <= 0 || loaded >= total) {
    pill.hidden = true;
  } else {
    pill.hidden = false;
    pill.textContent = `精模加载 ${loaded}/${total}`;
  }
};
$("#toggle-quality").onclick = () => {
  const next: "auto" | "high" = three.qualityMode === "high" ? "auto" : "high";
  three.setQualityMode(next);
  const btn = $("#toggle-quality");
  btn.textContent = next === "high" ? "精绘" : "流畅";
  btn.classList.toggle("active", next === "high");
  message(
    next === "high"
      ? "已切换至「精绘」模式（高分阴影 + 静止帧柔和 GTAO 阴角，推荐独显）"
      : "已切换至「流畅」模式（核显自适应分辨率，零后处理卡顿、满帧丝滑）",
  );
};
$("#toggle-cutaway").onclick = () => {
  const next = !three.cutawayEnabled;
  three.setWallCutaway(next);
  $("#toggle-cutaway").classList.toggle("active", next);
  message(next ? "已开启 3D 智能剖切墙（漫游时自动恢复全高墙体）" : "已关闭剖切墙，显示全部完整墙体");
};
function syncCameraPresetBtn() {
  const btn = document.querySelector<HTMLButtonElement>("#toggle-camera-preset");
  if (!btn) return;
  const isEye = three.cameraPreset === "eyelevel";
  btn.innerHTML = `${svgIcon("camera", 13)}${isEye ? "平视" : "鸟瞰"}`;
  btn.classList.toggle("active", isEye);
}
$("#toggle-camera-preset").onclick = () => {
  if ($("#viewport").dataset.mode === "2d") {
    setView("3d", false);
  }
  const next: "birdseye" | "eyelevel" =
    three.cameraPreset === "eyelevel" ? "birdseye" : "eyelevel";
  three.setCameraPreset(next);
  syncCameraPresetBtn();
  message(
    next === "eyelevel"
      ? "已切换至 1.52m 室内平视摄影视角（自动恢复全墙面；可自由环顾或切回鸟瞰）"
      : "已切换回 3D 鸟瞰全局视角",
  );
};
document.querySelectorAll<HTMLButtonElement>("#sel-swatches .sel-swatch").forEach((sw) => {
  sw.onclick = async () => {
    if (!selection || selection.collection !== "furniture" || !project) return;
    const f = project.plan.furniture.find((item) => item.id === selection!.id);
    const color = sw.dataset.color;
    if (!f || !color) return;
    const patch: any = { color };
    if (f.type === "model") {
      patch.opt = { ...(f.opt || {}), tint: color };
    }
    try {
      await commands([{ type: "update", collection: "furniture", id: f.id, patch }], "调整家具配色");
    } catch (e) {
      fail(e);
    }
  };
});
$("#sel-ai-edit").onclick = () => {
  if (!selection || selection.collection !== "furniture" || !project) return;
  const f = project.plan.furniture.find((item) => item.id === selection!.id);
  if (!f) return;
  document.getElementById("workbench")?.classList.remove("left-collapsed");
  const leftBtn = document.querySelector<HTMLButtonElement>("#toggle-left-rail");
  leftBtn?.classList.remove("active");
  chat.lockSelectionForEdit({
    id: f.id,
    name: f.name || "这件家具",
    totalCount: project.plan.furniture.length,
  });
  message(`已将「${f.name || "对象"}」锁定加入 AI 对话（EditScope 保护其余 ${Math.max(0, project.plan.furniture.length - 1)} 件 0mm 不动）`);
};
$("#sel-wall-anchor").onclick = async () => {
  if (!selection || selection.collection !== "furniture" || !project) return;
  const f = project.plan.furniture.find((item) => item.id === selection!.id);
  if (!f) return;
  const nextAnchored = !Boolean((f.opt as any)?.wallAnchored);
  try {
    await commands(
      [
        {
          type: "update",
          collection: "furniture",
          id: f.id,
          patch: { opt: { ...(f.opt || {}), wallAnchored: nextAnchored } },
        },
      ],
      nextAnchored ? `为「${f.name}」加装防震墙锚` : `取消「${f.name}」防震墙锚`,
    );
    updateSelectionActions();
    message(nextAnchored ? `已为「${f.name}」规划 L 型防震入墙锚固（地震倾覆风险已消除）` : `已取消「${f.name}」入墙锚固`);
  } catch (e) {
    fail(e);
  }
};
$("#topbar-ai-render").onclick = () => {
  window.dispatchEvent(new CustomEvent("actiscape:open-ai-render", { detail: { mode: "album" } }));
};
$("#sel-ai-render").onclick = () => {
  let focusRoomId: string | undefined;
  if (selection?.collection === "furniture" && project) {
    const f = project.plan.furniture.find((x) => x.id === selection!.id);
    const regions = (three as any).lastRooms?.regions || [];
    if (f && regions.length) {
      const hitRoom = regions.find((r: any) =>
        (r.rects || []).some(
          (rc: any) => f.x >= rc.x - 100 && f.x <= rc.x + rc.w + 100 && f.y >= rc.y - 100 && f.y <= rc.y + rc.h + 100,
        ),
      );
      if (hitRoom) focusRoomId = String(hitRoom.id || "");
    }
  }
  window.dispatchEvent(
    new CustomEvent("actiscape:open-ai-render", { detail: { mode: "album", focusRoomId } }),
  );
};
$("#toggle-mood").onclick = () => {
  const next = three.lightingMood === "day" ? "evening" : "day";
  three.setLightingMood(next);
  const btn = $("#toggle-mood");
  btn.classList.toggle("active", next === "evening");
  btn.innerHTML = next === "evening"
    ? `${svgIcon("moon", 13)}暖夜`
    : `${svgIcon("sun", 13)}日光`;
  message(next === "evening" ? "已切换至「傍晚暖居」氛围光影，点亮全屋 2800K 暖灯" : "已切换至「晴朗日光」自然采光模式");
};
$("#toggle-left-rail").onclick = () => {
  const collapsed = $("#workbench").classList.toggle("left-collapsed");
  $("#toggle-left-rail").classList.toggle("active", collapsed);
  setTimeout(() => {
    three.resize();
    planView.resize?.();
  }, 60);
};
$("#toggle-right-rail").onclick = () => {
  const collapsed = $("#workbench").classList.toggle("right-collapsed");
  $("#toggle-right-rail").classList.toggle("active", collapsed);
  setTimeout(() => {
    three.resize();
    planView.resize?.();
  }, 60);
};
$("#sel-rot-45").onclick = async () => {
  if (!selection || selection.collection !== "furniture" || !project) return;
  const f = project.plan.furniture.find((x) => x.id === selection!.id);
  if (!f) return;
  const nrot = (f.rot + 315) % 360; three.preview({ ...f, rot: nrot }); await commands([{ type: "update", ...selection, patch: { rot: nrot } }], "逆时针旋转 45°");
};
$("#sel-rot-90").onclick = async () => {
  if (!selection || selection.collection !== "furniture" || !project) return;
  const f = project.plan.furniture.find((x) => x.id === selection!.id);
  if (!f) return;
  const nrot = (f.rot + 90) % 360; three.preview({ ...f, rot: nrot }); await commands([{ type: "update", ...selection, patch: { rot: nrot } }], "旋转 90°");
};
$("#sel-swap-variant").onclick = async () => {
  if (!selection || selection.collection !== "furniture" || !project) return;
  const f = project.plan.furniture.find((x) => x.id === selection!.id);
  if (!f) return;
  const variants = heroVariantsFor(f);
  if (variants.length < 2) return;
  const curIdx = variants.findIndex((v) => v.id === f.opt?.heroId);
  const next = variants[(curIdx + 1) % variants.length];
  await commands(
    [{ type: "update", ...selection, patch: { opt: { ...(f.opt || {}), heroId: next.id } } }],
    `切换 3D 造型为 ${next.id}`,
  );
  message(`已将「${f.name}」切换为同品类精选造型（${(curIdx + 1) % variants.length + 1}/${variants.length}）`);
};
$("#sel-focus").onclick = () => {
  if (!selection || selection.collection !== "furniture") return;
  setView("3d", false);
  three.focusFurniture(selection.id);
};
$("#sel-delete").onclick = async () => {
  if (!selection || !project) return;
  await commands([{ type: "delete", ...selection }], "删除选中对象");
};
$("#walk-map-toggle").onclick = (event) => {
  event.stopPropagation();
  const map = $("#walk-map");
  const collapsed = map.classList.toggle("collapsed");
  $("#walk-map-toggle").textContent = collapsed ? "展开" : "收起";
};
$("#walk").onclick = () => {
  const entering = !three.walking;
  // Do not let the normal view framing overwrite the walk camera on the next
  // animation frame; that made the button look unresponsive.
  setView("3d", false);
  three.setWalking(entering);
};
$("#open-all").onclick = async () => {
  if (!project || busy) return;
  const hasOpenable =
    project.plan.openings.some((o) => isTogglableOpening(o)) ||
    project.plan.furniture.some(isOpenableFurniture);
  if (!hasOpenable) {
    panel = "checks";
    syncPanel();
    void inspector().catch(fail);
    message("当前空间没有可开启的门或柜门；已切至检查面板");
    return;
  }
  const next = allDoorCabinetCommands(project.plan, "toggle");
  if (!next.commands.length) {
    message(next.mode === "open" ? "所有门/柜门已打开" : "所有门/柜门已复位");
    return;
  }
  panel = "checks";
  syncPanel();
  await commands(
    next.commands,
    next.mode === "open"
      ? "一键开启全部门与柜门，检验开启净空"
      : "复位全部门与柜门",
  );
  message(
    next.mode === "open"
      ? "已打开全部门/柜门，检查面板列出开启净空问题"
      : "已复位全部门/柜门",
  );
};
document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach(
  (b) =>
    (b.onclick = () => {
      const tool = b.dataset.tool!;
      planView.setTool(tool);
      document
        .querySelectorAll("[data-tool]")
        .forEach((t) => t.classList.toggle("active", t === b));
      if (tool !== "select" && $("#viewport").dataset.mode === "3d") {
        setView("split", false);
        message("已切换至分屏视图，可在左侧 2D 画布使用结构工具");
      }
    }),
);
document
  .querySelectorAll<HTMLButtonElement>("[data-view]")
  .forEach((b) => (b.onclick = () => setView(b.dataset.view!)));
document.querySelectorAll<HTMLButtonElement>("[data-panel]").forEach(
  (b) =>
    (b.onclick = () => {
      if (b.dataset.panel === "chat") {
        chat.focus();
        return;
      }
      panel = b.dataset.panel!;
      syncPanel();
      void inspector().catch(fail);
    }),
);
window.addEventListener("keydown", async (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return;
  if (three.walking) {
    if (e.code === "KeyE" && project && !busy) {
      const target = findNearestWalkInteractive(
        project.plan,
        three.camera.position,
        three.yaw,
      );
      if (target) {
        e.preventDefault();
        three.toggleInteractive(target.id, target.collection);
      } else {
        showWalkToast("请走近门扇、柜门或电器（3米内对准）再按 E");
      }
    }
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.code === "KeyZ") {
    e.preventDefault();
    await mutate(e.shiftKey ? "redo" : "undo");
    return;
  }
  if (mod && !e.shiftKey && e.code === "KeyY") {
    e.preventDefault();
    await mutate("redo");
    return;
  }
  if (e.code === "Escape") {
    planView.setTool("select");
    syncActiveToolButtons("select");
    setSelection();
    return;
  }
  if (!selection || !project) return;
  if (e.code === "Delete" || e.code === "Backspace") {
    e.preventDefault();
    if (!(await planView.deleteVertex()))
      await commands([{ type: "delete", ...selection }], "删除对象");
  }
  if (mod && e.code === "KeyD") {
    e.preventDefault();
    await commands([{ type: "duplicate", ...selection }], "复制对象");
  }
  if (e.code === "KeyR" && selection.collection === "furniture") {
    const f = project.plan.furniture.find((f) => f.id === selection!.id)!;
    await commands(
      [{ type: "update", ...selection, patch: { rot: (f.rot + 90) % 360 } }],
      "旋转对象",
    );
  }
});
// Read-only instrumentation for acceptance and integrations; edits still use HTTP commands.
if (import.meta.env.DEV || new URLSearchParams(location.search).has("debug"))
  (window as any).__actiscape = {
    get project() {
      return clone(project);
    },
    get busy() {
      return busy;
    },
    planView,
    three,
    select: setSelection,
    createFurniture,
    catalog,
    buildFurniture: (f: any, p?: Plan) => Ov(f, p),
    drawFurniture: Fh,
    exportSceneGlb: exportSceneGlbBuffer,
    THREE,
  };
const multiFloor3d = new MultiFloor3DController(three.scene, {
  onInvalidate: () => three.invalidate(),
  onSwitchEditableLevel: (targetLevel: number) => {
    if (!project) return;
    const mf = (project.plan.source as any)?.multiFloor;
    if (!mf || !Array.isArray(mf.levels)) return;
    const prevLevel = Number(mf.activeLevel || 1);
    const targetEntry = mf.levels.find((l: any) => Number(l.level) === targetLevel);
    if (!targetEntry?.plan) return;
    const curSnap = JSON.parse(JSON.stringify(project.plan));
    if (curSnap.source) delete curSnap.source.multiFloor;
    const nextLevels = mf.levels.map((l: any) =>
      Number(l.level) === prevLevel ? { ...l, plan: curSnap } : l,
    );
    const nextPlan = JSON.parse(JSON.stringify(targetEntry.plan));
    nextPlan.source = {
      ...(nextPlan.source || {}),
      domain: (project.plan.source as any)?.domain,
      harmonyDevices: (project.plan.source as any)?.harmonyDevices || [],
      multiFloor: {
        ...mf,
        activeLevel: targetLevel,
        defaultViewMode: targetLevel,
        levels: nextLevels,
      },
    };
    project = { ...project, plan: nextPlan };
    void refresh().then(() => {
      safetyTwinPlugin?.onProjectChanged();
  if (project) multiFloor3d.syncFromPlan(project.plan);
      multiFloor3d.syncFromPlan(project!.plan);
      message(`已切换至 ${targetEntry.name || `${targetLevel}F`}`);
    });
  },
  onFrameBuilding: (mode: MultiFloorViewMode) => {
    if (!project) return;
    const isTall = mode === "all" || mode === "exploded";
    const pose = three.computeFramedBirdseyePose();
    if (isTall) {
      const target = pose.target.clone();
      target.y = mode === "exploded" ? 3.85 : 2.2;
      const dir = pose.pos.clone().sub(pose.target).normalize();
      const dist = pose.pos.distanceTo(pose.target) * (mode === "exploded" ? 1.62 : 1.24);
      three.flyCameraTo(target.clone().addScaledVector(dir, dist), target, 420);
    } else {
      three.flyCameraTo(pose.pos, pose.target, 360);
    }
  },
});
(window as any).__actiscapeMultiFloor = multiFloor3d;
multiFloor3d.setGroundVisibilityHandler((vis, mode, elevM) => {
  three.setGroundFloorVisible(vis);
  (safetyTwinPlugin as any)?.setHarmonyFloorMode?.(mode, elevM);
});

safetyTwinPlugin = initSafetyTwinPlugin({
  three,
  getProject: () => project,
  openProject: open,
  setViewMode: (m) => setView(m, false),
  setSelectionIds: (ids) => {
    if (ids[0]) setSelection({ id: ids[0], collection: "furniture" });
  },
  notifyMessage: message,
});

const agentArtsCockpit = initAgentArtsCockpitPlugin({
  getProject: () => project,
  notifyMessage: (msg) => message(msg),
});
(window as any).__actiscapeAgentArts = agentArtsCockpit;
document.getElementById("open-agentarts-hub")?.addEventListener("click", () => {
  void agentArtsCockpit.open("workflow");
});

const xauHudBar = document.createElement("div");
xauHudBar.id = "xau-hud-bar";
xauHudBar.className = "xau-hud-bar";
xauHudBar.hidden = true;
xauHudBar.innerHTML = `
  <span class="xau-hud-tag">XAU 可执行活动单元推演</span>
  <span class="xau-hud-stats" id="xau-hud-stats">正在识别空间活动单元…</span>
  <button type="button" class="xau-hud-btn primary" id="xau-trigger-open-all" title="动态打开全屋房门、衣柜门、抽屉与灯具，实测动作包络是否碰撞挡路">门柜全开动态检验</button>
  <button type="button" class="xau-hud-btn" id="xau-trigger-walk" title="进入 1.65m 人眼第一人称视角，对准门柜按 E 键实测交互">漫游实测 (E键)</button>
  <button type="button" class="xau-hud-close" id="xau-hud-close" title="关闭活动单元推演图层">×</button>
`;
document.body.appendChild(xauHudBar);

const updateXauHudStats = (st: { xauCount: number; flowCount: number; envelopeCount: number; blockedCount: number }) => {
  const el = document.getElementById("xau-hud-stats");
  if (!el) return;
  if (st.blockedCount > 0) {
    el.innerHTML = `活动单元 <b>${st.xauCount}</b> 组 | 流线 <b>${st.flowCount}</b> 条 | 动作包络 <b>${st.envelopeCount}</b> 处 | <em class="is-blocked">检出 ${st.blockedCount} 处开合/动线阻断</em>`;
  } else {
    el.innerHTML = `活动单元 <b>${st.xauCount}</b> 组 | 流线 <b>${st.flowCount}</b> 条 | 动作包络 <b>${st.envelopeCount}</b> 处 | <em class="is-pass">全屋开合与活动流线 PASS</em>`;
  }
};

const xauOverlay = new XauActivityOverlayController(three, updateXauHudStats);

const twinStageDock = initTwinStageDock({
  xauOverlay,
  getSafetyPlugin: () => safetyTwinPlugin,
  getProject: () => project,
  ensure3DView: () => {
    if ($("#viewport").dataset.mode === "2d") setView("3d", false);
  },
  toggleOpenAllDoors: () => {
    document.getElementById("open-all")?.click();
    setTimeout(() => {
      if (project?.plan && xauOverlay.isEnabled()) xauOverlay.rebuild(project.plan);
    }, 150);
    return Boolean(document.getElementById("open-all")?.textContent?.includes("复位"));
  },
});

const setXauOverlayActive = (on: boolean) => {
  if (on && $("#viewport").dataset.mode === "2d") {
    setView("3d", false);
  }
  xauOverlay.setEnabled(on, project?.plan);
  xauHudBar.hidden = true;
  if (on) void twinStageDock.openTab("xau");
  else twinStageDock.setCollapsed(true);
  document.getElementById("topbar-xau-btn")?.classList.toggle("active", on);
};

document.getElementById("topbar-xau-btn")?.addEventListener("click", () => {
  setXauOverlayActive(!xauOverlay.isEnabled());
});
document.getElementById("xau-hud-close")?.addEventListener("click", () => {
  setXauOverlayActive(false);
});
document.getElementById("xau-trigger-open-all")?.addEventListener("click", () => {
  document.getElementById("open-all")?.click();
  setTimeout(() => {
    if (project?.plan && xauOverlay.isEnabled()) {
      xauOverlay.rebuild(project.plan);
    }
    const isNowOpen = document.getElementById("open-all")?.textContent?.includes("复位");
    const btn = document.getElementById("xau-trigger-open-all");
    if (btn) btn.textContent = isNowOpen ? "复位全部门与柜门" : "门柜全开动态检验";
  }, 160);
});
document.getElementById("xau-trigger-walk")?.addEventListener("click", () => {
  document.getElementById("walk")?.click();
});

const _origMultiFloorSync = multiFloor3d.syncFromPlan.bind(multiFloor3d);
multiFloor3d.syncFromPlan = (p: any) => {
  _origMultiFloorSync(p);
  xauOverlay.syncFromPlan(p);
  (window as any).__actiscapeRemyPlugin?.onProjectOpened?.(project);
  (window as any).__actiscapePlcDrawer?.refresh?.();
};

const launchShowcaseTemplate = async (
  tplId: string,
  title: string,
  opts?: {
    openTwin?: boolean;
    exploded?: boolean;
    enableXau?: boolean;
    triggerOpenDoors?: boolean;
    harmonyMode?: "welcome" | "focus" | "cinema" | "night_care" | "away_guard";
  },
) => {
  try {
    message(`正在载入黄金样板「${title}」…`);
    const created = await post<Project>("/projects", { name: title });
    const res = await post<{ project: Project }>(`/projects/${created.id}/apply-template`, {
      templateId: tplId,
    });
    await open(res.project);
    setView("3d", false);
    setXauOverlayActive(Boolean(opts?.enableXau));
    if (opts?.exploded) {
      setTimeout(() => multiFloor3d.setViewMode("exploded"), 280);
    }
    if (opts?.openTwin) {
      safetyTwinPlugin?.openTwinInspectorTab();
      void safetyTwinPlugin?.runAudit?.().catch(() => {});
    }
    if (opts?.harmonyMode) {
      setTimeout(() => {
        (safetyTwinPlugin as any)?.setHarmonySceneMode?.(opts.harmonyMode);
      }, 380);
    }
    if (opts?.triggerOpenDoors) {
      setTimeout(() => {
        const openBtn = document.getElementById("open-all");
        if (openBtn && !openBtn.textContent?.includes("复位")) {
          openBtn.click();
        }
        if (project?.plan && xauOverlay.isEnabled()) xauOverlay.rebuild(project.plan);
      }, 480);
    }
  } catch (e: any) {
    message(`载入样板失败：${e?.message || String(e)}`);
  }
};

document.querySelectorAll<HTMLButtonElement>("#product-tour-menu [data-tour]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const menu = document.getElementById("product-tour-menu") as HTMLDetailsElement | null;
    if (menu) menu.open = false;
    const key = btn.dataset.tour;
    if (key === "duplex") {
      void launchShowcaseTemplate("duplex-harmony-villa", "265 m² 退台挑空双层别墅", {
        exploded: true,
        enableXau: true,
      });
    } else if (key === "modern-3bhk") {
      void launchShowcaseTemplate("modern-3bhk-fullhome", "130 m² 现代轻奢三室两厅全屋", {
        enableXau: true,
      });
    } else if (key === "hazard-reversal") {
      void launchShowcaseTemplate("elderly-care-hazard", "68 m² 父母适老五区改造公寓", {
        openTwin: true,
        enableXau: true,
        triggerOpenDoors: true,
      });
    } else if (key === "courtyard") {
      void launchShowcaseTemplate("duplex-chinese-courtyard", "240 m² 新中式 L 型合院双层雅墅", {
        exploded: true,
        enableXau: true,
      });
    } else if (key === "seminar-xau") {
      void launchShowcaseTemplate("edu-ai-embodied-center", "360 m² 高校具身实训与研讨中心", {
        exploded: true,
        enableXau: true,
      }).then(() => {
        $("#workbench").classList.add("right-collapsed");
        setTimeout(() => {
          xauOverlay.setPatrolSpeed(2);
          xauOverlay.playPatrol();
        }, 520);
      });
    } else if (key === "harmony") {
      void launchShowcaseTemplate("commercial-harmony-flagship", "280 m² 华为智家商业旗舰体验厅", {
        openTwin: false,
        enableXau: false,
        harmonyMode: "cinema",
      }).then(() => {
        $("#workbench").classList.add("right-collapsed");
        setTimeout(() => {
          void twinStageDock.openTab("harmony");
          document.querySelector<HTMLButtonElement>('[data-tsd-hm="cinema"]')?.click();
        }, 460);
      });
    } else if (key === "agentarts") {
      void agentArtsCockpit.open("workflow");
    } else if (key === "harness") {
      void agentArtsCockpit.open("harness");
    } else if (key === "skills") {
      document.getElementById("open-skill-studio")?.click();
    } else if (key === "remy-3dgs") {
      (window as any).__actiscapeRemyPlugin?.openModal?.();
    } else if (key === "photo-3d") {
      if (!project || (!project.plan.rooms.length && !project.plan.furniture.length)) {
        void launchShowcaseTemplate("modern-3bhk-fullhome", "130 m² 现代轻奢三室两厅全屋", {}).then(() =>
          setTimeout(() => void openPhotoAssetHub(), 320),
        );
      } else {
        void openPhotoAssetHub();
      }
    } else if (key === "plc-dossier") {
      const openPlcAndDemo = () => {
        (window as any).__actiscapeSetWorkspaceStage?.("hub");
      };
      if (!project || (!project.plan.rooms.length && !project.plan.walls.length)) {
        void launchShowcaseTemplate("duplex-harmony-villa", "265 m² 退台挑空双层别墅", {
          exploded: true,
          enableXau: true,
        }).then(() => setTimeout(openPlcAndDemo, 420));
      } else {
        openPlcAndDemo();
      }
    }
  });
});

const guideDialog = $<HTMLDialogElement>("#guide-dialog");
$("#open-guide").onclick = () => {
  if (!guideDialog.open) guideDialog.showModal();
};
$("#close-guide").onclick = () => guideDialog.close();
guideDialog.addEventListener("click", (e) => {
  if (e.target === guideDialog) guideDialog.close();
});
$("#guide-open-twin").onclick = () => {
  guideDialog.close();
  safetyTwinPlugin?.openTwinInspectorTab();
};
guideDialog.querySelectorAll<HTMLButtonElement>("[data-guide-prompt]").forEach((btn) => {
  btn.onclick = () => {
    const promptText = btn.dataset.guidePrompt || "";
    guideDialog.close();
    $("#workbench").classList.remove("left-collapsed");
    $("#toggle-left-rail")?.classList.remove("active");
    chat.prefillPrompt(promptText);
    message("已将演示指令填入左侧 AI 输入框，点击发送即可体验");
  };
});
const aiRenderPlugin = initAiRenderPlugin({
  three,
  getProject: () => project,
  setViewMode: (m) => setView(m, false),
  notifyMessage: message,
});
document.querySelector<HTMLButtonElement>("#ai-photoreal-btn")?.addEventListener("click", () => {
  const details = document.querySelector<HTMLDetailsElement>("#stage-more");
  if (details) details.open = false;
  void aiRenderPlugin.open();
});
document.getElementById("wg-dismiss-guide")?.addEventListener("click", () => {
  const strip = document.getElementById("workflow-guide-strip");
  if (strip) strip.hidden = true;
});
document.getElementById("wg-open-guide")?.addEventListener("click", () => {
  document.getElementById("open-guide")?.click();
});
const moodboardPlugin = initMoodboardPlugin({
  getProject: () => project,
  capture3dSnapshot: () => aiRenderPlugin.captureClean3dSnapshot(),
  getLatestAiRenderUrl: () => aiRenderPlugin.getLatestRenderUrl(),
  notifyMessage: message,
});

let currentWorkspaceStage: "build" | "hub" = "build";
let hubBadgeTimer: number | undefined;

function syncStageNavActive(stage: "build" | "hub" | "dossier") {
  document.querySelectorAll<HTMLButtonElement>("#workspace-stage-nav .ws-stage-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.stage === stage);
  });
}

function syncSmartHomeHubBadge(targetProj?: Project) {
  const p = targetProj || project;
  const badgeEl = document.getElementById("ws-hub-badge");
  if (!p?.plan || !badgeEl) return;
  if (hubBadgeTimer) window.clearTimeout(hubBadgeTimer);
  hubBadgeTimer = window.setTimeout(() => {
    try {
      const snap = computeSmartHomeHubSnapshot(p.plan, (safetyTwinPlugin as any)?.getLastAudit?.());
      badgeEl.textContent = snap.badgeText;
      badgeEl.classList.toggle("warn", snap.needsAttention);
      badgeEl.classList.toggle("ok", !snap.needsAttention);
      harmonyPlcDrawer.refresh();
    } catch {
      // ignore transient plan states
    }
  }, 160);
}
(window as any).__actiscapeSyncSmartHomeHub = syncSmartHomeHubBadge;

function setWorkspaceStage(stage: "build" | "hub" | "dossier", hubTab: "plc" | "care" | "roi" = "plc") {
  if (stage === "dossier") {
    syncStageNavActive("dossier");
    moodboardPlugin.open();
    const bd = document.querySelector<HTMLElement>(".mb-backdrop");
    if (bd) {
      const mo = new MutationObserver(() => {
        if (bd.hidden) {
          mo.disconnect();
          syncStageNavActive(currentWorkspaceStage);
        }
      });
      mo.observe(bd, { attributes: true, attributeFilter: ["hidden"] });
    }
    return;
  }

  currentWorkspaceStage = stage;
  syncStageNavActive(stage);
  const wb = document.getElementById("workbench");
  if (stage === "hub") {
    document.body.classList.add("mode-harmony-hub");
    if (wb) {
      wb.classList.add("left-collapsed");
      wb.classList.add("right-collapsed");
      document.getElementById("toggle-left-rail")?.classList.remove("active");
      document.getElementById("toggle-right-rail")?.classList.remove("active");
    }
    if (project) {
      setView("3d", false);
      setXauOverlayActive(true);
      void twinStageDock.openTab("xau");
      xauOverlay.rebuild(project.plan);
    }
    harmonyPlcDrawer.open(hubTab);
    window.dispatchEvent(new Event("resize"));
    setTimeout(() => window.dispatchEvent(new Event("resize")), 220);
  } else {
    document.body.classList.remove("mode-harmony-hub");
    harmonyPlcDrawer.close();
    if (wb && wb.classList.contains("left-collapsed") && window.innerWidth > 820) {
      wb.classList.remove("left-collapsed");
      document.getElementById("toggle-left-rail")?.classList.add("active");
    }
    window.dispatchEvent(new Event("resize"));
    setTimeout(() => window.dispatchEvent(new Event("resize")), 220);
  }
}
(window as any).__actiscapeSetWorkspaceStage = setWorkspaceStage;

$("#export-moodboard").onclick = () => {
  setWorkspaceStage("dossier");
};
document.getElementById("topbar-open-dossier")?.addEventListener("click", () => {
  setWorkspaceStage("dossier");
});
document.getElementById("stage-btn-build")?.addEventListener("click", () => {
  setWorkspaceStage("build");
});
document.getElementById("stage-btn-harmony-hub")?.addEventListener("click", () => {
  setWorkspaceStage("hub", "plc");
});

const runHubAutoRepair = async () => {
  if (!project) return;
  const res = await post<any>(`/projects/${project.id}/auto-repair`, {
    operationId: newId(),
    baseRevision: project.revision,
    includeSafety: true,
  });
  if (res?.project) {
    latestIssues = [];
    syncLiveCheckBanner();
    await display(res.project);
    await refreshLiveChecks(res.project, false);
    await inspector();
    safetyTwinPlugin?.onProjectChanged();
    await (safetyTwinPlugin as any)?.runAudit?.();
    setXauOverlayActive(true);
    xauOverlay.rebuild(res.project.plan);
    (window as any).__actiscapeTwinStageDock?.onProjectChanged?.();
    syncSmartHomeHubBadge(res.project);
    window.dispatchEvent(new CustomEvent("actiscape:scene-repaired", { detail: { project: res.project } }));
    message("已完成空间与全屋智能设备适配：家具自动摆顺、高柜靠墙防倒固定，雷达盲区清零。");
  }
};

const harmonyPlcDrawer = initHarmonyPlcTwinDrawer({
  getProject: () => project,
  setHarmonyMode: (mode) => {
    setView("3d", false);
    (safetyTwinPlugin as any)?.setHarmonySceneMode?.(mode);
    (window as any).__actiscapeHarmonyDevices?.setSceneMode?.(mode);
  },
  openProposalBook: (ch) => {
    syncStageNavActive("dossier");
    moodboardPlugin.open(undefined, undefined, undefined, ch);
    const bd = document.querySelector<HTMLElement>(".mb-backdrop");
    if (bd) {
      const mo = new MutationObserver(() => {
        if (bd.hidden) {
          mo.disconnect();
          syncStageNavActive(currentWorkspaceStage);
        }
      });
      mo.observe(bd, { attributes: true, attributeFilter: ["hidden"] });
    }
  },
  notifyMessage: message,
  getSafetyPlugin: () => safetyTwinPlugin,
  getXauOverlay: () => xauOverlay,
  focusUnit: (unitId, floor) => {
    if (!project) return;
    setView("3d", false);
    if (floor === 2 && ((project.plan.source as any)?.multiFloor?.levels || []).some((l: any) => l.level === 2)) {
      multiFloor3d.setViewMode(2);
    } else if (floor === 1 && ((project.plan.source as any)?.multiFloor?.levels || []).some((l: any) => l.level === 2)) {
      multiFloor3d.setViewMode(1);
    }
    setXauOverlayActive(true);
    const hit = xauOverlay.focusUnit(unitId, project.plan);
    (window as any).__actiscapeHarmonyDevices?.triggerPlcSignalPulse?.(
      hit?.status === "blocked" ? "#a63a2b" : "#8c5a3c",
      hit?.status === "blocked",
    );
    if (hit) {
      message(`已在中控屏聚焦「${hit.roomName} ｜ ${hit.title}」`);
    }
  },
  triggerAutoRepair: runHubAutoRepair,
  getPersonaState: () => chat.getPersonaSnapshot(),
  setPersonaPreset: async (pid) => {
    await chat.switchPersonaPreset(pid);
    syncSmartHomeHubBadge();
  },
  onOpenHub: () => {
    if (!document.body.classList.contains("mode-harmony-hub")) {
      currentWorkspaceStage = "hub";
      syncStageNavActive("hub");
      document.body.classList.add("mode-harmony-hub");
      const wb = document.getElementById("workbench");
      if (wb) {
        wb.classList.add("left-collapsed");
        wb.classList.add("right-collapsed");
        document.getElementById("toggle-left-rail")?.classList.remove("active");
        document.getElementById("toggle-right-rail")?.classList.remove("active");
      }
      if (project) {
        setView("3d", false);
        setXauOverlayActive(true);
        void twinStageDock.openTab("xau");
      }
      window.dispatchEvent(new Event("resize"));
      setTimeout(() => window.dispatchEvent(new Event("resize")), 200);
    }
  },
  onExitHub: () => {
    setWorkspaceStage("build");
  },
});
(window as any).__actiscapePlcDrawer = harmonyPlcDrawer;

window.addEventListener("actiscape:persona-updated", () => {
  syncSmartHomeHubBadge();
});

const remy3dgsPlugin = initRemy3dgsPlugin({
  three,
  getProject: () => project,
  openProject: async (proj) => {
    dismissLandingForCreation();
    await open(proj);
  },
  setView3D: () => setView("3d", false),
  setXauActive: (on) => setXauOverlayActive(on),
  triggerAutoHeal: runHubAutoRepair,
  openProposalBook: (ch) => {
    syncStageNavActive("dossier");
    moodboardPlugin.open(undefined, undefined, undefined, ch);
  },
  notifyMessage: message,
});
(window as any).__actiscapeRemyPlugin = remy3dgsPlugin;

document.getElementById("open-remy-quick")?.addEventListener("click", () => {
  remy3dgsPlugin.openModal();
});
document.getElementById("landing-nav-remy")?.addEventListener("click", () => {
  remy3dgsPlugin.openModal();
});
document.getElementById("empty-remy-3dgs")?.addEventListener("click", () => {
  remy3dgsPlugin.openModal();
});
document.getElementById("open-plc-quick")?.addEventListener("click", () => {
  if (currentWorkspaceStage === "hub") {
    setWorkspaceStage("build");
  } else {
    setWorkspaceStage("hub", "plc");
  }
});

// === V16 Minimalist Outer-Loop Harness & Contextual Starter Wiring ===
(function initV16HarnessRailWiring() {
  const expCountEl = document.getElementById("harness-exp-count");
  const distillBar = document.getElementById("harness-distill-bar") as HTMLDivElement | null;
  const distillMsg = document.getElementById("harness-distill-msg");
  const distillBtn = document.getElementById("harness-distill-btn") as HTMLButtonElement | null;
  const starterBox = document.getElementById("harness-starter-chips");

  let lastTrackedProjectId = "";
  let lastTrackedRev = -1;

  async function refreshLedgerCount() {
    try {
      const d = await api<any>("/harness/ledger");
      if (expCountEl && typeof d?.totalRules === "number") {
        expCountEl.textContent = String(d.totalRules);
      }
    } catch {
      // ignore offline
    }
  }

  function renderContextualStarters() {
    if (!starterBox) return;
    const pName = (project as any)?.name || project?.plan?.name || "";
    const isMulti = Boolean((project?.plan?.source as any)?.multiFloor);
    let prompts: string[] = [
      "帮我检查全屋轮椅回转与门扇净空并自动优化",
      "把客厅主沙发换成胡桃木新中式风格，其余不动",
    ];
    if (/医养|康复/.test(pName)) {
      prompts = [
        "核查首层空间 1.5 米轮椅转身净空与顶装感应覆盖",
        "把分诊台右侧椅子向南微调 200mm 留宽陪护通道",
      ];
    } else if (/实训|高校|具身/.test(pName)) {
      prompts = [
        "优化机器人演练区通道净宽至 1400mm 并锚固高柜",
        "将研学工作站切换为 5000K 清透防眩光原木配色",
      ];
    } else if (/展厅|商业|办公/.test(pName)) {
      prompts = [
        "检查展厅全部展示高柜抗震锚固与门扇避让",
        "优化协作会议室餐椅间距确保零碰撞告警",
      ];
    } else if (isMulti) {
      prompts = [
        "保持楼梯口 1350mm 净空，将全栋切换为现代轻奢材质",
        "检查首层客厅高柜靠墙防倒固定与顶装感应覆盖",
      ];
    }
    starterBox.innerHTML = prompts
      .map((txt) => `<button type="button" class="harness-starter-chip" data-starter-prompt="${txt.replace(/"/g, "&quot;")}">+ ${txt}</button>`)
      .join("");
    starterBox.querySelectorAll<HTMLButtonElement>("[data-starter-prompt]").forEach((b) => {
      b.onclick = () => {
        const ta = document.querySelector<HTMLTextAreaElement>("#agent-host textarea, .agent-rail textarea");
        if (ta) {
          ta.value = b.dataset.starterPrompt || "";
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          ta.focus();
        }
      };
    });
  }

  document.getElementById("open-harness-flywheel")?.addEventListener("click", () => {
    void agentArtsCockpit.open("harness");
  });
  document.getElementById("open-dossier-quick")?.addEventListener("click", () => {
    setWorkspaceStage("dossier");
  });
  document.querySelectorAll<HTMLButtonElement>(".more-menu-list button").forEach((b) => {
    b.addEventListener("click", () => {
      const det = b.closest("details");
      if (det) det.open = false;
    });
  });

  distillBtn?.addEventListener("click", async () => {
    if (!project) return;
    distillBtn.disabled = true;
    distillBtn.textContent = "门禁验证蒸馏中…";
    try {
      const selItem = selection?.collection === "furniture" ? project.plan.furniture.find((f) => f.id === selection?.id) : undefined;
      const activePid = (window as any).__actiscapeActivePersonaId || "family_three_gen";
      const res = await post<any>("/harness/distill-tweak", {
        projectId: project.id,
        projectName: (project as any).name || project.plan.name,
        plan: project.plan,
        sourceKind: "user_3d_tweak",
        itemName: selItem?.name || "",
        personaId: activePid,
        scopeKey: workspaceId() || "default",
      });
      if (res?.summary?.totalRules && expCountEl) {
        expCountEl.textContent = String(res.summary.totalRules);
      }
      if (res?.userPersona) {
        window.dispatchEvent(new CustomEvent("actiscape:persona-updated", { detail: res.userPersona }));
      }
      if (distillBar) distillBar.hidden = true;
      message(`已记住为当前居住画像习惯，并同步沉淀到同类场景经验：「${res?.rule?.title || "空间安全落位先验"}」`);
    } catch (e: any) {
      message(`门禁守门提示：${e?.message || String(e)}`);
    } finally {
      distillBtn.disabled = false;
      distillBtn.textContent = "记住规律";
    }
  });

  window.addEventListener("actiscape:harness-updated", ((e: CustomEvent) => {
    if (expCountEl && typeof e.detail?.totalRules === "number") {
      expCountEl.textContent = String(e.detail.totalRules);
    }
  }) as EventListener);

  let lastSeenManualSeq = _v16ManualEditSeq;
  let lastWasMultiFloor = Boolean((project?.plan?.source as any)?.multiFloor);
  document.getElementById("harness-distill-close")?.addEventListener("click", () => {
    if (distillBar) distillBar.hidden = true;
  });

  // Only reveal the distillation bar after an actual user manual 3D/2D edit (never right after AI generation!)
  window.setInterval(() => {
    if (!project) return;
    const isNowMulti = Boolean((project.plan?.source as any)?.multiFloor);
    if (isNowMulti && !lastWasMultiFloor) {
      const v3d = document.querySelector<HTMLButtonElement>('[data-view="3d"]');
      if (v3d && !v3d.classList.contains("active")) v3d.click();
    }
    lastWasMultiFloor = isNowMulti;
    if (project.id !== lastTrackedProjectId) {
      lastTrackedProjectId = project.id;
      lastSeenManualSeq = _v16ManualEditSeq;
      if (distillBar) distillBar.hidden = true;
    } else if (_v16ManualEditSeq > lastSeenManualSeq) {
      lastSeenManualSeq = _v16ManualEditSeq;
      if (distillBar && distillMsg) {
        distillMsg.textContent = "检测到你刚调整了家具布局 — 记住为我的画像习惯？";
        distillBar.hidden = false;
      }
    }
  }, 1500);

  setTimeout(() => void refreshLedgerCount(), 2600);
})();

const sceneGallery = initSceneGalleryPlugin({
  getProject: () => project,
  ensureEditableProject,
  openProject: open,
  setViewMode: (m) => setView(m, false),
  notifyMessage: message,
});
initSkillStudioPlugin({
  getProject: () => project,
  ensureEditableProject,
  openProject: open,
  setViewMode: (m) => setView(m, false),
  notifyMessage: message,
  onPrefillPrompt: (promptText) => {
    $("#workbench").classList.remove("left-collapsed");
    $("#toggle-left-rail")?.classList.remove("active");
    chat.prefillPrompt(promptText);
    message("已填入专业空间指令，点击发送即可启动多智能体规划");
  },
  onOpenFloorplan: () => {
    $("#workbench").classList.remove("left-collapsed");
    chat.openFloorplan();
  },
  onOpenPhotoImport: () => {
    $("#quick-catalog-btn")?.click();
  },
  onOpenGallery: () => {
    document.getElementById("scene-gallery-btn")?.click();
  },
  onOpenAiRender: (preset) => void aiRenderPlugin.open(preset),
  onOpenMoodboard: () => {
    window.dispatchEvent(
      new CustomEvent("actiscape:open-moodboard", {
        detail: {
          heroRenderUrl: aiRenderPlugin.getLatestRenderUrl(),
          albumRenders: aiRenderPlugin.getAlbumRenders(),
        },
      }),
    );
  },
  onRunSafetyAction: (action) => {
    safetyTwinPlugin?.openTwinInspectorTab();
    setTimeout(() => {
      if (action === "repair") document.getElementById("st-ask-agent")?.click();
      else if (action === "quake") {
        (document.querySelector('[data-intensity="8"]') as HTMLButtonElement | null)?.click();
        document.getElementById("st-run-quake")?.click();
      } else if (action === "night") document.getElementById("st-night-linkage")?.click();
      else if (action === "quote") document.getElementById("st-gen-quote")?.click();
    }, 120);
  },
  onExportGlb: () => $("#export-glb")?.click(),
  onExportMujoco: () => {
    if (project) window.location.href = `/api/projects/${project.id}/export-mujoco`;
  },
});
try {
  const params = new URLSearchParams(location.search);
  const requestedView = params.get("view");
  if (requestedView === "3d" || requestedView === "split" || requestedView === "2d") {
    setView(requestedView, false);
  }
  const requestedProject = params.get("project");
  const requestedExample = params.get("example");
  const enterMinimalLanding = () => {
    document.body.classList.remove("mode-harmony-hub");
    harmonyPlcDrawer.close();
    document.body.classList.add("is-landing-hero");
    $("#workbench").classList.add("left-collapsed", "right-collapsed");
    $("#empty-state").classList.remove("is-hidden");
    saved("就绪");
  };
  if (requestedProject) {
    void preloadHeroManifest().catch(() => {});
    const loaded = ((await _v16TopPrefetch) as Project | null) || (await api<Project>(`/projects/${requestedProject}`));
    if (
      !requestedView &&
      !params.has("debug") &&
      (loaded.plan.rooms.length > 0 || loaded.plan.furniture.length > 0)
    ) {
      setView("3d", false);
    }
    await open(loaded);
  } else if (requestedExample) {
    await examples(requestedExample);
  } else {
    // Fresh visit: ultra-minimalist architectural hero landing (no forced heavy scene or modal popup!)
    enterMinimalLanding();
  }
} catch (e) {
  fail(e);
}
setTimeout(() => {
  renderCatalog();
  void preloadHeroManifest()
    .then(() => renderCatalog($<HTMLInputElement>("#catalog-search")?.value || ""))
    .catch(() => {});
}, 100);


enableRailResizer(
  document.getElementById("agent-rail"),
  "left",
  "--left-rail-w",
  "actiscape-left-rail-w",
  260,
  540,
  () => {
    planView.resize();
    three.resize();
  },
);
enableRailResizer(
  document.getElementById("context-panel"),
  "right",
  "--right-rail-w",
  "actiscape-right-rail-w",
  270,
  540,
  () => {
    planView.resize();
    three.resize();
  },
);

document.getElementById("topbar-ai-render")?.addEventListener("click", () => safetyTwinPlugin?.overlay?.hide?.(), true);
