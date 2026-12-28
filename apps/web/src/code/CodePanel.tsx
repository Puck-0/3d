import { useState } from "react";
import wasmUrl from "./engine.wasm?url";
import { runScript, GUIDE, EXAMPLE, CAR } from "./run";
import type { Item } from "../editor/doc";
import { geometryOf } from "../editor/geo";

export default function CodePanel({ onDone, onClose }: { onDone: (items: Item[], replace: boolean) => void; onClose: () => void }) {
  const [code, setCode] = useState(() => localStorage.getItem("studio.code") ?? EXAMPLE);
  const [idea, setIdea] = useState("");
  const [note, setNote] = useState("");
  const update = (c: string) => { setCode(c); try { localStorage.setItem("studio.code", c); } catch { /* draft only */ } };

  async function run(replace: boolean) {
    setNote("جارٍ التنفيذ…");
    await new Promise(r => setTimeout(r, 30)); // let the message appear before the heavy work
    try {
      const items = await runScript(await (await fetch(wasmUrl)).arrayBuffer(), code);
      if (!items.length) return setNote("لم تُنشئ الشيفرة أي جزء.");
      // Build every part now, so a bad one is reported here instead of breaking the view.
      for (const i of items) {
        try { geometryOf(i); } catch (e) { throw new Error(`${i.name}: ${(e as Error).message}`); }
      }
      onDone(items, replace);
    } catch (e) { setNote((e as Error).message); }
  }
  async function copy(improve: boolean) {
    const text = improve
      ? `${GUIDE}\n\nهذه شيفرتي الحالية، وأرفقت صورة من 4 زوايا لنتيجتها. قارنها بالمطلوب (${idea || "مجسم واقعي"}) واذكر العيوب ثم أعد الشيفرة كاملة محسّنة:\n\n${code}${note ? `\n\nآخر خطأ: ${note}` : ""}`
      : `${GUIDE}\n\nالمطلوب: ${idea || "سيارة حلبات خارقة بتصميم أصلي"}`;
    try { await navigator.clipboard.writeText(text); setNote("نُسخ. الصقه في أي مساعد ذكي، ثم الصق الشيفرة الناتجة هنا."); }
    catch { update(text); setNote("تعذّر النسخ التلقائي. انسخ النص من المربع."); }
  }

  return <div className="code" role="dialog" aria-label="التوليد بالكود">
    <div className="row"><input value={idea} onChange={e => setIdea(e.target.value)} placeholder="صف المجسم" /><button onClick={() => copy(false)}>طلب جديد</button><button onClick={() => copy(true)}>طلب تحسين</button></div>
    <textarea dir="ltr" spellCheck={false} autoCapitalize="off" value={code} onChange={e => update(e.target.value)} />
    {note && <p role="status">{note}</p>}
    <div className="row"><button onClick={() => run(true)}>تشغيل</button><button onClick={() => run(false)}>إضافة</button><button onClick={() => update(CAR)}>سيارة</button><button onClick={() => update("")}>مسح</button><button onClick={onClose}>إغلاق</button></div>
  </div>;
}
