import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import type { Item } from "./doc";
import { visible, world } from "./tree";
import { geometryOf, materialProps } from "./geo";

/** Share sheet on phones, download elsewhere. */
export async function saveFile(data: BlobPart, name: string, type: string) {
  const file = new File([data], name, { type });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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
