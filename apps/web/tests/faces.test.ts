import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { check } from "../src/editor/deform";
import { faceOps } from "../src/editor/faces";

const top = (inset: number) => faceOps(new THREE.BoxGeometry(1, 1, 1), [{ at: [0.1, 0.5, 0.2], normal: [0, 1, 0], inset, distance: 1 }]);
const height = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.y; };

describe("face operations", () => {
  for (const inset of [0, 0.5]) it(`extrudes a closed face, inset ${inset}`, () => {
    const g = top(inset), r = check(g);
    expect([r.open, r.nonManifold, r.degenerate, r.triangles]).toEqual([0, 0, 0, 20]);
    expect(height(g)).toBeCloseTo(1.5, 5);
  });
});
