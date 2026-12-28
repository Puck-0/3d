// Geometry kernel: turns part descriptions into meshes. Every solid built here is closed, so it can be cut and joined.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBVH } from "three-mesh-bvh";
import Module, { type ManifoldToplevel, type Manifold } from "manifold-3d";
import { nurbsMesh } from "../geometry/nurbs";

let wasm: ManifoldToplevel | undefined;
export async function initKernel(wasmUrl?: string) {
  if (wasm) return;
  const m = await Module(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
  m.setup();
  wasm = m;
}

export type Node = { kind: string; params?: unknown[]; position?: number[]; rotation?: number[]; scale?: number[] };
type P = number[];
const v3 = (p: P) => new THREE.Vector3(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);

/** Indexed mesh with outward faces (flips the winding if the volume comes out negative). */
export function solid(positions: number[], index: number[]) {
  let volume = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(positions, index[i] * 3); b.fromArray(positions, index[i + 1] * 3); c.fromArray(positions, index[i + 2] * 3);
    volume += a.dot(b.cross(c));
  }
  if (volume < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
}

/** Welds equal positions and drops collapsed triangles; other attributes are discarded. */
export function weld(g: THREE.BufferGeometry, eps = 1e-5) {
  const src = g.getAttribute("position"), idx = g.index, map = new Map<string, number>();
  const pos: number[] = [], index: number[] = [], tri: number[] = [];
  const n = idx ? idx.count : src.count;
  for (let i = 0; i < n; i++) {
    const k = idx ? idx.getX(i) : i;
    const x = src.getX(k), y = src.getY(k), z = src.getZ(k);
    const key = `${Math.round(x / eps)},${Math.round(y / eps)},${Math.round(z / eps)}`;
    let at = map.get(key);
    if (at === undefined) { at = pos.length / 3; map.set(key, at); pos.push(x, y, z); }
    tri.push(at);
    if (tri.length === 3) {
      if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) index.push(...tri);
      tri.length = 0;
    }
  }
  return solid(pos, index);
}

/** Normals weighted by corner angle; edges sharper than `crease` degrees stay crisp. */
export function shade(g: THREE.BufferGeometry, crease = 38) {
  const w = weld(g), pos = w.getAttribute("position"), index = w.index!.array;
  const faces = index.length / 3, normal: THREE.Vector3[] = [], angle = new Float32Array(index.length);
  const around: number[][] = Array.from({ length: pos.count }, () => []);
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let f = 0; f < faces; f++) {
    for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pos, index[f * 3 + k]);
    normal.push(new THREE.Vector3().crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0])).normalize());
    for (let k = 0; k < 3; k++) {
      angle[f * 3 + k] = e1.subVectors(p[(k + 1) % 3], p[k]).angleTo(e2.subVectors(p[(k + 2) % 3], p[k])) || 0;
      around[index[f * 3 + k]].push(f * 3 + k);
    }
  }
  const limit = Math.cos(THREE.MathUtils.degToRad(crease));
  const outPos = new Float32Array(index.length * 3), outNor = new Float32Array(index.length * 3), sum = new THREE.Vector3();
  for (let c = 0; c < index.length; c++) {
    const mine = normal[(c / 3) | 0];
    sum.set(0, 0, 0);
    for (const o of around[index[c]]) {
      const n = normal[(o / 3) | 0];
      if (n.dot(mine) >= limit) sum.addScaledVector(n, angle[o]);
    }
    (sum.lengthSq() ? sum.normalize() : sum.copy(mine)).toArray(outNor, c * 3);
    outPos.set([pos.getX(index[c]), pos.getY(index[c]), pos.getZ(index[c])], c * 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(outNor, 3));
  return mergeVertices(out, 1e-5);
}

/**
 * Natural cubic spline (continuous curvature, so reflections flow without kinks),
 * kept close to the given values so abrupt changes do not overshoot.
 */
export function fair(xs: number[], ys: number[]) {
  const n = xs.length, h = xs.slice(1).map((x, i) => Math.max(1e-6, x - xs[i]));
  const m = new Array<number>(n).fill(0), c = new Array<number>(n).fill(0), d = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const diag = 2 * (h[i - 1] + h[i]) - h[i - 1] * c[i - 1];
    c[i] = h[i] / diag;
    d[i] = (6 * ((ys[i + 1] - ys[i]) / h[i] - (ys[i] - ys[i - 1]) / h[i - 1]) - h[i - 1] * d[i - 1]) / diag;
  }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (x: number) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], u = 1 - t;
    const value = u * ys[i] + t * ys[i + 1] + (h[i] * h[i] / 6) * ((u ** 3 - u) * m[i] + (t ** 3 - t) * m[i + 1]);
    const lo = Math.min(ys[i], ys[i + 1]), hi = Math.max(ys[i], ys[i + 1]), slack = (hi - lo) * 0.12 + 0.012;
    return Math.min(hi + slack, Math.max(lo - slack, value));
  };
}

/** Curve through 2D points; a third value of 1 on a point makes a hard corner there. */
function profileCurve(pts: P[], per: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] ?? pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] ?? c;
    const sharp = (p: P) => (p[2] ?? 0) > 0.5;
    const m1 = [0, 1].map(k => sharp(b) || i === 0 ? c[k] - b[k] : (c[k] - a[k]) / 2);
    const m2 = [0, 1].map(k => sharp(c) || i === pts.length - 2 ? c[k] - b[k] : (d[k] - b[k]) / 2);
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      const at = (k: number) => (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1[k] + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m2[k];
      out.push([at(0), at(1)]);
    }
  }
  const last = pts[pts.length - 1];
  out.push([last[0], last[1]]);
  return out;
}

type Tri = [number, number, number];

/** Joins rings of equal length into a closed solid. `cap` triangulates one end ring (indices into it). */
function rings(list: THREE.Vector3[][], cap: (ring: THREE.Vector3[]) => Tri[]) {
  const n = list[0].length, pos: number[] = [], index: number[] = [];
  for (const r of list) for (const v of r) pos.push(v.x, v.y, v.z);
  for (let s = 0; s < list.length - 1; s++) for (let j = 0; j < n; j++) {
    const a = s * n + j, b = s * n + ((j + 1) % n);
    index.push(a, a + n, b, b, a + n, b + n);
  }
  for (const [s, last] of [[0, false], [list.length - 1, true]] as const) {
    const tris = cap(list[s]);
    // Match the cap direction to the side faces: each boundary edge must be used once in each direction.
    const forward = tris.some(t => t.some((v, k) => (t[(k + 1) % 3] - v + n) % n === 1));
    for (const [a, b, c] of tris) index.push(s * n + a, s * n + ((forward !== last) ? b : c), s * n + ((forward !== last) ? c : b));
  }
  return solid(pos, index);
}

/** Cap for a convex ring: every boundary edge with the first point. */
const fan = (ring: THREE.Vector3[]): Tri[] => ring.slice(2).map((_, i) => [0, i + 1, i + 2]);

/** Cap for a left/right mirrored ring: rungs between the two halves (safe with flat, straight runs). */
const ladder = (ring: THREE.Vector3[]): Tri[] => {
  const n = ring.length, half = n / 2, tris: Tri[] = [[0, 1, n - 1]];
  for (let i = 1; i < half - 1; i++) tris.push([i, i + 1, n - i - 1], [i, n - i - 1, n - i]);
  tris.push([half - 1, half, half + 1]);
  return tris;
};

/** Drops repeated and in-line points, which would leave holes in a triangulated cap. */
function cleanOutline(pts: P[]) {
  const out = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });
  for (let i = 0; i < out.length && out.length > 3;) {
    const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) <= 2e-4 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])) out.splice(i, 1); else i++;
  }
  return out;
}
const earcut = (outline: P[]) => THREE.ShapeUtils.triangulateShape(outline.map(p => new THREE.Vector2(p[0], p[1])), []) as Tri[];

/**
 * Car bodies, hulls, creature torsos: cross-sections [x, [[y, z, sharp?], ...]] given from the bottom centre,
 * around the right side (z = half width) to the top centre. Mirrored to the left side automatically.
 */
function skin(sections: [number, P[]][]) {
  if (!Array.isArray(sections) || sections.length < 2) throw new Error("skin: needs at least two sections");
  const sorted = [...sections].sort((a, b) => a[0] - b[0]), count = sorted[0][1].length;
  if (count < 3 || sorted.some(s => s[1].length !== count)) throw new Error("skin: every section needs the same number of points (at least 3)");
  const xs = sorted.map(s => s[0]);
  const along = Math.min(240, Math.max(24, (sorted.length - 1) * 18)), per = Math.max(3, Math.min(12, Math.round(96 / (count - 1))));
  const splines = Array.from({ length: count }, (_, i) => [0, 1].map(k => fair(xs, sorted.map(s => s[1][i][k]))));
  // Sample denser where the input sections are, so tight shapes keep their form.
  const stations: number[] = [];
  const step = Math.ceil(along / (xs.length - 1));
  for (let i = 0; i < xs.length - 1; i++) for (let s = 0; s < step; s++) stations.push(xs[i] + (xs[i + 1] - xs[i]) * s / step);
  stations.push(xs[xs.length - 1]);
  const list = stations.map(x => {
    const control = splines.map(([y, z], i) => [y(x), i === 0 || i === count - 1 ? 0 : Math.max(0.002, z(x)), sorted[0][1][i][2] ?? 0]);
    const half = profileCurve(control, per).map(([y, z], i, all) => new THREE.Vector3(x, y, i === 0 || i === all.length - 1 ? 0 : Math.max(0.001, z)));
    return [...half, ...half.slice(1, -1).reverse().map(v => new THREE.Vector3(v.x, v.y, -v.z))];
  });
  return rings(list, ladder);
}

/** Flat outline pushed along an axis: the cutting tool for windows, vents and openings. */
function prism(axis: string, points: P[], from: number, to: number) {
  const outline = cleanOutline(points);
  if (outline.length < 3 || from === to) throw new Error("prism: needs at least 3 points and a non-zero depth");
  const at = (p: P, d: number) => axis === "x" ? new THREE.Vector3(d, p[1], p[0]) : axis === "y" ? new THREE.Vector3(p[0], d, p[1]) : new THREE.Vector3(p[0], p[1], d);
  const tris = earcut(outline);
  return rings([outline.map(p => at(p, from)), outline.map(p => at(p, to))], () => tris);
}

/** Closed 2D profile [right, up] carried along a path; end_scale tapers it. */
function sweep(path: P[], points: P[], endScale: number) {
  const profile = cleanOutline(points);
  if (path.length < 2 || profile.length < 3) throw new Error("sweep: needs a path of 2+ points and a profile of 3+ points");
  const curve = new THREE.CatmullRomCurve3(path.map(v3), false, "centripetal");
  const rows = Math.min(240, (path.length - 1) * 20), up = new THREE.Vector3(0, 1, 0);
  let right = new THREE.Vector3(0, 0, 1);
  const list = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows, c = curve.getPointAt(t), dir = curve.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(dir, up);
    if (side.lengthSq() > 1e-4) right = side.normalize();
    const top = new THREE.Vector3().crossVectors(right, dir).normalize();
    const s = THREE.MathUtils.lerp(1, Math.max(0.01, endScale), t);
    return profile.map(p => c.clone().addScaledVector(right, p[0] * s).addScaledVector(top, p[1] * s));
  });
  const tris = earcut(profile);
  return rings(list, () => tris);
}

/** Tube from radius r0 to r1 with rounded ends, as one closed surface. */
function tube(path: P[], r0: number, r1: number, sides = 24, cap = 5, perPoint = 16) {
  const curve = new THREE.CatmullRomCurve3(path.map(v3));
  const rows = Math.min(200, Math.max(8, (path.length - 1) * perPoint));
  const frames = curve.computeFrenetFrames(rows, false);
  const ring = (c: THREE.Vector3, i: number, r: number) => Array.from({ length: sides }, (_, j) => {
    const a = (j / sides) * Math.PI * 2;
    return c.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r);
  });
  const end = (i: number, r: number, sign: number) => Array.from({ length: cap }, (_, k) => {
    const a = ((k + 1) / (cap + 0.35)) * Math.PI / 2;
    return ring(curve.getPointAt(i / rows).addScaledVector(frames.tangents[i], sign * r * Math.sin(a)), i, Math.max(1e-4, r * Math.cos(a)));
  });
  return rings([...end(0, r0, -1).reverse(), ...Array.from({ length: rows + 1 }, (_, i) =>
    ring(curve.getPointAt(i / rows), i, Math.max(1e-4, THREE.MathUtils.lerp(r0, r1, i / rows)))), ...end(rows, r1, 1)], fan);
}

/** Catmull-Clark subdivision of a low-poly cage; `creases` are vertex pairs that stay sharp. */
function subdivide(vertices: P[], faces: number[][], creases: number[][], levels: number) {
  let V = vertices.map(v3), F = faces.map(f => f.map(i => Math.round(i)));
  if (F.some(f => f.length < 3 || f.some(i => !V[i]))) throw new Error("subd: invalid face");
  const key = (a: number, b: number) => a < b ? `${a}_${b}` : `${b}_${a}`;
  let sharp = new Set(creases.map(([a, b]) => key(Math.round(a), Math.round(b))));
  for (let level = 0; level < levels; level++) {
    if (F.length > 20000) break;
    const centre = F.map(f => f.reduce((s, i) => s.add(V[i]), new THREE.Vector3()).divideScalar(f.length));
    const edges = new Map<string, { a: number; b: number; faces: number[]; at: number }>();
    F.forEach((f, fi) => f.forEach((a, k) => {
      const b = f[(k + 1) % f.length], id = key(a, b);
      if (!edges.has(id)) edges.set(id, { a, b, faces: [], at: 0 });
      edges.get(id)!.faces.push(fi);
    }));
    const touching: { faces: number[]; edges: { other: number; hard: boolean }[] }[] = V.map(() => ({ faces: [], edges: [] }));
    F.forEach((f, fi) => f.forEach(i => touching[i].faces.push(fi)));
    const next: THREE.Vector3[] = [], nextSharp = new Set<string>();
    V.forEach(() => next.push(new THREE.Vector3()));
    const faceAt = centre.map(c => next.push(c.clone()) - 1);
    for (const [id, e] of edges) {
      const hard = sharp.has(id) || e.faces.length !== 2;
      const p = V[e.a].clone().add(V[e.b]);
      if (hard) p.divideScalar(2); else p.add(centre[e.faces[0]]).add(centre[e.faces[1]]).divideScalar(4);
      e.at = next.push(p) - 1;
      touching[e.a].edges.push({ other: e.b, hard });
      touching[e.b].edges.push({ other: e.a, hard });
      if (hard) { nextSharp.add(key(e.a, e.at)); nextSharp.add(key(e.at, e.b)); }
    }
    V.forEach((v, i) => {
      const t = touching[i], n = t.edges.length, hard = t.edges.filter(e => e.hard);
      if (!n) next[i].copy(v);
      else if (hard.length > 2) next[i].copy(v);
      else if (hard.length === 2) next[i].copy(v).multiplyScalar(6).add(V[hard[0].other]).add(V[hard[1].other]).divideScalar(8);
      else {
        const q = t.faces.reduce((s, f) => s.add(centre[f]), new THREE.Vector3()).divideScalar(t.faces.length);
        const r = t.edges.reduce((s, e) => s.addScaledVector(V[e.other].clone().add(v), 0.5), new THREE.Vector3()).divideScalar(n);
        next[i].copy(q).addScaledVector(r, 2).addScaledVector(v, n - 3).divideScalar(n);
      }
    });
    F = F.flatMap((f, fi) => f.map((a, k) => {
      const before = f[(k + f.length - 1) % f.length], after = f[(k + 1) % f.length];
      return [a, edges.get(key(a, after))!.at, faceAt[fi], edges.get(key(before, a))!.at];
    }));
    V = next; sharp = nextSharp;
  }
  const index: number[] = [];
  for (const f of F) for (let k = 1; k < f.length - 1; k++) index.push(f[0], f[k], f[k + 1]);
  return solid(V.flatMap(v => v.toArray()), index);
}

export function matrixOf(n: Node) {
  const r = (n.rotation ?? [0, 0, 0]).map(THREE.MathUtils.degToRad);
  return new THREE.Matrix4().compose(v3(n.position ?? []), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), v3(n.scale ?? [1, 1, 1]));
}

type Build = (n: Node) => THREE.BufferGeometry;

/** The child's mesh placed in the parent's space. */
function placed(n: Node, build: Build) {
  return weld(build(n)).applyMatrix4(matrixOf(n));
}

export function toManifold(g: THREE.BufferGeometry): Manifold {
  if (!wasm) throw new Error("The geometry engine is still loading");
  const w = weld(g); // also restores outward faces after mirroring
  const mesh = new wasm.Mesh({ numProp: 3, vertProperties: new Float32Array(w.getAttribute("position").array), triVerts: new Uint32Array(w.index!.array) });
  mesh.merge();
  return new wasm.Manifold(mesh);
}

export function fromManifold(m: Manifold) {
  const mesh = m.getMesh(), pos: number[] = [];
  for (let i = 0; i < mesh.vertProperties.length; i += mesh.numProp) pos.push(mesh.vertProperties[i], mesh.vertProperties[i + 1], mesh.vertProperties[i + 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(Array.from(mesh.triVerts));
  return g;
}

function boolean(op: string, a: Node, b: Node, build: Build) {
  const made: Manifold[] = [];
  const left = placed(a, build), right = placed(b, build); // errors inside children keep their own message
  try {
    const x = toManifold(left); made.push(x);
    const y = toManifold(right); made.push(y);
    const out = op === "cut" ? x.subtract(y) : op === "join" ? x.add(y) : x.intersect(y);
    made.push(out);
    return fromManifold(out);
  } catch (e) {
    throw new Error(`${op}: operation failed (${a.kind} with ${b.kind}): ${(e as Error).message}`);
  } finally {
    made.forEach(m => m.delete());
  }
}

function merge(list: THREE.BufferGeometry[]) {
  const pos: number[] = [], index: number[] = [];
  for (const g of list) {
    const base = pos.length / 3;
    for (const v of g.getAttribute("position").array) pos.push(v);
    for (const i of g.index!.array) index.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(index);
  return out;
}

/** A thin line lying on another part's surface: panel gaps, stripes, trims. */
function drape(target: Node, path: P[], radius: number, build: Build) {
  const surface = placed(target, build);
  const bvh = new MeshBVH(surface, { indirect: true });
  const curve = new THREE.CatmullRomCurve3(path.map(v3), false, "centripetal");
  const n = Math.min(160, Math.max(24, (path.length - 1) * 16));
  const points = curve.getSpacedPoints(n).map(p => bvh.closestPointToPoint(p)!.point.clone());
  const distinct: THREE.Vector3[] = [];
  for (const p of points) if (!distinct.length || p.distanceTo(distinct[distinct.length - 1]) > radius * 0.5) distinct.push(p);
  if (distinct.length < 2) throw new Error("drape: the path does not lie on the surface");
  return tube(distinct.map(p => p.toArray()), radius, radius, 8, 2, 2); // thin line: few triangles are enough
}

/** A NURBS surface or shell; it brings its own exact normals and UVs. */
function nurbs(points: number[][][], degreeU: number, degreeV: number, thickness: number) {
  const m = nurbsMesh(points, degreeU, degreeV, thickness);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(m.positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(m.normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(m.uvs, 2));
  g.setIndex(m.index);
  return g;
}

/** Operation and free-form kinds. Returns undefined for the basic shapes. */
export function buildAdvanced({ kind, params: p }: Node, build: Build): THREE.BufferGeometry | undefined {
  const a = p as any[];
  switch (kind) {
    case "nurbs": return nurbs(a[0], a[1], a[2], a[3]);
    case "skin": return skin(a[0]);
    case "prism": return prism(a[0], a[1], a[2], a[3]);
    case "sweep": return sweep(a[0], a[1], a[2]);
    case "tube": return tube(a[0], a[1], a[2]);
    case "subd": return subdivide(a[0], a[1], a[2], a[3]);
    case "hull": {
      if (a[0].length < 4) throw new Error("hull: needs at least 4 points");
      const m = wasm!.Manifold.hull(a[0]);
      try { return fromManifold(m); } finally { m.delete(); }
    }
    case "bool": return boolean(a[0], a[1], a[2], build);
    case "mirror": return weld(placed(a[0], build).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, -1)));
    case "radial": {
      const [child, count, centre, axis] = a as [Node, number, P, string];
      const base = placed(child, build), c = v3(centre);
      const dir = new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis !== "x" && axis !== "y" ? 1 : 0);
      return merge(Array.from({ length: count }, (_, i) => base.clone()
        .translate(-c.x, -c.y, -c.z).applyMatrix4(new THREE.Matrix4().makeRotationAxis(dir, (i / count) * Math.PI * 2)).translate(c.x, c.y, c.z)));
    }
    case "drape": return drape(a[0], a[1], a[2], build);
  }
}
export function kernel() {
  if (!wasm) throw new Error("The geometry kernel is still loading.");
  return wasm;
}
