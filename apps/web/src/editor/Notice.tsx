// One message style for errors, successes and reports.
import { useEffect, useRef } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

export type Tone = "error" | "success" | "info";
export type Note = { text: string; tone: Tone };
const ICONS = { error: CircleAlert, success: CircleCheck, info: Info };

export function Notice({ text, tone, onClose }: Note & { onClose?: () => void }) {
  const Icon = ICONS[tone];
  const close = useRef(onClose);
  close.current = onClose;
  // Only successes leave by themselves; errors and reports stay until they are read and closed.
  useEffect(() => {
    if (tone !== "success" || !close.current) return;
    const t = setTimeout(() => close.current?.(), 4000);
    return () => clearTimeout(t);
  }, [text, tone]);
  return <div className={`notice ${tone}`} role={tone === "error" ? "alert" : "status"}>
    <Icon size={18} aria-hidden="true" />
    <span>{text}</span>
    {onClose && <button aria-label="Dismiss message" title="Dismiss" onClick={onClose}><X size={16} /></button>}
  </div>;
}
