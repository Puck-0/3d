// Extrude and bevel sliders. Unapplied values are kept on the part (item.draft) until Apply or Reset.
import { useEffect, useState } from "react";
import type { Draft, Item, Vec } from "./doc";

type Props = { item: Item; edit: "face" | "edge"; pick: { at: Vec; normal: Vec } | null; preview: (p: Partial<Item> | null) => void; save: (p: Partial<Item>) => void };
const ZERO = { distance: 0, inset: 0, width: 0, segments: 6 };

export function EditTools({ item, edit, pick, preview, save }: Props) {
  const kind = edit === "face" ? "face" : "bevel";
  const stored = item.draft?.[kind];
  const [v, setV] = useState({ ...ZERO, ...stored });
  useEffect(() => { setV({ ...ZERO, ...item.draft?.[kind] }); preview(null); return () => preview(null); }, [item.draft]);
  // A stored draft keeps its own face or edge until it is applied or reset.
  const at = stored ?? pick;
  if (!at) return <div className="row">{edit === "face" ? "Tap a face" : "Tap near an edge"}</div>;
  const draftOf = (n: typeof v): Draft => {
    const next: Draft = { ...item.draft };
    const empty = edit === "face" ? !n.inset && !n.distance : !n.width;
    if (empty) delete next[kind];
    else if (edit === "face") next.face = { at: at.at, normal: (at as { normal: Vec }).normal, inset: n.inset, distance: n.distance };
    else next.bevel = { at: at.at, width: n.width, segments: n.segments };
    return next;
  };
  const slider = (label: string, key: keyof typeof v, min: number, max: number, step: number) => {
    const keep = () => { if (JSON.stringify(draftOf(v)) !== JSON.stringify(item.draft ?? {})) save({ draft: draftOf(v) }); };
    return <label className="row">{label}<input type="range" style={{ flex: 1 }} min={min} max={max} step={step} value={v[key]}
      onChange={e => { const n = { ...v, [key]: Number(e.target.value) }; setV(n); preview({ draft: draftOf(n) }); }}
      onPointerUp={keep} onPointerCancel={keep} onKeyUp={keep} onBlur={keep} /><output style={{ width: 40 }}>{v[key]}</output></label>;
  };
  const apply = () => {
    const { [kind]: done, ...rest } = item.draft!;
    save({ draft: rest, ...(edit === "face" ? { faces: [...(item.faces ?? []), done as NonNullable<Draft["face"]>] } : { bevels: [...(item.bevels ?? []), done as NonNullable<Draft["bevel"]>] }) });
  };
  return <>
    {edit === "face" ? <>{slider("Depth", "distance", -1, 2, 0.05)}{slider("Inset", "inset", 0, 0.95, 0.05)}</>
      : <>{slider("Width", "width", 0, 0.5, 0.01)}{slider("Segments", "segments", 1, 12, 1)}</>}
    <div className="row">
      <button disabled={!stored} onClick={apply}>Apply</button>
      <button disabled={!stored} onClick={() => { const next = { ...item.draft }; delete next[kind]; save({ draft: next }); }}>Reset</button>
      {stored && <span>Not applied yet</span>}
    </div>
  </>;
}
