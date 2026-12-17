import { getLandSurfaceY } from "../terrain/index.ts";
import { getNeighborhoodAt } from "../geo/index.ts";
import {
  KIOSK_DESPAWN_DIST,
  KIOSK_MAX_DIST,
  LIVELY_VENDOR_AREAS,
  MAX_KIOSKS,
  hash01,
  type PedManagerState,
  type Pedestrian,
} from "./pedConstants.ts";
import { buildKioskMesh } from "./pedKioskBuilder.ts";
import { isSafePoint, sampleSidewalk } from "./pedPathfinding.ts";
import { acquirePed, releasePed } from "./pedPooling.ts";

export function placeKiosk(
  mgr: PedManagerState,
  key: string,
  x: number,
  z: number,
  yaw: number,
  kind: string,
  seed: number
): void {
  const group = buildKioskMesh(kind, seed);
  const kY = getLandSurfaceY(x, z) + 0.14;
  group.position.set(x, kY, z);
  group.rotation.y = yaw;
  mgr.kioskRoot.add(group);

  let vendorPed: Pedestrian | null = null;
  if (kind !== "bench") {
    const vx = x - Math.sin(yaw) * 0.78 + Math.cos(yaw) * 0.35;
    const vz = z - Math.cos(yaw) * 0.78 - Math.sin(yaw) * 0.35;
    if (isSafePoint(mgr, vx, vz, 0.4)) {
      const vy = getLandSurfaceY(vx, vz) + 0.14;
      vendorPed = acquirePed(mgr, true);
      vendorPed.role = "vendor";
      vendorPed.state = "vendor";
      vendorPed.x = vx;
      vendorPed.y = vy;
      vendorPed.z = vz;
      vendorPed.yaw = yaw;
      vendorPed.waitFacing = yaw;
      vendorPed.visual.root.position.set(vx, vy, vz);
      vendorPed.visual.root.rotation.y = yaw;
    }
  }

  mgr.kiosks.set(key, { key, x, z, y: kY, yaw, kind, group, vendorPed });
}

export function updateKiosks(mgr: PedManagerState, px: number, pz: number): void {
  for (const [key, k] of mgr.kiosks) {
    if (Math.hypot(k.x - px, k.z - pz) > KIOSK_DESPAWN_DIST) {
      mgr.kioskRoot.remove(k.group);
      if (k.vendorPed) releasePed(mgr, k.vendorPed);
      mgr.kiosks.delete(key);
    }
  }

  if (mgr.kiosks.size >= MAX_KIOSKS || !mgr.sidewalks.length) return;

  let nb: any = null;
  try {
    nb = getNeighborhoodAt(px, pz);
  } catch {
    nb = null;
  }
  const isBusyArea =
    !nb || LIVELY_VENDOR_AREAS.has(nb.id) || (isFinite(nb.pedFactor) && nb.pedFactor >= 1.0);
  if (!isBusyArea && !mgr.plazas.length) return;

  const tooCloseToExisting = (x: number, z: number): boolean => {
    for (const [, k] of mgr.kiosks) {
      if (Math.hypot(k.x - x, k.z - z) < 55) return true;
    }
    return false;
  };

  for (const pl of mgr.plazas) {
    if (mgr.kiosks.size >= MAX_KIOSKS) break;
    const d = Math.hypot(pl.x - px, pl.z - pz);
    if (d < 18 || d > KIOSK_MAX_DIST) continue;
    const key = `pl_${Math.round(pl.x / 10)}_${Math.round(pl.z / 10)}`;
    if (mgr.kiosks.has(key) || tooCloseToExisting(pl.x, pl.z)) continue;
    if (!isSafePoint(mgr, pl.x, pl.z, 2.0)) continue;
    const seed = Math.abs(Math.round(pl.x * 13 + pl.z * 31));
    const kind = seed % 3 === 0 ? "frutas" : "bench";
    placeKiosk(mgr, key, pl.x, pl.z, (seed % 8) * (Math.PI / 4), kind, seed);
  }

  for (let i = 0; i < mgr.sidewalks.length && mgr.kiosks.size < MAX_KIOSKS; i += 3) {
    const sw = mgr.sidewalks[i];
    if (sw.cls < 1 || sw.cls > 3 || sw.len < 36) continue;
    const d = Math.hypot(sw.midX - px, sw.midZ - pz);
    if (d < 22 || d > KIOSK_MAX_DIST) continue;
    if (hash01(sw.id + 401) > 0.24) continue;

    const sample = sampleSidewalk(sw, sw.len * 0.5, 0.75);
    const key = `sw_${sw.id}_${sw.side}`;
    if (mgr.kiosks.has(key) || tooCloseToExisting(sample.x, sample.z)) continue;
    if (!isSafePoint(mgr, sample.x, sample.z, 1.85)) continue;

    const yaw = Math.atan2(-sample.nx, -sample.nz);
    const seed = Math.abs(sw.id + sw.side * 17);
    const r = hash01(seed + 77);
    const kind = r < 0.42 ? "frutas" : r < 0.78 ? "empanadas" : "bench";
    placeKiosk(mgr, key, sample.x, sample.z, yaw, kind, seed);
  }
}
