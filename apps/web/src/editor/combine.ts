// Boolean union, subtraction and intersection of two parts, plus vertex snapping between parts.
import * as THREE from "three";
import { create, type Item, type Vec } from "./doc";
import { geometryOf } from "./geo";
import { edges, snapDelta, vertices, type Targets, type V } from "./mesh";
import { childrenOf, visible, world } from "./tree";

export type BoolOp = "join" | "cut" | "common";
const round = (n: number) => Math.round(n * 1e6) / 1e6;

function placedAt(item: Item, m: THREE.Matrix4): Item {
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(t, q, s);
  if (new THREE.Matrix4().compose(t, q, s).elements.some((v, k) => Math.abs(v - m.elements[k]) > 1e-4))
    throw new Error("A parent is stretched unevenly. Make its scale equal on all axes first.");
  const e = new THREE.Euler().setFromQuaternion(q);
  return { ...item, position: t.toArray().map(round) as Vec, rotation: [e.x, e.y, e.z].map(n => round(THREE.MathUtils.radToDeg(n))) as Vec, scale: s.toArray().map(round) as Vec };
}

export const canCombine = (items: Item[], i: Item) => i.kind !== "group" && !i.hidden && !i.locked && !childrenOf(items, i.id).length;

/** Replaces two parts with their boolean. Both are kept inside it, so they can be separated again. */
export function combine(items: Item[], first: string, second: string, op: BoolOp): { items: Item[]; id: string } {
  const a = items.find(i => i.id === first)!, b = items.find(i => i.id === second)!;
  const wa = world(items, a), origin = new THREE.Vector3().setFromMatrixPosition(wa);
  const shift = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
  const inside = (i: Item) => ({ ...placedAt(i, shift.clone().multiply(world(items, i))), parent: undefined });
  const made: Item = { ...create("bool", items.length + 1), params: [op, inside(a), inside(b)], position: origin.toArray().map(round) as Vec,
    color: a.color, metalness: a.metalness, roughness: a.roughness, clearcoat: a.clearcoat, opacity: a.opacity, mat: a.mat, glow: a.glow };
  // Built now, so an impossible operation fails here and leaves the scene unchanged.
  const g = geometryOf(made);
  if (!g.getAttribute("position").count) throw new Error("The result is empty. Check that the two parts overlap.");
  return { items: [...items.filter(i => i !== a && i !== b), made], id: made.id };
}

export const separable = (i: Item) => i.kind === "bool" && typeof (i.params?.[1] as Item | undefined)?.id === "string";

/** Puts the two original parts back where the boolean now stands. */
export function separate(items: Item[], id: string): Item[] {
  const made = items.find(i => i.id === id)!;
  if (childrenOf(items, id).length) throw new Error("Move the parts inside this one elsewhere first.");
  const local = new THREE.Matrix4().compose(new THREE.Vector3(...made.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(made.rotation.map(THREE.MathUtils.degToRad) as Vec))), new THREE.Vector3(...made.scale));
  const used = new Set(items.map(i => i.id));
  const back = (made.params!.slice(1) as Item[]).map((i, n) => {
    const own = new THREE.Matrix4().compose(new THREE.Vector3(...i.position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(i.rotation.map(THREE.MathUtils.degToRad) as Vec))), new THREE.Vector3(...i.scale));
    return { ...placedAt(i, local.clone().multiply(own)), parent: made.parent, id: used.has(i.id) ? `${i.id}-${Date.now().toString(36)}${n}` : i.id };
  });
  return [...items.filter(i => i !== made), ...back];
}

export type SnapKind = "vertex" | "edge" | "face";

function worldPositions(items: Item[], i: Item): number[] {
  const g = geometryOf(i), flat = g.index ? g.toNonIndexed() : g, m = world(items, i), v = new THREE.Vector3();
  const pos = flat.getAttribute("position"), out: number[] = [];
  for (let k = 0; k < pos.count; k++) out.push(...v.fromBufferAttribute(pos, k).applyMatrix4(m).toArray());
  return out;
}

/** World-space shift that snaps a point of the part (or one given point) onto another part. */
export function snapShift(items: Item[], id: string, radius: number, kind: SnapKind, point?: V): V | null {
  const part = items.find(i => i.id === id)!;
  let moving = point ? [point] : part.kind === "group" ? [] : vertices(worldPositions(items, part));
  if (!moving.length) return null;
  // Dense shapes are sampled, and only targets near the moving points are compared; this keeps large scenes quick.
  const every = Math.ceil(moving.length / 300);
  moving = moving.filter((_, i) => !(i % every));
  const box = new THREE.Box3().setFromPoints(moving.map(v => new THREE.Vector3(...v))).expandByScalar(radius);
  const near = (list: V[]) => box.intersectsBox(new THREE.Box3().setFromPoints(list.map(v => new THREE.Vector3(...v))));
  const targets: Required<Targets> = { points: [], segments: [], triangles: [] };
  for (const other of visible(items)) {
    if (other.id === id || other.kind === "group") continue;
    const p = worldPositions(items, other);
    if (kind === "vertex") targets.points.push(...vertices(p).filter(v => near([v])));
    else if (kind === "edge") targets.segments.push(...edges(p).filter(near));
    else for (let t = 0; t < p.length; t += 9) {
      const tri = [0, 3, 6].map(k => p.slice(t + k, t + k + 3) as V) as [V, V, V];
      if (near(tri)) targets.triangles.push(tri);
    }
  }
  return snapDelta(moving, targets, radius);
}
