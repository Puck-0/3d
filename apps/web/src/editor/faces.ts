// Non-destructive face operations: inset and extrude a flat face.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec } from "./doc";

export type FaceOp = { at: Vec; normal: Vec; inset: number; distance: number };

const key = (v: THREE.Vector3) => v.toArray().map(n => Math.round(n * 1e4)).join();
const normalOf = (t: THREE.Vector3[]) => new THREE.Triangle(t[0], t[1], t[2]).getNormal(new THREE.Vector3());
export const edgeKey = (a: THREE.Vector3, b: THREE.Vector3) => [key(a), key(b)].sort().join("|");

/** The connected flat triangles around a picked point. */
export function pickFace(tris: THREE.Vector3[][], point: Vec, n: THREE.Vector3) {
  const at = new THREE.Vector3(...point), p = new THREE.Vector3();
  let seed = -1, best = 0.05;
  tris.forEach((t, i) => {
    const d = new THREE.Triangle(t[0], t[1], t[2]).closestPointToPoint(at, p).distanceTo(at);
    if (d < best && normalOf(t).dot(n) > 0.999) { seed = i; best = d; }
  });
  if (seed < 0) return;
  const edges = new Map<string, number[]>();
  tris.forEach((t, i) => t.forEach((v, k) => { const e = edgeKey(v, t[(k + 1) % 3]); edges.set(e, [...(edges.get(e) ?? []), i]); }));
  const region = new Set([seed]);
  for (const i of region) tris[i].forEach((v, k) => {
    for (const j of edges.get(edgeKey(v, tris[i][(k + 1) % 3]))!) if (normalOf(tris[j]).dot(n) > 0.999) region.add(j);
  });
  return { region, edges };
}

export function faceOps(source: THREE.BufferGeometry, ops: FaceOp[]): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source;
  const pos = flat.getAttribute("position");
  let tris = Array.from({ length: pos.count / 3 }, (_, t) => [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, t * 3 + k)));
  for (const op of ops) {
    const n = new THREE.Vector3(...op.normal).normalize();
    const found = pickFace(tris, op.at, n);
    if (!found) continue; // The face no longer exists after a change of shape.
    const { region, edges } = found;
    const corners = new Map<string, THREE.Vector3>();
    for (const i of region) for (const v of tris[i]) corners.set(key(v), v);
    const centre = [...corners.values()].reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(corners.size);
    const move = (v: THREE.Vector3) => v.clone().lerp(centre, op.inset).addScaledVector(n, op.distance);
    const next = tris.filter((_, i) => !region.has(i));
    for (const i of region) {
      const t = tris[i];
      next.push(t.map(move));
      t.forEach((a, k) => {
        const b = t[(k + 1) % 3];
        // Only the outline of the face gets a side wall.
        if (edges.get([key(a), key(b)].sort().join("|"))!.filter(j => region.has(j)).length === 1) next.push([a, b, move(b)], [a, move(b), move(a)]);
      });
    }
    tris = next;
  }
  const g = new THREE.BufferGeometry().setFromPoints(tris.flat());
  return toCreasedNormals(g, Math.PI / 5);
}
