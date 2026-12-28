import { useEffect, useRef, useState } from "react";
import { INNER, OUTER, sectorAt } from "./radial";

export type Action = { label: string; run: () => void; danger?: boolean };
const at = (a: number, r: number) => [Math.sin(a) * r, -Math.cos(a) * r];
const DEEP = 90; // destructive actions need a longer slide

export default function Radial({ x, y, actions, onClose }: { x: number; y: number; actions: Action[]; onClose: () => void }) {
  const [hot, setHot] = useState(-1);
  const left = useRef(false);
  const n = actions.length;
  useEffect(() => {
    const cancel = () => { left.current = true; setHot(-1); };
    const pick = (e: PointerEvent) => {
      const dx = e.clientX - x, dy = e.clientY - y, i = sectorAt(dx, dy, n);
      return i >= 0 && actions[i].danger && Math.hypot(dx, dy) < DEEP ? -1 : i;
    };
    const move = (e: PointerEvent) => {
      const i = pick(e);
      if (Math.hypot(e.clientX - x, e.clientY - y) >= INNER) left.current = true;
      setHot(old => { if (old !== i && i >= 0) navigator.vibrate?.(8); return i; });
    };
    const up = (e: PointerEvent) => {
      const i = pick(e);
      if (i >= 0) { onClose(); actions[i].run(); }
      else if (left.current) onClose();
      else left.current = true; // released without sliding: stay open for tapping
    };
    addEventListener("pointermove", move); addEventListener("pointerdown", move);
    addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerdown", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); };
  });
  return <div className="radial">
    <svg style={{ left: x - OUTER - 4, top: y - OUTER - 4 }} width={2 * OUTER + 8} height={2 * OUTER + 8} viewBox={`${-OUTER - 4} ${-OUTER - 4} ${2 * OUTER + 8} ${2 * OUTER + 8}`} role="menu">
      {actions.map((a, i) => {
        const from = ((i - 0.5) / n) * 2 * Math.PI, to = ((i + 0.5) / n) * 2 * Math.PI;
        const [x1, y1] = at(from, OUTER), [x2, y2] = at(to, OUTER), [x3, y3] = at(to, INNER), [x4, y4] = at(from, INNER);
        const [tx, ty] = at((i / n) * 2 * Math.PI, (OUTER + INNER) / 2 + 4);
        return <g key={a.label} role="menuitem" className={`${hot === i ? "hot" : ""} ${a.danger ? "danger" : ""}`}>
          <path d={`M${x1} ${y1}A${OUTER} ${OUTER} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${INNER} ${INNER} 0 0 0 ${x4} ${y4}Z`} />
          <text x={tx} y={ty + 4}>{a.label}</text>
        </g>;
      })}
      <text y="4">{hot < 0 ? "Cancel" : ""}</text>
    </svg>
  </div>;
}
