// Non-destructive deformers along local Y, and a mesh health check.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Deform = { twist: number; taper: number; bend: number };
export const NO_DEFORM: Deform = { twist: 0, taper: 0, bend: 0 };
const LIMIT = 100_000;

// Splits every triangle into four, so shared edges stay closed.
export function refine(p: number[], size: number) {
  const long = () => { for (let i = 0; i < p.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) if (Math.hypot(p[i + a] - p[i + b], p[i + a + 1] - p[i + b + 1], p[i + a + 2] - p[i + b + 2]) > size) return true; return false; };
  while ((p.length / 9) * 4 <= LIMIT && long()) {
    const next: number[] = [];
    for (let i = 0; i < p.length; i += 9) {
      const v = [0, 3, 6].map(k => p.slice(i + k, i + k + 3));
      const m = [0, 1, 2].map(k => v[k].map((n, j) => (n + v[(k + 1) % 3][j]) / 2));
      for (const t of [[v[0], m[0], m[2]], [m[0], v[1], m[1]], [m[2], m[1], v[2]], [m[0], m[1], m[2]]]) for (const c of t) next.push(...c);
    }
    p = next;
  }
  return p;
}

export function deform(source: THREE.BufferGeometry, d: Deform): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source;
  flat.computeBoundingBox();
  const box = flat.boundingBox!, size = box.getSize(new THREE.Vector3());
  const h = size.y || 1, angle = THREE.MathUtils.degToRad(d.bend);
  const p = refine(Array.from(flat.getAttribute("position").array), Math.max(size.x, size.y, size.z) / 16);
  for (let i = 0; i < p.length; i += 3) {
    const u = (p[i + 1] - box.min.y) / h;
    const s = Math.max(0, 1 + d.taper * u), a = THREE.MathUtils.degToRad(d.twist) * u;
    let x = p[i] * s;
    const z = p[i + 2] * s;
    [x, p[i + 2]] = [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
    if (angle) {
      const r = h / angle - x;
      p[i + 1] = box.min.y + r * Math.sin(angle * u);
      x = h / angle - r * Math.cos(angle * u);
    }
    p[i] = x;
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  return toCreasedNormals(g, Math.PI / 5);
}

export function check(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position"), index = g.index;
  const count = (index ? index.count : pos.count) / 3;
  const ids = new Map<string, number>(), edges = new Map<string, number>();
  const id = (v: number) => {
    const key = [pos.getX(v), pos.getY(v), pos.getZ(v)].map(n => Math.round(n * 1e4)).join();
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  };
  let degenerate = 0;
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [0, 1, 2].map(k => id(index ? index.getX(t * 3 + k) : t * 3 + k));
    if (a === b || b === c || a === c) { degenerate++; continue; }
    for (const [x, y] of [[a, b], [b, c], [c, a]]) { const e = x < y ? `${x}_${y}` : `${y}_${x}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
  }
  const uses = [...edges.values()];
  return { triangles: count, degenerate, open: uses.filter(n => n === 1).length, nonManifold: uses.filter(n => n > 2).length };
}
