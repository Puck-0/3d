// Material presets and properties. Changes show live; each adjustment is one undo step.
import { useEffect, useRef, useState } from "react";
import type { Item } from "./doc";

// Values match what the script functions of the same names produce. A preset without a color keeps the object's color.
const PRESETS: [string, Partial<Item>][] = [
  ["paint", { metalness: 0.55, roughness: 0.32, clearcoat: 1 }],
  ["glass", { metalness: 0.2, roughness: 0.02, clearcoat: 1 }],
  ["carbon", { color: "#2a2d31", metalness: 0.35, roughness: 0.42, clearcoat: 0.8 }],
  ["rubber", { color: "#0e0f11", metalness: 0, roughness: 0.82, clearcoat: 0 }],
  ["chrome", { color: "#eef1f5", metalness: 1, roughness: 0.08, clearcoat: 0 }],
  ["metal", { metalness: 1, roughness: 0.3, clearcoat: 0 }],
  ["plastic", { metalness: 0, roughness: 0.4, clearcoat: 0 }],
];
const FIELDS = [["metalness", 0, 1], ["roughness", 0.65, 1], ["clearcoat", 0, 1], ["opacity", 1, 1], ["glow", 0, 4]] as const;
const title = (s: string) => s[0].toUpperCase() + s.slice(1);

type Props = { item: Item; preview: (p: Partial<Item> | null) => void; patch: (p: Partial<Item>) => void };

export function Materials({ item, preview, patch }: Props) {
  const [draft, setDraft] = useState<Partial<Item>>({});
  const color = useRef<HTMLInputElement>(null);
  const commit = useRef(patch);
  commit.current = patch;
  useEffect(() => { setDraft({}); preview(null); return () => preview(null); }, [item]); // eslint-disable-line react-hooks/exhaustive-deps
  // The native "change" event fires once, when the color picker closes.
  useEffect(() => {
    const el = color.current!;
    const done = () => commit.current({ color: el.value });
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  const live = (p: Partial<Item>) => { setDraft(p); preview(p); };
  return <div className="material">
    <div className="presets">{PRESETS.map(([mat, p]) => <button key={mat} aria-pressed={item.mat === mat}
      onClick={() => patch({ opacity: undefined, glow: undefined, ...p, mat })}>
      <i style={{ background: `radial-gradient(circle at 35% 30%, #fff ${(1 - p.roughness!) * 14}%, ${p.color ?? item.color} 45%, #08090b)`, opacity: mat === "glass" ? 0.7 : 1 }} />{title(mat)}
    </button>)}</div>
    <label>Color<input ref={color} type="color" value={draft.color ?? item.color} onChange={e => live({ color: e.target.value })} /></label>
    {FIELDS.map(([k, initial, max]) => {
      const value = draft[k] ?? item[k] ?? initial;
      const keep = () => { if (draft[k] !== undefined && draft[k] !== (item[k] ?? initial)) patch({ [k]: draft[k] }); };
      return <label key={k}>{title(k)}
        <input type="range" min={0} max={max} step={0.01} value={value} onChange={e => live({ [k]: Number(e.target.value) })} onPointerUp={keep} onPointerCancel={keep} onKeyUp={keep} onBlur={keep} />
        <button aria-label={`Reset ${k}`} disabled={item[k] === undefined} onClick={() => patch({ [k]: undefined })}>{Math.round(value * 100) / 100} ↺</button></label>;
    })}
  </div>;
}
