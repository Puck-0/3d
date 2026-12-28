import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { evaluate, normalAt, curvature, makeSurface } from "../src/geometry/nurbs";

const wasm = readFileSync("src/code/engine.wasm");
const prelude = readFileSync("src/code/prelude.rhai", "utf8");

/** Runs match_g2 in the real script engine; hull() simply hands the rows back. */
async function match(a: number[][][], b: number[][][], degree: number): Promise<number[][][]> {
  const e = (await WebAssembly.instantiate(await WebAssembly.compile(wasm))).exports as any;
  const input = new TextEncoder().encode(`hull(match_g2(${JSON.stringify(a)}, ${JSON.stringify(b)}, ${degree}));\n${prelude}`);
  const ptr = e.alloc(input.length);
  new Uint8Array(e.memory.buffer, ptr, input.length).set(input);
  const out = e.run_script(ptr, input.length);
  const len = new DataView(e.memory.buffer).getUint32(out, true);
  const res = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, out + 4, len)));
  if (res.error) throw new Error(res.error);
  return res.parts[0].params[0];
}

/** Irregular grid with optional weights, so nothing cancels out by symmetry. */
const grid = (rows: number, x0: number, weighted: boolean) => Array.from({ length: rows }, (_, i) =>
  Array.from({ length: 4 }, (_, j) => [x0 + i * 0.4 + j * 0.03, Math.sin(i * 1.3 + j) * 0.2, j * 0.5 + i * 0.02, ...(weighted ? [1 + Math.sin(i * 0.5 + j) * 0.1] : [])]));

describe("G2 joining", () => {
  for (const [degree, rows, weighted] of [[2, 3, false], [3, 4, false], [3, 7, false], [3, 6, true], [5, 8, false]] as const) {
    it(`degree ${degree}, ${rows} rows${weighted ? ", weighted" : ""}: same position, normal and curvature`, async () => {
      const a = grid(rows, 0, weighted), b = await match(a, grid(rows + 1, rows * 0.4, weighted), degree);
      const A = makeSurface(a, degree, 3), B = makeSurface(b, degree, 3);
      for (const v of [0, 0.21, 0.5, 0.83, 1]) {
        const p = evaluate(A, 1, v).p, q = evaluate(B, 0, v).p;
        for (let k = 0; k < 3; k++) expect(p[k]).toBeCloseTo(q[k], 8);
        const m = normalAt(A, 1, v), n = normalAt(B, 0, v);
        for (let k = 0; k < 3; k++) expect(m[k]).toBeCloseTo(n[k], 6);
        const c = curvature(A, 1, v), d = curvature(B, 0, v);
        expect(c.mean).toBeCloseTo(d.mean, 5);
        expect(c.gaussian).toBeCloseTo(d.gaussian, 5);
      }
    });
  }
  it("refuses weights that cannot be continued", async () => {
    const a = grid(6, 0, false).map((row, i) => row.map(p => [...p, i === 4 ? 3 : 1]));
    await expect(match(a, grid(6, 2.4, false), 3)).rejects.toThrow("weights");
  });
  it("explains bad input", async () => {
    await expect(match(grid(2, 0, false), grid(4, 1, false), 3)).rejects.toThrow("match_g2");
    await expect(match(grid(4, 0, false), grid(4, 2, false), 1)).rejects.toThrow("match_g2");
  });
});
