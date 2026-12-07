import * as THREE from "three";
import { post } from "../api.js";
import type { Plan, Project } from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";
import { enhanceStudioModal } from "../ui/window-chrome.js";

export interface RemyPluginOptions {
  three: ThreeView;
  getProject: () => Project | undefined;
  openProject: (proj: Project) => Promise<void>;
  setView3D: () => void;
  setXauActive: (on: boolean) => void;
  triggerAutoHeal: () => Promise<void>;
  openProposalBook: (initialChapter?: string) => void;
  notifyMessage: (msg: string) => void;
}

type RemyViewStage = "splat" | "slice_obb" | "structured_3d";

const SPLAT_VERT = `
attribute float aScale;
attribute float aOpacity;
varying vec3 vColor;
varying float vOpacity;
varying float vAnisoAngle;
void main() {
  float hShade = clamp(0.88 + position.y * 0.065, 0.84, 1.08);
  vColor = color * hShade;
  vOpacity = aOpacity;
  vAnisoAngle = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453) * 3.14159;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.35, -mvPosition.z);
  gl_PointSize = clamp(aScale * 1480.0 / dist, 4.5, 52.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const SPLAT_FRAG = `
uniform float uGlobalAlpha;
varying vec3 vColor;
varying float vOpacity;
varying float vAnisoAngle;
void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float c = cos(vAnisoAngle);
  float s = sin(vAnisoAngle);
  vec2 euv = vec2(c * uv.x - s * uv.y, (s * uv.x + c * uv.y) * 1.32);
  float r2 = dot(euv, euv) * 4.0;
  if (r2 > 1.0) discard;
  float gauss = exp(-2.35 * r2);
  float alpha = gauss * vOpacity * uGlobalAlpha;
  if (alpha < 0.02) discard;
  vec3 lit = vColor + vec3(0.035) * (1.0 - r2);
  gl_FragColor = vec4(clamp(lit, 0.0, 1.0), alpha);
}
`;

const REMY_CSS = `
.remy-backdrop {
  position: fixed; inset: 0; z-index: 1280;
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center; padding: 18px;
}
.remy-backdrop[hidden] { display: none !important; }
.remy-modal {
  width: min(92vw, 940px);
  max-height: min(90vh, 760px);
  background: #ffffff;
  border-radius: 18px;
  border: 1px solid rgba(15, 118, 110, 0.24);
  box-shadow: 0 28px 75px rgba(2, 6, 23, 0.38);
  overflow: hidden;
  color: #0f172a;
  display: flex; flex-direction: column;
}
.remy-head {
  padding: 16px 22px;
  background: linear-gradient(135deg, #0f172a 0%, #134e4a 100%);
  color: #f8fafc;
  display: flex; align-items: center; gap: 12px; flex-shrink: 0;
}
.remy-head-title { flex: 1; min-width: 0; }
.remy-head .as-win-controls { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
.remy-head-title h2 { margin: 3px 0 0; font-size: 18px; font-weight: 800; color: #ffffff; }
.remy-eyebrow {
  font-size: 11px; font-weight: 700; letter-spacing: 0.08em;
  color: #5eead4; text-transform: uppercase;
}
.remy-close {
  width: 32px; height: 32px; border-radius: 9px;
  border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.1);
  color: #fff; font-size: 18px; cursor: pointer;
}
.remy-body { padding: 20px 22px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; flex: 1; min-height: 0; }
.remy-scope-note {
  background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 12px;
  padding: 11px 14px; font-size: 12.5px; line-height: 1.55; color: #134e4a;
}
.remy-grid {
  display: grid; grid-template-columns: 1.12fr 0.88fr; gap: 16px;
}
@media (max-width: 780px) { .remy-grid { grid-template-columns: 1fr; } }
.remy-card {
  border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px;
  background: #f8fafc; display: flex; flex-direction: column; gap: 11px;
}
.remy-card.featured {
  background: linear-gradient(180deg, #f0fdfa 0%, #ffffff 100%);
  border-color: #2dd4bf;
}
.remy-badge-row { display: flex; gap: 6px; flex-wrap: wrap; }
.remy-tag {
  font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px;
  background: #ccfbf1; color: #0f766e;
}
.remy-card h3 { margin: 0; font-size: 15.5px; color: #0f172a; }
.remy-card p { margin: 0; font-size: 12.5px; color: #475569; line-height: 1.55; }
.remy-spec-list {
  margin: 0; padding-left: 17px; font-size: 12px; color: #334155; display: flex; flex-direction: column; gap: 4px;
}
.remy-btn {
  margin-top: auto; padding: 10px 14px; border-radius: 10px; border: 1px solid #cbd5e1;
  background: #ffffff; color: #0f172a; font-weight: 700; font-size: 13px;
  cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
}
.remy-btn.primary {
  background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
  color: #ffffff; border: 0; box-shadow: 0 8px 20px -6px rgba(13, 148, 136, 0.55);
}
.remy-btn.primary:hover { filter: brightness(1.05); }
.remy-dropzone {
  border: 1.5px dashed #94a3b8; border-radius: 11px; padding: 16px 12px;
  text-align: center; background: #ffffff; cursor: pointer; transition: all 0.15s ease;
}
.remy-dropzone:hover, .remy-dropzone.dragover {
  border-color: #0d9488; background: #f0fdfa;
}
.remy-input {
  padding: 7px 10px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 12.5px; width: 100%;
}

/* Floating 3-State Stage Switcher positioned strictly inside safe 3D stage zone */
#remy-stage-bar {
  position: fixed;
  top: 146px;
  left: 50vw;
  transform: translateX(-50%);
  z-index: 48;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  max-width: calc(100vw - 64px);
  padding: 6px 11px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(45, 212, 191, 0.48);
  box-shadow: 0 14px 32px rgba(2, 6, 23, 0.50);
  color: #f8fafc;
  font-size: 11.5px;
  pointer-events: auto;
}
#remy-stage-bar::-webkit-scrollbar { display: none; }
#remy-stage-bar[hidden],
body.is-landing-hero #remy-stage-bar {
  display: none !important;
}
.remy-sb-kicker {
  font-weight: 800; color: #5eead4; padding: 0 6px 0 4px; font-size: 11.5px; white-space: nowrap;
}
.remy-sb-step {
  appearance: none; border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(30, 41, 59, 0.8); color: #cbd5e1;
  padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 600;
  cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: all 0.15s ease;
}
.remy-sb-step.active {
  background: linear-gradient(135deg, #0d9488, #0f766e);
  border-color: #5eead4; color: #ffffff;
}
.remy-sb-act {
  appearance: none; border: 1px solid #fca5a5;
  background: #dc2626; color: #ffffff;
  padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 700;
  cursor: pointer; white-space: nowrap; flex-shrink: 0;
}
.remy-sb-act.dossier {
  background: #0284c7; border-color: #7dd3fc;
}
.remy-sb-close {
  appearance: none; border: 0; background: transparent; color: #94a3b8;
  font-size: 16px; line-height: 1; cursor: pointer; padding: 0 4px;
}
`;

function makeObbTagSprite(title: string, sub: string, isHazard: boolean): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 520;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = isHazard ? "rgba(153, 27, 27, 0.92)" : "rgba(15, 23, 42, 0.90)";
  ctx.beginPath();
  ctx.roundRect(10, 8, 500, 80, 16);
  ctx.fill();
  ctx.strokeStyle = isHazard ? "#fca5a5" : "#38bdf8";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 22px 'Noto Sans SC', sans-serif";
  ctx.fillText(title, 26, 40, 468);
  ctx.fillStyle = isHazard ? "#fecaca" : "#bae6fd";
  ctx.font = "500 17px 'Noto Sans SC', sans-serif";
  ctx.fillText(sub, 26, 69, 468);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.05, 0.38, 1);
  sp.renderOrder = 32;
  return sp;
}

export function initRemy3dgsPlugin(opts: RemyPluginOptions) {
  if (!document.getElementById("remy-3dgs-css")) {
    const st = document.createElement("style");
    st.id = "remy-3dgs-css";
    st.textContent = REMY_CSS;
    document.head.appendChild(st);
  }

  const rootGroup = new THREE.Group();
  rootGroup.name = "actiscape-remy-3dgs-group";
  rootGroup.visible = false;
  opts.three.scene.add(rootGroup);

  const splatGroup = new THREE.Group();
  const sliceObbGroup = new THREE.Group();
  rootGroup.add(splatGroup, sliceObbGroup);

  let splatShaderMat: THREE.ShaderMaterial | null = null;
  let activeProjectId = "";
  let currentStage: RemyViewStage = "structured_3d";
  let busy = false;

  // Modal DOM
  const backdrop = document.createElement("div");
  backdrop.className = "remy-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="remy-modal" role="dialog" aria-label="华为鸿蒙 Remy 单房间 3DGS 存量改造工作台">
      <div class="remy-head">
        <div class="remy-head-title">
          <div class="remy-eyebrow">HarmonyOS 6 Spatial Recon Kit × Huawei Cloud AgentArts</div>
          <h2>华为鸿蒙 Remy 单房间 3DGS 存量快检与结构化孪生</h2>
        </div>
        <button type="button" class="remy-close" id="remy-modal-close" aria-label="关闭">×</button>
      </div>
      <div class="remy-body">
        <div class="remy-scope-note">
          <strong>工程严谨边界说明（单房间方案级快检 ±35mm）：</strong>手机端侧 Remy 扫描的 3DGS 擅长零门槛还原无图纸旧房视觉现状，但本身是一团粘连点云（不可单独移柜、不可算碰撞与抗震，且测不出承重墙真实厚度）。本模块限定针对<strong>单间存量改造房间</strong>，截取离地 <code>1.2m - 2.1m</code> 净高点云水平切片避开地面家具遮挡拟合四壁轮廓（墙厚按国标 <code>240mm</code> 推定），并由 AgentArts 1:1 匹配高精刚体 GLB 家具，一键衔接 XAU 隐患自愈与《全案交付方案书》。
        </div>
        <div class="remy-grid">
          <div class="remy-card featured">
            <div class="remy-badge-row">
              <span class="remy-tag">内置标准 3DGS .ply 实景包</span>
              <span class="remy-tag">含 4 类典型适老/防震隐患</span>
            </div>
            <h3>独居长辈存量旧卧室（套内净面积 20.6㎡ / 建面 22.9㎡ | 9,890 高斯椭球点）</h3>
            <p>模拟子女使用华为 Mate/Pura（HarmonyOS 6 Remy）绕父母老卧室环拍 5 分钟导出的标准二进制 <code>.ply</code> 文件。转换后自动暴露老房中「旧茶几卡死轮椅回转、高衣柜挡门碰撞、高柜无墙锚地震砸床、遮挡 60GHz 雷达盲区」四大隐患。</p>
            <ul class="remy-spec-list">
              <li>点云净高切片：<code>z ∈ [1.20m, 2.10m]</code> 共线补齐被高柜遮挡东墙</li>
              <li>支持视口三态切换：原始 3DGS 点云 ↔ 净高激光切片与 OBB 框 ↔ 独立 3D 物体场景</li>
            </ul>
            <button type="button" class="remy-btn primary" id="remy-run-builtin">载入鸿蒙 Remy 老人房 .ply 并转换 3D 物体 →</button>
          </div>
          <div class="remy-card">
            <div class="remy-badge-row">
              <span class="remy-tag" style="background:#e0f2fe;color:#0369a1;">真机标准格式直通</span>
            </div>
            <h3>上传外部真机 Remy / KIRI 3DGS (.ply)</h3>
            <p>支持鸿蒙 6「文件管理」导出的 <code>saveToPLY</code> 标准 ASCII 或 Binary Little-Endian <code>.ply</code> 高斯文件，实时运行净高切片拟墙与三维聚类包围盒解构。</p>
            <input type="text" class="remy-input" id="remy-custom-name" placeholder="输入改造房间名称（如：家里长辈次卧适老改造）" value="长辈存量卧室适老改造" />
            <div class="remy-dropzone" id="remy-dropzone">
              <strong style="display:block;font-size:13px;color:#0f172a;margin-bottom:4px;">点击选择或拖入 .ply 三维高斯文件</strong>
              <span style="font-size:11.5px;color:#64748b;" id="remy-file-label">支持标准 3DGS .ply（最大 50MB）</span>
              <input type="file" id="remy-ply-file" accept=".ply" hidden />
            </div>
            <button type="button" class="remy-btn" id="remy-run-upload" disabled>上传 .ply 并执行净高切片转 3D</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const modalEl = backdrop.querySelector<HTMLElement>(".remy-modal");
  if (modalEl) {
    enhanceStudioModal(modalEl, {
      headerEl: modalEl.querySelector<HTMLElement>(".remy-head"),
      closeBtnEl: modalEl.querySelector<HTMLElement>("#remy-modal-close"),
      minWidth: 560,
      minHeight: 420,
    });
  }

  // Floating 3-State Stage Bar inside #viewport
  const stageBar = document.createElement("div");
  stageBar.id = "remy-stage-bar";
  stageBar.hidden = true;
  stageBar.innerHTML = `
    <span class="remy-sb-kicker">Remy 3DGS</span>
    <button type="button" class="remy-sb-step" data-remy-stage="splat">① 原始点云</button>
    <button type="button" class="remy-sb-step" data-remy-stage="slice_obb">② 1.2-2.1m切片+OBB</button>
    <button type="button" class="remy-sb-step active" data-remy-stage="structured_3d">③ 独立3D场景</button>
    <button type="button" class="remy-sb-act" id="remy-sb-heal">⚡ 一键自愈</button>
    <button type="button" class="remy-sb-act dossier" id="remy-sb-dossier">📄 A-07方案书</button>
    <button type="button" class="remy-sb-close" id="remy-sb-hide" title="收起三态切换条" style="flex-shrink:0;">×</button>
  `;
  document.body.appendChild(stageBar);

  function syncStageBarSafeBounds() {
    if (stageBar.hidden) return;
    const vp = document.getElementById("viewport");
    if (vp?.dataset.mode === "2d") {
      stageBar.style.display = "none";
      return;
    }
    stageBar.style.display = "flex";
    const leftRail = document.getElementById("agent-rail");
    const rightRail = document.getElementById("context-panel");
    const toolbar = document.querySelector<HTMLElement>(".stage-toolbar");
    const guide = document.getElementById("workflow-guide-strip");

    let safeLeft = 18;
    if (leftRail) {
      const r = leftRail.getBoundingClientRect();
      if (r.width > 20 && r.right > 20 && r.left >= -5) safeLeft = Math.max(safeLeft, r.right + 14);
    }
    let safeRight = window.innerWidth - 18;
    if (rightRail) {
      const r = rightRail.getBoundingClientRect();
      if (r.width > 20 && r.left < window.innerWidth - 20) safeRight = Math.min(safeRight, r.left - 14);
    }
    let safeTop = 112;
    if (toolbar) {
      const tr = toolbar.getBoundingClientRect();
      if (tr.height > 0) safeTop = Math.max(safeTop, tr.bottom + 8);
    }
    if (guide && !guide.hidden) {
      const gr = guide.getBoundingClientRect();
      if (gr.height > 0 && gr.bottom > 40) safeTop = Math.max(safeTop, gr.bottom + 8);
    }
    const availW = Math.max(300, safeRight - safeLeft);
    const centerX = (safeLeft + safeRight) / 2;
    stageBar.style.top = `${Math.round(safeTop)}px`;
    stageBar.style.left = `${Math.round(centerX)}px`;
    stageBar.style.maxWidth = `${Math.round(availW)}px`;
    window.dispatchEvent(new CustomEvent("actiscape:remy-bar-layout"));
  }

  window.addEventListener("resize", syncStageBarSafeBounds);
  const wbEl = document.getElementById("workbench");
  if (wbEl) {
    new MutationObserver(() => {
      syncStageBarSafeBounds();
      setTimeout(syncStageBarSafeBounds, 90);
    }).observe(wbEl, { attributes: true, attributeFilter: ["class", "style"] });
  }
  const vpEl = document.getElementById("viewport");
  if (vpEl) {
    new MutationObserver(syncStageBarSafeBounds).observe(vpEl, { attributes: true, attributeFilter: ["data-mode"] });
  }

  function disposeGroup(grp: THREE.Group) {
    grp.traverse((o: any) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m: any) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    grp.clear();
  }

  function build3dSplatAndSliceVisuals(
    compactSplats: Array<[number, number, number, number, number, number, number, number]>,
    slice: any,
    detectedObbs: any[],
  ) {
    disposeGroup(splatGroup);
    disposeGroup(sliceObbGroup);

    // 1. Gaussian Splat Shader Points
    const n = compactSplats.length;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const scales = new Float32Array(n);
    const opacities = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const [xm, ym, zm, r, g, b, sc, op] = compactSplats[i];
      // Three.js scene uses X = plan.x/1000, Y = height z, Z = plan.y/1000
      positions[i * 3] = xm;
      positions[i * 3 + 1] = zm;
      positions[i * 3 + 2] = ym;
      colors[i * 3] = r / 255;
      colors[i * 3 + 1] = g / 255;
      colors[i * 3 + 2] = b / 255;
      scales[i] = sc;
      opacities[i] = op;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aOpacity", new THREE.BufferAttribute(opacities, 1));

    splatShaderMat = new THREE.ShaderMaterial({
      uniforms: { uGlobalAlpha: { value: 0.96 } },
      vertexShader: SPLAT_VERT,
      fragmentShader: SPLAT_FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, splatShaderMat);
    pts.frustumCulled = false;
    splatGroup.add(pts);

    // 2. 1.2m - 2.1m Chest-Height Laser Slice Plane & Fitted Manhattan Wall Loop
    const wm = (slice.roomWidthMm || 5200) / 1000;
    const dm = (slice.roomDepthMm || 4400) / 1000;
    const slicePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(wm + 0.35, dm + 0.35),
      new THREE.MeshBasicMaterial({
        color: "#06b6d4",
        transparent: true,
        opacity: 0.17,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    slicePlane.rotation.x = -Math.PI / 2;
    slicePlane.position.set(wm / 2, 1.65, dm / 2);
    sliceObbGroup.add(slicePlane);

    const wallLoopPts = [
      new THREE.Vector3(0, 1.655, 0),
      new THREE.Vector3(wm, 1.655, 0),
      new THREE.Vector3(wm, 1.655, dm),
      new THREE.Vector3(0, 1.655, dm),
      new THREE.Vector3(0, 1.655, 0),
    ];
    const loopLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(wallLoopPts),
      new THREE.LineBasicMaterial({ color: "#2dd4bf", linewidth: 2 }),
    );
    sliceObbGroup.add(loopLine);

    const wallBanner = makeObbTagSprite(
      `1.2-2.1m 净高水平切片拟墙：${slice.roomWidthMm} × ${slice.roomDepthMm} mm`,
      "滤除 <1.0m 家具杂物与顶棚 | 曼哈顿正交补齐东墙高柜遮挡段 (±35mm)",
      false,
    );
    wallBanner.position.set(wm / 2, 2.45, 0.15);
    sliceObbGroup.add(wallBanner);

    // 3. AgentArts 3D Semantic OBB Wireframes & Staggered Non-Overlapping Hazard Tags
    (detectedObbs || []).forEach((obb: any, obbIdx: number) => {
      const [cxMm, cyMm, czMm] = obb.centerMm;
      const [wMm, dMm, hMm] = obb.sizeMm;
      const isHaz = Boolean(obb.hazardHint);
      const boxGeo = new THREE.BoxGeometry(wMm / 1000, hMm / 1000, dMm / 1000);
      const edges = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const wire = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: isHaz ? "#ef4444" : "#38bdf8" }),
      );
      wire.position.set(cxMm / 1000, czMm / 1000, cyMm / 1000);
      wire.rotation.y = -((obb.rotDeg || 0) * Math.PI) / 180;
      sliceObbGroup.add(wire);

      const tagY = hMm / 1000 + 0.26 + (obbIdx % 3) * 0.34;
      const leaderPts = [
        new THREE.Vector3(cxMm / 1000, hMm / 1000, cyMm / 1000),
        new THREE.Vector3(cxMm / 1000, tagY - 0.14, cyMm / 1000),
      ];
      sliceObbGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(leaderPts),
          new THREE.LineBasicMaterial({ color: isHaz ? "#fca5a5" : "#7dd3fc" }),
        ),
      );

      const tag = makeObbTagSprite(
        `${obb.label} (${Math.round((obb.confidence || 0.94) * 100)}%)`,
        obb.hazardHint || `三维包围盒 ${wMm}×${dMm}×${hMm}mm -> 匹配高精 GLB`,
        isHaz,
      );
      tag.position.set(cxMm / 1000, tagY, cyMm / 1000);
      sliceObbGroup.add(tag);
    });
  }

  function applyStage(stage: RemyViewStage) {
    currentStage = stage;
    stageBar.querySelectorAll<HTMLButtonElement>("[data-remy-stage]").forEach((b) => {
      b.classList.toggle("active", b.dataset.remyStage === stage);
    });

    const anyThree = opts.three as any;
    if (stage === "splat") {
      anyThree.highlight?.(undefined);
      if (anyThree.gizmo) anyThree.gizmo.visible = false;
      rootGroup.visible = true;
      splatGroup.visible = true;
      sliceObbGroup.visible = false;
      if (splatShaderMat) splatShaderMat.uniforms.uGlobalAlpha.value = 0.96;
      opts.three.root.visible = false;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = false);
      opts.setXauActive(false);
    } else if (stage === "slice_obb") {
      anyThree.highlight?.(undefined);
      if (anyThree.gizmo) anyThree.gizmo.visible = false;
      rootGroup.visible = true;
      splatGroup.visible = true;
      sliceObbGroup.visible = true;
      if (splatShaderMat) splatShaderMat.uniforms.uGlobalAlpha.value = 0.38;
      opts.three.root.visible = false;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = false);
      opts.setXauActive(false);
    } else {
      rootGroup.visible = false;
      opts.three.root.visible = true;
      anyThree.setGroundFloorVisible?.(true);
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = true);
      opts.setXauActive(true);
      anyThree.resize?.();
      requestAnimationFrame(() => {
        if (currentStage === "structured_3d") {
          opts.three.root.visible = true;
          anyThree.setGroundFloorVisible?.(true);
          opts.three.invalidate();
        }
      });
      setTimeout(() => {
        if (currentStage === "structured_3d") {
          opts.three.root.visible = true;
          anyThree.resize?.();
          opts.three.invalidate();
        }
      }, 90);
      setTimeout(() => {
        if (currentStage === "structured_3d") opts.three.invalidate();
      }, 240);
    }
    syncStageBarSafeBounds();
    opts.three.invalidate();
  }

  function restoreNormal3DIfLeftProject(newProjId?: string) {
    if (activeProjectId && newProjId && newProjId !== activeProjectId) {
      activeProjectId = "";
      stageBar.hidden = true;
      rootGroup.visible = false;
      opts.three.root.visible = true;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = true);
    }
  }

  async function executeReconstruction(payload: { useBuiltinSample?: boolean; plyBase64?: string; roomName?: string }) {
    if (busy) return;
    busy = true;
    const btnBuiltin = backdrop.querySelector<HTMLButtonElement>("#remy-run-builtin")!;
    const btnUpload = backdrop.querySelector<HTMLButtonElement>("#remy-run-upload")!;
    const oldText = btnBuiltin.textContent;
    btnBuiltin.textContent = "正在执行 1.2-2.1m 净高切片拟墙与高精 GLB 孪生…";
    btnBuiltin.disabled = true;
    btnUpload.disabled = true;

    try {
      const res = await post<any>("/remy/reconstruct-room", payload);
      backdrop.hidden = true;
      activeProjectId = res.project.id;
      await opts.openProject(res.project);
      opts.setView3D();
      build3dSplatAndSliceVisuals(res.compactSplats || [], res.slice, res.detectedObbs || []);
      stageBar.hidden = false;
      syncStageBarSafeBounds();
      setTimeout(syncStageBarSafeBounds, 60);
      const healBtn = stageBar.querySelector<HTMLButtonElement>("#remy-sb-heal");
      if (healBtn) {
        healBtn.style.background = "#dc2626";
        healBtn.style.borderColor = "#fca5a5";
      }
      if (healBtn) {
        healBtn.hidden = false;
        healBtn.textContent = `⚡ 一键自愈 (${res.initialHazards || 4}类隐患)`;
      }

      // Play a crisp 2.6-second visual reveal: Stage 1 (3DGS) -> Stage 2 (Slice + OBB) -> Stage 3 (Structured 3D Objects)
      applyStage("splat");
      opts.notifyMessage(
        `已载入鸿蒙 Remy 3DGS 点云（${res.slice.totalSplatCount} 点），正在执行 1.2-2.1m 净高切片解构…`,
      );
      setTimeout(() => {
        if (activeProjectId === res.project.id) {
          applyStage("slice_obb");
          opts.notifyMessage(
            `净高切片拟墙完成（${res.slice.roomWidthMm}×${res.slice.roomDepthMm}mm），识别 ${res.detectedObbs.length} 件存量家具与 ${res.initialHazards} 处适老/防震隐患`,
          );
        }
      }, 1150);
      setTimeout(() => {
        if (activeProjectId === res.project.id) {
          applyStage("structured_3d");
          opts.notifyMessage(
            "已转换为可独立编辑、可开关门、可物理验真的高精 3D 物体场景（上方可随时回看 3DGS 点云与切片态）",
          );
        }
      }, 2500);
    } catch (err: any) {
      opts.notifyMessage(`Remy 3DGS 转换失败：${err?.message || String(err)}`);
    } finally {
      busy = false;
      btnBuiltin.textContent = oldText;
      btnBuiltin.disabled = false;
      btnUpload.disabled = !pendingPlyBase64;
    }
  }

  let pendingPlyBase64 = "";
  const fileInput = backdrop.querySelector<HTMLInputElement>("#remy-ply-file")!;
  const dropzone = backdrop.querySelector<HTMLElement>("#remy-dropzone")!;
  const fileLabel = backdrop.querySelector<HTMLElement>("#remy-file-label")!;
  const btnUpload = backdrop.querySelector<HTMLButtonElement>("#remy-run-upload")!;

  const ingestFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      pendingPlyBase64 = String(reader.result || "");
      fileLabel.textContent = `已就绪：${file.name} (${Math.round(file.size / 1024)} KB)`;
      btnUpload.disabled = false;
    };
    reader.readAsDataURL(file);
  };

  dropzone.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    if (fileInput.files?.[0]) ingestFile(fileInput.files[0]);
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer?.files?.[0]) ingestFile(e.dataTransfer.files[0]);
  });

  backdrop.querySelector("#remy-modal-close")?.addEventListener("click", () => {
    backdrop.hidden = true;
  });
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.hidden = true;
  });
  backdrop.querySelector("#remy-run-builtin")?.addEventListener("click", () => {
    void executeReconstruction({ useBuiltinSample: true });
  });
  btnUpload.addEventListener("click", () => {
    if (!pendingPlyBase64) return;
    const rName = (backdrop.querySelector<HTMLInputElement>("#remy-custom-name")?.value || "").trim();
    void executeReconstruction({ plyBase64: pendingPlyBase64, roomName: rName || "鸿蒙 Remy 存量改造房" });
  });

  stageBar.querySelectorAll<HTMLButtonElement>("[data-remy-stage]").forEach((b) => {
    b.addEventListener("click", () => {
      applyStage((b.dataset.remyStage as RemyViewStage) || "structured_3d");
    });
  });
  stageBar.querySelector("#remy-sb-heal")?.addEventListener("click", async () => {
    if (currentStage !== "structured_3d") applyStage("structured_3d");
    await opts.triggerAutoHeal();
    const healBtn = stageBar.querySelector<HTMLButtonElement>("#remy-sb-heal");
    if (healBtn) {
      healBtn.textContent = "✓ 隐患已清零达标";
      healBtn.style.background = "#059669";
      healBtn.style.borderColor = "#6ee7b7";
    }
  });
  stageBar.querySelector("#remy-sb-dossier")?.addEventListener("click", () => {
    if (currentStage !== "structured_3d") applyStage("structured_3d");
    opts.openProposalBook("A-07");
  });
  stageBar.querySelector("#remy-sb-hide")?.addEventListener("click", () => {
    applyStage("structured_3d");
    stageBar.hidden = true;
    window.dispatchEvent(new CustomEvent("actiscape:remy-bar-layout"));
  });

  return {
    openModal: () => {
      backdrop.hidden = false;
    },
    launchBuiltinQuickDemo: () => executeReconstruction({ useBuiltinSample: true }),
    setStage: applyStage,
    onProjectOpened: (proj?: Project) => restoreNormal3DIfLeftProject(proj?.id),
  };
}
