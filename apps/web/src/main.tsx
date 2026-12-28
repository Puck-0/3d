import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import Editor from "./editor/Editor";
import { initKernel } from "./editor/kernel";
import kernelUrl from "manifold-3d/manifold.wasm?url";

const root = ReactDOM.createRoot(document.getElementById("root")!);
// Saved projects may contain cut or joined parts, so the geometry kernel loads before the editor.
initKernel(kernelUrl)
  .then(() => root.render(<React.StrictMode><Editor /></React.StrictMode>))
  .catch(e => root.render(<p role="alert">Could not load the geometry engine: {String(e?.message ?? e)}</p>));
