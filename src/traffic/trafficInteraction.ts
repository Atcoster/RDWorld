import { pickPaintColor } from "./driverAppearances.ts";
import { MAX_PARKED_CARS } from "./parkedTraffic.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset, isPointInZonaColonial } from "./roadGraphHelpers.ts";
import type { ParkedVehicle, TrafficCar, VehicleType } from "./types.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

export interface VehicleSnapshot {
  id: number;
  type: VehicleType;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  radius: number;
  halfWidth: number;
  length: number;
  isParked: boolean;
  hasDriver: boolean;
  driverSeed: number;
  frozen: boolean;
  colorHex: number;
}

export interface JackingFreezeResult {
  id: number;
  type: VehicleType;
  x: number;
  z: number;
  yaw: number;
  colorHex: number;
  isParked: boolean;
  hasDriver: boolean;
  hasPassenger: boolean;
  driverSeed: number;
  passengerSeed: number;
}

export interface ClaimedVehicleResult extends JackingFreezeResult {
  wasOccupied: boolean;
}

export interface ReleaseVehicleInput {
  type: VehicleType;
  x: number;
  z: number;
  yaw: number;
  colorHex?: number;
}

export function getVehicleSnapshots(cars: TrafficCar[], parked: ParkedVehicle[]): VehicleSnapshot[] {
  const out = new Array<VehicleSnapshot>(cars.length + parked.length);
  let k = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    out[k++] = {
      id: c.id, type: c.type, x: c.wx, z: c.wz, yaw: c.yaw, speed: c.speed,
      radius: c.spec.radius, halfWidth: c.spec.halfWidth, length: c.spec.length,
      isParked: false, hasDriver: true, driverSeed: c.driverSeed,
      frozen: Boolean(c.carjackLocked), colorHex: c.colorHex,
    };
  }
  for (let i = 0; i < parked.length; i++) {
    const p = parked[i];
    out[k++] = {
      id: p.id, type: p.type, x: p.wx, z: p.wz, yaw: p.yaw, speed: 0,
      radius: p.spec.radius, halfWidth: p.spec.halfWidth, length: p.spec.length,
      isParked: true, hasDriver: false, driverSeed: 0,
      frozen: Boolean(p.carjackLocked), colorHex: p.colorHex,
    };
  }
  return out;
}

export function freezeVehicleForJacking(cars: TrafficCar[], parked: ParkedVehicle[], id: number): JackingFreezeResult | null {
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (c.id === id) {
      c.carjackLocked = true;
      c.braking = true;
      return {
        id: c.id, type: c.type, x: c.wx, z: c.wz, yaw: c.yaw, colorHex: c.colorHex,
        isParked: false, hasDriver: true, hasPassenger: Boolean(c.hasPassenger),
        driverSeed: c.driverSeed, passengerSeed: c.passengerSeed,
      };
    }
  }
  for (let i = 0; i < parked.length; i++) {
    const p = parked[i];
    if (p.id === id) {
      p.carjackLocked = true;
      return {
        id: p.id, type: p.type, x: p.wx, z: p.wz, yaw: p.yaw, colorHex: p.colorHex,
        isParked: true, hasDriver: false, hasPassenger: false, driverSeed: 0, passengerSeed: 0,
      };
    }
  }
  return null;
}

export function abortVehicleJacking(cars: TrafficCar[], parked: ParkedVehicle[], graph: RoadGraph, id: number): boolean {
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (c.id === id) {
      c.carjackLocked = false;
      const pose = graph.findNearestEdgePose(c.wx, c.wz, 14);
      if (pose) {
        const isHeavy = c.type === "bus" || c.type === "truck";
        if (isHeavy && (pose.edge.noHeavy || pose.edge.isColonial || pose.edge.width < 8.5 || isPointInZonaColonial(c.wx, c.wz))) {
          cars.splice(i, 1);
          return true;
        }
        c.edge = pose.edge;
        c.s = pose.s;
        c.transition = null;
        c.laneOffset = computeLaneOffset(c.edge, c.laneIdx, c.type);
      }
      return true;
    }
  }
  for (let i = 0; i < parked.length; i++) {
    if (parked[i].id === id) {
      parked[i].carjackLocked = false;
      return true;
    }
  }
  return false;
}

export function claimTrafficVehicle(
  cars: TrafficCar[],
  parked: ParkedVehicle[],
  id: number,
  onParkedClaimed: () => void
): ClaimedVehicleResult | null {
  for (let i = 0; i < cars.length; i++) {
    if (cars[i].id === id) {
      const c = cars[i];
      cars.splice(i, 1);
      return {
        id: c.id, type: c.type, x: c.wx, z: c.wz, yaw: c.yaw, colorHex: c.colorHex,
        isParked: false, hasDriver: true, wasOccupied: true, driverSeed: c.driverSeed,
        hasPassenger: Boolean(c.hasPassenger), passengerSeed: c.passengerSeed,
      };
    }
  }
  for (let i = 0; i < parked.length; i++) {
    if (parked[i].id === id) {
      const p = parked[i];
      parked.splice(i, 1);
      onParkedClaimed();
      return {
        id: p.id, type: p.type, x: p.wx, z: p.wz, yaw: p.yaw, colorHex: p.colorHex,
        isParked: true, hasDriver: false, wasOccupied: false, driverSeed: 0, hasPassenger: false, passengerSeed: 0,
      };
    }
  }
  return null;
}

export function releaseVehicleToParked(
  parked: ParkedVehicle[],
  info: ReleaseVehicleInput,
  allocId: () => number
): boolean {
  if (!info || !VEHICLE_SPECS[info.type]) return false;
  const spec = VEHICLE_SPECS[info.type];
  parked.unshift({
    id: allocId(),
    type: info.type,
    spec,
    wx: info.x,
    wz: info.z,
    yaw: info.yaw,
    colorHex: info.colorHex || pickPaintColor(info.type),
    userLeft: true,
  });
  if (parked.length > MAX_PARKED_CARS) parked.pop();
  return true;
}
