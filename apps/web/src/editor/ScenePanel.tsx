// Scene tree: select, search, expand, hide, lock.
import { useState } from "react";
import { Box, Circle, Cone, Cylinder, Eye, EyeOff, Folder, Lock, Square, Torus, Unlock, ChevronDown, ChevronRight, Shapes } from "lucide-react";
import type { Item } from "./doc";
import { childrenOf } from "./tree";

const ICONS: Record<string, typeof Box> = { box: Box, sphere: Circle, cylinder: Cylinder, cone: Cone, torus: Torus, plane: Square, group: Folder };
type Props = { items: Item[]; selected: string | null; onSelect: (id: string) => void; set: (id: string, p: Partial<Item>) => void };

export function ScenePanel({ items, selected, onSelect, set }: Props) {
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<string[]>([]);
  const q = query.trim().toLowerCase();
  const matches = (i: Item): boolean => i.name.toLowerCase().includes(q) || childrenOf(items, i.id).some(matches);
  const rows = (parent: string | undefined, depth: number): JSX.Element[] => childrenOf(items, parent).filter(matches).flatMap(i => {
    const kids = childrenOf(items, i.id).length > 0;
    const open = !!q || !closed.includes(i.id);
    const Icon = ICONS[i.kind] ?? Shapes;
    return [<li key={i.id} className="node" style={{ paddingLeft: depth * 14 }} aria-selected={i.id === selected}>
      <button className="icon" disabled={!kids} aria-label={open ? "Collapse" : "Expand"} onClick={() => setClosed(open ? [...closed, i.id] : closed.filter(x => x !== i.id))}>
        {kids && (open ? <ChevronDown size={16} /> : <ChevronRight size={16} />)}
      </button>
      <button className="name" onClick={() => onSelect(i.id)}><Icon size={16} />{i.name}{i.draft?.face || i.draft?.bevel ? " •" : ""}</button>
      <button className="icon" aria-label={i.hidden ? "Show" : "Hide"} onClick={() => set(i.id, { hidden: !i.hidden })}>{i.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      <button className="icon" aria-label={i.locked ? "Unlock" : "Lock"} onClick={() => set(i.id, { locked: !i.locked })}>{i.locked ? <Lock size={16} /> : <Unlock size={16} />}</button>
    </li>, ...(open ? rows(i.id, depth + 1) : [])];
  });
  return <aside className="side left" aria-label="Scene">
    <input type="search" placeholder="Search objects" value={query} onChange={e => setQuery(e.target.value)} />
    {items.length ? <ul>{rows(undefined, 0)}</ul> : <p>No objects yet. Add a shape from the bottom bar.</p>}
  </aside>;
}
