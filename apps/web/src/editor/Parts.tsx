// Renders the document hierarchy as nested Three.js objects.
import type { ReactNode } from "react";
import * as THREE from "three";
import type { Item, Vec } from "./doc";
import { geometryOf, materialProps } from "./geo";
import { childrenOf } from "./tree";

export const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
type Props = { items: Item[]; selected: string | null; setObject: (o: THREE.Object3D | null) => void; onSelect: (id: string) => void; face: { at: Vec; normal: Vec } | null; onFace?: (at: Vec, normal: Vec) => void };

export function Parts({ items, selected, setObject, onSelect, face, onFace }: Props) {
  const draw = (parent?: string): ReactNode => childrenOf(items, parent).filter(i => !i.hidden).map(i => {
    const at = { ref: i.id === selected ? setObject : undefined, position: i.position, rotation: rad(i.rotation), scale: i.scale };
    if (i.kind === "group") return <group key={i.id} {...at}>{draw(i.id)}</group>;
    return <mesh key={i.id} {...at} geometry={geometryOf(i)} castShadow receiveShadow
      onClick={e => { e.stopPropagation(); if (e.delta >= 8) return; if (onFace && i.id === selected && e.face) onFace(e.object.worldToLocal(e.point.clone()).toArray() as Vec, e.face.normal.toArray() as Vec); else onSelect(i.id); }}>
      {face && i.id === selected && <mesh position={face.at} raycast={() => null} userData={{ helper: true }}><sphereGeometry args={[0.05]} /><meshBasicMaterial color="#f0a328" depthTest={false} /></mesh>}
      <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected ? { emissive: "#7a4a00", emissiveIntensity: 1 } : {})} />
      {draw(i.id)}
    </mesh>;
  });
  return <>{draw()}</>;
}
