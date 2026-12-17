import { getLandSurfaceY } from "../terrain/index.ts";
import { getNeighborhoodAt } from "../geo/index.ts";
import { MAX_AMET, MAX_POLITUR, type PedManagerState, type Pedestrian } from "./pedConstants.ts";
import { clampLatBiasForSidewalk, isSafePoint, sampleSidewalk } from "./pedPathfinding.ts";
import { acquireSpecialPed, releaseSpecialPed } from "./pedPooling.ts";
import { spawnSeatedAndTourists } from "./pedSeatedTourists.ts";
import { pickSpawnSidewalk } from "./pedSpawner.ts";

function spawnAmetOfficers(
  mgr: PedManagerState,
  px: number,
  pz: number,
  activeAmet: Pedestrian[]
): void {
  let ametCount = activeAmet.length;
  if (ametCount >= MAX_AMET || !mgr.world || typeof mgr.world.getTrafficLightsNear !== "function") return;
  const lights = mgr.world.getTrafficLightsNear(px, pz, 155);
  if (!Array.isArray(lights) || lights.length === 0) return;

  const seenIntersections = new Set<string>();
  for (let i = 0; i < lights.length && ametCount < MAX_AMET; i++) {
    const tl = lights[i];
    const ikey = `${Math.round(tl.x / 18)},${Math.round(tl.z / 18)}`;
    if (seenIntersections.has(ikey)) continue;
    seenIntersections.add(ikey);

    let hasNearby = false;
    for (let j = 0; j < activeAmet.length; j++) {
      if (Math.hypot(activeAmet[j].x - tl.x, activeAmet[j].z - tl.z) < 24) {
        hasNearby = true;
        break;
      }
    }
    if (hasNearby) continue;

    const dirX = Number.isFinite(tl.dirX) ? tl.dirX : 1;
    const dirZ = Number.isFinite(tl.dirZ) ? tl.dirZ : 0;
    const ax = Number.isFinite(tl.poleX) ? tl.poleX + dirX * 0.9 : tl.x + -dirZ * 5.8 + dirX * 1.1;
    const az = Number.isFinite(tl.poleZ) ? tl.poleZ + dirZ * 0.9 : tl.z + dirX * 5.8 + dirZ * 1.1;
    if (!isSafePoint(mgr, ax, az, 0.42)) continue;

    const ped = acquireSpecialPed(mgr, "amet", false);
    ped.x = ax;
    ped.z = az;
    ped.y = getLandSurfaceY(ax, az) + 0.14;
    ped.waitFacing = Math.atan2(tl.x - ax, tl.z - az);
    ped.yaw = ped.waitFacing;
    const grp = typeof tl.approachGroup === "number" ? tl.approachGroup : Math.abs(dirZ) >= Math.abs(dirX) ? 0 : 1;
    ped.tlRef = { x: tl.x, z: tl.z, approachGroup: grp };
    ped.signalState = "green";
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    activeAmet.push(ped);
    ametCount++;
  }
}

function spawnPolicePatrols(mgr: PedManagerState, px: number, pz: number, initialCount: number): void {
  let politurCount = initialCount;
  if (politurCount >= MAX_POLITUR || !mgr.sidewalks.length) return;
  let spawns = 0;
  while (politurCount < MAX_POLITUR && spawns < 2) {
    const swIdx = pickSpawnSidewalk(mgr, px, pz, 18, 145);
    if (swIdx < 0) break;
    const sw = mgr.sidewalks[swIdx];
    const s = Math.random() * sw.len;
    const sample = sampleSidewalk(sw, s, 0);
    const d = Math.hypot(sample.x - px, sample.z - pz);
    if (d < 16 || d > 155 || !isSafePoint(mgr, sample.x, sample.z, 0.44)) {
      spawns++;
      continue;
    }
    let nb: any = null;
    try {
      nb = getNeighborhoodAt(sample.x, sample.z);
    } catch {
      nb = null;
    }
    const subRole = nb && (nb.id === "zona_colonial" || nb.id === "malecon") ? "politur" : "policia_nacional";
    const ped = acquireSpecialPed(mgr, subRole, false);
    const dir = Math.random() < 0.5 ? 1 : -1;
    ped.swIdx = swIdx;
    ped.s = s;
    ped.dir = dir;
    ped.latBias = clampLatBiasForSidewalk(sw, 0);
    ped.state = "walk";
    ped.x = sample.x;
    ped.z = sample.z;
    ped.y = sample.y;
    ped.yaw = Math.atan2(sample.fx * dir, sample.fz * dir);
    ped.visual.root.position.set(ped.x, ped.y, ped.z);
    ped.visual.root.rotation.y = ped.yaw;
    politurCount++;
    spawns++;
  }
}

export function updateSpecialRoles(mgr: PedManagerState, px: number, pz: number): void {
  for (let i = mgr.peds.length - 1; i >= 0; i--) {
    const p = mgr.peds[i];
    if (!p.isSpecialRig) continue;
    const d = Math.hypot(p.x - px, p.z - pz);
    const maxD = p.alertTarget ? 215 : 185;
    if (d > maxD || !isFinite(d)) releaseSpecialPed(mgr, p);
  }
  if (mgr.densityFactor <= 0.001) return;

  let politurCount = 0;
  const activeAmet: Pedestrian[] = [];
  const activeSeated: Pedestrian[] = [];
  const activeTourists: Pedestrian[] = [];

  for (let i = 0; i < mgr.peds.length; i++) {
    const p = mgr.peds[i];
    if (!p.active || !p.isSpecialRig) continue;
    if (p.role === "amet") activeAmet.push(p);
    else if (p.role === "politur" || p.role === "policia_nacional") politurCount++;
    else if (p.role === "seated") activeSeated.push(p);
    else if (p.role === "tourist") activeTourists.push(p);
  }

  spawnAmetOfficers(mgr, px, pz, activeAmet);
  spawnPolicePatrols(mgr, px, pz, politurCount);
  spawnSeatedAndTourists(mgr, px, pz, activeSeated, activeTourists);
}
