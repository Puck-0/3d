import { Item, Kind, NAMES } from "../editor/doc";

type Engine = { memory: WebAssembly.Memory; alloc(n: number): number; run_script(p: number, n: number): number };
let compiled: WebAssembly.Module | undefined;

// A fresh instance per run: a crashed or memory-hungry script cannot affect the next one.
export async function runScript(wasm: BufferSource, code: string, stamp = Date.now().toString(36)): Promise<Item[]> {
  compiled ??= await WebAssembly.compile(wasm);
  const e = (await WebAssembly.instantiate(compiled)).exports as unknown as Engine;
  const input = new TextEncoder().encode(code);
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

export const GUIDE = `اكتب شيفرة Rhai (تشبه Rust) تصنع المجسم المطلوب. أعد الشيفرة وحدها.
المحور Y للأعلى، والأرض y=0، والدوران بالدرجات. كل دالة شكل تعيد رقم الجزء.
cube([x,y,z, sx,sy,sz])
rbox([x,y,z, w,h,d, bevel])   // صندوق بحواف ناعمة
sphere([x,y,z, r])
cylinder([x,y,z, r,h])
cone([x,y,z, r,h])
torus([x,y,z, R,r])
lathe([x,y,z], [[radius,height], ...])   // دوران مقطع: أبراج وأعمدة ومزهريات
tube([[x,y,z], ...], r_start, r_end)     // أنبوب مستدق: ذيول وأعناق وأطراف وقرون
extrude([x,y,z], [[x,y], ...], width, bevel, taper) // ملف جانبي مبثوق: هياكل السيارات
finish(id, clearcoat, opacity)   // طلاء لامع وزجاج
color(id, "#rrggbb")   rotate(id, [rx,ry,rz])   material(id, metalness, roughness)
المتاح: let و for و if و fn و مصفوفات. استخدم الأعداد العشرية مع sin وcos (مثل: i.to_float()).
للجودة: ابنِ من أجزاء كثيرة بنسب صحيحة، واستخدم tube وlathe للأشكال العضوية، وrbox بدل cube، وألوانًا وخامات متنوعة، وتناظرًا بالحلقات.`;

export const CAR = "// سيارة كوبيه فاخرة من تصميم أصلي. المقدمة نحو +X\nfn paint(id, c) { color(id, c); material(id, 0.7, 0.28); finish(id, 1.0, 1.0); }\nfn dark(id) { color(id, \"#08090b\"); material(id, 0.2, 0.55); }\nfn chrome(id) { color(id, \"#e8ebef\"); material(id, 1.0, 0.12); }\n\nlet body = [[-2.3,0.3]];\nfor x in [-1.5, 1.5] {\n  for i in 0..17 {\n    let a = i.to_float() * PI() / 16.0;\n    body.push([x - 0.52*cos(a), 0.42 + 0.52*sin(a)]);\n  }\n}\nbody += [[2.3,0.3],[2.43,0.46],[2.42,0.64],[2.3,0.76],[2.0,0.86],[1.5,0.95],[0.9,1.02],[0.0,1.03],[-1.0,1.06],[-1.7,1.1],[-2.25,1.08],[-2.4,0.95],[-2.44,0.6],[-2.4,0.4]];\npaint(extrude([0,0,0], body, 1.92, 0.14, 0.1), \"#0b2a55\");\n\nlet glass = extrude([0,0,0], [[-1.55,1.0],[0.95,0.98],[0.55,1.28],[0.2,1.47],[-0.25,1.54],[-0.75,1.5],[-1.15,1.35]], 1.6, 0.08, 0.24);\ncolor(glass, \"#0a1018\"); material(glass, 0.9, 0.04); finish(glass, 1.0, 0.92);\npaint(extrude([0,0,0], [[-1.05,1.41],[-0.75,1.49],[-0.25,1.535],[0.18,1.465],[-0.25,1.59],[-0.75,1.56]], 1.25, 0.04, 0.05), \"#0b2a55\");\n\nfor s in [-1.0, 1.0] {\n  chrome(tube([[0.98,1.01,s*0.79],[0.55,1.28,s*0.73],[0.2,1.47,s*0.64],[-0.25,1.545,s*0.62],[-0.75,1.51,s*0.64],[-1.15,1.36,s*0.69],[-1.55,1.07,s*0.78]], 0.018, 0.018));\n  dark(rbox([-0.45,1.25,s*0.715, 0.09,0.46,0.04, 0.015]));\n  chrome(tube([[-0.92,0.36,s*0.965],[0.0,0.35,s*0.97],[0.92,0.36,s*0.945]], 0.03, 0.03));\n  dark(tube([[0.82,0.95,s*0.925],[0.86,0.6,s*0.965],[0.75,0.42,s*0.965]], 0.006, 0.006));\n  dark(tube([[-0.55,1.0,s*0.915],[-0.6,0.6,s*0.965],[-0.5,0.42,s*0.965]], 0.006, 0.006));\n  chrome(rbox([-0.3,0.84,s*0.955, 0.2,0.035,0.03, 0.012]));\n  paint(rbox([0.82,1.1,s*1.01, 0.2,0.12,0.24, 0.05]), \"#0b2a55\");\n  let lamp = rbox([2.36,0.68,s*0.62, 0.1,0.09,0.42, 0.04]);\n  color(lamp, \"#f4faff\"); material(lamp, 1.0, 0.05);\n  let pipe = torus([-2.46,0.42,s*0.55, 0.085,0.022]); chrome(pipe); rotate(pipe, [0,90,0]);\n}\n\nfor x in [-1.5, 1.5] {\n  let well = cylinder([x,0.42,0.0, 0.5,1.45]); dark(well); rotate(well, [90,0,0]);\n  for s in [-1.0, 1.0] {\n    let z = s * 0.88;\n    let tire = torus([x,0.42,z, 0.32,0.105]); color(tire, \"#111214\"); material(tire, 0.0, 0.85);\n    let barrel = cylinder([x,0.42,z - s*0.04, 0.25,0.08]); dark(barrel); rotate(barrel, [90,0,0]);\n    chrome(torus([x,0.42,z + s*0.07, 0.25,0.022]));\n    for i in 0..10 {\n      let d = i.to_float() * 36.0;\n      let a = d * PI() / 180.0;\n      let spoke = rbox([x - 0.12*sin(a), 0.42 + 0.12*cos(a), z + s*0.065, 0.038,0.23,0.035, 0.012]);\n      chrome(spoke); rotate(spoke, [0,0,d]);\n    }\n    chrome(sphere([x,0.42,z + s*0.07, 0.065]));\n  }\n}\n\ndark(rbox([2.415,0.5,0.0, 0.08,0.2,0.9, 0.035]));\nfor i in 0..4 { chrome(rbox([2.462, 0.435 + i.to_float()*0.045, 0.0, 0.012,0.012,0.82, 0.005])); }\ndark(rbox([2.3,0.31,0.0, 0.3,0.07,1.6, 0.03]));\nlet tail = rbox([-2.44,0.86,0.0, 0.05,0.055,1.55, 0.02]); color(tail, \"#e0141e\"); material(tail, 0.4, 0.15); finish(tail, 1.0, 1.0);\n\nlet stage = cylinder([0,-0.06,0, 3.4,0.1]); color(stage, \"#2b2e34\"); material(stage, 0.3, 0.35);\n";

export const EXAMPLE = `// برج ونوافذه، وذيل ملتف حوله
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
