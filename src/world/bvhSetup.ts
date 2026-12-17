import * as THREE from "three";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "three-mesh-bvh";

let bvhInitialized = false;

export function initBvhAcceleration(): void {
  if (bvhInitialized) return;
  bvhInitialized = true;
  (THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
  (THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

export function ensureGroupBoundsTree<T extends THREE.Object3D | null | undefined>(obj: T, minTris = 30): T {
  if (!obj) return obj;
  initBvhAcceleration();
  obj.traverse((child: any) => {
    if (!child?.isMesh || child.isInstancedMesh || !child.geometry) return;
    const g = child.geometry as THREE.BufferGeometry;
    if (g.boundsTree) return;
    const pos = g.attributes?.position;
    if (!pos) return;
    const triCount = g.index ? g.index.count / 3 : pos.count / 3;
    if (triCount >= minTris && typeof g.computeBoundsTree === "function") {
      try {
        g.computeBoundsTree();
      } catch { /* skip non-standard geometries cleanly */ }
    }
  });
  return obj;
}
