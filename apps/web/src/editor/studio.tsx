// Photo studio: offline softbox lighting, backdrops, framing and picture capture.
import { useEffect, useMemo, type MutableRefObject } from "react";
import { useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";

export type Look = "edit" | "dark" | "light";
export const LOOKS: Record<Look, { name: string; background: string }> = {
  edit: { name: "Edit view", background: "#23262b" },
  dark: { name: "Dark studio", background: "#2b2d31" },
  light: { name: "Light studio", background: "#eceef0" },
};

/** A room of soft boxes: long bright strips are what give glossy paint its flowing reflections. */
function softboxes(light: boolean) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(light ? "#9a9da3" : "#44474d") })));
  const panel = (w: number, h: number, power: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(14, 7, 2.1, 0, 11, 0);      // overhead
  panel(20, 1.6, 3.6, 0, 4, 10);    // right strip
  panel(20, 1.6, 2.6, 0, 3.5, -10); // left strip
  panel(5, 6, 2.0, 12, 4, 4);
  panel(24, 0.7, 1.2, 0, 1.2, 12);   // low strip along the sills       // front
  panel(3, 7, 2.6, -12, 5, -3);     // rear rim
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), new THREE.MeshBasicMaterial({ color: light ? "#b9bbc0" : "#3a3c40" }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3; room.add(floor);
  return room;
}

export function Studio({ look, shadowKey }: { look: Look; shadowKey: unknown }) {
  const { gl, scene } = useThree();
  // Contact shadows are drawn once per model change, so they need a new key whenever the document changes.
  const version = useMemo(() => ({ n: Math.random() }), [shadowKey, look]).n; // eslint-disable-line react-hooks/exhaustive-deps
  const room = useMemo(() => softboxes(look === "light"), [look]);
  useEffect(() => {
    const gen = new THREE.PMREMGenerator(gl), env = gen.fromScene(room, 0.035);
    scene.environment = env.texture;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    return () => { scene.environment = null; env.dispose(); gen.dispose(); };
  }, [gl, scene, room]);
  return <>
    <color attach="background" args={[LOOKS[look].background]} />
    {look !== "edit" && <>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
        <circleGeometry args={[60, 64]} />
        <shadowMaterial transparent opacity={look === "light" ? 0.16 : 0.3} />
      </mesh>
    </>}
    <directionalLight position={[5, 8, 4]} intensity={1.7} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.02}
      shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
    <directionalLight position={[-6, 3, -4]} intensity={0.5} color="#bcd0ff" />
    {look !== "edit" && <ContactShadows key={version} frames={1} position={[0, 0.002, 0]} scale={14} resolution={1024} blur={2.2} far={2} opacity={look === "light" ? 0.55 : 0.75} />}
  </>;
}

const VIEWS: [number, number, number][] = [[1, 0.3, 0.9], [0, 0.06, 1], [-1, 0.42, -0.9], [0.02, 1, 0.02]];
export type Shooter = { frame(dir?: [number, number, number], id?: string): void; photo(): Promise<Blob>; review(): Promise<Blob> };
type Orbit = { target: THREE.Vector3; update(): void };

function aim(camera: THREE.PerspectiveCamera, box: THREE.Box3, dir: [number, number, number], aspect: number) {
  const centre = box.getCenter(new THREE.Vector3()), view = new THREE.Vector3(...dir).normalize();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), view).normalize(), up = new THREE.Vector3().crossVectors(view, right);
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * aspect;
  let distance = 0.1;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(centre);
    distance = Math.max(distance, p.dot(view) + Math.max(Math.abs(p.dot(right)) / tanH, Math.abs(p.dot(up)) / tanV) * 1.08);
  }
  camera.position.copy(centre).addScaledVector(view, distance);
  camera.lookAt(centre);
  return centre;
}

/** Gives the page buttons access to the camera and renderer. */
export function Capture({ api }: { api: MutableRefObject<Shooter | null> }) {
  const get = useThree(s => s.get);
  useEffect(() => {
    const bounds = (id?: string) => {
      const box = new THREE.Box3(), all = get().scene.getObjectByName("model"), one = id ? all?.getObjectByName(id) : undefined;
      if (one) return box.setFromObject(one, true);
      const model = all;
      if (model?.children.length) box.setFromObject(model, true); else box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
      return box;
    };
    // Renders off-screen size, copies synchronously, then restores the live view.
    const shoot = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D, render: (dir: [number, number, number] | null, x: number, y: number, w: number, h: number) => void) => void) => {
      const { gl, scene, camera } = get();
      const cam = camera as THREE.PerspectiveCamera, size = gl.getSize(new THREE.Vector2()), ratio = gl.getPixelRatio();
      const keep = { position: cam.position.clone(), quaternion: cam.quaternion.clone(), aspect: cam.aspect };
      const hidden = scene.children.filter(o => o.userData.helper || o.type === "Object3D" && o.visible && "isTransformControls" in o);
      hidden.forEach(o => (o.visible = false));
      const out = document.createElement("canvas");
      out.width = width; out.height = height;
      const ctx = out.getContext("2d")!;
      paint(ctx, (dir, x, y, w, h) => {
        gl.setPixelRatio(1); gl.setSize(w, h, false);
        cam.aspect = w / h; cam.updateProjectionMatrix();
        cam.position.copy(keep.position); cam.quaternion.copy(keep.quaternion);
        if (dir) aim(cam, bounds(), dir, w / h);
        gl.render(scene, cam);
        ctx.drawImage(gl.domElement, x, y, w, h);
      });
      hidden.forEach(o => (o.visible = true));
      gl.setPixelRatio(ratio); gl.setSize(size.x, size.y, false);
      cam.aspect = keep.aspect; cam.position.copy(keep.position); cam.quaternion.copy(keep.quaternion); cam.updateProjectionMatrix();
      gl.render(scene, cam);
      return new Promise<Blob>((ok, fail) => out.toBlob(b => b ? ok(b) : fail(new Error("Could not create the image")), "image/png"));
    };
    api.current = {
      frame(dir = VIEWS[0], id) {
        const { camera, controls, size } = get();
        const centre = aim(camera as THREE.PerspectiveCamera, bounds(id), dir, size.width / size.height);
        const orbit = controls as unknown as Orbit | null;
        if (orbit) { orbit.target.copy(centre); orbit.update(); }
      },
      // Keeps the current viewing direction and fills the picture with the model.
      photo: () => {
        const dir = get().camera.position.clone().sub(bounds().getCenter(new THREE.Vector3())).normalize();
        return shoot(2560, 1600, (_, render) => render(dir.toArray() as [number, number, number], 0, 0, 2560, 1600));
      },
      review: () => shoot(1600, 1000, (ctx, render) => {
        VIEWS.forEach((v, i) => render(v, (i % 2) * 800, Math.floor(i / 2) * 500, 800, 500));
        ctx.strokeStyle = "#f0a328"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(800, 0); ctx.lineTo(800, 1000); ctx.moveTo(0, 500); ctx.lineTo(1600, 500); ctx.stroke();
      }),
    };
    return () => { api.current = null; };
  }, [api, get]);
  return null;
}
