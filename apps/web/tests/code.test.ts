import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { runScript, EXAMPLE, CAR } from "../src/code/run";
import { geometryOf } from "../src/editor/geo";
import { initKernel } from "../src/editor/kernel";
import { parse } from "../src/editor/doc";

const wasm = readFileSync("src/code/engine.wasm");
const run = (code: string) => runScript(wasm, code);
const finite = (items: Awaited<ReturnType<typeof run>>) => items.every(i => {
  const p = geometryOf(i).getAttribute("position");
  return p.count > 0 && Array.from(p.array).every(Number.isFinite);
});
/** Enclosed volume; only meaningful for closed, outward-facing meshes. */
function volume(item: Awaited<ReturnType<typeof run>>[number]) {
  const g = geometryOf(item), p = (g.index ? g.toNonIndexed() : g).getAttribute("position").array;
  let v = 0;
  for (let i = 0; i < p.length; i += 9)
    v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  return v / 6;
}

beforeAll(() => initKernel());

describe("code generation", () => {
  it("runs the example and builds valid geometry", async () => {
    const items = await run(EXAMPLE);
    expect(items).toHaveLength(11);
    expect(finite(items)).toBe(true);
  });
  it("reports script errors", async () => {
    await expect(run("boom()")).rejects.toThrow("boom");
  });
  it("accepts a last statement without a semicolon", async () => {
    for (const code of ["cube([0,0,0,1,1,1])", "let a = cube([0,0,0,1,1,1])", "cube([0,0,0,1,1,1]); // note", "for i in 0..1 { cube([0,0,0,1,1,1]) }"])
      expect(await run(code), code).toHaveLength(1);
  });
  it("cuts and splits solids exactly", async () => {
    const [cut] = await run("let a = cube([0,0,0, 2,2,2]); cut(a, cube([1,0,0, 1,1,1]));");
    expect(volume(cut)).toBeCloseTo(7.5, 2);
    const [body, piece] = await run(`let a = cube([0,0,0, 2,2,2]); let w = inset(a, prism("z", [[0,0],[1,0],[1,1],[0,1]], -2, 2));`);
    expect(volume(body) + volume(piece)).toBeCloseTo(8, 2);
    expect(volume(piece)).toBeCloseTo(2, 2);
  });
  it("closes skins with flat runs, so they can be cut", async () => {
    const section = "[[0,0],[0,0.5],[0,1],[0.5,1],[1,1],[1,0.5],[1,0]]";
    const [box] = await run(`let s = skin([0,0,0], [[0, ${section}], [2, ${section}]]); cut(s, cylinder([1,0.5,0, 0.2,4]));`);
    expect(volume(box)).toBeGreaterThan(3);
  });
  it("builds every free-form shape as a closed solid", async () => {
    const items = await run(`
      hull([[0,0,0],[1,0,0],[0,1,0],[0,0,1]]);
      sweep([[0,0,0],[1,0,0],[2,1,0]], [[-0.1,-0.1],[0.1,-0.1],[0.1,0.1],[-0.1,0.1]], 0.5);
      tube([[0,0,0],[1,1,0]], 0.2, 0.1);
      subd([[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]], [[0,3,2,1],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,4,7,3]], [], 2);
      lathe([0,0,0], [[1,0],[0.5,1]]);
      mirror(cube([0,0,2, 1,1,1]));`);
    for (const i of items) expect(volume(i), i.kind).toBeGreaterThan(0);
  });
  it("builds a NURBS shell from a script and cuts it", async () => {
    const rows = "[[[0,0,0],[0,0,1]], [[1,0.3,0],[1,0.3,1]], [[2,0,0],[2,0,1]]]";
    const [whole] = await run(`nurbs(${rows}, 2, 1, 0.05);`);
    const [cut] = await run(`let s = nurbs(${rows}, 2, 1, 0.05); cut(s, cylinder([1,0,0.5, 0.2,2]));`);
    expect(volume(cut)).toBeGreaterThan(0);
    expect(volume(cut)).toBeLessThan(volume(whole));
  });
  it("draws a line on a surface and repeats parts", async () => {
    const items = await run(`let a = sphere([0,0,0, 1]); drape(a, [[1,0,0],[0,1,0]], 0.02); let b = cube([2,0,0, 0.2,0.2,0.2]); radial(b, 6, [0,0,0], "y");`);
    expect(items.map(i => i.kind)).toEqual(["sphere", "drape", "radial"]);
    expect(volume(items[2])).toBeCloseTo(6 * 0.008, 4);
  });
  it("builds the showcase car, and the saved project stays small enough to reload", async () => {
    const items = await run(CAR);
    expect(items.length).toBeGreaterThan(100);
    expect(finite(items)).toBe(true);
    const triangles = items.reduce((n, i) => { const g = geometryOf(i); return n + (g.index ?? g.getAttribute("position")).count / 3; }, 0);
    expect(triangles).toBeLessThan(350_000); // must stay usable on a phone
    const saved = JSON.stringify({ version: 1, items });
    console.log(`car: ${items.length} parts, ${(saved.length / 1024).toFixed(0)} KB saved`);
    expect(saved.length).toBeLessThan(2_000_000);
    expect(parse(saved).items).toHaveLength(items.length);
  }, 120_000);
});
