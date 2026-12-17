import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { applyFoliageShader } from "./foliageShader.ts";
import { finalizeInstancedMesh } from "./propInstancing.ts";
import type { PropItem } from "./worldTypes.ts";

let _procPalmFrondMat: THREE.MeshStandardMaterial | null = null;

export function getProcPalmFrondMat(): THREE.MeshStandardMaterial {
  if (!_procPalmFrondMat) {
    const pbr = getPBRMaterials();
    if (pbr.palmFrondMap) pbr.palmFrondMap.userData = { ...(pbr.palmFrondMap.userData || {}), keep: true };
    _procPalmFrondMat = new THREE.MeshStandardMaterial({
      map: pbr.palmFrondMap || null,
      transparent: false,
      alphaTest: 0.42,
      depthWrite: true,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0.0,
    });
    applyFoliageShader(_procPalmFrondMat, true);
    _procPalmFrondMat.userData = { keep: true };
  }
  return _procPalmFrondMat;
}

export function buildProceduralPalms(
  items: PropItem[],
  G: Record<string, any>,
  shared: Record<string, any>,
  heightMul: number
): THREE.Group {
  const grp = new THREE.Group();
  const n = items.length;
  const frondsPerPalm = 9;
  const tr = new THREE.InstancedMesh(G.palmTrunk, shared.trunkPalm, n);
  const cs = new THREE.InstancedMesh(G.palmCrownshaft, G.crownshaftMat, n);
  const fr = new THREE.InstancedMesh(G.frond, getProcPalmFrondMat(), n * frondsPerPalm);
  fr.userData.itemStride = frondsPerPalm;
  tr.castShadow = fr.castShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const it = items[i];
    const s = (it.scale || 1) * heightMul;
    const baseY = it.y || 0;
    dummy.position.set(it.x, baseY, it.z);
    dummy.rotation.set(0, it.yaw || 0, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    tr.setMatrixAt(i, dummy.matrix);
    cs.setMatrixAt(i, dummy.matrix);

    for (let f = 0; f < frondsPerPalm; f++) {
      const ang = (f / frondsPerPalm) * Math.PI * 2 + (it.yaw || 0);
      const droop = f % 2 === 0 ? -0.35 : -0.68;
      dummy.position.set(it.x, baseY + 7.5 * s, it.z);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(droop, ang, 0);
      dummy.scale.setScalar(s * (0.9 + (f % 3) * 0.1));
      dummy.updateMatrix();
      fr.setMatrixAt(i * frondsPerPalm + f, dummy.matrix);
      col.setHSL(0.28 + (f % 3) * 0.02, 0.45, 0.32 + (f % 2) * 0.06);
      fr.setColorAt(i * frondsPerPalm + f, col);
    }
  }
  if (fr.instanceColor) fr.instanceColor.needsUpdate = true;
  finalizeInstancedMesh(tr);
  finalizeInstancedMesh(cs);
  finalizeInstancedMesh(fr);
  grp.add(tr, cs, fr);
  return grp;
}
