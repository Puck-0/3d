// Non-destructive mirror and array modifiers.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Mirror = { axis: 0 | 1 | 2; offset: number };
export type ArrayMod = { count: number; x: number; y: number; z: number };
export const MAX_TRIANGLES = 200_000;

function reflect(source: THREE.BufferGeometry, { axis, offset }: Mirror) {
  const s = [1, 1, 1], t = [0, 0, 0];
  s[axis] = -1; t[axis] = 2 * offset;
  const g = source.clone().applyMatrix4(new THREE.Matrix4().makeScale(s[0], s[1], s[2]).setPosition(t[0], t[1], t[2]));
  // A reflection turns faces inside out: swap two corners of every triangle.
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[])
    for (let v = 0; v < a.count; v += 3) for (let k = 0; k < a.itemSize; k++) {
      const one = a.getComponent(v + 1, k);
      a.setComponent(v + 1, k, a.getComponent(v + 2, k)); a.setComponent(v + 2, k, one);
    }
  return g;
}

export function repeat(source: THREE.BufferGeometry, mirror?: Mirror, array?: ArrayMod) {
  if (!mirror && !(array && array.count > 1)) return source;
  let g = source.index ? source.toNonIndexed() : source.clone();
  g.clearGroups();
  if (mirror) g = mergeGeometries([g, reflect(g, mirror)])!;
  if (array && array.count > 1) g = mergeGeometries(Array.from({ length: array.count }, (_, n) => g.clone().translate(array.x * n, array.y * n, array.z * n)))!;
  return g;
}
