// Numeric field: type a value, or drag its label sideways. One drag is one undo step.
import { useRef, type ComponentType } from "react";

type Props = { label: string; value: number; step: number; min?: number; className?: string; onSet: (n: number) => void; onLive?: (n: number | null) => void;
  Num: ComponentType<{ value: number; onSet: (n: number) => void }> };

export function Scrub({ label, value, step, min = -Infinity, className, onSet, onLive, Num }: Props) {
  const drag = useRef<{ x: number; next: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const show = (n: number) => { const input = box.current?.querySelector("input"); if (input) input.value = String(n); };
  const end = (commit: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    onLive?.(null);
    if (commit && d.next !== value) onSet(d.next); else show(Math.round(value * 1000) / 1000);
  };
  return <div ref={box} className={`scrub ${className ?? ""}`}>
    <span title="Drag to adjust"
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, next: value }; }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d) return;
        const n = Math.max(min, Math.round((value + Math.round((e.clientX - d.x) / 6) * step) * 1000) / 1000);
        if (n !== d.next) { d.next = n; show(n); onLive?.(n); }
      }}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}>↔ {label}</span>
    <Num value={value} onSet={n => onSet(Math.max(min, n))} />
  </div>;
}
