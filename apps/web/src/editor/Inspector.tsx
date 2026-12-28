// Properties of the selected object.
import type { ComponentType, ReactNode } from "react";
import { NAMES, type Item, type Vec } from "./doc";
import { isInside } from "./tree";

type Props = { items: Item[]; item: Item; patch: (p: Partial<Item>) => void; transform: (field: "position" | "rotation" | "scale", v: Vec) => void;
  parent: (id?: string) => void; check: () => void; actions: ReactNode; Num: ComponentType<{ value: number; onSet: (n: number) => void }> };

const open: Record<string, boolean> = { Transform: true, Object: true };
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <details open={open[title]} onToggle={e => { open[title] = e.currentTarget.open; }}><summary>{title}</summary>{children}</details>;
}

export function Inspector({ items, item, patch, transform, parent, check, actions, Num }: Props) {
  return <aside className="side right" aria-label="Properties">
    <input key={item.id + item.name} aria-label="Name" defaultValue={item.name} disabled={item.locked} onBlur={e => { const name = e.target.value.trim(); if (name && name !== item.name) patch({ name }); }} />
    <Section title="Object">
      <p>Type: {(NAMES as Record<string, string>)[item.kind] ?? item.kind}</p>
      <select aria-label="Parent" value={item.parent ?? ""} disabled={item.locked} onChange={e => parent(e.target.value || undefined)}>
        <option value="">No parent</option>
        {items.filter(p => !isInside(items, p, item.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div className="row">
        <button aria-pressed={!!item.hidden} onClick={() => patch({ hidden: !item.hidden })}>{item.hidden ? "Show" : "Hide"}</button>
        <button aria-pressed={!!item.locked} onClick={() => patch({ locked: !item.locked })}>{item.locked ? "Unlock" : "Lock"}</button>
      </div>
    </Section>
    {!item.locked && <>
      <Section title="Transform">
        {(["position", "rotation", "scale"] as const).map(f => <div key={f}>
          <p>{f[0].toUpperCase() + f.slice(1)}</p>
          <div className="row">{(["X", "Y", "Z"] as const).map((axis, k) => <label key={item.id + f + axis} className={"axis" + k}>{axis}
            <Num value={item[f][k]} onSet={n => { const v = [...item[f]] as Vec; v[k] = n; transform(f, v); }} /></label>)}</div>
        </div>)}
      </Section>
      {item.kind !== "group" && <Section title="Geometry"><button onClick={check}>Check mesh</button></Section>}
      <Section title="Actions">{actions}</Section>
    </>}
  </aside>;
}
