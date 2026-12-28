// Sliders for extrude and bevel: the model updates while dragging, Apply keeps it.
import { useEffect, useState } from "react";
import type { Item, Vec } from "./doc";

type Props = { item: Item; edit: "face" | "edge"; pick: { at: Vec; normal: Vec } | null; preview: (p: Partial<Item> | null) => void; apply: (p: Partial<Item>) => void };

export function EditTools({ item, edit, pick, preview, apply }: Props) {
  const [v, setV] = useState({ distance: 0, inset: 0, width: 0, segments: 6 });
  const change = (at: typeof pick): Partial<Item> | null => {
    if (!at) return null;
    if (edit === "edge") return v.width ? { bevels: [...(item.bevels ?? []), { at: at.at, width: v.width, segments: v.segments }] } : null;
    return v.inset || v.distance ? { faces: [...(item.faces ?? []), { ...at, inset: v.inset, distance: v.distance }] } : null;
  };
  useEffect(() => { preview(change(pick)); return () => preview(null); }, [v, pick]);
  const slider = (label: string, key: keyof typeof v, min: number, max: number, step: number) =>
    <label className="row">{label}<input type="range" style={{ flex: 1 }} min={min} max={max} step={step} value={v[key]} onChange={e => setV({ ...v, [key]: Number(e.target.value) })} /><output style={{ width: 40 }}>{v[key]}</output></label>;
  if (!pick) return <div className="row">{edit === "face" ? "Tap a face" : "Tap near an edge"}</div>;
  const next = change(pick);
  return <>
    {edit === "face" ? <>{slider("Depth", "distance", -1, 2, 0.05)}{slider("Inset", "inset", 0, 0.95, 0.05)}</>
      : <>{slider("Width", "width", 0, 0.5, 0.01)}{slider("Segments", "segments", 1, 12, 1)}</>}
    <div className="row"><button disabled={!next} onClick={() => { apply(next!); setV({ ...v, distance: 0, inset: 0, width: 0 }); }}>Apply</button></div>
  </>;
}
