import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api, fileUrl, getBase, setBase } from "../api";
import { BUILD } from "../lib/version";
import { Notice } from "../editor/Notice";
import type { Health, Project } from "../types";

const fmt = (t: number) => new Date(t * 1000).toLocaleString();

function useProjects() {
  const [items, setItems] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = () => api.listProjects().then(setItems).catch(e => setError((e as Error).message));
  useEffect(() => { reload(); }, []);
  return { items, error, reload };
}

export function ProjectsPage({ current, onOpen, onDeleted }: { current: string | null; onOpen: (id: string) => void; onDeleted: (id: string) => void }) {
  const { items, error, reload } = useProjects();
  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto p-4">
      <h1 className="mb-3 text-lg font-semibold">My Projects</h1>
      <button className="btn mb-4" onClick={async () => onOpen((await api.createProject("Untitled project")).id)}>New project</button>
      {error && <div className="mb-3"><Notice text={error} tone="error" /></div>}
      {items?.length === 0 && <p className="text-sm text-muted">No projects yet. Create one, then add product photos.</p>}
      <ul className="flex flex-col gap-2">
        {items?.map(p => {
          const done = [...p.tasks].reverse().find(t => t.thumbnail);
          return (
            <li key={p.id} className="flex items-center gap-3 rounded-lg border border-line bg-panel p-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded bg-raised">
                {done?.thumbnail ? <img src={fileUrl(p.id, done.thumbnail)} alt="" className="h-full w-full object-cover" />
                  : p.images[0] && <img src={fileUrl(p.id, `images/${p.images[0].stored}`)} alt="" className="h-full w-full object-cover" />}
              </div>
              <button className="min-w-0 flex-1 text-left" onClick={() => onOpen(p.id)}>
                <div className="truncate text-sm font-medium">{p.name}{p.id === current && <span className="ml-2 text-xs text-accent">open</span>}</div>
                <div className="text-xs text-muted">{fmt(p.created_at)} · {p.images.length} photos · {p.tasks.length} generations</div>
              </button>
              <button className="grid h-11 w-11 shrink-0 place-items-center text-muted hover:text-bad" title="Delete project" aria-label={`Delete ${p.name}`}
                onClick={async () => { if (window.confirm(`Delete "${p.name}" and all its files?`)) { await api.deleteProject(p.id); onDeleted(p.id); reload(); } }}><Trash2 size={16} /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function HistoryPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { items, error } = useProjects();
  const rows = (items ?? []).flatMap(p => p.tasks.map(t => ({ p, t }))).sort((a, b) => b.t.created_at - a.t.created_at);
  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto p-4">
      <h1 className="mb-3 text-lg font-semibold">Generation History</h1>
      {error && <div className="mb-3"><Notice text={error} tone="error" /></div>}
      {items && rows.length === 0 && <p className="text-sm text-muted">No generations yet.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map(({ p, t }) => (
          <li key={t.id}>
            <button onClick={() => onOpen(p.id)} className="w-full rounded-lg border border-line bg-panel p-3 text-left">
              <div className="flex justify-between text-sm"><span className="truncate">{p.name}</span>
                <span className={t.status === "succeeded" ? "text-good" : t.status === "failed" ? "text-bad" : "text-warn"}>{t.status}</span></div>
              <div className="mt-0.5 text-xs text-muted">{fmt(t.created_at)} · {t.provider} · {t.settings.quality_profile} · PBR {t.settings.enable_pbr ? "on" : "off"} · {t.settings.texture_resolution} textures{t.consumed_credits != null && ` · ${t.consumed_credits} credits`}</div>
              {t.error && <div className="mt-1 text-xs text-bad">{t.error}</div>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SettingsPage() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => { api.health().then(setH).catch(() => setH(null)); }, []);
  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto p-4">
      <h1 className="mb-3 text-lg font-semibold">Settings</h1>
      <div className="rounded-lg border border-line bg-panel p-4 text-sm">
        <div className="label">Generation provider</div>
        {h ? <>
          <p>{h.provider ? `${h.provider}${h.simulation ? " (simulation, produces no models)" : ""}` : "Not configured"}</p>
          {h.message && <p className="mt-1 text-warn">{h.message}</p>}
          <p className="mt-3 text-xs text-muted">Limits: {h.limits.max_images} images per project, {h.limits.max_upload_mb} MB each.</p>
        </> : <Notice text="Cannot reach the backend." tone="error" />}
        <div className="label mt-4">Backend address</div>
        <input type="text" className="w-full" placeholder="http://192.168.1.10:8000" defaultValue={getBase()}
          onBlur={e => { setBase(e.target.value); location.reload(); }} />
        <p className="mt-1 text-xs text-muted">Needed when this app is not served by the backend (for example an APK). Leave empty when using the dev server.</p>
        <p className="mt-4 text-xs text-muted">Build: {BUILD}</p>
        <p className="mt-1 text-xs text-muted">API keys live only in backend/.env and are never sent to the browser.</p>
      </div>
    </div>
  );
}
