import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { applyFoliageShader } from "./foliageShader.ts";
import { finalizeInstancedMesh } from "./propInstancing.ts";
import { hash01, type PropItem } from "./worldTypes.ts";

export { getProcPalmFrondMat, buildProceduralPalms } from "./vegetationPalms.ts";

let _procLeafCrownMat: THREE.MeshStandardMaterial | null = null;

export function getProcLeafCrownMat(): THREE.MeshStandardMaterial {
  if (!_procLeafCrownMat) {
    const pbr = getPBRMaterials();
    if (pbr.leafClusterMap) pbr.leafClusterMap.userData = { ...(pbr.leafClusterMap.userData || {}), keep: true };
    _procLeafCrownMat = new THREE.MeshStandardMaterial({
      map: pbr.leafClusterMap || null,
      transparent: false,
      alphaTest: 0.45,
      depthWrite: true,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.0,
    });
    applyFoliageShader(_procLeafCrownMat, false);
    _procLeafCrownMat.userData = { keep: true };
  }
  return _procLeafCrownMat;
}

export function buildTropicalShrubs(
  items: PropItem[],
  G: Record<string, any>,
  tileTx: number
): THREE.InstancedMesh {
  const sh = new THREE.InstancedMesh(G.shrub, getProcLeafCrownMat(), items.length);
  sh.name = "TropicalShrubs";
  sh.castShadow = true;
  sh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.yaw || 0, 0);
    dummy.scale.setScalar(it.scale || 1.0);
    dummy.updateMatrix();
    sh.setMatrixAt(i, dummy.matrix);
    const v = it.variant !== undefined ? it.variant : hash01(i * 41 + tileTx);
    if (v < 0.10) {
      col.setRGB(0.86, 0.24, 0.48);
    } else if (v < 0.18) {
      col.setRGB(0.88, 0.28, 0.22);
    } else {
      col.setHSL(0.27 + (v - 0.18) * 0.08, 0.56, 0.30 + ((i % 4) * 0.04));
    }
    sh.setColorAt(i, col);
  }
  if (sh.instanceColor) sh.instanceColor.needsUpdate = true;
  finalizeInstancedMesh(sh);
  return sh;
}

export function buildProceduralShadeTrees(
  items: PropItem[],
  G: Record<string, any>,
  shared: Record<string, any>,
  tileTx: number,
  scaleMul = 1.0,
  hueShift = 0.26
): THREE.Group {
  const grp = new THREE.Group();
  const tr = new THREE.InstancedMesh(G.trunk, shared.trunk, items.length);
  const cr = new THREE.InstancedMesh(G.crown, getProcLeafCrownMat(), items.length);
  tr.castShadow = cr.castShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.yaw || 0, 0);
    dummy.scale.setScalar((it.scale || 1) * scaleMul);
    dummy.updateMatrix();
    tr.setMatrixAt(i, dummy.matrix);
    cr.setMatrixAt(i, dummy.matrix);
    col.setHSL(hueShift + hash01(i * 37 + tileTx) * 0.08, 0.46, 0.33 + hash01(i * 53) * 0.12);
    cr.setColorAt(i, col);
  }
  if (cr.instanceColor) cr.instanceColor.needsUpdate = true;
  finalizeInstancedMesh(tr);
  finalizeInstancedMesh(cr);
  grp.add(tr, cr);
  return grp;
}
