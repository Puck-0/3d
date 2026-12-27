import { describe, it, expect } from "vitest";
import { empty, commit, undo, redo, create, parse } from "../src/editor/doc";

describe("scene document", () => {
  it("undoes and redoes", () => {
    const h = commit(empty(), [create("box", 1)]);
    expect(undo(h).doc.items).toHaveLength(0);
    expect(redo(undo(h)).doc.items).toEqual(h.doc.items);
  });
  it("round-trips and rejects bad files", () => {
    const h = commit(empty(), [create("torus", 1)]);
    expect(parse(JSON.stringify(h.doc))).toEqual(h.doc);
    expect(() => parse('{"version":9}')).toThrow();
  });
});
