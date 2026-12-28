// Non-destructive smoothing and crease control.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { refine } from "./deform";

export type Surface = { smooth: number; crease: number };

export function surface(source: THREE.BufferGeometry, { smooth, crease }: Surface) {
  const flat = source.index ? source.toNonIndexed() : source;
  let p = Array.from(flat.getAttribute("position").array);
  if (smooth) {
    flat.computeBoundingBox();
    const size = flat.boundingBox!.getSize(new THREE.Vector3());
    p = refine(p, Math.max(size.x, size.y, size.z) / 16);
    const ids = new Map<string, number>(), points: number[][] = [], links: Set<number>[] = [];
    const corner = Array.from({ length: p.length / 3 }, (_, v) => {
      const at = p.slice(v * 3, v * 3 + 3), key = at.map(n => Math.round(n * 1e4)).join();
      if (!ids.has(key)) { ids.set(key, points.length); points.push(at); links.push(new Set()); }
      return ids.get(key)!;
    });
    for (let t = 0; t < corner.length; t += 3)
      for (let k = 0; k < 3; k++) { const a = corner[t + k], b = corner[t + (k + 1) % 3]; if (a !== b) { links[a].add(b); links[b].add(a); } }
    let now = points;
    // Taubin: a smoothing pass, then a smaller inflating pass, so the shape shrinks little.
    for (let n = 0; n < smooth * 2; n++) {
      const f = n % 2 ? -0.53 : 0.5;
      now = now.map((v, i) => links[i].size ? v.map((x, k) => { let sum = 0; for (const j of links[i]) sum += now[j][k]; return x + f * (sum / links[i].size - x); }) : v);
    }
    p = corner.flatMap(i => now[i]);
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  return toCreasedNormals(g, THREE.MathUtils.degToRad(crease));
}
