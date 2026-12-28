import { Item, Kind, NAMES } from "../editor/doc";
import CAR_SOURCE from "./car.rhai?raw";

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

export const GUIDE = `أنت نحّات مجسمات بالشيفرة. اكتب شيفرة Rhai (تشبه Rust، وليست Rust) تصنع المطلوب بجودة تصوير احترافي، وأعد الشيفرة وحدها.

## القواعد
المحور Y للأعلى، الأرض y=0، الأمام +X، الوحدة متر، والزوايا بالدرجات. كل دالة شكل تعيد رقم الجزء.
للمصفوفات: push و insert و +. في sin وcos استخدم أعداداً عشرية (i.to_float()). الدوال fn لا ترى المتغيرات الخارجية: مررها كمعاملات.
اترك مسافة قبل القوس في [a, b] ولا تعرّف دالة بعدد معاملات مختلف عن استدعائها.

## الأسطح (الأهم)
skin([x,y,z], [[x, [[y,z,حاد؟], ...]], ...])
  هياكل السيارات والقوارب والطائرات وأجسام الكائنات. كل مقطع: نقاط من منتصف الأسفل (z=0) حول الجانب الأيمن (z = نصف العرض) إلى منتصف الأعلى (z=0)، ويُعكس تلقائياً. كل المقاطع بنفس عدد النقاط. القيمة الثالثة 1 تصنع خطاً حاداً (خط الكتف). 7 نقاط و8 إلى 10 مقاطع ممتازة، وغيّر القيم تدريجياً لتنساب الانعكاسات.
nurbs([صف, صف, ...], درجة_u, درجة_v, سماكة)   // أدق الأسطح: انعكاسات متصلة وانحناء صحيح. كل صف نقاط تحكم [x,y,z] أو [x,y,z,وزن] وبالعدد نفسه؛ الدرجة 3 معتادة (ربع دائرة تام: 3 نقاط بدرجة 2 ووزن الوسطى 0.7071). السماكة 0 سطح مفتوح، وغير الصفر قشرة مغلقة تقبل cut (للقطع استعمل سماكة دائمًا). الموجبة تنمو عكس (اتجاه الصفوف × اتجاه النقاط)، والسالبة معه.
subd([[x,y,z],...], [[فهارس الوجه],...], [[حافة حادة a,b],...], مستويات)   // قفص قليل الأوجه يصير سطحاً ناعماً
hull([[x,y,z], ...])   // غلاف محدب: أجنحة وقطع زاوية
sweep([[x,y,z],...], [[جانب,أعلى],...], مقياس_النهاية)   // مقطع يسير على مسار: عتبات وإطارات ومقابض
prism("x"|"y"|"z", [[a,b],...], من, إلى)   // مضلع مبثوق. z: نقاطه (x,y) · y: (x,z) · x: (z,y)
smooth([[a,b,حاد؟],...], 6)   // ينعّم مضلعاً مغلقاً
lathe([x,y,z], [[نصف القطر,الارتفاع],...])    tube([[x,y,z],...], r1, r2)
cube([x,y,z,sx,sy,sz])  rbox([x,y,z,w,h,d,حافة])  sphere([x,y,z,r])  cylinder([x,y,z,r,h])  cone([x,y,z,r,h])  torus([x,y,z,R,r])

## العمليات
cut(a, b)  join(a, b)  common(a, b)   // النتيجة تبقى في a ويُستهلك b (ويمكن أن يكون b مصفوفة أرقام)
let piece = inset(body, tool);   // يقسم الهيكل: piece هو الجزء داخل الأداة (زجاج، شبكة، مصباح) بسطح منطبق تماماً
drape(id, [[x,y,z],...], نصف_القطر)   // خط يلتصق بسطح الجزء: حدود الأبواب والزخارف
radial(id, العدد, [cx,cy,cz], "x"|"y"|"z")   // برامق ومسامير
mirror(id)  // نسخة معكوسة على z      copy(id)  remove(id)  move(id,[..])  rotate(id,[..])  scale(id,[..])

## الخامات
paint(id,"#hex") طلاء سيارات · glass(id,"#hex") · carbon(id) · rubber(id) · chrome(id) · metal(id,"#hex",خشونة) · plastic(id,"#hex",خشونة) · light(id,"#hex",شدة)

## طريقة العمل للجودة العالية
1. حدد الأبعاد الحقيقية أولاً (طول، عرض، ارتفاع، مواضع العجلات أو المفاصل).
2. الكتلة الأساسية بـ skin، ثم القطع: أقواس العجلات والفتحات.
3. الزجاج والمصابيح والشبكات بـ inset. الفتحة تُجعل سوداء.
4. خطوط الفصل بـ drape، ثم دالة fn لكل جزء متكرر (مثل العجلة).
5. لا تترك فراغاً يُرى من خلاله: ضع بطانة سوداء داخل الأقواس.
المشروع المنفذ بزر «سيارة» مثال كامل على المستوى المطلوب.`;

export const CAR: string = CAR_SOURCE;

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
