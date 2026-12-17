import type { RoadGraph } from "./roadGraph.ts";
import { vehiclesObbClose } from "./roadGraphHelpers.ts";
import { rebuildCarGrid } from "./trafficGrid.ts";
import type { SampleOut, TrafficCar, WorldLike } from "./types.ts";

function resolveStillOverlapping(
  graph: RoadGraph,
  world: WorldLike | null | undefined,
  sample: SampleOut,
  victim: TrafficCar,
  leader: TrafficCar
): boolean {
  if (!victim.transition && victim.edge && victim.s >= 1.5) {
    const candS = Math.max(0, victim.s - 1.35);
    graph.sampleEdge(victim.edge, candS, victim.laneOffset, sample);
    let wx = sample.x;
    let wz = sample.z;
    if (world && typeof world.collide === "function") {
      [wx, wz] = world.collide(wx, wz, victim.spec.halfWidth * 0.82);
    }
    const candObbHit = vehiclesObbClose(
      leader.wx, leader.wz, leader.yaw, leader.spec.halfWidth, leader.spec.length * 0.5,
      wx, wz, sample.yaw, victim.spec.halfWidth, victim.spec.length * 0.5, 0.18
    );
    if (Math.hypot(wx - leader.wx, wz - leader.wz) >= 3.25 && !candObbHit) {
      victim.s = candS;
      victim.avoidOffset = 0;
      victim.wx = wx;
      victim.wz = wz;
      return true;
    }
  }

  if (!leader.transition && !leader.carjackLocked && leader.edge && leader.s + 1.4 < leader.edge.len - 2.0) {
    const nextLeadS = Math.min(leader.edge.len - 1.5, leader.s + 1.0);
    graph.sampleEdge(leader.edge, nextLeadS, leader.laneOffset + leader.avoidOffset, sample);
    let lwx = sample.x;
    let lwz = sample.z;
    if (world && typeof world.collide === "function") {
      [lwx, lwz] = world.collide(lwx, lwz, leader.spec.halfWidth * 0.82);
    }
    const leadObbHit = vehiclesObbClose(
      lwx, lwz, sample.yaw, leader.spec.halfWidth, leader.spec.length * 0.5,
      victim.wx, victim.wz, victim.yaw, victim.spec.halfWidth, victim.spec.length * 0.5, 0.18
    );
    if (Math.hypot(lwx - victim.wx, lwz - victim.wz) >= 3.25 && !leadObbHit) {
      leader.s = nextLeadS;
      leader.wx = lwx;
      leader.wz = lwz;
      return true;
    }
  }
  return false;
}

export function enforceActiveVehicleSeparation(
  cars: TrafficCar[],
  carGrid: Map<number, TrafficCar[]>,
  activeCarKeys: number[],
  graph: RoadGraph,
  world: WorldLike | null | undefined,
  sample: SampleOut,
  spawnReplacement: (px: number, pz: number) => TrafficCar | null,
  px: number,
  pz: number
): void {
  rebuildCarGrid(cars, carGrid, activeCarKeys);
  for (let pass = 0; pass < 3; pass++) {
    let adjusted = false;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.carjackLocked || a._recycleOverlap) continue;
      const minGx = Math.floor((a.wx - 12) / 16);
      const maxGx = Math.floor((a.wx + 12) / 16);
      const minGz = Math.floor((a.wz - 12) / 16);
      const maxGz = Math.floor((a.wz + 12) / 16);
      for (let gz = minGz; gz <= maxGz; gz++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
          const arr = carGrid.get(key);
          if (!arr || !arr.length) continue;
          for (let j = 0; j < arr.length; j++) {
            const b = arr[j];
            if (b.id <= a.id || b._recycleOverlap) continue;
            const dx = b.wx - a.wx;
            const dz = b.wz - a.wz;
            const d2 = dx * dx + dz * dz;
            if (d2 > 12.5 * 12.5) continue;
            const d = Math.sqrt(d2);
            const obbHit = vehiclesObbClose(
              a.wx, a.wz, a.yaw, a.spec.halfWidth, a.spec.length * 0.5,
              b.wx, b.wz, b.yaw, b.spec.halfWidth, b.spec.length * 0.5, 0.22
            );
            if (d >= 3.25 && !obbHit) continue;

            const aFwdDot = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw);
            const bFwdDot = -dx * Math.sin(b.yaw) - dz * Math.cos(b.yaw);
            let victim = a;
            let leader = b;
            if (
              !b.carjackLocked &&
              (bFwdDot > aFwdDot + 0.15 || (Math.abs(bFwdDot - aFwdDot) <= 0.15 && (b.transition && !a.transition ? false : b.id < a.id)))
            ) {
              victim = b;
              leader = a;
            }
            if (victim.carjackLocked && !leader.carjackLocked) {
              const tmp = victim;
              victim = leader;
              leader = tmp;
            }

            if (victim._prevWx !== undefined && victim._prevWz !== undefined) {
              const prevDist = Math.hypot(victim._prevWx - leader.wx, victim._prevWz - leader.wz);
              if (prevDist > d + 0.01 || prevDist >= 3.25) {
                victim.wx = victim._prevWx;
                victim.wz = victim._prevWz;
                victim.yaw = victim._prevYaw!;
                victim.s = victim._prevS!;
                if (victim.transition) victim.transition.progress = victim._prevProg!;
              }
            }
            victim.speed = 0;
            victim.braking = true;
            adjusted = true;

            const nd = Math.hypot(victim.wx - leader.wx, victim.wz - leader.wz);
            const stillHit = vehiclesObbClose(
              leader.wx, leader.wz, leader.yaw, leader.spec.halfWidth, leader.spec.length * 0.5,
              victim.wx, victim.wz, victim.yaw, victim.spec.halfWidth, victim.spec.length * 0.5, 0.18
            );
            if (nd < 3.25 || stillHit) {
              if (!resolveStillOverlapping(graph, world, sample, victim, leader)) {
                victim._recycleOverlap = true;
              }
            }
          }
        }
      }
    }
    if (!adjusted) break;
    rebuildCarGrid(cars, carGrid, activeCarKeys);
  }

  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    if (!c._recycleOverlap) continue;
    delete c._recycleOverlap;
    const fresh = spawnReplacement(px, pz);
    if (fresh) cars[i] = fresh;
    else cars.splice(i, 1);
  }
}

export function pushPlayerOutOfVehicles(
  cars: TrafficCar[],
  parked: { wx: number; wz: number; spec: { halfWidth: number } }[],
  x: number,
  z: number,
  r: number
): [number, number] {
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const dx = x - c.wx;
    const dz = z - c.wz;
    const R = Math.min(c.spec.halfWidth + 0.35, 1.45) + r;
    const d2 = dx * dx + dz * dz;
    if (d2 < R * R && d2 > 1e-9) {
      const d = Math.sqrt(d2);
      x = c.wx + (dx / d) * R;
      z = c.wz + (dz / d) * R;
    }
  }
  for (let i = 0; i < parked.length; i++) {
    const p = parked[i];
    const dx = x - p.wx;
    const dz = z - p.wz;
    const R = Math.min(p.spec.halfWidth + 0.35, 1.45) + r;
    const d2 = dx * dx + dz * dz;
    if (d2 < R * R && d2 > 1e-9) {
      const d = Math.sqrt(d2);
      x = p.wx + (dx / d) * R;
      z = p.wz + (dz / d) * R;
    }
  }
  return [x, z];
}
