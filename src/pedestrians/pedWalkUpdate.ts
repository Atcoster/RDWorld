import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { animatePed } from "./pedBehaviors.ts";
import { lerpAngle, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { avoidVehicles, chooseNextActionAtEnd } from "./pedCrossingAndAvoidance.ts";
import {
  clampLatBiasForSidewalk,
  findMotorRoadHit,
  findNearestSafeSidewalk,
  sampleSidewalk,
  snapToNearestSidewalk,
} from "./pedPathfinding.ts";
import { releasePed } from "./pedPooling.ts";

export function stepSidewalkWalk(
  mgr: PedManagerState,
  ped: Pedestrian,
  i: number,
  activeList: Pedestrian[],
  stepDt: number,
  px: number,
  pz: number,
  distPlayer: number,
  isDistant: boolean,
  rainBoost: number,
  vehList: any[] | null
): void {
  if (ped.swIdx < 0 || ped.swIdx >= mgr.sidewalks.length) {
    if (!snapToNearestSidewalk(mgr, ped)) {
      releasePed(mgr, ped);
      return;
    }
  }
  const sw = mgr.sidewalks[ped.swIdx];
  ped.s += ped.speed * rainBoost * ped.dir * stepDt;
  if (ped.s >= sw.len || ped.s <= 0) {
    chooseNextActionAtEnd(mgr, ped);
    return;
  }

  const target = sampleSidewalk(sw, ped.s, clampLatBiasForSidewalk(sw, ped.latBias));
  let nx = ped.x + (target.x - ped.x) * Math.min(1, stepDt * 6.5);
  let nz = ped.z + (target.z - ped.z) * Math.min(1, stepDt * 6.5);

  if (distPlayer < 2.2 && distPlayer > 0.01) {
    const push = (2.2 - distPlayer) * 0.42;
    nx += ((nx - px) / distPlayer) * push;
    nz += ((nz - pz) / distPlayer) * push;
  }
  if (vehList && distPlayer < 95) [nx, nz] = avoidVehicles(nx, nz, vehList, 0.55, target);

  if (!isDistant) {
    for (let j = Math.max(0, i - 8); j < Math.min(activeList.length, i + 8); j++) {
      if (j === i) continue;
      const other = activeList[j];
      if (other.id === ped.partnerId) continue;
      const dx = nx - other.x;
      const dz = nz - other.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.72 * 0.72 && d2 > 1e-5) {
        const d = Math.sqrt(d2);
        const rep = (0.72 - d) * 0.35;
        nx += (dx / d) * rep;
        nz += (dz / d) * rep;
      }
    }
  }

  if (mgr.world && typeof mgr.world.collide === "function") {
    const [cx, cz] = mgr.world.collide(nx, nz, 0.36);
    if (Math.hypot(cx - nx, cz - nz) > 0.35) {
      ped.stuckTime += stepDt;
      if (ped.stuckTime > 1.4) {
        ped.dir = -ped.dir;
        ped.latBias = -ped.latBias * 0.5;
        ped.stuckTime = 0;
      }
    } else {
      ped.stuckTime = Math.max(0, ped.stuckTime - stepDt);
    }
    nx = cx;
    nz = cz;
  }

  if (sw.cls !== 6) {
    const roadHit = findMotorRoadHit(mgr, nx, nz, 0.35);
    if (roadHit) {
      let sx = roadHit.targetX;
      let sz = roadHit.targetZ;
      if (mgr.world && typeof mgr.world.collide === "function") [sx, sz] = mgr.world.collide(sx, sz, 0.36);
      if (!findMotorRoadHit(mgr, sx, sz, 0.30)) {
        nx = sx;
        nz = sz;
      } else {
        const safePt = findNearestSafeSidewalk(mgr, nx, nz);
        if (safePt) {
          nx = safePt.x;
          nz = safePt.z;
          ped.dir = -ped.dir;
          if (Number.isFinite(safePt.swIdx)) {
            ped.swIdx = safePt.swIdx!;
            ped.s = safePt.s!;
          }
        } else {
          releasePed(mgr, ped);
          return;
        }
      }
    }
  }

  if (!isFinite(nx) || !isFinite(nz)) {
    releasePed(mgr, ped);
    return;
  }
  if (isWaterSurfaceAt(nx, nz, 0.8)) {
    ped.dir = -ped.dir;
    nx = ped.x;
    nz = ped.z;
  }

  const moveDx = nx - ped.x;
  const moveDz = nz - ped.z;
  const moved = Math.hypot(moveDx, moveDz);
  const actualSpeed = stepDt > 0 ? moved / stepDt : 0;

  ped.x = nx;
  ped.z = nz;
  ped.y = getSurfaceY(nx, nz) + (sw.cls === 6 ? 0.15 : 0.195);
  ped.yaw =
    moved > 0.005
      ? lerpAngle(ped.yaw, Math.atan2(moveDx, moveDz), Math.min(1, stepDt * 9))
      : lerpAngle(ped.yaw, Math.atan2(target.fx * ped.dir, target.fz * ped.dir), Math.min(1, stepDt * 5));
  ped.visual.root.position.set(ped.x, ped.y, ped.z);
  ped.visual.root.rotation.y = ped.yaw;
  animatePed(ped, stepDt, actualSpeed, actualSpeed < 0.12, distPlayer);
}
