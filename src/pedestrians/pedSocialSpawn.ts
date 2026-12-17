import { getLandSurfaceY } from "../terrain/index.ts";
import { MAX_PEDS, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { findNearestSafeSidewalk, isSafePoint, sampleSidewalk } from "./pedPathfinding.ts";
import { acquirePed } from "./pedPooling.ts";

export function trySpawnBusWait(mgr: PedManagerState, px: number, pz: number, maxD: number): boolean {
  let stop = null;
  let bestD = Infinity;
  for (let t = 0; t < Math.min(14, mgr.busStops.length); t++) {
    const cand = mgr.busStops[(Math.random() * mgr.busStops.length) | 0];
    const d = Math.hypot(cand.x - px, cand.z - pz);
    if (d >= 6 && d <= maxD && d < bestD) {
      bestD = d;
      stop = cand;
    }
  }
  if (!stop) return false;
  let x = stop.x + (Math.random() - 0.5) * 1.4;
  let z = stop.z + (Math.random() - 0.5) * 1.4;
  if (!isSafePoint(mgr, x, z, 0.40)) {
    const safe = findNearestSafeSidewalk(mgr, stop.x, stop.z);
    if (safe) {
      x = safe.x;
      z = safe.z;
    }
  }
  if (!isSafePoint(mgr, x, z, 0.40)) return false;
  const ped = acquirePed(mgr, false);
  ped.role = "bus_wait";
  ped.state = "bus_wait";
  ped.x = x;
  ped.z = z;
  ped.y = stop.y;
  ped.waitFacing = Math.atan2(stop.dirX, stop.dirZ) + (Math.random() - 0.5) * 0.8;
  ped.yaw = ped.waitFacing;
  ped.stateTimer = 16 + Math.random() * 20;
  ped.swIdx = -1;
  ped.visual.root.position.set(x, ped.y, z);
  ped.visual.root.rotation.y = ped.yaw;
  return true;
}

export function trySpawnShopper(
  mgr: PedManagerState,
  px: number,
  pz: number,
  minD: number,
  maxD: number
): boolean {
  let sf = null;
  if (mgr.kiosks.size > 0 && (mgr.storefronts.length === 0 || Math.random() < 0.35)) {
    const stalls = [];
    for (const [, k] of mgr.kiosks) {
      if (k.kind !== "bench") stalls.push(k);
    }
    if (stalls.length > 0) {
      const k = stalls[(Math.random() * stalls.length) | 0];
      const sx = k.x + Math.sin(k.yaw) * 1.15;
      const sz = k.z + Math.cos(k.yaw) * 1.15;
      sf = { x: sx, z: sz, faceX: -Math.sin(k.yaw), faceZ: -Math.cos(k.yaw), y: getLandSurfaceY(sx, sz) + 0.14 };
    }
  }
  if (!sf && mgr.storefronts.length > 0) {
    sf = mgr.storefronts[(Math.random() * mgr.storefronts.length) | 0];
  }
  if (!sf) return false;
  const d = Math.hypot(sf.x - px, sf.z - pz);
  if (d < minD || d > maxD || !isSafePoint(mgr, sf.x, sf.z, 0.45)) return false;
  const ped = acquirePed(mgr, false);
  ped.role = "shopper";
  ped.state = "shop_pause";
  ped.x = sf.x;
  ped.z = sf.z;
  ped.y = sf.y;
  ped.waitFacing = Math.atan2(sf.faceX, sf.faceZ);
  ped.yaw = ped.waitFacing;
  ped.stateTimer = 8 + Math.random() * 14;
  ped.swIdx = -1;
  ped.visual.root.position.set(ped.x, ped.y, ped.z);
  ped.visual.root.rotation.y = ped.yaw;
  return true;
}

export function trySpawnConversation(
  mgr: PedManagerState,
  px: number,
  pz: number,
  minD: number,
  maxD: number,
  pickSpawnSw: (mgr: PedManagerState, px: number, pz: number, minD: number, maxD: number) => number
): boolean {
  let cx = 0;
  let cz = 0;
  let cy = 0.14;
  let haveCenter = false;
  if (mgr.plazas.length > 0 && Math.random() < 0.55) {
    const pl = mgr.plazas[(Math.random() * mgr.plazas.length) | 0];
    const ang = Math.random() * Math.PI * 2;
    const rad = 2.0 + Math.random() * 8.0;
    cx = pl.x + Math.cos(ang) * rad;
    cz = pl.z + Math.sin(ang) * rad;
    cy = getLandSurfaceY(cx, cz) + 0.08;
    haveCenter = true;
  } else {
    const swIdx = pickSpawnSw(mgr, px, pz, minD, maxD);
    if (swIdx >= 0) {
      const sw = mgr.sidewalks[swIdx];
      if (!sw.isNarrow) {
        const samp = sampleSidewalk(sw, sw.len * (0.25 + Math.random() * 0.5), 0.2);
        cx = samp.x;
        cz = samp.z;
        cy = samp.y;
        haveCenter = true;
      }
    }
  }
  if (!haveCenter) return false;
  const d = Math.hypot(cx - px, cz - pz);
  if (d < minD || d > maxD || !isSafePoint(mgr, cx, cz, 0.9)) return false;

  const groupSize = Math.random() < 0.28 && mgr.activeCount + 3 <= MAX_PEDS ? 3 : 2;
  const baseAng = Math.random() * Math.PI * 2;
  const rad = groupSize === 3 ? 0.65 : 0.55;
  const members: Pedestrian[] = [];
  for (let m = 0; m < groupSize; m++) {
    const a = baseAng + (m * Math.PI * 2) / groupSize;
    const mx = cx + Math.cos(a) * rad;
    const mz = cz + Math.sin(a) * rad;
    if (!isSafePoint(mgr, mx, mz, 0.38)) continue;
    const ped = acquirePed(mgr, false);
    ped.role = "conversation";
    ped.state = "conversation";
    ped.x = mx;
    ped.z = mz;
    ped.y = cy;
    ped.waitFacing = Math.atan2(cx - mx, cz - mz);
    ped.yaw = ped.waitFacing;
    ped.stateTimer = 11 + Math.random() * 14;
    ped.swIdx = -1;
    ped.partnerId = -1;
    ped.visual.root.position.set(mx, cy, mz);
    ped.visual.root.rotation.y = ped.yaw;
    members.push(ped);
  }
  if (members.length >= 2) {
    members[0].partnerId = members[1].id;
    members[1].partnerId = members[0].id;
    return true;
  }
  if (members.length === 1) {
    members[0].role = "plaza";
    members[0].state = "idle";
    return true;
  }
  return false;
}
