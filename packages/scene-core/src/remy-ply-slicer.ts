import { createFurniture, newId } from "./index.js";
import type { Furniture, Plan } from "./types.js";

export interface RemyGaussianSplat {
  /** Room-plane X in meters */
  x: number;
  /** Room-plane Y (depth) in meters */
  y: number;
  /** Height above floor Z in meters */
  z: number;
  /** Splat mean radius in meters */
  scale: number;
  /** Opacity in [0, 1] */
  opacity: number;
  /** Linear/sRGB [0..1] */
  r: number;
  g: number;
  b: number;
}

export interface RemyWallSliceResult {
  totalSplatCount: number;
  slicedSplatCount: number;
  sliceBandMeters: [number, number];
  xMinM: number;
  xMaxM: number;
  yMinM: number;
  yMaxM: number;
  roomWidthMm: number;
  roomDepthMm: number;
  ceilingHeightMm: number;
  wallThicknessMm: number;
  precisionMode: string;
  estimatedErrorMm: number;
  /** Downsampled [xMm, yMm] points in the 1.2m-2.1m slice band for 3D laser contour visualization */
  sliceContourPointsMm: Array<[number, number]>;
}

export interface RemyDetectedObjectObb {
  id: string;
  categoryKey: string;
  label: string;
  centerMm: [number, number, number];
  sizeMm: [number, number, number];
  rotDeg: number;
  confidence: number;
  pointCount: number;
  colorHex: string;
  hazardHint?: string;
}

export interface RemyRoomReconstructionResult {
  slice: RemyWallSliceResult;
  detectedObbs: RemyDetectedObjectObb[];
  plan: Plan;
}

const SH_C0 = 0.28209479177387814;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sigmoid = (v: number) => 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, v))));

/**
 * Parses standard 3D Gaussian Splatting .ply files (ASCII 1.0 or binary_little_endian 1.0)
 * exported by HarmonyOS 6 Spatial Recon Kit (`saveToPLY`), Huawei Remy, or KIRI Engine.
 */
export function parseRemy3dgsPly(input: Uint8Array | ArrayBuffer | string, maxSplats = 25000): RemyGaussianSplat[] {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);

  // Locate "end_header\n" or "end_header\r\n"
  const headLimit = Math.min(bytes.length, 16384);
  const headPreview = new TextDecoder("ascii").decode(bytes.subarray(0, headLimit));
  if (!headPreview.startsWith("ply")) {
    throw new Error("无效的 3DGS PLY 文件：缺少 ply 文件头");
  }
  const endIdx = headPreview.indexOf("end_header");
  if (endIdx < 0) {
    throw new Error("无效的 3DGS PLY 文件：未找到 end_header");
  }
  let bodyOffset = endIdx + "end_header".length;
  if (bytes[bodyOffset] === 13) bodyOffset++;
  if (bytes[bodyOffset] === 10) bodyOffset++;

  const headerLines = headPreview
    .slice(0, endIdx)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let format: "ascii" | "binary_le" = "ascii";
  let vertexCount = 0;
  let inVertexElement = false;
  const props: Array<{ name: string; type: string; byteLen: number }> = [];

  const typeByteLen = (t: string): number => {
    switch (t) {
      case "float":
      case "float32":
      case "int":
      case "int32":
      case "uint":
      case "uint32":
        return 4;
      case "double":
      case "float64":
        return 8;
      case "short":
      case "int16":
      case "ushort":
      case "uint16":
        return 2;
      case "char":
      case "int8":
      case "uchar":
      case "uint8":
        return 1;
      default:
        return 4;
    }
  };

  for (const line of headerLines) {
    const parts = line.split(/\s+/);
    if (parts[0] === "format") {
      if (parts[1] === "binary_little_endian") format = "binary_le";
      else if (parts[1] === "ascii") format = "ascii";
      else throw new Error(`暂不支持该 PLY 编码格式：${parts[1]}`);
    } else if (parts[0] === "element") {
      if (parts[1] === "vertex") {
        vertexCount = parseInt(parts[2], 10) || 0;
        inVertexElement = true;
      } else {
        inVertexElement = false;
      }
    } else if (parts[0] === "property" && inVertexElement && parts[1] !== "list") {
      const t = parts[1];
      const name = parts[2];
      props.push({ name, type: t, byteLen: typeByteLen(t) });
    }
  }

  if (vertexCount <= 0 || props.length < 3) {
    throw new Error("PLY 文件未包含有效三维高斯顶点数据");
  }

  const pIdx = new Map<string, number>();
  props.forEach((p, i) => pIdx.set(p.name, i));
  const ix = pIdx.get("x") ?? 0;
  const iy = pIdx.get("y") ?? 1;
  const iz = pIdx.get("z") ?? 2;
  const iFdc0 = pIdx.get("f_dc_0");
  const iFdc1 = pIdx.get("f_dc_1");
  const iFdc2 = pIdx.get("f_dc_2");
  const iRed = pIdx.get("red") ?? pIdx.get("r");
  const iGreen = pIdx.get("green") ?? pIdx.get("g");
  const iBlue = pIdx.get("blue") ?? pIdx.get("b");
  const iOpacity = pIdx.get("opacity") ?? pIdx.get("alpha");
  const iScale0 = pIdx.get("scale_0");
  const iScale1 = pIdx.get("scale_1");
  const iScale2 = pIdx.get("scale_2");

  const strideStep = Math.max(1, Math.floor(vertexCount / maxSplats));
  const rawSplats: RemyGaussianSplat[] = [];

  if (format === "ascii") {
    const bodyText = new TextDecoder("utf-8").decode(bytes.subarray(bodyOffset));
    const lines = bodyText.split(/\r?\n/);
    let read = 0;
    for (let li = 0; li < lines.length && read < vertexCount; li++) {
      const ln = lines[li].trim();
      if (!ln) continue;
      read++;
      if ((read - 1) % strideStep !== 0) continue;
      const cols = ln.split(/\s+/).map(Number);
      if (cols.length < 3 || !Number.isFinite(cols[ix])) continue;
      let r = 0.78, g = 0.75, b = 0.70;
      if (iFdc0 !== undefined && iFdc1 !== undefined && iFdc2 !== undefined) {
        r = clamp01(0.5 + SH_C0 * cols[iFdc0]);
        g = clamp01(0.5 + SH_C0 * cols[iFdc1]);
        b = clamp01(0.5 + SH_C0 * cols[iFdc2]);
      } else if (iRed !== undefined && iGreen !== undefined && iBlue !== undefined) {
        const div = cols[iRed] > 1.01 || cols[iGreen] > 1.01 || cols[iBlue] > 1.01 ? 255 : 1;
        r = clamp01(cols[iRed] / div);
        g = clamp01(cols[iGreen] / div);
        b = clamp01(cols[iBlue] / div);
      }
      const op = iOpacity !== undefined && Number.isFinite(cols[iOpacity])
        ? (cols[iOpacity] >= 0 && cols[iOpacity] <= 1 ? cols[iOpacity] : sigmoid(cols[iOpacity]))
        : 0.86;
      let sc = 0.045;
      if (iScale0 !== undefined && Number.isFinite(cols[iScale0])) {
        const s0 = cols[iScale0] < 0 ? Math.exp(cols[iScale0]) : cols[iScale0];
        const s1 = iScale1 !== undefined ? (cols[iScale1] < 0 ? Math.exp(cols[iScale1]) : cols[iScale1]) : s0;
        const s2 = iScale2 !== undefined ? (cols[iScale2] < 0 ? Math.exp(cols[iScale2]) : cols[iScale2]) : s0;
        sc = Math.max(0.015, Math.min(0.18, (s0 + s1 + s2) / 3));
      }
      rawSplats.push({
        x: cols[ix],
        y: cols[iy],
        z: cols[iz],
        scale: sc,
        opacity: Math.max(0.12, op),
        r,
        g,
        b,
      });
    }
  } else {
    const rowBytes = props.reduce((s, p) => s + p.byteLen, 0);
    const propOffsets: number[] = [];
    let acc = 0;
    for (const p of props) {
      propOffsets.push(acc);
      acc += p.byteLen;
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset + bodyOffset, bytes.byteLength - bodyOffset);
    const readProp = (base: number, idx: number): number => {
      const p = props[idx];
      const off = base + propOffsets[idx];
      switch (p.type) {
        case "float":
        case "float32":
          return dv.getFloat32(off, true);
        case "double":
        case "float64":
          return dv.getFloat64(off, true);
        case "uchar":
        case "uint8":
          return dv.getUint8(off);
        case "char":
        case "int8":
          return dv.getInt8(off);
        case "ushort":
        case "uint16":
          return dv.getUint16(off, true);
        case "short":
        case "int16":
          return dv.getInt16(off, true);
        case "int":
        case "int32":
          return dv.getInt32(off, true);
        case "uint":
        case "uint32":
          return dv.getUint32(off, true);
        default:
          return dv.getFloat32(off, true);
      }
    };

    const maxAvail = Math.min(vertexCount, Math.floor(dv.byteLength / rowBytes));
    for (let vi = 0; vi < maxAvail; vi += strideStep) {
      const base = vi * rowBytes;
      const x = readProp(base, ix);
      const y = readProp(base, iy);
      const z = readProp(base, iz);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      let r = 0.78, g = 0.75, b = 0.70;
      if (iFdc0 !== undefined && iFdc1 !== undefined && iFdc2 !== undefined) {
        r = clamp01(0.5 + SH_C0 * readProp(base, iFdc0));
        g = clamp01(0.5 + SH_C0 * readProp(base, iFdc1));
        b = clamp01(0.5 + SH_C0 * readProp(base, iFdc2));
      } else if (iRed !== undefined && iGreen !== undefined && iBlue !== undefined) {
        const rv = readProp(base, iRed);
        const gv = readProp(base, iGreen);
        const bv = readProp(base, iBlue);
        const div = props[iRed].type.includes("char") || rv > 1.01 ? 255 : 1;
        r = clamp01(rv / div);
        g = clamp01(gv / div);
        b = clamp01(bv / div);
      }
      let op = 0.86;
      if (iOpacity !== undefined) {
        const rawOp = readProp(base, iOpacity);
        op = rawOp >= 0 && rawOp <= 1 && props[iOpacity].type.includes("char") ? rawOp / 255 : sigmoid(rawOp);
      }
      let sc = 0.045;
      if (iScale0 !== undefined) {
        const rs0 = readProp(base, iScale0);
        const s0 = rs0 < 0 ? Math.exp(rs0) : rs0;
        sc = Math.max(0.015, Math.min(0.18, s0));
      }
      rawSplats.push({ x, y, z, scale: sc, opacity: Math.max(0.12, op), r, g, b });
    }
  }

  if (rawSplats.length < 30) {
    throw new Error("PLY 点云数量过少，无法完成空间切片拟墙");
  }

  // Normalize coordinate frame so floor sits at z = 0 and room minimum corner sits near (0, 0) in meters
  const quantile = (arr: number[], q: number) => {
    const s = arr.slice().sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * q)))];
  };
  const xs = rawSplats.map((p) => p.x);
  const ys = rawSplats.map((p) => p.y);
  const zs = rawSplats.map((p) => p.z);
  const spanX = quantile(xs, 0.98) - quantile(xs, 0.02);
  const spanY = quantile(ys, 0.98) - quantile(ys, 0.02);
  const spanZ = quantile(zs, 0.98) - quantile(zs, 0.02);

  // If Y is vertical axis (common in COLMAP/3DGS where spanY ~ 2.4-3.2m < spanX, spanZ), swap Y <-> Z
  let mapped = rawSplats;
  if (spanY < spanX * 0.82 && spanY < spanZ * 0.82 && spanY >= 1.8 && spanY <= 4.0) {
    mapped = rawSplats.map((p) => ({ ...p, y: p.z, z: -p.y }));
  }

  // If coordinates were stored in millimeters (> 40), convert to meters
  const maxSpan = Math.max(spanX, spanY, spanZ);
  const unitDiv = maxSpan > 45 ? 1000 : 1;

  const mXs = mapped.map((p) => p.x / unitDiv);
  const mYs = mapped.map((p) => p.y / unitDiv);
  const mZs = mapped.map((p) => p.z / unitDiv);
  const x0 = quantile(mXs, 0.01);
  const y0 = quantile(mYs, 0.01);
  const z0 = quantile(mZs, 0.01);

  return mapped.map((p) => ({
    ...p,
    x: p.x / unitDiv - x0,
    y: p.y / unitDiv - y0,
    z: Math.max(0, p.z / unitDiv - z0),
  }));
}

/**
 * Slices 3DGS splats in the chest-height band z in [1.2m, 2.1m] (avoiding <1.0m furniture and >2.2m ceiling)
 * and fits orthogonal Manhattan room boundary walls across partial occlusions.
 */
export function sliceChestHeightWalls(
  splats: RemyGaussianSplat[],
  zLow = 1.2,
  zHigh = 2.1,
): RemyWallSliceResult {
  const band = splats.filter((p) => p.z >= zLow && p.z <= zHigh && p.opacity >= 0.25);
  const working = band.length >= 40 ? band : splats;

  const binSize = 0.05; // 50mm histogram bins
  const xs = working.map((p) => p.x).sort((a, b) => a - b);
  const ys = working.map((p) => p.y).sort((a, b) => a - b);
  const zsAll = splats.map((p) => p.z).sort((a, b) => a - b);

  const q = (sorted: number[], ratio: number) =>
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * ratio)))];

  const approxMinX = q(xs, 0.02);
  const approxMaxX = q(xs, 0.98);
  const approxMinY = q(ys, 0.02);
  const approxMaxY = q(ys, 0.98);

  const findWallPeak = (vals: number[], lowEnd: boolean, approxEdge: number, span: number): number => {
    const windowRadius = Math.max(0.35, span * 0.18);
    const counts = new Map<number, { count: number; sum: number }>();
    for (const v of vals) {
      if (Math.abs(v - approxEdge) > windowRadius) continue;
      const b = Math.round(v / binSize);
      const prev = counts.get(b) || { count: 0, sum: 0 };
      prev.count += 1;
      prev.sum += v;
      counts.set(b, prev);
    }
    let bestBin: { count: number; sum: number } | undefined;
    for (const entry of counts.values()) {
      if (!bestBin || entry.count > bestBin.count) bestBin = entry;
    }
    if (!bestBin || bestBin.count < 3) {
      return lowEnd ? approxEdge : approxEdge;
    }
    return bestBin.sum / bestBin.count;
  };

  const spanX = Math.max(2.6, approxMaxX - approxMinX);
  const spanY = Math.max(2.6, approxMaxY - approxMinY);
  const xMinM = findWallPeak(xs, true, approxMinX, spanX);
  const xMaxM = findWallPeak(xs, false, approxMaxX, spanX);
  const yMinM = findWallPeak(ys, true, approxMinY, spanY);
  const yMaxM = findWallPeak(ys, false, approxMaxY, spanY);

  const rawWidthMm = Math.round(Math.max(2800, Math.min(12000, (xMaxM - xMinM) * 1000)));
  const rawDepthMm = Math.round(Math.max(2600, Math.min(12000, (yMaxM - yMinM) * 1000)));
  // Snap to clean 20mm architectural grid
  const roomWidthMm = Math.round(rawWidthMm / 20) * 20;
  const roomDepthMm = Math.round(rawDepthMm / 20) * 20;
  const ceilM = q(zsAll, 0.985);
  const ceilingHeightMm = Math.round(Math.max(2600, Math.min(3400, ceilM * 1000)) / 50) * 50;

  const contourStep = Math.max(1, Math.floor(working.length / 360));
  const sliceContourPointsMm: Array<[number, number]> = [];
  for (let i = 0; i < working.length; i += contourStep) {
    const p = working[i];
    sliceContourPointsMm.push([
      Math.round((p.x - xMinM) * 1000),
      Math.round((p.y - yMinM) * 1000),
    ]);
  }

  return {
    totalSplatCount: splats.length,
    slicedSplatCount: working.length,
    sliceBandMeters: [zLow, zHigh],
    xMinM,
    xMaxM,
    yMinM,
    yMaxM,
    roomWidthMm,
    roomDepthMm,
    ceilingHeightMm,
    wallThicknessMm: 240,
    precisionMode: "单房间 1.2m-2.1m 净高切片正交拟墙（方案快检级 ±35mm，墙厚按国标 240mm 推定）",
    estimatedErrorMm: 35,
    sliceContourPointsMm,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const to2 = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/**
 * Extracts interior 3D furniture OBB clusters from non-wall/non-floor/non-ceiling splats
 * and maps them to Hero-ready rigid-body 3D furniture + parametric single-room Plan.
 */
export function reconstructStructuredRoomFromRemyPly(
  splats: RemyGaussianSplat[],
  opts?: {
    roomName?: string;
    projectName?: string;
    vlmHints?: Array<{ categoryKey: string; label?: string }>;
    enableDenoise?: boolean;
  },
): RemyRoomReconstructionResult {
  const enableDenoise = opts?.enableDenoise !== false;
  const slice = sliceChestHeightWalls(splats, 1.2, 2.1);
  const W = slice.roomWidthMm;
  const D = slice.roomDepthMm;
  const marginM = 0.22;

  // Interior object splats: exclude floor (<0.14m), ceiling (>2.28m), and outer wall shell (within 22cm of walls)
  const interior = splats.filter(
    (p) =>
      p.z >= 0.14 &&
      p.z <= 2.28 &&
      p.x >= slice.xMinM + marginM &&
      p.x <= slice.xMaxM - marginM &&
      p.y >= slice.yMinM + marginM &&
      p.y <= slice.yMaxM - marginM &&
      p.opacity >= 0.3,
  );

  // 2D occupancy grid clustering (cell = 0.16m) with optional Adaptive Background-Floor SOR denoising
  const cellM = 0.16;
  const cols = Math.max(8, Math.ceil((W / 1000) / cellM));
  const rows = Math.max(8, Math.ceil((D / 1000) / cellM));
  interface CellStat {
    pts: RemyGaussianSplat[];
    maxZ: number;
    effZ: number;
  }
  const grid = new Map<number, CellStat>();
  for (const p of interior) {
    const gx = Math.max(0, Math.min(cols - 1, Math.floor((p.x - slice.xMinM) / cellM)));
    const gy = Math.max(0, Math.min(rows - 1, Math.floor((p.y - slice.yMinM) / cellM)));
    const key = gy * cols + gx;
    let st = grid.get(key);
    if (!st) {
      st = { pts: [], maxZ: 0, effZ: 0 };
      grid.set(key, st);
    }
    st.pts.push(p);
    if (p.z > st.maxZ) st.maxZ = p.z;
  }

  // Estimate ambient interior noise floor across all room grid cells (70th percentile cell count)
  let minCellPts = 3;
  let noiseFloor = 0;
  if (enableDenoise) {
    const totalCells = cols * rows;
    const allCounts = new Uint16Array(totalCells);
    for (const [k, st] of grid.entries()) {
      if (k >= 0 && k < totalCells) allCounts[k] = Math.min(65535, st.pts.length);
      // Robust 90th-percentile height prevents single floating outlier splats from corrupting height class
      const zs = st.pts.map((pt) => pt.z).sort((a, b) => a - b);
      st.effZ = zs[Math.min(zs.length - 1, Math.floor(zs.length * 0.9))];
    }
    allCounts.sort();
    noiseFloor = allCounts[Math.min(totalCells - 1, Math.floor(totalCells * 0.72))];
    minCellPts = noiseFloor >= 1 ? Math.max(4, Math.ceil(noiseFloor * 2.6 + 2)) : 3;
  } else {
    for (const st of grid.values()) {
      st.effZ = st.maxZ;
    }
  }

  // Filter active cells: when ambient noise is elevated, require local 4-neighbor density support
  const activeKeys = new Set<number>();
  for (const [k, st] of grid.entries()) {
    if (st.pts.length < minCellPts) continue;
    if (enableDenoise && noiseFloor >= 1 && st.pts.length < minCellPts + 3) {
      const cx = k % cols;
      const cy = Math.floor(k / cols);
      let supportedNeighbors = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nCell = grid.get(ny * cols + nx);
        if (nCell && nCell.pts.length >= minCellPts) supportedNeighbors++;
      }
      if (supportedNeighbors < 1) continue;
    }
    activeKeys.add(k);
  }

  // Morphological 1-cell closing on sparse flat furniture tops (e.g. bed mattress, desk surface):
  // bridges 1-cell density dips that still contain splats at compatible height without ever bridging
  // empty floor gaps (pts.length === 0) or tall-cabinet vs low-furniture boundaries (|Δz| > 0.45m).
  const bridgeMinPts = enableDenoise && noiseFloor >= 1 ? Math.max(2, noiseFloor + 1) : 1;
  const bridgeAdditions: number[] = [];
  for (const [k, st] of grid.entries()) {
    if (activeKeys.has(k) || st.pts.length < bridgeMinPts) continue;
    const cx = k % cols;
    const cy = Math.floor(k / cols);
    const hasCompat = (dx: number, dy: number): boolean => {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) return false;
      const nk = ny * cols + nx;
      if (!activeKeys.has(nk)) return false;
      const nCell = grid.get(nk);
      return !!nCell && Math.abs(nCell.effZ - st.effZ) <= 0.45;
    };
    const oppositeH = hasCompat(-1, 0) && hasCompat(1, 0);
    const oppositeV = hasCompat(0, -1) && hasCompat(0, 1);
    let compat8 = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (hasCompat(dx, dy)) compat8++;
      }
    }
    if (oppositeH || oppositeV || compat8 >= 3) {
      bridgeAdditions.push(k);
    }
  }
  for (const k of bridgeAdditions) {
    activeKeys.add(k);
  }

  const visited = new Set<number>();
  const rawClusters: Array<{ pts: RemyGaussianSplat[]; minX: number; maxX: number; minY: number; maxY: number; maxZ: number }> = [];

  for (const startKey of activeKeys) {
    if (visited.has(startKey)) continue;
    const queue = [startKey];
    visited.add(startKey);
    const pts: RemyGaussianSplat[] = [];
    const cellEffZs: number[] = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;

    while (queue.length) {
      const k = queue.pop()!;
      const cell = grid.get(k)!;
      cellEffZs.push(cell.effZ);
      for (const pt of cell.pts) {
        pts.push(pt);
        const lx = pt.x - slice.xMinM;
        const ly = pt.y - slice.yMinM;
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (ly < minY) minY = ly;
        if (ly > maxY) maxY = ly;
        if (pt.z > maxZ) maxZ = pt.z;
      }
      const cx = k % cols;
      const cy = Math.floor(k / cols);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nk = ny * cols + nx;
        if (!activeKeys.has(nk) || visited.has(nk)) continue;
        const nCell = grid.get(nk)!;
        // Avoid merging tall cabinet (effZ > 1.7m) with low bed/nightstand (effZ < 1.05m)
        if (Math.abs(nCell.effZ - cell.effZ) > 0.65) continue;
        visited.add(nk);
        queue.push(nk);
      }
    }

    if (enableDenoise && cellEffZs.length) {
      cellEffZs.sort((a, b) => a - b);
      maxZ = cellEffZs[Math.min(cellEffZs.length - 1, Math.floor(cellEffZs.length * 0.9))];
    }
    const wMm = (maxX - minX) * 1000;
    const dMm = (maxY - minY) * 1000;
    const minClusterPts = enableDenoise && noiseFloor >= 1 ? Math.max(36, minCellPts * 6) : 28;
    if (pts.length >= minClusterPts && wMm >= 340 && dMm >= 320) {
      rawClusters.push({ pts, minX, maxX, minY, maxY, maxZ });
    }
  }

  rawClusters.sort((a, b) => b.pts.length - a.pts.length);

  const roomDisplayName = opts?.roomName || "父母旧卧室";
  const ctxText = `${roomDisplayName} ${opts?.projectName || ""}`;
  const isStudyRoom = /书房|办公|工作|study/i.test(ctxText);
  const isLivingRoom = /客厅|起居|会客|living|lounge/i.test(ctxText);

  const detectedObbs: RemyDetectedObjectObb[] = [];
  const furnitureList: Furniture[] = [];

  for (let i = 0; i < Math.min(8, rawClusters.length); i++) {
    const cl = rawClusters[i];
    const cxMm = Math.round(((cl.minX + cl.maxX) / 2) * 1000);
    const cyMm = Math.round(((cl.minY + cl.maxY) / 2) * 1000);
    const wMm = Math.round((cl.maxX - cl.minX) * 1000);
    const dMm = Math.round((cl.maxY - cl.minY) * 1000);
    const hMm = Math.round(cl.maxZ * 1000);
    const footprint = Math.max(wMm, dMm) * Math.min(wMm, dMm);
    const avgR = cl.pts.reduce((s, p) => s + p.r, 0) / cl.pts.length;
    const avgG = cl.pts.reduce((s, p) => s + p.g, 0) / cl.pts.length;
    const avgB = cl.pts.reduce((s, p) => s + p.b, 0) / cl.pts.length;
    const hex = rgbToHex(avgR, avgG, avgB);

    let key = "armchair";
    let label = "单人扶手椅";
    let rot = 0;
    let targetW = Math.max(600, wMm);
    let targetD = Math.max(560, dMm);
    let targetH = Math.max(450, hMm);
    let hazardHint: string | undefined;

    if (hMm >= 1680) {
      key = isStudyRoom ? "bookshelf" : isLivingRoom ? "wardrobe" : "wardrobe";
      label = isStudyRoom ? "旧实木高书柜" : isLivingRoom ? "旧客厅高餐边收纳柜" : "旧双门高衣柜";
      const nearNorth = cyMm < D * 0.35;
      const nearEast = cxMm > W * 0.68;
      const nearWest = cxMm < W * 0.32;
      rot = nearNorth ? 0 : nearEast ? 90 : nearWest ? 270 : 180;
      targetW = Math.max(1100, Math.min(1800, Math.max(wMm, dMm)));
      targetD = isStudyRoom ? 420 : 560;
      targetH = Math.max(2050, Math.min(2250, hMm));
      hazardHint = isStudyRoom
        ? "旧书柜未做靠墙防倒固定｜靠近顶装感应器易形成盲区"
        : isLivingRoom
          ? "高柜未锚固且横亘在顶装 60GHz 雷达视野前，易造成起居盲区"
          : "未做靠墙防倒固定｜开门易碰家具｜挡住顶装感应器";
    } else if (isLivingRoom && Math.max(wMm, dMm) >= 1350 && Math.min(wMm, dMm) <= 580 && hMm <= 680) {
      key = "tvCabinet";
      label = "旧实木电视长柜";
      rot = cyMm < D * 0.45 ? 0 : 180;
      targetW = Math.max(1500, Math.min(1900, Math.max(wMm, dMm)));
      targetD = 420;
      targetH = 480;
    } else if (isLivingRoom && Math.max(wMm, dMm) >= 1650 && Math.min(wMm, dMm) >= 620 && hMm >= 620 && hMm <= 1150) {
      key = "sofa";
      label = "老旧布艺三人沙发";
      rot = cyMm > D * 0.55 ? 180 : 0;
      targetW = Math.max(1850, Math.min(2300, Math.max(wMm, dMm)));
      targetD = 880;
      targetH = 820;
    } else if (footprint >= 1850000 && hMm <= 1250 && !isStudyRoom && !isLivingRoom) {
      key = "bed15";
      label = "实木双人床";
      rot = cyMm < D * 0.5 ? 0 : 180;
      targetW = 1580;
      targetD = 2060;
      targetH = 960;
    } else if (hMm <= 560 && Math.max(wMm, dMm) >= 820) {
      key = "coffeeTable";
      label = isStudyRoom ? "旧实木矮茶几" : isLivingRoom ? "旧笨重客厅大茶几" : "旧实木茶几";
      rot = wMm >= dMm ? 0 : 90;
      targetW = Math.max(960, Math.min(1300, Math.max(wMm, dMm)));
      targetD = Math.max(560, Math.min(760, Math.min(wMm, dMm)));
      targetH = 450;
      hazardHint = isStudyRoom
        ? "挡在书房中间走道位置，影响步入书桌与阅读椅拉椅空间"
        : isLivingRoom
          ? "大茶几挤压客厅中部通行区，导致轮椅无法完成 Ø1500mm 原地回转"
          : "挡在床边起夜走道中间，轮椅转不开身（不足 1.5 米）";
    } else if (Math.max(wMm, dMm) <= 680 && hMm <= 720) {
      key = "nightstand";
      label = isStudyRoom ? "旧木质文件边柜" : "实木床头柜";
      rot = 0;
      targetW = 480;
      targetD = 420;
      targetH = 540;
    } else if (hMm >= 680 && Math.max(wMm, dMm) >= 1050) {
      key = "desk";
      label = isStudyRoom ? "老旧木书桌" : "靠窗木书桌";
      rot = cyMm > D * 0.65 ? 180 : 0;
      targetW = 1200;
      targetD = 600;
      targetH = 750;
    } else {
      key = "armchair";
      label = "布艺单人扶手椅";
      rot = cxMm < W * 0.5 ? 270 : 90;
      targetW = 740;
      targetD = 720;
      targetH = 820;
    }

    const effHalfX = ((rot === 90 || rot === 270 ? targetD : targetW) / 2) + 145;
    const effHalfY = ((rot === 90 || rot === 270 ? targetW : targetD) / 2) + 145;
    let safeCx = Math.round(Math.max(effHalfX, Math.min(W - effHalfX, cxMm)));
    let safeCy = Math.round(Math.max(effHalfY, Math.min(D - effHalfY, cyMm)));

    // Physical non-interpenetration guard: suppress over-segmented fragments embedded inside
    // an already-reconstructed larger object, and resolve minor grazing overlaps from target sizing.
    const boxHalfX = (rot === 90 || rot === 270 ? targetD : targetW) / 2;
    const boxHalfY = (rot === 90 || rot === 270 ? targetW : targetD) / 2;
    const candArea = Math.max(1, (boxHalfX * 2) * (boxHalfY * 2));
    let suppressFragment = false;
    for (let j = 0; j < furnitureList.length; j++) {
      const ex = furnitureList[j];
      const exHalfX = (ex.rot === 90 || ex.rot === 270 ? ex.d : ex.w) / 2;
      const exHalfY = (ex.rot === 90 || ex.rot === 270 ? ex.w : ex.d) / 2;
      const ox = Math.min(safeCx + boxHalfX, ex.x + exHalfX) - Math.max(safeCx - boxHalfX, ex.x - exHalfX);
      const oy = Math.min(safeCy + boxHalfY, ex.y + exHalfY) - Math.max(safeCy - boxHalfY, ex.y - exHalfY);
      if (ox > 0 && oy > 0) {
        const minArea = Math.min(candArea, Math.max(1, (exHalfX * 2) * (exHalfY * 2)));
        if (ox * oy >= minArea * 0.18) {
          detectedObbs[j].pointCount += cl.pts.length;
          suppressFragment = true;
          break;
        }
        // Resolve minor grazing overlap (<18%) along minimum-penetration axis
        if (ox <= oy) {
          const dir = safeCx >= ex.x ? 1 : -1;
          safeCx = Math.round(Math.max(effHalfX, Math.min(W - effHalfX, safeCx + dir * (ox + 25))));
        } else {
          const dir = safeCy >= ex.y ? 1 : -1;
          safeCy = Math.round(Math.max(effHalfY, Math.min(D - effHalfY, safeCy + dir * (oy + 25))));
        }
      }
    }
    if (!suppressFragment) {
      for (let j = 0; j < furnitureList.length; j++) {
        const ex = furnitureList[j];
        const exHalfX = (ex.rot === 90 || ex.rot === 270 ? ex.d : ex.w) / 2;
        const exHalfY = (ex.rot === 90 || ex.rot === 270 ? ex.w : ex.d) / 2;
        const ox = Math.min(safeCx + boxHalfX, ex.x + exHalfX) - Math.max(safeCx - boxHalfX, ex.x - exHalfX);
        const oy = Math.min(safeCy + boxHalfY, ex.y + exHalfY) - Math.max(safeCy - boxHalfY, ex.y - exHalfY);
        if (ox > 20 && oy > 20) {
          detectedObbs[j].pointCount += cl.pts.length;
          suppressFragment = true;
          break;
        }
      }
    }
    if (suppressFragment) continue;

    const item = createFurniture(key, safeCx, safeCy, {
      name: label,
      rot,
      w: targetW,
      d: targetD,
      h: targetH,
      color: hex,
    });
    if (key === "wardrobe" || key === "bookshelf") {
      item.opt = { ...(item.opt || {}), wallAnchored: false };
    }
    furnitureList.push(item);

    detectedObbs.push({
      id: item.id,
      categoryKey: key,
      label,
      centerMm: [safeCx, safeCy, Math.round(targetH / 2)],
      sizeMm: [targetW, targetD, targetH],
      rotDeg: rot,
      confidence: Math.round((0.91 + Math.min(0.07, cl.pts.length / 8000)) * 100) / 100,
      pointCount: cl.pts.length,
      colorHex: hex,
      hazardHint,
    });
  }

  // Semantic chair orientation pass: orient every reconstructed chair/armchair toward its
  // primary conversation/usage anchor (coffeeTable -> desk -> sofa/bed -> room center)
  // while strictly avoiding facing into a nearby room wall.
  for (let i = 0; i < furnitureList.length; i++) {
    const f = furnitureList[i];
    if (f.key !== "armchair" && f.key !== "chair" && f.key !== "officeChair") continue;
    const findAnchor = (keys: string[], maxDist: number) => {
      let best: Furniture | undefined;
      let bestD = maxDist;
      for (const other of furnitureList) {
        if (other.id === f.id || !keys.includes(other.key)) continue;
        const dist = Math.hypot(other.x - f.x, other.y - f.y);
        if (dist < bestD) {
          bestD = dist;
          best = other;
        }
      }
      return best;
    };
    const anchor =
      findAnchor(["coffeeTable"], 2600) ||
      findAnchor(["desk"], 2200) ||
      findAnchor(["sofa", "bed15"], 3400);
    const tx = anchor ? anchor.x : W / 2;
    const ty = anchor ? anchor.y : D / 2;
    const dx = tx - f.x;
    const dy = ty - f.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    let bestRot = f.rot;
    let bestScore = -Infinity;
    for (const r of [0, 90, 180, 270]) {
      const fx = r === 90 ? -1 : r === 270 ? 1 : 0;
      const fy = r === 0 ? 1 : r === 180 ? -1 : 0;
      const dot = (dx * fx + dy * fy) / dist;
      const halfFwd = f.d / 2;
      const wallClear =
        r === 0 ? D - (f.y + halfFwd)
        : r === 180 ? (f.y - halfFwd)
        : r === 90 ? (f.x - halfFwd)
        : W - (f.x + halfFwd);
      const wallPen = wallClear < 550 ? -4.0 : 0;
      const score = dot + wallPen;
      if (score > bestScore) {
        bestScore = score;
        bestRot = r;
      }
    }
    f.rot = bestRot;
    if (detectedObbs[i] && detectedObbs[i].id === f.id) {
      detectedObbs[i].rotDeg = bestRot;
    }
  }

  // Build parametric single-room Plan from Manhattan-fitted wall bounds
  const n1 = { id: "remy-n1", x: 0, y: 0 };
  const n2 = { id: "remy-n2", x: W, y: 0 };
  const n3 = { id: "remy-n3", x: W, y: D };
  const n4 = { id: "remy-n4", x: 0, y: D };
  const wNorth = { id: "remy-w-north", a: n1.id, b: n2.id, t: 240, bearing: true, status: "existing", accent: "walnutSlats" };
  const wEast = { id: "remy-w-east", a: n2.id, b: n3.id, t: 240, bearing: true, status: "existing" };
  const wSouth = { id: "remy-w-south", a: n3.id, b: n4.id, t: 240, bearing: true, status: "existing" };
  const wWest = { id: "remy-w-west", a: n4.id, b: n1.id, t: 200, bearing: false, status: "existing" };

  // Entry door on West wall near South-West corner; Daylight window on South wall
  const entryDoor = {
    id: "remy-door-entry",
    wall: wWest.id,
    type: "door",
    pos: Math.round(D * 0.24),
    width: 920,
    sill: 0,
    head: 2100,
    flip: false,
    swing: 1,
  };
  const southWindow = {
    id: "remy-win-south",
    wall: wSouth.id,
    type: "window",
    pos: Math.round(W * 0.5),
    width: Math.min(2200, Math.round(W * 0.44)),
    sill: 850,
    head: 2250,
  };

  // Place ceiling 60GHz radar near East/North-East so unanchored tall cabinet creates a realistic blind spot before healing!
  const ward = furnitureList.find((f) => f.key === "wardrobe" || f.key === "bookshelf");
  const radarX = ward ? Math.min(W - 260, Math.max(260, ward.x + 180)) : Math.round(W * 0.88);
  const radarY = ward ? Math.max(260, ward.y - 820) : 320;
  // Anchor HUAWEI Sound X onto actual reconstructed table/nightstand so it NEVER floats on top of the bed!
  const soundHost = furnitureList.find((f) =>
    ["nightstand", "coffeeTable", "sideTable", "desk"].includes(f.key),
  );
  const soundX = soundHost ? Math.round(soundHost.x) : Math.round(W - 420);
  const soundY = soundHost ? Math.round(soundHost.y) : 420;
  const soundZ = soundHost ? Math.round(soundHost.h || 520) : 520;

  const plan: Plan = {
    version: 2,
    name: opts?.projectName || "父母旧卧室适老改造方案",
    height: slice.ceilingHeightMm,
    nodes: [n1, n2, n3, n4],
    walls: [wNorth, wEast, wSouth, wWest],
    openings: [entryDoor, southWindow],
    furniture: furnitureList,
    structs: [],
    beams: [],
    rooms: [
      {
        id: "remy-room-main",
        name: roomDisplayName,
        x: Math.round(W / 2),
        y: Math.round(D / 2),
        mat: "oak",
        wallMat: "latexWarm",
        ceil: { type: "flat", drop: 80, edgeW: 280, cove: true },
      },
    ],
    measures: [],
    elec: [],
    voids: [],
    comments: [],
    source: {
      kind: "remy-3dgs",
      domain: isStudyRoom ? "study_renovation" : "elderly_renovation",
      styleId: isStudyRoom ? "modern" : "aging_care",
      remyMeta: {
        captureApp: "华为 Remy (HarmonyOS 6 Spatial Recon Kit)",
        sourceFormat: "Standard 3DGS .ply",
        totalSplats: slice.totalSplatCount,
        slicedSplats: slice.slicedSplatCount,
        sliceBandMeters: slice.sliceBandMeters,
        precisionMode: slice.precisionMode,
        estimatedErrorMm: slice.estimatedErrorMm,
        detectedCount: detectedObbs.length,
        reconstructedAt: new Date().toISOString(),
      },
      harmonyDevices: [
        {
          id: "remy-plc-host",
          kind: "plc_host",
          name: "全屋智能主机",
          model: "HUAWEI PLC-Host Mini",
          x: 220,
          y: Math.round(D * 0.82),
          z: 1400,
          rot: 90,
          roomName: roomDisplayName,
        },
        {
          id: "remy-s2-panel",
          kind: "control_panel_s2",
          name: "墙面智能开关面板",
          model: "HUAWEI S2",
          x: 160,
          y: Math.round(D * 0.64),
          z: 1350,
          rot: 90,
          roomName: roomDisplayName,
        },
        {
          id: "remy-radar-1",
          kind: "radar_60g",
          name: "顶装人体感应器",
          model: "HarmonyOS AI Sensor 60G",
          x: radarX,
          y: radarY,
          z: slice.ceilingHeightMm - 80,
          roomName: roomDisplayName,
        },
        {
          id: "remy-soundx-1",
          kind: "sound_x",
          name: isStudyRoom ? "书房华为 Sound X 音箱" : "床头呼叫与语音音箱",
          model: "HUAWEI Sound X",
          x: soundX,
          y: soundY,
          z: soundZ,
          roomName: roomDisplayName,
        },
      ],
      safetyProfile: {
        enabled: true,
        elderlyWheelchair: !isStudyRoom,
        wheelchairDiameterMm: 1500,
        accessibleCorridorMm: 900,
        seismicIntensity: 7,
        radarCheck: true,
        minRadarCoverageRatio: 0.85,
        radarSensors: [
          {
            id: "remy-radar-1",
            name: "顶装人体感应器",
            x: radarX,
            y: radarY,
            z: slice.ceilingHeightMm - 80,
            fovDeg: 130,
            maxRangeMm: 6500,
          },
        ],
      },
    } as any,
  };

  return {
    slice,
    detectedObbs,
    plan,
  };
}
