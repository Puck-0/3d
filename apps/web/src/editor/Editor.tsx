import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, Outlines, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Undo2, Redo2, Share, Maximize, Sun, Code2, Move, RotateCw, Scaling, Magnet, Layers, Eye, EyeOff, Lock, Unlock, Palette, Copy, Trash2, Check } from "lucide-react";
import Ruler from "./Ruler";
import Radial, { type Action } from "./Radial";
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
const SHAPES: Kind[] = ["box", "sphere", "cylinder", "cone", "torus", "plane"];
const MATERIAL = [["roughness", "Roughness", 0.65], ["metalness", "Metalness", 0], ["clearcoat", "Clearcoat", 0], ["opacity", "Opacity", 1], ["glow", "Glow", 0]] as const;
type Prop = { label: string; value: number; step: number; snap?: number; min?: number; max?: number; make: (n: number) => Partial<Item> };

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
  const [active, setActive] = useState("position0");
  const [draft, setDraft] = useState<Partial<Item> | null>(null);
  const [left, setLeft] = useState(false);
  const [live, setLive] = useState<number | null>(null);
  const [right, setRight] = useState(false);
  const [sheet, setSheet] = useState<"" | "add" | "out">("");
  const [menu, setMenu] = useState<{ id: string | null; x: number; y: number } | null>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const hit = useRef<string | null>(null);
  useEffect(() => { setDraft(null); setLive(null); }, [selected, active]);
  useEffect(() => {
    const block = (e: Event) => { if (!(e.target instanceof Element && e.target.closest("input, textarea"))) e.preventDefault(); };
    document.addEventListener("contextmenu", block); document.addEventListener("selectstart", block);
    return () => { document.removeEventListener("contextmenu", block); document.removeEventListener("selectstart", block); };
  }, []);
  const fail = (what: string) => (e: Error) => { if (e.name !== "AbortError") setError(`${what}: ${e.message}`); };
  const picture = (kind: "photo" | "review") => shooter.current?.[kind]().then(b => saveFile(b, `${kind}.png`, "image/png")).catch(fail("Capture failed"));
  const change = (f: (h: History) => History) => { touched.current = true; setH(f); };
  const save = (next: Item[]) => change(x => commit(x, next));
  const patch = (p: Partial<Item>) => save(items.map(i => i.id === selected ? { ...i, ...p } : i));
  const add = (i: Item) => { save([...items, i]); setSelected(i.id); };
  const edit = (id: string, p: Partial<Item>) => save(items.map(i => i.id === id ? { ...i, ...p } : i));
  const make = (kind: Kind) => { add(create(kind, items.length + 1)); setSheet(""); };
  const duplicate = (i: Item) => add({ ...i, locked: false, hidden: false, id: create(i.kind, items.length).id, name: i.name + " copy", position: [i.position[0] + 0.5, i.position[1], i.position[2]] });
  const remove = (id: string) => { save(items.filter(i => i.id !== id)); setSelected(null); };
  const open = (side: "left" | "right") => {
    const wide = innerWidth > innerHeight;
    if (side === "left") { setLeft(!left); if (!wide) setRight(false); } else { setRight(!right); if (!wide) setLeft(false); }
  };
  const cancelPress = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };

  // Every editable number, shared by the inspector, the axis chips and the ruler.
  const props: Record<string, Prop> = {};
  if (item) {
    const size = geometryOf(item); size.computeBoundingBox();
    const box = size.boundingBox!.getSize(new THREE.Vector3()).toArray();
    const set = (f: "position" | "rotation" | "scale", k: number, n: number) => { const v = [...item[f]] as Vec; v[k] = n; return { [f]: v }; };
    AXES.forEach((a, k) => {
      props["position" + k] = { label: `Position ${a}`, value: item.position[k], step: 0.02, snap: 0.25, make: n => set("position", k, n) };
      props["rotation" + k] = { label: `Rotation ${a}`, value: item.rotation[k], step: 1, snap: 15, make: n => set("rotation", k, n) };
      props["scale" + k] = { label: `Scale ${a}`, value: item.scale[k], step: 0.02, snap: 0.25, min: 0.02, make: n => set("scale", k, n) };
      if (box[k] > 1e-4) props["size" + k] = { label: `Size ${a}`, value: round(box[k] * item.scale[k]), step: 0.02, snap: 0.25, min: 0.02, make: n => set("scale", k, n / box[k]) };
    });
    MATERIAL.forEach(([key, label, initial]) => { props[key] = { label, value: item[key] ?? initial, step: 0.01, min: 0, max: 1, make: n => ({ [key]: n }) }; });
    if (item.kind === "torus") {
      const [R, r] = [(item.params?.[0] as number) ?? 0.35, (item.params?.[1] as number) ?? 0.15];
      props.ring = { label: "Ring radius", value: R, step: 0.01, min: 0.05, max: 3, make: n => ({ params: [n, r] }) };
      props.tube = { label: "Tube radius", value: r, step: 0.01, min: 0.01, max: 1, make: n => ({ params: [R, n] }) };
    }
  }
  const prop = item && !item.locked && !item.hidden ? props[active] : undefined;
  const choose = (m: Mode) => { setMode(m); setActive(MODES.find(x => x[0] === m)![2] + "0"); };
  const shown = (key: string) => { const p = props[key]; return p && <button key={key} aria-pressed={active === key} onClick={() => setActive(key)}><small>{p.label}</small>{round(p.value)}</button>; };

  const target = items.find(i => i.id === menu?.id);
  const actions: Action[] = target ? [
    { label: "Move", run: () => choose("translate") }, { label: "Rotate", run: () => choose("rotate") }, { label: "Scale", run: () => choose("scale") },
    { label: "Copy", run: () => duplicate(target) }, { label: "Delete", danger: true, run: () => { if (!target.locked) remove(target.id); } },
    { label: "Focus", run: () => shooter.current?.frame(undefined, target.id) },
    { label: "Hide", run: () => edit(target.id, { hidden: true }) }, { label: "Inspect", run: () => { if (!right) open("right"); } },
  ] : [
    { label: "Box", run: () => make("box") }, { label: "Sphere", run: () => make("sphere") }, { label: "Cylinder", run: () => make("cylinder") },
    { label: "Fit", run: () => shooter.current?.frame() }, { label: "Undo", run: () => change(undo) }, { label: "More", run: () => setSheet("add") },
  ];
  const outputs: [string, () => unknown][] = [["Photo", () => picture("photo")], ["4 views", () => picture("review")],
    ...(["glb", "obj", "stl"] as Format[]).map(f => [f.toUpperCase(), () => exportModel(items.filter(i => !i.hidden), f).catch(fail("Export failed"))] as [string, () => unknown])];

  return <div className="ed" dir="ltr">
    <main
      onPointerDownCapture={e => {
        cancelPress(); hit.current = null;
        if (!e.isPrimary || (e.target as Element).tagName !== "CANVAS") return;
        const x = e.clientX, y = e.clientY;
        press.current = { x, y, timer: window.setTimeout(() => {
          if (dragging.current) return;
          if (hit.current) setSelected(hit.current);
          navigator.vibrate?.(15);
          setMenu({ id: hit.current, x: Math.min(Math.max(x, 138), innerWidth - 138), y: Math.min(Math.max(y, 138), innerHeight - 138) });
        }, 420) };
      }}
      onPointerMove={e => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress(); }}
      onPointerUp={cancelPress} onPointerCancel={cancelPress}>
      <Canvas shadows camera={{ position: [4, 3, 5], fov: 32 }} dpr={[1, 2]} onPointerMissed={() => { if (!dragging.current && !menu) setSelected(null); }}>
        <Studio look={look} shadowKey={h.doc} />
        <Capture api={shooter} />
        {look === "edit" && <group userData={{ helper: true }}><Grid infiniteGrid cellSize={0.25} sectionSize={1} cellColor="#3a3f47" sectionColor="#59606b" fadeDistance={30} position={[0, -0.001, 0]} /></group>}
        <group name="model">
        {items.map(o => o.id === selected && draft ? { ...o, ...draft } : o).filter(o => !o.hidden).map(i => <mesh key={i.id} ref={i.id === selected ? setMesh : undefined} geometry={geometryOf(i)} castShadow receiveShadow
          name={i.id} position={i.position} rotation={rad(i.rotation)} scale={i.scale}
          onClick={e => { e.stopPropagation(); if (e.delta < 8) setSelected(i.id); }}
          onPointerDown={e => { e.stopPropagation(); hit.current = i.id; }}>
          <meshPhysicalMaterial {...materialProps(i)} />
          {i.id === selected && <Outlines thickness={0.025} color="#5aa0ff" />}
        </mesh>)}
        </group>
        {item && !item.hidden && !item.locked && mesh && <TransformControls object={mesh} mode={mode} size={1}
          translationSnap={snap ? 0.25 : null} rotationSnap={snap ? Math.PI / 12 : null} scaleSnap={snap ? 0.25 : null}
          onMouseDown={() => { dragging.current = true; cancelPress(); }}
          onMouseUp={() => {
            const v = field === "rotation" ? mesh.rotation.toArray().slice(0, 3).map(n => THREE.MathUtils.radToDeg(n as number)) : mesh[field].toArray();
            patch({ [field]: (v as number[]).map(round) as Vec });
            setTimeout(() => { dragging.current = false; });
          }} />}
        <OrbitControls makeDefault enabled={!menu} />
      </Canvas>
      <nav className="isle top">
        <button aria-label="Undo" onClick={() => change(undo)} disabled={!h.past.length}><Undo2 /></button>
        <button aria-label="Redo" onClick={() => change(redo)} disabled={!h.future.length}><Redo2 /></button>
        <button aria-label="Lighting" onClick={() => setLook(l => l === "edit" ? "dark" : l === "dark" ? "light" : "edit")}><Sun /></button>
        <button aria-label="Fit" onClick={() => shooter.current?.frame()}><Maximize /></button>
        <button aria-label="Export" onClick={() => setSheet(sheet === "out" ? "" : "out")} disabled={!items.length}><Share /></button>
      </nav>
      <nav className="isle views">{([["Front", [0, 0, 1]], ["Right", [1, 0, 0]], ["Top", [0, 1, 0.001]], ["Iso", [1, 0.8, 1]]] as [string, [number, number, number]][]).map(([n, d]) =>
        <button key={n} onClick={() => shooter.current?.frame(d)}>{n}</button>)}</nav>
      <button className="handle l" aria-expanded={left} aria-label="Scene panel" onClick={() => open("left")}><Layers /></button>
      <button className="handle r" aria-expanded={right} aria-label="Inspector panel" onClick={() => open("right")}><Palette /></button>

      <aside className={`panel l ${left ? "on" : ""}`}>
        <header><strong>Scene</strong><button onClick={() => setLeft(false)}>Hide</button></header>
        {!items.length && <span>No objects yet.</span>}
        {items.map(i => <div key={i.id} className={`obj ${i.id === selected ? "sel" : ""}`}>
          {i.id === selected
            ? <input key={i.name} aria-label="Name" defaultValue={i.name} onBlur={e => { const n = e.target.value.trim(); if (n && n !== i.name) edit(i.id, { name: n }); }} />
            : <button onClick={() => setSelected(i.id)}>{i.name}</button>}
          <small>{NAMES[i.kind]}</small>
          <button aria-label={i.hidden ? "Show" : "Hide"} onClick={() => edit(i.id, { hidden: !i.hidden })}>{i.hidden ? <EyeOff /> : <Eye />}</button>
          <button aria-label="Duplicate" onClick={() => duplicate(i)}><Copy /></button>
          <button aria-label="Delete" disabled={i.locked} onClick={() => remove(i.id)}><Trash2 /></button>
        </div>)}
      </aside>

      <aside className={`panel r ${right ? "on" : ""}`}>
        <header><strong>{item?.name ?? "Inspector"}</strong><button onClick={() => setRight(false)}>Hide</button></header>
        {!item ? <span>Tap an object to edit it.</span> : <>
          {([["Transform", ["position", "rotation", "scale"]], ["Dimensions", ["size"]]] as [string, string[]][]).map(([title, keys]) =>
            <details key={title} open><summary>{title}</summary>{keys.map(k => <div className="grid" key={k}>{[0, 1, 2].map(n => shown(k + n))}</div>)}</details>)}
          {item.kind === "torus" && <details open><summary>Geometry</summary><div className="grid">{shown("ring")}{shown("tube")}</div></details>}
          <details open><summary>Material</summary><input type="color" aria-label="Color" value={item.color} disabled={item.locked} onChange={e => patch({ color: e.target.value })} />
            <div className="grid">{MATERIAL.map(m => shown(m[0]))}</div></details>
          <details open><summary>Visibility</summary><div className="grid">
            <button onClick={() => patch({ hidden: !item.hidden })}>{item.hidden ? "Show" : "Hide"}</button>
            <button onClick={() => patch({ locked: !item.locked })}>{item.locked ? <Unlock /> : <Lock />}{item.locked ? "Unlock" : "Lock"}</button>
          </div></details>
        </>}
      </aside>

      <div className="dock">
        {sheet === "add" && <div className="isle wrap">{SHAPES.map(k => <button key={k} onClick={() => make(k)}>{NAMES[k]}</button>)}</div>}
        {sheet === "out" && <div className="isle wrap">{outputs.map(([label, run]) => <button key={label} onClick={() => { setSheet(""); run(); }}>{label}</button>)}</div>}
        {item && prop && <div className="isle card">
          <Ruler key={item.id + active} label={prop.label} value={live ?? prop.value}
            step={prop.step} snap={snap ? prop.snap : null} min={prop.min} max={prop.max}
            onPreview={n => { setLive(n); setDraft(prop.make(n)); }} onCommit={n => { setDraft(null); setLive(null); patch(prop.make(n)); }} onCancel={() => { setDraft(null); setLive(null); }} />
        </div>}
        {item && prop && <div className="isle">
          {MODES.map(([m, label]) => <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>{label}</button>)}
          {[0, 1, 2].map(k => <button key={k} className={`axis ${AXES[k]}`} aria-pressed={active === field + k} onClick={() => setActive(field + k)}>{AXES[k]}</button>)}
          <button aria-label="Snap" aria-pressed={snap} onClick={() => setSnap(!snap)}><Magnet /></button>
        </div>}
        <div className="isle">
          <button onClick={() => setSheet(sheet === "add" ? "" : "add")}>+ Create</button>
          <button onClick={() => setCoding(true)}><Code2 />Code</button>
          {item && <button onClick={() => setSelected(null)}><Check />Done</button>}
        </div>
      </div>
    </main>
    {menu && <Radial x={menu.x} y={menu.y} actions={actions} onClose={() => setMenu(null)} />}
    {error && <p role="alert">{error}</p>}
    {coding && <CodePanel onClose={() => setCoding(false)} onDone={(parts, replace) => {
      save(replace ? parts : [...items, ...parts]); setSelected(null); setCoding(false); setFit(n => n + 1);
      setLook(l => (l === "edit" ? "dark" : l));
    }} />}
  </div>;
}
