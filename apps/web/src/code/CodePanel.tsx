import { useState } from "react";
import wasmUrl from "./engine.wasm?url";
import { runScript, GUIDE, EXAMPLE, CAR } from "./run";
import type { Item } from "../editor/doc";

export default function CodePanel({ onDone, onClose }: { onDone: (items: Item[]) => void; onClose: () => void }) {
  const [code, setCode] = useState(() => localStorage.getItem("studio.code") ?? EXAMPLE);
  const [idea, setIdea] = useState("");
  const [note, setNote] = useState("");
  const update = (c: string) => { setCode(c); try { localStorage.setItem("studio.code", c); } catch { /* draft only */ } };

  async function run() {
    setNote("جارٍ التنفيذ…");
    try {
      const items = await runScript(await (await fetch(wasmUrl)).arrayBuffer(), code);
      if (!items.length) setNote("لم تُنشئ الشيفرة أي جزء."); else onDone(items);
    } catch (e) { setNote((e as Error).message); }
  }
  async function copy() {
    const text = `${GUIDE}\n\nالمطلوب: ${idea || "تنين واقف على صخرة"}`;
    try { await navigator.clipboard.writeText(text); setNote("نُسخ. الصقه في أي مساعد ذكي، ثم الصق الشيفرة الناتجة هنا."); }
    catch { update(text); setNote("تعذّر النسخ التلقائي. انسخ النص من المربع."); }
  }

  return <div className="code" role="dialog" aria-label="التوليد بالكود">
    <div className="row"><input value={idea} onChange={e => setIdea(e.target.value)} placeholder="صف المجسم" /><button onClick={copy}>نسخ طلب الذكاء</button></div>
    <textarea dir="ltr" spellCheck={false} autoCapitalize="off" value={code} onChange={e => update(e.target.value)} />
    {note && <p role="status">{note}</p>}
    <div className="row"><button onClick={run}>تشغيل</button><button onClick={() => update(CAR)}>سيارة</button><button onClick={() => update("")}>مسح</button><button onClick={onClose}>إغلاق</button></div>
  </div>;
}
