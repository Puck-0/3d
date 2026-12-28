import { runScript } from "./run";

self.onmessage = async (e: MessageEvent<{ wasm: ArrayBuffer; code: string }>) => {
  try { self.postMessage({ items: await runScript(e.data.wasm, e.data.code) }); }
  catch (error) { self.postMessage({ error: (error as Error).message }); }
};
