import * as THREE from "three";
import type { Plan } from "../../../../packages/scene-core/src/index.js";
import type { ThreeView } from "../views/three-view.js";

export type HarmonySceneMode = "welcome" | "focus" | "cinema" | "night_care" | "away_guard";

export interface HarmonyDevice3DSpec {
  id: string;
  kind: "control_panel_s2" | "plc_host" | "smart_screen_v5" | "sound_x" | "radar_60g" | "smart_curtain" | "magnetic_track_light";
  name: string;
  model: string;
  floor?: 1 | 2;
  x: number;
  y: number;
  z: number;
  rot?: number;
  roomName?: string;
}

export const HARMONY_SCENE_MODES: Record<
  HarmonySceneMode,
  {
    label: string;
    shortDesc: string;
    kelvin: string;
    curtainOpenRatio: number;
    screenTitle: string;
    screenSubtitle: string;
    screenAccent: string;
    soundWaves: boolean;
    radarEmphasis: boolean;
    lightingMood: "day" | "evening" | "night_sleep";
  }
> = {
  welcome: {
    label: "回家亮灯",
    shortDesc: "4000K 柔和暖白光渐亮｜窗帘拉开 85%｜轻柔背景音乐",
    kelvin: "4000K 暖白",
    curtainOpenRatio: 0.85,
    screenTitle: "欢迎回家｜温暖起居模式",
    screenSubtitle: "室内 23.5°C  |  湿度 48%  |  全屋灯光与窗帘已就绪",
    screenAccent: "#6e4730",
    soundWaves: false,
    radarEmphasis: false,
    lightingMood: "day",
  },
  focus: {
    label: "阅读办公",
    shortDesc: "5000K 清爽护眼照明｜窗帘全开自然采光｜安静免打扰",
    kelvin: "5000K 护眼",
    curtainOpenRatio: 1.0,
    screenTitle: "安静阅读与专注办公",
    screenSubtitle: "5000K 柔和无眩光照明  |  室内安静模式已开启",
    screenAccent: "#524c44",
    soundWaves: false,
    radarEmphasis: false,
    lightingMood: "day",
  },
  cinema: {
    label: "观影暗场",
    shortDesc: "遮光窗帘自动合拢｜灯光调暗至柔和背光｜环绕音响开启",
    kelvin: "2800K 暗场",
    curtainOpenRatio: 0.08,
    screenTitle: "客厅家庭影院模式",
    screenSubtitle: "遮光帘已合拢  |  环绕音响与柔和背光已就位",
    screenAccent: "#7c4d32",
    soundWaves: true,
    radarEmphasis: false,
    lightingMood: "evening",
  },
  night_care: {
    label: "起夜柔光",
    shortDesc: "2700K 床底与地脚柔和夜灯｜夜间下床自动感应照亮去卫生间的路",
    kelvin: "2700K 柔光",
    curtainOpenRatio: 0.12,
    screenTitle: "夜间安心起夜看护",
    screenSubtitle: "顶装看护感应开启中  |  地脚 2700K 柔和夜灯待命",
    screenAccent: "#3f624d",
    soundWaves: false,
    radarEmphasis: true,
    lightingMood: "night_sleep",
  },
  away_guard: {
    label: "离家节能",
    shortDesc: "全屋主灯与电视自动待机｜窗帘合拢防晒｜保持居家看护感应",
    kelvin: "节能待机",
    curtainOpenRatio: 0.05,
    screenTitle: "离家节能与安静值守",
    screenSubtitle: "照明与影音已待机省电  |  全屋门窗与空间看护中",
    screenAccent: "#4a4843",
    soundWaves: false,
    radarEmphasis: true,
    lightingMood: "evening",
  },
};

function makeScreenTexture(title: string, subtitle: string, accent: string, w = 512, h = 288): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0b1322");
  grad.addColorStop(0.55, accent);
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative harmonic rings
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.3, h * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.3, h * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  // Top Huawei HarmonyOS status pill
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.roundRect(26, 22, 198, 34, 17);
  ctx.fill();
  ctx.fillStyle = "#d6b894";
  ctx.beginPath();
  ctx.arc(46, 39, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 18px 'Noto Sans SC', sans-serif";
  ctx.fillText("全屋智能场景", 60, 45);

  // Main title & subtitle
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 30px 'Noto Sans SC', sans-serif";
  ctx.fillText(title, 28, h * 0.56, w - 56);
  ctx.fillStyle = "rgba(241, 245, 249, 0.86)";
  ctx.font = "500 19px 'Noto Sans SC', sans-serif";
  ctx.fillText(subtitle, 28, h * 0.76, w - 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HarmonyDevices3DController {
  private currentFloorMode: "all" | "exploded" | "1" | "2" | 1 | 2 = "all";
  private syncDeferTimer: number | null = null;
  private currentFloorElevM = 3.0;
  public readonly group = new THREE.Group();
  private plcLinesGroup = new THREE.Group();
  private soundWaveRings: Array<{ mesh: THREE.Mesh; baseR: number; phase: number }> = [];
  private screenMats: THREE.MeshStandardMaterial[] = [];
  private panelMats: THREE.MeshStandardMaterial[] = [];
  private currentMode: HarmonySceneMode = "welcome";
  private plcVisible = true;
  private rafId = 0;
  private three: ThreeView;
  private activeDevices: HarmonyDevice3DSpec[] = [];

  constructor(three: ThreeView) {
    (window as any).__actiscapeHarmonyDevices = this;
    this.three = three;
    this.group.name = "actiscape-harmony-devices";
    this.plcLinesGroup.name = "actiscape-harmony-plc-mesh";
    this.group.add(this.plcLinesGroup);
    three.scene.add(this.group);
  }

  public getMode(): HarmonySceneMode {
    return this.currentMode;
  }

  public getDevices(): HarmonyDevice3DSpec[] {
    return this.activeDevices;
  }

  public setPlcMeshVisible(on: boolean) {
    this.plcVisible = on;
    this.plcLinesGroup.visible = on;
    this.three.invalidate();
  }

  public clear() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.soundWaveRings = [];
    this.screenMats = [];
    this.panelMats = [];
    this.activeDevices = [];
    const dispose = (grp: THREE.Group) => {
      grp.traverse((o: any) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m: any) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      grp.clear();
    };
    dispose(this.plcLinesGroup);
    dispose(this.group);
    this.group.add(this.plcLinesGroup);
  }

  public syncFromPlanImmediate(plan: Plan) {
    if (this.syncDeferTimer) {
      window.clearTimeout(this.syncDeferTimer);
      this.syncDeferTimer = null;
    }
    this._syncFromPlanNow(plan);
  }

  public syncFromPlan(plan: Plan) {
    if (this.syncDeferTimer !== null) {
      window.clearTimeout(this.syncDeferTimer);
    }
    this.syncDeferTimer = window.setTimeout(() => {
      this.syncDeferTimer = null;
      this._syncFromPlanNow(plan);
    }, 220);
  }

  private _syncFromPlanNow(plan: Plan) {
    this.clear();
    const rawDevices = ((plan.source as any)?.harmonyDevices || []) as HarmonyDevice3DSpec[];
    const mf = (plan.source as any)?.multiFloor;
    const l2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
    const elevM = ((l2?.elevationMm || 3200) as number) / 1000;
    const isManaged = Boolean((plan.source as any)?.harmonyDevicesManaged);
    const devices: HarmonyDevice3DSpec[] = isManaged
      ? rawDevices
      : rawDevices.length
        ? rawDevices
        : this.inferDefaultDevices(plan);

    this.activeDevices = devices;
    const modeCfg = HARMONY_SCENE_MODES[this.currentMode];
    const screenTex = makeScreenTexture(modeCfg.screenTitle, modeCfg.screenSubtitle, modeCfg.screenAccent, 512, 288);
    const panelTex = makeScreenTexture(`墙面面板｜${modeCfg.label}`, `${modeCfg.kelvin} · 23.5°C`, modeCfg.screenAccent, 320, 180);

    let hostPos: THREE.Vector3 | null = null;
    const nodePositions: THREE.Vector3[] = [];

    for (const dev of devices) {
      const px = dev.x / 1000;
      const floorOffsetM = (dev.floor || 1) === 2 ? elevM : 0;
      const py = floorOffsetM + dev.z / 1000;
      const pz = dev.y / 1000;
      const rotY = -((dev.rot || 0) * Math.PI) / 180;
      const pos = new THREE.Vector3(px, Math.max(0.2, py), pz);

      if (dev.kind === "control_panel_s2") {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.16, 0.022),
          new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.28, metalness: 0.78 }),
        );
        const screenMat = new THREE.MeshStandardMaterial({
          map: panelTex,
          emissive: "#ffffff",
          emissiveMap: panelTex,
          emissiveIntensity: 0.65,
          roughness: 0.18,
        });
        this.panelMats.push(screenMat);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.135), screenMat);
        face.position.z = 0.012;
        g.add(frame, face);
        g.position.set(px, py, pz);
        g.rotation.y = rotY;
        g.userData = { devFloor: dev.floor || 1, baseY: py };
        this.group.add(g);
        nodePositions.push(pos);
      } else if (dev.kind === "plc_host") {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.36, 0.08),
          new THREE.MeshStandardMaterial({ color: "#d1d5db", roughness: 0.3, metalness: 0.65 }),
        );
        const led = new THREE.Mesh(
          new THREE.TorusGeometry(0.036, 0.006, 10, 24),
          new THREE.MeshStandardMaterial({ color: "#c29b70", emissive: "#c29b70", emissiveIntensity: 1.4 }),
        );
        led.position.set(0, 0.07, 0.042);
        g.add(body, led);
        g.position.set(px, py, pz);
        g.rotation.y = rotY;
        g.userData = { devFloor: dev.floor || 1, baseY: py };
        this.group.add(g);
        hostPos = pos;
      } else if (dev.kind === "smart_screen_v5") {
        const g = new THREE.Group();
        const chassis = new THREE.Mesh(
          new THREE.BoxGeometry(1.96, 1.12, 0.036),
          new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.22, metalness: 0.8 }),
        );
        const sMat = new THREE.MeshStandardMaterial({
          map: screenTex,
          emissive: "#ffffff",
          emissiveMap: screenTex,
          emissiveIntensity: 0.75,
          roughness: 0.15,
        });
        this.screenMats.push(sMat);
        const display = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.06), sMat);
        display.position.z = 0.02;
        const haloMat = new THREE.MeshBasicMaterial({
          color: modeCfg.screenAccent,
          transparent: true,
          opacity: this.currentMode === "cinema" ? 0.36 : 0.16,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        haloMat.userData.isAmbilightHalo = true;
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 1.52), haloMat);
        halo.position.z = -0.022;
        g.add(halo, chassis, display);
        g.position.set(px, py, pz);
        g.rotation.y = rotY;
        g.userData = { devFloor: dev.floor || 1, baseY: py };
        this.group.add(g);
        nodePositions.push(pos);
      } else if (dev.kind === "sound_x") {
        const g = new THREE.Group();
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.115, 0.34, 24),
          new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.18, metalness: 0.85 }),
        );
        cyl.position.y = 0.17;
        const glowRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.112, 0.008, 10, 28),
          new THREE.MeshStandardMaterial({ color: "#f59e0b", emissive: "#f59e0b", emissiveIntensity: 1.3 }),
        );
        glowRing.rotation.x = Math.PI / 2;
        glowRing.position.y = 0.24;
        g.add(cyl, glowRing);
        g.position.set(px, py, pz);
        g.userData = { devFloor: dev.floor || 1, baseY: py };
        this.group.add(g);

        // Concentric spatial audio waves (compact so rings never poke outside room walls)
        for (let i = 0; i < 3; i++) {
          const ringGeo = new THREE.RingGeometry(0.14 + i * 0.14, 0.175 + i * 0.14, 48);
          const ringMat = new THREE.MeshBasicMaterial({
            color: this.currentMode === "cinema" ? "#c29b70" : "#9a6b42",
            transparent: true,
            opacity: modeCfg.soundWaves ? 0.78 - i * 0.14 : 0,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.rotation.x = -Math.PI / 2;
          const ry = floorOffsetM + 0.04 + i * 0.015;
          ring.position.set(px, ry, pz);
          ring.userData = { devFloor: dev.floor || 1, baseY: ry, isSoundRing: true, isSafetyOverlay: true };
          ring.visible = modeCfg.soundWaves;
          this.group.add(ring);
          this.soundWaveRings.push({ mesh: ring, baseR: 1 + i * 0.25, phase: i * 2.1 });
        }
        nodePositions.push(pos);
      } else if (dev.kind === "radar_60g") {
        const puck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.095, 0.032, 20),
          new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.3, metalness: 0.25 }),
        );
        puck.position.set(px, py, pz);
        puck.userData = { devFloor: dev.floor || 1, baseY: py };
        this.group.add(puck);
        nodePositions.push(pos);
      }
    }

    // Build sleek PLC powerline mesh topology curves connecting PLC host -> devices
    if (hostPos && nodePositions.length > 0) {
      for (const target of nodePositions) {
        const mid = hostPos.clone().lerp(target, 0.5);
        mid.y = Math.max(hostPos.y, target.y) + 0.35;
        const curve = new THREE.QuadraticBezierCurve3(hostPos, mid, target);
        const pts = curve.getPoints(20);
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: "#9a6b42",
          transparent: true,
          opacity: 0.28,
        });
        const plcLine = new THREE.Line(geo, mat);
        plcLine.userData.isSafetyOverlay = true;
        this.plcLinesGroup.add(plcLine);
      }
    }
    this.plcLinesGroup.visible = this.plcVisible;
    this.applyCurtainAndLightState(this.currentMode, false);
    // animation triggered only on user setSceneMode
    this.three.invalidate();
  }

  private inferDefaultDevices(plan: Plan): HarmonyDevice3DSpec[] {
    const out: HarmonyDevice3DSpec[] = [];
    const tv = plan.furniture.find((f) => String(f.key || "").toLowerCase().includes("tvcabinet"));
    if (tv) {
      out.push({
        id: "auto-tv-v5",
        kind: "smart_screen_v5",
        name: "华为智慧屏 V5 Pro",
        model: "Vision V5 Pro",
        x: tv.x,
        y: tv.y,
        z: Math.max(1250, (tv.h || 500) + 680),
        rot: tv.rot || 0,
      });
      out.push({
        id: "auto-sx-1",
        kind: "sound_x",
        name: "华为 Sound X 空间音频",
        model: "Sound X 2024",
        x: tv.x + 1150,
        y: tv.y + 180,
        z: 0,
      });
    }
    return out;
  }


  public setFloorViewMode(mode: "all" | "exploded" | "1" | "2" | 1 | 2, elevM = 3.0) {
    this.currentFloorMode = mode;
    const m = String(mode);
    const cfg = HARMONY_SCENE_MODES[this.currentMode];
    for (const child of this.group.children) {
      if (child === this.plcLinesGroup) continue;
      const fl = Number(child.userData?.devFloor || 1);
      const baseY = typeof child.userData?.baseY === "number" ? child.userData.baseY : child.position.y;
      if (m === "1") {
        child.visible = fl === 1 && (!child.userData?.isSoundRing || cfg.soundWaves);
        child.position.y = baseY;
      } else if (m === "2") {
        child.visible = fl === 2 && (!child.userData?.isSoundRing || cfg.soundWaves);
        child.position.y = baseY - elevM;
      } else if (m === "exploded") {
        child.visible = !child.userData?.isSoundRing || cfg.soundWaves;
        child.position.y = fl === 2 ? baseY + 2.35 : baseY;
      } else {
        child.visible = !child.userData?.isSoundRing || cfg.soundWaves;
        child.position.y = baseY;
      }
    }
    this.plcLinesGroup.visible = this.plcVisible && (m === "all" || m === "1");
    this.three.invalidate();
  }

  public setSceneMode(mode: HarmonySceneMode) {
    this.currentMode = mode;
    const cfg = HARMONY_SCENE_MODES[mode];
    const screenTex = makeScreenTexture(cfg.screenTitle, cfg.screenSubtitle, cfg.screenAccent, 512, 288);
    const panelTex = makeScreenTexture(`中控屏 S2 · ${cfg.label}`, `${cfg.kelvin} · 23.5°C`, cfg.screenAccent, 320, 180);
    for (const mat of this.screenMats) {
      mat.map?.dispose();
      mat.map = screenTex;
      mat.emissiveMap = screenTex;
      mat.emissiveIntensity = mode === "cinema" ? 1.42 : mode === "night_care" ? 0.96 : mode === "away_guard" ? 0.38 : 0.9;
      mat.needsUpdate = true;
    }
    this.group.traverse((obj: any) => {
      if (obj?.material?.userData?.isAmbilightHalo) {
        obj.material.color.set(cfg.screenAccent);
        obj.material.opacity = mode === "cinema" ? 0.40 : mode === "night_care" ? 0.28 : 0.16;
      }
      if (obj?.userData?.isNightCareStrip) {
        obj.visible = mode === "night_care" || mode === "cinema";
        if (obj.material) {
          obj.material.color.set(mode === "night_care" ? "#fbbf24" : "#f59e0b");
          obj.material.opacity = mode === "night_care" ? 0.76 : 0.38;
        }
      }
    });
    for (const mat of this.panelMats) {
      mat.map?.dispose();
      mat.map = panelTex;
      mat.emissiveMap = panelTex;
      mat.needsUpdate = true;
    }
    for (const r of this.soundWaveRings) {
      r.mesh.visible = cfg.soundWaves;
      const m = r.mesh.material as THREE.MeshBasicMaterial;
      m.color.set(mode === "cinema" ? "#f59e0b" : "#14b8a6");
    }
    this.applyCurtainAndLightState(mode, true);
    this.startSoundAnimationPulse(6500);
    this.three.invalidate();
  }

  private curtainTweenRaf = 0;

  private collectAllCurtainGroups(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const [id, grp] of this.three.furniture.entries()) {
      const f = this.three.plan?.furniture.find((x) => x.id === id);
      if (f && /curtain|sheer/i.test(`${f.key} ${f.type}`)) {
        out.push(grp);
      }
    }
    const mfCtrl = (window as any).__actiscapeMultiFloor3D;
    const upperPlan = mfCtrl?.getUpperPlan?.() as Plan | undefined;
    const upperMap = mfCtrl?.getUpperFurnitureMap?.() as Map<string, THREE.Object3D> | undefined;
    if (upperPlan && upperMap) {
      for (const f2 of upperPlan.furniture || []) {
        if (/curtain|sheer/i.test(`${f2.key} ${f2.type}`)) {
          const g2 = upperMap.get(f2.id);
          if (g2) out.push(g2);
        }
      }
    }
    return out;
  }

  private applyCurtainAndLightState(mode: HarmonySceneMode, animate = true) {
    const cfg = HARMONY_SCENE_MODES[mode];
    const tv = this.three as any;
    const prevSunInt = Number(tv.sunLight?.intensity ?? 1.2);
    const prevSunCol = tv.sunLight?.color ? tv.sunLight.color.clone() : new THREE.Color("#ffffff");
    const prevHemiInt = Number(tv.hemiLight?.intensity ?? 0.8);
    this.three.setLightingMood(cfg.lightingMood);
    const modeLightMap: Record<HarmonySceneMode, { sunInt: number; sunHex: string; hemiInt: number }> = {
      welcome: { sunInt: 1.32, sunHex: "#fff4dc", hemiInt: 0.92 },
      focus: { sunInt: 1.62, sunHex: "#f4f9ff", hemiInt: 1.08 },
      cinema: { sunInt: 0.18, sunHex: "#5b7cfa", hemiInt: 0.24 },
      night_care: { sunInt: 0.14, sunHex: "#ffb259", hemiInt: 0.28 },
      away_guard: { sunInt: 0.42, sunHex: "#94a3b8", hemiInt: 0.36 },
    };
    const ml = modeLightMap[mode] || modeLightMap.welcome;
    const targetSunInt = ml.sunInt;
    const targetSunCol = new THREE.Color(ml.sunHex);
    const targetHemiInt = ml.hemiInt;

    const targetScaleX = Math.max(0.16, 1.0 - cfg.curtainOpenRatio * 0.82);
    const curtains = this.collectAllCurtainGroups();
    if (!animate || !curtains.length) {
      for (const grp of curtains) grp.scale.x = targetScaleX;
      this.three.invalidate();
      return;
    }

    if (this.curtainTweenRaf) {
      cancelAnimationFrame(this.curtainTweenRaf);
      this.curtainTweenRaf = 0;
    }
    const startScales = curtains.map((g) => g.scale.x || 1);
    if (tv.sunLight) {
      tv.sunLight.intensity = prevSunInt;
      tv.sunLight.color.copy(prevSunCol);
    }
    if (tv.hemiLight) tv.hemiLight.intensity = prevHemiInt;

    const t0 = performance.now();
    const durCurtain = 900;
    const durLight = 650;
    const step = (now: number) => {
      const elapsed = now - t0;
      const rc = Math.min(1, elapsed / durCurtain);
      const easeC = 1 - Math.pow(1 - rc, 3);
      curtains.forEach((grp, idx) => {
        grp.scale.x = startScales[idx] + (targetScaleX - startScales[idx]) * easeC;
      });

      const rl = Math.min(1, elapsed / durLight);
      const easeL = 1 - Math.pow(1 - rl, 2);
      if (tv.sunLight) {
        tv.sunLight.intensity = prevSunInt + (targetSunInt - prevSunInt) * easeL;
        tv.sunLight.color.copy(prevSunCol).lerp(targetSunCol, easeL);
      }
      if (tv.hemiLight) {
        tv.hemiLight.intensity = prevHemiInt + (targetHemiInt - prevHemiInt) * easeL;
      }
      this.three.invalidate();

      if (rc < 1) {
        this.curtainTweenRaf = requestAnimationFrame(step);
      } else {
        this.curtainTweenRaf = 0;
        this.three.renderer.shadowMap.needsUpdate = true;
        this.three.invalidate();
      }
    };
    this.curtainTweenRaf = requestAnimationFrame(step);
  }

  private startSoundAnimationPulse(durationMs = 6500) {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    const cfg = HARMONY_SCENE_MODES[this.currentMode];
    if (!cfg.soundWaves || !this.soundWaveRings.length) return;
    const t0 = performance.now();
    let lastDraw = 0;
    const tick = (now: number) => {
      const elapsed = now - t0;
      if (now - lastDraw >= 32) {
        lastDraw = now;
        const tSec = now * 0.001;
        for (const item of this.soundWaveRings) {
          const cyc = (tSec * 0.65 + item.phase * 0.31) % 1;
          const sc = 0.75 + cyc * 3.65;
          item.mesh.scale.set(sc, sc, 1);
          const mat = item.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0.08, (1 - cyc) * 0.82);
        }
        this.three.invalidate();
      }
      if (elapsed < durationMs) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = 0;
        this.three.invalidate();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private pulseGroup = new THREE.Group();
  private pulseRaf = 0;

  public triggerPlcSignalPulse(colorHex = "#2dd4bf", isAlert = false) {
    this.setPlcMeshVisible(true);
    if (!this.pulseGroup.parent) {
      this.pulseGroup.name = "actiscape-plc-signal-packets";
      this.group.add(this.pulseGroup);
    }
    if (this.pulseRaf) cancelAnimationFrame(this.pulseRaf);
    this.pulseGroup.clear();

    const host = this.activeDevices.find((d) => d.kind === "plc_host") || this.activeDevices[0];
    const radars = this.activeDevices.filter((d) => d.kind === "radar_60g");
    const targets = this.activeDevices.filter((d) => d.kind !== "plc_host");
    if (!host || !targets.length) return;

    const elevM = this.currentFloorElevM || 3.0;
    const toVec = (d: HarmonyDevice3DSpec) => {
      const fOff = (d.floor || 1) === 2 ? elevM : 0;
      return new THREE.Vector3(d.x / 1000, Math.max(0.2, fOff + d.z / 1000), d.y / 1000);
    };
    const hostVec = toVec(host);

    // Expanding 60GHz radar detection rings on ceiling sensors
    const radarRings: THREE.Mesh[] = [];
    for (const rd of (radars.length ? radars : [host])) {
      const rv = toVec(rd);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.24, 36),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rv.x, rv.y - 0.04, rv.z);
      this.pulseGroup.add(ring);
      radarRings.push(ring);
    }

    // Photon spheres racing along PLC Bezier curves
    const packets: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3 }> = [];
    for (const tDev of targets) {
      const tv = toVec(tDev);
      const fromRadar = tDev.kind === "radar_60g";
      const pStart = fromRadar ? tv : hostVec;
      const pEnd = fromRadar ? hostVec : tv;
      const mid = pStart.clone().lerp(pEnd, 0.5);
      mid.y = Math.max(pStart.y, pEnd.y) + 0.35;
      const curve = new THREE.QuadraticBezierCurve3(pStart, mid, pEnd);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(isAlert ? 0.075 : 0.058, 14, 14),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      this.pulseGroup.add(orb);
      packets.push({ mesh: orb, curve });
    }

    if (isAlert) {
      const alertTex = makeScreenTexture("卫生间跌倒及时提醒", "检测到异常跌倒 ｜ 已通知家人手机", "#a63a2b", 512, 288);
      for (const sm of [...this.screenMats, ...this.panelMats]) {
        sm.map = alertTex;
        sm.emissiveMap = alertTex;
        sm.needsUpdate = true;
      }
    }

    const t0 = performance.now();
    const dur = 2400;
    const tick = (now: number) => {
      const elapsed = now - t0;
      const k = Math.min(1, elapsed / dur);
      const wave = (elapsed % 800) / 800;
      for (const r of radarRings) {
        const s = 1 + wave * 4.5;
        r.scale.set(s, s, 1);
        (r.material as THREE.MeshBasicMaterial).opacity = (1 - wave) * 0.9;
      }
      for (const pkt of packets) {
        const t = ((elapsed % 950) / 950);
        pkt.curve.getPoint(t, pkt.mesh.position);
      }
      this.three.invalidate();
      if (k < 1) {
        this.pulseRaf = requestAnimationFrame(tick);
      } else {
        this.pulseGroup.clear();
        this.pulseRaf = 0;
        this.three.invalidate();
      }
    };
    this.pulseRaf = requestAnimationFrame(tick);
  }
}
