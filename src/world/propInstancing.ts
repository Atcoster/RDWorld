import * as THREE from "three";
import { propLib } from "./propAssets.ts";
import type { PropItem } from "./worldTypes.ts";

export function finalizeInstancedMesh(im: THREE.InstancedMesh): THREE.InstancedMesh {
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  im.frustumCulled = true;
  return im;
}

export function buildGLBInstancedGroup(
  assetKey: string,
  items: PropItem[],
  castShadow = true,
  collectList: THREE.InstancedMesh[] | null = null
): THREE.Group | null {
  const parts = propLib.get(assetKey);
  if (!parts || !items.length) return null;

  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const instMat = new THREE.Matrix4();

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const im = new THREE.InstancedMesh(part.geometry, part.material, items.length);
    im.castShadow = castShadow;
    im.receiveShadow = true;
    im.userData.localMatrix = part.localMatrix;
    im.userData.itemStride = 1;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.yaw || 0, 0);
      const s = it.scale || 1;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      instMat.multiplyMatrices(dummy.matrix, part.localMatrix);
      im.setMatrixAt(i, instMat);
    }
    finalizeInstancedMesh(im);
    group.add(im);
    if (collectList) collectList.push(im);
  }
  return group;
}

export function registerPropMeshes(
  propMeshes: Map<string, THREE.InstancedMesh[]>,
  propKey: string,
  obj: THREE.Object3D | null
): void {
  if (!obj) return;
  let list = propMeshes.get(propKey);
  if (!list) {
    list = [];
    propMeshes.set(propKey, list);
  }
  if ((obj as any).isInstancedMesh) {
    list.push(obj as THREE.InstancedMesh);
  } else if (obj.traverse) {
    obj.traverse((ch: any) => {
      if (ch.isInstancedMesh) list!.push(ch as THREE.InstancedMesh);
    });
  }
}
