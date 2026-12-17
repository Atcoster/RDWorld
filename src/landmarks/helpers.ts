import * as THREE from "three";
import type { LandmarkSpec } from "./catalog.ts";

export function markAssetKeep(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.geometry) {
        mesh.geometry.userData = { ...(mesh.geometry.userData || {}), keep: true };
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        m.userData = { ...(m.userData || {}), keep: true };
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.userData = { ...(std.map.userData || {}), keep: true };
        }
      }
    }
  });
}

export function disposeTransientGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !(mesh.geometry.userData && mesh.geometry.userData.keep)) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && !(m.userData && m.userData.keep)) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map && !(std.map.userData && std.map.userData.keep)) {
            std.map.dispose();
          }
          m.dispose();
        }
      }
    }
  });
}

export function makeMat(
  hex: number,
  roughness = 0.78,
  metalness = 0.05
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
}

export function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function attachLandmarkPlinth(group: THREE.Group, lm: LandmarkSpec): void {
  const dims = lm.dimensions || { width: 24, depth: 18, height: 12 };
  const sx = (lm.scale && lm.scale[0]) || 1;
  const sz = (lm.scale && lm.scale[2]) || 1;

  if (lm.id === "fortaleza_ozama") {
    const bastionGeo = new THREE.BoxGeometry((dims.width / sx) * 1.18, 4.5, (dims.depth / sz) * 1.18);
    const bastionMat = new THREE.MeshStandardMaterial({ color: 0xa69982, roughness: 0.9, metalness: 0.03 });
    const bastion = new THREE.Mesh(bastionGeo, bastionMat);
    bastion.position.y = -2.23;
    bastion.receiveShadow = true;
    bastion.castShadow = true;
    bastion.userData = { keep: true, isPlinth: true };
    group.add(bastion);

    const collarGeo = new THREE.BoxGeometry((dims.width / sx) * 1.06, 1.1, (dims.depth / sz) * 1.06);
    const collar = new THREE.Mesh(collarGeo, bastionMat);
    collar.position.y = -0.52;
    collar.receiveShadow = true;
    collar.userData = { keep: true, isPlinth: true };
    group.add(collar);
  } else {
    const plinthGeo = new THREE.BoxGeometry((dims.width / sx) * 0.94, 3.2, (dims.depth / sz) * 0.94);
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x9b9487, roughness: 0.9, metalness: 0.03 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -1.58;
    plinth.receiveShadow = true;
    plinth.userData = { keep: true, isPlinth: true };
    group.add(plinth);
  }
}

export function normalizeAndAlignGltfRoot(root: THREE.Group): THREE.Box3 {
  markAssetKeep(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.04) {
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
    box.setFromObject(root);
  }
  return box;
}

export function mountLoadedGltfInGroup(group: THREE.Group, root: THREE.Group): void {
  for (let ci = group.children.length - 1; ci >= 0; ci--) {
    const ch = group.children[ci];
    if (ch.userData && ch.userData.isPlinth) continue;
    group.remove(ch);
    disposeTransientGroup(ch);
  }
  group.add(root.clone(true));
}
