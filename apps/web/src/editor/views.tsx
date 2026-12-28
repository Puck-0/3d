// Saved cameras and key-light controls. Both live in the scene document.
import { useThree } from "@react-three/fiber";
import { useState, type ComponentType, type MutableRefObject } from "react";
import * as THREE from "three";
import type { Camera, Doc, Light, Vec } from "./doc";

export type CameraApi = { read: () => Omit<Camera, "id" | "name">; apply: (c: Camera) => void };

export function Cameras({ api }: { api: MutableRefObject<CameraApi | null> }) {
  const get = useThree(s => s.get);
  api.current = {
    read: () => {
      const { camera, controls } = get();
      const target = (controls as unknown as { target: THREE.Vector3 }).target;
      return { position: camera.position.toArray() as Vec, target: target.toArray() as Vec, fov: (camera as THREE.PerspectiveCamera).fov };
    },
    apply: c => {
      const { camera, controls } = get();
      const orbit = controls as unknown as { target: THREE.Vector3; update: () => void };
      camera.position.set(...c.position); orbit.target.set(...c.target);
      (camera as THREE.PerspectiveCamera).fov = c.fov; camera.updateProjectionMatrix(); orbit.update();
    },
  };
  return null;
}

type Props = { doc: Doc; api: MutableRefObject<CameraApi | null>; onChange: (p: Partial<Doc>) => void; onLive: (l: Light | null) => void;
  Num: ComponentType<{ value: number; onSet: (n: number) => void }> };

export type Pick = (x: number, y: number) => string | null;
/** Finds the part under a screen point. */
export function Picker({ api }: { api: MutableRefObject<Pick | null> }) {
  const get = useThree(s => s.get);
  api.current = (x, y) => {
    const { camera, gl, scene } = get();
    const r = gl.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera);
    const model = scene.getObjectByName("model");
    for (const hit of model ? ray.intersectObject(model, true) : []) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.id) return o.userData.id as string;
    }
    return null;
  };
  return null;
}

export function ViewPanel({ doc, api, onChange, onLive, Num }: Props) {
  const cameras = doc.cameras ?? [];
  const light: Light = doc.light ?? { sun: 1.7, angle: 51 };
  const [draft, setDraft] = useState<Light | null>(null);
  const shown = draft ?? light;
  const keep = (next: Light) => { setDraft(null); onLive(null); if (next.sun !== light.sun || next.angle !== light.angle) onChange({ light: next }); };
  const slider = (label: string, key: keyof Light, max: number, step: number) => {
    const end = () => { if (draft) keep(draft); };
    return <div className="light">{label}
      <input type="range" aria-label={label} min={0} max={max} step={step} value={shown[key]}
        onChange={e => { const n = { ...light, [key]: Number(e.target.value) }; setDraft(n); onLive(n); }}
        onPointerUp={end} onPointerCancel={end} onKeyUp={end} onBlur={end} />
      <Num value={shown[key]} onSet={n => keep({ ...light, [key]: Math.min(max, Math.max(0, n)) })} />
    </div>;
  };
  return <>
    {slider("Sun", "sun", 4, 0.1)}
    {slider("Angle", "angle", 360, 5)}
    <div className="row"><button onClick={() => onChange({ cameras: [...cameras, { id: Date.now().toString(36), name: `Camera ${cameras.length + 1}`, ...api.current!.read() }] })}>Save current view</button></div>
    {cameras.map(c => <div key={c.id} className="row camera">
      <input key={c.name} aria-label="View name" defaultValue={c.name} onBlur={e => { const name = e.target.value.trim(); if (name && name !== c.name) onChange({ cameras: cameras.map(x => x.id === c.id ? { ...x, name } : x) }); else e.target.value = c.name; }} />
      <button onClick={() => api.current?.apply(c)}>Restore</button>
      <button onClick={() => onChange({ cameras: cameras.filter(x => x.id !== c.id) })}>Delete</button>
    </div>)}
  </>;
}
