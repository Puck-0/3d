// Edit-mode drawing: all sharp edges in dark, the selection in orange.
import { Line } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import type { Vec } from "./doc";
import { highlight } from "./highlight";
import { edges, vertices, type V } from "./mesh";

const none = () => null; // Overlays must never catch taps.

/** Edge mode: every selectable edge, and the chosen one in orange. */
export function Edges({ geometry, pick }: { geometry: THREE.BufferGeometry; pick: [V, V] | null }) {
  const all = useMemo(() => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    return new THREE.BufferGeometry().setFromPoints(edges(flat.getAttribute("position").array).flat().map(v => new THREE.Vector3(...v)));
  }, [geometry]);
  return <>
    <lineSegments geometry={all} raycast={none}><lineBasicMaterial color="#14161a" /></lineSegments>
    {pick && <Line points={pick} color="#ffa028" lineWidth={5} depthTest={false} raycast={none} />}
  </>;
}

/** Vertex mode: every selectable point, and the chosen one in orange. */
export function Points({ geometry, pick }: { geometry: THREE.BufferGeometry; pick: Vec | null }) {
  const all = useMemo(() => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    return new THREE.BufferGeometry().setFromPoints(vertices(flat.getAttribute("position").array).map(v => new THREE.Vector3(...v)));
  }, [geometry]);
  const one = useMemo(() => new THREE.BufferGeometry().setFromPoints(pick ? [new THREE.Vector3(...pick)] : []), [pick]);
  return <>
    <points geometry={all} raycast={none}><pointsMaterial color="#ffffff" size={8} sizeAttenuation={false} depthTest={false} /></points>
    {pick && <points geometry={one} raycast={none}><pointsMaterial color="#ff8c1a" size={16} sizeAttenuation={false} depthTest={false} /></points>}
  </>;
}

export function Overlay({ geometry, edit, pick }: { geometry: THREE.BufferGeometry; edit: "face" | "edge"; pick: { at: Vec; normal: Vec } | null }) {
  const wire = useMemo(() => new THREE.EdgesGeometry(geometry, 15), [geometry]);
  const sel = useMemo(() => pick && highlight(geometry, edit, pick.at, pick.normal), [geometry, edit, pick]);
  const fill = useMemo(() => new THREE.BufferGeometry().setFromPoints(sel?.fill ?? []), [sel]);
  return <>
    <lineSegments geometry={wire} raycast={none}><lineBasicMaterial color="#14161a" /></lineSegments>
    {!!sel?.fill.length && <mesh geometry={fill} raycast={none}>
      <meshBasicMaterial color="#ff8c1a" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>}
    {!!sel?.lines.length && <Line points={sel.lines} segments color="#ffa028" lineWidth={4} depthTest={false} raycast={none} />}
  </>;
}
