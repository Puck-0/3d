// Scene document: the single source of truth. Rendering and export are built from it.
export type Kind = "box" | "sphere" | "cylinder" | "cone" | "torus" | "plane" | "rbox" | "lathe" | "tube" | "extrude" | "loft"
  | "skin" | "prism" | "sweep" | "subd" | "hull" | "bool" | "mirror" | "radial" | "drape" | "nurbs";
export type Vec = [number, number, number];
export type Item = { id: string; kind: Kind; name: string; position: Vec; rotation: Vec; scale: Vec; color: string; params?: unknown[]; metalness?: number; roughness?: number; clearcoat?: number; opacity?: number; mat?: string; glow?: number; hidden?: boolean; locked?: boolean };
export type Doc = { version: 1; items: Item[] };
export type History = { past: Doc[]; doc: Doc; future: Doc[] };

export const NAMES: Record<Kind, string> = { box: "Cube", sphere: "Sphere", cylinder: "Cylinder", cone: "Cone", torus: "Torus", plane: "Plane", rbox: "Rounded box", lathe: "Lathe", tube: "Tube", extrude: "Extrusion", loft: "Loft",
  skin: "Skin", prism: "Prism", sweep: "Sweep", subd: "Subdivision", hull: "Hull", bool: "Boolean", mirror: "Mirror", radial: "Radial", drape: "Surface line", nurbs: "NURBS surface" };
export const empty = (): History => ({ past: [], doc: { version: 1, items: [] }, future: [] });
export const commit = (h: History, items: Item[]): History => ({ past: [...h.past, h.doc].slice(-100), doc: { version: 1, items }, future: [] });
export const undo = (h: History): History => h.past.length ? { past: h.past.slice(0, -1), doc: h.past[h.past.length - 1], future: [h.doc, ...h.future] } : h;
export const redo = (h: History): History => h.future.length ? { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) } : h;
export const create = (kind: Kind, n: number): Item => ({ id: `${Date.now().toString(36)}-${n}`, kind, name: `${NAMES[kind]} ${n}`, position: [0, kind === "plane" ? 0 : 0.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#c9ced6" });

export function parse(text: string | null): Doc {
  const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const d = JSON.parse(text ?? '{"version":1,"items":[]}');
  if (d?.version !== 1 || !Array.isArray(d.items) || !d.items.every((i: Item) => i.kind in NAMES && vec(i.position) && vec(i.rotation) && vec(i.scale)))
    throw new Error("Invalid project file");
  return d;
}
