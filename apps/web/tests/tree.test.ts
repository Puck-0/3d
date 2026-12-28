import { describe, expect, it } from "vitest";
import { create, parse, type Item } from "../src/editor/doc";
import { remove, reparent, visible, world } from "../src/editor/tree";

const a: Item = { ...create("box", 1), position: [2, 0, 0], rotation: [0, 90, 0], scale: [2, 2, 2] };
const b: Item = { ...create("box", 2), position: [1, 1, 1] };
const same = (x: Item[]) => world(x, x.find(i => i.id === b.id)!).elements.forEach((v, k) => expect(v).toBeCloseTo(world([b], b).elements[k], 4));

describe("hierarchy", () => {
  const tree = reparent([a, b], b.id, a.id);
  it("keeps the world transform", () => same(tree));
  it("keeps it when the parent is deleted", () => same(remove(tree, a.id)));
  it("hides children with the parent", () => expect(visible([{ ...a, hidden: true }, tree[1]])).toHaveLength(0));
  it("rejects cycles", () => {
    expect(() => reparent(tree, a.id, b.id)).toThrow();
    expect(() => parse(JSON.stringify({ version: 2, items: [{ ...a, parent: b.id }, tree[1]] }))).toThrow();
  });
});
