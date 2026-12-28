// Autosave and recovery in local storage.
import { empty, recover, type History } from "./doc";

export const KEY = "studio.scene.v1";

export function load(): { h: History; error: string } {
  try {
    const raw = localStorage.getItem(KEY);
    const r = recover(raw, localStorage.getItem(KEY + ".bak"));
    if (r.error && raw) localStorage.setItem(KEY + ".damaged", raw);
    else if (raw) localStorage.setItem(KEY + ".bak", raw);
    return { h: { ...empty(), doc: r.doc }, error: r.error };
  } catch { return { h: empty(), error: "Storage is not available." }; }
}

