import { useEffect, useState } from "react";
import { ArrowLeft, Boxes, FolderOpen, History, Settings as Cog, Layers } from "lucide-react";
import Studio from "./components/Studio";
import { HistoryPage, ProjectsPage, SettingsPage } from "./components/Pages";
import { onShared } from "./lib/shared";

type Page = "studio" | "projects" | "history" | "settings";
const NAV: { id: Page; label: string; icon: typeof Boxes }[] = [
  { id: "studio", label: "Studio", icon: Layers },
  { id: "projects", label: "My Projects", icon: FolderOpen },
  { id: "history", label: "Generation History", icon: History },
  { id: "settings", label: "Settings", icon: Cog },
];


export default function App({ onBack }: { onBack: () => void }) {
  const [page, setPage] = useState<Page>("studio");
  const [projectId, setProjectId] = useState<string | null>(() => localStorage.getItem("studio.project"));
  useEffect(() => onShared(() => setPage("studio")), []);   // a shared photo opens the Studio
  const open = (id: string | null) => {
    setProjectId(id);
    if (id) localStorage.setItem("studio.project", id); else localStorage.removeItem("studio.project");
    setPage("studio");
  };
  return (
    <div className="photos flex h-full flex-col" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <header className="flex items-center gap-3 border-b border-line bg-panel px-2 py-1">
        <button className="btn" title="Back to the 3D editor" aria-label="Back to editor" onClick={onBack}><ArrowLeft size={18} />Editor</button>
        <div className="flex items-center gap-2 font-semibold"><Boxes size={18} className="text-accent" />From Photos</div>
        <nav className="hidden gap-1 sm:flex" aria-label="Main">
          {NAV.map(n => (
            <button key={n.id} onClick={() => setPage(n.id)} aria-current={page === n.id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${page === n.id ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}>
              <n.icon size={15} /><span>{n.label}</span>
            </button>
          ))}
        </nav>
      </header>
      <main className="relative min-h-0 flex-1">
        {page === "studio" && <Studio projectId={projectId} onProject={id => { setProjectId(id); localStorage.setItem("studio.project", id); }} />}
        {page === "projects" && <ProjectsPage current={projectId} onOpen={open} onDeleted={id => id === projectId && open(null)} />}
        {page === "history" && <HistoryPage onOpen={open} />}
        {page === "settings" && <SettingsPage />}
      </main>
      {/* Phone: navigation at the bottom, away from the camera cutout and the status bar. */}
      <nav className="grid grid-cols-4 border-t border-line bg-panel sm:hidden" aria-label="Main (mobile)"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 6px)" }}>
        {NAV.map(n => (
          <button key={n.id} onClick={() => setPage(n.id)} aria-current={page === n.id ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${page === n.id ? "text-accent" : "text-muted"}`}>
            <n.icon size={20} /><span>{n.id === "history" ? "History" : n.id === "projects" ? "Projects" : n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
