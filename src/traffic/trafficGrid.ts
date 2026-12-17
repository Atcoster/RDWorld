import type { ParkedVehicle, TrafficCar, TrafficPedestrian } from "./types.ts";

export function gridKey16(x: number, z: number): number {
  const gx = Math.floor(x / 16);
  const gz = Math.floor(z / 16);
  return ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
}

export function rebuildCarGrid(
  cars: TrafficCar[],
  carGrid: Map<number, TrafficCar[]>,
  activeCarKeys: number[]
): void {
  for (let i = 0; i < activeCarKeys.length; i++) {
    const arr = carGrid.get(activeCarKeys[i]);
    if (arr) arr.length = 0;
  }
  activeCarKeys.length = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const key = gridKey16(c.wx, c.wz);
    let arr = carGrid.get(key);
    if (!arr) {
      arr = [];
      carGrid.set(key, arr);
    }
    if (arr.length === 0) activeCarKeys.push(key);
    arr.push(c);
  }
}

export function rebuildPedGrid(
  pedList: TrafficPedestrian[] | null | undefined,
  pedGrid: Map<number, TrafficPedestrian[]>,
  activePedKeys: number[]
): void {
  for (let i = 0; i < activePedKeys.length; i++) {
    const arr = pedGrid.get(activePedKeys[i]);
    if (arr) arr.length = 0;
  }
  activePedKeys.length = 0;
  if (!Array.isArray(pedList) || pedList.length === 0) return;

  for (let i = 0; i < pedList.length; i++) {
    const p = pedList[i];
    if (!p) continue;
    const key = gridKey16(p.x, p.z);
    let arr = pedGrid.get(key);
    if (!arr) {
      arr = [];
      pedGrid.set(key, arr);
    }
    if (arr.length === 0) activePedKeys.push(key);
    arr.push(p);
  }
}

export function rebuildParkedGrid(
  parked: ParkedVehicle[],
  parkedGrid: Map<number, ParkedVehicle[]>,
  activeParkedKeys: number[]
): void {
  for (let i = 0; i < activeParkedKeys.length; i++) {
    const arr = parkedGrid.get(activeParkedKeys[i]);
    if (arr) arr.length = 0;
  }
  activeParkedKeys.length = 0;
  for (let i = 0; i < parked.length; i++) {
    const p = parked[i];
    const key = gridKey16(p.wx, p.wz);
    let arr = parkedGrid.get(key);
    if (!arr) {
      arr = [];
      parkedGrid.set(key, arr);
    }
    if (arr.length === 0) activeParkedKeys.push(key);
    arr.push(p);
  }
}
