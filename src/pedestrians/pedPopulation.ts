import { DESPAWN_DIST, type PedManagerState } from "./pedConstants.ts";
import { releasePed } from "./pedPooling.ts";
import { computeTargetPedCount, spawnSocialPed } from "./pedSpawner.ts";

export function streamPedPopulation(mgr: PedManagerState, px: number, pz: number, envState: any): void {
  const targetCount = computeTargetPedCount(mgr, px, pz, envState);
  let activeCivilian = 0;
  for (let i = mgr.peds.length - 1; i >= 0; i--) {
    const ped = mgr.peds[i];
    if (!ped.active) continue;
    if (ped.role !== "vendor" && !ped.isSpecialRig) {
      const d = Math.hypot(ped.x - px, ped.z - pz);
      const maxD = ped.state === "stumble" || ped.state === "flee" ? 95 : DESPAWN_DIST;
      if (d > maxD || !isFinite(d)) {
        releasePed(mgr, ped);
        continue;
      }
      activeCivilian++;
    }
  }

  if (targetCount === 0) {
    for (const ped of mgr.peds) {
      if (!ped.active || ped.role === "vendor" || ped.isSpecialRig || ped.state === "stumble" || ped.state === "flee") continue;
      releasePed(mgr, ped);
      activeCivilian--;
    }
  } else if (activeCivilian > targetCount + 4) {
    let trimmed = 0;
    for (const ped of mgr.peds) {
      if (activeCivilian <= targetCount || trimmed >= 4) break;
      if (!ped.active || ped.role === "vendor" || ped.isSpecialRig || ped.state === "stumble" || ped.state === "flee") continue;
      if (Math.hypot(ped.x - px, ped.z - pz) > 75) {
        releasePed(mgr, ped);
        activeCivilian--;
        trimmed++;
      }
    }
    if (activeCivilian > targetCount + 10) {
      for (const ped of mgr.peds) {
        if (activeCivilian <= targetCount || trimmed >= 4) break;
        if (!ped.active || ped.role === "vendor" || ped.isSpecialRig || ped.state === "stumble" || ped.state === "flee") continue;
        if (Math.hypot(ped.x - px, ped.z - pz) > 36) {
          releasePed(mgr, ped);
          activeCivilian--;
          trimmed++;
        }
      }
    }
  }

  const allowClose = activeCivilian < Math.min(18, targetCount);
  let spawnedThisTick = 0;
  while (activeCivilian < targetCount && spawnedThisTick < 4 && mgr.sidewalks.length > 0) {
    if (!spawnSocialPed(mgr, px, pz, allowClose)) break;
    activeCivilian++;
    spawnedThisTick++;
  }
}
