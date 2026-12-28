import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { runScript } from "../src/code/run";
import { initKernel } from "../src/editor/kernel";
import { geometryOf } from "../src/editor/geo";
import { initKernel } from "../src/editor/kernel";
import { parse } from "../src/editor/doc";

const wasm = readFileSync("src/code/engine.wasm");

beforeAll(() => initKernel());

describe("curves", () => {
  for (const name of ["bezier", "bspline", "catmull"])
    it(`${name} drives a tube`, async () => {
      const items = await runScript(wasm, `tube(${name}([[0,0,0],[1,1,0],[2,0,0],[3,1,0]], 8), 0.1, 0.1);`);
      expect(items.map(i => i.kind)).toEqual(["tube"]);
    });
});

describe("coons", () => {
  const sides = "[[0,0,0],[1,1,0],[2,0,0]], [[0,0,2],[1,1,2],[2,0,2]], [[0,0,0],[0,0,1],[0,0,2]], [[2,0,0],[2,0,1],[2,0,2]]";
  it("fills the middle from the boundaries", async () => {
    const [t] = await runScript(wasm, `let r = coons(${sides}); tube(r[1], 0.1, 0.1);`);
    expect(JSON.stringify(t.params![0])).toContain("[1.0,1.0,1.0]".replace(/\.0/g, ""));
  });
  it("rejects open corners", async () => {
    await expect(runScript(wasm, `coons([[0,0,0],[1,0,0]], [[0,0,1],[1,0,1]], [[5,0,0],[0,0,1]], [[1,0,0],[1,0,1]]);`)).rejects.toThrow("corners");
  });
});
