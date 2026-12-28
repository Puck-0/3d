// Runs a script off the UI thread. Stopping or timing out kills the worker.
import type { Item } from "../editor/doc";

const spawnWorker = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

export function runInBackground(wasm: ArrayBuffer, code: string, signal: AbortSignal, spawn: () => Worker = spawnWorker, limit = 60_000) {
  return new Promise<Item[]>((done, fail) => {
    if (signal.aborted) return fail(new Error("Stopped."));
    const worker = spawn();
    const stop = (message: string) => { end(); fail(new Error(message)); };
    const abort = () => stop("Stopped.");
    const timer = setTimeout(() => stop("The script took too long and was stopped."), limit);
    const end = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); worker.terminate(); };
    signal.addEventListener("abort", abort);
    worker.onerror = e => stop(e.message || "The script could not run.");
    worker.onmessage = e => { if (e.data.error) stop(e.data.error); else { end(); done(e.data.items); } };
    worker.postMessage({ wasm, code });
  });
}
