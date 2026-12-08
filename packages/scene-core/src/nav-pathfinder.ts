import { surfaceElevation } from "./actions.js";
import { furnitureElevation } from "./placement.js";
import { D4, Wc } from "./inherited/topology.js";
import type { Furniture, Plan } from "./types.js";

export type NavRoleKind = "human" | "wheelchair" | "robot";

export interface NavPortal {
  id: string;
  x: number;
  y: number;
  nx: number;
  ny: number;
  widthMm: number;
  type: string;
  isExterior: boolean;
}

export interface NavGrid {
  cellMm: number;
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  /** 0 = walkable, 1 = furniture obstacle, 2 = solid wall or void cutout */
  blocked: Uint8Array;
  /** 1 = inside passable doorway portal */
  doorCells: Uint8Array;
  /** BFS distance in cells to nearest blocked cell (capped at 20) */
  clearance: Uint8Array;
  /** index into furnitureList for nearest furniture obstacle (-1 if wall/none) */
  blockerFurnIdx: Int16Array;
  furnitureList: Furniture[];
  portals: NavPortal[];
  roomBounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface NavPathResult {
  reachable: boolean;
  points: Array<[number, number]>;
  blockedAtMm?: [number, number];
  blockerFurnitureId?: string;
  blockerFurnitureName?: string;
  measuredGapMm?: number;
}

const PASSABLE_OPENING_TYPES = new Set([
  "door",
  "double",
  "unequal",
  "sliding",
  "folding",
  "pocket",
  "arch",
  "opening",
  "entry",
]);

const NON_BLOCKING_FURN_RX =
  /rug|roundrug|carpet|doormat|curtain|sheer|blind|mat|chandelier|pendant|lamp_ceil|ceiling|地毯|圆毯|地垫|窗帘|纱帘|竹帘|吊灯|主灯|吸顶|壁画|挂画|装饰画/i;

const LIGHT_SEATING_RX = /chair|stool|barstool|diningchair|餐椅|吧椅|圆凳|茶凳/i;

function resolveFurnZ0(plan: Plan, f: Furniture, regions?: any[]): number {
  if (typeof f.z === "number" && Number.isFinite(f.z)) return f.z;
  try {
    return f.parentObjectId || f.placement === "surface" || f.opt?.surface === true
      ? surfaceElevation(plan, f)
      : furnitureElevation(f, plan, regions);
  } catch {
    return 0;
  }
}

export function isNavBlockingFurniture(plan: Plan, f: Furniture, regions?: any[]): boolean {
  if (!f) return false;
  if (f.placement === "ceiling" || f.placement === "surface" || Boolean(f.parentObjectId)) return false;
  if (f.opt?.surface === true) return false;
  const sig = `${f.key || ""} ${f.type || ""} ${f.name || ""}`;
  if (NON_BLOCKING_FURN_RX.test(sig)) return false;
  if ((f.h || 0) <= 65) return false;
  const z0 = resolveFurnZ0(plan, f, regions);
  if (z0 >= 1250) return false; // wall-mounted cabinets, mirrors, range hoods
  return true;
}

function pointToSegDist2D(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  if (len2 <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

export function buildNavGrid(
  plan: Plan,
  opts?: {
    roleKind?: NavRoleKind;
    floor?: 1 | 2;
    voidRect?: { x: number; y: number; w: number; d: number };
    cellMm?: number;
  },
): NavGrid {
  const cellMm = opts?.cellMm ?? 120;
  const roleKind: NavRoleKind = opts?.roleKind ?? "human";
  const roleRadiusMm = roleKind === "wheelchair" ? 310 : roleKind === "robot" ? 290 : 230;
  const wallInflateMm = Math.min(170, Math.round(roleRadiusMm * 0.65));

  const geoRaw: any = Wc(plan);
  const geom: any[] = Array.isArray(geoRaw?.active)
    ? geoRaw.active
    : Array.isArray(geoRaw)
      ? geoRaw
      : [];
  let regions: any[] = [];
  try {
    const res: any = D4(plan, geoRaw);
    regions = Array.isArray(res) ? res : res?.regions || [];
  } catch {
    regions = [];
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of plan.nodes || []) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x > maxX) maxX = n.x;
    if (n.y > maxY) maxY = n.y;
  }
  for (const f of plan.furniture || []) {
    if (f.x - f.w < minX) minX = f.x - f.w;
    if (f.y - f.d < minY) minY = f.y - f.d;
    if (f.x + f.w > maxX) maxX = f.x + f.w;
    if (f.y + f.d > maxY) maxY = f.y + f.d;
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 6000;
    maxY = 5000;
  }
  const roomBounds = { minX, minY, maxX, maxY };
  const pad = 240;
  const gMinX = Math.floor((minX - pad) / cellMm) * cellMm;
  const gMinY = Math.floor((minY - pad) / cellMm) * cellMm;
  const cols = Math.max(12, Math.min(260, Math.ceil((maxX + pad - gMinX) / cellMm) + 1));
  const rows = Math.max(12, Math.min(260, Math.ceil((maxY + pad - gMinY) / cellMm) + 1));
  const total = cols * rows;

  const blocked = new Uint8Array(total);
  const doorCells = new Uint8Array(total);
  const blockerFurnIdx = new Int16Array(total);
  blockerFurnIdx.fill(-1);

  const cellX = (c: number) => gMinX + (c + 0.5) * cellMm;
  const cellY = (r: number) => gMinY + (r + 0.5) * cellMm;

  // 1. Mark cells outside detected indoor room polygons as blocked (if regions exist)
  if (regions.length > 0) {
    blocked.fill(2);
    for (const reg of regions) {
      const rects = Array.isArray(reg?.rects) && reg.rects.length ? reg.rects : reg?.bb ? [reg.bb] : [];
      for (const rc of rects) {
        const c0 = Math.max(0, Math.floor((rc.x - 40 - gMinX) / cellMm));
        const c1 = Math.min(cols - 1, Math.ceil((rc.x + rc.w + 40 - gMinX) / cellMm));
        const r0 = Math.max(0, Math.floor((rc.y - 40 - gMinY) / cellMm));
        const r1 = Math.min(rows - 1, Math.ceil((rc.y + rc.h + 40 - gMinY) / cellMm));
        for (let r = r0; r <= r1; r++) {
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            blocked[rowOff + c] = 0;
          }
        }
      }
    }
  }

  // 2. Rasterize solid walls (excluding passable door/sliding/arch openings) & collect doorway portals
  const portals: NavPortal[] = [];
  for (const w of geom) {
    if (w?.w?.demolish) continue;
    const ax = Number(w?.a?.x ?? 0);
    const ay = Number(w?.a?.y ?? 0);
    const bx = Number(w?.b?.x ?? ax);
    const by = Number(w?.b?.y ?? ay);
    const len = Number(w.len || Math.hypot(bx - ax, by - ay));
    if (len < 10) continue;
    const ux = w.u ? Number(w.u.x) : (bx - ax) / len;
    const uy = w.u ? Number(w.u.y) : (by - ay) / len;
    const nx = w.n ? Number(w.n.x) : -uy;
    const ny = w.n ? Number(w.n.y) : ux;
    const ht = Number(w.ht || (w.w?.t ? w.w.t / 2 : 100));
    const thickInflate = ht + wallInflateMm;

    const passableOps = (w.ops || [])
      .filter((op: any) => {
        const typ = String(op?.o?.type || "").toLowerCase();
        const sill = Number(op?.o?.sill ?? 0);
        return sill <= 180 && PASSABLE_OPENING_TYPES.has(typ);
      })
      .map((op: any) => ({
        s0: Math.max(0, Number(op.s0 || 0)),
        s1: Math.min(len, Number(op.s1 || 0)),
        op,
      }))
      .sort((a: any, b: any) => a.s0 - b.s0);

    // Solid segments between passable openings
    const solidSegs: Array<[number, number]> = [];
    let cursor = 0;
    for (const po of passableOps) {
      if (po.s0 > cursor + 20) solidSegs.push([cursor, po.s0]);
      cursor = Math.max(cursor, po.s1);
    }
    if (len > cursor + 20) solidSegs.push([cursor, len]);

    for (const [s0, s1] of solidSegs) {
      const p0x = ax + ux * s0;
      const p0y = ay + uy * s0;
      const p1x = ax + ux * s1;
      const p1y = ay + uy * s1;
      const c0 = Math.max(0, Math.floor((Math.min(p0x, p1x) - thickInflate - gMinX) / cellMm));
      const c1 = Math.min(cols - 1, Math.ceil((Math.max(p0x, p1x) + thickInflate - gMinX) / cellMm));
      const r0 = Math.max(0, Math.floor((Math.min(p0y, p1y) - thickInflate - gMinY) / cellMm));
      const r1 = Math.min(rows - 1, Math.ceil((Math.max(p0y, p1y) + thickInflate - gMinY) / cellMm));
      for (let r = r0; r <= r1; r++) {
        const py = cellY(r);
        const rowOff = r * cols;
        for (let c = c0; c <= c1; c++) {
          const px = cellX(c);
          if (pointToSegDist2D(px, py, p0x, p0y, p1x, p1y) <= thickInflate) {
            blocked[rowOff + c] = 2;
          }
        }
      }
    }

    // Carve clean passable doorway corridors right through passable openings!
    for (const po of passableOps) {
      const midS = (po.s0 + po.s1) / 2;
      const opW = Math.max(600, po.s1 - po.s0);
      const pxMid = ax + ux * midS;
      const pyMid = ay + uy * midS;
      const margin = Math.min(140, opW * 0.16);
      const halfSpan = Math.max(180, opW / 2 - margin);
      const carveDepth = ht + Math.max(260, wallInflateMm + 80);

      const boxR = halfSpan + carveDepth + cellMm;
      const c0 = Math.max(0, Math.floor((pxMid - boxR - gMinX) / cellMm));
      const c1 = Math.min(cols - 1, Math.ceil((pxMid + boxR - gMinX) / cellMm));
      const r0 = Math.max(0, Math.floor((pyMid - boxR - gMinY) / cellMm));
      const r1 = Math.min(rows - 1, Math.ceil((pyMid + boxR - gMinY) / cellMm));

      let sidePosIndoor = false;
      let sideNegIndoor = false;
      if (regions.length > 0) {
        const probe = ht + 350;
        const pPos = { x: pxMid + nx * probe, y: pyMid + ny * probe };
        const pNeg = { x: pxMid - nx * probe, y: pyMid - ny * probe };
        const inAny = (pt: { x: number; y: number }) =>
          regions.some((rg) =>
            (rg.rects || [rg.bb]).some(
              (rc: any) => rc && pt.x >= rc.x - 40 && pt.x <= rc.x + rc.w + 40 && pt.y >= rc.y - 40 && pt.y <= rc.y + rc.h + 40,
            ),
          );
        sidePosIndoor = inAny(pPos);
        sideNegIndoor = inAny(pNeg);
      }
      const isExterior = Boolean(w.w?.bearing) && !(sidePosIndoor && sideNegIndoor);

      portals.push({
        id: String(po.op?.o?.id || `portal-${portals.length + 1}`),
        x: pxMid,
        y: pyMid,
        nx,
        ny,
        widthMm: opW,
        type: String(po.op?.o?.type || "door"),
        isExterior,
      });

      // Only carve interior doorways across both sides; for exterior doors carve indoor threshold
      for (let r = r0; r <= r1; r++) {
        const py = cellY(r);
        const rowOff = r * cols;
        for (let c = c0; c <= c1; c++) {
          const px = cellX(c);
          const dx = px - pxMid;
          const dy = py - pyMid;
          const along = Math.abs(dx * ux + dy * uy);
          const perp = dx * nx + dy * ny;
          if (along <= halfSpan && Math.abs(perp) <= carveDepth) {
            if (!isExterior || (perp >= 0 && sidePosIndoor) || (perp <= 0 && sideNegIndoor)) {
              blocked[rowOff + c] = 0;
              doorCells[rowOff + c] = 1;
            }
          }
        }
      }
    }
  }

  // 3. Block 2F double-height floor void cutouts (so 2F avatar never walks out over the atrium!)
  const voidRects: Array<{ x: number; y: number; w: number; d: number }> = [];
  const vr = opts?.voidRect || (opts?.floor === 2 ? (plan.source as any)?.voidRect : undefined);
  if (vr && vr.w > 200 && vr.d > 200) voidRects.push(vr);
  for (const v of (plan.voids || []) as any[]) {
    if (typeof v?.x === "number" && typeof v?.y === "number" && v.w > 200 && (v.d || v.h) > 200) {
      voidRects.push({ x: v.x, y: v.y, w: v.w, d: v.d || v.h });
    }
  }
  for (const rect of voidRects) {
    const vPad = 240;
    const c0 = Math.max(0, Math.floor((rect.x - vPad - gMinX) / cellMm));
    const c1 = Math.min(cols - 1, Math.ceil((rect.x + rect.w + vPad - gMinX) / cellMm));
    const r0 = Math.max(0, Math.floor((rect.y - vPad - gMinY) / cellMm));
    const r1 = Math.min(rows - 1, Math.ceil((rect.y + rect.d + vPad - gMinY) / cellMm));
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        blocked[rowOff + c] = 2;
      }
    }
  }

  // 4. Rasterize blocking furniture OBBs inflated by character clearance radius
  const furnitureList = (plan.furniture || []).filter((f) => isNavBlockingFurniture(plan, f, regions));
  for (let fi = 0; fi < furnitureList.length; fi++) {
    const f = furnitureList[fi];
    const rad = ((f.rot || 0) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const vx = -Math.sin(rad);
    const vy = Math.cos(rad);
    const isLightChair = LIGHT_SEATING_RX.test(`${f.key || ""} ${f.type || ""} ${f.name || ""}`);
    const margin = isLightChair ? Math.min(130, Math.round(roleRadiusMm * 0.5)) : roleRadiusMm;
    const hw = Math.max(80, (f.w || 400) / 2) + margin;
    const hd = Math.max(80, (f.d || 400) / 2) + margin;
    const boundR = Math.hypot(hw, hd) + cellMm;

    const c0 = Math.max(0, Math.floor((f.x - boundR - gMinX) / cellMm));
    const c1 = Math.min(cols - 1, Math.ceil((f.x + boundR - gMinX) / cellMm));
    const r0 = Math.max(0, Math.floor((f.y - boundR - gMinY) / cellMm));
    const r1 = Math.min(rows - 1, Math.ceil((f.y + boundR - gMinY) / cellMm));

    for (let r = r0; r <= r1; r++) {
      const py = cellY(r);
      const rowOff = r * cols;
      for (let c = c0; c <= c1; c++) {
        const idx = rowOff + c;
        if (blocked[idx] === 2) continue;
        const px = cellX(c);
        const dx = px - f.x;
        const dy = py - f.y;
        const lx = Math.abs(dx * ux + dy * uy);
        const ly = Math.abs(dx * vx + dy * vy);
        if (lx <= hw && ly <= hd) {
          blocked[idx] = 1;
          blockerFurnIdx[idx] = fi;
        }
      }
    }
  }

  // 5. Compute multi-source BFS clearance field (distance in cells from obstacles)
  const clearance = new Uint8Array(total);
  clearance.fill(255);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;
  for (let i = 0; i < total; i++) {
    if (blocked[i] !== 0) {
      clearance[i] = 0;
      queue[qTail++] = i;
    }
  }
  const d4 = [-1, 1, -cols, cols];
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const nextDist = clearance[cur] + 1;
    if (nextDist > 20) continue;
    const cx = cur % cols;
    const cy = (cur - cx) / cols;
    for (let k = 0; k < 4; k++) {
      const nb = cur + d4[k];
      if (nb < 0 || nb >= total) continue;
      if (k === 0 && cx === 0) continue;
      if (k === 1 && cx === cols - 1) continue;
      if (k === 2 && cy === 0) continue;
      if (k === 3 && cy === rows - 1) continue;
      if (clearance[nb] > nextDist) {
        clearance[nb] = nextDist;
        queue[qTail++] = nb;
      }
    }
  }
  for (let i = 0; i < total; i++) {
    if (clearance[i] === 255) clearance[i] = 20;
  }

  return {
    cellMm,
    minX: gMinX,
    minY: gMinY,
    cols,
    rows,
    blocked,
    doorCells,
    clearance,
    blockerFurnIdx,
    furnitureList,
    portals,
    roomBounds,
  };
}

function worldToCell(grid: NavGrid, xMm: number, yMm: number): [number, number] {
  const c = Math.max(0, Math.min(grid.cols - 1, Math.floor((xMm - grid.minX) / grid.cellMm)));
  const r = Math.max(0, Math.min(grid.rows - 1, Math.floor((yMm - grid.minY) / grid.cellMm)));
  return [c, r];
}

function cellToWorld(grid: NavGrid, c: number, r: number): [number, number] {
  return [Math.round(grid.minX + (c + 0.5) * grid.cellMm), Math.round(grid.minY + (r + 0.5) * grid.cellMm)];
}

export function findNearestWalkableCell(
  grid: NavGrid,
  xMm: number,
  yMm: number,
  maxRadiusCells = 18,
  preferBounds?: { x: number; y: number; w: number; d: number },
): [number, number] | null {
  const [sc, sr] = worldToCell(grid, xMm, yMm);
  const inBounds = (c: number, r: number) => {
    if (!preferBounds) return true;
    const [wx, wy] = cellToWorld(grid, c, r);
    return (
      wx >= preferBounds.x - 160 &&
      wx <= preferBounds.x + preferBounds.w + 160 &&
      wy >= preferBounds.y - 160 &&
      wy <= preferBounds.y + preferBounds.d + 160
    );
  };
  if (grid.blocked[sr * grid.cols + sc] === 0 && inBounds(sc, sr)) return [sc, sr];

  let bestCell: [number, number] | null = null;
  let bestScore = Infinity;
  for (let rad = 1; rad <= maxRadiusCells; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const c = sc + dx;
        const r = sr + dy;
        if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) continue;
        const idx = r * grid.cols + c;
        if (grid.blocked[idx] !== 0) continue;
        const dist = Math.hypot(dx, dy);
        const clrBonus = Math.min(4, grid.clearance[idx]) * 0.28;
        const bndPen = inBounds(c, r) ? 0 : 8;
        const scVal = dist - clrBonus + bndPen;
        if (scVal < bestScore) {
          bestScore = scVal;
          bestCell = [c, r];
        }
      }
    }
    if (bestCell && bestScore < 6) break;
  }
  return bestCell;
}

/**
 * Compute a realistic, obstacle-free human/wheelchair interaction anchor point for an Activity Unit.
 * Never lands on top of a bed, sofa, counter, or inside a solid wall.
 */
export function computeXauInteractionAnchor(
  grid: NavGrid,
  bounds: { x: number; y: number; w: number; d: number },
  members: Furniture[],
  roomName: string,
): { point: [number, number]; lookAt: [number, number] } {
  const bcx = bounds.x + bounds.w / 2;
  const bcy = bounds.y + bounds.d / 2;

  // For entrance/foyer/corridor/stairhall, pick the open point closest to an exterior/interior doorway
  if (/玄关|门厅|前厅|楼梯|梯厅|过厅|回廊|连廊|走廊/.test(roomName)) {
    const nearPortal = grid.portals
      .filter((p) => p.x >= bounds.x - 500 && p.x <= bounds.x + bounds.w + 500 && p.y >= bounds.y - 500 && p.y <= bounds.y + bounds.d + 500)
      .sort((a, b) => (b.isExterior ? 1 : 0) - (a.isExterior ? 1 : 0))[0];
    const targetX = nearPortal ? (nearPortal.x + bcx) / 2 : bcx;
    const targetY = nearPortal ? (nearPortal.y + bcy) / 2 : bcy;
    const hit = findNearestWalkableCell(grid, targetX, targetY, 16, bounds) || findNearestWalkableCell(grid, bcx, bcy, 22);
    if (hit) {
      return { point: cellToWorld(grid, hit[0], hit[1]), lookAt: [Math.round(bcx), Math.round(bcy)] };
    }
  }

  // Pick the highest-priority interactive hero furniture inside this AU
  const priorityOf = (f: Furniture): number => {
    const s = `${f.key || ""} ${f.type || ""} ${f.name || ""}`.toLowerCase();
    if (/wardrobe|cabslide|cabwardrobe|displaycabinet|bookshelf|衣柜|博古|书柜|展柜/.test(s)) return 10;
    if (/bed|kingbed|bed18|罗汉床|榻|床/.test(s) && !/nightstand|床头柜/.test(s)) return 9;
    if (/sofa|couch|沙发/.test(s)) return 8;
    if (/counter|island|vanity|橱柜|岛台|洗手台|操作台/.test(s)) return 8;
    if (/desk|teatable|dining|longtable|书桌|茶台|餐桌|实验|研讨/.test(s)) return 7;
    if (/shoecabinet|entrybench|tv|鞋柜|电视柜/.test(s)) return 6;
    return 2;
  };
  const primary = members
    .filter((m) => !NON_BLOCKING_FURN_RX.test(`${m.key || ""} ${m.type || ""} ${m.name || ""}`))
    .slice()
    .sort((a, b) => priorityOf(b) - priorityOf(a) || b.w * b.d - a.w * a.d)[0];

  if (primary) {
    const rad = ((primary.rot || 0) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const vx = -Math.sin(rad);
    const vy = Math.cos(rad);
    const hw = (primary.w || 600) / 2;
    const hd = (primary.d || 500) / 2;
    const sig = `${primary.key || ""} ${primary.type || ""} ${primary.name || ""}`.toLowerCase();

    const candidatePts: Array<[number, number]> = [];
    if (/bed|床/.test(sig) && !/nightstand|床头柜/.test(sig)) {
      // Stand beside the bed (left/right transfer zone) or foot of bed
      candidatePts.push(
        [primary.x + ux * (hw + 680), primary.y + uy * (hw + 680)],
        [primary.x - ux * (hw + 680), primary.y - uy * (hw + 680)],
        [primary.x + vx * (hd + 660), primary.y + vy * (hd + 660)],
      );
    } else if (/sofa|沙发/.test(sig)) {
      // Stand in front of sofa (avoiding coffee table if right in front)
      candidatePts.push(
        [primary.x + vx * (hd + 600), primary.y + vy * (hd + 600)],
        [primary.x + vx * (hd + 1450), primary.y + vy * (hd + 1450)],
        [primary.x + ux * (hw + 620), primary.y + uy * (hw + 620)],
        [primary.x - ux * (hw + 620), primary.y - uy * (hw + 620)],
      );
    } else {
      // Front of wardrobe, counter, desk, dining table, vanity
      candidatePts.push(
        [primary.x + vx * (hd + 680), primary.y + vy * (hd + 680)],
        [primary.x - vx * (hd + 680), primary.y - vy * (hd + 680)],
        [primary.x + ux * (hw + 650), primary.y + uy * (hw + 650)],
        [primary.x - ux * (hw + 650), primary.y - uy * (hw + 650)],
      );
    }

    let bestWorld: [number, number] | null = null;
    let bestClr = -1;
    for (const [cx, cy] of candidatePts) {
      const hit = findNearestWalkableCell(grid, cx, cy, 10, bounds);
      if (!hit) continue;
      const clr = grid.clearance[hit[1] * grid.cols + hit[0]];
      if (clr > bestClr) {
        bestClr = clr;
        bestWorld = cellToWorld(grid, hit[0], hit[1]);
      }
    }
    if (bestWorld) {
      return { point: bestWorld, lookAt: [Math.round(primary.x), Math.round(primary.y)] };
    }
  }

  const fallback = findNearestWalkableCell(grid, bcx, bcy, 22, bounds) || findNearestWalkableCell(grid, bcx, bcy, 30);
  if (fallback) {
    return { point: cellToWorld(grid, fallback[0], fallback[1]), lookAt: [Math.round(bcx), Math.round(bcy)] };
  }
  return { point: [Math.round(bcx), Math.round(bcy)], lookAt: [Math.round(bcx), Math.round(bcy)] };
}

function segmentWalkable(grid: NavGrid, p0: [number, number], p1: [number, number], minClearanceCells = 1): boolean {
  const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const steps = Math.max(2, Math.ceil(dist / (grid.cellMm * 0.45)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = p0[0] + (p1[0] - p0[0]) * t;
    const y = p0[1] + (p1[1] - p0[1]) * t;
    const [c, r] = worldToCell(grid, x, y);
    const idx = r * grid.cols + c;
    if (grid.blocked[idx] !== 0) return false;
    if (grid.doorCells[idx] === 0 && grid.clearance[idx] < minClearanceCells) return false;
  }
  return true;
}

function smoothPath(grid: NavGrid, raw: Array<[number, number]>): Array<[number, number]> {
  if (raw.length <= 2) return raw;
  // 1. Safe string-pulling keeping clearance >= 2 cells (so corners stay centered in corridors)
  const pulled: Array<[number, number]> = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let far = i + 1;
    for (let j = raw.length - 1; j > i + 1; j--) {
      if (segmentWalkable(grid, raw[i], raw[j], 2)) {
        far = j;
        break;
      }
    }
    pulled.push(raw[far]);
    i = far;
  }
  if (pulled.length <= 2) return pulled;

  // 2. Single Chaikin corner rounding pass (only applied where collision-free)
  const smoothed: Array<[number, number]> = [pulled[0]];
  for (let k = 0; k < pulled.length - 1; k++) {
    const a = pulled[k];
    const b = pulled[k + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 360 || k === 0 || k === pulled.length - 2) {
      if (k > 0) smoothed.push(a);
    } else {
      const q: [number, number] = [Math.round(a[0] * 0.78 + b[0] * 0.22), Math.round(a[1] * 0.78 + b[1] * 0.22)];
      const r: [number, number] = [Math.round(a[0] * 0.22 + b[0] * 0.78), Math.round(a[1] * 0.22 + b[1] * 0.78)];
      const prev = smoothed[smoothed.length - 1];
      if (segmentWalkable(grid, prev, q, 1) && segmentWalkable(grid, q, r, 1)) {
        smoothed.push(q, r);
      } else {
        smoothed.push(a);
      }
    }
  }
  smoothed.push(pulled[pulled.length - 1]);
  return smoothed;
}

/**
 * Deterministic 8-connected A* pathfinder with corridor-centering distance-field cost.
 * Never crosses solid walls or blocking furniture. When physically blocked, stops right before
 * the obstacle and identifies the exact blocking furniture item.
 */
export function findNavPath(
  grid: NavGrid,
  startMm: [number, number],
  goalMm: [number, number],
): NavPathResult {
  const sCell = findNearestWalkableCell(grid, startMm[0], startMm[1], 18);
  const gCell = findNearestWalkableCell(grid, goalMm[0], goalMm[1], 18);
  if (!sCell || !gCell) {
    return { reachable: false, points: [startMm], blockedAtMm: startMm };
  }

  const cols = grid.cols;
  const rows = grid.rows;
  const total = cols * rows;
  const startIdx = sCell[1] * cols + sCell[0];
  const goalIdx = gCell[1] * cols + gCell[0];
  if (startIdx === goalIdx) {
    return { reachable: true, points: [cellToWorld(grid, sCell[0], sCell[1])] };
  }

  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const fScore = new Float32Array(total);
  fScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  // Compact binary min-heap on cell index
  const heap: number[] = [];
  const pushHeap = (idx: number) => {
    heap.push(idx);
    let p = heap.length - 1;
    while (p > 0) {
      const par = (p - 1) >> 1;
      if (fScore[heap[p]] < fScore[heap[par]]) {
        const tmp = heap[p];
        heap[p] = heap[par];
        heap[par] = tmp;
        p = par;
      } else break;
    }
  };
  const popHeap = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let p = 0;
      const n = heap.length;
      while (true) {
        let best = p;
        const l = p * 2 + 1;
        const r = l + 1;
        if (l < n && fScore[heap[l]] < fScore[heap[best]]) best = l;
        if (r < n && fScore[heap[r]] < fScore[heap[best]]) best = r;
        if (best === p) break;
        const tmp = heap[p];
        heap[p] = heap[best];
        heap[best] = tmp;
        p = best;
      }
    }
    return top;
  };

  const heur = (c: number, r: number) => Math.hypot(gCell[0] - c, gCell[1] - r);
  gScore[startIdx] = 0;
  fScore[startIdx] = heur(sCell[0], sCell[1]);
  pushHeap(startIdx);

  const dirs: Array<[number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.4142],
    [-1, 1, 1.4142],
    [1, -1, 1.4142],
    [-1, -1, 1.4142],
  ];

  let bestReachedIdx = startIdx;
  let bestDistToGoal = heur(sCell[0], sCell[1]);
  let found = false;

  while (heap.length > 0) {
    const cur = popHeap();
    if (closed[cur]) continue;
    closed[cur] = 1;

    if (cur === goalIdx) {
      found = true;
      break;
    }

    const cx = cur % cols;
    const cy = (cur - cx) / cols;
    const hCur = heur(cx, cy);
    if (hCur < bestDistToGoal) {
      bestDistToGoal = hCur;
      bestReachedIdx = cur;
    }

    for (const [dx, dy, stepCost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      if (closed[nIdx] || grid.blocked[nIdx] !== 0) continue;
      // Prevent diagonal corner-cutting across wall or furniture corners
      if (dx !== 0 && dy !== 0) {
        if (grid.blocked[cy * cols + nx] !== 0 || grid.blocked[ny * cols + cx] !== 0) continue;
      }

      // Soft clearance preference: stay centered in hallways & doorways
      const clr = grid.clearance[nIdx];
      const wallHugPenalty = grid.doorCells[nIdx] ? 0 : clr < 4 ? (4 - clr) * 0.55 : 0;
      const tentative = gScore[cur] + stepCost + wallHugPenalty;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + heur(nx, ny);
        pushHeap(nIdx);
      }
    }
  }

  const endIdx = found ? goalIdx : bestReachedIdx;
  const rawPts: Array<[number, number]> = [];
  let trace = endIdx;
  while (trace !== -1) {
    const tc = trace % cols;
    const tr = (trace - tc) / cols;
    rawPts.push(cellToWorld(grid, tc, tr));
    trace = cameFrom[trace];
  }
  rawPts.reverse();
  const points = smoothPath(grid, rawPts);

  if (found) {
    return { reachable: true, points };
  }

  // Identify exact physical blocking furniture adjacent to the frontier cell
  const bc = bestReachedIdx % cols;
  const br = (bestReachedIdx - bc) / cols;
  const blockedAtMm = cellToWorld(grid, bc, br);
  let blocker: Furniture | undefined;
  let bestHitDist = Infinity;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const c = bc + dx;
      const r = br + dy;
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const fi = grid.blockerFurnIdx[r * cols + c];
      if (fi >= 0) {
        const d = Math.hypot(dx, dy);
        if (d < bestHitDist) {
          bestHitDist = d;
          blocker = grid.furnitureList[fi];
        }
      }
    }
  }
  return {
    reachable: false,
    points,
    blockedAtMm,
    blockerFurnitureId: blocker?.id,
    blockerFurnitureName: blocker?.name,
    measuredGapMm: Math.round(Math.max(120, bestHitDist * grid.cellMm)),
  };
}
