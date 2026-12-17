import type {
  ParkedVehicle,
  PlayerVehicleState,
  TrafficCar,
  TrafficPedestrian,
} from "./types.ts";

export function computePedestrianSpeedCap(
  pedGrid: Map<number, TrafficPedestrian[]>,
  activePedKeys: number[],
  c: TrafficCar,
  desiredSpeed: number
): number {
  if (activePedKeys.length === 0) return desiredSpeed;
  const spec = c.spec;
  const fx = Math.sin(c.yaw);
  const fz = Math.cos(c.yaw);
  const rx = -fz;
  const rz = fx;
  const halfL = spec.length * 0.5;
  const stopRange = Math.max(8.5, halfL + 1.5 + c.speed * 1.15);

  const minGx = Math.floor((c.wx - stopRange - halfL) / 16);
  const maxGx = Math.floor((c.wx + stopRange + halfL) / 16);
  const minGz = Math.floor((c.wz - stopRange - halfL) / 16);
  const maxGz = Math.floor((c.wz + stopRange + halfL) / 16);

  let cap = desiredSpeed;
  for (let gz = minGz; gz <= maxGz; gz++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
      const arr = pedGrid.get(key);
      if (!arr || !arr.length) continue;
      for (let k = 0; k < arr.length; k++) {
        const p = arr[k];
        const dx = p.x - c.wx;
        const dz = p.z - c.wz;
        const forward = dx * fx + dz * fz;
        const bumperDist = forward - halfL;
        if (forward < 0.2 || bumperDist > stopRange) continue;
        const lateral = Math.abs(dx * rx + dz * rz);
        const onRoad = p.isOnRoad === true;
        const touchingBumper =
          !onRoad && p.role !== "amet" && bumperDist >= -0.1 && bumperDist <= 0.85 && lateral < spec.halfWidth + 0.30;
        if (!onRoad && !touchingBumper) continue;
        if (onRoad && lateral >= spec.halfWidth + 0.45) continue;

        if (bumperDist <= 1.8) return 0;
        const safeV = Math.sqrt(Math.max(0, 2 * (spec.aiDecel * 0.78) * (bumperDist - 1.5)));
        if (safeV < cap) cap = safeV;
      }
    }
  }
  return cap;
}

export function hasVehicleWithin(
  carGrid: Map<number, TrafficCar[]>,
  parkedGrid: Map<number, ParkedVehicle[]>,
  playerVehicle: PlayerVehicleState | null,
  c: TrafficCar,
  radius = 7.0
): boolean {
  const r2 = radius * radius;
  const minGx = Math.floor((c.wx - radius - 2) / 16);
  const maxGx = Math.floor((c.wx + radius + 2) / 16);
  const minGz = Math.floor((c.wz - radius - 2) / 16);
  const maxGz = Math.floor((c.wz + radius + 2) / 16);
  for (let gz = minGz; gz <= maxGz; gz++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
      const cars = carGrid.get(key);
      if (cars) {
        for (let i = 0; i < cars.length; i++) {
          const o = cars[i];
          if (o === c) continue;
          const dx = o.wx - c.wx;
          const dz = o.wz - c.wz;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
      const parked = parkedGrid.get(key);
      if (parked) {
        for (let i = 0; i < parked.length; i++) {
          const p = parked[i];
          const dx = p.wx - c.wx;
          const dz = p.wz - c.wz;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
    }
  }
  if (playerVehicle) {
    const dx = playerVehicle.x - c.wx;
    const dz = playerVehicle.z - c.wz;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}
