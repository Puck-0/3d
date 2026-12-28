import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { check, deform, NO_DEFORM } from "../src/editor/deform";

const box = () => new THREE.BoxGeometry(1, 2, 1);

describe("deformers", () => {
  for (const d of [{ twist: 90 }, { taper: -0.5 }, { bend: 90 }])
    it(`keeps a box closed: ${Object.keys(d)[0]}`, () => {
      const r = check(deform(box(), { ...NO_DEFORM, ...d }));
      expect([r.open, r.nonManifold, r.degenerate]).toEqual([0, 0, 0]);
    });
  it("finds a hole", () => expect(check(new THREE.PlaneGeometry(1, 1)).open).toBe(4));
});
