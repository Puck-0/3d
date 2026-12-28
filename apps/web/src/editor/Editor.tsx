import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Kind, Item, Vec, History, NAMES, empty, commit, undo, redo, create, parse } from "./doc";
import "./editor.css";
import { geometryOf, materialProps } from "./geo";
import CodePanel from "../code/CodePanel";
import { Studio, Capture, LOOKS, type Look, type Shooter } from "./studio";
import { exportModel, saveFile, type Format } from "./export";

const KEY = "studio.scene.v1";
const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
const round = (n: number) => Math.round(n * 1000) / 1000;
type Mode = "translate" | "rotate" | "scale";
const MODES: [Mode, string, "position" | "rotation" | "scale"][] = [["translate", "Move", "position"], ["rotate", "Rotate", "rotation"], ["scale", "Scale", "scale"]];

function load(): { h: History; error: string } {
  try { return { h: { ...empty(), doc: parse(localStorage.getItem(KEY)) }, error: "" }; }
  catch { return { h: empty(), error: "Could not read the saved project. It will not be overwritten until you add or change something." }; }
}

// Commits on blur or Enter, so typing "-" or "1." is not overwritten.
function Num({ value, onSet }: { value: number; onSet: (n: number) => void }) {
  return <input key={value} inputMode="text" dir="ltr" defaultValue={round(value)}
    onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
    onBlur={e => { const n = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(n) && n !== round(value)) onSet(n); else e.target.value = String(round(value)); }} />;
}

export default function Editor({ onAI }: { onAI: () => void }) {
  const [start] = useState(load);
  const [h, setH] = useState(start.h);
  const [error, setError] = useState(start.error);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("translate");
  const [snap, setSnap] = useState(true);
  const [mesh, setMesh] = useState<THREE.Mesh | null>(null);
  const [coding, setCoding] = useState(false);
  const [look, setLook] = useState<Look>(() => (start.h.doc.items.length ? "dark" : "edit"));
  const [fit, setFit] = useState(0);
  const shooter = useRef<Shooter | null>(null);
  const dragging = useRef(false);
  const touched = useRef(false);
  const items = h.doc.items;
  const item = items.find(i => i.id === selected);
  const field = MODES.find(m => m[0] === mode)![2];

  useEffect(() => {
    if (!touched.current) return;
    try { localStorage.setItem(KEY, JSON.stringify(h.doc)); setError(""); }
    catch { setError("Could not save: storage is full."); }
  }, [h.doc]);

  // Frame the model after it is generated (and once on load).
  useEffect(() => {
    const t = setTimeout(() => { if (items.length) shooter.current?.frame(); }, 120);
    return () => clearTimeout(t);
  }, [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (what: string) => (e: Error) => { if (e.name !== "AbortError") setError(`${what}: ${e.message}`); };
  const picture = (kind: "photo" | "review") => shooter.current?.[kind]().then(b => saveFile(b, `${kind}.png`, "image/png")).catch(fail("Capture failed"));
  const change = (f: (h: History) => History) => { touched.current = true; setH(f); };
  const save = (next: Item[]) => change(x => commit(x, next));
  const patch = (p: Partial<Item>) => save(items.map(i => i.id === selected ? { ...i, ...p } : i));
  const add = (i: Item) => { save([...items, i]); setSelected(i.id); };

  return <div className="ed" dir="ltr">
    <header>
      <button onClick={() => change(undo)} disabled={!h.past.length}>Undo</button>
      <button onClick={() => change(redo)} disabled={!h.future.length}>Redo</button>
      <button onClick={() => setCoding(true)}>Code</button>
      <button onClick={() => setLook(l => l === "edit" ? "dark" : l === "dark" ? "light" : "edit")}>{LOOKS[look].name}</button>
      <button onClick={() => shooter.current?.frame()} disabled={!items.length}>Fit</button>
      <button onClick={() => picture("photo")} disabled={!items.length}>Photo</button>
      <button onClick={() => picture("review")} disabled={!items.length}>4 views</button>
      {(["glb", "obj", "stl"] as Format[]).map(f => <button key={f} disabled={!items.length} onClick={() => exportModel(items, f).catch(fail("Export failed"))}>{f.toUpperCase()}</button>)}
      <button onClick={onAI}>From photos</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {coding && <CodePanel onClose={() => setCoding(false)} onDone={(parts, replace) => {
      save(replace ? parts : [...items, ...parts]); setSelected(null); setCoding(false); setFit(n => n + 1);
      setLook(l => (l === "edit" ? "dark" : l));
    }} />}
    <main>
      <Canvas shadows camera={{ position: [4, 3, 5], fov: 32 }} dpr={[1, 2]} onPointerMissed={() => { if (!dragging.current) setSelected(null); }}>
        <Studio look={look} shadowKey={h.doc} />
        <Capture api={shooter} />
        {look === "edit" && <group userData={{ helper: true }}><Grid infiniteGrid cellSize={0.25} sectionSize={1} cellColor="#3a3f47" sectionColor="#59606b" fadeDistance={30} position={[0, -0.001, 0]} /></group>}
        <group name="model">
        {items.map(i => <mesh key={i.id} ref={i.id === selected ? setMesh : undefined} geometry={geometryOf(i)} castShadow receiveShadow
          position={i.position} rotation={rad(i.rotation)} scale={i.scale}
          onClick={e => { e.stopPropagation(); if (e.delta < 8) setSelected(i.id); }}>
          <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected ? { emissive: "#7a4a00", emissiveIntensity: 1 } : {})} />
        </mesh>)}
        </group>
        {item && mesh && <TransformControls object={mesh} mode={mode} size={1.3}
          translationSnap={snap ? 0.25 : null} rotationSnap={snap ? Math.PI / 12 : null} scaleSnap={snap ? 0.25 : null}
          onMouseDown={() => { dragging.current = true; }}
          onMouseUp={() => {
            const v = field === "rotation" ? mesh.rotation.toArray().slice(0, 3).map(n => THREE.MathUtils.radToDeg(n as number)) : mesh[field].toArray();
            patch({ [field]: (v as number[]).map(round) as Vec });
            setTimeout(() => { dragging.current = false; });
          }} />}
        <OrbitControls makeDefault />
      </Canvas>
    </main>
    <footer>
      {item ? <>
        <div className="row">
          {MODES.map(([m, label]) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>)}
          <button aria-pressed={snap} onClick={() => setSnap(!snap)}>Snap</button>
        </div>
        <div className="row" dir="ltr">
          {(["X", "Y", "Z"] as const).map((axis, k) => <label key={item.id + field + axis}>{axis}
            <Num value={item[field][k]} onSet={n => { const v = [...item[field]] as Vec; v[k] = n; patch({ [field]: v }); }} /></label>)}
        </div>
        <div className="row">
          <input type="color" aria-label="Color" value={item.color} onChange={e => patch({ color: e.target.value })} />
          <button onClick={() => add({ ...item, id: create(item.kind, items.length).id, name: item.name + " copy", position: [item.position[0] + 0.5, item.position[1], item.position[2]] })}>Duplicate</button>
          <button onClick={() => { save(items.filter(i => i.id !== item.id)); setSelected(null); }}>Delete</button>
          <button onClick={() => setSelected(null)}>Done</button>
        </div>
      </> : <div className="row">
        {(["box", "sphere", "cylinder", "cone", "torus", "plane"] as Kind[]).map(k => <button key={k} onClick={() => add(create(k, items.length + 1))}>{NAMES[k]}</button>)}
      </div>}
    </footer>
  </div>;
}
