// Runs a model script off the UI thread, so the editor stays responsive and a run can be stopped.
import { runScript } from "./run";
import type { Item } from "../editor/doc";

export type RunRequest = { wasm: ArrayBuffer; code: string };
export type RunReply = { items: Item[] } | { error: string };

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  let reply: RunReply;
  try { reply = { items: await runScript(e.data.wasm, e.data.code) }; }
  catch (err) { reply = { error: (err as Error).message }; }
  self.postMessage(reply);
};
