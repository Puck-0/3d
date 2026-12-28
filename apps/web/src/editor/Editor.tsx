import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Kind, Item, Vec, History, NAMES, empty, commit, undo, redo, create, parse, recover } from "./doc";
import { childrenOf, isInside, remove, reparent, visible, duplicate, movePivot, world, wrap } from "./tree";
import "./editor.css";
import { geometryOf, materialProps } from "./geo";
import CodePanel from "../code/CodePanel";
import { Studio, Capture, LOOKS, type Look, type Shooter } from "./studio";
import { exportModel, sceneOf, saveFile, type Format } from "./export";

const KEY = "studio.scene.v1";
const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
const round = (n: number) => Math.round(n * 1000) / 1000;
type Mode = "translate" | "rotate" | "scale";
const MODES: [Mode, string, "position" | "rotation" | "scale"][] = [["translate", "Move", "position"], ["rotate", "Rotate", "rotation"], ["scale", "Scale", "scale"]];

function load(): { h: History; error: string } {
  try {
    const raw = localStorage.getItem(KEY);
    const r = recover(raw, localStorage.getItem(KEY + ".bak"));
    if (r.error && raw) localStorage.setItem(KEY + ".damaged", raw);
    else if (raw) localStorage.setItem(KEY + ".bak", raw);
    return { h: { ...empty(), doc: r.doc }, error: r.error };
  } catch { return { h: empty(), error: "Storage is not available." }; }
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
  const [mesh, setMesh] = useState<THREE.Object3D | null>(null);
  const [coding, setCoding] = useState(false);
  const [look, setLook] = useState<Look>(() => (start.h.doc.items.length ? "dark" : "edit"));
  const [fit, setFit] = useState(0);
  const [pivot, setPivot] = useState(false);
  const [outline, setOutline] = useState(false);
  const shooter = useRef<Shooter | null>(null);
  const dragging = useRef(false);
  const touched = useRef(false);
  const items = h.doc.items;
  const item = items.find(i => i.id === selected);
  const shown = visible(items);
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
  const set = (id: string, p: Partial<Item>) => save(items.map(i => i.id === id ? { ...i, ...p } : i));
  const open = (f?: File) => f?.text().then(t => { save(parse(t).items); setSelected(null); setFit(n => n + 1); setError(""); }).catch(fail("Open failed"));
  const add = (i: Item) => { save([...items, i]); setSelected(i.id); };

  // World-space centre of a part and its children.
  const centre = (id: string) => {
    let found: THREE.Object3D | undefined;
    sceneOf(items.map(i => ({ ...i, hidden: false }))).traverse(o => { if (o.userData.id === id) found = o; });
    const box = new THREE.Box3().setFromObject(found!);
    return box.isEmpty() ? found!.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
  };
  const draw = (parent?: string): React.ReactNode => childrenOf(items, parent).filter(i => !i.hidden).map(i =>
    i.kind === "group" ? <group key={i.id} ref={i.id === selected ? setMesh : undefined} position={i.position} rotation={rad(i.rotation)} scale={i.scale}>{draw(i.id)}</group> :
    <mesh key={i.id} ref={i.id === selected ? setMesh : undefined} geometry={geometryOf(i)} castShadow receiveShadow
      position={i.position} rotation={rad(i.rotation)} scale={i.scale}
      onClick={e => { e.stopPropagation(); if (e.delta < 8) setSelected(i.id); }}>
      <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected ? { emissive: "#7a4a00", emissiveIntensity: 1 } : {})} />
      {draw(i.id)}
    </mesh>);

  return <div className="ed" dir="ltr">
    <header>
      <button onClick={() => change(undo)} disabled={!h.past.length}>Undo</button>
      <button onClick={() => change(redo)} disabled={!h.future.length}>Redo</button>
      <button onClick={() => setCoding(true)}>Code</button>
      <button aria-pressed={outline} onClick={() => setOutline(!outline)}>Scene</button>
      <button onClick={() => saveFile(new Blob([JSON.stringify(h.doc)]), "project.json", "application/json").catch(fail("Save failed"))}>Save</button>
      <label role="button">Open<input type="file" accept=".json,application/json" hidden onChange={e => { open(e.target.files?.[0]); e.target.value = ""; }} /></label>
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
        {draw()}
        </group>
        {item && shown.includes(item) && !item.locked && mesh && <TransformControls object={mesh} mode={mode} size={1.3}
          translationSnap={snap ? 0.25 : null} rotationSnap={snap ? Math.PI / 12 : null} scaleSnap={snap ? 0.25 : null}
          onMouseDown={() => { dragging.current = true; }}
          onMouseUp={() => {
            const v = field === "rotation" ? mesh.rotation.toArray().slice(0, 3).map(n => THREE.MathUtils.radToDeg(n as number)) : mesh[field].toArray();
            if (pivot && item.kind === "group" && field === "position") save(movePivot(items, item.id, mesh.position.toArray() as Vec));
            else patch({ [field]: (v as number[]).map(round) as Vec });
            setTimeout(() => { dragging.current = false; });
          }} />}
        <OrbitControls makeDefault />
      </Canvas>
    </main>
    {outline && <ul style={{ maxHeight: "30vh", overflow: "auto", margin: 0, padding: 8, listStyle: "none" }}>
      {items.map(i => <li key={i.id} className="row">
        <button aria-pressed={i.id === selected} onClick={() => setSelected(i.id)}>Select</button>
        <input key={i.name} aria-label="Name" defaultValue={i.name} style={{ flex: 1, minWidth: 0 }} onBlur={e => { const name = e.target.value.trim(); if (name && name !== i.name) set(i.id, { name }); }} />
        <button onClick={() => set(i.id, { hidden: !i.hidden })}>{i.hidden ? "Show" : "Hide"}</button>
        <button onClick={() => set(i.id, { locked: !i.locked })}>{i.locked ? "Unlock" : "Lock"}</button>
        <select aria-label="Parent" value={i.parent ?? ""} disabled={i.locked} onChange={e => { try { save(reparent(items, i.id, e.target.value || undefined)); setError(""); } catch (x) { fail("Parent")(x as Error); } }}>
          <option value="">No parent</option>
          {items.filter(p => !isInside(items, p, i.id)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </li>)}
    </ul>}
    <footer>
      {item?.locked ? <div className="row">{item.name} is locked</div> : item ? <>
        <div className="row">
          {MODES.map(([m, label]) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>)}
          <button aria-pressed={snap} onClick={() => setSnap(!snap)}>Snap</button>
        </div>
        <div className="row" dir="ltr">
          {(["X", "Y", "Z"] as const).map((axis, k) => <label key={item.id + field + axis}>{axis}
            <Num value={item[field][k]} onSet={n => { const v = [...item[field]] as Vec; v[k] = n; if (pivot && item.kind === "group" && field === "position") save(movePivot(items, item.id, v)); else patch({ [field]: v }); }} /></label>)}
        </div>
        <div className="row">
          <input type="color" aria-label="Color" value={item.color} onChange={e => patch({ color: e.target.value })} />
          <button onClick={() => { let n = 0; const copy = duplicate(items, item.id, () => create(item.kind, items.length + n++).id); save([...items, ...copy]); setSelected(copy.find(c => !copy.some(p => p.id === c.parent))!.id); }}>Duplicate</button>
          <button onClick={() => { try { const g = create("group", items.length + 1); save(wrap(items, item.id, g, centre(item.id))); setSelected(g.id); } catch (e) { fail("Group failed")(e as Error); } }}>Group</button>
          {item.kind === "group" && <>
            <button aria-pressed={pivot} onClick={() => { setPivot(!pivot); setMode("translate"); }}>Move pivot</button>
            <button onClick={() => { const p = items.find(i => i.id === item.parent); const c = centre(item.id); if (p) c.applyMatrix4(world(items, p).invert()); save(movePivot(items, item.id, c.toArray() as Vec)); }}>Center pivot</button>
          </>}
          <button onClick={() => { try { save(remove(items, item.id)); setSelected(null); } catch (e) { fail("Delete failed")(e as Error); } }}>Delete</button>
          <button onClick={() => setSelected(null)}>Done</button>
        </div>
      </> : <div className="row">
        {(["box", "sphere", "cylinder", "cone", "torus", "plane"] as Kind[]).map(k => <button key={k} onClick={() => add(create(k, items.length + 1))}>{NAMES[k]}</button>)}
      </div>}
    </footer>
  </div>;
}
