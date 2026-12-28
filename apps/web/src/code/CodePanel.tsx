import { useEffect, useRef, useState } from "react";
import wasmUrl from "./engine.wasm?url";
import { runInBackground } from "./background";
import { GUIDE, EXAMPLE, CAR, SURFACES } from "./run";
import type { Item } from "../editor/doc";
import { geometryOf } from "../editor/geo";

export default function CodePanel({ onDone, onClose }: { onDone: (items: Item[], replace: boolean) => void; onClose: () => void }) {
  const [code, setCode] = useState(() => localStorage.getItem("studio.code") ?? EXAMPLE);
  const [idea, setIdea] = useState("");
  const [note, setNote] = useState("");
  const update = (c: string) => { setCode(c); try { localStorage.setItem("studio.code", c); } catch { /* draft only */ } };

  const [running, setRunning] = useState<AbortController | null>(null);
  const live = useRef<AbortController | null>(null);
  useEffect(() => () => live.current?.abort(), []);

  async function run(replace: boolean) {
    setNote("Running…");
    live.current?.abort();
    const stop = (live.current = new AbortController());
    setRunning(stop);
    try {
      const items = await runInBackground(await (await fetch(wasmUrl)).arrayBuffer(), code, stop.signal);
      if (!items.length) return setNote("The script created no parts.");
      // Build every part now, so a bad one is reported here instead of breaking the view.
      for (const i of items) {
        try { geometryOf(i); } catch (e) { throw new Error(`${i.name}: ${(e as Error).message}`); }
      }
      onDone(items, replace);
    } catch (e) { setNote((e as Error).message); }
    finally { if (live.current === stop) setRunning(null); }
  }
  async function copy(improve: boolean) {
    const text = improve
      ? `${GUIDE}\n\nThis is my current script, with a 4-view picture of its result attached. Compare it with the goal (${idea || "a realistic model"}), list the flaws, then return the full improved script:\n\n${code}${note ? `\n\nLast error: ${note}` : ""}`
      : `${GUIDE}\n\nGoal: ${idea || "an original track-focused supercar"}`;
    try { await navigator.clipboard.writeText(text); setNote("Copied. Paste it into any AI assistant, then paste the script it returns here."); }
    catch { update(text); setNote("Automatic copy failed. Copy the text from the box."); }
  }

  return <div className="code" role="dialog" aria-label="Code generation">
    <div className="row"><input value={idea} onChange={e => setIdea(e.target.value)} placeholder="Describe the model" /><button onClick={() => copy(false)}>New prompt</button><button onClick={() => copy(true)}>Improve prompt</button></div>
    <textarea dir="ltr" spellCheck={false} autoCapitalize="off" value={code} onChange={e => update(e.target.value)} />
    {note && <p role="status">{note}</p>}
    <div className="row">{running ? <button onClick={() => running.abort()}>Stop</button> : <><button onClick={() => run(true)}>Run</button><button onClick={() => run(false)}>Add</button></>}<button onClick={() => update(CAR)}>Car</button><button onClick={() => update(SURFACES)}>Surfaces</button><button onClick={() => update("")}>Clear</button><button onClick={onClose}>Close</button></div>
  </div>;
}
