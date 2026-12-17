import * as THREE from "three";
import type { RoadGraph, SignalState } from "./roadGraph.ts";
import { SIGNAL_CYCLE_SEC, hashCoord } from "./roadGraphHelpers.ts";
import type { RoadNode, WorldLike } from "./types.ts";

export function getSignalStateAt(
  graph: RoadGraph,
  simTime: number,
  x: number,
  z: number,
  approachGroup = 0
): SignalState {
  const grp = approachGroup === 1 ? 1 : 0;
  const sigNodes = graph.signalNodes;
  let bestNode: RoadNode | null = null;
  let bestD2 = 625.0; // 25m radius
  for (let i = 0; i < sigNodes.length; i++) {
    const nd = sigNodes[i];
    const dx = nd.x - x;
    const dz = nd.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestNode = nd;
    }
  }
  if (bestNode) {
    return graph.getSignalState(bestNode, grp, simTime);
  }
  const fallbackPhase = hashCoord(x, z) * SIGNAL_CYCLE_SEC;
  const t = (simTime + fallbackPhase) % SIGNAL_CYCLE_SEC;
  if (grp === 0) {
    if (t < 11.0) return "green";
    if (t < 13.5) return "yellow";
    return "red";
  }
  if (t >= 14.0 && t < 25.0) return "green";
  if (t >= 25.0 && t < 27.5) return "yellow";
  return "red";
}

export function createSignalOrbMesh(group: THREE.Group, col: THREE.Color): THREE.InstancedMesh {
  const sigLensGeo = new THREE.SphereGeometry(0.155, 10, 8);
  sigLensGeo.scale(1.0, 1.0, 0.45);
  const mesh = new THREE.InstancedMesh(
    sigLensGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    480
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  for (let i = 0; i < 480; i++) mesh.setColorAt(i, col.setHex(0x33ff66));
  group.add(mesh);
  return mesh;
}

export function renderTrafficSignalOrbs(
  world: WorldLike | null | undefined,
  graph: RoadGraph,
  simTime: number,
  sigOrbMesh: THREE.InstancedMesh,
  dummy: THREE.Object3D,
  col: THREE.Color,
  px: number,
  pz: number
): void {
  let sigCount = 0;
  if (world && typeof world.getTrafficLightsNear === "function") {
    const masts = world.getTrafficLightsNear(px, pz, 180);
    if (Array.isArray(masts)) {
      const headOffsetsX = [3.75, 2.05];
      const sideOffsetsZ = [0.175, -0.175];
      for (let i = 0; i < masts.length && sigCount + 4 <= 480; i++) {
        const m = masts[i];
        if (!Number.isFinite(m.poleX) || !Number.isFinite(m.poleZ) || !Number.isFinite(m.armYaw)) {
          continue;
        }
        const grp = typeof m.approachGroup === "number"
          ? m.approachGroup
          : (Math.abs(m.dirZ || 0) >= Math.abs(m.dirX || 0) ? 0 : 1);
        const st = getSignalStateAt(graph, simTime, m.x, m.z, grp);
        const hex = st === "green" ? 0x1ef562 : st === "yellow" ? 0xffc61a : 0xff261e;
        const ly = (m.poleY || 0) + (st === "red" ? 5.50 : st === "yellow" ? 5.20 : 4.90);
        const cy = Math.cos(m.armYaw!);
        const sy = Math.sin(m.armYaw!);
        for (let h = 0; h < headOffsetsX.length; h++) {
          const lx = headOffsetsX[h];
          for (let sIdx = 0; sIdx < sideOffsetsZ.length; sIdx++) {
            const lz = sideOffsetsZ[sIdx];
            const wx = m.poleX! + lx * cy + lz * sy;
            const wz = m.poleZ! - lx * sy + lz * cy;
            dummy.position.set(wx, ly, wz);
            dummy.rotation.set(0, m.armYaw!, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            sigOrbMesh.setMatrixAt(sigCount, dummy.matrix);
            sigOrbMesh.setColorAt(sigCount, col.setHex(hex));
            sigCount++;
          }
        }
      }
    }
  }
  sigOrbMesh.count = sigCount;
  sigOrbMesh.instanceMatrix.needsUpdate = true;
  if (sigOrbMesh.instanceColor) sigOrbMesh.instanceColor.needsUpdate = true;
}
