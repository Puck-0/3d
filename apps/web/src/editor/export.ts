import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import type { Item } from "./doc";
import { visible } from "./tree";
import { geometryOf, materialProps } from "./geo";

const base64 = (file: Blob) => new Promise<string>((done, fail) => {
  const r = new FileReader();
  r.onload = () => done((r.result as string).split(",")[1]);
  r.onerror = () => fail(r.error);
  r.readAsDataURL(file);
});

/** Native share sheet in the Android app (the WebView ignores download links), download in a browser. False when the user cancels sharing. */
export async function saveFile(data: BlobPart, name: string, type: string): Promise<boolean> {
  const file = new File([data], name, { type });
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: await base64(file), directory: Directory.Cache });
    return Share.share({ title: name, files: [uri] }).then(() => true, (e: Error) => { if (/cancel/i.test(e.message)) return false; throw e; });
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}

export function sceneOf(items: Item[]) {
  const scene = new THREE.Scene();
  const built = new Map<string, THREE.Object3D>();
  for (const i of visible(items)) {
    const m = i.kind === "group" ? new THREE.Group() : new THREE.Mesh(geometryOf(i), new THREE.MeshPhysicalMaterial(materialProps(i)));
    m.userData.id = i.id;
    m.name = i.name; m.position.set(...i.position); m.rotation.set(...(i.rotation.map(THREE.MathUtils.degToRad) as [number, number, number])); m.scale.set(...i.scale);
    built.set(i.id, m);
  }
  // Keep the hierarchy in the exported file.
  for (const i of visible(items)) (built.get(i.parent ?? "") ?? scene).add(built.get(i.id)!);
  scene.updateMatrixWorld(true);
  return scene;
}

export type Format = "glb" | "obj" | "stl";
export async function exportModel(items: Item[], format: Format) {
  const scene = sceneOf(items);
  if (format === "obj") return saveFile(new OBJExporter().parse(scene), "scene.obj", "text/plain");
  if (format === "stl") return saveFile(new STLExporter().parse(scene, { binary: true }) as DataView<ArrayBuffer>, "scene.stl", "model/stl");
  return saveFile((await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer, "scene.glb", "model/gltf-binary");
}
