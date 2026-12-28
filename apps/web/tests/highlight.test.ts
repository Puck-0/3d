import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { highlight } from "../src/editor/highlight";

const box = new THREE.BoxGeometry(1, 1, 1);

describe("selection highlight", () => {
  it("fills the whole face and outlines it", () => {
    const h = highlight(box, "face", [0.1, 0.5, 0.2], [0, 1, 0]);
    expect([h.fill.length, h.lines.length]).toEqual([6, 8]);
  });
  it("marks the nearest edge", () => expect(highlight(box, "edge", [0.45, 0.5, 0], [0, 1, 0]).lines).toHaveLength(2));
});
