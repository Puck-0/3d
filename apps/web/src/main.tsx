import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import Editor from "./editor/Editor";
import { initKernel } from "./editor/kernel";
import kernelUrl from "manifold-3d/manifold.wasm?url";

// The 3D editor is the home screen; AI generation stays available as an option.
function Root() {
  const [ai, setAI] = useState(false);
  if (!ai) return <Editor onAI={() => setAI(true)} />;
  return <div className="flex h-full flex-col">
    <button className="py-3 text-accent" onClick={() => setAI(false)}>Back to editor</button>
    <div className="min-h-0 flex-1"><App /></div>
  </div>;
}

const root = ReactDOM.createRoot(document.getElementById("root")!);
// Saved projects may contain cut or joined parts, so the geometry kernel loads before the editor.
initKernel(kernelUrl)
  .then(() => root.render(<React.StrictMode><Root /></React.StrictMode>))
  .catch(e => root.render(<p role="alert">Could not load the geometry engine: {String(e?.message ?? e)}</p>));
