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
color(id, "#rrggbb")   rotate(id, [rx,ry,rz])   material(id, metalness, roughness)
المتاح: let و for و if و fn و مصفوفات. استخدم الأعداد العشرية مع sin وcos (مثل: i.to_float()).
للجودة: ابنِ من أجزاء كثيرة بنسب صحيحة، واستخدم tube وlathe للأشكال العضوية، وrbox بدل cube، وألوانًا وخامات متنوعة، وتناظرًا بالحلقات.`;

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
