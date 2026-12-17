import { checkHazardAhead } from "./obstacleAvoidance.ts";
import type { RoadGraph } from "./roadGraph.ts";
import type { ParkedVehicle, PlayerVehicleState, ProjOut, TrafficCar } from "./types.ts";

export interface ObstacleSensorAccum {
  desiredSpeed: number;
  baseLaneBlocked: boolean;
  obsNeedAvoid: boolean;
  bestObsGap: number;
  bestObsLat: number;
  bestObsHalfW: number;
  blockedByPlayer: boolean;
}

export function evaluateParkedAndPlayerObstacles(
  c: TrafficCar,
  graph: RoadGraph,
  parkedGrid: Map<number, ParkedVehicle[]>,
  proj: ProjOut,
  pv: PlayerVehicleState | null,
  pvHalfW: number,
  pvHalfL: number,
  px: number,
  pz: number,
  acc: ObstacleSensorAccum
): void {
  const spec = c.spec;
  const curLat = c.laneOffset + c.avoidOffset;

  const pMinGx = Math.floor((c.wx - 24) / 16);
  const pMaxGx = Math.floor((c.wx + 24) / 16);
  const pMinGz = Math.floor((c.wz - 24) / 16);
  const pMaxGz = Math.floor((c.wz + 24) / 16);
  let minParkedGap = Infinity;

  for (let gz = pMinGz; gz <= pMaxGz; gz++) {
    for (let gx = pMinGx; gx <= pMaxGx; gx++) {
      const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
      const arr = parkedGrid.get(key);
      if (!arr || !arr.length) continue;
      for (let k = 0; k < arr.length; k++) {
        const p = arr[k];
        graph.projectOntoEdge(c.edge, p.wx, p.wz, proj);
        if (proj.d2 > 400.0) continue;
        const cosR = Math.abs(Math.cos(p.yaw - proj.yaw));
        const sinR = Math.abs(Math.sin(p.yaw - proj.yaw));
        const pHalfW = p.spec.halfWidth * cosR + p.spec.length * 0.5 * sinR;
        const pHalfL = p.spec.length * 0.5 * cosR + p.spec.halfWidth * sinR;
        const ds = proj.s - c.s;
        if (ds >= -(spec.length * 0.5 + pHalfL + 2.0) && ds <= 18.0 + pHalfL) {
          if (Math.abs(proj.lat - c.laneOffset) < spec.halfWidth + pHalfW + 0.35) acc.baseLaneBlocked = true;
        }
        const bumperGap = ds - (spec.length * 0.5 + pHalfL);
        if (ds > 0 && bumperGap < 20.0 && Math.abs(proj.lat - curLat) < spec.halfWidth + pHalfW + 0.35) {
          if (bumperGap < minParkedGap) minParkedGap = bumperGap;
          if (bumperGap < 18.0 && bumperGap < acc.bestObsGap) {
            acc.obsNeedAvoid = true;
            acc.bestObsGap = bumperGap;
            acc.bestObsLat = proj.lat;
            acc.bestObsHalfW = pHalfW;
          }
        }
      }
    }
  }
  if (minParkedGap < 20.0) {
    const safeGap = 2.2 + c.speed * 0.85;
    if (minParkedGap <= 1.3) {
      acc.desiredSpeed = 0;
    } else if (minParkedGap < safeGap) {
      const brakeV = Math.sqrt(Math.max(0, 2 * (spec.aiDecel * 0.72) * (minParkedGap - 1.2)));
      acc.desiredSpeed = Math.min(acc.desiredSpeed, brakeV);
    }
  }

  if (pv) {
    const dx = pv.x - c.wx;
    const dz = pv.z - c.wz;
    const fx = Math.sin(c.yaw);
    const fz = Math.cos(c.yaw);
    const forward = dx * fx + dz * fz;
    const lateral = Math.abs(dx * (-fz) + dz * fx);
    const bumperGap = forward - (spec.length * 0.5 + pvHalfL);
    const pvSpeed = Math.abs(pv.speed || 0);

    graph.projectOntoEdge(c.edge, pv.x, pv.z, proj);
    if (proj.d2 <= 400.0) {
      const ds = proj.s - c.s;
      if (ds >= -(spec.length * 0.5 + pvHalfL + 2.0) && ds <= 18.0 + pvHalfL) {
        if (Math.abs(proj.lat - c.laneOffset) < spec.halfWidth + pvHalfW + 0.35 && pvSpeed < 4.5) {
          acc.baseLaneBlocked = true;
        }
      }
      if (ds > 0 && pvSpeed < 4.5 && bumperGap < 18.0 && Math.abs(proj.lat - curLat) < spec.halfWidth + pvHalfW + 0.35) {
        if (bumperGap < acc.bestObsGap) {
          acc.obsNeedAvoid = true;
          acc.bestObsGap = bumperGap;
          acc.bestObsLat = proj.lat;
          acc.bestObsHalfW = pvHalfW;
        }
      }
    }

    const stopRange = Math.max(8.5, spec.length * 0.5 + pvHalfL + c.speed * 0.95);
    if (
      forward > spec.length * 0.3 &&
      forward < stopRange + spec.length * 0.5 + pvHalfL &&
      lateral < spec.halfWidth + pvHalfW + 0.35
    ) {
      acc.blockedByPlayer = true;
      const safeGap = 2.2 + c.speed * 0.9;
      if (bumperGap <= 1.5) acc.desiredSpeed = 0;
      else if (bumperGap < safeGap) {
        const ratio = Math.max(0, (bumperGap - 1.5) / Math.max(0.5, safeGap - 1.5));
        acc.desiredSpeed = Math.min(acc.desiredSpeed, pvSpeed * ratio);
      }
    }
  } else if (checkHazardAhead(c, px, pz, 0.45)) {
    acc.desiredSpeed = 0;
    acc.blockedByPlayer = true;
  }
}
