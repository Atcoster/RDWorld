import * as THREE from "three";
import { buildGLBInstancedGroup, finalizeInstancedMesh, registerPropMeshes } from "./propInstancing.ts";
import type { PropData, PropItem, RoofProps } from "./worldTypes.ts";

export function buildRooftopPropsMeshes(
  rp: RoofProps,
  useGLB: boolean,
  G: Record<string, any>,
  pbr: Record<string, any>,
  detailVisible: THREE.Group,
  microVisible: THREE.Group,
  dummy: THREE.Object3D
): void {
  if (rp.tinacos.length) {
    const glbMesh = useGLB ? buildGLBInstancedGroup("tinaco", rp.tinacos, false) : null;
    if (glbMesh) {
      detailVisible.add(glbMesh);
    } else {
      const blues = rp.tinacos.filter((t) => t.isBlue);
      const blacks = rp.tinacos.filter((t) => !t.isBlue);
      const addTankBatch = (arr: PropItem[], mat: THREE.Material) => {
        if (!arr.length) return;
        const body = new THREE.InstancedMesh(G.tinacoBody, mat, arr.length);
        const stand = new THREE.InstancedMesh(G.tinacoStand, G.bulkheadMat, arr.length);
        for (let i = 0; i < arr.length; i++) {
          const it = arr[i];
          dummy.position.set(it.x, it.y || 0, it.z);
          dummy.rotation.set(0, it.yaw || 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          body.setMatrixAt(i, dummy.matrix);
          stand.setMatrixAt(i, dummy.matrix);
        }
        finalizeInstancedMesh(body);
        finalizeInstancedMesh(stand);
        detailVisible.add(body, stand);
      };
      addTankBatch(blues, pbr.tinacoBlue);
      addTankBatch(blacks, pbr.tinacoBlack);
    }
  }

  if (rp.acs.length) {
    const dishItems = useGLB ? rp.acs.slice(0, Math.min(36, Math.ceil(rp.acs.length * 0.45))) : [];
    const boxItems = useGLB ? rp.acs.slice(dishItems.length) : rp.acs;
    if (dishItems.length) {
      const glbDish = buildGLBInstancedGroup("rooftop_ac_dish", dishItems, false);
      if (glbDish) microVisible.add(glbDish);
    }
    if (boxItems.length) {
      const im = new THREE.InstancedMesh(G.acBox, pbr.acUnit, boxItems.length);
      for (let i = 0; i < boxItems.length; i++) {
        const it = boxItems[i];
        dummy.position.set(it.x, it.y || 0, it.z);
        dummy.rotation.set(0, it.yaw || 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      finalizeInstancedMesh(im);
      detailVisible.add(im);
    }
  }

  if (rp.bulkheads.length) {
    const im = new THREE.InstancedMesh(G.bulkhead, G.bulkheadMat, rp.bulkheads.length);
    im.castShadow = true;
    im.receiveShadow = true;
    for (let i = 0; i < rp.bulkheads.length; i++) {
      const it = rp.bulkheads[i];
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.yaw || 0, 0);
      dummy.scale.set(it.scale || 1, 1, it.scale || 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    finalizeInstancedMesh(im);
    detailVisible.add(im);
  }

  if (rp.antennas.length) {
    const mast = new THREE.InstancedMesh(G.antennaMast, pbr.metalDark, rp.antennas.length);
    const cross = new THREE.InstancedMesh(G.antennaCross, pbr.metalDark, rp.antennas.length);
    for (let i = 0; i < rp.antennas.length; i++) {
      const it = rp.antennas[i];
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.yaw || 0, 0);
      dummy.scale.setScalar(it.scale || 1);
      dummy.updateMatrix();
      mast.setMatrixAt(i, dummy.matrix);
      cross.setMatrixAt(i, dummy.matrix);
    }
    finalizeInstancedMesh(mast);
    finalizeInstancedMesh(cross);
    detailVisible.add(mast, cross);
  }
}

export function buildManholesAndDrains(
  propData: PropData,
  useGLB: boolean,
  G: Record<string, any>,
  shared: Record<string, any>,
  microVisible: THREE.Group,
  propMeshes: Map<string, THREE.InstancedMesh[]>,
  dummy: THREE.Object3D
): void {
  if (propData.manholes.length) {
    const mhItems = propData.manholes.map((m) => ({ x: m.x, y: (m.y || 0) + 0.060, z: m.z, yaw: 0, scale: 1 }));
    const glbMh = useGLB ? buildGLBInstancedGroup("manhole_cover", mhItems, false) : null;
    if (glbMh) {
      microVisible.add(glbMh);
      registerPropMeshes(propMeshes, "manholes", glbMh);
    } else {
      const mh = new THREE.InstancedMesh(G.manhole, shared.manhole, propData.manholes.length);
      mh.castShadow = false;
      for (let i = 0; i < propData.manholes.length; i++) {
        const m = propData.manholes[i];
        dummy.position.set(m.x, (m.y || 0) + 0.074, m.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mh.setMatrixAt(i, dummy.matrix);
      }
      finalizeInstancedMesh(mh);
      microVisible.add(mh);
      registerPropMeshes(propMeshes, "manholes", mh);
    }
  }
  if (propData.drains.length) {
    const dr = new THREE.InstancedMesh(G.drain, G.drainMat, propData.drains.length);
    dr.castShadow = false;
    for (let i = 0; i < propData.drains.length; i++) {
      const d = propData.drains[i];
      dummy.position.set(d.x, (d.y || 0) + 0.072, d.z);
      dummy.rotation.set(0, d.yaw || 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      dr.setMatrixAt(i, dummy.matrix);
    }
    finalizeInstancedMesh(dr);
    microVisible.add(dr);
    registerPropMeshes(propMeshes, "drains", dr);
  }
}
