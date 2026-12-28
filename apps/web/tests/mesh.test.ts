import { describe, expect, it } from "vitest";
import { applyEdits, edges, nearest, snapDelta, validEdits, vertices, type V } from "../src/editor/mesh";

// A closed unit cube as a triangle array.
const C: V[] = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const cube = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]].flatMap(t => t.flatMap(i => C[i]));

// Closed means every directed edge has exactly one opposite.
function closed(p: number[]) {
  const k = (i: number) => p.slice(i, i + 3).map(n => Math.round(n * 1e4)).join();
  const edges = new Map<string, number>();
  for (let t = 0; t < p.length; t += 9) for (let j = 0; j < 3; j++) {
    const a = k(t + j * 3), b = k(t + ((j + 1) % 3) * 3);
    edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
  }
  return [...edges].every(([id, n]) => { const [a, b] = id.split("|"); return n === 1 && edges.get(`${b}|${a}`) === 1; });
}
const volume = (p: number[]) => {
  let v = 0;
  for (let t = 0; t < p.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(t, t + 9);
    v += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
};

describe("vertex mode", () => {
  it("lists the eight corners of a cube", () => expect(vertices(cube)).toHaveLength(8));
  it("moves a corner in every triangle that uses it", () => {
    const p = applyEdits(cube, [{ type: "move", at: [1, 1, 1], delta: [0.5, 0.5, 0.5] }]);
    expect(closed(p)).toBe(true);
    expect(nearest(vertices(p), [1.5, 1.5, 1.5], 0.001)).toBeDefined();
    expect(nearest(vertices(p), [1, 1, 1], 0.001)).toBeUndefined();
  });
  it("leaves the source untouched", () => {
    const before = cube.join();
    applyEdits(cube, [{ type: "move", at: [0, 0, 0], delta: [1, 0, 0] }]);
    expect(cube.join()).toBe(before);
  });
});

describe("loop cut", () => {
  it("keeps the mesh closed with the same volume", () => {
    for (const axis of [0, 1, 2] as const) for (const t of [0.25, 0.5, 0.8]) {
      const p = applyEdits(cube, [{ type: "cut", axis, t, scale: 1 }]);
      expect(closed(p)).toBe(true);
      expect(Math.abs(volume(p) - 1) < 1e-6).toBe(true);
      expect(vertices(p)).toHaveLength(12);
    }
  });
  it("scales the new ring", () => {
    const p = applyEdits(cube, [{ type: "cut", axis: 1, t: 0.5, scale: 2 }]);
    expect(closed(p)).toBe(true);
    expect(nearest(vertices(p), [1.5, 0.5, 1.5], 0.001)).toBeDefined();
    expect(volume(p) > 1.5).toBe(true);
  });
  it("survives two cuts and a move", () => {
    const p = applyEdits(cube, [{ type: "cut", axis: 0, t: 0.5, scale: 1 }, { type: "cut", axis: 1, t: 0.5, scale: 1 },
      { type: "move", at: [0.5, 1, 1], delta: [0, 0.3, 0] }]);
    expect(closed(p)).toBe(true);
  });
});

describe("validation and snapping", () => {
  it("rejects broken edits", () => {
    expect(validEdits([{ type: "cut", axis: 3, t: 0.5, scale: 1 }])).toBe(false);
    expect(validEdits([{ type: "move", at: [0, 0], delta: [0, 0, 0] }])).toBe(false);
    expect(validEdits([{ type: "move", at: [0, 0, 0], delta: [0, 1, 0] }])).toBe(true);
  });
  it("snaps to the closest vertex within reach only", () => {
    expect(snapDelta([[0, 0, 0]], { points: [[0.1, 0, 0], [0.05, 0, 0]] }, 0.2)).toEqual([0.05, 0, 0]);
    expect(snapDelta([[0, 0, 0]], { points: [[1, 0, 0]] }, 0.2)).toBeNull();
  });
});

describe("edges and loop cut on quads", () => {
  it("lists the twelve edges of a cube, without diagonals", () => expect(edges(cube)).toHaveLength(12));
  it("moves both ends of an edge", () => {
    const p = applyEdits(cube, [{ type: "edge", a: [0, 1, 1], b: [1, 1, 1], delta: [0, 0.5, 0] }]);
    expect(closed(p)).toBe(true);
    expect(nearest(vertices(p), [0, 1.5, 1], 0.001)).toBeDefined();
    expect(nearest(vertices(p), [1, 1.5, 1], 0.001)).toBeDefined();
  });
  it("runs a ring around the cube", () => {
    const p = applyEdits(cube, [{ type: "loop", a: [0, 0, 0], b: [0, 1, 0], t: 0.25, scale: 1 }]);
    expect(closed(p)).toBe(true);
    expect(Math.abs(volume(p) - 1) < 1e-6).toBe(true);
    expect(vertices(p)).toHaveLength(12);
    expect(edges(p)).toHaveLength(20);
    expect(nearest(vertices(p), [1, 0.25, 1], 0.001)).toBeDefined();
  });
  it("cuts again across the first ring", () => {
    const p = applyEdits(cube, [{ type: "loop", a: [0, 0, 0], b: [0, 1, 0], t: 0.5, scale: 1 },
      { type: "loop", a: [0, 0, 0], b: [1, 0, 0], t: 0.5, scale: 1 }]);
    expect(closed(p)).toBe(true);
    expect(edges(p)).toHaveLength(32);
    expect(vertices(p)).toHaveLength(18);
  });
  it("scales the ring", () => {
    const p = applyEdits(cube, [{ type: "loop", a: [0, 0, 0], b: [0, 1, 0], t: 0.5, scale: 2 }]);
    expect(closed(p)).toBe(true);
    expect(nearest(vertices(p), [1.5, 0.5, 1.5], 0.001)).toBeDefined();
  });
  it("stays closed when the ring ends at triangles", () => {
    // A square pyramid: four side triangles and a quad base.
    const q: V[] = [[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0.5,1,0.5]];
    const pyramid = [[0,1,2],[0,2,3],[1,0,4],[2,1,4],[3,2,4],[0,3,4]].flatMap(t => t.flatMap(i => q[i]));
    const p = applyEdits(pyramid, [{ type: "loop", a: [0, 0, 0], b: [1, 0, 0], t: 0.5, scale: 1 }]);
    expect(closed(p)).toBe(true);
    expect(p.length > pyramid.length).toBe(true);
  });
  it("snaps to an edge and to a face", () => {
    expect(snapDelta([[0.5, 0.1, 0]], { segments: [[[0, 0, 0], [1, 0, 0]]] }, 0.2)).toEqual([0, -0.1, 0]);
    expect(snapDelta([[0.25, 0.1, 0.25]], { triangles: [[[0, 0, 0], [0, 0, 1], [1, 0, 0]]] }, 0.2)).toEqual([0, -0.1, 0]);
  });
});
