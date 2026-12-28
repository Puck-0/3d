import type { RunReply, RunRequest } from "./worker";

/** Starts a run in a fresh worker. stop() ends it at once, even inside an endless loop. */
export function startRun(wasm: ArrayBuffer, code: string, done: (reply: RunReply) => void, limitMs = 60_000) {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const finish = (reply: RunReply) => { clearTimeout(timer); worker.terminate(); done(reply); };
  const timer = setTimeout(() => finish({ error: `Stopped: the script ran longer than ${limitMs / 1000} seconds.` }), limitMs);
  worker.onmessage = (e: MessageEvent<RunReply>) => finish(e.data);
  worker.onerror = e => finish({ error: e.message || "The script engine crashed." });
  worker.postMessage({ wasm, code } satisfies RunRequest, [wasm]);
  return () => finish({ error: "Stopped." });
}
