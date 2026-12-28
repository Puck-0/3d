// Controls for the selected vertex and for loop cuts.
import { useEffect, useState, type ComponentType } from "react";
import type { Item, Vec } from "./doc";
import type { MeshEdit } from "./mesh";

type NumProps = { value: number; onSet: (n: number) => void };

export function VertexTool({ pick, move, Num }: { pick: Vec | null; move: (to: Vec) => void; Num: ComponentType<NumProps> }) {
  if (!pick) return <div className="row">Tap near a point, then drag the arrows</div>;
  return <div className="row" dir="ltr">
    {(["X", "Y", "Z"] as const).map((axis, k) => <label key={axis} className="row">{axis}
      <Num value={pick[k]} onSet={n => { const to = [...pick] as Vec; to[k] = n; move(to); }} /></label>)}
  </div>;
}

type Loop = { item: Item; line: [Vec, Vec] | null; preview: (p: Partial<Item> | null) => void; save: (p: Partial<Item>) => void };

export function EdgeTool({ item, line, preview, save, move, Num }: Loop & { move: (to: Vec) => void; Num: ComponentType<NumProps> }) {
  const [t, setT] = useState(0.5);
  const [scale, setScale] = useState(1);
  const [looping, setLooping] = useState(false);
  const edits = (): MeshEdit[] => [...(item.edits ?? []), { type: "loop", a: line![0], b: line![1], t, scale }];
  useEffect(() => { preview(looping && line ? { edits: edits() } : null); return () => preview(null); }, [looping, t, scale, line, item.edits]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setLooping(false), [line, item.edits]);
  if (!line) return <div className="row">Tap near an edge, then drag the arrows or add a loop cut</div>;
  const middle = line[0].map((n, k) => (n + line[1][k]) / 2) as Vec;
  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number) =>
    <label className="row">{label}<input type="range" style={{ flex: 1 }} min={min} max={max} step={0.05} value={value} onChange={e => set(Number(e.target.value))} /><output style={{ width: 40 }}>{value}</output></label>;
  return <>
    <div className="row" dir="ltr">
      {(["X", "Y", "Z"] as const).map((axis, k) => <label key={axis} className="row">{axis}
        <Num value={middle[k]} onSet={n => { const to = [...middle] as Vec; to[k] = n; move(to); }} /></label>)}
      <button aria-pressed={looping} onClick={() => setLooping(!looping)}>Loop cut</button>
    </div>
    {looping && <>
      {slider("Position", t, setT, 0.05, 0.95)}
      {slider("Ring size", scale, setScale, 0.1, 2)}
      <div className="row"><button onClick={() => { save({ edits: edits() }); setScale(1); setT(0.5); }}>Apply loop cut</button></div>
    </>}
  </>;
}

export function CutTool({ item, preview, save }: { item: Item; preview: (p: Partial<Item> | null) => void; save: (p: Partial<Item>) => void }) {
  const [axis, setAxis] = useState<0 | 1 | 2>(1);
  const [t, setT] = useState(0.5);
  const [scale, setScale] = useState(1);
  const edits = (): MeshEdit[] => [...(item.edits ?? []), { type: "cut", axis, t, scale }];
  useEffect(() => { preview({ edits: edits() }); return () => preview(null); }, [axis, t, scale, item.edits]); // eslint-disable-line react-hooks/exhaustive-deps
  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number) =>
    <label className="row">{label}<input type="range" style={{ flex: 1 }} min={min} max={max} step={0.05} value={value} onChange={e => set(Number(e.target.value))} /><output style={{ width: 40 }}>{value}</output></label>;
  return <>
    <div className="row">{(["X", "Y", "Z"] as const).map((a, k) => <button key={a} aria-pressed={axis === k} onClick={() => setAxis(k as 0 | 1 | 2)}>Across {a}</button>)}</div>
    {slider("Position", t, setT, 0.05, 0.95)}
    {slider("Ring size", scale, setScale, 0.1, 2)}
    <div className="row"><button onClick={() => { save({ edits: edits() }); setScale(1); }}>Apply plane cut</button></div>
  </>;
}
