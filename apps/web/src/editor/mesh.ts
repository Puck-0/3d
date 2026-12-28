// Vertex moves, loop cuts and vertex snapping on plain triangle arrays (9 numbers per triangle). No dependencies.
export type V = [number, number, number];
export type MeshEdit =
  | { type: "move"; at: V; delta: V }
  | { type: "cut"; axis: 0 | 1 | 2; t: number; scale: number }
  | { type: "edge"; a: V; b: V; delta: V }
  | { type: "loop"; a: V; b: V; t: number; scale: number };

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

/** Welds the corners and pairs triangles back into quads: the two share the longest edge of both. */
function topology(p: ArrayLike<number>) {
  const ids = new Map<string, number>(), points: V[] = [], tris: number[][] = [];
  const id = (v: V) => {
    const k = key(v);
    let at = ids.get(k);
    if (at === undefined) { at = points.push(v) - 1; ids.set(k, at); }
    return at;
  };
  for (let t = 0; t + 8 < p.length; t += 9) tris.push([id(vertex(p, t)), id(vertex(p, t + 3)), id(vertex(p, t + 6))]);
  const normals = tris.map(([a, b, c]) => normal(points[a], points[b], points[c]));
  const longest = tris.map(t => {
    const len = t.map((a, k) => distance(points[a], points[t[(k + 1) % 3]]));
    return len.indexOf(Math.max(...len));
  });
  const owner = new Map<string, number>();
  tris.forEach((t, i) => t.forEach((a, k) => owner.set(`${a}_${t[(k + 1) % 3]}`, i)));
  const used = new Set<number>(), faces: { loop: number[]; tris: number[] }[] = [];
  tris.forEach((t, i) => {
    if (used.has(i)) return;
    used.add(i);
    const k = longest[i], u = t[k], v = t[(k + 1) % 3], w = t[(k + 2) % 3];
    const j = owner.get(`${v}_${u}`);
    if (j !== undefined && !used.has(j) && tris[j][longest[j]] === v && normals[i].reduce((s, n, a) => s + n * normals[j][a], 0) > 0.5) {
      used.add(j);
      const x = tris[j].find(q => q !== u && q !== v)!;
      faces.push({ loop: [v, w, u, x], tris: [i, j] });
    } else faces.push({ loop: t, tris: [i] });
  });
  return { points, tris, normals, faces };
}

const pair = (a: number, b: number) => a < b ? `${a}_${b}` : `${b}_${a}`;

function edgeIds({ faces }: ReturnType<typeof topology>) {
  const all = new Map<string, [number, number]>();
  for (const { loop } of faces) loop.forEach((a, k) => { const b = loop[(k + 1) % loop.length]; all.set(pair(a, b), [a, b]); });
  return [...all.values()];
}

/** Selectable edges: every edge except the diagonal inside a quad. */
export function edges(p: ArrayLike<number>): [V, V][] {
  const top = topology(p);
  return edgeIds(top).map(([a, b]) => [top.points[a], top.points[b]]);
}

/** Vertices worth selecting: corners, and crossings of four or more edges. */
export function vertices(p: ArrayLike<number>): V[] {
  const top = topology(p);
  const first = new Map<number, number[]>(), bent = new Set<number>(), degree = new Map<number, number>();
  top.tris.forEach((t, i) => t.forEach(v => {
    const seen = first.get(v), n = top.normals[i];
    if (!seen) first.set(v, n);
    else if (seen[0] * n[0] + seen[1] * n[1] + seen[2] * n[2] < 0.9999) bent.add(v);
  }));
  for (const e of edgeIds(top)) for (const v of e) degree.set(v, (degree.get(v) ?? 0) + 1);
  return top.points.filter((_, v) => bent.has(v) || degree.get(v)! >= 4);
}

export function closestOnSegment(p: V, a: V, b: V): V {
  const d = sub(b, a), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const t = l ? Math.min(1, Math.max(0, sub(p, a).reduce((s, n, k) => s + n * d[k], 0) / l)) : 0;
  return [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
}

export function closestOnTriangle(p: V, a: V, b: V, c: V): V {
  const n = normal(a, b, c), h = sub(p, a).reduce((s, x, k) => s + x * n[k], 0);
  const q: V = [p[0] - n[0] * h, p[1] - n[1] * h, p[2] - n[2] * h];
  const inside = ([[a, b], [b, c], [c, a]] as [V, V][]).every(([x, y]) => normal(x, y, q).reduce((s, m, k) => s + m * n[k], 0) > 0);
  if (inside) return q;
  const on = [closestOnSegment(p, a, b), closestOnSegment(p, b, c), closestOnSegment(p, c, a)];
  return nearest(on, p)!;
}

export function nearestEdge(list: [V, V][], at: V): [V, V] | undefined {
  let best: [V, V] | undefined, near = Infinity;
  for (const e of list) { const d = distance(at, closestOnSegment(at, e[0], e[1])); if (d < near) { near = d; best = e; } }
  return best;
}

/** Cuts a ring across the quads, starting at one edge. It stops at triangles, like the poles of a sphere. */
function loopCut(p: number[], a: V, b: V, t: number, scale: number) {
  const top = topology(p), { points, faces } = top;
  // Matched by distance, because stored points have been through single precision.
  const find = (v: V) => points.findIndex(q => distance(q, v) <= NEAR * 2);
  const start = [find(a), find(b)];
  if (start[0] < 0 || start[1] < 0) return p; // The edge no longer exists.
  const beside = new Map<string, number[]>();
  faces.forEach((f, i) => f.loop.forEach((x, k) => {
    const id = pair(x, f.loop[(k + 1) % f.loop.length]);
    beside.set(id, [...(beside.get(id) ?? []), i]);
  }));
  if (!beside.has(pair(start[0], start[1]))) return p;
  const s = Math.min(0.99, Math.max(0.01, t));
  const split = new Map<string, V>(), queue: [number, number][] = [[start[0], start[1]]];
  const add = (x: number, y: number) => {
    if (split.has(pair(x, y))) return false;
    split.set(pair(x, y), points[x].map((n, k) => n + (points[y][k] - n) * s) as V);
    return true;
  };
  add(...queue[0]);
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const i of beside.get(pair(x, y))!) {
      const loop = faces[i].loop;
      if (loop.length !== 4) continue;
      const k = loop.findIndex((q, n) => pair(q, loop[(n + 1) % 4]) === pair(x, y));
      // The opposite edge, ordered so that its first end is on the same side as x.
      const c = loop[(k + 2) % 4], d = loop[(k + 3) % 4];
      const next: [number, number] = loop[k] === x ? [d, c] : [c, d];
      if (add(...next)) queue.push(next);
    }
  }
  if (scale !== 1) {
    const ring = [...split.values()];
    const mid = [0, 1, 2].map(k => (Math.min(...ring.map(v => v[k])) + Math.max(...ring.map(v => v[k]))) / 2);
    for (const v of ring) for (let k = 0; k < 3; k++) v[k] = mid[k] + (v[k] - mid[k]) * scale;
  }
  const out: number[] = [];
  const tri = (x: V, y: V, z: V) => out.push(...x, ...y, ...z);
  // The longer diagonal, so that the pairing above finds the same quad again.
  const quad = (q: V[]) => distance(q[0], q[2]) >= distance(q[1], q[3])
    ? (tri(q[0], q[1], q[2]), tri(q[0], q[2], q[3])) : (tri(q[1], q[2], q[3]), tri(q[1], q[3], q[0]));
  for (const f of faces) {
    const n = f.loop.length;
    const cuts = f.loop.map((x, k) => split.get(pair(x, f.loop[(k + 1) % n])));
    const at = f.loop.map(x => points[x]), count = cuts.filter(Boolean).length;
    if (!count) { for (const i of f.tris) { const [x, y, z] = top.tris[i]; tri(points[x], points[y], points[z]); } continue; }
    const k = cuts.findIndex(Boolean);
    if (n === 4 && count === 2 && cuts[(k + 2) % 4]) {
      const [p0, p1, p2, p3] = [0, 1, 2, 3].map(j => at[(k + j) % 4]);
      quad([p0, cuts[k]!, cuts[(k + 2) % 4]!, p3]);
      quad([cuts[k]!, p1, p2, cuts[(k + 2) % 4]!]);
    } else if (n === 3 && count === 1) {
      tri(at[k], cuts[k]!, at[(k + 2) % 3]);
      tri(cuts[k]!, at[(k + 1) % 3], at[(k + 2) % 3]);
    } else {
      const ring = at.flatMap((v, j) => cuts[j] ? [v, cuts[j]!] : [v]);
      const c = [0, 1, 2].map(a => ring.reduce((sum, v) => sum + v[a], 0) / ring.length) as V;
      ring.forEach((v, j) => tri(c, v, ring[(j + 1) % ring.length]));
    }
  }
  return out;
}

export function nearest(list: V[], at: V, radius = Infinity): V | undefined {
  let best: V | undefined, near = radius;
  for (const v of list) { const d = distance(v, at); if (d <= near) { near = d; best = v; } }
  return best;
}

function move(p: number[], at: V[], delta: V) {
  const out = p.slice();
  for (let i = 0; i < p.length; i += 3) {
    const v = vertex(p, i);
    if (at.some(a => distance(v, a) <= NEAR * 2)) for (let k = 0; k < 3; k++) out[i + k] += delta[k];
  }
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
  const tri = (x: V, y: V, z: V) => out.push(...x, ...y, ...z);
  const emit = (poly: V[]) => {
    if (poly.length === 4 && distance(poly[0], poly[2]) < distance(poly[1], poly[3])) poly = [...poly.slice(1), poly[0]];
    for (let k = 1; k + 1 < poly.length; k++) tri(poly[0], poly[k], poly[k + 1]);
  };
  // Whole faces are cut, not triangles, so no points appear on the hidden diagonals and quads stay quads.
  const top = topology(p);
  for (const f of top.faces) {
    const loop = f.loop.map(i => top.points[i]), s = loop.map(side);
    if (!(s.includes(1) && s.includes(-1))) {
      for (const i of f.tris) { const [x, y, z] = top.tris[i]; tri(top.points[x], top.points[y], top.points[z]); }
      continue;
    }
    const below: V[] = [], above: V[] = [];
    loop.forEach((a, k) => {
      const next = (k + 1) % loop.length;
      if (s[k] <= 0) below.push(a);
      if (s[k] >= 0) above.push(a);
      if (s[k] * s[next] < 0) { const q = cross(a, loop[next]); below.push(q); above.push(q); }
    });
    emit(below); emit(above);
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
  return edits.reduce((p, e) => {
    switch (e.type) {
      case "move": return move(p, [e.at], e.delta);
      case "edge": return move(p, [e.a, e.b], e.delta);
      case "cut": return cut(p, e.axis, e.t, e.scale);
      case "loop": return loopCut(p, e.a, e.b, e.t, e.scale);
    }
  }, Array.from(positions));
}

export function validEdits(edits: unknown) {
  const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const size = (e: any) => Number.isFinite(e.t) && Number.isFinite(e.scale) && e.scale >= 0;
  return Array.isArray(edits) && edits.length <= 500 && edits.every((e: any) =>
    e?.type === "move" ? vec(e.at) && vec(e.delta)
      : e?.type === "edge" ? vec(e.a) && vec(e.b) && vec(e.delta)
      : e?.type === "loop" ? vec(e.a) && vec(e.b) && size(e)
      : e?.type === "cut" && [0, 1, 2].includes(e.axis) && size(e));
}

export type Targets = { points?: V[]; segments?: [V, V][]; triangles?: [V, V, V][] };

/** The shortest shift that puts one of the moving points on a target, or null when none is within reach. */
export function snapDelta(moving: V[], { points = [], segments = [], triangles = [] }: Targets, radius: number): V | null {
  let best: V | null = null, near = radius;
  const offer = (a: V, b: V) => { const d = distance(a, b); if (d <= near) { near = d; best = sub(b, a); } };
  for (const a of moving) {
    for (const b of points) offer(a, b);
    for (const [x, y] of segments) offer(a, closestOnSegment(a, x, y));
    for (const [x, y, z] of triangles) offer(a, closestOnTriangle(a, x, y, z));
  }
  return best;
}
