import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runScript, EXAMPLE } from "../src/code/run";
import { geometryOf } from "../src/editor/geo";

const wasm = readFileSync("src/code/engine.wasm");
describe("code generation", () => {
  it("runs the example and builds valid geometry", async () => {
    const items = await runScript(wasm, EXAMPLE);
    expect(items).toHaveLength(11);
    for (const i of items) expect(Array.from(geometryOf(i).getAttribute("position").array).every(Number.isFinite)).toBe(true);
  });
  it("reports script errors", async () => {
    await expect(runScript(wasm, "boom()")).rejects.toThrow("boom");
  });
});
