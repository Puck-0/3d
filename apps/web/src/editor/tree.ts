// Parent-child hierarchy. A child's transform is local to its parent.
import * as THREE from "three";
import type { Item, Vec } from "./doc";

const { degToRad, radToDeg } = THREE.MathUtils;
const local = (i: Item) => new THREE.Matrix4().compose(new THREE.Vector3(...i.position),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(i.rotation.map(degToRad) as Vec))), new THREE.Vector3(...i.scale));

export const childrenOf = (items: Item[], id?: string) => items.filter(i => i.parent === id);
export function world(items: Item[], i: Item): THREE.Matrix4 {
  const p = items.find(x => x.id === i.parent);
  return p ? world(items, p).multiply(local(i)) : local(i);
}
export const isInside = (items: Item[], i: Item | undefined, id: string): boolean =>
  !!i && (i.id === id || isInside(items, items.find(x => x.id === i.parent), id));
export const visible = (items: Item[]): Item[] => items.filter(i => {
  for (let x: Item | undefined = i; x; x = items.find(y => y.id === x!.parent)) if (x.hidden) return false;
  return true;
});

/** Changes the parent and keeps the world transform. Throws on a cycle or when that would need shear. */
export function reparent(items: Item[], id: string, parent?: string): Item[] {
  const item = items.find(i => i.id === id)!;
  const p = items.find(i => i.id === parent);
  if (p && isInside(items, p, id)) throw new Error("A part cannot be placed inside itself.");
  const m = (p ? world(items, p).invert() : new THREE.Matrix4()).multiply(world(items, item));
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(t, q, s);
  if (new THREE.Matrix4().compose(t, q, s).elements.some((v, k) => Math.abs(v - m.elements[k]) > 1e-4))
    throw new Error("This parent is stretched unevenly. Make its scale equal on all axes first.");
  const e = new THREE.Euler().setFromQuaternion(q);
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  const next: Item = { ...item, parent: p?.id, position: t.toArray().map(r) as Vec, rotation: [e.x, e.y, e.z].map(n => r(radToDeg(n))) as Vec, scale: s.toArray().map(r) as Vec };
  return items.map(i => i.id === id ? next : i);
}

/** Removes one part; its children move up a level and stay where they are. */
export function remove(items: Item[], id: string): Item[] {
  const up = items.find(i => i.id === id)?.parent;
  return childrenOf(items, id).reduce((all, c) => reparent(all, c.id, up), items).filter(i => i.id !== id);
}
