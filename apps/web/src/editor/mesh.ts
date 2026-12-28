// Vertex moves, loop cuts and vertex snapping on plain triangle arrays (9 numbers per triangle). No dependencies.
export type V = [number, number, number];
export type MeshEdit =
  | { type: "move"; at: V; delta: V }
  | { type: "cut"; axis: 0 | 1 | 2; t: number; scale: number };

const NEAR = 1e-4;
const key = (v: V) => v.map(n => Math.round(n / NEAR)).join();
const vertex = (p: ArrayLike<number>, i: number): V => [p[i], p[i + 1], p[i + 2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const distance = (a: V, b: V) => Math.hypot(...sub(a, b));

function normal(a: V, b: V, c: V): V {
  const u = sub(b, a), w = sub(c, a);
  const n: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** Vertices worth selecting: points in the middle of a flat area (triangulation leftovers) are left out. */
export function vertices(p: ArrayLike<number>): V[] {
  const all = new Map<string, { v: V; first: V; bent: boolean }>();
  for (let t = 0; t + 8 < p.length; t += 9) {
    const tri = [vertex(p, t), vertex(p, t + 3), vertex(p, t + 6)];
    const n = normal(tri[0], tri[1], tri[2]);
    for (const v of tri) {
      const seen = all.get(key(v));
      if (!seen) all.set(key(v), { v, first: n, bent: false });
      else if (seen.first[0] * n[0] + seen.first[1] * n[1] + seen.first[2] * n[2] < 0.9999) seen.bent = true;
    }
  }
  return [...all.values()].filter(x => x.bent).map(x => x.v);
}

export function nearest(list: V[], at: V, radius = Infinity): V | undefined {
  let best: V | undefined, near = radius;
  for (const v of list) { const d = distance(v, at); if (d <= near) { near = d; best = v; } }
  return best;
}

function move(p: number[], at: V, delta: V) {
  const out = p.slice();
  for (let i = 0; i < p.length; i += 3) if (distance(vertex(p, i), at) <= NEAR * 2) for (let k = 0; k < 3; k++) out[i + k] += delta[k];
  return out;
}

/** Adds a ring of edges where a plane crosses the mesh, then scales that ring about its centre. */
function cut(p: number[], axis: 0 | 1 | 2, t: number, scale: number) {
  let lo = Infinity, hi = -Infinity;
  for (let i = axis; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
  if (!(hi - lo > NEAR)) return p;
  const c = lo + (hi - lo) * Math.min(0.99, Math.max(0.01, t));
  const side = (v: V) => Math.abs(v[axis] - c) <= NEAR ? 0 : Math.sign(v[axis] - c);
  // Both triangles sharing an edge must get exactly the same point, so the ends are ordered first.
  const cross = (a: V, b: V): V => {
    const [x, y] = key(a) < key(b) ? [a, b] : [b, a], s = (c - x[axis]) / (y[axis] - x[axis]);
    const q: V = [x[0] + (y[0] - x[0]) * s, x[1] + (y[1] - x[1]) * s, x[2] + (y[2] - x[2]) * s];
    q[axis] = c;
    return q;
  };
  const out: number[] = [];
  const fan = (poly: V[]) => { for (let k = 1; k + 1 < poly.length; k++) out.push(...poly[0], ...poly[k], ...poly[k + 1]); };
  for (let i = 0; i < p.length; i += 9) {
    const tri = [vertex(p, i), vertex(p, i + 3), vertex(p, i + 6)];
    const s = tri.map(side);
    if (!(s.includes(1) && s.includes(-1))) { fan(tri); continue; }
    const below: V[] = [], above: V[] = [];
    tri.forEach((a, k) => {
      const next = (k + 1) % 3;
      if (s[k] <= 0) below.push(a);
      if (s[k] >= 0) above.push(a);
      if (s[k] * s[next] < 0) { const q = cross(a, tri[next]); below.push(q); above.push(q); }
    });
    fan(below); fan(above);
  }
  if (scale !== 1) {
    const ring: number[] = [];
    for (let i = 0; i < out.length; i += 3) if (Math.abs(out[i + axis] - c) <= NEAR) ring.push(i);
    for (let k = 0; k < 3; k++) {
      if (k === axis || !ring.length) continue;
      let a = Infinity, b = -Infinity;
      for (const i of ring) { a = Math.min(a, out[i + k]); b = Math.max(b, out[i + k]); }
      const mid = (a + b) / 2;
      for (const i of ring) out[i + k] = mid + (out[i + k] - mid) * scale;
    }
  }
  return out;
}

export function applyEdits(positions: ArrayLike<number>, edits: MeshEdit[]): number[] {
  return edits.reduce((p, e) => e.type === "move" ? move(p, e.at, e.delta) : cut(p, e.axis, e.t, e.scale), Array.from(positions));
}

export function validEdits(edits: unknown) {
  const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  return Array.isArray(edits) && edits.length <= 500 && edits.every((e: any) => e?.type === "move" ? vec(e.at) && vec(e.delta)
    : e?.type === "cut" && [0, 1, 2].includes(e.axis) && Number.isFinite(e.t) && Number.isFinite(e.scale) && e.scale >= 0);
}

/** The shortest shift that puts one of the moving points on one of the targets, or null when none is within reach. */
export function snapDelta(moving: V[], targets: V[], radius: number): V | null {
  let best: V | null = null, near = radius;
  for (const a of moving) for (const b of targets) {
    const d = distance(a, b);
    if (d <= near) { near = d; best = sub(b, a); }
  }
  return best;
}
