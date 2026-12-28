import { useEffect, useRef, useState } from "react";
import { startRun } from "./start";
import wasmUrl from "./engine.wasm?url";
import { GUIDE, EXAMPLE, CAR, SURFACES } from "./run";
import type { Item } from "../editor/doc";
import { geometryOf } from "../editor/geo";

export default function CodePanel({ onDone, onClose }: { onDone: (items: Item[], replace: boolean) => void; onClose: () => void }) {
  const [code, setCode] = useState(() => localStorage.getItem("studio.code") ?? EXAMPLE);
  const [idea, setIdea] = useState("");
  const [note, setNote] = useState("");
  const update = (c: string) => { setCode(c); try { localStorage.setItem("studio.code", c); } catch { /* draft only */ } };

  const [busy, setBusy] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; stop.current?.(); }; }, []);
  async function run(replace: boolean) {
    setBusy(true); setNote("Running…");
    try {
      const wasm = await (await fetch(wasmUrl)).arrayBuffer();
      if (!open.current) return;
      stop.current = startRun(wasm, code, reply => {
        stop.current = null;
        if (!open.current) return;
        setBusy(false);
        if ("error" in reply) return setNote(reply.error);
        if (!reply.items.length) return setNote("The script created no parts.");
        // Build every part now, so a bad one is reported here instead of breaking the view.
        try {
          for (const i of reply.items) {
            try { geometryOf(i); } catch (e) { throw new Error(`${i.name}: ${(e as Error).message}`); }
          }
          onDone(reply.items, replace);
        } catch (e) { setNote((e as Error).message); }
      });
    } catch (e) { setBusy(false); setNote((e as Error).message); }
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
    <div className="row">{busy ? <button onClick={() => stop.current?.()}>Stop</button> : <><button onClick={() => run(true)}>Run</button><button onClick={() => run(false)}>Add</button></>}<button onClick={() => update(CAR)}>Car</button><button onClick={() => update(SURFACES)}>Surfaces</button><button onClick={() => update("")}>Clear</button><button onClick={onClose}>Close</button></div>
  </div>;
}
