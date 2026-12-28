// Radial menu: slide to a sector and release, or lift in the middle and tap.
import { useEffect, useRef, useState } from "react";

export type Choice = { label: string; run: () => void; keep?: boolean };
const RADIUS = 96;

export function Radial({ x, y, choices, onClose }: { x: number; y: number; choices: Choice[]; onClose: () => void }) {
  const [hover, setHover] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const cx = Math.min(Math.max(x, RADIUS + 40), innerWidth - RADIUS - 40);
  const cy = Math.min(Math.max(y, RADIUS + 26), innerHeight - RADIUS - 26);
  const at = (px: number, py: number) => {
    const d = Math.hypot(px - cx, py - cy);
    if (d < 40) return -1;
    if (d > RADIUS + 60) return -2;
    const turn = (Math.atan2(py - cy, px - cx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    return Math.round(turn / (Math.PI * 2) * choices.length) % choices.length;
  };
  const choose = (i: number) => { if (i === -1) return; const c = choices[i]; c?.run(); if (!c?.keep) onClose(); };
  const live = useRef({ at, choose });
  live.current = { at, choose };
  useEffect(() => {
    const move = (e: PointerEvent) => setHover(live.current.at(e.clientX, e.clientY));
    const up = (e: PointerEvent) => live.current.choose(live.current.at(e.clientX, e.clientY));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    box.current?.focus();
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
  }, []);
  return <div ref={box} className="radial" role="menu" tabIndex={-1} onKeyDown={e => e.key === "Escape" && onClose()}>
    {choices.map((c, i) => {
      const a = i / choices.length * Math.PI * 2 - Math.PI / 2;
      // Keyboard activation arrives as a click with detail 0; pointers are handled on release above.
      return <button key={c.label} role="menuitem" data-hover={hover === i} style={{ left: cx + Math.cos(a) * RADIUS, top: cy + Math.sin(a) * RADIUS }}
        onClick={e => { if (e.detail === 0) choose(i); }}>{c.label}</button>;
    })}
  </div>;
}
