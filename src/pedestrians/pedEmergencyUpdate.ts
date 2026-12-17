import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { animatePed } from "./pedBehaviors.ts";
import { lerpAngle, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { avoidVehicles, getNearestCurbNormal } from "./pedCrossingAndAvoidance.ts";
import { snapToNearestSidewalk } from "./pedPathfinding.ts";
import { releasePed } from "./pedPooling.ts";

export function stepPoliceAlert(
  mgr: PedManagerState,
  ped: Pedestrian,
  stepDt: number,
  vehList: any[] | null,
  distPlayer: number
): boolean {
  if (!ped.alertTarget || (ped.role !== "politur" && ped.role !== "policia_nacional")) return false;
  ped.alertTarget.timer -= stepDt;
  const dx = ped.alertTarget.x - ped.x;
  const dz = ped.alertTarget.z - ped.z;
  const distInc = Math.hypot(dx, dz);
  if (ped.alertTarget.timer <= 0) {
    ped.alertTarget = null;
    if (ped.visual.rig) ped.visual.rig.torso.rotation.x = 0;
    snapToNearestSidewalk(mgr, ped);
  } else if (distInc > 3.6) {
    const sprintSpd = 4.8;
    let nx = ped.x + (dx / distInc) * sprintSpd * stepDt;
    let nz = ped.z + (dz / distInc) * sprintSpd * stepDt;
    if (vehList) [nx, nz] = avoidVehicles(nx, nz, vehList, 0.72, getNearestCurbNormal(mgr, nx, nz));
    if (mgr.world && typeof mgr.world.collide === "function") [nx, nz] = mgr.world.collide(nx, nz, 0.36);
    const mdx = nx - ped.x;
    const mdz = nz - ped.z;
    ped.x = nx;
    ped.z = nz;
    ped.y = getSurfaceY(nx, nz) + 0.195;
    if (Math.hypot(mdx, mdz) > 0.005) {
      ped.yaw = lerpAngle(ped.yaw, Math.atan2(mdx, mdz), Math.min(1, stepDt * 10));
    }
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, sprintSpd, false, distPlayer);
  } else {
    ped.yaw = lerpAngle(ped.yaw, Math.atan2(dx, dz), Math.min(1, stepDt * 6));
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, 0, true, distPlayer);
  }
  return true;
}

export function stepDodgeStumbleFlee(
  mgr: PedManagerState,
  ped: Pedestrian,
  stepDt: number,
  px: number,
  pz: number,
  distPlayer: number,
  vehList: any[] | null
): boolean {
  if (ped.state === "dodge") {
    ped.stateTimer -= stepDt;
    const curbNorm = getNearestCurbNormal(mgr, ped.x, ped.z);
    let nx = ped.x + Math.sin(ped.waitFacing) * 2.1 * stepDt;
    let nz = ped.z + Math.cos(ped.waitFacing) * 2.1 * stepDt;
    if (vehList) [nx, nz] = avoidVehicles(nx, nz, vehList, 0.85, curbNorm);
    if (mgr.world && typeof mgr.world.collide === "function") [nx, nz] = mgr.world.collide(nx, nz, 0.36);
    ped.x = nx;
    ped.z = nz;
    ped.y = getSurfaceY(nx, nz) + 0.145;
    ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 10));
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, 2.1, false, distPlayer);
    if (ped.stateTimer <= 0 && !snapToNearestSidewalk(mgr, ped)) {
      ped.state = "idle";
      ped.stateTimer = 4.0;
    }
    return true;
  }

  if (ped.state === "stumble") {
    ped.stateTimer -= stepDt;
    const stumbleSpeed = 2.2 * Math.max(0, Math.min(1, ped.stateTimer / 0.35));
    let dx = ped.x - (ped.fleeFromX ?? ped.x);
    let dz = ped.z - (ped.fleeFromZ ?? ped.z);
    let dl = Math.hypot(dx, dz);
    if (dl < 0.05) {
      dx = Math.sin(ped.yaw);
      dz = Math.cos(ped.yaw);
      dl = 1;
    }
    let nx = ped.x + (dx / dl) * stumbleSpeed * stepDt;
    let nz = ped.z + (dz / dl) * stumbleSpeed * stepDt;
    if (mgr.world && typeof mgr.world.collide === "function") [nx, nz] = mgr.world.collide(nx, nz, 0.36);
    if (isWaterSurfaceAt(nx, nz, 0.8)) {
      nx = ped.x;
      nz = ped.z;
    }
    ped.x = nx;
    ped.z = nz;
    ped.y = getSurfaceY(nx, nz) + 0.145;
    ped.yaw = lerpAngle(ped.yaw, Math.atan2(dx, dz), Math.min(1, stepDt * 10));
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, stumbleSpeed, false, distPlayer);
    if (ped.visual.rig) {
      ped.visual.rig.armL.rotation.x = -0.95;
      ped.visual.rig.armR.rotation.x = -0.95;
    }
    if (ped.stateTimer <= 0) {
      ped.state = "flee";
      ped.stateTimer = ped.fleeDuration || 8.0;
    }
    return true;
  }

  if (ped.state === "flee") {
    ped.stateTimer -= stepDt;
    if (distPlayer > 120) {
      releasePed(mgr, ped);
      return true;
    }
    const sprintSpeed = 5.4;
    let dx = ped.x - (ped.fleeFromX ?? ped.x);
    let dz = ped.z - (ped.fleeFromZ ?? ped.z);
    let dl = Math.hypot(dx, dz);
    if (dl < 0.05) {
      dx = Math.sin(ped.yaw);
      dz = Math.cos(ped.yaw);
      dl = 1;
    }
    let dirX = dx / dl;
    let dirZ = dz / dl;
    if (distPlayer < 8.0 && distPlayer > 0.05) {
      dirX = dirX * 0.55 + ((ped.x - px) / distPlayer) * 0.45;
      dirZ = dirZ * 0.55 + ((ped.z - pz) / distPlayer) * 0.45;
      const nl = Math.hypot(dirX, dirZ) || 1;
      dirX /= nl;
      dirZ /= nl;
    }
    let nx = ped.x + dirX * sprintSpeed * stepDt;
    let nz = ped.z + dirZ * sprintSpeed * stepDt;
    if (vehList) [nx, nz] = avoidVehicles(nx, nz, vehList, 0.72, getNearestCurbNormal(mgr, nx, nz));
    if (mgr.world && typeof mgr.world.collide === "function") {
      const [cx, cz] = mgr.world.collide(nx, nz, 0.36);
      if (Math.hypot(cx - nx, cz - nz) > 0.08) {
        const side = (ped.id & 1) === 0 ? 1 : -1;
        [nx, nz] = mgr.world.collide(ped.x - dirZ * side * sprintSpeed * stepDt, ped.z + dirX * side * sprintSpeed * stepDt, 0.36);
      } else {
        nx = cx;
        nz = cz;
      }
    }
    if (!isFinite(nx) || !isFinite(nz)) {
      releasePed(mgr, ped);
      return true;
    }
    if (isWaterSurfaceAt(nx, nz, 0.8)) {
      nx = ped.x;
      nz = ped.z;
    }
    const mdx = nx - ped.x;
    const mdz = nz - ped.z;
    ped.x = nx;
    ped.z = nz;
    ped.y = getSurfaceY(nx, nz) + 0.145;
    if (Math.hypot(mdx, mdz) > 0.01) ped.yaw = lerpAngle(ped.yaw, Math.atan2(mdx, mdz), Math.min(1, stepDt * 12));
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    animatePed(ped, stepDt, sprintSpeed, false, distPlayer);
    if (ped.stateTimer <= 0) {
      if (ped.visual.rig) ped.visual.rig.torso.rotation.x = 0;
      ped.role = "solo";
      if (distPlayer > 95 || !snapToNearestSidewalk(mgr, ped)) releasePed(mgr, ped);
    }
    return true;
  }
  return false;
}
