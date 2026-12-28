import { retarget } from "./retarget";
import { EditTools } from "./EditTools";
import { load, KEY } from "./storage";
import { ScenePanel } from "./ScenePanel";
import { Inspector } from "./Inspector";
import { Scrub } from "./Scrub";
import { Box, Circle, Cone, Cylinder, Torus, Square, SlidersHorizontal } from "lucide-react";
import { Parts } from "./Parts";
import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Kind, Item, Vec, History, NAMES, commit, undo, redo, create, parse, settings } from "./doc";
import { Modifiers } from "./Modifiers";
import { check, NO_DEFORM } from "./deform";
import { geometryOf } from "./geo";
import { Cameras, ViewPanel, type CameraApi } from "./views";
import { remove, reparent, visible, duplicate, movePivot, world, wrap } from "./tree";
import "./editor.css";
import CodePanel from "../code/CodePanel";
import { Studio, Capture, LOOKS, type Look, type Shooter } from "./studio";
import { exportModel, sceneOf, saveFile, type Format } from "./export";

const WORKSPACES = ["Modeling", "Geometry", "Materials", "Studio", "Code", "From Photos"] as const;
type Workspace = typeof WORKSPACES[number];
const MATERIAL = [["metalness", 0, 1], ["roughness", 0.65, 1], ["clearcoat", 0, 1], ["opacity", 1, 1], ["glow", 0, 4]] as const;
const SHAPES = { box: Box, sphere: Circle, cylinder: Cylinder, cone: Cone, torus: Torus, plane: Square };
const STEPS = { position: 0.05, rotation: 1, scale: 0.05 };
const PRECISION = { Fine: 0.2, Normal: 1, Coarse: 5 };
const round = (n: number) => Math.round(n * 1000) / 1000;
type Mode = "translate" | "rotate" | "scale";
const MODES: [Mode, string, "position" | "rotation" | "scale"][] = [["translate", "Move", "position"], ["rotate", "Rotate", "rotation"], ["scale", "Scale", "scale"]];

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
  const [selectOnly, setSelectOnly] = useState(false);
  const [precision, setPrecision] = useState<keyof typeof PRECISION>("Normal");
  const [snap, setSnap] = useState(true);
  const [mesh, setMesh] = useState<THREE.Object3D | null>(null);
  const [coding, setCoding] = useState(false);
  const [look, setLook] = useState<Look>(() => (start.h.doc.items.length ? "dark" : "edit"));
  const [fit, setFit] = useState(0);
  const [pivot, setPivot] = useState(false);
  const cams = useRef<CameraApi | null>(null);
  const [viewing, setViewing] = useState(false);
  const [faceMode, setFaceMode] = useState(false);
  const [face, setFace] = useState<{ at: Vec; normal: Vec } | null>(null);
  const [preview, setPreview] = useState<Partial<Item> | null>(null);
  const [edgeMode, setEdgeMode] = useState(false);
  const [props, setProps] = useState(false);
  const [ws, setWs] = useState<Workspace>("Modeling");
  const keepPick = useRef(false);
  useEffect(() => { if (keepPick.current) keepPick.current = false; else setFace(null); }, [selected, faceMode, edgeMode, h.doc]);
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
  const open = (f?: File) => f?.text().then(t => { const doc = parse(t); change(x => ({ past: [...x.past, x.doc], doc, future: [] })); setSelected(null); setFit(n => n + 1); setError(""); }).catch(fail("Open failed"));
  const add = (i: Item) => { save([...items, i]); setSelected(i.id); };

  // World-space centre of a part and its children.
  const centre = (id: string) => {
    let found: THREE.Object3D | undefined;
    sceneOf(items.map(i => ({ ...i, hidden: false }))).traverse(o => { if (o.userData.id === id) found = o; });
    const box = new THREE.Box3().setFromObject(found!);
    return box.isEmpty() ? found!.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
  };
  const go = (w: Workspace) => {
    if (w === "Code") return setCoding(true);
    if (w === "From Photos") return onAI();
    setWs(w);
    if (w !== "Geometry") { setFaceMode(false); setEdgeMode(false); setPreview(null); }
    setViewing(w === "Studio");
    if (w === "Studio") setLook(l => (l === "edit" ? "dark" : l));
    else if (ws === "Studio") setLook("edit");
  };
  const actions = item && !item.locked && <>
          <button onClick={() => { let n = 0; const copy = duplicate(items, item.id, () => create(item.kind, items.length + n++).id); save([...items, ...copy]); setSelected(copy.find(c => !copy.some(p => p.id === c.parent))!.id); }}>Duplicate</button>
          <button onClick={() => { try { const g = create("group", items.length + 1); save(wrap(items, item.id, g, centre(item.id))); setSelected(g.id); } catch (e) { fail("Group failed")(e as Error); } }}>Group</button>
          {item.kind === "group" && <>
            <button aria-pressed={pivot} onClick={() => { setPivot(!pivot); setMode("translate"); }}>Move pivot</button>
            <button onClick={() => { const p = items.find(i => i.id === item.parent); const c = centre(item.id); if (p) c.applyMatrix4(world(items, p).invert()); save(movePivot(items, item.id, c.toArray() as Vec)); }}>Center pivot</button>
          </>}
          <button onClick={() => { try { save(remove(items, item.id)); setSelected(null); } catch (e) { fail("Delete failed")(e as Error); } }}>Delete</button>
  </>;
  const meshReport = () => { if (!item) return; const r = check(geometryOf(item)); setError(`Mesh: ${r.triangles} triangles, ${r.open} open edges, ${r.nonManifold} non-manifold, ${r.degenerate} degenerate`); };
  return <div className="ed" dir="ltr">
    <header>
      <details className="menu" onClick={e => { if ((e.target as HTMLElement).closest("button")) e.currentTarget.open = false; }}>
        <summary>Menu</summary>
        <div>
          <button onClick={() => saveFile(new Blob([JSON.stringify(h.doc)]), "project.json", "application/json").catch(fail("Save failed"))}>Save</button>
          <label role="button">Open<input type="file" accept=".json,application/json" hidden onChange={e => { open(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <button onClick={() => picture("photo")} disabled={!items.length}>Photo</button>
          <button onClick={() => picture("review")} disabled={!items.length}>4 views</button>
          {(["glb", "obj", "stl"] as Format[]).map(f => <button key={f} disabled={!items.length} onClick={() => exportModel(items, f).catch(fail("Export failed"))}>{f.toUpperCase()}</button>)}
        </div>
      </details>
      <span className="grow" />
      <button onClick={() => change(undo)} disabled={!h.past.length}>Undo</button>
      <button onClick={() => change(redo)} disabled={!h.future.length}>Redo</button>
      <button onClick={() => shooter.current?.frame()} disabled={!items.length}>Fit</button>
      <button aria-pressed={outline} onClick={() => setOutline(!outline)}>Scene</button>
      <button aria-pressed={props} disabled={!item} aria-label="Properties" title="Properties" onClick={() => setProps(!props)}><SlidersHorizontal size={18} /></button>
    </header>
    <nav className="tabs" aria-label="Workspace">
      {WORKSPACES.map(w => <button key={w} aria-current={ws === w ? "page" : undefined} onClick={() => go(w)}>{w}</button>)}
    </nav>
    {error && <p role="alert">{error}</p>}
    {coding && <CodePanel onClose={() => setCoding(false)} onDone={(parts, replace) => {
      save(replace ? parts : [...items, ...parts]); setSelected(null); setCoding(false); setFit(n => n + 1);
      setLook(l => (l === "edit" ? "dark" : l));
    }} />}
    <div className="stage">
    <main>
      <Canvas shadows camera={{ position: [4, 3, 5], fov: 32 }} dpr={[1, 2]} onPointerMissed={() => { if (!dragging.current) setSelected(null); }}>
        <Studio look={look} shadowKey={h.doc} light={h.doc.light} />
        <Cameras api={cams} />
        <Capture api={shooter} />
        {look === "edit" && <group userData={{ helper: true }}><Grid infiniteGrid cellSize={0.25} sectionSize={1} cellColor="#3a3f47" sectionColor="#59606b" fadeDistance={30} position={[0, -0.001, 0]} /></group>}
        <group name="model">
        <Parts items={preview ? items.map(i => i.id === selected ? { ...i, ...preview } : i) : items} selected={selected} setObject={setMesh} onSelect={setSelected} face={preview || (faceMode ? item?.draft?.face : item?.draft?.bevel) ? null : face} edit={faceMode ? "face" : edgeMode ? "edge" : null} onFace={faceMode || edgeMode ? (at, normal) => {
          const bake = item && !preview ? retarget(item, faceMode ? "face" : "edge", geometryOf(item), at, normal) : null;
          if (bake) { keepPick.current = true; patch(bake); }
          setFace({ at, normal });
        } : undefined} />
        </group>
        {item && !selectOnly && shown.includes(item) && !item.locked && !faceMode && !edgeMode && mesh && <TransformControls object={mesh} mode={mode} size={1.3}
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
    {outline && <ScenePanel items={items} selected={selected} onSelect={setSelected} set={set} />}
    {props && item && <Inspector items={items} item={item} patch={patch} Num={Num} check={meshReport} actions={<div className="row wrap">{actions}</div>}
      transform={(f, v) => { if (pivot && item.kind === "group" && f === "position") save(movePivot(items, item.id, v)); else patch({ [f]: v }); }}
      parent={id => { try { save(reparent(items, item.id, id)); setError(""); } catch (e) { fail("Parent")(e as Error); } }} />}
    </div>
    {viewing && <ViewPanel doc={h.doc} api={cams} onChange={p => change(x => settings(x, p))} />}
    <footer>
      {ws === "Studio" ? <div className="row">
        {(Object.keys(LOOKS) as Look[]).map(l => <button key={l} aria-pressed={look === l} onClick={() => setLook(l)}>{LOOKS[l].name}</button>)}
        <button disabled={!items.length} onClick={() => picture("photo")}>Snapshot</button>
        <button disabled={!items.length} onClick={() => picture("review")}>Four views</button>
      </div> : item?.locked ? <div className="row">{item.name} is locked</div> : item ? <>
        {ws === "Modeling" && <>
        <div className="row">
          <button aria-pressed={selectOnly} onClick={() => setSelectOnly(true)}>Select</button>
          {MODES.map(([m, label]) => <button key={m} aria-pressed={!selectOnly && mode === m} onClick={() => { setMode(m); setSelectOnly(false); }}>{label}</button>)}
          <button aria-pressed={snap} onClick={() => setSnap(!snap)}>Snap</button>
        </div>
        <div className="row" dir="ltr">
          {(["X", "Y", "Z"] as const).map((axis, k) => {
            const at = (n: number) => { const v = [...item[field]] as Vec; v[k] = n; return v; };
            const moving = pivot && item.kind === "group" && field === "position";
            return <Scrub key={item.id + field + axis} label={axis} className={"axis" + k} Num={Num} value={item[field][k]}
              step={STEPS[field] * PRECISION[precision]} min={field === "scale" ? 0.01 : undefined}
              onLive={moving ? undefined : n => setPreview(n === null ? null : { [field]: at(n) })}
              onSet={n => { if (moving) save(movePivot(items, item.id, at(n))); else patch({ [field]: at(n) }); }} />;
          })}
        </div>
        <div className="row">
          {(Object.keys(PRECISION) as (keyof typeof PRECISION)[]).map(k => <button key={k} aria-pressed={precision === k} onClick={() => setPrecision(k)}>{k}</button>)}
          <button onClick={() => { const v = (field === "scale" ? [1, 1, 1] : [0, 0, 0]) as Vec; if (pivot && item.kind === "group" && field === "position") save(movePivot(items, item.id, v)); else patch({ [field]: v }); }}>Reset</button>
        </div>
        </>}
        {ws === "Geometry" && <>
        {item.kind !== "group" && <div className="row">
          {(["twist", "taper", "bend"] as const).map(k => <label key={item.id + k}>{k}
            <Num value={item.deform?.[k] ?? 0} onSet={n => patch({ deform: { ...NO_DEFORM, ...item.deform, [k]: n } })} /></label>)}
          <button onClick={() => { const r = check(geometryOf(item)); setError(`Mesh: ${r.triangles} triangles, ${r.open} open edges, ${r.nonManifold} non-manifold, ${r.degenerate} degenerate`); }}>Check</button>
          {item.deform && <button onClick={() => patch({ deform: undefined })}>Reset shape</button>}
        </div>}
        {item.kind !== "group" && <div className="row">
          <button aria-pressed={faceMode} onClick={() => { if (!faceMode && (item.deform || item.mirror || item.array)) return setError("Face editing works before deform, mirror and array. Reset them first."); setFaceMode(!faceMode); setEdgeMode(false); }}>Face</button>
          <button aria-pressed={edgeMode} onClick={() => { if (!edgeMode && (item.deform || item.mirror || item.array)) return setError("Bevel works before deform, mirror and array. Reset them first."); setEdgeMode(!edgeMode); setFaceMode(false); }}>Edge</button>
        </div>}
        {(faceMode || edgeMode) && item.kind !== "group" && <EditTools key={item.id + faceMode} item={item} edit={faceMode ? "face" : "edge"} pick={face} preview={setPreview} save={patch} />}
        {item.kind !== "group" && <Modifiers item={item} triangles={(geometryOf(item).index?.count ?? geometryOf(item).getAttribute("position").count) / 3} patch={patch} fail={setError} Num={Num} />}
        </>}
        {ws === "Materials" && item.kind !== "group" && <div className="material">
          <label>Color<input type="color" value={item.color} onChange={e => patch({ color: e.target.value })} /></label>
          {MATERIAL.map(([k, initial, max]) => <label key={item.id + k + (item[k] ?? initial)}>{k[0].toUpperCase() + k.slice(1)}
            <input type="range" min={0} max={max} step={0.01} defaultValue={item[k] ?? initial}
              onPointerUp={e => patch({ [k]: Number(e.currentTarget.value) })} onKeyUp={e => patch({ [k]: Number(e.currentTarget.value) })} />
            <output>{round(item[k] ?? initial)}</output></label>)}
        </div>}
        <div className="row">
          {actions}
          <button onClick={() => setSelected(null)}>Done</button>
        </div>
      </> : <div className="row">
        {(["box", "sphere", "cylinder", "cone", "torus", "plane"] as Kind[]).map(k => <button key={k} onClick={() => add(create(k, items.length + 1))} className="shape">{(() => { const Icon = SHAPES[k as keyof typeof SHAPES]; return <Icon size={20} />; })()}{NAMES[k]}</button>)}
      </div>}
    </footer>
  </div>;
}
