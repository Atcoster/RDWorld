import { animatePed } from "./pedBehaviors.ts";
import {
  PED_MESH_CULL_DIST,
  SHADOW_POOL_CAP,
  angleDiff,
  lerpAngle,
  type PedManagerState,
  type Pedestrian,
} from "./pedConstants.ts";
import { getApproachingVehicleInfo } from "./pedCrossingAndAvoidance.ts";
import { stepCrossingState } from "./pedCrossingUpdate.ts";
import { stepDodgeStumbleFlee, stepPoliceAlert } from "./pedEmergencyUpdate.ts";
import { updateKiosks } from "./pedKioskPlacer.ts";
import { getTileSignature, rebuildPedNetwork } from "./pedNetworkBuilder.ts";
import { snapToNearestSidewalk } from "./pedPathfinding.ts";
import { streamPedPopulation } from "./pedPopulation.ts";
import { updateSpecialRoles } from "./pedSpecialRoles.ts";
import { stepSidewalkWalk } from "./pedWalkUpdate.ts";

export function updatePedestrianManager(
  mgr: PedManagerState,
  dt: number,
  px: number,
  pz: number,
  envState: any = null,
  vehicles: any[] | null = null,
  viewOpts: any = null
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt || 0));
  if (!isFinite(px) || !isFinite(pz)) return;
  mgr._frameCounter++;

  const hideAllVisuals = Boolean(
    viewOpts && (viewOpts.satelliteMode || (Number.isFinite(viewOpts.camY) && viewOpts.camY > 140))
  );
  if (mgr.root.visible !== !hideAllVisuals) mgr.root.visible = !hideAllVisuals;
  if (mgr.kioskRoot.visible !== !hideAllVisuals) mgr.kioskRoot.visible = !hideAllVisuals;

  mgr._rebuildTimer -= safeDt;
  if (mgr._rebuildTimer <= 0 || mgr.sidewalks.length === 0) {
    mgr._rebuildTimer = 1.25;
    const sig = getTileSignature(mgr, px, pz);
    if (sig && sig !== mgr._tileSig) {
      mgr._tileSig = sig;
      rebuildPedNetwork(mgr, px, pz);
    }
  }

  mgr._kioskTimer -= safeDt;
  if (mgr._kioskTimer <= 0) {
    mgr._kioskTimer = 1.6;
    updateKiosks(mgr, px, pz);
  }

  mgr._specialTimer -= safeDt;
  if (mgr._specialTimer <= 0) {
    mgr._specialTimer = 0.9;
    updateSpecialRoles(mgr, px, pz);
  }

  streamPedPopulation(mgr, px, pz, envState);
  const rainBoost = envState && (envState.weather === "rain" || envState.weather === "storm") ? 1.22 : 1.0;

  const activeList: Pedestrian[] = [];
  for (const ped of mgr.peds) {
    if (ped.active) activeList.push(ped);
  }
  mgr.activeCount = activeList.length;
  const vehList = Array.isArray(vehicles) ? vehicles : null;

  for (let i = 0; i < activeList.length; i++) {
    const ped = activeList[i];
    const distPlayer = Math.hypot(ped.x - px, ped.z - pz);
    const isDistant = distPlayer > 78;

    if (!hideAllVisuals && ped.visual && ped.visual.root) {
      const vis = distPlayer <= PED_MESH_CULL_DIST;
      if (ped.visual.root.visible !== vis) ped.visual.root.visible = vis;
    }

    const noThrottle =
      ped.state === "crossing" || ped.state === "stumble" || ped.state === "flee" ||
      ped.state === "dodge" || Boolean(ped.alertTarget);
    if (isDistant && ((mgr._frameCounter + i) & 1) === 1 && !noThrottle) continue;
    const stepDt = isDistant && !noThrottle ? safeDt * 2 : safeDt;

    let approaching = null;
    if (vehList && distPlayer < 95 && ped.state !== "stumble") {
      approaching = getApproachingVehicleInfo(ped.x, ped.z, vehList, 10.0);
      if (approaching) {
        const toCar = Math.atan2(approaching.vx - ped.x, approaching.vz - ped.z);
        const rel = Math.max(-0.9, Math.min(0.9, angleDiff(ped.yaw, toCar)));
        ped.headYaw += (rel - ped.headYaw) * Math.min(1, stepDt * 8);
      } else {
        ped.headYaw *= Math.exp(-6 * stepDt);
      }
    } else {
      ped.headYaw *= Math.exp(-6 * stepDt);
    }

    if (ped.role === "amet") {
      if (ped.tlRef && mgr.traffic && typeof mgr.traffic.getSignalStateAt === "function") {
        const st = mgr.traffic.getSignalStateAt(ped.tlRef.x, ped.tlRef.z, ped.tlRef.approachGroup);
        if (st) ped.signalState = st;
      }
      ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 4));
      ped.visual.root.position.set(ped.x, ped.y, ped.z);
      ped.visual.root.rotation.y = ped.yaw;
      animatePed(ped, stepDt, 0, true, distPlayer);
      continue;
    }
    if (ped.state === "seated" || ped.state === "tourist") {
      ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 3));
      ped.visual.root.position.set(ped.x, ped.y, ped.z);
      ped.visual.root.rotation.y = ped.yaw;
      animatePed(ped, stepDt, 0, true, distPlayer);
      continue;
    }
    if (stepPoliceAlert(mgr, ped, stepDt, vehList, distPlayer)) continue;
    if (stepDodgeStumbleFlee(mgr, ped, stepDt, px, pz, distPlayer, vehList)) continue;

    if (ped.role === "vendor") {
      ped.yaw =
        distPlayer < 7.0
          ? lerpAngle(ped.yaw, Math.atan2(px - ped.x, pz - ped.z), Math.min(1, stepDt * 3.5))
          : lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 2.5));
      ped.visual.root.rotation.y = ped.yaw;
      animatePed(ped, stepDt, 0, true, distPlayer);
      continue;
    }
    if (ped.state === "idle" || ped.state === "shop_pause" || ped.state === "bus_wait" || ped.state === "conversation") {
      ped.stateTimer -= stepDt;
      ped.yaw = lerpAngle(ped.yaw, ped.waitFacing, Math.min(1, stepDt * 4));
      ped.visual.root.rotation.y = ped.yaw;
      animatePed(ped, stepDt, 0, true, distPlayer);
      if (ped.stateTimer <= 0) {
        ped.partnerId = -1;
        if (!snapToNearestSidewalk(mgr, ped)) ped.stateTimer = 8;
      }
      continue;
    }
    if (stepCrossingState(mgr, ped, stepDt, distPlayer, rainBoost, vehList, approaching)) continue;

    stepSidewalkWalk(mgr, ped, i, activeList, stepDt, px, pz, distPlayer, isDistant, rainBoost, vehList);
  }

  let shadowCount = 0;
  if (!hideAllVisuals) {
    const sd = mgr._shadowDummy;
    for (let i = 0; i < activeList.length && shadowCount < SHADOW_POOL_CAP; i++) {
      const p = activeList[i];
      if ((p.x - px) * (p.x - px) + (p.z - pz) * (p.z - pz) > PED_MESH_CULL_DIST * PED_MESH_CULL_DIST) continue;
      sd.position.set(p.x, p.y + 0.02, p.z);
      sd.rotation.set(0, 0, 0);
      sd.scale.setScalar(p.state === "seated" ? 0.78 : 1.0);
      sd.updateMatrix();
      mgr._shadowMesh.setMatrixAt(shadowCount++, sd.matrix);
    }
    for (const [, k] of mgr.kiosks) {
      if (k.group) {
        const kv = Math.hypot(k.x - px, k.z - pz) <= 110;
        if (k.group.visible !== kv) k.group.visible = kv;
      }
    }
  }
  mgr._shadowMesh.count = shadowCount;
  mgr._shadowMesh.instanceMatrix.needsUpdate = true;
}
