// Saved cameras and key-light controls. Both live in the scene document.
import { useThree } from "@react-three/fiber";
import type { MutableRefObject } from "react";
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

export function ViewPanel({ doc, api, onChange, onLive }: { onLive: (l: Light | null) => void; doc: Doc; api: MutableRefObject<CameraApi | null>; onChange: (p: Partial<Doc>) => void }) {
  const cameras = doc.cameras ?? [];
  const light: Light = doc.light ?? { sun: 1.7, angle: 51 };
  const keep = (key: keyof Light, n: number) => { onLive(null); if (n !== light[key]) onChange({ light: { ...light, [key]: n } }); };
  const slider = (label: string, key: keyof Light, max: number, step: number) =>
    <label className="row">{label}<input key={light[key]} type="range" min={0} max={max} step={step} defaultValue={light[key]}
      onChange={e => onLive({ ...light, [key]: Number(e.target.value) })}
      onPointerUp={e => keep(key, Number(e.currentTarget.value))} onPointerCancel={e => keep(key, Number(e.currentTarget.value))}
      onKeyUp={e => keep(key, Number(e.currentTarget.value))} /></label>;
  return <div style={{ padding: 8, maxHeight: "30vh", overflow: "auto" }}>
    {slider("Sun", "sun", 4, 0.1)}
    {slider("Angle", "angle", 360, 5)}
    <button onClick={() => onChange({ cameras: [...cameras, { id: Date.now().toString(36), name: `Camera ${cameras.length + 1}`, ...api.current!.read() }] })}>Save camera</button>
    {cameras.map(c => <div key={c.id} className="row">
      <button onClick={() => api.current?.apply(c)}>{c.name}</button>
      <button onClick={() => onChange({ cameras: cameras.filter(x => x.id !== c.id) })}>Delete</button>
    </div>)}
  </div>;
}
