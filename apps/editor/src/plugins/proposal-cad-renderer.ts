import {
  detectRooms,
  wallGeometry,
  type Furniture,
  type Plan,
  type SafetyAuditReport,
} from "../../../../packages/scene-core/src/index.js";

export interface RoomScheduleRow {
  code: string;
  floorLabel: string;
  name: string;
  areaM2: number;
  perimeterM: number;
  heightMm: number;
  floorFinish: string;
  wallFinish: string;
  ceilingSpec: string;
}

export interface FfeScheduleRow {
  tagRange: string;
  name: string;
  categoryLabel: string;
  floorAndRoom: string;
  specMm: string;
  quantity: number;
  unitPriceCny: number;
  subtotalCny: number;
}

const FLOOR_MAT_ZH: Record<string, string> = {
  oak: "防滑暖橡木实木复合地板",
  softOak: "柔光防滑浅橡木地板",
  walnut: "北美黑胡桃实木拼花地板",
  herring: "法式浅橡木人字拼木地板",
  marble: "雅士白天然纹理大理石大板",
  tile: "600×1200 柔光防滑通体瓷砖",
  terrazzo: "无机环保水磨石防滑地坪",
  concrete: "工业级防静电微水泥自流平",
};

const WALL_MAT_ZH: Record<string, string> = {
  latexWarm: "净味抗菌暖白蛋壳光乳胶漆",
  latexWhite: "高反射低眩光纯白环保墙漆",
  wallpaper: "阻燃亲肤肌理艺术壁布",
  microcement: "无缝圆角防磕碰微水泥墙面",
  woodPanel: "胡桃木饰面护墙板",
};

export function computeRoomSchedule(rootPlan: Plan): {
  rows: RoomScheduleRow[];
  totalAreaM2: number;
  floorFinishSummary: Array<{ finish: string; areaM2: number; unitPrice: number; subtotal: number }>;
} {
  const rows: RoomScheduleRow[] = [];
  const finishMap = new Map<string, number>();

  const ingestFloor = (fp: Plan, floorNum: 1 | 2) => {
    let regions: any[] = [];
    try {
      const res = detectRooms(fp, wallGeometry(fp));
      regions = Array.isArray(res) ? res : res?.regions || [];
    } catch {
      regions = [];
    }

    if (regions.length) {
      regions.forEach((reg: any, idx: number) => {
        const lbl = reg.labels?.[0] || fp.rooms?.[idx] || {};
        const rectsAreaMm2 =
          Array.isArray(reg.rects) && reg.rects.length
            ? reg.rects.reduce((s: number, b: any) => s + Math.max(0, b.w || 0) * Math.max(0, b.h || 0), 0)
            : 0;
        const rawAreaMm2 =
          rectsAreaMm2 > 500_000
            ? rectsAreaMm2
            : Math.max(2_500_000, (reg.bb?.w || 3600) * (reg.bb?.h || 3200));
        const areaM2 = Math.round((rawAreaMm2 / 1_000_000) * 10) / 10;
        const perimM = Math.round((((reg.bb?.w || 3600) + (reg.bb?.h || 3200)) * 2) / 100) / 10;
        const fMat = FLOOR_MAT_ZH[String(lbl.mat || "oak")] || "防滑暖橡木复合地板";
        const wMat = WALL_MAT_ZH[String(lbl.wallMat || "latexWarm")] || "低眩光环保乳胶漆";
        const ceilType = lbl.ceil?.type;
        const ceilSpec =
          ceilType === "edge"
            ? `回光边吊（下吊 ${lbl.ceil?.drop || 130}mm + 2700K 暗藏灯槽）`
            : ceilType === "flat"
              ? `极简平顶（下吊 ${lbl.ceil?.drop || 80}mm + 防眩筒灯）`
              : "原顶找平刷环保防霉顶漆";
        rows.push({
          code: `RM-${floorNum}0${idx + 1}`,
          floorLabel: `${floorNum}F`,
          name: String(lbl.name || `${floorNum}F 功能空间 ${idx + 1}`),
          areaM2: Math.max(2.5, areaM2),
          perimeterM: Math.max(6.0, perimM),
          heightMm: fp.height || 2900,
          floorFinish: fMat,
          wallFinish: wMat,
          ceilingSpec: ceilSpec,
        });
        finishMap.set(fMat, (finishMap.get(fMat) || 0) + Math.max(2.5, areaM2));
      });
    } else if (fp.nodes?.length) {
      const xs = fp.nodes.map((n) => n.x);
      const ys = fp.nodes.map((n) => n.y);
      const w = Math.max(3000, Math.max(...xs) - Math.min(...xs));
      const d = Math.max(3000, Math.max(...ys) - Math.min(...ys));
      const areaM2 = Math.round(((w * d) / 1_000_000) * 10) / 10;
      const fMat = FLOOR_MAT_ZH[String(fp.rooms?.[0]?.mat || "oak")] || "防滑暖橡木复合地板";
      rows.push({
        code: `RM-${floorNum}01`,
        floorLabel: `${floorNum}F`,
        name: fp.rooms?.[0]?.name || `${floorNum}F 主空间`,
        areaM2,
        perimeterM: Math.round(((w + d) * 2) / 100) / 10,
        heightMm: fp.height || 2850,
        floorFinish: fMat,
        wallFinish: "净味抗菌暖白蛋壳光乳胶漆",
        ceilingSpec: "极简平顶 + 2700K 防眩灯带",
      });
      finishMap.set(fMat, (finishMap.get(fMat) || 0) + areaM2);
    }
  };

  ingestFloor(rootPlan, 1);
  const mf = (rootPlan.source as any)?.multiFloor;
  const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
  if (lv2?.plan) {
    ingestFloor(lv2.plan, 2);
  }

  const totalAreaM2 = Math.round(rows.reduce((s, r) => s + r.areaM2, 0) * 10) / 10;
  const floorFinishSummary = [...finishMap.entries()].map(([finish, area]) => {
    const cleanArea = Math.round(area * 1.06 * 10) / 10; // include 6% cutting损耗
    const unitPrice = /大理石/.test(finish) ? 460 : /胡桃|人字拼/.test(finish) ? 320 : 240;
    return {
      finish: `${finish}（含 6% 铺装损耗）`,
      areaM2: cleanArea,
      unitPrice,
      subtotal: Math.round(cleanArea * unitPrice),
    };
  });

  return { rows, totalAreaM2, floorFinishSummary };
}

function estimateFurniturePrice(f: Furniture): { categoryLabel: string; unitPrice: number } {
  const s = `${f.key} ${f.type} ${f.name}`.toLowerCase();
  // Match small decor, plants, lamps, side tables & rugs FIRST so compound names (e.g. sofaSideTable / tvVase) never hit sofa/TV prices
  if (/花瓶|摆件|饰品|雕塑|挂画|装饰画|果盘|托盘|vase|decor|art|painting/.test(s)) return { categoryLabel: "器物陈设摆件", unitPrice: 320 };
  if (/plant|tree|绿植|琴叶榕|盆栽|翠竹|迎客松/.test(s)) return { categoryLabel: "景观绿植陈设", unitPrice: 380 };
  if (/边几|床头柜|炕几|角几|小几|sidetable|nightstand|endtable/.test(s)) return { categoryLabel: "床头与沙发边几", unitPrice: 780 };
  if (/茶几|子母圆茶几|coffeetable/.test(s) && !/茶台|茶桌/.test(s)) return { categoryLabel: "客厅茶几", unitPrice: 1280 };
  if (/curtain|sheer|窗帘|纱帘|竹帘/.test(s)) return { categoryLabel: "布艺遮阳软装", unitPrice: 860 };
  if (/rug|carpet|地毯|圆毯|剑麻毯/.test(s)) return { categoryLabel: "地面织物软装", unitPrice: 680 };
  if (/lamp|light|chandelier|落地灯|台灯|吊灯|壁灯|钓鱼灯/.test(s)) return { categoryLabel: "氛围照明灯具", unitPrice: 760 };
  if (/罗汉|榻|daybed/.test(s)) return { categoryLabel: "东方座榻主家具", unitPrice: 4680 };
  if (/茶台|茶桌|品茗桌/.test(s)) return { categoryLabel: "中式茶席主桌", unitPrice: 3980 };
  if (/博古|多宝阁|陈列架/.test(s)) return { categoryLabel: "实木博古陈列柜", unitPrice: 3280 };
  if (/屏风|隔断|partition/.test(s)) return { categoryLabel: "东方框景屏风", unitPrice: 2180 };
  if (/圈椅|官帽椅|茶椅/.test(s)) return { categoryLabel: "实木品茗坐具", unitPrice: 1180 };
  if (/bed|床/.test(s)) return { categoryLabel: "睡眠主家具", unitPrice: 3680 };
  if (/tvcabinet|cabtv|电视柜|边柜|餐边柜|玄关柜|鞋柜|sideboard/.test(s)) return { categoryLabel: "视听与收纳边柜", unitPrice: 1860 };
  if (/sofa|couch|沙发/.test(s)) return { categoryLabel: "会客软体主沙发", unitPrice: 4580 };
  if (/跑步|划船|力量|哑铃|训练凳|健身|瑜伽|treadmill|gym|fitness/.test(s)) return { categoryLabel: "专业运动健身器械", unitPrice: 3480 };
  if (/wardrobe|衣柜|高柜|资料柜|器材柜|展柜|locker|bookcase|书柜|书架/.test(s)) return { categoryLabel: "定制柜体收纳", unitPrice: 2860 };
  if (/island|中岛|橱柜|counter|reception|接待台|吧台/.test(s)) return { categoryLabel: "定制台面岛台", unitPrice: 4200 };
  if (/dining|longtable|roundmeeting|oval|餐桌|会议|研讨|实验/.test(s)) return { categoryLabel: "餐桌与大桌", unitPrice: 2480 };
  if (/desk|书桌|书案|画案|办公|工位|电竞桌/.test(s)) return { categoryLabel: "书桌工作台", unitPrice: 1680 };
  if (/ergonomic|armchair|readingchair|工学椅|扶手椅|休闲椅|单椅|太师椅/.test(s)) return { categoryLabel: "舒适休闲单椅", unitPrice: 980 };
  if (/chair|stool|bench|餐椅|吧椅|座椅|茶凳|换鞋|长凳/.test(s)) return { categoryLabel: "配套餐椅坐具", unitPrice: 540 };
  if (/bathtub|freeTub|shower|vanity|doubleVanity|toilet|浴缸|淋浴|浴室柜|洗手台|马桶/i.test(s)) return { categoryLabel: "卫浴洁具", unitPrice: 2150 };
  if (/fridge|washer|hood|tv|screen|piano|冰箱|洗衣|油烟机|电视|智慧屏|钢琴/.test(s)) return { categoryLabel: "大家电与影音设备", unitPrice: 4299 };
  return { categoryLabel: "空间配套软装", unitPrice: 580 };
}

export function computeFfeSchedule(rootPlan: Plan): {
  rows: FfeScheduleRow[];
  totalPieces: number;
  totalFfeCny: number;
  tagByFurnitureId: Map<string, string>;
} {
  const tagByFurnitureId = new Map<string, string>();
  interface Bucket {
    tags: string[];
    name: string;
    categoryLabel: string;
    rooms: Set<string>;
    specMm: string;
    quantity: number;
    unitPriceCny: number;
  }
  const buckets = new Map<string, Bucket>();
  let seq = 0;

  const ingest = (fp: Plan, floorNum: 1 | 2) => {
    const rooms = fp.rooms || [];
    for (const f of fp.furniture || []) {
      seq++;
      const tag = `F-${String(seq).padStart(2, "0")}`;
      tagByFurnitureId.set(f.id, tag);

      let nearestRoom = `${floorNum}F 主空间`;
      if (rooms.length) {
        let best = Infinity;
        for (const r of rooms) {
          const d = Math.hypot((r.x || 0) - f.x, (r.y || 0) - f.y);
          if (d < best) {
            best = d;
            nearestRoom = `${floorNum}F ${String(r.name || "空间").replace(/^[12]F\s*/i, "")}`;
          }
        }
      }

      const cleanName = String(f.name || f.key || f.type || "定制家具").replace(/\s+\d+$/, "").trim();
      const specMm = `${Math.round(f.w || 600)}×${Math.round(f.d || 600)}×${Math.round(f.h || 750)}`;
      const bKey = `${cleanName}|${specMm}`;
      const { categoryLabel, unitPrice } = estimateFurniturePrice(f);

      let b = buckets.get(bKey);
      if (!b) {
        b = {
          tags: [],
          name: cleanName,
          categoryLabel,
          rooms: new Set<string>(),
          specMm,
          quantity: 0,
          unitPriceCny: unitPrice,
        };
        buckets.set(bKey, b);
      }
      b.tags.push(tag);
      b.rooms.add(nearestRoom);
      b.quantity += 1;
    }
  };

  ingest(rootPlan, 1);
  const mf = (rootPlan.source as any)?.multiFloor;
  const lv2 = mf?.levels?.find((l: any) => l.level === 2) || mf?.levels?.[1];
  if (lv2?.plan) {
    ingest(lv2.plan, 2);
  }

  const rows: FfeScheduleRow[] = [...buckets.values()].map((b) => ({
    tagRange: b.tags.length <= 2 ? b.tags.join(", ") : `${b.tags[0]}~${b.tags[b.tags.length - 1]}`,
    name: b.name,
    categoryLabel: b.categoryLabel,
    floorAndRoom: [...b.rooms].slice(0, 2).join(" / "),
    specMm: b.specMm,
    quantity: b.quantity,
    unitPriceCny: b.unitPriceCny,
    subtotalCny: b.quantity * b.unitPriceCny,
  }));

  const totalPieces = seq;
  const totalFfeCny = rows.reduce((s, r) => s + r.subtotalCny, 0);
  return { rows, totalPieces, totalFfeCny, tagByFurnitureId };
}

export function renderProposalCadDataUrl(
  plan: Plan,
  opts?: {
    mode?: "cad" | "safety_radar";
    floorLabel?: string;
    safety?: SafetyAuditReport | null;
    tagByFurnitureId?: Map<string, string>;
    highlightBlockedIds?: Set<string>;
    width?: number;
    height?: number;
  },
): string {
  const mode = opts?.mode || "cad";
  const W = opts?.width || 1360;
  const H = opts?.height || 860;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Warm architectural vellum paper background
  ctx.fillStyle = "#fcfbf8";
  ctx.fillRect(0, 0, W, H);

  // Minimalist studio single hairline border
  ctx.strokeStyle = "#27272a";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = "rgba(39, 39, 42, 0.14)";
  ctx.lineWidth = 0.8;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Compute scene world bounding box in mm
  const allX: number[] = [];
  const allY: number[] = [];
  for (const n of plan.nodes || []) {
    allX.push(n.x);
    allY.push(n.y);
  }
  for (const f of plan.furniture || []) {
    allX.push(f.x - (f.w || 600) / 2, f.x + (f.w || 600) / 2);
    allY.push(f.y - (f.d || 600) / 2, f.y + (f.d || 600) / 2);
  }
  if (!allX.length) {
    allX.push(0, 6000);
    allY.push(0, 4800);
  }
  const minX = Math.min(...allX);
  const maxX = Math.max(...allX);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);
  const spanX = Math.max(2000, maxX - minX);
  const spanY = Math.max(2000, maxY - minY);

  const padLeft = 118;
  const padRight = 92;
  const padTop = 104;
  const padBottom = 92;
  const availW = W - padLeft - padRight;
  const availH = H - padTop - padBottom;
  const scale = Math.min(availW / spanX, availH / spanY);
  const drawW = spanX * scale;
  const drawH = spanY * scale;
  const ox = padLeft + (availW - drawW) / 2 - minX * scale;
  const oy = padTop + (availH - drawH) / 2 - minY * scale;

  const tx = (xMm: number) => ox + xMm * scale;
  const ty = (yMm: number) => oy + yMm * scale;

  // 1000mm subtle architectural grid
  ctx.strokeStyle = "#f0ede6";
  ctx.lineWidth = 1;
  const gxStart = Math.floor(minX / 1000) * 1000;
  const gxEnd = Math.ceil(maxX / 1000) * 1000;
  for (let gx = gxStart; gx <= gxEnd; gx += 1000) {
    const px = tx(gx);
    ctx.beginPath();
    ctx.moveTo(px, ty(minY) - 16);
    ctx.lineTo(px, ty(maxY) + 16);
    ctx.stroke();
  }
  const gyStart = Math.floor(minY / 1000) * 1000;
  const gyEnd = Math.ceil(maxY / 1000) * 1000;
  for (let gy = gyStart; gy <= gyEnd; gy += 1000) {
    const py = ty(gy);
    ctx.beginPath();
    ctx.moveTo(tx(minX) - 16, py);
    ctx.lineTo(tx(maxX) + 16, py);
    ctx.stroke();
  }

  // Optional Mode 2: 60GHz Radar Coverage Heatmap Cells & Wheelchair Turning Circles
  if (mode === "safety_radar" && opts?.safety) {
    for (const cell of opts.safety.radar?.cells || []) {
      const cs = (cell.size || 350) * scale;
      ctx.fillStyle = cell.covered ? "rgba(63, 98, 77, 0.13)" : "rgba(166, 58, 43, 0.20)";
      ctx.fillRect(tx(cell.x) - cs / 2, ty(cell.y) - cs / 2, cs, cs);
    }
    for (const wc of opts.safety.wheelchairCircles || []) {
      const rPx = (Math.min(wc.maxDiameterMm || 1500, 1850) / 2) * scale;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = wc.passed ? "#3f624d" : "#a63a2b";
      ctx.fillStyle = wc.passed ? "rgba(63, 98, 77, 0.08)" : "rgba(166, 58, 43, 0.10)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(tx(wc.x), ty(wc.y), Math.max(18, rPx), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = wc.passed ? "#2f4d3b" : "#8c2f23";
      ctx.font = "700 13px 'Noto Sans SC', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        wc.passed ? `转身空地 Ø${Math.round(wc.maxDiameterMm)}mm` : `转身偏窄 Ø${Math.round(wc.maxDiameterMm)}mm`,
        tx(wc.x),
        ty(wc.y) + 4,
      );
      ctx.restore();
    }
  }

  // Draw Furniture Footprints (rugs first, then solid furniture)
  const sortedFurn = [...(plan.furniture || [])].sort((a, b) => {
    const aRug = /rug|carpet|地毯/i.test(`${a.key} ${a.type}`) ? 0 : 1;
    const bRug = /rug|carpet|地毯/i.test(`${b.key} ${b.type}`) ? 0 : 1;
    return aRug - bRug;
  });

  const blockedSet = opts?.highlightBlockedIds || new Set<string>();
  if (mode === "safety_radar" && opts?.safety) {
    for (const iss of opts.safety.issues || []) {
      if (iss.level === "error") {
        (iss.objectIds || []).forEach((id) => blockedSet.add(id));
      }
    }
  }

  const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const boxesOverlap = (a: { x0: number; y0: number; x1: number; y1: number }, b: { x0: number; y0: number; x1: number; y1: number }) =>
    a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const pickFreeLabelPos = (baseX: number, baseY: number, w: number, h: number, candidates: Array<[number, number]>) => {
    let bestPos: [number, number] = [baseX + candidates[0][0], baseY + candidates[0][1]];
    let bestHits = Infinity;
    for (const [dx, dy] of candidates) {
      const cx = Math.max(48 + w / 2, Math.min(W - 48 - w / 2, baseX + dx));
      const cy = Math.max(70 + h / 2, Math.min(H - 52 - h / 2, baseY + dy));
      const box = { x0: cx - w / 2 - 3, y0: cy - h / 2 - 2, x1: cx + w / 2 + 3, y1: cy + h / 2 + 2 };
      let hits = 0;
      for (const pb of placedBoxes) {
        if (boxesOverlap(box, pb)) hits++;
      }
      if (hits === 0) {
        placedBoxes.push(box);
        return [cx, cy] as [number, number];
      }
      if (hits < bestHits) {
        bestHits = hits;
        bestPos = [cx, cy];
      }
    }
    placedBoxes.push({ x0: bestPos[0] - w / 2, y0: bestPos[1] - h / 2, x1: bestPos[0] + w / 2, y1: bestPos[1] + h / 2 });
    return bestPos;
  };
  if (mode === "safety_radar" && opts?.safety) {
    for (const wc of opts.safety.wheelchairCircles || []) {
      placedBoxes.push({ x0: tx(wc.x) - 62, y0: ty(wc.y) - 12, x1: tx(wc.x) + 62, y1: ty(wc.y) + 12 });
    }
  }

  for (const f of sortedFurn) {
    const fw = Math.max(180, f.w || 600) * scale;
    const fd = Math.max(180, f.d || 600) * scale;
    const fSig = `${f.key} ${f.type} ${f.name}`;
    const isRug = /rug|carpet|地毯/i.test(fSig);
    const isBad = blockedSet.has(f.id);
    const isTall =
      (f.h || 0) >= 1550 &&
      Boolean(
        (f as any).cab ||
          /wardrobe|bookcase|shelf|locker|cabinet|tall|sideboard|衣柜|书柜|博古|高柜|储物柜|资料柜|器材柜|展柜/i.test(fSig),
      ) &&
      !/lamp|light|curtain|sheer|plant|tree|screen|tv|灯|帘|绿植|树|榕|屏风/i.test(fSig);
    const isAnchored = Boolean((f.opt as any)?.wallAnchored);

    ctx.save();
    ctx.translate(tx(f.x), ty(f.y));
    ctx.rotate(((f.rot || 0) * Math.PI) / 180);

    if (isRug) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#cbd5e1";
      ctx.fillStyle = "rgba(248, 250, 252, 0.45)";
      ctx.lineWidth = 1;
      ctx.fillRect(-fw / 2, -fd / 2, fw, fd);
      ctx.strokeRect(-fw / 2, -fd / 2, fw, fd);
    } else {
      ctx.fillStyle = isBad
        ? "rgba(249, 235, 234, 0.92)"
        : mode === "safety_radar" && isTall && isAnchored
          ? "rgba(236, 242, 238, 0.92)"
          : "#f5f3ee";
      ctx.strokeStyle = isBad ? "#a63a2b" : "#3f3f46";
      ctx.lineWidth = isBad ? 2.4 : 1.5;
      ctx.fillRect(-fw / 2, -fd / 2, fw, fd);
      ctx.strokeRect(-fw / 2, -fd / 2, fw, fd);

      // Architectural front-direction line (+Y in local coords)
      ctx.strokeStyle = isBad ? "#a63a2b" : "#8c5a3c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-fw * 0.32, fd / 2 - 3);
      ctx.lineTo(fw * 0.32, fd / 2 - 3);
      ctx.stroke();
    }
    ctx.restore();

    // Label / FF&E tag or Wall-Anchor badge
    if (!isRug && fw > 22 && fd > 16) {
      const tag = opts?.tagByFurnitureId?.get(f.id);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (mode === "safety_radar" && isTall) {
        ctx.fillStyle = isAnchored ? "#2f4d3b" : "#8c2f23";
        ctx.font = "600 11px 'ActiScapeSans', 'Noto Sans SC', sans-serif";
        ctx.fillText(isAnchored ? "已做靠墙固定" : "待做靠墙固定", tx(f.x), ty(f.y));
        placedBoxes.push({ x0: tx(f.x) - 42, y0: ty(f.y) - 10, x1: tx(f.x) + 42, y1: ty(f.y) + 10 });
      } else if (tag) {
        ctx.fillStyle = "#52504a";
        ctx.font = "600 10.5px 'Inter', 'ActiScapeSans', sans-serif";
        ctx.fillText(tag, tx(f.x), ty(f.y));
        placedBoxes.push({ x0: tx(f.x) - 20, y0: ty(f.y) - 9, x1: tx(f.x) + 20, y1: ty(f.y) + 9 });
      }
      ctx.restore();
    }
  }

  // Draw Structural Walls
  const nodeMap = new Map((plan.nodes || []).map((n) => [n.id, n]));
  for (const w of plan.walls || []) {
    const a = nodeMap.get(w.a);
    const b = nodeMap.get(w.b);
    if (!a || !b) continue;
    const thickPx = Math.max(5, (w.t || 200) * scale);
    ctx.save();
    ctx.lineCap = "square";
    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = thickPx + 2;
    ctx.beginPath();
    ctx.moveTo(tx(a.x), ty(a.y));
    ctx.lineTo(tx(b.x), ty(b.y));
    ctx.stroke();

    ctx.strokeStyle = w.bearing !== false ? "#6e6b64" : "#d1cdc3";
    ctx.lineWidth = Math.max(2, thickPx - 2.5);
    ctx.beginPath();
    ctx.moveTo(tx(a.x), ty(a.y));
    ctx.lineTo(tx(b.x), ty(b.y));
    ctx.stroke();
    ctx.restore();
  }

  // Draw Doors (with 90 deg swing arc) and Windows
  for (const op of plan.openings || []) {
    const w = (plan.walls || []).find((wl) => wl.id === op.wall);
    if (!w) continue;
    const a = nodeMap.get(w.a);
    const b = nodeMap.get(w.b);
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const pos = typeof op.pos === "number" ? op.pos : typeof op.offset === "number" ? op.offset : len / 2;
    const cx = a.x + ux * pos;
    const cy = a.y + uy * pos;
    const ow = Math.max(500, op.width || 900);
    const p0x = tx(cx - (ux * ow) / 2);
    const p0y = ty(cy - (uy * ow) / 2);
    const p1x = tx(cx + (ux * ow) / 2);
    const p1y = ty(cy + (uy * ow) / 2);
    const thickPx = Math.max(7, ((w.t || 200) + 40) * scale);

    // Clear wall opening gap
    ctx.save();
    ctx.strokeStyle = "#fcfbf8";
    ctx.lineWidth = thickPx;
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.stroke();

    const ang = Math.atan2(uy, ux);
    const rPx = ow * scale;
    if (String(op.type || "").includes("window")) {
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.stroke();
    } else {
      // Architectural door leaf + 90-degree swing arc
      ctx.strokeStyle = "#8c5a3c";
      ctx.lineWidth = 2;
      const leafEndX = p0x + Math.cos(ang + Math.PI / 2) * rPx;
      const leafEndY = p0y + Math.sin(ang + Math.PI / 2) * rPx;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(leafEndX, leafEndY);
      ctx.stroke();

      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(p0x, p0y, rPx, ang, ang + Math.PI / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw Room Name & Area Stamps
  let regions: any[] = [];
  try {
    const res = detectRooms(plan, wallGeometry(plan));
    regions = Array.isArray(res) ? res : res?.regions || [];
  } catch {}
  const stampList = regions.length
    ? regions.map((r: any, idx: number) => {
        const lbl = r.labels?.[0] || plan.rooms?.[idx] || {};
        const rectsMm2 = Array.isArray(r.rects) && r.rects.length
          ? r.rects.reduce((s: number, b: any) => s + Math.max(0, b.w || 0) * Math.max(0, b.h || 0), 0)
          : 0;
        const areaMm2 = rectsMm2 > 500_000 ? rectsMm2 : Math.max(2_500_000, (r.bb?.w || 3000) * (r.bb?.h || 3000));
        return {
          name: String(lbl.name || `空间 ${idx + 1}`),
          x: lbl.x ?? r.bb.x + r.bb.w / 2,
          y: lbl.y ?? r.bb.y + r.bb.h / 2,
          areaM2: Math.round((areaMm2 / 1_000_000) * 10) / 10,
        };
      })
    : (plan.rooms || []).map((rm: any) => ({
        name: String(rm.name || "主空间"),
        x: rm.x || (minX + maxX) / 2,
        y: rm.y || (minY + maxY) / 2,
        areaM2: Math.round(((spanX * spanY) / 1_000_000) * 10) / 10,
      }));

  for (const st of stampList) {
    const bw = Math.max(108, st.name.length * 13 + 22);
    const [px, py] = pickFreeLabelPos(tx(st.x), ty(st.y), bw, 38, [
      [0, 0],
      [0, -34],
      [0, 34],
      [-52, 0],
      [52, 0],
      [-46, -32],
      [46, -32],
      [-46, 32],
      [46, 32],
    ]);
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.strokeStyle = "rgba(39, 39, 42, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px - bw / 2, py - 19, bw, 38, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#18181b";
    ctx.font = "700 12.5px 'Noto Sans SC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(st.name, px, py - 4);
    ctx.fillStyle = "#8c5a3c";
    ctx.font = "700 11px ui-monospace, sans-serif";
    ctx.fillText(`${st.areaM2} m²`, px, py + 12);
    ctx.restore();
  }

  // Mode 2: Draw Ceiling 60GHz Radar Mounting Targets (R-01, R-02...)
  if (mode === "safety_radar") {
    const sensors =
      opts?.safety?.radar?.sensors ||
      ((plan.source as any)?.safetyProfile?.radarSensors as any[]) ||
      ((plan.source as any)?.harmonyDevices || []).filter((d: any) => d.kind === "radar_60g");
    // Deduplicate to primary room sensors so mounting map is crystal-clean
    const shown: any[] = [];
    for (const s of sensors) {
      if (!shown.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 1900)) {
        shown.push(s);
      }
    }
    shown.slice(0, 12).forEach((s, idx) => {
      const px = tx(s.x);
      const py = ty(s.y);
      const code = `R-${String(idx + 1).padStart(2, "0")}`;
      ctx.save();
      ctx.fillStyle = "#8c5a3c";
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fcfbf8";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = "#8c5a3c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.stroke();

      const rText = `${code} (${Math.round(s.x)},${Math.round(s.y)})`;
      const rw = Math.max(106, rText.length * 7.2 + 12);
      const [lx, ly] = pickFreeLabelPos(px, py, rw, 22, [
        [0, -40],
        [0, 40],
        [rw / 2 + 22, -32],
        [-(rw / 2 + 22), -32],
        [rw / 2 + 22, 32],
        [-(rw / 2 + 22), 32],
        [rw / 2 + 22, 0],
        [-(rw / 2 + 22), 0],
        [0, -60],
        [0, 60],
      ]);
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.strokeStyle = "rgba(140, 90, 60, 0.38)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx - rw / 2, ly - 10, rw, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#18181b";
      ctx.font = "700 11px ui-monospace, Consolas, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(rText, lx, ly);
      ctx.restore();
    });
  }

  // Exterior Architectural Millimeter Dimension Lines (Top & Left)
  const drawDimLine = (x1: number, y1: number, x2: number, y2: number, label: string, horizontal: boolean) => {
    ctx.save();
    ctx.strokeStyle = "#27272a";
    ctx.fillStyle = "#27272a";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // 45-degree architectural ticks
    for (const [px, py] of [[x1, y1], [x2, y2]]) {
      ctx.beginPath();
      ctx.moveTo(px - 5, py + 5);
      ctx.lineTo(px + 5, py - 5);
      ctx.stroke();
      // Extension witness lines
      ctx.strokeStyle = "rgba(39, 39, 42, 0.25)";
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(px, py - 6);
        ctx.lineTo(px, py + 24);
      } else {
        ctx.moveTo(px - 6, py);
        ctx.lineTo(px + 24, py);
      }
      ctx.stroke();
      ctx.strokeStyle = "#27272a";
    }

    ctx.font = "700 13px ui-monospace, Consolas, sans-serif";
    ctx.textAlign = "center";
    if (horizontal) {
      ctx.fillText(label, (x1 + x2) / 2, y1 - 8);
    } else {
      ctx.translate(x1 - 12, (y1 + y2) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
    }
    ctx.restore();
  };

  drawDimLine(tx(minX), ty(minY) - 34, tx(maxX), ty(minY) - 34, `总开间 ${Math.round(spanX)} mm`, true);
  drawDimLine(tx(minX) - 36, ty(minY), tx(minX) - 36, ty(maxY), `总进深 ${Math.round(spanY)} mm`, false);

  // Sheet Top Banner & North Compass + Scale Bar
  ctx.fillStyle = "#27272a";
  ctx.font = "600 15px 'ActiScapeSerif', 'Noto Serif SC', serif";
  ctx.textAlign = "left";
  const banner =
    opts?.floorLabel ||
    (mode === "safety_radar" ? "首层安全防倒固定与顶装感应器位置图" : "首层平面尺寸与家具布置图（单位：毫米）");
  ctx.fillText(banner, 36, 46);

  // North arrow top-right
  const nx = W - 64;
  const ny = 52;
  ctx.save();
  ctx.strokeStyle = "#27272a";
  ctx.fillStyle = "#27272a";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(nx, ny, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(nx, ny - 13);
  ctx.lineTo(nx - 6, ny + 8);
  ctx.lineTo(nx, ny + 3);
  ctx.lineTo(nx + 6, ny + 8);
  ctx.closePath();
  ctx.fill();
  ctx.font = "800 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", nx, ny - 20);
  ctx.restore();

  // Graphic scale bar bottom-right
  const bar1m = 1000 * scale;
  const bx = W - 52 - bar1m * 2;
  const by = H - 38;
  ctx.fillStyle = "#27272a";
  ctx.fillRect(bx, by, bar1m, 5);
  ctx.strokeStyle = "#27272a";
  ctx.strokeRect(bx + bar1m, by, bar1m, 5);
  ctx.font = "600 10.5px ui-monospace, sans-serif";
  ctx.fillText("0", bx - 3, by - 4);
  ctx.fillText("1m", bx + bar1m - 6, by - 4);
  ctx.fillText("2m", bx + bar1m * 2 - 8, by - 4);

  return canvas.toDataURL("image/png");
}
