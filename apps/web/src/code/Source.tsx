// Script editor: a colored copy of the text sits behind a transparent textarea.
import { useRef, useState } from "react";

const TOKEN = /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"?|`[^`]*`?)|\b(let|const|fn|if|else|for|in|while|loop|return|break|continue|private|switch|true|false)\b|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*(?=\())|([()[\]{}])/g;
const KINDS = ["comment", "string", "keyword", "number", "call", "bracket"];
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** Positions of the bracket next to the caret and its partner. Brackets in strings and comments are ignored. */
function match(code: string, caret: number): number[] {
  const stack: [string, number][] = [];
  for (const m of code.matchAll(TOKEN)) {
    if (!m[6]) continue;
    if (PAIRS[m[6]]) stack.push([m[6], m.index!]);
    else {
      const open = stack.pop();
      if (open && PAIRS[open[0]] === m[6] && [open[1], m.index!].some(i => i === caret || i === caret - 1)) return [open[1], m.index!];
    }
  }
  return [];
}

function paint(code: string, marked: number[]) {
  const out: (string | JSX.Element)[] = [];
  let end = 0;
  for (const m of code.matchAll(TOKEN)) {
    const at = m.index!, kind = KINDS[m.slice(1).findIndex(Boolean)];
    out.push(code.slice(end, at), <span key={at} className={`t-${kind}${marked.includes(at) ? " t-match" : ""}`}>{m[0]}</span>);
    end = at + m[0].length;
  }
  out.push(code.slice(end), "\n ");
  return out;
}

export function Source({ code, onChange }: { code: string; onChange: (c: string) => void }) {
  const [caret, setCaret] = useState(-1);
  const gutter = useRef<HTMLPreElement>(null), colors = useRef<HTMLPreElement>(null);
  return <div className="source">
    <pre ref={gutter} className="gutter" aria-hidden="true">{code.split("\n").map((_, i) => i + 1).join("\n")}</pre>
    <div className="layers">
      <pre ref={colors} aria-hidden="true">{paint(code, match(code, caret))}</pre>
      <textarea dir="ltr" aria-label="Script" wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={code}
        onChange={e => onChange(e.target.value)} onSelect={e => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={e => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          const before = code.slice(0, e.currentTarget.selectionStart);
          const line = before.slice(before.lastIndexOf("\n") + 1);
          e.preventDefault();
          document.execCommand("insertText", false, "\n" + line.match(/^\s*/)![0] + (/[{[(]\s*$/.test(line) ? "  " : ""));
        }}
        onScroll={e => {
          const { scrollTop, scrollLeft } = e.currentTarget;
          if (gutter.current) gutter.current.scrollTop = scrollTop;
          if (colors.current) { colors.current.scrollTop = scrollTop; colors.current.scrollLeft = scrollLeft; }
        }} />
    </div>
  </div>;
}
