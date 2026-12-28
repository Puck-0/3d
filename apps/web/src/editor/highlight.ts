// Finds what a tap selected, for the on-screen highlight.
import * as THREE from "three";
import { findEdge } from "./bevel";
import type { Vec } from "./doc";
import { edgeKey, pickFace } from "./faces";

export function highlight(g: THREE.BufferGeometry, edit: "face" | "edge", at: Vec, normal: Vec) {
  if (edit === "edge") {
    const e = findEdge(g, new THREE.Vector3(...at));
    return { fill: [] as THREE.Vector3[], lines: e ? [e.from, e.to] : [] };
  }
  const flat = g.index ? g.toNonIndexed() : g, pos = flat.getAttribute("position");
  const tris = Array.from({ length: pos.count / 3 }, (_, t) => [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, t * 3 + k)));
  const found = pickFace(tris, at, new THREE.Vector3(...normal).normalize());
  const fill: THREE.Vector3[] = [], lines: THREE.Vector3[] = [];
  for (const i of found?.region ?? []) tris[i].forEach((v, k) => {
    fill.push(v);
    const next = tris[i][(k + 1) % 3];
    if (found!.edges.get(edgeKey(v, next))!.filter(j => found!.region.has(j)).length === 1) lines.push(v, next);
  });
  return { fill, lines };
}
