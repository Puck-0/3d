import { describe, expect, it } from "vitest";
import { copies, modsOf, newMod, reorder, validStack, withStack } from "../src/editor/stack";

describe("modifier stack", () => {
  it("reads old single modifiers in their old order", () => {
    const stack = modsOf({ array: { count: 3, x: 1, y: 0, z: 0 }, surface: { smooth: 2, crease: 30 }, mirror: { axis: 0, offset: 1 } });
    expect(stack.map(m => m.type)).toEqual(["surface", "mirror", "array"]);
  });
  it("replaces the old fields when saved", () => {
    const saved = withStack([newMod("mirror")]);
    expect(saved.mirror).toBeUndefined();
    expect(withStack([]).stack).toBeUndefined();
  });
  it("reorders without leaving the list", () => {
    const stack = [newMod("mirror"), newMod("array")];
    expect(reorder(stack, 1, -1).map(m => m.type)).toEqual(["array", "mirror"]);
    expect(reorder(stack, 0, -1)).toEqual(stack);
  });
  it("counts copies and skips disabled ones", () => {
    expect(copies([newMod("mirror"), newMod("mirror"), newMod("array"), { ...newMod("array"), off: true }])).toBe(8);
  });
  it("rejects broken entries", () => {
    expect(validStack([newMod("surface"), newMod("deform")])).toBe(true);
    expect(validStack([{ type: "array", count: 1000, x: 0, y: 0, z: 0 }])).toBe(false);
    expect(validStack([{ type: "boom" }])).toBe(false);
  });
});
