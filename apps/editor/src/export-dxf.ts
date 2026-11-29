import {
  detectRooms,
  footprint,
  wallGeometry,
  type Plan,
} from "../../../packages/scene-core/src/index.js";

function sanitizeDxfText(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim();
}

function fmt(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

/**
 * Generates a standards-compliant AutoCAD R12/LT2 ASCII DXF floorplan (units: mm).
 * Note: Plan coordinates have +Y pointing south (down on screen); DXF CAD uses +Y north (up),
 * so we negate Y (`-y`) so the exported CAD drawing is never vertically mirrored!
 */
export function exportPlanToDxf(plan: Plan): string {
  const out: string[] = [];
  const push = (code: number, value: string | number) => {
    out.push(String(code), String(value));
  };

  // HEADER
  push(0, "SECTION");
  push(2, "HEADER");
  push(9, "$ACADVER");
  push(1, "AC1009");
  push(9, "$INSUNITS");
  push(70, 4); // 4 = Millimeters
  push(0, "ENDSEC");

  // TABLES (LAYERS)
  push(0, "SECTION");
  push(2, "TABLES");
  push(0, "TABLE");
  push(2, "LAYER");
  push(70, 5);

  const layers: Array<{ name: string; color: number }> = [
    { name: "A-WALL", color: 7 },      // White/Black structural walls
    { name: "A-OPENING", color: 4 },   // Cyan doors & windows
    { name: "I-FURN", color: 3 },      // Green furniture footprints
    { name: "A-ROOM-TXT", color: 2 },  // Yellow room labels & areas
    { name: "I-FURN-TXT", color: 8 },  // Grey furniture annotations
  ];
  for (const lay of layers) {
    push(0, "LAYER");
    push(2, lay.name);
    push(70, 0);
    push(62, lay.color);
    push(6, "CONTINUOUS");
  }
  push(0, "ENDTAB");
  push(0, "ENDSEC");

  // ENTITIES
  push(0, "SECTION");
  push(2, "ENTITIES");

  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    push(0, "LINE");
    push(8, layer);
    push(10, fmt(x1));
    push(20, fmt(-y1));
    push(30, "0.0");
    push(11, fmt(x2));
    push(21, fmt(-y2));
    push(31, "0.0");
  };

  const addClosedPoly = (layer: string, pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 2) return;
    push(0, "POLYLINE");
    push(8, layer);
    push(66, 1);
    push(70, 1); // closed
    for (const p of pts) {
      push(0, "VERTEX");
      push(8, layer);
      push(10, fmt(p.x));
      push(20, fmt(-p.y));
      push(30, "0.0");
    }
    push(0, "SEQEND");
    push(8, layer);
  };

  const addText = (layer: string, x: number, y: number, heightMm: number, text: string) => {
    const clean = sanitizeDxfText(text);
    if (!clean) return;
    push(0, "TEXT");
    push(8, layer);
    push(10, fmt(x));
    push(20, fmt(-y));
    push(30, "0.0");
    push(40, fmt(heightMm));
    push(1, clean);
  };

  const geo = wallGeometry(plan);

  // 1. Walls (double-line architectural thickness with opening breaks)
  for (const g of geo.active) {
    const ht = g.ht || (g.w?.t ? g.w.t / 2 : 100);
    const ops = [...(g.ops || [])].sort((a: any, b: any) => a.s0 - b.s0);
    let cursor = -g.extA;
    const end = g.len + g.extB;

    const emitWallSpan = (s0: number, s1: number) => {
      if (s1 - s0 < 5) return;
      const p0L = { x: g.a.x + g.u.x * s0 + g.n.x * ht, y: g.a.y + g.u.y * s0 + g.n.y * ht };
      const p1L = { x: g.a.x + g.u.x * s1 + g.n.x * ht, y: g.a.y + g.u.y * s1 + g.n.y * ht };
      const p1R = { x: g.a.x + g.u.x * s1 - g.n.x * ht, y: g.a.y + g.u.y * s1 - g.n.y * ht };
      const p0R = { x: g.a.x + g.u.x * s0 - g.n.x * ht, y: g.a.y + g.u.y * s0 - g.n.y * ht };
      addClosedPoly("A-WALL", [p0L, p1L, p1R, p0R]);
    };

    for (const op of ops) {
      const o = op.o;
      emitWallSpan(cursor, op.s0);
      // Opening jambs & glazing/door leaf representation
      const j0L = { x: g.a.x + g.u.x * op.s0 + g.n.x * ht, y: g.a.y + g.u.y * op.s0 + g.n.y * ht };
      const j0R = { x: g.a.x + g.u.x * op.s0 - g.n.x * ht, y: g.a.y + g.u.y * op.s0 - g.n.y * ht };
      const j1L = { x: g.a.x + g.u.x * op.s1 + g.n.x * ht, y: g.a.y + g.u.y * op.s1 + g.n.y * ht };
      const j1R = { x: g.a.x + g.u.x * op.s1 - g.n.x * ht, y: g.a.y + g.u.y * op.s1 - g.n.y * ht };
      addLine("A-OPENING", j0L.x, j0L.y, j0R.x, j0R.y);
      addLine("A-OPENING", j1L.x, j1L.y, j1R.x, j1R.y);

      if (/window|bay|glass/i.test(o.type)) {
        // Double glazing lines along window centerline
        for (const off of [-ht * 0.25, ht * 0.25]) {
          addLine(
            "A-OPENING",
            g.a.x + g.u.x * op.s0 + g.n.x * off,
            g.a.y + g.u.y * op.s0 + g.n.y * off,
            g.a.x + g.u.x * op.s1 + g.n.x * off,
            g.a.y + g.u.y * op.s1 + g.n.y * off,
          );
        }
      } else if (["door", "double", "unequal"].includes(o.type)) {
        // Architectural door leaf + 8-segment swing chord
        const span = Math.max(100, op.s1 - op.s0);
        const side = o.side || 1;
        const hingeAtEnd = Boolean(o.hinge);
        const hx = g.a.x + g.u.x * (hingeAtEnd ? op.s1 : op.s0);
        const hy = g.a.y + g.u.y * (hingeAtEnd ? op.s1 : op.s0);
        const leafTipX = hx + g.n.x * side * span;
        const leafTipY = hy + g.n.y * side * span;
        addLine("A-OPENING", hx, hy, leafTipX, leafTipY);

        const dirAlong = hingeAtEnd ? -1 : 1;
        let prevX = leafTipX;
        let prevY = leafTipY;
        const steps = 8;
        for (let k = 1; k <= steps; k++) {
          const ang = (Math.PI / 2) * (k / steps);
          const nx =
            hx +
            g.n.x * side * span * Math.cos(ang) +
            g.u.x * dirAlong * span * Math.sin(ang);
          const ny =
            hy +
            g.n.y * side * span * Math.cos(ang) +
            g.u.y * dirAlong * span * Math.sin(ang);
          addLine("A-OPENING", prevX, prevY, nx, ny);
          prevX = nx;
          prevY = ny;
        }
      } else {
        // Sliding / pocket / hole centerline
        addLine(
          "A-OPENING",
          g.a.x + g.u.x * op.s0,
          g.a.y + g.u.y * op.s0,
          g.a.x + g.u.x * op.s1,
          g.a.y + g.u.y * op.s1,
        );
      }
      cursor = op.s1;
    }
    emitWallSpan(cursor, end);
  }

  // 2. Furniture footprints & annotations
  for (const f of plan.furniture || []) {
    const poly = footprint(f);
    if (poly.length >= 3) {
      addClosedPoly("I-FURN", poly);
    }
    addText(
      "I-FURN-TXT",
      f.x - Math.min(260, f.w * 0.35),
      f.y,
      90,
      `${f.name || f.key} (${Math.round(f.w)}x${Math.round(f.d)})`,
    );
  }

  // 3. Room names & areas
  const detected = detectRooms(plan, geo);
  for (const r of plan.rooms || []) {
    const region = (detected?.regions || []).find((reg: any) =>
      (reg.labels || []).some((l: any) => l.id === r.id),
    );
    const areaM2 = region
      ? (region.rects || []).reduce(
          (acc: number, b: any) => acc + Math.max(0, b.w) * Math.max(0, b.h),
          0,
        ) / 1_000_000
      : 0;
    const label = areaM2 > 0.1 ? `${r.name} (${areaM2.toFixed(1)} m2)` : r.name;
    addText("A-ROOM-TXT", r.x - 320, r.y, 160, label);
  }

  push(0, "ENDSEC");
  push(0, "EOF");
  return out.join("\r\n") + "\r\n";
}
