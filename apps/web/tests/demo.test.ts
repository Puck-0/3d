import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { create, parse, type Item, type Kind } from "../src/editor/doc";
import { check } from "../src/editor/deform";
import { geometryOf } from "../src/editor/geo";
import { initKernel } from "../src/editor/kernel";

const file = "../../docs/demo-phase02.json";
const part = (n: number, name: string, kind: Kind, x: number, z: number, p: Partial<Item> = {}): Item =>
  ({ ...create(kind, n), id: `demo-${n}`, name, position: [x, 0.6, z], ...p });

beforeAll(async () => {
  await initKernel();
  if (!existsSync(file)) writeFileSync(file, JSON.stringify({ version: 2, items: [
    part(1, "Extrude", "box", -3, -1.5, { faces: [{ at: [0, 0.5, 0], normal: [0, 1, 0], inset: 0.4, distance: 0.6 }] }),
    part(2, "Bevel", "box", -1, -1.5, { bevels: [{ at: [0.5, 0.5, 0], width: 0.25 }] }),
    part(3, "Smooth", "box", 1, -1.5, { surface: { smooth: 20, crease: 180 } }),
    part(4, "Twist", "box", 3, -1.5, { deform: { twist: 90, taper: 0, bend: 0 } }),
    part(5, "Taper", "box", -3, 1.5, { deform: { twist: 0, taper: -0.6, bend: 0 } }),
    part(6, "Bend", "cylinder", -1, 1.5, { scale: [0.4, 1.5, 0.4], deform: { twist: 0, taper: 0, bend: 90 } }),
    part(7, "Array", "sphere", 0.5, 1.5, { scale: [0.5, 0.5, 0.5], array: { count: 3, x: 1.3, y: 0, z: 0 } }),
    part(8, "Mirror", "cone", 3, 1.5, { scale: [0.6, 0.6, 0.6], mirror: { axis: 0, offset: 0.7 } }),
  ] }));
});

describe("demo scene", () => {
  it("opens and every part is a closed mesh", () => {
    const { items } = parse(readFileSync(file, "utf8"));
    expect(items).toHaveLength(8);
    for (const i of items) {
      const before = JSON.stringify(i), r = check(geometryOf(i));
      expect([i.name, r.open, r.nonManifold], before).toEqual([i.name, 0, 0]);
      expect(geometryOf(i).getAttribute("normal"), i.name).toBeDefined();
    }
  });
});
