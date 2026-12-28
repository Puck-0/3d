import { describe, it, expect } from "vitest";
import { makeSurface, evaluate, curvature, tessellate, thicken, nurbsMesh, type Mesh } from "../src/geometry/nurbs";

const W = Math.SQRT1_2;
// Exact rational circle of radius r, as nine control points [cos, sin, weight].
const CIRCLE = [[1, 0, 1], [1, 1, W], [0, 1, 1], [-1, 1, W], [-1, 0, 1], [-1, -1, W], [0, -1, 1], [1, -1, W], [1, 0, 1]];
/** A full cylinder built as a rational surface: u goes around, v along y. */
function cylinder(r: number, h: number) {
  const s = makeSurface(CIRCLE.map(([x, z, w]) => [[x * r, 0, -z * r, w], [x * r, h, -z * r, w]]), 2, 1);
  s.knotsU = [0, 0, 0, 0.25, 0.25, 0.5, 0.5, 0.75, 0.75, 1, 1, 1];
  return s;
}

/** Signed volume, and whether every edge is shared by exactly two faces with opposite direction. */
function inspect(m: Mesh) {
  const ids = new Map<string, number>(), id: number[] = [];
  for (let i = 0; i < m.positions.length / 3; i++) {
    const key = m.positions.slice(i * 3, i * 3 + 3).map(x => Math.round(x * 1e5)).join();
    if (!ids.has(key)) ids.set(key, ids.size);
    id[i] = ids.get(key)!;
  }
  const edges = new Map<string, number>();
  let volume = 0;
  for (let t = 0; t < m.index.length; t += 3) {
    const tri = m.index.slice(t, t + 3);
    const [a, b, c] = tri.map(i => m.positions.slice(i * 3, i * 3 + 3));
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (let k = 0; k < 3; k++) { const e = `${id[tri[k]]}>${id[tri[(k + 1) % 3]]}`; edges.set(e, (edges.get(e) ?? 0) + 1); }
  }
  const closed = [...edges].every(([e, n]) => n === 1 && edges.get(e.split(">").reverse().join(">")) === 1);
  return { closed, volume };
}

const bump = [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => [i / 2, i === 2 && j === 2 ? 1 : 0, j / 2]));

describe("NURBS surfaces", () => {
  it("represents a circle exactly, not as an approximation", () => {
    const s = cylinder(2, 1);
    for (let i = 0; i <= 37; i++) {
      const { p } = evaluate(s, i / 37, 0.3);
      expect(Math.hypot(p[0], p[2])).toBeCloseTo(2, 9);
    }
  });
  it("gives analytic curvature", () => {
    const c = curvature(cylinder(2, 1), 0.1, 0.5);
    expect(Math.abs(c.mean)).toBeCloseTo(0.25, 6); // 1 / (2r)
    expect(c.gaussian).toBeCloseTo(0, 8);
  });
  it("has derivatives that match finite differences", () => {
    const s = makeSurface(bump), h = 1e-5, u = 0.37, v = 0.61;
    const d = evaluate(s, u, v), a = evaluate(s, u + h, v), b = evaluate(s, u - h, v);
    for (let k = 0; k < 3; k++) {
      expect(d.du[k]).toBeCloseTo((a.p[k] - b.p[k]) / (2 * h), 5);
      expect(d.duu[k]).toBeCloseTo((a.du[k] - b.du[k]) / (2 * h), 4);
      expect(d.duv[k]).toBeCloseTo((a.dv[k] - b.dv[k]) / (2 * h), 4);
    }
  });
  it("keeps a flat surface light and refines a curved one to the tolerance", () => {
    const flat = tessellate(makeSurface([[[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]]]));
    expect(flat.index.length / 3).toBe(2);
    const m = tessellate(cylinder(1, 1), { tolerance: 0.001, angle: 30 });
    let worst = 0;
    for (let t = 0; t < m.index.length; t += 3) {
      const [a, b, c] = m.index.slice(t, t + 3).map(i => m.positions.slice(i * 3, i * 3 + 3));
      for (const [p, q] of [[a, b], [b, c], [c, a]]) worst = Math.max(worst, 1 - Math.hypot((p[0] + q[0]) / 2, (p[2] + q[2]) / 2));
    }
    expect(worst).toBeLessThan(0.0011);
    expect(m.index.length / 3).toBeLessThan(2000);
  });
  it("thickens into a closed solid with the right volume", () => {
    const wall = inspect(thicken(tessellate(cylinder(1, 2), { tolerance: 0.0002 }), 0.1));
    expect(wall.closed).toBe(true);
    expect(Math.abs(wall.volume) / (Math.PI * (1 - 0.81) * 2)).toBeCloseTo(1, 2);
    expect(wall.volume).toBeGreaterThan(0);
  });
  it("stays closed and outward when thickened either way, including poles", () => {
    for (const t of [0.05, -0.05]) {
      const r = inspect(nurbsMesh(bump, 3, 3, t));
      expect(r.closed).toBe(true);
      expect(r.volume).toBeGreaterThan(0);
    }
    // A cone tip: one whole row of control points collapses to a single point.
    const cone = nurbsMesh(CIRCLE.map(([x, z, w]) => [[x, 0, -z, w], [0, 1, 0, w]]), 2, 1, 0);
    expect(cone.normals.every(Number.isFinite)).toBe(true);
  });
  it("keeps folds sharp without wasting triangles on them", () => {
    const roof = [[[0, 0, 0], [0, 0, 1]], [[1, 1, 0], [1, 1, 1]], [[2, 0, 0], [2, 0, 1]]];
    const m = tessellate(makeSurface(roof, 1, 1));
    expect(m.index.length / 3).toBe(4);
    expect(inspect(thicken(m, 0.05)).closed).toBe(true);
  });
  it("rejects bad input with a clear message", () => {
    expect(() => makeSurface([[[0, 0, 0]]])).toThrow("nurbs");
    expect(() => makeSurface([[[0, 0, 0], [1, 0, 0]], [[0, 0, 1]]])).toThrow("nurbs");
    expect(() => nurbsMesh(CIRCLE.map(([x, z, w]) => [[x, 0, -z, w], [x, 1, -z, w]]), 2, 1, 1.5)).toThrow("nurbs");
  });
});
