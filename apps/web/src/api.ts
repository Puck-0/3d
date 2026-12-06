import type { GenSettings, Health, ImageInfo, Project, View } from "./types";

// Backend address: set it in Settings (saved on this device), or via VITE_API_URL, or same-origin.
export const getBase = () => (localStorage.getItem("studio.api") || (import.meta.env.VITE_API_URL as string | undefined) || "").replace(/\/$/, "");
export const setBase = (v: string) => (v.trim() ? localStorage.setItem("studio.api", v.trim()) : localStorage.removeItem("studio.api"));

async function parse<T>(r: Response): Promise<T> {
  if (!r.ok) {
    let msg = r.statusText;
    try { const d = (await r.json()).detail; msg = typeof d === "string" ? d : JSON.stringify(d); } catch { /* keep status text */ }
    throw new Error(msg);
  }
  return r.json() as Promise<T>;
}
const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
});

export const fileUrl = (pid: string, path: string) => `${getBase()}/api/files/${pid}/${path}`;

export const api = {
  health: () => fetch(`${getBase()}/api/health`).then(r => parse<Health>(r)),
  listProjects: () => fetch(`${getBase()}/api/projects`).then(r => parse<Project[]>(r)),
  getProject: (id: string) => fetch(`${getBase()}/api/projects/${id}`).then(r => parse<Project>(r)),
  createProject: (name: string) => fetch(`${getBase()}/api/projects`, json("POST", { name })).then(r => parse<Project>(r)),
  renameProject: (id: string, name: string) => fetch(`${getBase()}/api/projects/${id}`, json("PATCH", { name })).then(r => parse<Project>(r)),
  deleteProject: (id: string) => fetch(`${getBase()}/api/projects/${id}`, { method: "DELETE" }).then(r => parse<{ ok: boolean }>(r)),
  setView: (id: string, iid: string, view: View) => fetch(`${getBase()}/api/projects/${id}/images/${iid}`, json("PATCH", { view })).then(r => parse<Project>(r)),
  deleteImage: (id: string, iid: string) => fetch(`${getBase()}/api/projects/${id}/images/${iid}`, { method: "DELETE" }).then(r => parse<Project>(r)),
  generate: (id: string, s: GenSettings, force = false) =>
    fetch(`${getBase()}/api/projects/${id}/generate?force=${force}`, json("POST", s)).then(r => parse<Project>(r)),
  uploadImage(id: string, file: File, view: View, onProgress: (pct: number) => void): Promise<ImageInfo> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${getBase()}/api/projects/${id}/images`);
      xhr.upload.onprogress = e => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(body);
          else reject(new Error(typeof body.detail === "string" ? body.detail : "Upload failed."));
        } catch { reject(new Error("Upload failed.")); }
      };
      xhr.onerror = () => reject(new Error("Could not reach the server."));
      const fd = new FormData(); fd.append("file", file); fd.append("view", view);
      xhr.send(fd);
    });
  },
};
