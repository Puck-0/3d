// Edit-mode drawing: all sharp edges in dark, the selection in orange.
import { Line } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import type { Vec } from "./doc";
import { highlight } from "./highlight";

const none = () => null; // Overlays must never catch taps.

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
