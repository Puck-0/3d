// Renders the document hierarchy as nested Three.js objects.
import type { ReactNode } from "react";
import * as THREE from "three";
import type { Item, Vec } from "./doc";
import { geometryOf, materialProps } from "./geo";
import { Edges, Overlay, Points } from "./Overlay";
import { childrenOf } from "./tree";

export const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
type Props = { items: Item[]; selected: string | null; setObject: (o: THREE.Object3D | null) => void; onSelect: (id: string) => void; face: { at: Vec; normal: Vec } | null; onFace?: (at: Vec, normal: Vec) => void; edit: "face" | "edge" | "vertex" | "line" | null; line: [Vec, Vec] | null; tint: boolean; vertex: Vec | null; setHandle: (o: THREE.Object3D | null) => void };

export function Parts({ items, selected, setObject, onSelect, face, onFace, edit, tint, vertex, setHandle, line }: Props) {
  const draw = (parent?: string): ReactNode => childrenOf(items, parent).filter(i => !i.hidden).map(i => {
    const at = { userData: { id: i.id }, ref: i.id === selected ? setObject : undefined, position: i.position, rotation: rad(i.rotation), scale: i.scale };
    if (i.kind === "group") return <group key={i.id} {...at}>{draw(i.id)}</group>;
    return <mesh key={i.id} {...at} geometry={geometryOf(i)} castShadow receiveShadow
      onClick={e => { e.stopPropagation(); if (e.delta >= 8) return; if (onFace && i.id === selected && e.face) onFace(e.object.worldToLocal(e.point.clone()).toArray() as Vec, e.face.normal.toArray() as Vec); else onSelect(i.id); }}>
      {(edit === "face" || edit === "edge") && i.id === selected && <Overlay geometry={geometryOf(i)} edit={edit} pick={face} />}
      {edit === "vertex" && i.id === selected && <Points geometry={geometryOf(i)} pick={vertex} />}
      {edit === "vertex" && i.id === selected && vertex && <group key={vertex.join()} ref={setHandle} position={vertex} />}
      {edit === "line" && i.id === selected && <Edges geometry={geometryOf(i)} pick={line} />}
      {edit === "line" && i.id === selected && line && <group key={line.join()} ref={setHandle} position={line[0].map((n, k) => (n + line[1][k]) / 2) as Vec} />}
      <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected && !edit && tint ? { emissive: "#0b3d91", emissiveIntensity: 1 } : {})} />
      {draw(i.id)}
    </mesh>;
  });
  return <>{draw()}</>;
}
