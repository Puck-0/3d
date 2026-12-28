import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { create, type Item } from "../src/editor/doc";
import { retarget } from "../src/editor/retarget";

const box = new THREE.BoxGeometry(1, 1, 1);
const item: Item = { ...create("box", 1), draft: { face: { at: [0, 0.5, 0], normal: [0, 1, 0], inset: 0, distance: 1 } } };

describe("selecting another face", () => {
  it("applies the pending edit", () => {
    const next = retarget(item, "face", box, [0.5, 0, 0], [1, 0, 0])!;
    expect([next.faces!.length, next.draft!.face]).toEqual([1, undefined]);
  });
  it("keeps it when the same face is tapped", () => expect(retarget(item, "face", box, [0.1, 1.5, 0], [0, 1, 0])).toBeNull());
});
