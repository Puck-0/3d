import type { ComponentType } from "react";
import type { Item } from "./doc";
import { MAX_TRIANGLES, type ArrayMod } from "./repeat";

type Props = { item: Item; triangles: number; patch: (p: Partial<Item>) => void; fail: (m: string) => void; Num: ComponentType<{ value: number; onSet: (n: number) => void }> };

export function Modifiers({ item, triangles, patch, fail, Num }: Props) {
  const array: ArrayMod = item.array ?? { count: 1, x: 1.25, y: 0, z: 0 };
  const set = (key: keyof ArrayMod, n: number) => {
    const next = { ...array, [key]: key === "count" ? Math.min(100, Math.max(1, Math.round(n))) : n };
    if ((triangles / array.count) * next.count > MAX_TRIANGLES) return fail("Too many triangles for this array.");
    patch({ array: next });
  };
  const surface = item.surface ?? { smooth: 0, crease: 36 };
  return <>
    <div className="row">
      <label>smooth<Num value={surface.smooth} onSet={n => patch({ surface: { ...surface, smooth: Math.min(20, Math.max(0, Math.round(n))) } })} /></label>
      <label>crease<Num value={surface.crease} onSet={n => patch({ surface: { ...surface, crease: Math.min(180, Math.max(0, n)) } })} /></label>
    </div>
    <div className="row">
      {(["count", "x", "y", "z"] as const).map(k => <label key={item.id + k}>{k}<Num value={array[k]} onSet={n => set(k, n)} /></label>)}
    </div>
    <div className="row">
      <select aria-label="Mirror" value={item.mirror?.axis ?? ""} onChange={e => patch({ mirror: e.target.value === "" ? undefined : { axis: Number(e.target.value) as 0 | 1 | 2, offset: item.mirror?.offset ?? 0.75 } })}>
        <option value="">No mirror</option><option value="0">Mirror X</option><option value="1">Mirror Y</option><option value="2">Mirror Z</option>
      </select>
      {item.mirror && <label>plane<Num value={item.mirror.offset} onSet={offset => patch({ mirror: { ...item.mirror!, offset } })} /></label>}
    </div>
  </>;
}
