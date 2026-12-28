// Scene document: the single source of truth. Rendering and export are built from it.
export type Kind = "box" | "sphere" | "cylinder" | "cone" | "torus" | "plane" | "rbox" | "lathe" | "tube" | "extrude" | "loft"
  | "skin" | "prism" | "sweep" | "subd" | "hull" | "bool" | "mirror" | "radial" | "drape" | "nurbs" | "group";
import { validEdits, type MeshEdit } from "./mesh";
import { validStack, type Mod } from "./stack";
export type Vec = [number, number, number];
export type Item = { id: string; kind: Kind; name: string; position: Vec; rotation: Vec; scale: Vec; color: string; params?: unknown[]; metalness?: number; roughness?: number; clearcoat?: number; opacity?: number; mat?: string; glow?: number; hidden?: boolean; locked?: boolean; parent?: string; deform?: { twist: number; taper: number; bend: number }; mirror?: { axis: 0 | 1 | 2; offset: number }; array?: { count: number; x: number; y: number; z: number }; faces?: { at: Vec; normal: Vec; inset: number; distance: number }[]; bevels?: { at: Vec; width: number; segments?: number }[]; surface?: { smooth: number; crease: number }; draft?: Draft; edits?: MeshEdit[]; stack?: Mod[] };
export type Camera = { id: string; name: string; position: Vec; target: Vec; fov: number };
export type Light = { sun: number; angle: number };
export type Draft = { face?: { at: Vec; normal: Vec; inset: number; distance: number }; bevel?: { at: Vec; width: number; segments?: number } };
export type Doc = { version: 2; items: Item[]; cameras?: Camera[]; light?: Light };
export type History = { past: Doc[]; doc: Doc; future: Doc[] };

export const NAMES: Record<Kind, string> = { box: "Cube", sphere: "Sphere", cylinder: "Cylinder", cone: "Cone", torus: "Torus", plane: "Plane", rbox: "Rounded box", lathe: "Lathe", tube: "Tube", extrude: "Extrusion", loft: "Loft",
  skin: "Skin", prism: "Prism", sweep: "Sweep", subd: "Subdivision", hull: "Hull", bool: "Boolean", mirror: "Mirror", radial: "Radial", drape: "Surface line", nurbs: "NURBS surface", group: "Group" };
export const empty = (): History => ({ past: [], doc: { version: 2, items: [] }, future: [] });
export const commit = (h: History, items: Item[]): History => ({ past: [...h.past, h.doc].slice(-100), doc: { ...h.doc, version: 2, items }, future: [] });
export const settings = (h: History, p: Partial<Doc>): History => ({ past: [...h.past, h.doc].slice(-100), doc: { ...h.doc, ...p }, future: [] });
export const undo = (h: History): History => h.past.length ? { past: h.past.slice(0, -1), doc: h.past[h.past.length - 1], future: [h.doc, ...h.future] } : h;
export const redo = (h: History): History => h.future.length ? { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) } : h;
export const create = (kind: Kind, n: number): Item => ({ id: `${Date.now().toString(36)}-${n}`, kind, name: `${NAMES[kind]} ${n}`, position: [0, kind === "plane" ? 0 : 0.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#c9ced6" });

// v1 files are upgraded in memory; v2 adds unique ids and the hidden/locked flags.
export function parse(text: string | null): Doc {
  const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const flag = (v: unknown) => v === undefined || typeof v === "boolean";
  const d = text === null ? { version: 2, items: [] } : JSON.parse(text);
  if ((d?.version !== 1 && d?.version !== 2) || !Array.isArray(d.items) || !d.items.every((i: Item) => typeof i?.id === "string" && typeof i.name === "string" && i.kind in NAMES
    && vec(i.position) && vec(i.rotation) && vec(i.scale) && flag(i.hidden) && flag(i.locked)
    && (!i.draft?.face || (vec(i.draft.face.at) && vec(i.draft.face.normal) && Number.isFinite(i.draft.face.inset) && Number.isFinite(i.draft.face.distance)))
    && (!i.draft?.bevel || (vec(i.draft.bevel.at) && Number.isFinite(i.draft.bevel.width)))
    && (i.edits === undefined || validEdits(i.edits)) && (i.stack === undefined || validStack(i.stack))
    && (i.surface === undefined || (Number.isFinite(i.surface?.smooth) && i.surface!.smooth >= 0 && i.surface!.smooth <= 20 && Number.isFinite(i.surface!.crease)))
    && (i.bevels === undefined || (Array.isArray(i.bevels) && i.bevels.every(b => vec(b?.at) && b.width > 0 && (b.segments === undefined || (Number.isInteger(b.segments) && b.segments >= 1 && b.segments <= 12)))))
    && (i.faces === undefined || (Array.isArray(i.faces) && i.faces.every(f => vec(f?.at) && vec(f.normal) && Number.isFinite(f.inset) && Number.isFinite(f.distance))))
    && (i.deform === undefined || [i.deform?.twist, i.deform?.taper, i.deform?.bend].every(Number.isFinite))
    && (i.mirror === undefined || ([0, 1, 2].includes(i.mirror?.axis!) && Number.isFinite(i.mirror?.offset)))
    && (i.array === undefined || ([i.array?.x, i.array?.y, i.array?.z].every(Number.isFinite) && Number.isInteger(i.array?.count) && i.array!.count >= 1 && i.array!.count <= 100))) || new Set(d.items.map((i: Item) => i.id)).size !== d.items.length)
    throw new Error("Invalid project file");
  const up = new Map<string, string | undefined>(d.items.map((i: Item) => [i.id, i.parent]));
  for (const i of d.items as Item[]) {
    const seen = new Set([i.id]);
    for (let p = i.parent; p !== undefined; p = up.get(p)) {
      if (!up.has(p) || seen.has(p)) throw new Error("Invalid project file");
      seen.add(p);
    }
  }
  const num = Number.isFinite;
  if (d.cameras !== undefined && !(Array.isArray(d.cameras) && d.cameras.every((c: Camera) => typeof c?.id === "string" && typeof c.name === "string" && vec(c.position) && vec(c.target) && num(c.fov)))) throw new Error("Invalid project file");
  if (d.light !== undefined && !(num(d.light?.sun) && num(d.light?.angle))) throw new Error("Invalid project file");
  return { ...d, version: 2 };
}

// Falls back to the last good copy when the autosave is damaged.
export function recover(main: string | null, backup: string | null): { doc: Doc; error: string } {
  try { return { doc: parse(main), error: "" }; } catch { /* try the backup */ }
  try { if (backup !== null) return { doc: parse(backup), error: "The last autosave was damaged. Restored the previous copy." }; } catch { /* both damaged */ }
  return { doc: parse(null), error: "Could not read the saved project. A copy of it has been kept." };
}
