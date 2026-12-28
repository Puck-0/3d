// Outliner: select, rename, hide, lock and parent parts.
import type { Item } from "./doc";
import { isInside, reparent } from "./tree";

type Props = { items: Item[]; selected: string | null; onSelect: (id: string) => void; set: (id: string, p: Partial<Item>) => void;
  save: (items: Item[]) => void; fail: (what: string) => (e: Error) => void; setError: (m: string) => void };

export function ScenePanel({ items, selected, onSelect: setSelected, set, save, fail, setError }: Props) {
  return <ul className="outline" style={{ maxHeight: "30vh", overflow: "auto", margin: 0, padding: 8, listStyle: "none" }}>
      {items.map(i => <li key={i.id} className="row">
        <button aria-pressed={i.id === selected} onClick={() => setSelected(i.id)}>Select{i.draft?.face || i.draft?.bevel ? " •" : ""}</button>
        <input key={i.name} aria-label="Name" defaultValue={i.name} onBlur={e => { const name = e.target.value.trim(); if (name && name !== i.name) set(i.id, { name }); }} />
        <button onClick={() => set(i.id, { hidden: !i.hidden })}>{i.hidden ? "Show" : "Hide"}</button>
        <button onClick={() => set(i.id, { locked: !i.locked })}>{i.locked ? "Unlock" : "Lock"}</button>
        <select aria-label="Parent" value={i.parent ?? ""} disabled={i.locked} onChange={e => { try { save(reparent(items, i.id, e.target.value || undefined)); setError(""); } catch (x) { fail("Parent")(x as Error); } }}>
          <option value="">No parent</option>
          {items.filter(p => !isInside(items, p, i.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </li>)}
    </ul>;
}
