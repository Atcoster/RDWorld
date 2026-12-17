import * as THREE from "three";
import type { VehicleAssetEntry, VehicleSpec, VehicleType } from "./types.ts";
import { isGlassMaterial, isPaintableMaterial } from "./vehicleAssetLoader.ts";

export function attachRigLights(
  type: VehicleType,
  spec: VehicleSpec,
  chassisPivot: THREE.Group,
  headlightMats: THREE.Material[],
  taillightMats: THREE.Material[]
): void {
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5d4 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0x7a1212 });
  headlightMats.push(hlMat);
  taillightMats.push(tlMat);

  const hlW = type === "motoconcho" ? 0.18 : 0.30;
  const hlH = type === "motoconcho" ? 0.16 : 0.13;
  const hlGeo = new THREE.BoxGeometry(hlW, hlH, 0.06);
  for (const [lx, ly, lz] of spec.headlightPos) {
    const m = new THREE.Mesh(hlGeo, hlMat);
    m.position.set(lx, ly, lz + 0.03);
    chassisPivot.add(m);
  }

  const tlW = type === "motoconcho" ? 0.16 : 0.32;
  const tlH = type === "motoconcho" ? 0.10 : 0.13;
  const tlGeo = new THREE.BoxGeometry(tlW, tlH, 0.06);
  for (const [lx, ly, lz] of spec.taillightPos) {
    const m = new THREE.Mesh(tlGeo, tlMat);
    m.position.set(lx, ly, lz - 0.03);
    chassisPivot.add(m);
  }
}

export function attachProceduralRigBody(
  type: VehicleType,
  spec: VehicleSpec,
  paintHex: number,
  entry: VehicleAssetEntry,
  root: THREE.Group,
  chassisPivot: THREE.Group,
  frontWheelPivots: THREE.Object3D[],
  wheelSpinMeshes: THREE.Object3D[]
): void {
  const procGroup = new THREE.Group();
  procGroup.name = "procedural_fallback";
  const bufs = entry.procedural;
  if (bufs.bodyGeo) {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: paintHex,
      roughness: 0.32,
      metalness: 0.25,
    });
    const m = new THREE.Mesh(bufs.bodyGeo, bodyMat);
    m.castShadow = true;
    m.receiveShadow = true;
    procGroup.add(m);
  }
  if (bufs.trimGeo) {
    const trimMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      metalness: 0.15,
    });
    const m = new THREE.Mesh(bufs.trimGeo, trimMat);
    m.castShadow = true;
    m.receiveShadow = true;
    procGroup.add(m);
  }
  chassisPivot.add(procGroup);

  const r = spec.wheelRadius;
  const w = type === "motoconcho" ? 0.14 : (type === "bus" || type === "truck" ? 0.34 : 0.25);
  const halfTrack = type === "motoconcho" ? 0 : spec.halfWidth - 0.06;
  const zFront = spec.wheelbase * 0.5;
  const zRear = -spec.wheelbase * 0.5;
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.03, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(w + 0.04, r * 0.9, r * 0.16);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: 0.85, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.28, metalness: 0.72 });

  const coords: [number, number, number, boolean][] = type === "motoconcho"
    ? [[0, r, zFront, true], [0, r, zRear, false]]
    : [
        [halfTrack, r, zFront, true],
        [-halfTrack, r, zFront, true],
        [halfTrack, r, zRear, false],
        [-halfTrack, r, zRear, false],
      ];

  const wheelsGroup = new THREE.Group();
  wheelsGroup.name = "procedural_wheels";
  for (const [wx, wy, wz, isFront] of coords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    const spinGroup = new THREE.Group();
    const tMesh = new THREE.Mesh(tireGeo, tireMat);
    const rMesh = new THREE.Mesh(rimGeo, rimMat);
    const sMesh = new THREE.Mesh(spokeGeo, rimMat);
    tMesh.castShadow = true;
    spinGroup.add(tMesh, rMesh, sMesh);
    steerPivot.add(spinGroup);
    wheelsGroup.add(steerPivot);
    if (isFront) frontWheelPivots.push(steerPivot);
    wheelSpinMeshes.push(spinGroup);
  }
  root.add(wheelsGroup);
}

export function attachGlbRigModel(
  spec: VehicleSpec,
  paintHex: number,
  glbEntry: VehicleAssetEntry,
  root: THREE.Group,
  chassisPivot: THREE.Group,
  frontWheelPivots: THREE.Object3D[],
  wheelSpinMeshes: THREE.Object3D[],
  headlightMats: THREE.Material[],
  taillightMats: THREE.Material[]
): void {
  const oldProc = chassisPivot.getObjectByName("procedural_fallback");
  if (oldProc) chassisPivot.remove(oldProc);
  const oldWheels = root.getObjectByName("procedural_wheels");
  if (oldWheels) root.remove(oldWheels);

  if (!glbEntry.glbRoot) return;
  const clone = glbEntry.glbRoot.clone(true);
  clone.name = "glb_vehicle";
  const foundWheelNodes: THREE.Object3D[] = [];

  const collectWheels = (node: THREE.Object3D): void => {
    if (/^wheel/i.test(node.name)) {
      foundWheelNodes.push(node);
      return;
    }
    for (let i = 0; i < node.children.length; i++) {
      collectWheels(node.children[i]);
    }
  };
  collectWheels(clone);

  clone.traverse((o: any) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      let hasGlass = false;
      const clonedMats = mats.map((m: any) => {
        const cm = m.clone();
        if (isGlassMaterial(cm)) {
          cm.depthWrite = false;
          hasGlass = true;
        }
        if (isPaintableMaterial(cm, o.name, spec) && cm.color) {
          cm.color.setHex(paintHex);
        }
        if (/headlight/i.test(cm.name || "")) {
          headlightMats.push(cm);
        } else if (/taillight/i.test(cm.name || "")) {
          taillightMats.push(cm);
        }
        return cm;
      });
      o.material = Array.isArray(o.material) ? clonedMats : clonedMats[0];
      if (hasGlass) {
        o.castShadow = false;
        o.renderOrder = 2;
      }
    }
  });
  chassisPivot.add(clone);

  frontWheelPivots.length = 0;
  wheelSpinMeshes.length = 0;

  for (const wn of foundWheelNodes) {
    if (!wn.parent) continue;
    const isFront = /front|fl|fr|delant/i.test(wn.name) || wn.position.z > 0.25;
    const origParent = wn.parent;
    const spinPivot = new THREE.Group();
    spinPivot.name = wn.name + "_spinPivot";

    if (isFront) {
      const steerPivot = new THREE.Group();
      steerPivot.name = wn.name + "_steerPivot";
      steerPivot.position.copy(wn.position);
      origParent.add(steerPivot);
      steerPivot.add(spinPivot);
      wn.position.set(0, 0, 0);
      spinPivot.add(wn);
      frontWheelPivots.push(steerPivot);
    } else {
      spinPivot.position.copy(wn.position);
      origParent.add(spinPivot);
      wn.position.set(0, 0, 0);
      spinPivot.add(wn);
    }
    wheelSpinMeshes.push(spinPivot);
  }
}
