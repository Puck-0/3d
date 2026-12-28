import { describe, expect, it } from "vitest";
import { commit, create, parse, recover } from "../src/editor/doc";

const file = (version: number, items: unknown[]) => JSON.stringify({ version, items });

describe("project format", () => {
  it("upgrades v1", () => expect(parse(file(1, [create("box", 1)])).version).toBe(2));
  it("rejects duplicate ids", () => { const i = create("box", 1); expect(() => parse(file(2, [i, i]))).toThrow(); });
  it("restores the backup", () => expect(recover("{bad", file(2, [create("box", 1)])).doc.items).toHaveLength(1));
});

describe("cameras and light", () => {
  const doc = { version: 2 as const, items: [], light: { sun: 2, angle: 90 }, cameras: [{ id: "c", name: "Front", position: [0, 1, 5], target: [0, 0, 0], fov: 32 }] };
  it("survives save and load", () => expect(parse(JSON.stringify(doc))).toEqual(doc));
  it("survives item edits", () => expect(commit({ past: [], future: [], doc: parse(JSON.stringify(doc)) }, []).doc.cameras).toHaveLength(1));
});
