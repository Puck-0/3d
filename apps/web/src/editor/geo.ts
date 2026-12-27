import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Item } from "./doc";

const cache = new Map<string, THREE.BufferGeometry>();

// Tube whose radius goes from r0 to r1, closed with spheres: tails, necks, limbs, horns.
function tube(path: number[][], r0: number, r1: number) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...(p as [number, number, number]))));
  const rows = Math.min(200, path.length * 16), sides = 24;
  const g = new THREE.TubeGeometry(curve, rows, 1, sides);
  const pos = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const c = curve.getPointAt(i / rows), r = THREE.MathUtils.lerp(r0, r1, i / rows);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  const cap = (t: number, r: number) => new THREE.SphereGeometry(r, sides, 12).translate(...curve.getPointAt(t).toArray());
  return mergeGeometries([g, cap(0, r0), cap(1, r1)])!;
}

function build({ kind, params: p }: Item): THREE.BufferGeometry {
  switch (kind) {
    case "box": return new THREE.BoxGeometry(1, 1, 1);
    case "sphere": return new THREE.SphereGeometry(0.5, 64, 40);
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 64);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 64);
    case "plane": return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    case "torus": return new THREE.TorusGeometry((p?.[0] as number) ?? 0.35, (p?.[1] as number) ?? 0.15, 24, 72);
    case "rbox": { const [w, h, d, r] = p as number[]; return new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2)); }
    case "lathe": return new THREE.LatheGeometry((p as number[][]).map(q => new THREE.Vector2(q[0], q[1])), 64);
    case "tube": { const [path, r0, r1] = p as [number[][], number, number]; return tube(path, r0, r1); }
  }
}

export function geometryOf(item: Item) {
  const key = item.kind + JSON.stringify(item.params ?? "");
  let g = cache.get(key);
  if (!g) cache.set(key, (g = build(item)));
  return g;
}

export const materialProps = (i: Item) => ({ color: i.color, metalness: i.metalness ?? 0, roughness: i.roughness ?? 0.65, side: THREE.DoubleSide });
