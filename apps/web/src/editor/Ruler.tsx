import { useRef, useState } from "react";

type Props = { label: string; value: number; step: number; snap?: number | null; min?: number; max?: number;
  onPreview: (n: number) => void; onCommit: (n: number) => void; onCancel: () => void };
const clean = (n: number) => Math.round(n * 1000) / 1000;

// Drag sideways to change. Moving the finger away vertically is 10x finer. Tap the number to type.
export default function Ruler({ label, value, step, snap, min = -Infinity, max = Infinity, onPreview, onCommit, onCancel }: Props) {
  const drag = useRef<{ id: number; x: number; y: number; raw: number; last: number; from: number; moved: boolean } | null>(null);
  const [fine, setFine] = useState(false);
  const [typing, setTyping] = useState(false);
  const limit = (n: number) => clean(Math.min(max, Math.max(min, n)));
  const end = (keep: boolean) => {
    const d = drag.current; drag.current = null; setFine(false);
    if (!d) return;
    if (keep && d.moved && d.last !== d.from) onCommit(d.last); else onCancel();
  };
  return <div className="ruler">
    <div className="readout">
      <span>{label}{fine ? ", fine" : ""}</span>
      {typing
        ? <input autoFocus inputMode="text" defaultValue={clean(value)} aria-label={label}
            onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={e => { const t = e.target.value.trim(), n = Number(t); setTyping(false); if (t && Number.isFinite(n) && limit(n) !== clean(value)) onCommit(limit(n)); }} />
        : <button className="value" onClick={() => setTyping(true)}>{clean(value)}</button>}
    </div>
    <div className="scale" role="slider" aria-label={label} aria-valuenow={clean(value)} tabIndex={0}
      style={{ backgroundPositionX: `calc(50% + ${(value / step) * 8}px)` }}
      onKeyDown={e => { const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (k) onCommit(limit(value + k * (snap || step))); }}
      onPointerDown={e => {
        if (drag.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, raw: value, last: value, from: value, moved: false };
      }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x, slow = Math.abs(e.clientY - d.y) > 48;
        if (!d.moved && Math.abs(dx) < 4) return;
        d.moved = true; d.x = e.clientX; setFine(slow);
        d.raw = Math.min(max, Math.max(min, d.raw + (dx / 8) * step * (slow ? 0.1 : 1)));
        const next = limit(snap && !slow ? Math.round(d.raw / snap) * snap : Math.round(d.raw / (step / 10)) * (step / 10));
        if (next !== d.last) { d.last = next; if (snap && !slow) navigator.vibrate?.(5); onPreview(next); }
      }}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)} />
  </div>;
}
