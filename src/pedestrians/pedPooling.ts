import { buildGLBPed, disposePedVisual } from "./pedAssetLoader.ts";
import { MAX_GLB_PEDS, hash01, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { buildProceduralPed } from "./pedProceduralMesh.ts";

export function makeDefaultPed(
  id: number,
  visual: Pedestrian["visual"],
  isVendorRig: boolean,
  isEjectedRig: boolean,
  isSpecialRig: boolean
): Pedestrian {
  return {
    id,
    active: true,
    isVendorRig,
    isEjectedRig,
    isSpecialRig,
    visual,
    role: isVendorRig ? "vendor" : "solo",
    state: isVendorRig ? "vendor" : "walk",
    x: 0,
    y: 0.13,
    z: 0,
    yaw: 0,
    speed: 1.25 + hash01(id + 3) * 0.45,
    swIdx: -1,
    s: 0,
    dir: 1,
    latBias: (hash01(id + 19) - 0.5) * 0.7,
    phase: hash01(id + 29) * Math.PI * 2,
    stateTimer: 0,
    crossStartX: 0,
    crossStartZ: 0,
    crossEndX: 0,
    crossEndZ: 0,
    crossT: 0,
    crossTargetSw: -1,
    crossTargetS: 0,
    partnerId: -1,
    headYaw: 0,
    waitFacing: 0,
    stuckTime: 0,
    tlRef: null,
    signalState: "green",
    alertTarget: null,
  };
}

export function acquirePed(
  mgr: PedManagerState,
  isVendor = false,
  roleHint: string | null = null
): Pedestrian {
  if (!isVendor) {
    for (const p of mgr.peds) {
      if (!p.active && !p.isVendorRig && !p.isSpecialRig) {
        if (p.isEjectedRig) {
          p.isEjectedRig = false;
          const freshVis = buildProceduralPed(p.id, false, roleHint ? { outfitStyle: roleHint } : null);
          disposePedVisual(p.visual);
          mgr.root.add(freshVis.root);
          p.visual = freshVis;
        }
        p.active = true;
        p.headYaw = 0;
        p.alertTarget = null;
        p.tlRef = null;
        p.visual.root.visible = true;
        return p;
      }
    }
  }

  const seed = mgr._nextSeed++;
  let visual = null;
  const effectiveHint = isVendor ? "vendor" : roleHint;
  if (mgr._glbTemplates.length > 0 && mgr._glbUsedCount < MAX_GLB_PEDS) {
    visual = buildGLBPed(mgr, seed, effectiveHint);
    if (visual) mgr._glbUsedCount++;
  }
  if (!visual) {
    visual = buildProceduralPed(seed, isVendor, roleHint ? { outfitStyle: roleHint } : null);
  }
  mgr.root.add(visual.root);

  const ped = makeDefaultPed(seed, visual, isVendor, false, false);
  mgr.peds.push(ped);
  return ped;
}

export function acquireSpecialPed(
  mgr: PedManagerState,
  specialRole: string,
  seated = false
): Pedestrian {
  const seed = mgr._nextSeed++;
  const visual = buildProceduralPed(seed, false, { specialRole, seated });
  mgr.root.add(visual.root);

  const ped = makeDefaultPed(seed, visual, false, false, true);
  ped.role = specialRole;
  ped.state = seated ? "seated" : specialRole;
  ped.y = 0.14;
  ped.speed = specialRole === "politur" || specialRole === "policia_nacional" ? 1.22 : 0;
  ped.latBias = 0;
  mgr.peds.push(ped);
  return ped;
}

export function releaseSpecialPed(mgr: PedManagerState, ped: Pedestrian | null): void {
  if (!ped) return;
  ped.active = false;
  ped.partnerId = -1;
  disposePedVisual(ped.visual);
  const idx = mgr.peds.indexOf(ped);
  if (idx >= 0) mgr.peds.splice(idx, 1);
}

export function releasePed(mgr: PedManagerState, ped: Pedestrian | null): void {
  if (!ped) return;
  if (ped.isSpecialRig) {
    releaseSpecialPed(mgr, ped);
    return;
  }
  ped.active = false;
  ped.partnerId = -1;
  ped.visual.root.visible = false;
}
