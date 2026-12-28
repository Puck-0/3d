import { useCallback, useEffect, useState } from "react";
import { api, fileUrl } from "../api";
import { DEFAULT_SETTINGS, type GenSettings, type Health, type Project, type Task } from "../types";
import UploadPanel from "./UploadPanel";
import SettingsPanel from "./SettingsPanel";
import Viewport, { Msg } from "./Viewport";

const ACTIVE = ["pending", "running"];
const TABS = ["Photos", "Settings", "Viewer"] as const; // the order of the steps
const STEP = { Photos: "1. Photos", Settings: "2. Settings", Viewer: "3. Result" };
const COLUMN = { Photos: "lg:order-1 lg:border-r", Viewer: "lg:order-2", Settings: "lg:order-3 lg:border-l" };

export default function Studio({ projectId, onProject }: { projectId: string | null; onProject: (id: string) => void }) {
  const [project, setProject] = useState<Project | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [settings, setSettings] = useState<GenSettings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Photos");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");

  const load = useCallback((p: Project) => { setProject(p); }, []);

  useEffect(() => { api.health().then(setHealth).catch(() => setHealth({ provider: null, simulation: false, ready: false, message: "Cannot reach the backend. Enter its HTTPS address in Settings -> Backend address.", limits: { max_images: 4, max_upload_mb: 20 } })); }, []);
  useEffect(() => {
    (async () => {
      try {
        const p = projectId ? await api.getProject(projectId).catch(() => null) : null;
        const use = p ?? (await api.createProject("Untitled project"));
        if (!p) onProject(use.id);
        setProject(use); setSettings(use.settings); setName(use.name);
      } catch { /* health banner explains backend problems */ }
    })();
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = project?.tasks.find(t => ACTIVE.includes(t.status)) ?? null;
  useEffect(() => {
    if (!project || !active) return;
    const t = setInterval(() => api.getProject(project.id).then(load).catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [project?.id, active?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <Msg>{health && !health.ready && health.message ? health.message : "Loading…"}</Msg>;

  const latest: Task | undefined = project.tasks[project.tasks.length - 1];
  const done = [...project.tasks].reverse().find(t => t.status === "succeeded" && t.models.glb) ?? null;
  const glb = done ? fileUrl(project.id, done.models.glb) : null;

  async function generate() {
    setError(null); setBusy(true);
    try {
      try { load(await api.generate(project!.id, settings)); }
      catch (e) {
        const m = (e as Error).message;
        if (m.startsWith("These images and settings") && window.confirm("This exact set of photos and settings was already generated.\n\nGenerate again and spend credits?")) load(await api.generate(project!.id, settings, true));
        else throw e;
      }
      setTab("Viewer");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const overlay = active ? (
    <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 mx-auto max-w-sm rounded-lg border border-line bg-panel p-4" role="status">
      <div className="mb-1.5 flex justify-between text-sm"><span>{active.status === "pending" ? "Queued at provider" : "Generating"}{active.simulated && " (simulation)"}</span><span>{active.progress}%</span></div>
      <div className="h-2 rounded bg-raised"><div className="h-2 rounded bg-accent transition-[width]" style={{ width: `${active.progress}%` }} /></div>
    </div>
  ) : latest?.status === "simulated" ? (
    <Msg tone="warn">Simulation finished. No 3D model was produced. Add a Meshy API key to generate a real model.</Msg>
  ) : latest && ["failed", "canceled"].includes(latest.status) && !glb ? (
    <Msg tone="bad">{latest.error}</Msg>
  ) : !glb ? (
    <Msg>{project.images.length ? "Choose settings and generate to see your model here." : "Add product photos to begin."}</Msg>
  ) : null;

  const panels = {
    Photos: <UploadPanel project={project} health={health} locked={!!active} onProject={load} />,
    Viewer: <Viewport glbUrl={glb} overlay={overlay} />,
    Settings: <SettingsPanel project={project} settings={settings} onSettings={setSettings} health={health} busy={busy || !!active} error={error} onGenerate={generate} done={done} />,
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <input type="text" aria-label="Project name" title="Project name" className="min-w-0 max-w-xs flex-1" value={name} onChange={e => setName(e.target.value)}
          onBlur={() => name.trim() && name !== project.name && api.renameProject(project.id, name.trim()).then(load)} />
        {health?.simulation && <span className="shrink-0 rounded bg-raised px-2 py-1 text-xs text-warn" title="The server is in simulation mode: no real models are made">Simulation: no models</span>}
      </div>
      {/* Mobile: one panel at a time. Desktop: three-column workspace. */}
      <div className="flex border-b border-line lg:hidden" role="tablist">
        {TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
          className={`min-h-[44px] flex-1 border-b-2 text-sm ${tab === t ? "border-accent text-ink" : "border-transparent text-muted"}`}>{STEP[t]}</button>)}
      </div>
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[320px_1fr_320px]">
        {TABS.map(t => (
          <section key={t} aria-label={t} className={`relative h-full min-h-0 ${t === tab ? "block" : "hidden"} lg:block ${COLUMN[t]} border-line bg-panel ${t === "Viewer" ? "!bg-base" : ""}`}>
            {t === "Photos" ? <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">{panels[t]}</div>
              {project.images.length > 0 && <button className="btn btn-primary m-3 lg:hidden" onClick={() => setTab("Settings")}>Continue to settings</button>}
            </div> : panels[t]}
          </section>
        ))}
      </div>
    </div>
  );
}
