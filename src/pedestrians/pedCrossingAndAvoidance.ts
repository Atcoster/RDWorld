import type { PedManagerState, Pedestrian } from "./pedConstants.ts";
import { sampleSidewalk } from "./pedPathfinding.ts";

export {
  avoidVehicles,
  getApproachingVehicleInfo,
  getNearestCurbNormal,
  type ApproachingVehicleInfo,
} from "./pedVehicleAvoidance.ts";

export function isVehicleApproachingCrosswalk(
  cx: number,
  cz: number,
  vehicles: any[] | null
): boolean {
  if (!vehicles || !vehicles.length) return false;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v || v.isParked) continue;
    const vx = v.x !== undefined ? v.x : v.wx;
    const vz = v.z !== undefined ? v.z : v.wz;
    if (vx === undefined || vz === undefined) continue;
    const spd = v.speed !== undefined ? Math.abs(v.speed) : 5;
    if (spd < 0.7) continue;

    const dx = cx - vx;
    const dz = cz - vz;
    const dist2 = dx * dx + dz * dz;
    if (dist2 > 30 * 30) continue;
    if (dist2 < 5.5 * 5.5) return true;

    const yaw = v.yaw || 0;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const along = dx * fwdX + dz * fwdZ;
    if (along < -2.0) continue;
    const lateral = Math.abs(dx * fwdZ - dz * fwdX);
    if (lateral < 4.5 && along < Math.max(12, spd * 2.8)) return true;
  }
  return false;
}

export function chooseNextActionAtEnd(mgr: PedManagerState, ped: Pedestrian): void {
  const sw = mgr.sidewalks[ped.swIdx];
  if (!sw) {
    ped.dir = -ped.dir;
    return;
  }

  const atEnd = ped.dir > 0;
  const nodeK = atEnd ? sw.endNode : sw.startNode;
  const roll = Math.random();

  if (sw.hasOpposite && sw.oppositeIdx >= 0 && roll < 0.34) {
    const opp = mgr.sidewalks[sw.oppositeIdx];
    if (opp) {
      const curS = atEnd ? sw.len : 0;
      const startPt = sampleSidewalk(sw, curS, 0);
      const endPt = sampleSidewalk(opp, curS, 0);
      ped.state = "crossing_wait";
      ped.stateTimer = 0;
      ped.crossStartX = startPt.x;
      ped.crossStartZ = startPt.z;
      ped.crossEndX = endPt.x;
      ped.crossEndZ = endPt.z;
      ped.crossT = 0;
      ped.crossTargetSw = sw.oppositeIdx;
      ped.crossTargetS = curS;
      ped.waitFacing = Math.atan2(endPt.x - startPt.x, endPt.z - startPt.z);
      return;
    }
  }

  const connected = mgr.nodes.get(nodeK);
  if (connected && connected.length > 1 && roll < 0.82) {
    const candidates: number[] = [];
    for (const idx of connected) {
      if (idx !== ped.swIdx && idx !== sw.oppositeIdx) candidates.push(idx);
    }
    if (candidates.length > 0) {
      const nextIdx = candidates[(Math.random() * candidates.length) | 0];
      const nextSw = mgr.sidewalks[nextIdx];
      const distStart = Math.hypot(nextSw.pts[0] - ped.x, nextSw.pts[1] - ped.z);
      const last = nextSw.pts.length - 2;
      const distEnd = Math.hypot(nextSw.pts[last] - ped.x, nextSw.pts[last + 1] - ped.z);
      ped.swIdx = nextIdx;
      if (distStart <= distEnd) {
        ped.s = 0.5;
        ped.dir = 1;
      } else {
        ped.s = Math.max(0.5, nextSw.len - 0.5);
        ped.dir = -1;
      }
      return;
    }
  }

  ped.dir = -ped.dir;
  ped.s = Math.max(0.5, Math.min(sw.len - 0.5, ped.s));
}

export function reactToPlayerVehicle(
  mgr: PedManagerState,
  pedId: number,
  carX: number,
  carZ: number,
  carFwdX: number,
  carFwdZ: number,
  carSpeed: number
): boolean {
  let ped: Pedestrian | null = null;
  for (let i = 0; i < mgr.peds.length; i++) {
    if (mgr.peds[i].id === pedId && mgr.peds[i].active) {
      ped = mgr.peds[i];
      break;
    }
  }
  if (!ped) return false;

  const dx = ped.x - carX;
  const dz = ped.z - carZ;
  const rightX = -carFwdZ;
  const rightZ = carFwdX;
  const sideSign = dx * rightX + dz * rightZ >= 0 ? 1 : -1;
  let pushX = rightX * sideSign;
  let pushZ = rightZ * sideSign;

  if (ped.swIdx >= 0 && ped.swIdx < mgr.sidewalks.length) {
    const sw = mgr.sidewalks[ped.swIdx];
    const samp = sampleSidewalk(sw, ped.s, ped.latBias);
    if (pushX * samp.nx + pushZ * samp.nz < 0) {
      pushX = samp.nx;
      pushZ = samp.nz;
    }
  }

  const pushDist = carSpeed > 4.0 ? 1.15 : 0.72;
  let nx = ped.x + pushX * pushDist;
  let nz = ped.z + pushZ * pushDist;
  if (mgr.world && typeof mgr.world.collide === "function") {
    [nx, nz] = mgr.world.collide(nx, nz, 0.36);
  }
  ped.x = nx;
  ped.z = nz;
  ped.visual.root.position.set(ped.x, ped.y, ped.z);

  if (ped.state === "stumble") return false;
  if (carSpeed > 4.0) {
    if (ped.isSpecialRig) {
      ped.yaw = Math.atan2(pushX, pushZ);
      ped.visual.root.rotation.y = ped.yaw;
      return true;
    }
    ped.state = "stumble";
    ped.stateTimer = 0.35;
    ped.fleeFromX = carX;
    ped.fleeFromZ = carZ;
    ped.fleeDuration = 7.0;
    ped.swIdx = -1;
    return true;
  }

  if (!ped.isSpecialRig && ped.state !== "flee") {
    ped.state = "dodge";
    ped.stateTimer = 0.65;
    ped.waitFacing = Math.atan2(pushX, pushZ);
  }
  return false;
}
