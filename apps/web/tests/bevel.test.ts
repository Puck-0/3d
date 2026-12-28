import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { bevel } from "../src/editor/bevel";
import { check } from "../src/editor/deform";
import { initKernel } from "../src/editor/kernel";
import { create, parse } from "../src/editor/doc";
import { geometryOf } from "../src/editor/geo";

beforeAll(() => initKernel());

describe("bevel", () => {
  it("chamfers one box edge and stays closed", () => {
    const g = bevel(new THREE.BoxGeometry(1, 1, 1), [{ at: [0.5, 0.5, 0], width: 0.2 }]);
    const r = check(g);
    expect([r.open, r.nonManifold]).toEqual([0, 0]);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) expect(p.getX(i) + p.getY(i)).toBeLessThan(0.801);
  });
});

describe("round bevel", () => {
  it("adds segments, stays closed and lies between sharp and chamfered", () => {
    const g = bevel(new THREE.BoxGeometry(1, 1, 1), [{ at: [0.5, 0.5, 0], width: 0.2, segments: 6 }]);
    expect([check(g).open, check(g).nonManifold]).toEqual([0, 0]);
    const p = g.getAttribute("position");
    let far = 0;
    for (let i = 0; i < p.count; i++) far = Math.max(far, p.getX(i) + p.getY(i));
    expect(far).toBeGreaterThan(0.81);
    expect(far).toBeLessThan(0.9);
  });
});

describe("unapplied edit", () => {
  it("shows in the geometry and survives save and load", () => {
    const item = { ...create("box", 1), draft: { face: { at: [0, 0.5, 0] as [number, number, number], normal: [0, 1, 0] as [number, number, number], inset: 0, distance: 1 } } };
    const [loaded] = parse(JSON.stringify({ version: 2, items: [item] })).items;
    const g = geometryOf(loaded);
    g.computeBoundingBox();
    expect(loaded.draft).toEqual(item.draft);
    expect(g.boundingBox!.getSize(new THREE.Vector3()).y).toBeGreaterThan(1.5);
  });
});
