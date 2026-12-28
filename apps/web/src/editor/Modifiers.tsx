// The modifier stack and mesh info, each in its own expandable section.
import { useState, type ComponentType, type ReactNode } from "react";
import type { Item } from "./doc";
import { check } from "./deform";
import { geometryOf } from "./geo";
import { copies, MOD_NAMES, modsOf, newMod, reorder, withStack, type Mod, type ModType } from "./stack";
import { MAX_TRIANGLES } from "./repeat";

type Num = ComponentType<{ value: number; onSet: (n: number) => void }>;
type Props = { item: Item; triangles: number; patch: (p: Partial<Item>) => void; fail: (m: string) => void; Num: Num };

const open: Record<string, boolean> = {};
function Section({ title, on, children }: { title: string; on?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(!!open[title]);
  return <details className="group" open={shown} onToggle={e => setShown(open[title] = e.currentTarget.open)}>
    <summary>{title}{on ? " •" : ""}</summary>{shown && children}
  </details>;
}

function MeshInfo({ item }: { item: Item }) {
  const r = check(geometryOf(item));
  return <dl>{([["Triangles", r.triangles], ["Open edges", r.open], ["Non-manifold edges", r.nonManifold], ["Degenerate triangles", r.degenerate]] as const)
    .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

function Fields({ mod, set, Num }: { mod: Mod; set: (m: Mod) => void; Num: Num }) {
  const field = (label: string, key: string, fix: (n: number) => number = n => n) =>
    <label key={key}>{label}<Num value={(mod as unknown as Record<string, number>)[key]} onSet={n => set({ ...mod, [key]: fix(n) } as Mod)} /></label>;
  const clamp = (lo: number, hi: number) => (n: number) => Math.min(hi, Math.max(lo, n));
  switch (mod.type) {
    case "surface": return <>{field("smooth", "smooth", n => clamp(0, 20)(Math.round(n)))}{field("crease", "crease", clamp(0, 180))}</>;
    case "deform": return <>{field("twist", "twist")}{field("taper", "taper")}{field("bend", "bend")}</>;
    case "mirror": return <>
      <select aria-label="Mirror axis" value={mod.axis} onChange={e => set({ ...mod, axis: Number(e.target.value) as 0 | 1 | 2 })}>
        <option value="0">Mirror X</option><option value="1">Mirror Y</option><option value="2">Mirror Z</option>
      </select>{field("plane", "offset")}</>;
    case "array": return <>{field("count", "count", n => clamp(1, 100)(Math.round(n)))}{field("x", "x")}{field("y", "y")}{field("z", "z")}</>;
  }
}

export function Modifiers({ item, triangles, patch, fail, Num }: Props) {
  const stack = modsOf(item);
  const save = (next: Mod[]) => {
    if ((triangles / copies(stack)) * copies(next) > MAX_TRIANGLES && copies(next) > copies(stack)) return fail("Too many triangles for this stack.");
    patch(withStack(next));
  };
  return <>
    <Section title="Modifiers" on={!!stack.length}>
      {stack.map((m, k) => <div key={item.id + k + m.type}>
        <div className="row wrap">
          <label><input type="checkbox" checked={!m.off} onChange={e => save(stack.map((x, i) => i === k ? { ...x, off: e.target.checked ? undefined : true } : x))} />{k + 1}. {MOD_NAMES[m.type]}</label>
          <button aria-label="Move up" disabled={k === 0} onClick={() => save(reorder(stack, k, -1))}>↑</button>
          <button aria-label="Move down" disabled={k === stack.length - 1} onClick={() => save(reorder(stack, k, 1))}>↓</button>
          <button onClick={() => save(stack.filter((_, i) => i !== k))}>Remove</button>
        </div>
        <div className="row wrap"><Fields mod={m} Num={Num} set={next => save(stack.map((x, i) => i === k ? next : x))} /></div>
      </div>)}
      <div className="row wrap">{(Object.keys(MOD_NAMES) as ModType[]).map(t =>
        <button key={t} disabled={stack.length >= 16} onClick={() => save([...stack, newMod(t)])}>Add {t === "surface" ? "Smooth" : t === "deform" ? "Deform" : MOD_NAMES[t]}</button>)}</div>
      <p className="hint">Applied from top to bottom.</p>
    </Section>
    <Section title="Mesh info"><MeshInfo item={item} /></Section>
  </>;
}
