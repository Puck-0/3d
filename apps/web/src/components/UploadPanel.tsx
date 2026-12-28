import { useEffect, useRef, useState } from "react";
import { ImagePlus, X, AlertTriangle } from "lucide-react";
import { api, fileUrl } from "../api";
import { onShared, takeShared } from "../lib/shared";
import { VIEWS, type Health, type Project, type View } from "../types";

interface Props { project: Project; health: Health | null; locked: boolean; onProject: (p: Project) => void }

export default function UploadPanel({ project, health, locked, onProject }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [uploads, setUploads] = useState<{ name: string; pct: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const max = health?.limits.max_images ?? 4;

  async function add(files: FileList | File[]) {
    setError(null);
    let room = max - project.images.length;
    for (const f of Array.from(files)) {
      if (room <= 0) { setError(`A project holds at most ${max} images.`); break; }
      room--;
      const entry = { name: f.name, pct: 0 };
      setUploads(u => [...u, entry]);
      try {
        await api.uploadImage(project.id, f, project.images.length === 0 && room === max - 1 ? "front" : "other",
          pct => setUploads(u => u.map(x => (x === entry ? { ...x, pct } : x))));
        onProject(await api.getProject(project.id));
      } catch (e) { setError(`${f.name}: ${(e as Error).message}`); }
      setUploads(u => u.filter(x => x !== entry));
    }
  }

  // Photos shared from the gallery: take them now (cold start) and whenever new ones arrive.
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const run = () => { takeShared().then(fs => { if (fs.length) addRef.current(fs); }).catch(() => {}); };
    run();
    return onShared(run);
  }, []);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div>
        <div className="label">Photos ({project.images.length}/{max})</div>
        <div
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); if (!locked) add(e.dataTransfer.files); }}
          className={`flex flex-col items-center gap-2 rounded-lg border border-dashed p-5 text-center ${drag ? "border-accent bg-raised" : "border-line"}`}>
          <ImagePlus className="text-muted" />
          <p className="text-sm">Drop product photos here</p>
          <p className="text-xs text-muted">JPG, PNG or WEBP, up to {health?.limits.max_upload_mb ?? 20} MB each. Use several angles of the same object.</p>
          <button className="btn mt-1" disabled={locked || project.images.length >= max} onClick={() => input.current?.click()}>Choose files</button>
          <input ref={input} type="file" multiple hidden accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={e => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
        </div>
        {error && <p role="alert" className="mt-2 text-xs text-bad">{error}</p>}
        {uploads.map((u, i) => (
          <div key={i} className="mt-2 text-xs text-muted">
            <div className="flex justify-between"><span className="truncate">{u.name}</span><span>{u.pct}%</span></div>
            <div className="mt-1 h-1 rounded bg-raised"><div className="h-1 rounded bg-accent" style={{ width: `${u.pct}%` }} /></div>
          </div>
        ))}
      </div>

      {project.images.map(img => (
        <div key={img.id} className="rounded-lg border border-line bg-panel p-2.5">
          <div className="flex gap-3">
            <img src={fileUrl(project.id, `images/${img.stored}`)} alt={img.filename} className="h-16 w-16 rounded object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="truncate text-sm">{img.filename}</span>
                <button aria-label={`Remove ${img.filename}`} disabled={locked} className="text-muted hover:text-bad disabled:opacity-40"
                  onClick={async () => onProject(await api.deleteImage(project.id, img.id))}><X size={15} /></button>
              </div>
              <div className="mt-0.5 text-xs text-muted">{img.width} × {img.height}</div>
              <select aria-label="View angle" className="mt-1.5 w-full" value={img.view} disabled={locked}
                onChange={async e => onProject(await api.setView(project.id, img.id, e.target.value as View))}>
                {VIEWS.map(v => <option key={v.value} value={v.value}>{v.label} view</option>)}
              </select>
            </div>
          </div>
          <div className="mt-2 flex gap-1">
            {img.analysis.dominant_colors?.map(c => (
              <span key={c.hex} title={`${c.hex} · ${Math.round(c.share * 100)}%`} className="h-3 rounded-sm border border-line"
                style={{ background: c.hex, flexGrow: c.share * 10 + 1 }} />
            ))}
          </div>
          {img.analysis.warnings?.map(w => (
            <p key={w} className="mt-1.5 flex gap-1.5 text-xs text-warn"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{w}</p>
          ))}
        </div>
      ))}

      {project.images.length > 0 && (
        <p className="text-xs text-muted">
          These are basic local checks (size, color, sharpness). Object, material, and shape recognition will come with AI analysis.
          Surfaces not visible in your photos are inferred by the AI, not observed.
          {project.images.length === 1 && " One photo gives the AI the most to guess. Add back and side views for better results."}
        </p>
      )}
    </div>
  );
}
