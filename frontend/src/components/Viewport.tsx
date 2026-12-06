import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Bounds, Environment, Grid, OrbitControls, useGLTF } from "@react-three/drei";
import { Maximize, Minimize, Grid3x3, RotateCcw, Box } from "lucide-react";
import * as THREE from "three";

const LIGHTS = ["studio", "city", "warehouse", "sunset", "dawn"] as const;
const BGS: Record<string, string> = { Charcoal: "#15171c", Mid: "#2b3039", Light: "#c9ced8" };

function Model({ url, wireframe }: { url: string; wireframe: boolean }) {
  const gltf = useGLTF(url);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);
  useEffect(() => {
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (m) (Array.isArray(m) ? m : [m]).forEach(x => ((x as THREE.MeshStandardMaterial).wireframe = wireframe));
    });
  }, [scene, wireframe]);
  return <primitive object={scene} />;
}

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(p: { resetKey: string }) { if (p.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false }); }
  render() { return this.state.failed ? <Msg tone="bad">The model file could not be loaded.</Msg> : this.props.children; }
}

export function Msg({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "bad" | "warn" }) {
  return <div className={`absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-${tone}`}><p className="max-w-sm">{children}</p></div>;
}

export default function Viewport({ glbUrl, overlay }: { glbUrl: string | null; overlay: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [wire, setWire] = useState(false), [grid, setGrid] = useState(true), [full, setFull] = useState(false);
  const [light, setLight] = useState<(typeof LIGHTS)[number]>("studio");
  const [bg, setBg] = useState("Charcoal"), [fit, setFit] = useState(0);
  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h); return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  return (
    <div ref={wrap} className="relative h-full w-full" style={{ background: BGS[bg] }}>
      {glbUrl && (
        <Boundary resetKey={glbUrl}>
          <Canvas camera={{ position: [2.5, 1.8, 3.2], fov: 40 }} dpr={[1, 2]} gl={{ preserveDrawingBuffer: false }}>
            <Suspense fallback={null}>
              <Environment preset={light} />
              <Bounds key={`${glbUrl}-${fit}`} fit clip observe margin={1.3}><Model url={glbUrl} wireframe={wire} /></Bounds>
            </Suspense>
            {grid && <Grid infiniteGrid fadeDistance={20} cellColor="#3a4150" sectionColor="#566075" position={[0, -0.001, 0]} />}
            <OrbitControls makeDefault enableDamping />
          </Canvas>
        </Boundary>
      )}
      {overlay}
      {glbUrl && (
        <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
          <button className="btn !px-2" aria-label="Fit to view" title="Fit to view" onClick={() => setFit(f => f + 1)}><RotateCcw size={15} /></button>
          <button className="btn !px-2" aria-pressed={wire} aria-label="Wireframe" title="Wireframe" onClick={() => setWire(w => !w)}><Box size={15} className={wire ? "text-accent" : ""} /></button>
          <button className="btn !px-2" aria-pressed={grid} aria-label="Grid" title="Grid" onClick={() => setGrid(g => !g)}><Grid3x3 size={15} className={grid ? "text-accent" : ""} /></button>
          <select aria-label="Lighting" value={light} onChange={e => setLight(e.target.value as typeof light)}>{LIGHTS.map(l => <option key={l}>{l}</option>)}</select>
          <select aria-label="Background" value={bg} onChange={e => setBg(e.target.value)}>{Object.keys(BGS).map(b => <option key={b}>{b}</option>)}</select>
          <button className="btn !px-2" aria-label="Fullscreen" title="Fullscreen"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())}>
            {full ? <Minimize size={15} /> : <Maximize size={15} />}</button>
        </div>
      )}
    </div>
  );
}
