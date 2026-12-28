// NURBS surfaces: exact evaluation, analytic normals and curvature, tolerance-based tessellation and thickening.
// No imports on purpose: usable from the UI thread, a Web Worker or a test.
// Algorithm names (A2.1 ...) refer to Piegl & Tiller, "The NURBS Book".

export type Vec3 = [number, number, number];
/** points[i][j]: i runs along u, j along v. A fourth value is the weight (1 when omitted). */
export type Surface = { points: number[][][]; degreeU: number; degreeV: number; knotsU: number[]; knotsV: number[] };
export type Mesh = { positions: number[]; normals: number[]; uvs: number[]; index: number[] };
export type Quality = { tolerance?: number; angle?: number; maxSegments?: number };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const mix = (a: number, b: number) => (a + b) / 2;

/** Uniform knots that make the surface start and end exactly on the outer control points. */
export function clampedKnots(count: number, degree: number) {
  const inner = count - degree - 1;
  return [...Array<number>(degree + 1).fill(0), ...Array.from({ length: inner }, (_, i) => (i + 1) / (inner + 1)), ...Array<number>(degree + 1).fill(1)];
}

/** Validates a control grid from a script. Degrees are lowered when a direction has too few points. */
export function makeSurface(points: number[][][], degreeU = 3, degreeV = 3): Surface {
  if (!Array.isArray(points) || points.length < 2 || !Array.isArray(points[0]) || points[0].length < 2)
    throw new Error("nurbs: needs at least 2 rows of at least 2 points");
  const cols = points[0].length;
  for (const row of points) {
    if (!Array.isArray(row) || row.length !== cols) throw new Error("nurbs: every row needs the same number of points");
    for (const p of row) {
      if (!Array.isArray(p) || p.length < 3 || !p.every(Number.isFinite)) throw new Error("nurbs: each point is [x,y,z] or [x,y,z,weight]");
      if (p.length > 3 && !(p[3] > 0)) throw new Error("nurbs: weights must be positive");
    }
  }
  const fit = (d: number, n: number) => Math.max(1, Math.min(Math.round(d) || 1, n - 1, 7));
  const du = fit(degreeU, points.length), dv = fit(degreeV, cols);
  return { points, degreeU: du, degreeV: dv, knotsU: clampedKnots(points.length, du), knotsV: clampedKnots(cols, dv) };
}

function findSpan(n: number, degree: number, u: number, knots: number[]) { // A2.1
  if (u >= knots[n]) { let s = n - 1; while (knots[s] === knots[s + 1]) s--; return s; }
  let lo = degree, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (u < knots[m]) hi = m; else lo = m; }
  return lo;
}

/** Non-zero basis functions and their first two derivatives (A2.3). */
function basis(span: number, u: number, p: number, knots: number[]) {
  const ndu = Array.from({ length: p + 1 }, () => new Array<number>(p + 1).fill(0));
  const left: number[] = [], right: number[] = [];
  ndu[0][0] = 1;
  for (let j = 1; j <= p; j++) {
    left[j] = u - knots[span + 1 - j]; right[j] = knots[span + j] - u;
    let saved = 0;
    for (let r = 0; r < j; r++) {
      ndu[j][r] = right[r + 1] + left[j - r];
      const temp = ndu[r][j - 1] / ndu[j][r];
      ndu[r][j] = saved + right[r + 1] * temp;
      saved = left[j - r] * temp;
    }
    ndu[j][j] = saved;
  }
  const ders = Array.from({ length: 3 }, () => new Array<number>(p + 1).fill(0));
  for (let j = 0; j <= p; j++) ders[0][j] = ndu[j][p];
  const order = Math.min(2, p);
  for (let r = 0; r <= p; r++) {
    let s1 = 0, s2 = 1;
    const a = [new Array<number>(p + 1).fill(0), new Array<number>(p + 1).fill(0)];
    a[0][0] = 1;
    for (let k = 1; k <= order; k++) {
      let d = 0;
      const rk = r - k, pk = p - k;
      if (r >= k) { a[s2][0] = a[s1][0] / ndu[pk + 1][rk]; d = a[s2][0] * ndu[rk][pk]; }
      const from = rk >= -1 ? 1 : -rk, to = r - 1 <= pk ? k - 1 : p - r;
      for (let j = from; j <= to; j++) { a[s2][j] = (a[s1][j] - a[s1][j - 1]) / ndu[pk + 1][rk + j]; d += a[s2][j] * ndu[rk + j][pk]; }
      if (r <= pk) { a[s2][k] = -a[s1][k - 1] / ndu[pk + 1][r]; d += a[s2][k] * ndu[r][pk]; }
      ders[k][r] = d;
      [s1, s2] = [s2, s1];
    }
  }
  for (let k = 1, f = p; k <= order; f *= p - k, k++) for (let j = 0; j <= p; j++) ders[k][j] *= f;
  return ders;
}

export type Derivs = { p: Vec3; du: Vec3; dv: Vec3; duu: Vec3; duv: Vec3; dvv: Vec3 };

/** Point and partial derivatives of the rational surface (A3.6 and A4.4). */
export function evaluate(s: Surface, u: number, v: number): Derivs {
  const su = findSpan(s.points.length, s.degreeU, u, s.knotsU), sv = findSpan(s.points[0].length, s.degreeV, v, s.knotsV);
  const Nu = basis(su, u, s.degreeU, s.knotsU), Nv = basis(sv, v, s.degreeV, s.knotsV);
  // Homogeneous derivatives [wx, wy, wz, w] for (0,0) (1,0) (0,1) (2,0) (1,1) (0,2).
  const orders = [[0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2]];
  const H = orders.map(() => [0, 0, 0, 0]);
  for (let a = 0; a <= s.degreeU; a++) for (let b = 0; b <= s.degreeV; b++) {
    const c = s.points[su - s.degreeU + a][sv - s.degreeV + b], w = c[3] ?? 1;
    orders.forEach(([k, l], i) => {
      const n = Nu[k][a] * Nv[l][b], h = H[i];
      h[0] += n * c[0] * w; h[1] += n * c[1] * w; h[2] += n * c[2] * w; h[3] += n * w;
    });
  }
  const [A, Au, Av, Auu, Auv, Avv] = H;
  const out = (f: (k: number) => number): Vec3 => [f(0), f(1), f(2)];
  const w = A[3];
  const p = out(k => A[k] / w);
  const du = out(k => (Au[k] - Au[3] * p[k]) / w);
  const dv = out(k => (Av[k] - Av[3] * p[k]) / w);
  const duu = out(k => (Auu[k] - 2 * Au[3] * du[k] - Auu[3] * p[k]) / w);
  const duv = out(k => (Auv[k] - Au[3] * dv[k] - Av[3] * du[k] - Auv[3] * p[k]) / w);
  const dvv = out(k => (Avv[k] - 2 * Av[3] * dv[k] - Avv[3] * p[k]) / w);
  return { p, du, dv, duu, duv, dvv };
}

/** Unit normal (du x dv). At a pole or a collapsed edge it is taken just inside the surface. */
export function normalAt(s: Surface, u: number, v: number): Vec3 {
  for (const step of [0, 1e-6, 1e-4, 1e-2]) {
    const e = evaluate(s, u + (u < 0.5 ? step : -step), v + (v < 0.5 ? step : -step));
    const n = cross(e.du, e.dv), l = len(n);
    if (l > 1e-9 * (len(e.du) * len(e.dv) + 1e-12)) return [n[0] / l, n[1] / l, n[2] / l];
  }
  return [0, 1, 0];
}

/** Principal, mean and Gaussian curvature. The sign follows the normal du x dv. */
export function curvature(s: Surface, u: number, v: number) {
  const e = evaluate(s, u, v), n = normalAt(s, u, v);
  const E = dot(e.du, e.du), F = dot(e.du, e.dv), G = dot(e.dv, e.dv);
  const L = dot(e.duu, n), M = dot(e.duv, n), N = dot(e.dvv, n);
  const det = E * G - F * F;
  if (det < 1e-18) return { gaussian: 0, mean: 0, k1: 0, k2: 0 }; // undefined at a pole
  const gaussian = (L * N - M * M) / det, mean = (E * N - 2 * F * M + G * L) / (2 * det);
  const root = Math.sqrt(Math.max(0, mean * mean - gaussian));
  return { gaussian, mean, k1: mean + root, k2: mean - root };
}

/** Interior knots repeated `degree` times: the surface may fold there, so each side needs its own normal. */
function creases(knots: number[], degree: number) {
  return new Set(knots.filter(k => k > 0 && k < 1 && knots.filter(x => x === k).length >= degree));
}
const NUDGE = 1e-7;

/**
 * Picks u and v parameters so that the flat triangles stay within `tolerance` (metres) of the true surface
 * and neighbouring normals differ by less than `angle` degrees. A full grid, so there are never cracks.
 */
export function parameters(s: Surface, { tolerance = 0.001, angle = 8, maxSegments = 128 }: Quality = {}) {
  const cosine = Math.cos((angle * Math.PI) / 180);
  const start = (knots: number[], degree: number) => {
    const k = [...new Set(knots)];
    const parts = Math.max(1, degree);
    const out = k.slice(1).flatMap((b, i) => Array.from({ length: parts }, (_, j) => k[i] + (b - k[i]) * j / parts));
    return [...out, k[k.length - 1]];
  };
  let us = start(s.knotsU, s.degreeU), vs = start(s.knotsV, s.degreeV);
  const point = (u: number, v: number) => evaluate(s, u, v).p;
  const away = (m: Vec3, a: Vec3, b: Vec3) => len(sub(m, [mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])]));
  // Normals are read just inside the interval, so a fold at one of its ends is not mistaken for curvature.
  const bends = (a: [number, number], b: [number, number]) => {
    const du = Math.sign(b[0] - a[0]) * NUDGE, dv = Math.sign(b[1] - a[1]) * NUDGE;
    return away(point(mix(a[0], b[0]), mix(a[1], b[1])), point(...a), point(...b)) > tolerance
      || dot(normalAt(s, a[0] + du, a[1] + dv), normalAt(s, b[0] - du, b[1] - dv)) < cosine;
  };

  for (let pass = 0; pass < 10; pass++) {
    const splitU = new Set<number>(), splitV = new Set<number>();
    for (let i = 0; i < us.length - 1; i++) if (vs.some(v => bends([us[i], v], [us[i + 1], v]))) splitU.add(i);
    for (let j = 0; j < vs.length - 1; j++) if (us.some(u => bends([u, vs[j]], [u, vs[j + 1]]))) splitV.add(j);
    // Twisted cells: edges are straight but the middle is off the diagonal.
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
      if (splitU.has(i) || splitV.has(j)) continue;
      if (away(point(mix(us[i], us[i + 1]), mix(vs[j], vs[j + 1])), point(us[i], vs[j]), point(us[i + 1], vs[j + 1])) > tolerance) { splitU.add(i); splitV.add(j); }
    }
    const refine = (list: number[], split: Set<number>) => {
      let room = maxSegments - (list.length - 1);
      return list.flatMap((t, i) => split.has(i) && room-- > 0 ? [t, mix(t, list[i + 1])] : [t]);
    };
    const nextU = refine(us, splitU), nextV = refine(vs, splitV);
    if (nextU.length === us.length && nextV.length === vs.length) break;
    us = nextU; vs = nextV;
  }
  return { us, vs };
}

export function tessellate(s: Surface, quality?: Quality): Mesh {
  const { us, vs } = parameters(s, quality);
  // A fold gets two rows of vertices at the same place, one for each side: [parameter, side].
  const sides = (list: number[], folds: Set<number>) => list.flatMap((t): [number, number][] => folds.has(t) ? [[t, -1], [t, 1]] : [[t, 0]]);
  const U = sides(us, creases(s.knotsU, s.degreeU)), V = sides(vs, creases(s.knotsV, s.degreeV));
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = [];
  for (const [u, a] of U) for (const [v, b] of V) {
    positions.push(...evaluate(s, u, v).p);
    normals.push(...normalAt(s, u + a * NUDGE, v + b * NUDGE));
    uvs.push(u, v);
  }
  const row = V.length;
  for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < row - 1; j++) {
    if (U[i][0] === U[i + 1][0] || V[j][0] === V[j + 1][0]) continue; // zero width: the two sides of a fold
    const a = i * row + j, b = a + row;
    index.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return { positions, normals, uvs, index };
}

/**
 * Turns a surface mesh into a closed shell. Positive thickness grows against the normal, negative along it.
 * The result is closed and outward-facing, so it can be used in cut / join / common.
 */
export function thicken(mesh: Mesh, thickness: number): Mesh {
  if (!thickness) return mesh;
  // Weld seams and poles, so the two sides of a seam move together.
  const ids = new Map<string, number>(), at: number[] = [], remap: number[] = [];
  const P: Vec3[] = [], N: Vec3[] = [];
  for (let i = 0; i < mesh.positions.length / 3; i++) {
    const p = mesh.positions.slice(i * 3, i * 3 + 3) as Vec3;
    const key = p.map(x => Math.round(x * 1e5)).join();
    let id = ids.get(key);
    if (id === undefined) { id = P.length; ids.set(key, id); P.push(p); N.push([0, 0, 0]); at.push(i); }
    remap[i] = id;
    for (let k = 0; k < 3; k++) N[id][k] += mesh.normals[i * 3 + k];
  }
  const inner = P.map((p, i): Vec3 => {
    const l = len(N[i]) || 1;
    return [p[0] - thickness * N[i][0] / l, p[1] - thickness * N[i][1] / l, p[2] - thickness * N[i][2] / l];
  });

  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = [];
  const vertex = (p: Vec3, n: Vec3, from: number) => {
    positions.push(...p); normals.push(...n); uvs.push(mesh.uvs[from * 2], mesh.uvs[from * 2 + 1]);
    return positions.length / 3 - 1;
  };
  const count = mesh.positions.length / 3;
  for (let i = 0; i < count; i++) vertex(P[remap[i]], mesh.normals.slice(i * 3, i * 3 + 3) as Vec3, i);
  for (let i = 0; i < count; i++) vertex(inner[remap[i]], mesh.normals.slice(i * 3, i * 3 + 3).map(x => -x) as Vec3, i);

  const edges = new Map<string, [number, number]>();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const tri = mesh.index.slice(t, t + 3), [a, b, c] = tri.map(i => remap[i]);
    if (a === b || b === c || a === c) continue;
    const before = cross(sub(P[b], P[a]), sub(P[c], P[a])), after = cross(sub(inner[b], inner[a]), sub(inner[c], inner[a]));
    if (dot(before, after) < 0) throw new Error("nurbs: the thickness is larger than the surface's bend radius, so it crosses itself. Reduce it");
    index.push(...tri, tri[0] + count, tri[2] + count, tri[1] + count);
    for (let k = 0; k < 3; k++) edges.set(`${remap[tri[k]]}>${remap[tri[(k + 1) % 3]]}`, [tri[k], tri[(k + 1) % 3]]);
  }
  // An edge without its opposite is on the border: close it with a wall (flat normals).
  for (const [key, [i, j]] of edges) {
    if (edges.has(key.split(">").reverse().join(">"))) continue;
    const a = P[remap[i]], b = P[remap[j]], c = inner[remap[i]], d = inner[remap[j]];
    const n = cross(sub(c, a), sub(b, a)), l = len(n) || 1, flat: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
    const [va, vb, vc, vd] = [vertex(a, flat, i), vertex(b, flat, j), vertex(c, flat, i), vertex(d, flat, j)];
    index.push(va, vc, vb, vb, vc, vd);
  }
  if (thickness < 0) { // grown outwards: the original side is now the inner one
    for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
    for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  }
  return { positions, normals, uvs, index };
}

export function nurbsMesh(points: number[][][], degreeU: number, degreeV: number, thickness: number, quality?: Quality): Mesh {
  return thicken(tessellate(makeSurface(points, degreeU, degreeV), quality), thickness);
}
