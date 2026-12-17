import { getSurfaceY } from "../terrain/index.ts";
import { getDriverAppearance } from "../traffic/index.ts";
import { disposePedVisual } from "./pedAssetLoader.ts";
import { MAX_PEDS, hash01, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { makeDefaultPed, releasePed } from "./pedPooling.ts";
import { buildProceduralPed } from "./pedProceduralMesh.ts";

export interface EjectedDriverParams {
  x: number;
  z: number;
  yaw?: number;
  fleeFromX?: number;
  fleeFromZ?: number;
  driverSeed?: number;
  vehicleType?: string;
}

export function spawnEjectedDriver(
  mgr: PedManagerState,
  { x, z, yaw = 0, fleeFromX, fleeFromZ, driverSeed = 1, vehicleType = "sedan" }: EjectedDriverParams
): { id: number; x: number; z: number } {
  let sx = Number.isFinite(x) ? x : 0;
  let sz = Number.isFinite(z) ? z : 0;
  if (mgr.world && typeof mgr.world.collide === "function") {
    [sx, sz] = mgr.world.collide(sx, sz, 0.36);
  }
  const fx = Number.isFinite(fleeFromX) ? fleeFromX! : sx - Math.sin(yaw);
  const fz = Number.isFinite(fleeFromZ) ? fleeFromZ! : sz - Math.cos(yaw);

  let activeTotal = 0;
  let slot: Pedestrian | null = null;
  for (let i = 0; i < mgr.peds.length; i++) {
    const p = mgr.peds[i];
    if (p.active) activeTotal++;
    else if (!p.isVendorRig && !p.isSpecialRig && !slot) slot = p;
  }

  if (activeTotal >= MAX_PEDS || (!slot && mgr.peds.length >= MAX_PEDS)) {
    let victim: Pedestrian | null = null;
    let bestDist = -1;
    for (let i = 0; i < mgr.peds.length; i++) {
      const p = mgr.peds[i];
      if (!p.active || p.isVendorRig || p.isSpecialRig || p.role === "vendor") continue;
      const isFleeing = p.state === "stumble" || p.state === "flee";
      const d = Math.hypot(p.x - sx, p.z - sz) + (isFleeing ? -1000 : 0);
      if (d > bestDist) {
        bestDist = d;
        victim = p;
      }
    }
    if (victim) {
      if (victim.partnerId >= 0) {
        for (let j = 0; j < mgr.peds.length; j++) {
          if (mgr.peds[j].id === victim.partnerId) {
            mgr.peds[j].partnerId = -1;
            break;
          }
        }
      }
      releasePed(mgr, victim);
      slot = victim;
    }
  }

  const app = getDriverAppearance(driverSeed);
  const visual = buildProceduralPed(driverSeed, false, { app, isMoto: vehicleType === "motoconcho" });
  const fleeDuration = 7.0 + hash01((driverSeed | 0) + 911) * 3.0;
  const sy = getSurfaceY(sx, sz) + 0.145;

  if (slot) {
    if (slot.visual) {
      if (slot.visual.isGLB) mgr._glbUsedCount = Math.max(0, mgr._glbUsedCount - 1);
      disposePedVisual(slot.visual);
    }
    mgr.root.add(visual.root);
    Object.assign(slot, {
      active: true, isVendorRig: false, isEjectedRig: true, isSpecialRig: false,
      alertTarget: null, tlRef: null, visual, role: "ejected", state: "stumble",
      x: sx, y: sy, z: sz, yaw, speed: 1.35, swIdx: -1, s: 0, stateTimer: 0.65,
      fleeFromX: fx, fleeFromZ: fz, fleeDuration, partnerId: -1, headYaw: 0, stuckTime: 0,
    });
    slot.visual.root.visible = true;
    slot.visual.root.position.set(sx, slot.y, sz);
    slot.visual.root.rotation.y = yaw;
    return { id: slot.id, x: slot.x, z: slot.z };
  }

  const id = mgr._nextSeed++;
  mgr.root.add(visual.root);
  const ped = makeDefaultPed(id, visual, false, true, false);
  Object.assign(ped, {
    role: "ejected", state: "stumble", x: sx, y: sy, z: sz, yaw, speed: 1.35,
    latBias: 0, stateTimer: 0.65, fleeFromX: fx, fleeFromZ: fz, fleeDuration,
  });
  visual.root.visible = true;
  visual.root.position.set(sx, ped.y, sz);
  visual.root.rotation.y = yaw;
  mgr.peds.push(ped);
  return { id: ped.id, x: ped.x, z: ped.z };
}
