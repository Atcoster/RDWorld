import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { animatePed } from "./pedBehaviors.ts";
import { lerpAngle, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import {
  avoidVehicles,
  getNearestCurbNormal,
  isVehicleApproachingCrosswalk,
  type ApproachingVehicleInfo,
} from "./pedCrossingAndAvoidance.ts";
import { clampLatBiasForSidewalk, snapToNearestSidewalk } from "./pedPathfinding.ts";
import { releasePed } from "./pedPooling.ts";

export function stepCrossingState(
  mgr: PedManagerState,
  ped: Pedestrian,
  stepDt: number,
  distPlayer: number,
  rainBoost: number,
  vehList: any[] | null,
  approaching: ApproachingVehicleInfo | null
): boolean {
  if (ped.state === "crossing_wait") {
    ped.stateTimer += stepDt;
    ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 6));
    ped.visual.root.rotation.y = ped.yaw;
    const danger = isVehicleApproachingCrosswalk(
      (ped.crossStartX + ped.crossEndX) * 0.5,
      (ped.crossStartZ + ped.crossEndZ) * 0.5,
      vehList
    );
    if (!danger || ped.stateTimer > 9.0) {
      if (danger && ped.stateTimer > 9.0) {
        ped.state = "walk";
        ped.dir = -ped.dir;
      } else {
        ped.state = "crossing";
        ped.crossT = 0;
      }
    }
    animatePed(ped, stepDt, 0, true, distPlayer);
    return true;
  }

  if (ped.state === "crossing") {
    const crossLen = Math.max(
      2.0,
      Math.hypot(ped.crossEndX - ped.crossStartX, ped.crossEndZ - ped.crossStartZ)
    );
    const hurry = Boolean(approaching && approaching.dist < 10.0);
    const crossSpeed = ped.speed * (hurry ? 2.0 : 1.35) * rainBoost;
    ped.crossT += (crossSpeed * stepDt) / crossLen;
    if (ped.crossT >= 1.0) {
      ped.x = ped.crossEndX;
      ped.z = ped.crossEndZ;
      ped.y = 0.14;
      if (ped.crossTargetSw >= 0 && ped.crossTargetSw < mgr.sidewalks.length) {
        ped.swIdx = ped.crossTargetSw;
        ped.s = ped.crossTargetS;
        ped.latBias = clampLatBiasForSidewalk(mgr.sidewalks[ped.swIdx], ped.latBias);
        ped.state = "walk";
      } else if (!snapToNearestSidewalk(mgr, ped)) {
        releasePed(mgr, ped);
        return true;
      }
    } else {
      const t = ped.crossT;
      let nx = ped.crossStartX + (ped.crossEndX - ped.crossStartX) * t;
      let nz = ped.crossStartZ + (ped.crossEndZ - ped.crossStartZ) * t;
      const curbEdge = Math.min(t, 1 - t);
      const stepOff = curbEdge < 0.15 ? 0.195 - (curbEdge / 0.15) * 0.055 : 0.14;
      const curbNorm = curbEdge < 0.25 ? getNearestCurbNormal(mgr, nx, nz) : null;
      [nx, nz] = avoidVehicles(nx, nz, vehList, 0.9, curbNorm);
      if (isWaterSurfaceAt(nx, nz, 0.8)) {
        ped.dir = -ped.dir;
        snapToNearestSidewalk(mgr, ped);
        return true;
      }
      ped.y = getSurfaceY(nx, nz) + stepOff;
      ped.x = nx;
      ped.z = nz;
      ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 8));
    }
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, crossSpeed, false, distPlayer);
    return true;
  }

  return false;
}
