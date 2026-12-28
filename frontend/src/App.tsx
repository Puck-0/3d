import { useState } from "react";
import { Boxes, FolderOpen, History, Settings as Cog, Layers } from "lucide-react";
import Studio from "./components/Studio";
import { HistoryPage, ProjectsPage, SettingsPage } from "./components/Pages";

type Page = "studio" | "projects" | "history" | "settings";
const NAV: { id: Page; label: string; icon: typeof Boxes }[] = [
  { id: "studio", label: "Studio", icon: Layers },
  { id: "projects", label: "My Projects", icon: FolderOpen },
  { id: "history", label: "Generation History", icon: History },
  { id: "settings", label: "Settings", icon: Cog },
];

export default function App() {
  const [page, setPage] = useState<Page>("studio");
  const [projectId, setProjectId] = useState<string | null>(() => localStorage.getItem("studio.project"));
  const open = (id: string | null) => {
    setProjectId(id);
    if (id) localStorage.setItem("studio.project", id); else localStorage.removeItem("studio.project");
    setPage("studio");
  };
  return (
    <div className="flex h-full flex-col" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <header className="flex items-center gap-4 border-b border-line bg-panel px-3 py-2">
        <div className="flex items-center gap-2 font-semibold"><Boxes size={18} className="text-accent" />3D Studio</div>
        <nav className="flex gap-1 overflow-x-auto" aria-label="Main">
          {NAV.map(n => (
            <button key={n.id} onClick={() => setPage(n.id)} aria-current={page === n.id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${page === n.id ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}>
              <n.icon size={15} /><span className={page === n.id ? "" : "hidden sm:inline"}>{n.label}</span>
            </button>
          ))}
        </nav>
      </header>
      <main className="min-h-0 flex-1">
        {page === "studio" && <Studio projectId={projectId} onProject={id => { setProjectId(id); localStorage.setItem("studio.project", id); }} />}
        {page === "projects" && <ProjectsPage current={projectId} onOpen={open} onDeleted={id => id === projectId && open(null)} />}
        {page === "history" && <HistoryPage onOpen={open} />}
        {page === "settings" && <SettingsPage />}
      </main>
    </div>
  );
}
