// Renders the document hierarchy as nested Three.js objects.
import type { ReactNode } from "react";
import * as THREE from "three";
import type { Item, Vec } from "./doc";
import { geometryOf, materialProps } from "./geo";
import { childrenOf } from "./tree";

export const rad = (v: Vec) => v.map(THREE.MathUtils.degToRad) as Vec;
type Props = { items: Item[]; selected: string | null; setObject: (o: THREE.Object3D | null) => void; onSelect: (id: string) => void };

export function Parts({ items, selected, setObject, onSelect }: Props) {
  const draw = (parent?: string): ReactNode => childrenOf(items, parent).filter(i => !i.hidden).map(i => {
    const at = { ref: i.id === selected ? setObject : undefined, position: i.position, rotation: rad(i.rotation), scale: i.scale };
    if (i.kind === "group") return <group key={i.id} {...at}>{draw(i.id)}</group>;
    return <mesh key={i.id} {...at} geometry={geometryOf(i)} castShadow receiveShadow
      onClick={e => { e.stopPropagation(); if (e.delta < 8) onSelect(i.id); }}>
      <meshPhysicalMaterial {...materialProps(i)} {...(i.id === selected ? { emissive: "#7a4a00", emissiveIntensity: 1 } : {})} />
      {draw(i.id)}
    </mesh>;
  });
  return <>{draw()}</>;
}
