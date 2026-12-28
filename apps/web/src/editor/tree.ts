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

/** Moves a part's pivot (position in its parent's space) while its children stay where they are. */
export function movePivot(items: Item[], id: string, position: Vec): Item[] {
  const moved = items.map(i => i.id === id ? { ...i, position } : i);
  return childrenOf(items, id).reduce((all, c) => {
    const inv = world(moved, moved.find(i => i.id === id)!).invert().multiply(world(items, c));
    const t = new THREE.Vector3().setFromMatrixPosition(inv);
    return all.map(i => i.id === c.id ? { ...i, position: t.toArray() as Vec } : i);
  }, moved);
}

/** Wraps a part in a new group whose pivot is at the given world point. */
export function wrap(items: Item[], id: string, group: Item, center: THREE.Vector3): Item[] {
  const item = items.find(i => i.id === id)!;
  const p = items.find(i => i.id === item.parent);
  const at = p ? center.clone().applyMatrix4(world(items, p).invert()) : center;
  return reparent([...items, { ...group, parent: item.parent, position: at.toArray() as Vec }], id, group.id);
}

/** Copies a part with everything inside it. */
export function duplicate(items: Item[], id: string, newId: (old: string) => string): Item[] {
  const set = items.filter(i => isInside(items, i, id));
  const ids = new Map(set.map(i => [i.id, newId(i.id)]));
  return set.map(i => ({ ...i, id: ids.get(i.id)!, parent: ids.get(i.parent ?? "") ?? i.parent,
    ...(i.id === id ? { name: `${i.name} copy`, position: [i.position[0] + 0.5, i.position[1], i.position[2]] as Vec } : {}) }));
}
