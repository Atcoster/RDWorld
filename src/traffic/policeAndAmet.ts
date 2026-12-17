import type * as THREE from "three";
import { getNeighborhoodAt } from "../geo/index.ts";
import type { ParkedVehicle, TrafficCar } from "./types.ts";

export interface IncidentInput {
  type?: string;
  x?: number;
  z?: number;
  severity?: number;
}

export interface IncidentReportResult {
  alerted: boolean;
  count: number;
  nearestDist: number;
}

export interface TrafficDebugStats {
  movingCount: number;
  parkedCount: number;
  carDriverCount: number;
  motoRiderCount: number;
  policeCount: number;
  overtakingCount: number;
  busesInColonial: number;
}

export function reportPoliceIncident(
  cars: TrafficCar[],
  { type = "incident", x, z, severity = 1 }: IncidentInput = {}
): IncidentReportResult {
  const ix = Number(x);
  const iz = Number(z);
  if (!Number.isFinite(ix) || !Number.isFinite(iz)) {
    return { alerted: false, count: 0, nearestDist: Infinity };
  }
  const sev = Math.max(0.5, Math.min(3.0, Number(severity) || 1));
  let count = 0;
  let nearestDist = Infinity;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (c.type !== "police" || c.carjackLocked) continue;
    const d = Math.hypot(c.wx - ix, c.wz - iz);
    if (d < nearestDist) nearestDist = d;
    if (d <= 140.0) {
      count++;
      c.alertTimer = Math.max(c.alertTimer || 0, 14.0 + sev * 4.0);
      c.alertTargetX = ix;
      c.alertTargetZ = iz;
      c.alertType = type;
    }
  }
  return { alerted: count > 0, count, nearestDist };
}

export function pushPoliceLightbarForCar(
  c: TrafficCar,
  simTime: number,
  lightbarMesh: THREE.InstancedMesh,
  carMat: THREE.Matrix4,
  localObj: THREE.Object3D,
  tmpMat: THREE.Matrix4,
  col: THREE.Color,
  lightbarCount: number
): number {
  if (c.type !== "police" || (c.alertTimer <= 0 && c.speed <= 0.4) || lightbarCount + 2 > 32) {
    return lightbarCount;
  }
  const freq = c.alertTimer > 0 ? 11.0 : 4.5;
  const phase = Math.floor(simTime * freq + c.id * 1.3) & 1;
  const lz = -0.10;
  const ly = 1.56 - 0.045;

  localObj.position.set(0.34, ly, lz);
  localObj.rotation.set(0, 0, 0);
  localObj.scale.setScalar(phase === 0 ? (c.alertTimer > 0 ? 1.25 : 1.05) : 0.7);
  localObj.updateMatrix();
  tmpMat.multiplyMatrices(carMat, localObj.matrix);
  lightbarMesh.setMatrixAt(lightbarCount, tmpMat);
  lightbarMesh.setColorAt(lightbarCount, col.setHex(phase === 0 ? 0xff1e24 : 0x3b080c));
  lightbarCount++;

  localObj.position.set(-0.34, ly, lz);
  localObj.scale.setScalar(phase === 1 ? (c.alertTimer > 0 ? 1.25 : 1.05) : 0.7);
  localObj.updateMatrix();
  tmpMat.multiplyMatrices(carMat, localObj.matrix);
  lightbarMesh.setMatrixAt(lightbarCount, tmpMat);
  lightbarMesh.setColorAt(lightbarCount, col.setHex(phase === 1 ? 0x1e6eff : 0x091b42));
  lightbarCount++;

  return lightbarCount;
}

export function getTrafficDebugStats(
  cars: TrafficCar[],
  parked: ParkedVehicle[],
  carDriverCount: number,
  motoRiderCount: number
): TrafficDebugStats {
  let policeCount = 0;
  let overtakingCount = 0;
  let busesInColonial = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (c.type === "police") policeCount++;
    if (Math.abs(c.avoidOffset || 0) > 0.25 || Math.abs(c.targetAvoid || 0) > 0.25) overtakingCount++;
    if (c.type === "bus" || c.type === "truck") {
      try {
        const nb = getNeighborhoodAt(c.wx, c.wz);
        if (nb && nb.id === "zona_colonial") busesInColonial++;
      } catch {
        // ignore
      }
    }
  }
  return {
    movingCount: cars.length,
    parkedCount: parked.length,
    carDriverCount,
    motoRiderCount,
    policeCount,
    overtakingCount,
    busesInColonial,
  };
}
