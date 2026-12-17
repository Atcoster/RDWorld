import { getNeighborhoodAt } from "../geo/index.ts";
import { MAX_PEDS, SPAWN_MAX_DIST, type PedManagerState } from "./pedConstants.ts";
import {
  clampLatBiasForSidewalk,
  findNearestSafeSidewalk,
  isSafePoint,
  sampleSidewalk,
} from "./pedPathfinding.ts";
import { acquirePed } from "./pedPooling.ts";
import { trySpawnBusWait, trySpawnConversation, trySpawnShopper } from "./pedSocialSpawn.ts";

export function computeTargetPedCount(
  mgr: PedManagerState,
  px: number,
  pz: number,
  envState: any
): number {
  if (mgr.densityFactor <= 0.001) return 0;
  let nb: any = null;
  try {
    nb = getNeighborhoodAt(px, pz);
  } catch {
    nb = null;
  }
  const pedFactor = nb && isFinite(nb.pedFactor) ? nb.pedFactor : 1.0;
  const base = Math.max(40, Math.min(90, Math.round(58 * pedFactor)));

  let timeFactor = 1.0;
  let weatherFactor = 1.0;
  if (envState) {
    const h = isFinite(envState.timeHours) ? ((envState.timeHours % 24) + 24) % 24 : 14;
    if (h >= 22.5 || h < 5.5) timeFactor = 0.36;
    else if (h >= 19.5) timeFactor = 0.78;
    else if (h < 7.5) timeFactor = 0.72;
    else if (h >= 11 && h <= 18) timeFactor = 1.06;

    if (envState.weather === "storm") weatherFactor = 0.42;
    else if (envState.weather === "rain") weatherFactor = 0.62;
  }
  return Math.max(0, Math.min(MAX_PEDS, Math.round(base * timeFactor * weatherFactor * mgr.densityFactor)));
}

export function pickSpawnSidewalk(
  mgr: PedManagerState,
  px: number,
  pz: number,
  minD: number,
  maxD: number
): number {
  const sws = mgr.sidewalks;
  if (!sws.length) return -1;
  let bestIdx = -1;
  let bestScore = -1;
  const tries = Math.min(18, sws.length);
  for (let t = 0; t < tries; t++) {
    const idx = (Math.random() * sws.length) | 0;
    const sw = sws[idx];
    const d = Math.hypot(sw.midX - px, sw.midZ - pz);
    if (d > maxD + sw.len * 0.5) continue;
    const ringFit = d >= minD && d <= maxD ? 1.5 : 0.7;
    const score = sw.weight * ringFit * (0.5 + Math.random());
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

function countBusWait(mgr: PedManagerState): number {
  let n = 0;
  for (let i = 0; i < mgr.peds.length; i++) {
    if (mgr.peds[i].active && mgr.peds[i].state === "bus_wait") n++;
  }
  return n;
}

export function spawnSocialPed(mgr: PedManagerState, px: number, pz: number, allowClose: boolean): boolean {
  if (!mgr.sidewalks.length) return false;
  const minD = allowClose ? 14 : 38;
  const maxD = SPAWN_MAX_DIST;
  const roll = Math.random();
  const busWaitCount = countBusWait(mgr);
  const needBusWait = mgr.busStops.length > 0 && busWaitCount < 3;

  if (roll < (busWaitCount === 0 ? 0.55 : needBusWait ? 0.34 : 0.14) && mgr.busStops.length > 0) {
    if (trySpawnBusWait(mgr, px, pz, maxD)) return true;
  }
  if (roll >= 0.12 && roll < 0.26 && (mgr.storefronts.length > 0 || mgr.kiosks.size > 0)) {
    if (trySpawnShopper(mgr, px, pz, minD, maxD)) return true;
  }
  if (roll >= 0.26 && roll < 0.38 && mgr.activeCount + 2 <= MAX_PEDS) {
    if (trySpawnConversation(mgr, px, pz, minD, maxD, pickSpawnSidewalk)) return true;
  }

  const swIdx = pickSpawnSidewalk(mgr, px, pz, minD, maxD);
  if (swIdx < 0) return false;
  const sw = mgr.sidewalks[swIdx];
  const s = Math.random() * sw.len;
  const sample = sampleSidewalk(sw, s, 0);
  const d = Math.hypot(sample.x - px, sample.z - pz);
  if (d < minD || d > maxD + 15 || !isSafePoint(mgr, sample.x, sample.z, 0.42)) return false;

  const dir = Math.random() < 0.5 ? 1 : -1;
  const baseSpeed = 1.18 + Math.random() * 0.44;
  const makePair = !sw.isNarrow && roll >= 0.72 && mgr.activeCount + 2 <= MAX_PEDS;
  const latBias1 = clampLatBiasForSidewalk(sw, makePair ? -0.34 : (Math.random() - 0.5) * (sw.isNarrow ? 0.44 : 0.7));
  const pos1 = sampleSidewalk(sw, s, latBias1);
  let spawnX1 = pos1.x;
  let spawnZ1 = pos1.z;
  if (!isSafePoint(mgr, spawnX1, spawnZ1, 0.40)) {
    const safe1 = findNearestSafeSidewalk(mgr, sample.x, sample.z);
    if (!safe1) return false;
    spawnX1 = safe1.x;
    spawnZ1 = safe1.z;
  }

  const p1 = acquirePed(mgr, false);
  Object.assign(p1, {
    role: makePair ? "pair" : "solo", state: "walk", swIdx, s, dir, speed: baseSpeed,
    latBias: latBias1, x: spawnX1, z: spawnZ1, y: pos1.y,
    yaw: Math.atan2(pos1.fx * dir, pos1.fz * dir), stuckTime: 0, partnerId: -1,
  });
  p1.visual.root.position.set(p1.x, p1.y, p1.z);
  p1.visual.root.rotation.y = p1.yaw;

  if (makePair) {
    const b2 = clampLatBiasForSidewalk(sw, 0.36);
    const pos2 = sampleSidewalk(sw, s, b2);
    if (isSafePoint(mgr, pos2.x, pos2.z, 0.40)) {
      const p2 = acquirePed(mgr, false);
      Object.assign(p2, {
        role: "pair", state: "walk", swIdx, s, dir, speed: baseSpeed,
        latBias: b2, x: pos2.x, z: pos2.z, y: pos2.y, yaw: p1.yaw, stuckTime: 0, partnerId: p1.id,
      });
      p1.partnerId = p2.id;
      p2.visual.root.position.set(p2.x, p2.y, p2.z);
      p2.visual.root.rotation.y = p2.yaw;
    }
  }
  return true;
}
