// Chamfers one convex edge by subtracting a prism along it.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec } from "./doc";
import { fromManifold, kernel, toManifold } from "./kernel";

export type BevelOp = { at: Vec; width: number; segments?: number };
type Edge = { a: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3; in: THREE.Vector3 };

export function findEdge(g: THREE.BufferGeometry, at: THREE.Vector3) {
  const flat = g.index ? g.toNonIndexed() : g, pos = flat.getAttribute("position");
  const key = (v: THREE.Vector3) => v.toArray().map(n => Math.round(n * 1e4)).join();
  const edges = new Map<string, Edge[]>();
  for (let t = 0; t < pos.count; t += 3) {
    const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, t + k));
    const n = new THREE.Triangle(v[0], v[1], v[2]).getNormal(new THREE.Vector3());
    v.forEach((a, k) => {
      const b = v[(k + 1) % 3], dir = b.clone().sub(a).normalize(), other = v[(k + 2) % 3].clone().sub(a);
      const id = [key(a), key(b)].sort().join("|");
      edges.set(id, [...(edges.get(id) ?? []), { a, b, n, in: other.addScaledVector(dir, -other.dot(dir)).normalize() }]);
    });
  }
  // Only sharp convex edges can be chamfered.
  const sharp = [...edges.values()].filter(e => e.length === 2 && e[0].n.dot(e[1].n) < 0.94 && e[1].in.dot(e[0].n) < -1e-3);
  const p = new THREE.Vector3();
  let best: Edge[] | undefined, near = 0.3;
  for (const e of sharp) {
    const d = new THREE.Line3(e[0].a, e[0].b).closestPointToPoint(at, true, p).distanceTo(at);
    if (d < near) { near = d; best = e; }
  }
  if (!best) return;
  // Join collinear pieces so the whole edge is cut.
  const [f, s] = best, dir = f.b.clone().sub(f.a).normalize();
  const same = sharp.filter(e => [e[0].a, e[0].b].every(v => v.clone().sub(f.a).cross(dir).length() < 1e-4)
    && e.every(x => x.n.dot(f.n) > 0.999 || x.n.dot(s.n) > 0.999));
  const ts = same.flatMap(e => [e[0].a, e[0].b].map(v => v.clone().sub(f.a).dot(dir)));
  return { from: f.a.clone().addScaledVector(dir, Math.min(...ts) - 1e-3), to: f.a.clone().addScaledVector(dir, Math.max(...ts) + 1e-3), faces: [f, s] };
}

export function bevel(source: THREE.BufferGeometry, ops: BevelOp[]) {
  let g = source;
  for (const op of ops) {
    const e = findEdge(g, new THREE.Vector3(...op.at));
    if (!e) continue;
    const [f, s] = e.faces, w = op.width;
    // Round profile: an arc tangent to both faces, cut away piece by piece.
    const radius = w * Math.tan(f.in.angleTo(s.in) / 2);
    const centre = f.in.clone().multiplyScalar(w).addScaledVector(f.n, -radius);
    const count = Math.max(1, op.segments ?? 1);
    const turn = new THREE.Quaternion().setFromUnitVectors(f.n, s.n);
    const arc = Array.from({ length: count + 1 }, (_, k) => {
      const dir = f.n.clone().applyQuaternion(new THREE.Quaternion().slerp(turn, k / count));
      const on = centre.clone().addScaledVector(dir, radius);
      return [on, on.clone().addScaledVector(dir, w * 2)];
    });
    const pieces = arc.slice(1).map((next, k) => kernel().Manifold.hull(
      [e.from, e.to].flatMap(end => [...arc[k], ...next].map(v => end.clone().add(v).toArray() as Vec))));
    const cutter = kernel().Manifold.union(pieces);
    for (const m of pieces) m.delete();
    const body = toManifold(g), cut = body.subtract(cutter);
    g = fromManifold(cut);
    for (const m of [cutter, body, cut]) m.delete();
  }
  // The boolean result carries no normals; without them the part renders black.
  return g === source ? g : toCreasedNormals(g, Math.PI / 5);
}
