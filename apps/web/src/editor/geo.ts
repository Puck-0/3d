import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildAdvanced, shade, type Node } from "./kernel";
import { deform } from "./deform";
import { repeat } from "./repeat";
import { faceOps } from "./faces";
import { bevel } from "./bevel";
import { surface } from "./surface";
import { applyEdits, type MeshEdit } from "./mesh";
import { modsOf, type Mod } from "./stack";
import type { Item } from "./doc";

const cache = new Map<string, THREE.BufferGeometry>();

// Side profile pushed to a width, with rounded edges; taper narrows the top (car bodies, roofs).
function extrude(points: number[][], width: number, bevel: number, taper: number) {
  const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1])));
  const depth = Math.max(0.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 6 });
  g.translate(0, 0, -depth / 2);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * (1 - taper * (pos.getY(i) - min.y) / (max.y - min.y || 1)));
  return toCreasedNormals(g, Math.PI / 5);
}

// Smooth skin through cross-sections [x, halfWidth, bottom, top, squareness] (in increasing x).
// arches [x, y, radius] lift everything below a semicircle: wheel openings, tunnels, doorways.
function loft(sections: number[][], arches: number[][]) {
  const along = 200, around = 128, pos: number[] = [], index: number[] = [];
  const spline = (i: number, t: number, k: number) => {
    const at = (j: number) => sections[Math.max(0, Math.min(sections.length - 1, j))][k];
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  };
  for (let s = 0; s <= along; s++) {
    const u = (s / along) * (sections.length - 1), i = Math.min(sections.length - 2, Math.floor(u));
    const [x, w, lo, hi, n] = [0, 1, 2, 3, 4].map(k => spline(i, u - i, k));
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / Math.max(1.5, n);
      let y = (lo + hi) / 2 + ((hi - lo) / 2) * Math.sign(q) * Math.abs(q) ** e;
      // Squeeze the section above the arch (instead of clamping), so no ridges appear.
      let floor = lo;
      for (const [ax, ay, r] of arches) if (Math.abs(x - ax) < r) floor = Math.max(floor, ay + Math.sqrt(r * r - (x - ax) ** 2));
      floor = Math.min(floor, hi - 0.04);
      if (floor > lo) y = floor + ((y - lo) * (hi - floor)) / (hi - lo);
      pos.push(x, y, Math.max(0, w) * Math.sign(c) * Math.abs(c) ** e);
    }
  }
  for (let s = 0; s < along; s++) for (let j = 0; j < around; j++) {
    const a = s * around + j, b = s * around + ((j + 1) % around);
    index.push(a, a + around, b, b, a + around, b + around);
  }
  for (const [ring, flip] of [[0, false], [along, true]] as const) {
    const first = ring * around, centre = pos.length / 3, mid = [0, 1, 2].map(k => (pos[first * 3 + k] + pos[(first + around / 2) * 3 + k]) / 2);
    pos.push(...mid);
    for (let j = 0; j < around; j++) {
      const a = first + j, b = first + ((j + 1) % around);
      index.push(centre, flip ? b : a, flip ? a : b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Operation trees repeat their children (e.g. a body used by several cuts), so each node is built once.
const raws = new Map<string, THREE.BufferGeometry>();
function build(node: Node): THREE.BufferGeometry {
  // Parts kept inside a boolean still carry their own modifiers.
  const part = node as Item;
  if (part.faces || part.bevels || part.edits || part.draft || modsOf(part).length) return geometryOf(part);
  return rawOf(node);
}

/** The shape itself, before any modifier. */
function rawOf(node: Node): THREE.BufferGeometry {
  const key = node.kind + JSON.stringify(node.params ?? "");
  let g = raws.get(key);
  if (!g) raws.set(key, (g = create(node)));
  return g;
}

function create(node: Node): THREE.BufferGeometry {
  const made = buildAdvanced(node, build);
  if (made) return made;
  const p = node.params;
  switch (node.kind) {
    case "box": return new THREE.BoxGeometry(1, 1, 1);
    case "sphere": return new THREE.SphereGeometry(0.5, 64, 40);
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 64);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 64);
    case "plane": return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    case "torus": return new THREE.TorusGeometry((p?.[0] as number) ?? 0.35, (p?.[1] as number) ?? 0.15, 32, 96);
    case "rbox": { const [w, h, d, r] = p as number[]; return new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2)); }
    case "extrude": { const [pts, w, b, t] = p as [number[][], number, number, number]; return extrude(pts, w, b, t); }
    case "loft": return loft(p![0] as number[][], p![1] as number[][]);
    case "lathe": {
      // Close the profile on the axis, so the result is a solid that can be cut.
      const pts = (p as number[][]).map(q => new THREE.Vector2(q[0], q[1]));
      const first = pts[0], last = pts[pts.length - 1];
      if (first.distanceTo(last) > 1e-6) {
        if (first.x > 1e-6) pts.unshift(new THREE.Vector2(0, first.y));
        if (last.x > 1e-6) pts.push(new THREE.Vector2(0, last.y));
      }
      return new THREE.LatheGeometry(pts, 96);
    }
  }
  throw new Error(`Unknown shape: ${node.kind}`);
}

function edited(source: THREE.BufferGeometry, edits: MeshEdit[]) {
  const flat = source.index ? source.toNonIndexed() : source;
  const next = new THREE.BufferGeometry();
  next.setAttribute("position", new THREE.Float32BufferAttribute(applyEdits(flat.getAttribute("position").array, edits), 3));
  return toCreasedNormals(next, Math.PI / 5);
}

function modify(g: THREE.BufferGeometry, mod: Mod) {
  if (mod.off) return g;
  switch (mod.type) {
    case "surface": return surface(g, mod);
    case "deform": return deform(g, mod);
    case "mirror": return repeat(g, mod);
    case "array": return repeat(g, undefined, mod);
  }
}

// These already carry correct normals; everything else is shaded here.
const READY = new Set(["box", "sphere", "cylinder", "cone", "plane", "torus", "rbox", "extrude", "loft", "nurbs"]);

export function geometryOf(item: Item) {
  const key = item.kind + JSON.stringify(item.params ?? "") + JSON.stringify([item.deform, item.mirror, item.array, item.faces, item.bevels, item.surface, item.draft, item.edits, item.stack]);
  let g = cache.get(key);
  if (!g) {
    const raw = rawOf(item);
    const base = READY.has(item.kind) ? raw : shade(raw);
    // Applied operations first, then the unapplied draft of the same kind.
    const faces = [...(item.faces ?? []), ...(item.draft?.face ? [item.draft.face] : [])];
    const bevels = [...(item.bevels ?? []), ...(item.draft?.bevel ? [item.draft.bevel] : [])];
    const faced = faces.length ? faceOps(base, faces) : base;
    const cut = bevels.length ? bevel(faced, bevels) : faced;
    const moved = item.edits?.length ? edited(cut, item.edits) : cut;
    cache.set(key, (g = modsOf(item).reduce(modify, moved)));
  }
  return g;
}

const GLASS = new Set(["glass"]);
export const materialProps = (i: Item) => ({
  color: i.color, metalness: i.metalness ?? 0, roughness: i.roughness ?? 0.65, side: THREE.DoubleSide,
  clearcoat: i.clearcoat ?? 0, clearcoatRoughness: 0.035, opacity: i.opacity ?? 1, transparent: (i.opacity ?? 1) < 1,
  emissive: i.glow ? i.color : "#000000", emissiveIntensity: i.glow ?? 0,
  envMapIntensity: GLASS.has(i.mat ?? "") ? 2.6 : 1,
});
