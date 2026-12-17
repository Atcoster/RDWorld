import type * as THREE from "three";
import { getDriverAppearance } from "./driverAppearances.ts";
import { MAX_MOTO_OCCUPANTS, type OccupantPoolMeshes } from "./occupantMeshes.ts";
import type { OccupantCounters, SeatOffset } from "./types.ts";

export function pushMotoOccupantToPool(
  meshes: OccupantPoolMeshes,
  seatObj: THREE.Object3D,
  partObj: THREE.Object3D,
  wMat: THREE.Matrix4,
  col: THREE.Color,
  carMat: THREE.Matrix4,
  seat: Pick<SeatOffset, "x" | "y" | "z">,
  seed: number,
  isDriver: boolean,
  state: OccupantCounters
): void {
  const idx = state.motoCount;
  if (idx >= MAX_MOTO_OCCUPANTS) return;
  state.motoCount = idx + 1;

  const app = getDriverAppearance(seed);

  seatObj.position.set(seat.x, seat.y, seat.z);
  seatObj.rotation.set(0, 0, 0);
  seatObj.scale.setScalar(1);
  seatObj.updateMatrix();
  seatObj.matrix.premultiply(carMat);

  const torsoHex = isDriver && app.hasVest ? app.vestHex : app.topHex;
  partObj.position.set(0, 0.32, isDriver ? 0.04 : 0.02);
  partObj.rotation.set(isDriver ? 0.24 : 0.10, 0, 0);
  partObj.scale.setScalar(1);
  partObj.updateMatrix();
  wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
  meshes.motoTorso.setMatrixAt(idx, wMat);
  meshes.motoTorso.setColorAt(idx, col.setHex(torsoHex));

  partObj.position.set(0, isDriver ? 0.64 : 0.62, isDriver ? 0.11 : 0.03);
  partObj.rotation.set(0, 0, 0);
  partObj.scale.set(0.94, 1.04, 0.98);
  partObj.updateMatrix();
  wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
  meshes.motoHead.setMatrixAt(idx, wMat);
  meshes.motoHead.setColorAt(idx, col.setHex(app.skinHex));

  if (app.hasHelmet) {
    partObj.position.set(0, isDriver ? 0.66 : 0.64, isDriver ? 0.11 : 0.03);
    partObj.rotation.set(0, 0, 0);
    partObj.scale.set(1.02, 0.96, 1.10);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    meshes.motoHelmet.setMatrixAt(idx, wMat);
    meshes.motoHelmet.setColorAt(idx, col.setHex(app.helmetHex));
  } else {
    partObj.position.set(0, isDriver ? 0.68 : 0.66, isDriver ? 0.09 : 0.01);
    partObj.rotation.set(0, 0, 0);
    partObj.scale.set(0.90, 0.62, 0.92);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    meshes.motoHelmet.setMatrixAt(idx, wMat);
    meshes.motoHelmet.setColorAt(idx, col.setHex(app.hairHex));
  }

  for (let side = -1; side <= 1; side += 2) {
    const aIdx = state.motoArmCount++;
    if (isDriver) {
      partObj.position.set(side * 0.26, 0.32, 0.38);
      partObj.rotation.set(0.42, side * 0.26, 0);
    } else {
      partObj.position.set(side * 0.20, 0.30, 0.16);
      partObj.rotation.set(0.45, -side * 0.20, 0);
    }
    partObj.scale.setScalar(1);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    meshes.motoArm.setMatrixAt(aIdx, wMat);
    meshes.motoArm.setColorAt(aIdx, col.setHex(app.skinHex));

    const lIdx = state.motoLegCount++;
    partObj.position.set(side * (isDriver ? 0.20 : 0.21), -0.14, isDriver ? 0.08 : 0.05);
    partObj.rotation.set(isDriver ? -0.32 : -0.26, 0, side * (isDriver ? 0.24 : 0.22));
    partObj.scale.setScalar(1);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    meshes.motoLeg.setMatrixAt(lIdx, wMat);
    meshes.motoLeg.setColorAt(lIdx, col.setHex(app.bottomHex));
  }
}
