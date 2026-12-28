import { Download, Sparkles } from "lucide-react";
import { fileUrl } from "../api";
import { Notice } from "../editor/Notice";
import type { GenSettings, Health, Project, Task } from "../types";

const PROFILES = [
  { v: "high", l: "High detail", d: "Keeps the mesh as generated." },
  { v: "balanced", l: "Balanced", d: "Remeshes to about 30,000 faces." },
  { v: "realtime", l: "Real-time / XR", d: "Remeshes to about 10,000 faces." },
] as const;
const FORMATS = ["glb", "obj", "fbx", "usdz"] as const;

interface Props {
  project: Project; settings: GenSettings; onSettings: (s: GenSettings) => void; health: Health | null;
  busy: boolean; error: string | null; onGenerate: () => void; done: Task | null;
}

export default function SettingsPanel({ project, settings: s, onSettings, health, busy, error, onGenerate, done }: Props) {
  const set = (p: Partial<GenSettings>) => onSettings({ ...s, ...p });
  const seg = <T extends string>(val: T, opts: readonly T[], on: (v: T) => void) => (
    <div className="seg">{opts.map(o => <button key={o} aria-pressed={val === o} onClick={() => on(o)}>{o}</button>)}</div>
  );
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4">
      <div>
        <div className="label">Provider</div>
        <p className="text-sm">Meshy {health?.simulation && <span className="ml-1 rounded bg-raised px-1.5 py-0.5 text-xs text-warn">simulation</span>}</p>
      </div>
      <div>
        <div className="label">Quality profile</div>
        <div className="flex flex-col gap-1.5">
          {PROFILES.map(p => (
            <button key={p.v} aria-pressed={s.quality_profile === p.v} onClick={() => set({ quality_profile: p.v })}
              className={`rounded-md border px-3 py-2 text-left ${s.quality_profile === p.v ? "border-accent bg-raised" : "border-line"}`}>
              <div className="text-sm">{p.l}</div><div className="text-xs text-muted">{p.d}</div>
            </button>
          ))}
        </div>
      </div>
      <div><div className="label">Geometry detail</div>{seg(s.geometry_resolution, ["standard", "2k"] as const, v => set({ geometry_resolution: v }))}</div>
      <div><div className="label">Texture size</div>{seg(s.texture_resolution, ["2k", "4k", "8k"] as const, v => set({ texture_resolution: v }))}</div>
      <label className="flex items-center justify-between text-sm">
        PBR maps (normal, roughness, metallic)
        <input type="checkbox" checked={s.enable_pbr} onChange={e => set({ enable_pbr: e.target.checked })} className="h-5 w-5 shrink-0 accent-accent" />
      </label>
      <div>
        <div className="label">Formats to generate</div>
        <div className="flex flex-wrap gap-3 text-sm">
          {FORMATS.map(f => (
            <label key={f} className="flex min-h-[44px] items-center gap-1.5">
              <input type="checkbox" className="h-5 w-5 accent-accent" disabled={f === "glb"} checked={s.target_formats.includes(f)}
                onChange={e => set({ target_formats: FORMATS.filter(x => x === "glb" || (x === f ? e.target.checked : s.target_formats.includes(x))) })} />{f.toUpperCase()}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">GLB is always generated. Other formats come directly from Meshy; separate conversion arrives in a later phase.</p>
      </div>

      {/* Stays in view while the options above scroll. */}
      <div className="sticky -bottom-4 z-10 order-last -mx-4 -mb-4 mt-auto border-t border-line bg-panel p-4">
        {error && <div className="mb-2"><Notice text={error} tone="error" /></div>}
        <button className="btn btn-primary w-full" disabled={busy || project.images.length === 0 || !health?.ready} onClick={onGenerate}>
          <Sparkles size={16} />{busy ? "Generating…" : "Generate 3D model"}
        </button>
        <p className="mt-2 text-xs text-muted">Generating spends Meshy credits. The amount is shown after Meshy accepts the task; previewing and downloading are free.</p>
        {health && !health.ready && <p className="mt-2 text-xs text-warn">{health.message}</p>}
      </div>

      {done && (
        <div>
          <div className="label">Downloads{done.consumed_credits != null && ` · ${done.consumed_credits} credits used`}</div>
          <div className="flex flex-col gap-1.5">
            {Object.entries(done.models).map(([fmt, path]) => (
              <a key={fmt} className="btn justify-between" href={fileUrl(project.id, path)} download><span>{fmt.toUpperCase()}</span><Download size={15} /></a>
            ))}
            {done.textures.flatMap((t, i) => Object.entries(t).map(([k, path]) => (
              <a key={`${i}${k}`} className="btn justify-between text-muted" href={fileUrl(project.id, path)} download><span>Texture · {k.replace("_", " ")}</span><Download size={15} /></a>
            )))}
          </div>
        </div>
      )}
    </div>
  );
}
