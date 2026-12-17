import * as THREE from "three";

export const MAX_CAR_OCCUPANTS = 240;
export const MAX_MOTO_OCCUPANTS = 120;
export const CAR_DRIVER_CULL_DIST_SQ = 95 * 95;
export const MOTO_RIDER_CULL_DIST_SQ = 220 * 220;

export interface OccupantPoolMeshes {
  group: THREE.Group;
  carTorso: THREE.InstancedMesh;
  carHead: THREE.InstancedMesh;
  carHair: THREE.InstancedMesh;
  carArm: THREE.InstancedMesh;
  motoTorso: THREE.InstancedMesh;
  motoHead: THREE.InstancedMesh;
  motoHelmet: THREE.InstancedMesh;
  motoArm: THREE.InstancedMesh;
  motoLeg: THREE.InstancedMesh;
}

export function createOccupantPoolMeshes(parentGroup: THREE.Group): OccupantPoolMeshes {
  const occGroup = new THREE.Group();
  occGroup.name = "VehicleOccupants";
  parentGroup.add(occGroup);

  const white = new THREE.Color(0xffffff);
  const makeOccMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, maxCount: number): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(geo, mat, maxCount);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.renderOrder = 1;
    m.castShadow = false;
    m.receiveShadow = true;
    m.count = 0;
    for (let i = 0; i < maxCount; i++) m.setColorAt(i, white);
    occGroup.add(m);
    return m;
  };

  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.18 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });

  const carArmGeo = new THREE.CylinderGeometry(0.040, 0.034, 0.36, 6);
  carArmGeo.rotateX(Math.PI / 2);

  const motoArmGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.48, 6);
  motoArmGeo.rotateX(Math.PI / 2);

  return {
    group: occGroup,
    carTorso: makeOccMesh(new THREE.BoxGeometry(0.34, 0.38, 0.19), clothMat, MAX_CAR_OCCUPANTS),
    carHead: makeOccMesh(new THREE.SphereGeometry(0.112, 8, 6), skinMat, MAX_CAR_OCCUPANTS),
    carHair: makeOccMesh(
      new THREE.SphereGeometry(0.118, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat,
      MAX_CAR_OCCUPANTS
    ),
    carArm: makeOccMesh(carArmGeo, skinMat, MAX_CAR_OCCUPANTS * 2),
    motoTorso: makeOccMesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), clothMat, MAX_MOTO_OCCUPANTS),
    motoHead: makeOccMesh(new THREE.SphereGeometry(0.116, 8, 6), skinMat, MAX_MOTO_OCCUPANTS),
    motoHelmet: makeOccMesh(new THREE.SphereGeometry(0.136, 10, 7), helmetMat, MAX_MOTO_OCCUPANTS),
    motoArm: makeOccMesh(motoArmGeo, skinMat, MAX_MOTO_OCCUPANTS * 2),
    motoLeg: makeOccMesh(new THREE.CylinderGeometry(0.062, 0.046, 0.56, 6), pantMat, MAX_MOTO_OCCUPANTS * 2),
  };
}
