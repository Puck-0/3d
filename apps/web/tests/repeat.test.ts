import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { check } from "../src/editor/deform";
import { repeat } from "../src/editor/repeat";

const box = () => new THREE.BoxGeometry(1, 1, 1);
const volume = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute("position"), v = [0, 1, 2].map(() => new THREE.Vector3());
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) { v.forEach((x, k) => x.fromBufferAttribute(p, i + k)); sum += v[0].dot(v[1].clone().cross(v[2])) / 6; }
  return sum;
};

describe("mirror and array", () => {
  it("mirrors with faces pointing outwards", () => expect(volume(repeat(box(), { axis: 0, offset: 1 }))).toBeCloseTo(2, 5));
  it("repeats closed copies", () => {
    const g = repeat(box(), undefined, { count: 3, x: 2, y: 0, z: 0 });
    expect([check(g).triangles, check(g).open]).toEqual([36, 0]);
  });
});
