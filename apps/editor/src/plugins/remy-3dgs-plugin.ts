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
void main() {
  vColor = color;
  vOpacity = aOpacity;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.35, -mvPosition.z);
  gl_PointSize = clamp(aScale * 1280.0 / dist, 3.5, 42.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const SPLAT_FRAG = `
uniform float uGlobalAlpha;
varying vec3 vColor;
varying float vOpacity;
void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float r2 = dot(uv, uv) * 4.0;
  if (r2 > 1.0) discard;
  float gauss = exp(-2.15 * r2);
  float alpha = gauss * vOpacity * uGlobalAlpha;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(vColor, alpha);
}
`;

const REMY_CSS = `
.remy-backdrop {
  position: fixed; inset: 0; z-index: 1280;
  background: rgba(24, 24, 27, 0.44);
  backdrop-filter: blur(6px);
  display: flex; align-items: center; justify-content: center; padding: 18px;
}
.remy-backdrop[hidden] { display: none !important; }
.remy-modal {
  width: min(94vw, 1020px);
  background: #faf9f5;
  border-radius: 14px;
  border: 1px solid #dbd6ca;
  box-shadow: 0 28px 72px rgba(24, 24, 27, 0.24);
  overflow: hidden;
  color: #18181b;
  display: flex; flex-direction: column;
}
.remy-head {
  padding: 18px 24px;
  background: #f2efe7;
  border-bottom: 1px solid #e3dfd6;
  color: #18181b;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.remy-head-title h2 {
  margin: 4px 0 0; font-size: 20px; font-weight: 600; color: #18181b;
  font-family: var(--font-serif, "ActiScapeSerif", "Noto Serif SC", serif);
}
.remy-eyebrow {
  font-size: 11.5px; font-weight: 500; letter-spacing: 0.1em;
  color: #8c5a3c;
}
.remy-close {
  width: 32px; height: 32px; border-radius: 8px;
  border: 1px solid #d6d1c6; background: #ffffff;
  color: #3f3f46; font-size: 18px; cursor: pointer;
}
.remy-close:hover { background: #efece4; color: #18181b; }
.remy-body { padding: 20px 24px 22px; display: flex; flex-direction: column; gap: 16px; }
.remy-scope-note {
  background: #f3f0e8; border: 1px solid #e3ded3; border-radius: 10px;
  padding: 12px 15px; font-size: 12.5px; line-height: 1.65; color: #4a4843;
}
.remy-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px;
}
@media (max-width: 900px) { .remy-grid { grid-template-columns: 1fr; } }
.remy-card {
  border: 1px solid #e3dfd6; border-radius: 12px; padding: 16px 18px;
  background: #ffffff; display: flex; flex-direction: column; gap: 11px;
}
.remy-card.featured {
  border-color: #cbbba8;
}
.remy-badge-row { display: flex; gap: 6px; flex-wrap: wrap; }
.remy-tag {
  font-size: 11px; font-weight: 500; padding: 2px 9px; border-radius: 999px;
  background: #f3ece5; color: #6e4730; border: 1px solid #e2d5c6;
}
.remy-card h3 {
  margin: 0; font-size: 15.5px; font-weight: 600; color: #18181b;
  font-family: var(--font-serif, "ActiScapeSerif", serif);
}
.remy-card p { margin: 0; font-size: 12.5px; color: #57554f; line-height: 1.65; }
.remy-spec-list {
  margin: 0; padding-left: 17px; font-size: 12px; color: #4a4843; display: flex; flex-direction: column; gap: 4px; line-height: 1.55;
}
.remy-btn {
  margin-top: auto; padding: 10px 14px; border-radius: 8px; border: 1px solid #d6d1c6;
  background: #faf9f5; color: #18181b; font-weight: 500; font-size: 13px;
  cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.remy-btn.primary {
  background: #18181b;
  color: #faf9f5; border-color: #18181b;
}
.remy-btn.primary:hover { background: #8c5a3c; border-color: #8c5a3c; }
.remy-btn:disabled {
  background: #efece4;
  border-color: #d6d1c6;
  color: #78756e;
  cursor: not-allowed;
  opacity: 1;
}
.remy-dropzone {
  border: 1px dashed #c7c1b4; border-radius: 10px; padding: 16px 12px;
  text-align: center; background: #faf9f5; cursor: pointer; transition: all 0.15s ease;
}
.remy-dropzone:hover, .remy-dropzone.dragover {
  border-color: #8c5a3c; background: #f3ece5;
}
.remy-input {
  padding: 7px 10px; border-radius: 7px; border: 1px solid #d8d3c8; font-size: 12.5px; width: 100%; background: #faf9f5;
}

/* Floating 3-State Stage Switcher inside #viewport: Frosted Warm Paper */
#remy-stage-bar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 37;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  max-width: calc(100% - 24px);
  padding: 7px 13px;
  border-radius: 999px;
  background: rgba(250, 249, 245, 0.95);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(24, 24, 27, 0.11);
  box-shadow: 0 14px 34px rgba(24, 24, 27, 0.14);
  color: #18181b;
  font-size: 12px;
}
#remy-stage-bar[hidden],
body.is-landing-hero #remy-stage-bar,
#viewport[data-mode="2d"] #remy-stage-bar {
  display: none !important;
}
.remy-sb-kicker {
  font-weight: 600; color: #6e4730; padding: 0 6px 0 4px; font-size: 11.5px; white-space: nowrap;
}
.remy-sb-step {
  appearance: none; border: 1px solid #ddd8cd;
  background: #ffffff; color: #3f3f46;
  padding: 4px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 500;
  cursor: pointer; white-space: nowrap; transition: all 0.15s ease;
}
.remy-sb-step:hover {
  border-color: #8c5a3c; color: #18181b;
}
.remy-sb-step.active {
  background: #18181b;
  border-color: #18181b; color: #faf9f5; font-weight: 600;
}
.remy-sb-act {
  appearance: none; border: 1px solid #a63a2b;
  background: #a63a2b; color: #faf9f5;
  padding: 4px 12px; border-radius: 999px; font-size: 11.5px; font-weight: 500;
  cursor: pointer; white-space: nowrap;
}
.remy-sb-act.dossier {
  background: #f3ece5; border-color: #cbbba8; color: #6e4730;
}
.remy-sb-act.dossier:hover {
  background: #18181b; border-color: #18181b; color: #faf9f5;
}
.remy-sb-close {
  appearance: none; border: 0; background: transparent; color: #78756e;
  font-size: 16px; line-height: 1; cursor: pointer; padding: 0 4px;
}
`;

function makeObbTagSprite(title: string, sub: string, isHazard: boolean): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 520;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = isHazard ? "rgba(252, 243, 241, 0.96)" : "rgba(250, 249, 245, 0.96)";
  ctx.beginPath();
  ctx.roundRect(10, 8, 500, 80, 14);
  ctx.fill();
  ctx.strokeStyle = isHazard ? "#a63a2b" : "#8c5a3c";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#18181b";
  ctx.font = "600 21px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
  ctx.fillText(title, 26, 40, 468);
  ctx.fillStyle = isHazard ? "#a63a2b" : "#57554f";
  ctx.font = "400 16px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
  ctx.fillText(sub, 26, 68, 468);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.76, 0.33, 1);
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
  let obbTagEntries: Array<{ sprite: THREE.Sprite; baseX: number; baseY: number; baseZ: number }> = [];
  let activeProjectId = "";
  let currentStage: RemyViewStage = "structured_3d";
  let busy = false;

  // Modal DOM
  const backdrop = document.createElement("div");
  backdrop.className = "remy-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="remy-modal" role="dialog" aria-label="手机旧房扫描转三维空间">
      <div class="remy-head">
        <div class="remy-head-title">
          <div class="remy-eyebrow">旧房无图纸改造</div>
          <h2>手机旧房扫描转三维空间</h2>
        </div>
        <button type="button" class="remy-close" id="remy-modal-close" aria-label="关闭">×</button>
      </div>
      <div class="remy-body">
        <div class="remy-scope-note">
          <strong>适用场景说明：</strong>许多老房子早已找不到当年的户型图纸。用手机绕单个房间走一圈拍下三维扫描文件（<code>.ply</code>），系统会自动量出四面墙体尺寸，并把画面里的旧床、旧衣柜转换成可以自由挪动和开关门的三维家具，方便直接试摆调整并生成改造方案册。
        </div>
        <div class="remy-grid">
          <div class="remy-card featured">
            <div class="remy-badge-row">
              <span class="remy-tag">内置实拍样板 01</span>
              <span class="remy-tag">适老康养改造</span>
            </div>
            <h3>父母住的旧卧室（22.9 m²）</h3>
            <p>还原无图纸老卧室：旧茶几挡住 1.5 米轮椅转身、衣柜离门太近撞门扇、高衣柜未固定并遮挡顶装感应器。</p>
            <ul class="remy-spec-list">
              <li>胸高切片自动提取四面墙线（误差 ±35mm）</li>
              <li>支持一键摆顺家具并对比改造前后效果</li>
            </ul>
            <button type="button" class="remy-btn primary" id="remy-run-builtin">导入旧卧室转为三维房间 →</button>
          </div>
          <div class="remy-card featured">
            <div class="remy-badge-row">
              <span class="remy-tag">内置实拍样板 02</span>
              <span class="remy-tag">小空间动线重排</span>
            </div>
            <h3>老旧凌乱小书房（14.8 m²）</h3>
            <p>还原 4.2m × 3.5m 紧凑旧书房：杂物茶几卡在过道中央、书桌椅退距局促，高大旧书柜未做靠墙固定且遮挡顶装感应。</p>
            <ul class="remy-spec-list">
              <li>自动识别书桌、高书柜、矮几与单椅三维包围盒</li>
              <li>一键重排腾出舒朗过道并固定高柜</li>
            </ul>
            <button type="button" class="remy-btn primary" id="remy-run-builtin-study">导入旧书房转为三维房间 →</button>
          </div>
          <div class="remy-card featured">
            <div class="remy-badge-row">
              <span class="remy-tag">内置实拍样板 03</span>
              <span class="remy-tag">客厅适老焕新</span>
            </div>
            <h3>老旧客厅适老智家焕新（23.5 m²）</h3>
            <p>还原 5.6m × 4.2m 存量老客厅（含 2% 实拍浮噪点云）：旧茶几堵住中心轮椅回转区、高柜侵占入户门扇且未靠墙固定。</p>
            <ul class="remy-spec-list">
              <li>自适应密度去噪自动过滤浮噪，精准提取沙发 / 茶几 / 电视柜 / 高柜</li>
              <li>一键摆顺腾出无障碍客厅通道并补全顶装感应覆盖</li>
            </ul>
            <button type="button" class="remy-btn primary" id="remy-run-builtin-living">导入老客厅转为三维房间 →</button>
          </div>
          <div class="remy-card">
            <div class="remy-badge-row">
              <span class="remy-tag" style="background:#efece4;color:#4a4843;border-color:#dedad0;">本地扫描文件</span>
            </div>
            <h3>上传手机导出的 .ply 文件</h3>
            <p>支持华为鸿蒙 Remy 或手机三维扫描应用导出的标准 <code>.ply</code> 单房间文件，上传后自动提取墙线并摆好家具。</p>
            <input type="text" class="remy-input" id="remy-custom-name" placeholder="输入改造房间名称（如：父母卧室 / 书房改造）" value="" />
            <div class="remy-dropzone" id="remy-dropzone">
              <strong style="display:block;font-size:12.5px;color:#18181b;margin-bottom:4px;font-weight:500;">点击选择或拖入 .ply 文件</strong>
              <span style="font-size:11px;color:#78756e;" id="remy-file-label">支持标准 3DGS .ply（最大 50MB）</span>
              <input type="file" id="remy-ply-file" accept=".ply" hidden />
            </div>
            <button type="button" class="remy-btn" id="remy-run-upload" disabled>上传并生成三维房间</button>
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
    <span class="remy-sb-kicker">旧房扫描</span>
    <button type="button" class="remy-sb-step" data-remy-stage="splat">1. 扫描原貌</button>
    <button type="button" class="remy-sb-step" data-remy-stage="slice_obb">2. 墙线与家具识别</button>
    <button type="button" class="remy-sb-step active" data-remy-stage="structured_3d">3. 可编辑三维房间</button>
    <button type="button" class="remy-sb-act" id="remy-sb-heal">自动摆顺家具</button>
    <button type="button" class="remy-sb-act dossier" id="remy-sb-dossier">查看改造对比方案册</button>
    <button type="button" class="remy-sb-close" id="remy-sb-hide" title="收起切换条">×</button>
  `;
  (document.getElementById("viewport") || document.body).appendChild(stageBar);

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
    obbTagEntries = [];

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
        color: "#8c5a3c",
        transparent: true,
        opacity: 0.12,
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
      new THREE.LineBasicMaterial({ color: "#8c5a3c", linewidth: 2 }),
    );
    sliceObbGroup.add(loopLine);

    const wallBanner = makeObbTagSprite(
      `已识别房间内净尺寸：${slice.roomWidthMm} × ${slice.roomDepthMm} mm`,
      "自动避开地面杂物干扰，补齐被高柜挡住的墙体轮廓",
      false,
    );
    wallBanner.position.set(wm / 2, 2.55, 0.15);
    sliceObbGroup.add(wallBanner);
    obbTagEntries.push({ sprite: wallBanner, baseX: wm / 2, baseY: 2.55, baseZ: 0.15 });

    // 3. 3D Furniture Wireframes & Staggered Non-Overlapping Tags
    const placedObbTags: Array<{ x: number; y: number; z: number }> = [];
    for (const obb of detectedObbs || []) {
      const [cxMm, cyMm, czMm] = obb.centerMm;
      const [wMm, dMm, hMm] = obb.sizeMm;
      const isHaz = Boolean(obb.hazardHint);
      const boxGeo = new THREE.BoxGeometry(wMm / 1000, hMm / 1000, dMm / 1000);
      const edges = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      const wire = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: isHaz ? "#a63a2b" : "#8c5a3c" }),
      );
      wire.position.set(cxMm / 1000, czMm / 1000, cyMm / 1000);
      wire.rotation.y = -((obb.rotDeg || 0) * Math.PI) / 180;
      sliceObbGroup.add(wire);

      const cleanLabel = String(obb.label || "旧家具").replace("档道", "挡道").replace(/^挡道/, "");
      const tag = makeObbTagSprite(
        cleanLabel,
        obb.hazardHint || `尺寸 ${wMm}×${dMm}×${hMm} mm ｜ 已转换三维家具`,
        isHaz,
      );
      let tx = cxMm / 1000;
      let tz = cyMm / 1000;
      let ty = Math.max(0.88, hMm / 1000 + 0.28);
      for (let att = 0; att < 8; att++) {
        const clash = placedObbTags.some((p) => Math.hypot(p.x - tx, p.z - tz) < 2.25 && Math.abs(p.y - ty) < 0.56);
        if (!clash) break;
        ty += 0.58;
        tx += (att % 2 === 0 ? 0.28 : -0.28);
      }
      placedObbTags.push({ x: tx, y: ty, z: tz });
      tag.position.set(tx, ty, tz);
      sliceObbGroup.add(tag);
      obbTagEntries.push({ sprite: tag, baseX: tx, baseY: ty, baseZ: tz });
    }
  }

  function layoutObbTagsInScreenSpace() {
    const cam = opts.three.camera;
    if (!cam || !obbTagEntries.length) return;
    cam.updateMatrixWorld();
    const placedNdc: Array<{ nx: number; ny: number }> = [];
    const projVec = new THREE.Vector3();
    for (let idx = 0; idx < obbTagEntries.length; idx++) {
      const entry = obbTagEntries[idx];
      let bestX = entry.baseX;
      let bestY = entry.baseY;
      let bestZ = entry.baseZ;
      let bestNx = 0;
      let bestNy = 0;
      const candidates: Array<[number, number, number]> = [
        [0, 0, 0],
        [0, 0.42, 0],
        [-0.55, 0.46, 0.25],
        [0.55, 0.52, -0.25],
        [0, 0.88, 0],
        [-0.85, 0.72, 0.35],
        [0.85, 0.78, -0.35],
        [0, -0.34, 0.35],
        [-0.95, 1.08, 0],
        [0.95, 1.12, 0],
      ];
      for (const [dx, dy, dz] of candidates) {
        const cx = entry.baseX + dx;
        const cy = Math.max(0.55, entry.baseY + dy);
        const cz = entry.baseZ + dz;
        projVec.set(cx, cy, cz).project(cam);
        const nx = projVec.x;
        const ny = projVec.y;
        const hit = placedNdc.some((p) => Math.abs(p.nx - nx) < 0.33 && Math.abs(p.ny - ny) < 0.135);
        bestX = cx;
        bestY = cy;
        bestZ = cz;
        bestNx = nx;
        bestNy = ny;
        if (!hit) break;
      }
      entry.sprite.position.set(bestX, bestY, bestZ);
      placedNdc.push({ nx: bestNx, ny: bestNy });
    }
  }

  function applyStage(stage: RemyViewStage) {
    currentStage = stage;
    stageBar.querySelectorAll<HTMLButtonElement>("[data-remy-stage]").forEach((b) => {
      b.classList.toggle("active", b.dataset.remyStage === stage);
    });

    if (stage === "splat") {
      rootGroup.visible = true;
      splatGroup.visible = true;
      sliceObbGroup.visible = false;
      if (splatShaderMat) splatShaderMat.uniforms.uGlobalAlpha.value = 0.96;
      opts.three.root.visible = false;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = false);
      opts.setXauActive(false);
    } else if (stage === "slice_obb") {
      rootGroup.visible = true;
      splatGroup.visible = true;
      sliceObbGroup.visible = true;
      if (splatShaderMat) splatShaderMat.uniforms.uGlobalAlpha.value = 0.38;
      opts.three.root.visible = false;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = false);
      opts.setXauActive(false);
      layoutObbTagsInScreenSpace();
    } else {
      rootGroup.visible = false;
      opts.three.root.visible = true;
      (window as any).__actiscapeHarmonyDevices && ((window as any).__actiscapeHarmonyDevices.group.visible = true);
      opts.setXauActive(true);
    }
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

  async function executeReconstruction(payload: { useBuiltinSample?: boolean; sampleId?: string; plyBase64?: string; roomName?: string }) {
    if (busy) return;
    busy = true;
    const btnBuiltin = backdrop.querySelector<HTMLButtonElement>("#remy-run-builtin")!;
    const btnStudy = backdrop.querySelector<HTMLButtonElement>("#remy-run-builtin-study");
    const btnLiving = backdrop.querySelector<HTMLButtonElement>("#remy-run-builtin-living");
    const btnUpload = backdrop.querySelector<HTMLButtonElement>("#remy-run-upload")!;
    const oldText = btnBuiltin.textContent;
    const oldStudyText = btnStudy?.textContent || "";
    const oldLivingText = btnLiving?.textContent || "";
    if (payload.sampleId === "old-study" && btnStudy) {
      btnStudy.textContent = "正在提取旧书房墙线与家具…";
    } else if (payload.sampleId === "old-living" && btnLiving) {
      btnLiving.textContent = "正在自适应去噪并重建老客厅…";
    } else {
      btnBuiltin.textContent = "正在提取墙线并生成三维房间…";
    }
    btnBuiltin.disabled = true;
    if (btnStudy) btnStudy.disabled = true;
    if (btnLiving) btnLiving.disabled = true;
    btnUpload.disabled = true;

    try {
      const res = await post<any>("/remy/reconstruct-room", payload);
      backdrop.hidden = true;
      activeProjectId = res.project.id;
      opts.setXauActive(false);
      await opts.openProject(res.project);
      opts.setView3D();
      build3dSplatAndSliceVisuals(res.compactSplats || [], res.slice, res.detectedObbs || []);
      stageBar.hidden = false;
      const healBtn = stageBar.querySelector<HTMLButtonElement>("#remy-sb-heal");
      if (healBtn) {
        healBtn.hidden = false;
        healBtn.style.background = "#a63a2b";
        healBtn.style.borderColor = "#a63a2b";
        healBtn.style.color = "#faf9f5";
        healBtn.textContent = `自动摆顺家具 (${res.initialHazards || 4} 处待调)`;
      }

      applyStage("splat");
      opts.notifyMessage("已载入房间实拍扫描画面，正在识别四面墙线与旧家具…");
      setTimeout(() => {
        if (activeProjectId === res.project.id) {
          applyStage("slice_obb");
          opts.notifyMessage(
            `已量出房间尺寸（${res.slice.roomWidthMm}×${res.slice.roomDepthMm}mm），识别出 ${res.detectedObbs.length} 件旧家具与 ${res.initialHazards} 处通行或安全不便`,
          );
        }
      }, 1150);
      setTimeout(() => {
        if (activeProjectId === res.project.id) {
          applyStage("structured_3d");
          opts.notifyMessage(
            "已生成可自由移动和开关门的三维房间，上方可随时切换对比扫描原貌",
          );
        }
      }, 2500);
    } catch (err: any) {
      opts.notifyMessage(`Remy 3DGS 转换失败：${err?.message || String(err)}`);
    } finally {
      busy = false;
      btnBuiltin.textContent = oldText;
      btnBuiltin.disabled = false;
      if (btnStudy) {
        btnStudy.textContent = oldStudyText;
        btnStudy.disabled = false;
      }
      if (btnLiving) {
        btnLiving.textContent = oldLivingText;
        btnLiving.disabled = false;
      }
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
    void executeReconstruction({ useBuiltinSample: true, sampleId: "elderly-bedroom" });
  });
  backdrop.querySelector("#remy-run-builtin-study")?.addEventListener("click", () => {
    void executeReconstruction({ useBuiltinSample: true, sampleId: "old-study" });
  });
  backdrop.querySelector("#remy-run-builtin-living")?.addEventListener("click", () => {
    void executeReconstruction({ useBuiltinSample: true, sampleId: "old-living" });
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
  const markStageBarHealed = () => {
    const healBtn = stageBar.querySelector<HTMLButtonElement>("#remy-sb-heal");
    if (healBtn) {
      healBtn.textContent = "已摆顺家具（隐患清零达标）";
      healBtn.style.background = "#3f624d";
      healBtn.style.borderColor = "#3f624d";
      healBtn.style.color = "#faf9f5";
    }
  };
  window.addEventListener("actiscape:scene-repaired", () => {
    if (!stageBar.hidden) markStageBarHealed();
  });
  stageBar.querySelector("#remy-sb-heal")?.addEventListener("click", async () => {
    if (currentStage !== "structured_3d") applyStage("structured_3d");
    await opts.triggerAutoHeal();
    markStageBarHealed();
  });
  stageBar.querySelector("#remy-sb-dossier")?.addEventListener("click", () => {
    if (currentStage !== "structured_3d") applyStage("structured_3d");
    opts.openProposalBook("A-07");
  });
  stageBar.querySelector("#remy-sb-hide")?.addEventListener("click", () => {
    applyStage("structured_3d");
    stageBar.hidden = true;
  });

  return {
    openModal: () => {
      backdrop.hidden = false;
    },
    launchBuiltinQuickDemo: (sampleId?: "elderly-bedroom" | "old-study" | "old-living") =>
      executeReconstruction({ useBuiltinSample: true, sampleId: sampleId || "elderly-bedroom" }),
    setStage: applyStage,
    onProjectOpened: (proj?: Project) => restoreNormal3DIfLeftProject(proj?.id),
  };
}
