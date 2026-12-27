import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { Kind, Item, Vec, History, NAMES, empty, commit, undo, redo, create, parse } from "./doc";
import "./editor.css";

const KEY = "studio.scene.v1";
const geometry: Record<Kind, THREE.BufferGeometry> = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 32, 20),
  cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 32),
  cone: new THREE.ConeGeometry(0.5, 1, 32),
  torus: new THREE.TorusGeometry(0.35, 0.15, 16, 40),
  plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
};
const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
const round = (n: number) => Math.round(n * 1000) / 1000;
type Mode = "translate" | "rotate" | "scale";
const MODES: [Mode, string, "position" | "rotation" | "scale"][] = [["translate", "تحريك", "position"], ["rotate", "تدوير", "rotation"], ["scale", "المقاس", "scale"]];

function load(): { h: History; error: string } {
  try { return { h: { ...empty(), doc: parse(localStorage.getItem(KEY)) }, error: "" }; }
  catch { return { h: empty(), error: "تعذّرت قراءة المشروع المحفوظ. لن يُستبدل حتى تضيف أو تعدّل شيئًا." }; }
}

async function exportGLB(items: Item[]) {
  const scene = new THREE.Scene();
  for (const i of items) {
    const m = new THREE.Mesh(geometry[i.kind], new THREE.MeshStandardMaterial({ color: i.color }));
    m.name = i.name; m.position.set(...i.position); m.rotation.set(...rad(i.rotation)); m.scale.set(...i.scale);
    scene.add(m);
  }
  const data = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
  const file = new File([data], "scene.glb", { type: "model/gltf-binary" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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
  const dragging = useRef(false);
  const touched = useRef(false);
  const items = h.doc.items;
  const item = items.find(i => i.id === selected);
  const field = MODES.find(m => m[0] === mode)![2];

  useEffect(() => {
    if (!touched.current) return;
    try { localStorage.setItem(KEY, JSON.stringify(h.doc)); setError(""); }
    catch { setError("تعذّر الحفظ: مساحة التخزين ممتلئة."); }
  }, [h.doc]);

  const change = (f: (h: History) => History) => { touched.current = true; setH(f); };
  const save = (next: Item[]) => change(x => commit(x, next));
  const patch = (p: Partial<Item>) => save(items.map(i => i.id === selected ? { ...i, ...p } : i));
  const add = (i: Item) => { save([...items, i]); setSelected(i.id); };

  return <div className="ed" dir="rtl">
    <header>
      <button onClick={() => change(undo)} disabled={!h.past.length}>تراجع</button>
      <button onClick={() => change(redo)} disabled={!h.future.length}>إعادة</button>
      <button onClick={() => exportGLB(items).catch(e => e.name !== "AbortError" && setError("فشل تصدير GLB"))} disabled={!items.length}>تصدير GLB</button>
      <button onClick={onAI}>توليد بالذكاء</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <main>
      <Canvas camera={{ position: [4, 3, 5], fov: 45 }} onPointerMissed={() => { if (!dragging.current) setSelected(null); }}>
        <color attach="background" args={["#23262b"]} />
        <hemisphereLight args={["#ffffff", "#333844", 1.6]} />
        <directionalLight position={[5, 8, 3]} intensity={1.8} />
        <Grid infiniteGrid cellSize={0.25} sectionSize={1} cellColor="#3a3f47" sectionColor="#59606b" fadeDistance={30} position={[0, -0.001, 0]} />
        {items.map(i => <mesh key={i.id} ref={i.id === selected ? setMesh : undefined} geometry={geometry[i.kind]}
          position={i.position} rotation={rad(i.rotation)} scale={i.scale}
          onClick={e => { e.stopPropagation(); if (e.delta < 8) setSelected(i.id); }}>
          <meshStandardMaterial color={i.color} side={THREE.DoubleSide} emissive={i.id === selected ? "#7a4a00" : "#000000"} />
        </mesh>)}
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
          <button aria-pressed={snap} onClick={() => setSnap(!snap)}>التقاط</button>
        </div>
        <div className="row" dir="ltr">
          {(["X", "Y", "Z"] as const).map((axis, k) => <label key={item.id + field + axis}>{axis}
            <Num value={item[field][k]} onSet={n => { const v = [...item[field]] as Vec; v[k] = n; patch({ [field]: v }); }} /></label>)}
        </div>
        <div className="row">
          <input type="color" aria-label="اللون" value={item.color} onChange={e => patch({ color: e.target.value })} />
          <button onClick={() => add({ ...item, id: create(item.kind, items.length).id, name: item.name + " نسخة", position: [item.position[0] + 0.5, item.position[1], item.position[2]] })}>تكرار</button>
          <button onClick={() => { save(items.filter(i => i.id !== item.id)); setSelected(null); }}>حذف</button>
          <button onClick={() => setSelected(null)}>تم</button>
        </div>
      </> : <div className="row">
        {(Object.keys(NAMES) as Kind[]).map(k => <button key={k} onClick={() => add(create(k, items.length + 1))}>{NAMES[k]}</button>)}
      </div>}
    </footer>
  </div>;
}
