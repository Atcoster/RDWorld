import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { LANDMARKS } from "../geo/index.ts";
import {
  CURATED_SEATING_SPOTS,
  MAX_SEATED_TOURISTS,
  hash01,
  type PedManagerState,
  type Pedestrian,
} from "./pedConstants.ts";
import { isSafePoint } from "./pedPathfinding.ts";
import { acquireSpecialPed } from "./pedPooling.ts";

export function spawnSeatedAndTourists(
  mgr: PedManagerState,
  px: number,
  pz: number,
  activeSeated: Pedestrian[],
  activeTourists: Pedestrian[]
): void {
  let seatedTouristCount = activeSeated.length + activeTourists.length;
  if (seatedTouristCount >= MAX_SEATED_TOURISTS) return;

  const spots: Array<{ x: number; z: number; y: number; yaw: number; kind?: string }> = [];
  const addSeatSpot = (sp: any) => {
    if (!sp || !isFinite(sp.x) || !isFinite(sp.z)) return;
    for (let k = 0; k < spots.length; k++) {
      if (Math.hypot(spots[k].x - sp.x, spots[k].z - sp.z) < 0.9) return;
    }
    spots.push(sp);
  };
  for (const csp of CURATED_SEATING_SPOTS) {
    if (Math.hypot(csp.x - px, csp.z - pz) <= 145 && isSafePoint(mgr, csp.x, csp.z, 0.35, true)) {
      addSeatSpot({ ...csp, y: getLandSurfaceY(csp.x, csp.z) + (csp.y || 0.14) });
    }
  }
  if (mgr.world && typeof mgr.world.getSeatingSpotsNear === "function") {
    const worldSpots = mgr.world.getSeatingSpotsNear(px, pz, 140);
    if (Array.isArray(worldSpots)) {
      for (const wsp of worldSpots) {
        if (!isWaterSurfaceAt(wsp.x, wsp.z, 1.2)) addSeatSpot(wsp);
      }
    }
  }
  if (spots.length === 0 && mgr.kiosks.size > 0) {
    for (const [, k] of mgr.kiosks) {
      if (k.kind !== "bench") continue;
      const cy = Math.cos(k.yaw);
      const sy = Math.sin(k.yaw);
      for (const side of [-0.42, 0.42]) {
        const sx = k.x + side * cy;
        const sz = k.z - side * sy;
        addSeatSpot({ x: sx, z: sz, y: getLandSurfaceY(sx, sz) + 0.14, yaw: k.yaw, kind: "plaza" });
      }
    }
  }

  const maxSeatedCap = LANDMARKS.some((lm) => Math.hypot(lm.x - px, lm.z - pz) < 150) ? 10 : MAX_SEATED_TOURISTS;
  for (let i = 0; i < spots.length && activeSeated.length < maxSeatedCap && seatedTouristCount < MAX_SEATED_TOURISTS; i++) {
    const sp = spots[i];
    if (Math.hypot(sp.x - px, sp.z - pz) > 140 || isWaterSurfaceAt(sp.x, sp.z, 1.2)) continue;
    if (activeSeated.some((a) => Math.hypot(a.x - sp.x, a.z - sp.z) < 0.75)) continue;
    const ped = acquireSpecialPed(mgr, "seated", true);
    ped.state = "seated";
    ped.x = sp.x;
    ped.z = sp.z;
    ped.y = Number.isFinite(sp.y) ? sp.y : getLandSurfaceY(sp.x, sp.z) + 0.14;
    ped.waitFacing = Number.isFinite(sp.yaw) ? sp.yaw : 0;
    ped.yaw = ped.waitFacing;
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    activeSeated.push(ped);
    seatedTouristCount++;
  }

  if (seatedTouristCount < MAX_SEATED_TOURISTS && activeTourists.length < 4 && mgr.sidewalks.length > 0) {
    for (let li = 0; li < LANDMARKS.length && activeTourists.length < 4 && seatedTouristCount < MAX_SEATED_TOURISTS; li++) {
      const lm = LANDMARKS[li];
      if (Math.hypot(lm.x - px, lm.z - pz) > 165) continue;
      let placed = false;
      for (let t = 0; t < 6 && !placed; t++) {
        const ang = hash01(li * 31 + t * 17 + activeTourists.length * 13) * Math.PI * 2;
        const rad = 16 + hash01(li * 47 + t * 23) * 32;
        const tx = lm.x + Math.cos(ang) * rad;
        const tz = lm.z + Math.sin(ang) * rad;
        if (Math.hypot(tx - px, tz - pz) > 140 || !isSafePoint(mgr, tx, tz, 0.55)) continue;
        if (activeTourists.some((at) => Math.hypot(at.x - tx, at.z - tz) < 4.5)) continue;
        const ped = acquireSpecialPed(mgr, "tourist", false);
        ped.state = "tourist";
        ped.x = tx;
        ped.z = tz;
        ped.y = getLandSurfaceY(tx, tz) + 0.14;
        ped.waitFacing = Math.atan2(lm.x - tx, lm.z - tz);
        ped.yaw = ped.waitFacing;
        ped.visual.root.position.set(ped.x, ped.y, ped.z);
        ped.visual.root.rotation.y = ped.yaw;
        activeTourists.push(ped);
        seatedTouristCount++;
        placed = true;
      }
    }
  }
}
