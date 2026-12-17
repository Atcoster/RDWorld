import * as THREE from "three";
import { getDriverAppearance } from "./driverAppearances.ts";
import {
  CAR_DRIVER_CULL_DIST_SQ,
  MAX_CAR_OCCUPANTS,
  MOTO_RIDER_CULL_DIST_SQ,
  createOccupantPoolMeshes,
  type OccupantPoolMeshes,
} from "./occupantMeshes.ts";
import { pushMotoOccupantToPool } from "./occupantMoto.ts";
import type { OccupantCounters, SeatOffset, TrafficCar } from "./types.ts";
import { VEHICLE_SEAT_OFFSETS } from "./vehicleSpecs.ts";

export { CAR_DRIVER_CULL_DIST_SQ, MOTO_RIDER_CULL_DIST_SQ };

export class OccupantSystem {
  meshes: OccupantPoolMeshes;
  private _seatObj = new THREE.Object3D();
  private _partObj = new THREE.Object3D();
  private _worldMat = new THREE.Matrix4();
  private _col = new THREE.Color();
  lastCarDriverCount = 0;
  lastMotoRiderCount = 0;

  constructor(parentGroup: THREE.Group) {
    this._seatObj.rotation.order = "YXZ";
    this.meshes = createOccupantPoolMeshes(parentGroup);
  }

  clear(): void {
    const m = this.meshes;
    m.carTorso.count = 0;
    m.carHead.count = 0;
    m.carHair.count = 0;
    m.carArm.count = 0;
    m.motoTorso.count = 0;
    m.motoHead.count = 0;
    m.motoHelmet.count = 0;
    m.motoArm.count = 0;
    m.motoLeg.count = 0;
    this.lastCarDriverCount = 0;
    this.lastMotoRiderCount = 0;
  }

  pushVehicleOccupants(car: TrafficCar, carMat: THREE.Matrix4, distSq: number, state: OccupantCounters): void {
    if (car.driverEjected) return;
    const seatInfo = VEHICLE_SEAT_OFFSETS[car.type];
    if (!seatInfo) return;
    if (car.type === "motoconcho") {
      if (distSq < MOTO_RIDER_CULL_DIST_SQ) {
        this.pushMotoOccupant(carMat, seatInfo, car.driverSeed, true, state);
        if (car.hasPassenger && seatInfo.passenger) {
          this.pushMotoOccupant(carMat, seatInfo.passenger, car.passengerSeed, false, state);
        }
      }
    } else if (distSq < CAR_DRIVER_CULL_DIST_SQ) {
      this.pushCarOccupant(carMat, seatInfo, seatInfo.pose || "car", car.driverSeed, true, state);
      if (car.hasPassenger) {
        const pSeat = seatInfo.passenger || { x: -0.34, y: seatInfo.y, z: -0.42 };
        this.pushCarOccupant(carMat, pSeat, seatInfo.pose || "car", car.passengerSeed, false, state);
      }
    }
  }

  pushCarOccupant(
    carMat: THREE.Matrix4,
    seat: Pick<SeatOffset, "x" | "y" | "z">,
    pose: string,
    seed: number,
    isDriver: boolean,
    state: OccupantCounters
  ): void {
    const idx = state.carCount;
    if (idx >= MAX_CAR_OCCUPANTS) return;
    state.carCount = idx + 1;

    const app = getDriverAppearance(seed);
    const seatObj = this._seatObj;
    const partObj = this._partObj;
    const wMat = this._worldMat;
    const col = this._col;

    seatObj.position.set(seat.x, seat.y - 0.045, seat.z);
    seatObj.rotation.set(0, 0, 0);
    seatObj.scale.setScalar(1);
    seatObj.updateMatrix();
    seatObj.matrix.premultiply(carMat);

    partObj.position.set(0, 0.29, 0);
    partObj.rotation.set(pose === "car" ? 0.08 : 0.02, 0, 0);
    partObj.scale.setScalar(1);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    this.meshes.carTorso.setMatrixAt(idx, wMat);
    this.meshes.carTorso.setColorAt(idx, col.setHex(app.topHex));

    partObj.position.set(0, 0.61, 0.02);
    partObj.rotation.set(0, 0, 0);
    partObj.scale.set(0.94, 1.06, 0.98);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    this.meshes.carHead.setMatrixAt(idx, wMat);
    this.meshes.carHead.setColorAt(idx, col.setHex(app.skinHex));

    partObj.position.set(0, 0.635, 0.015);
    partObj.rotation.set(0, 0, 0);
    partObj.scale.set(0.96, 1.0, 1.0);
    partObj.updateMatrix();
    wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
    this.meshes.carHair.setMatrixAt(idx, wMat);
    this.meshes.carHair.setColorAt(idx, col.setHex(app.hairHex));

    for (let side = -1; side <= 1; side += 2) {
      const aIdx = state.carArmCount++;
      partObj.position.set(side * (isDriver ? 0.15 : 0.19), isDriver ? 0.37 : 0.27, isDriver ? 0.19 : 0.11);
      partObj.rotation.set(isDriver ? 0.24 : 0.78, -side * (isDriver ? 0.20 : 0.08), 0);
      partObj.scale.setScalar(1);
      partObj.updateMatrix();
      wMat.multiplyMatrices(seatObj.matrix, partObj.matrix);
      this.meshes.carArm.setMatrixAt(aIdx, wMat);
      this.meshes.carArm.setColorAt(aIdx, col.setHex(app.skinHex));
    }
  }

  pushMotoOccupant(
    carMat: THREE.Matrix4,
    seat: Pick<SeatOffset, "x" | "y" | "z">,
    seed: number,
    isDriver: boolean,
    state: OccupantCounters
  ): void {
    pushMotoOccupantToPool(
      this.meshes, this._seatObj, this._partObj, this._worldMat, this._col,
      carMat, seat, seed, isDriver, state
    );
  }

  flush(state: OccupantCounters): void {
    const flushOcc = (mesh: THREE.InstancedMesh, count: number): void => {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    flushOcc(this.meshes.carTorso, state.carCount);
    flushOcc(this.meshes.carHead, state.carCount);
    flushOcc(this.meshes.carHair, state.carCount);
    flushOcc(this.meshes.carArm, state.carArmCount);
    flushOcc(this.meshes.motoTorso, state.motoCount);
    flushOcc(this.meshes.motoHead, state.motoCount);
    flushOcc(this.meshes.motoHelmet, state.motoCount);
    flushOcc(this.meshes.motoArm, state.motoArmCount);
    flushOcc(this.meshes.motoLeg, state.motoLegCount);
    this.lastCarDriverCount = state.carCount;
    this.lastMotoRiderCount = state.motoCount;
  }
}
