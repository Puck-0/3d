import { describe, expect, it } from "vitest";
import { create, parse, recover } from "../src/editor/doc";

const file = (version: number, items: unknown[]) => JSON.stringify({ version, items });

describe("project format", () => {
  it("upgrades v1", () => expect(parse(file(1, [create("box", 1)])).version).toBe(2));
  it("rejects duplicate ids", () => { const i = create("box", 1); expect(() => parse(file(2, [i, i]))).toThrow(); });
  it("restores the backup", () => expect(recover("{bad", file(2, [create("box", 1)])).doc.items).toHaveLength(1));
});
