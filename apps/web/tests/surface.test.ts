import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { check } from "../src/editor/deform";
import { surface } from "../src/editor/surface";

describe("surface quality", () => {
  it("rounds a box and keeps it closed", () => {
    const g = surface(new THREE.BoxGeometry(1, 1, 1), { smooth: 20, crease: 36 });
    g.computeBoundingSphere();
    expect([check(g).open, check(g).nonManifold]).toEqual([0, 0]);
    expect(g.boundingSphere!.radius).toBeLessThan(Math.sqrt(0.75) - 0.01);
  });
});
