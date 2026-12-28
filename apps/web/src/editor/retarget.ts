// Tapping another face or edge applies the pending draft, so the new one can be selected.
import * as THREE from "three";
import { findEdge } from "./bevel";
import type { Item, Vec } from "./doc";

/** Returns the change that applies the pending draft, or null when the tap should not apply it. */
export function retarget(item: Item, edit: "face" | "edge", geometry: THREE.BufferGeometry, at: Vec, normal: Vec): Partial<Item> | null {
  const { face, bevel, ...rest } = item.draft ?? {};
  if (edit === "edge")
    return bevel && findEdge(geometry, new THREE.Vector3(...at)) ? { draft: { ...rest, face }, bevels: [...(item.bevels ?? []), bevel] } : null;
  if (!face) return null;
  const n = new THREE.Vector3(...face.normal).normalize();
  const same = n.dot(new THREE.Vector3(...normal).normalize()) > 0.999
    && Math.abs(new THREE.Vector3(...at).sub(new THREE.Vector3(...face.at)).dot(n) - face.distance) < 0.01;
  return same ? null : { draft: { ...rest, bevel }, faces: [...(item.faces ?? []), face] };
}
