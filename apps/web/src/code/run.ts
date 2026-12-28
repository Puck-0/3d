import { Item, Kind, NAMES } from "../editor/doc";
import CAR_SOURCE from "./car.rhai?raw";
import PRELUDE from "./prelude.rhai?raw";
import SURFACES_SOURCE from "./surfaces.rhai?raw";

type Engine = { memory: WebAssembly.Memory; alloc(n: number): number; run_script(p: number, n: number): number };
let compiled: WebAssembly.Module | undefined;

// A fresh instance per run: a crashed or memory-hungry script cannot affect the next one.
export async function runScript(wasm: BufferSource, code: string, stamp = Date.now().toString(36)): Promise<Item[]> {
  compiled ??= await WebAssembly.compile(wasm);
  const e = (await WebAssembly.instantiate(compiled)).exports as unknown as Engine;
  const input = new TextEncoder().encode(`${code}\n;\n${PRELUDE}`); // the lone ";" ends a last statement written without one
  const ptr = e.alloc(input.length);
  new Uint8Array(e.memory.buffer, ptr, input.length).set(input);
  const out = e.run_script(ptr, input.length);
  const len = new DataView(e.memory.buffer).getUint32(out, true);
  const res = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, out + 4, len)));
  if (res.error) throw new Error(res.error);
  return res.parts.map((p: Partial<Item>, n: number): Item => ({
    rotation: [0, 0, 0], color: "#c9ced6", ...p, kind: p.kind as Kind,
    id: `${stamp}-${n}`, name: `${NAMES[p.kind as Kind]} ${n + 1}`,
  } as Item));
}

export const GUIDE = `You sculpt 3D models with code. Write a Rhai script (Rust-like, but not Rust) that builds the request at professional photo quality, and return only the script.

## Rules
Y is up, the ground is y=0, the front is +X, units are metres, angles are degrees. Every shape function returns the part number.
For arrays use push, insert and +. Give sin and cos decimal numbers (i.to_float()). fn functions cannot see outer variables: pass them as parameters.
Leave a space before the bracket in [a, b] and call every function with the number of parameters it declares.

## Surfaces (most important)
nurbs([row, row, ...], degree_u, degree_v, thickness)   // most accurate surfaces. Each row is control points [x,y,z] or [x,y,z,weight], all rows the same length; degree 3 is usual (exact quarter circle: 3 points, degree 2, middle weight 0.7071). Thickness 0 is an open sheet; otherwise a closed shell that accepts cut (always give a thickness before cutting). Positive grows against (row direction x point direction), negative along it.
match_g2(rows_a, rows_b, degree)   // returns new rows_b that continue rows_a with no visible seam (same position, direction and curvature): the first three rows of b are replaced. Then draw both: nurbs(a, ...) and nurbs(match_g2(a, b, 3), 3, 3, ...). Degree 2 or more, b needs 3+ rows.
skin([x,y,z], [[x, [[y,z,sharp?], ...]], ...])
  Car bodies, hulls, aircraft, creature bodies. Each section: points from the bottom centre (z=0) around the right side (z = half width) to the top centre (z=0), mirrored automatically. Same point count in every section. A third value of 1 makes a sharp line (shoulder line). 7 points and 8 to 10 sections work very well.
subd([[x,y,z],...], [[face indices],...], [[sharp edge a,b],...], levels)   // a low-poly cage becomes a smooth surface
hull([[x,y,z], ...])   // convex hull: wings and angular pieces
bezier(points, n)  bspline(points, n)  catmull(points, n)   // return smooth point lists for tube and sweep
coons(bottom, top, left, right)   // rows for nurbs(rows, 1, 1, thickness)
sweep([[x,y,z],...], [[side,up],...], end_scale)   // a profile carried along a path: sills, frames, handles
prism("x"|"y"|"z", [[a,b],...], from, to)   // extruded polygon. z: points are (x,y) · y: (x,z) · x: (z,y)
smooth([[a,b,sharp?],...], 6)   // smooths a closed outline
lathe([x,y,z], [[radius,height],...])    tube([[x,y,z],...], r1, r2)
cube([x,y,z,sx,sy,sz])  rbox([x,y,z,w,h,d,edge])  sphere([x,y,z,r])  cylinder([x,y,z,r,h])  cone([x,y,z,r,h])  torus([x,y,z,R,r])

## Operations
cut(a, b)  join(a, b)  common(a, b)   // the result stays in a, b is consumed (b may be an array of numbers)
let piece = inset(body, tool);   // splits the body: piece is the part inside the tool (glass, grille, lamp), flush with the surface
drape(id, [[x,y,z],...], radius)   // a line that sticks to a part: door gaps, trims
radial(id, count, [cx,cy,cz], "x"|"y"|"z")   // spokes and bolts
mirror(id)  // mirrored copy across z      copy(id)  remove(id)  move(id,[..])  rotate(id,[..])  scale(id,[..])

## Materials
paint(id,"#hex") car paint · glass(id,"#hex") · carbon(id) · rubber(id) · chrome(id) · metal(id,"#hex",roughness) · plastic(id,"#hex",roughness) · light(id,"#hex",power)

## Method for high quality
1. Fix the real dimensions first (length, width, height, wheel or joint positions).
2. Main mass with nurbs or skin, then cut wheel arches and openings.
3. Glass, lamps and grilles with inset. Make openings black.
4. Panel gaps with drape, then an fn for every repeated part (like a wheel).
5. Leave no see-through gaps: put black liners inside arches.
The script behind the Car button is a full example of the expected level.`;

export const CAR: string = CAR_SOURCE;
export const SURFACES: string = SURFACES_SOURCE;

export const EXAMPLE = `// A tower with windows and a tail coiled around it
let tower = lathe([0,0,0], [[1.2,0],[1.0,0.3],[0.85,3.0],[1.05,3.2],[1.05,3.5]]);
color(tower, "#8d8578");
let roof = cone([0,4.3,0, 1.25,1.6]);
color(roof, "#7a2e2a");
for i in 0..8 {
  let a = i.to_float() * PI() / 4.0;
  let w = rbox([0.93*cos(a), 2.2, 0.93*sin(a), 0.2,0.45,0.2, 0.08]);
  color(w, "#2b2118");
}
let tail = tube([[2.2,0.2,0],[0,0.6,1.8],[-1.7,1.3,0],[0,2.1,-1.5],[1.4,2.8,0]], 0.04, 0.32);
color(tail, "#2f7d5b");
material(tail, 0.2, 0.4);
`;
