import { useEffect, useRef, useState } from "react";
import { Source } from "./Source";
import { Notice, type Tone } from "../editor/Notice";
import wasmUrl from "./engine.wasm?url";
import { runInBackground } from "./background";
import { GUIDE, EXAMPLE, CAR, SURFACES } from "./run";
import type { Item } from "../editor/doc";
import { geometryOf } from "../editor/geo";

// The function library is read from GUIDE, the same text the engine's users and prompts rely on.
const LIBRARY = GUIDE.split(/\n## /).slice(1).map(block => {
  const [name, ...lines] = block.split("\n");
  return { name, lines: lines.filter(Boolean) };
});

export default function CodePanel({ onDone, onClose }: { onDone: (items: Item[], replace: boolean) => void; onClose: () => void }) {
  const [code, setCode] = useState(() => localStorage.getItem("studio.code") ?? EXAMPLE);
  const [idea, setIdea] = useState("");
  const [note, setNote] = useState("");
  const [tone, setTone] = useState<Tone>("info");
  const say = (t: Tone, text: string) => { setTone(t); setNote(text); };
  const [tab, setTab] = useState<"editor" | "functions">("editor");
  const [query, setQuery] = useState("");
  const update = (c: string) => { setCode(c); try { localStorage.setItem("studio.code", c); } catch { /* draft only */ } };

  const [running, setRunning] = useState<AbortController | null>(null);
  const live = useRef<AbortController | null>(null);
  useEffect(() => () => live.current?.abort(), []);

  async function run(replace: boolean) {
    say("info", "Running…");
    live.current?.abort();
    const stop = (live.current = new AbortController());
    setRunning(stop);
    try {
      const items = await runInBackground(await (await fetch(wasmUrl)).arrayBuffer(), code, stop.signal);
      if (!items.length) return say("error", "The script created no parts.");
      // Build every part now, so a bad one is reported here instead of breaking the view.
      for (const i of items) {
        try { geometryOf(i); } catch (e) { throw new Error(`${i.name}: ${(e as Error).message}`); }
      }
      onDone(items, replace);
    } catch (e) { say("error", (e as Error).message); }
    finally { if (live.current === stop) setRunning(null); }
  }
  async function copy(improve: boolean) {
    const text = improve
      ? `${GUIDE}\n\nThis is my current script, with a 4-view picture of its result attached. Compare it with the goal (${idea || "a realistic model"}), list the flaws, then return the full improved script:\n\n${code}${note && tone === "error" ? `\n\nLast error: ${note}` : ""}`
      : `${GUIDE}\n\nGoal: ${idea || "an original track-focused supercar"}`;
    try { await navigator.clipboard.writeText(text); say("success", "Copied. Paste it into any AI assistant, then paste the script it returns here."); }
    catch { update(text); say("error", "Automatic copy failed. Copy the text from the box."); }
  }

  return <div className="code" role="dialog" aria-label="Code generation">
    <div className="row"><input value={idea} onChange={e => setIdea(e.target.value)} placeholder="Describe the model" /><button onClick={() => copy(false)}>New prompt</button><button onClick={() => copy(true)}>Improve prompt</button></div>
    <div className="row">
      <button aria-pressed={tab === "editor"} onClick={() => setTab("editor")}>Editor</button>
      <button aria-pressed={tab === "functions"} onClick={() => setTab("functions")}>Functions</button>
      <button onClick={onClose}>View model</button>
    </div>
    {tab === "editor" ? <Source code={code} onChange={update} />
     : <div className="library">
      <input type="search" placeholder="Search functions" value={query} onChange={e => setQuery(e.target.value)} />
      {LIBRARY.map(g => {
        const lines = g.lines.filter(l => l.toLowerCase().includes(query.toLowerCase()));
        return lines.length ? <details key={g.name} open={!!query || undefined}><summary>{g.name}</summary>{lines.map((l, i) => <p key={i}>{l}</p>)}</details> : null;
      })}
    </div>}
    {note && <Notice text={note} tone={tone} onClose={() => setNote("")} />}
    <div className="row">{running ? <button onClick={() => running.abort()}>Stop</button> : <><button onClick={() => run(true)}>Run</button><button onClick={() => run(false)}>Add</button></>}<button onClick={() => update(EXAMPLE)}>Tower</button><button onClick={() => update(CAR)}>Car</button><button onClick={() => update(SURFACES)}>Surfaces</button><button onClick={() => update("")}>Clear</button></div>
  </div>;
}
