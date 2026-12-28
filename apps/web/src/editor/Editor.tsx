import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Undo2, Redo2, Share, Maximize, Sun, Code2, Move, RotateCw, Scaling, Magnet, Layers, Eye, EyeOff, Lock, Unlock, Palette, Copy, Trash2, Check } from "lucide-react";
import Ruler from "./Ruler";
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

const AXES = ["X", "Y", "Z"] as const;
const ICONS = { translate: Move, rotate: RotateCw, scale: Scaling };
const SHAPES: Kind[] = ["box", "sphere", "cylinder", "cone", "torus", "plane"];
const GLYPH: Partial<Record<Kind, string>> = { box: "M5 10l11-5 11 5v12l-11 5-11-5zM5 10l11 5 11-5M16 15v12", sphere: "M16 4a12 12 0 1 0 .1 0M4 16c6 6 18 6 24 0",
  cylinder: "M6 8c0-6 20-6 20 0s-20 6-20 0v16c0 6 20 6 20 0V8", cone: "M16 4L5 24c2 5 20 5 22 0z", torus: "M16 8c18 0 18 16 0 16S-2 8 16 8M11 15c2 4 8 4 10 0", plane: "M3 21l8-10h18l-8 10z" };
const MATERIAL = [["roughness", "Roughness", 0.65], ["metalness", "Metalness", 0], ["clearcoat", "Clearcoat", 0], ["opacity", "Opacity", 1]] as const;

export default function Editor() {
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
  const [axis, setAxis] = useState(0);
  const [tab, setTab] = useState<"shape" | "material">("shape");
  const [prop, setProp] = useState(0);
  const [draft, setDraft] = useState<Partial<Item> | null>(null);
  const [sharing, setSharing] = useState(false);
  const [scene, setScene] = useState(false);
  const [views, setViews] = useState(false);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const cancelPress = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };
  const startPress = (id: string, x: number, y: number) => {
    cancelPress();
    press.current = { x, y, timer: window.setTimeout(() => {
      setSelected(id); navigator.vibrate?.(15);
      setMenu({ id, x: Math.min(Math.max(x, 130), innerWidth - 130), y: Math.min(Math.max(y, 140), innerHeight - 140) });
    }, 450) };
  };
  useEffect(() => setDraft(null), [selected, mode, axis, tab, prop]);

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

  const vec = (n: number) => { const v = [...item![field]] as Vec; v[axis] = n; return { [field]: v }; };
  const [key, name, initial] = MATERIAL[prop];
  const commitValue = (p: Partial<Item>) => { setDraft(null); patch(p); };
  const outputs: [string, () => unknown][] = [["Photo", () => picture("photo")], ["4 views", () => picture("review")],
    ...(["glb", "obj", "stl"] as Format[]).map(f => [f.toUpperCase(), () => exportModel(items.filter(i => !i.hidden), f).catch(fail("Export failed"))] as [string, () => unknown])];

  const edit = (id: string, p: Partial<Item>) => save(items.map(i => i.id === id ? { ...i, ...p } : i));
  const duplicate = (i: Item) => add({ ...i, locked: false, hidden: false, id: create(i.kind, items.length).id, name: i.name + " copy", position: [i.position[0] + 0.5, i.position[1], i.position[2]] });
  const remove = (id: string) => { save(items.filter(i => i.id !== id)); setSelected(null); };
  const target = items.find(i => i.id === menu?.id);
  const act = (run: () => void) => () => { setMenu(null); run(); };

  return <div className="ed" dir="ltr"
    onPointerDownCapture={e => { if (!e.isPrimary) cancelPress(); }}
    onPointerMove={e => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress(); }}
    onPointerCancel={cancelPress}
    onPointerUp={e => {
      cancelPress();
      // Press, slide onto an action, release. Delete always needs its own tap.
      if (menu) { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>(".radial button:not(.danger)"); if (b) setTimeout(() => b.click()); }
    }}>
    {menu && target && <div className="radial" onPointerDown={e => { if (e.target === e.currentTarget) setMenu(null); }}>
      <div style={{ left: menu.x, top: menu.y }}>
        <button onClick={act(() => duplicate(target))}><Copy />Copy</button>
        <button onClick={act(() => setTab("material"))}><Palette />Material</button>
        <button onClick={act(() => edit(target.id, { hidden: true }))}><EyeOff />Hide</button>
        <button className="danger" disabled={target.locked} onClick={act(() => remove(target.id))}><Trash2 />Delete</button>
        <button onClick={act(() => edit(target.id, { locked: !target.locked }))}>{target.locked ? <Unlock /> : <Lock />}{target.locked ? "Unlock" : "Lock"}</button>
      </div>
    </div>}
    {scene && <aside>
      <div className="row"><strong>Scene ({items.length})</strong><button onClick={() => setScene(false)}>Close</button></div>
      {!items.length && <span>Add a shape and it appears here.</span>}
      <ul>{items.map(i => <li key={i.id} className={i.id === selected ? "on" : ""}>
        {i.id === selected
          ? <input key={i.name} aria-label="Name" defaultValue={i.name} onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()} onBlur={e => { const n = e.target.value.trim(); if (n && n !== i.name) edit(i.id, { name: n }); }} />
          : <button className="name" onClick={() => setSelected(i.id)}>{i.name}</button>}
        <button aria-label={i.hidden ? "Show" : "Hide"} onClick={() => edit(i.id, { hidden: !i.hidden })}>{i.hidden ? <EyeOff /> : <Eye />}</button>
        <button aria-label={i.locked ? "Unlock" : "Lock"} onClick={() => edit(i.id, { locked: !i.locked })}>{i.locked ? <Lock /> : <Unlock />}</button>
      </li>)}</ul>
    </aside>}
    <header>
      <strong>3D Studio</strong>
      <button aria-label="Scene" onClick={() => setScene(!scene)}><Layers /></button>
      <button aria-label="Undo" onClick={() => change(undo)} disabled={!h.past.length}><Undo2 /></button>
      <button aria-label="Redo" onClick={() => change(redo)} disabled={!h.future.length}><Redo2 /></button>
      <button aria-label="Export" aria-expanded={sharing} onClick={() => setSharing(!sharing)} disabled={!items.length}><Share /></button>
    </header>
    {sharing && <menu>{outputs.map(([label, run]) => <li key={label}><button onClick={() => { setSharing(false); run(); }}>{label}</button></li>)}</menu>}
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
        {items.map(o => o.id === selected && draft ? { ...o, ...draft } : o).filter(o => !o.hidden).map(i => <mesh key={i.id} ref={i.id === selected ? setMesh : undefined} geometry={geometryOf(i)} castShadow receiveShadow
          position={i.position} rotation={rad(i.rotation)} scale={i.scale}
          onClick={e => { e.stopPropagation(); if (e.delta < 8) setSelected(i.id); }}
          onPointerDown={e => { e.stopPropagation(); startPress(i.id, e.clientX, e.clientY); }}>
          <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected ? { emissive: "#7a4a00", emissiveIntensity: 1 } : {})} />
        </mesh>)}
        </group>
        {item && !item.hidden && !item.locked && mesh && <TransformControls object={mesh} mode={mode} size={1}
          translationSnap={snap ? 0.25 : null} rotationSnap={snap ? Math.PI / 12 : null} scaleSnap={snap ? 0.25 : null}
          onMouseDown={() => { dragging.current = true; }}
          onMouseUp={() => {
            const v = field === "rotation" ? mesh.rotation.toArray().slice(0, 3).map(n => THREE.MathUtils.radToDeg(n as number)) : mesh[field].toArray();
            patch({ [field]: (v as number[]).map(round) as Vec });
            setTimeout(() => { dragging.current = false; });
          }} />}
        <OrbitControls makeDefault enabled={!menu} />
      </Canvas>
      <div className="island">
        <button aria-label={`View: ${LOOKS[look].name}`} onClick={() => setLook(l => l === "edit" ? "dark" : l === "dark" ? "light" : "edit")}><Sun /></button>
        <button aria-label="Fit" onClick={() => shooter.current?.frame()} disabled={!items.length}><Maximize /></button>
        <button aria-expanded={views} onClick={() => setViews(!views)}>View</button>
        {views && ([["Front", [0, 0, 1]], ["Right", [1, 0, 0]], ["Top", [0, 1, 0.001]], ["Iso", [1, 0.8, 1]]] as [string, [number, number, number]][]).map(([n, d]) =>
          <button key={n} onClick={() => { shooter.current?.frame(d); setViews(false); }}>{n}</button>)}
      </div>
    </main>
    <footer>
      {item?.locked || item?.hidden ? <div className="row">
        <button onClick={() => edit(item.id, { locked: false, hidden: false })}><Unlock />{item.locked ? "Unlock" : "Show"} {item.name}</button>
        <button onClick={() => setSelected(null)}><Check />Done</button>
      </div> : item ? <>
        <div className="row">
          <button aria-pressed={tab === "shape"} onClick={() => setTab("shape")}>Transform</button>
          <button aria-pressed={tab === "material"} onClick={() => setTab("material")}>Material</button>
          <input type="color" aria-label="Color" value={item.color} onChange={e => patch({ color: e.target.value })} />
        </div>
        {tab === "shape" ? <>
          <div className="row">
            {AXES.map((a, k) => <button key={a} className={`axis ${a}`} aria-pressed={axis === k} onClick={() => setAxis(k)}>{a} <small>{round(item[field][k])}</small></button>)}
            <button aria-label="Snap" aria-pressed={snap} onClick={() => setSnap(!snap)}><Magnet /></button>
          </div>
          <Ruler key={item.id + field + axis} label={`${MODES.find(m => m[0] === mode)![1]} ${AXES[axis]}`} value={(draft?.[field] ?? item[field])[axis]}
            step={mode === "rotate" ? 1 : 0.02} snap={snap ? (mode === "rotate" ? 15 : 0.25) : null} min={mode === "scale" ? 0.02 : undefined}
            onPreview={n => setDraft(vec(n))} onCommit={n => commitValue(vec(n))} onCancel={() => setDraft(null)} />
          <div className="row">{MODES.map(([m, label]) => { const I = ICONS[m]; return <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}><I />{label}</button>; })}</div>
        </> : <>
          <div className="row">{MATERIAL.map(([k, label], n) => <button key={k} aria-pressed={prop === n} onClick={() => setProp(n)}>{label}</button>)}</div>
          <Ruler key={item.id + key} label={name} value={draft?.[key] ?? item[key] ?? initial} step={0.01} min={0} max={1}
            onPreview={n => setDraft({ [key]: n })} onCommit={n => commitValue({ [key]: n })} onCancel={() => setDraft(null)} />
        </>}
        <div className="row">
          <button onClick={() => add({ ...item, id: create(item.kind, items.length).id, name: item.name + " copy", position: [item.position[0] + 0.5, item.position[1], item.position[2]] })}><Copy />Duplicate</button>
          <button className="danger" onClick={() => { save(items.filter(i => i.id !== item.id)); setSelected(null); }}><Trash2 />Delete</button>
          <button onClick={() => setSelected(null)}><Check />Done</button>
        </div>
      </> : <>
        <div className="shapes">{SHAPES.map(k => <button key={k} onClick={() => add(create(k, items.length + 1))}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d={GLYPH[k]} /></svg>{NAMES[k]}</button>)}</div>
        <div className="row"><button className="code-btn" onClick={() => setCoding(true)}><Code2 />Code</button></div>
      </>}
    </footer>
  </div>;
}
