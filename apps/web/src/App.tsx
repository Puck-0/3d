import { useEffect, useState } from "react";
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


// TEMPORARY diagnostic: shows whether touches reach the WebView and which element is under the finger.
function DebugOverlay() {
  const [pd, setPd] = useState(0);
  const [ts, setTs] = useState(0);
  const [cl, setCl] = useState(0);
  const [pos, setPos] = useState({ x: -50, y: -50 });
  const [el, setEl] = useState("-");
  useEffect(() => {
    const where = (clientX: number, clientY: number) => {
      const x = Math.round(clientX), y = Math.round(clientY);
      setPos({ x, y });
      const t = document.elementFromPoint(x, y);
      setEl(t ? `${t.tagName}${t.id ? "#" + t.id : ""} ${String(t.getAttribute("class") || "").slice(0, 28)}` : "none");
    };
    const onPointer = (e: PointerEvent) => { setPd(n => n + 1); where(e.clientX, e.clientY); };
    const onTouch = (e: TouchEvent) => { setTs(n => n + 1); const t = e.touches[0]; if (t) where(t.clientX, t.clientY); };
    const onClick = (e: MouseEvent) => { setCl(n => n + 1); where(e.clientX, e.clientY); };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("touchstart", onTouch, { capture: true, passive: true });
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("touchstart", onTouch, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  const chrome = (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [])[1] || "?";
  return (
    <>
      <div style={{ position: "fixed", left: 0, right: 0, top: 90, zIndex: 99999, pointerEvents: "none", background: "rgba(0,0,0,.85)", color: "#7CFC9A", font: "10px monospace", padding: 4 }}>
        WebView {chrome} | win {window.innerWidth}x{window.innerHeight} dpr {window.devicePixelRatio}<br />
        pointerdown {pd} | touchstart {ts} | click {cl}<br />
        last {pos.x},{pos.y} | under finger: {el}
      </div>
      <div style={{ position: "fixed", left: pos.x - 8, top: pos.y - 8, width: 16, height: 16, borderRadius: 8, background: "red", zIndex: 99999, pointerEvents: "none" }} />
    </>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("studio");
  const [projectId, setProjectId] = useState<string | null>(() => localStorage.getItem("studio.project"));
  const open = (id: string | null) => {
    setProjectId(id);
    if (id) localStorage.setItem("studio.project", id); else localStorage.removeItem("studio.project");
    setPage("studio");
  };
  return (
    <div className="flex h-full flex-col" style={{ paddingTop: "max(env(safe-area-inset-top), 12px)" }}>
      <header className="flex items-center gap-4 border-b border-line bg-panel px-3 py-2">
        <div className="flex items-center gap-2 font-semibold"><Boxes size={18} className="text-accent" />3D Studio</div>
        <nav className="hidden gap-1 sm:flex" aria-label="Main">
          {NAV.map(n => (
            <button key={n.id} onClick={() => setPage(n.id)} aria-current={page === n.id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${page === n.id ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}>
              <n.icon size={15} /><span>{n.label}</span>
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
      <DebugOverlay />
    </div>
  );
            }
