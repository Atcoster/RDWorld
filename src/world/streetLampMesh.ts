import * as THREE from "three";
import { buildGLBInstancedGroup, finalizeInstancedMesh, registerPropMeshes } from "./propInstancing.ts";
import type { PropItem, TrafficLightItem } from "./worldTypes.ts";

export function buildTrafficLightsMesh(
  trafficLights: TrafficLightItem[],
  useGLB: boolean,
  G: Record<string, any>,
  pbr: Record<string, any>,
  alwaysVisible: THREE.Group,
  dummy: THREE.Object3D
): void {
  if (!trafficLights.length) return;
  const tlItems: PropItem[] = trafficLights.map((tl) => ({
    x: tl.poleX,
    y: tl.poleY || 0,
    z: tl.poleZ,
    yaw: tl.armYaw,
    scale: 1,
  }));
  const glbMesh = useGLB ? buildGLBInstancedGroup("traffic_light", tlItems, true) : null;
  if (glbMesh) {
    alwaysVisible.add(glbMesh);
    return;
  }
  const n = tlItems.length;
  const mast = new THREE.InstancedMesh(G.tlMast, pbr.pole, n);
  const arm = new THREE.InstancedMesh(G.tlArm, pbr.pole, n);
  const box = new THREE.InstancedMesh(G.tlBox, pbr.metalDark, n);
  const red = new THREE.InstancedMesh(G.tlRed, G.tlRedMat, n);
  const yel = new THREE.InstancedMesh(G.tlYel, G.tlYelMat, n);
  const grn = new THREE.InstancedMesh(G.tlGrn, G.tlGrnMat, n);
  mast.castShadow = true;
  for (let i = 0; i < n; i++) {
    const it = tlItems[i];
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.yaw || 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mast.setMatrixAt(i, dummy.matrix);
    arm.setMatrixAt(i, dummy.matrix);
    box.setMatrixAt(i, dummy.matrix);
    red.setMatrixAt(i, dummy.matrix);
    yel.setMatrixAt(i, dummy.matrix);
    grn.setMatrixAt(i, dummy.matrix);
  }
  for (const m of [mast, arm, box, red, yel, grn]) finalizeInstancedMesh(m);
  alwaysVisible.add(mast, arm, box, red, yel, grn);
}

export function buildColonialLampsMesh(
  colonialLamps: PropItem[],
  useGLB: boolean,
  G: Record<string, any>,
  pbr: Record<string, any>,
  detailVisible: THREE.Group,
  propMeshes: Map<string, THREE.InstancedMesh[]>,
  dummy: THREE.Object3D
): void {
  if (!colonialLamps || !colonialLamps.length) return;
  const glbMesh = useGLB ? buildGLBInstancedGroup("colonial_lamp", colonialLamps, true) : null;
  if (glbMesh) {
    detailVisible.add(glbMesh);
    registerPropMeshes(propMeshes, "colonialLamps", glbMesh);
    return;
  }
  const n = colonialLamps.length;
  const ironMat = pbr.colonialIron || pbr.metalDark;
  const base = new THREE.InstancedMesh(G.colLampBase, ironMat, n);
  const post = new THREE.InstancedMesh(G.colLampPost, ironMat, n);
  const lant = new THREE.InstancedMesh(G.colLampLantern, pbr.lamp, n);
  const cap = new THREE.InstancedMesh(G.colLampCap, ironMat, n);
  base.castShadow = post.castShadow = true;
  for (let i = 0; i < n; i++) {
    const it = colonialLamps[i];
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.yaw || 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    base.setMatrixAt(i, dummy.matrix);
    post.setMatrixAt(i, dummy.matrix);
    lant.setMatrixAt(i, dummy.matrix);
    cap.setMatrixAt(i, dummy.matrix);
  }
  for (const m of [base, post, lant, cap]) {
    finalizeInstancedMesh(m);
    registerPropMeshes(propMeshes, "colonialLamps", m);
  }
  detailVisible.add(base, post, lant, cap);
}

export function buildPolesAndCablesMesh(
  poles: PropItem[],
  G: Record<string, any>,
  pbr: Record<string, any>,
  shared: Record<string, any>,
  propMeshes: Map<string, THREE.InstancedMesh[]>,
  dummy: THREE.Object3D
): THREE.Group | null {
  if (!poles.length) return null;
  const lampsAndCables = new THREE.Group();
  const n = poles.length;
  const po = new THREE.InstancedMesh(G.pole, pbr.pole, n);
  const ar = new THREE.InstancedMesh(G.lampArm, pbr.pole, n);
  const la = new THREE.InstancedMesh(G.lampHead, pbr.lamp, n);
  po.castShadow = true;

  const cable: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = poles[i];
    const py0 = p.y || 0;
    dummy.position.set(p.x, py0, p.z);
    dummy.rotation.set(0, p.yaw || 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    po.setMatrixAt(i, dummy.matrix);
    ar.setMatrixAt(i, dummy.matrix);
    la.setMatrixAt(i, dummy.matrix);

    if (i > 0) {
      const prev = poles[i - 1];
      const prevY = prev.y || 0;
      const span = Math.hypot(p.x - prev.x, p.z - prev.z);
      const sameChain = prev.chainId !== undefined && p.chainId !== undefined && prev.chainId === p.chainId;
      if (sameChain && span > 5 && span < 42 && Math.abs(py0 - prevY) < 4.0) {
        let last: [number, number, number] | null = null;
        for (let s = 0; s <= 6; s++) {
          const t = s / 6;
          const x = prev.x + (p.x - prev.x) * t;
          const z = prev.z + (p.z - prev.z) * t;
          const y = prevY + (py0 - prevY) * t + 7.15 - 4 * 0.65 * t * (1 - t);
          if (last) cable.push(last[0], last[1], last[2], x, y, z);
          last = [x, y, z];
        }
      }
    }
  }
  finalizeInstancedMesh(po);
  finalizeInstancedMesh(ar);
  finalizeInstancedMesh(la);
  registerPropMeshes(propMeshes, "poles", po);
  registerPropMeshes(propMeshes, "poles", ar);
  registerPropMeshes(propMeshes, "poles", la);
  lampsAndCables.add(po, ar, la);
  if (cable.length) {
    const cg = new THREE.BufferGeometry();
    cg.setAttribute("position", new THREE.Float32BufferAttribute(cable, 3));
    lampsAndCables.add(new THREE.LineSegments(cg, shared.cable));
  }
  return lampsAndCables;
}
