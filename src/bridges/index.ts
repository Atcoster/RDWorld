import * as THREE from "three";
import { getEnrichedBridgeSpecs } from "../terrain/index.ts";
import { makeMeshFromBuf, type GeometryBuffer } from "./geometryHelpers.ts";
import { appendFloatingBridge } from "./floatingBridge.ts";
import { appendMajorBridge } from "./majorBridges.ts";

export { buildUrbanOverpasses, type UrbanOverpassInput } from "./overpasses.ts";
export type { GeometryBuffer } from "./geometryHelpers.ts";

export function buildOzamaBridges(scene?: THREE.Scene | null): THREE.Group {
  const specs = getEnrichedBridgeSpecs();
  const group = new THREE.Group();
  group.name = "OzamaBridgesGroup";
  group.userData = { keep: true };

  const concreteBuf: GeometryBuffer = { pos: [], col: [] };
  const steelBuf: GeometryBuffer = { pos: [], col: [] };
  const cablePositions: number[] = [];

  for (const b of specs) {
    if (b.style === "floating_pontoon") {
      appendFloatingBridge(b, concreteBuf, steelBuf);
    } else {
      appendMajorBridge(b, concreteBuf, steelBuf, cablePositions);
    }
  }

  const cMesh = makeMeshFromBuf(concreteBuf, 0.84, 0.04, "OzamaBridgesConcrete");
  if (cMesh) group.add(cMesh);

  const sMesh = makeMeshFromBuf(steelBuf, 0.46, 0.58, "OzamaBridgesSteel");
  if (sMesh) group.add(sMesh);

  if (cablePositions.length) {
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute("position", new THREE.Float32BufferAttribute(cablePositions, 3));
    const cMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1 });
    cGeo.userData = { keep: true };
    cMat.userData = { keep: true };
    const lines = new THREE.LineSegments(cGeo, cMat);
    lines.name = "OzamaBridgesCables";
    lines.userData = { keep: true };
    group.add(lines);
  }

  if (scene) scene.add(group);
  return group;
}
