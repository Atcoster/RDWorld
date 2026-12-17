import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import type {
  BusStopSpot,
  PedManagerState,
  PlazaSpot,
  SidewalkSegment,
  StorefrontSpot,
} from "./pedConstants.ts";
import { isSafePoint, sampleSidewalk } from "./pedPathfinding.ts";

export function collectTileBusProps(
  mgr: PedManagerState,
  rec: any,
  busStops: BusStopSpot[]
): void {
  if (!rec.propData || !Array.isArray(rec.propData.busStops)) return;
  for (let bIdx = 0; bIdx < rec.propData.busStops.length && busStops.length < 60; bIdx++) {
    const bs = rec.propData.busStops[bIdx];
    if (!bs || !isFinite(bs.x) || !isFinite(bs.z)) continue;
    if (isSafePoint(mgr, bs.x, bs.z, 0.45)) {
      busStops.push({
        x: bs.x,
        z: bs.z,
        dirX: Math.sin(bs.yaw || 0),
        dirZ: Math.cos(bs.yaw || 0),
        y: 0.14,
      });
    }
  }
}

export function collectTilePoisAndLanduse(
  mgr: PedManagerState,
  tile: any,
  ox: number,
  oz: number,
  px: number,
  pz: number,
  strFn: (idx: number) => string,
  busStops: BusStopSpot[],
  storefronts: StorefrontSpot[],
  plazas: PlazaSpot[]
): void {
  if (tile.pois) {
    for (const p of tile.pois) {
      const wx = p.x + ox;
      const wz = p.z + oz;
      if (Math.abs(wx - px) > 260 || Math.abs(wz - pz) > 260) continue;
      let isBus = false;
      let isShop = false;
      for (let t = 0; t + 1 < p.tags.length; t += 2) {
        const k = strFn(p.tags[t]);
        const v = strFn(p.tags[t + 1]);
        if (
          (k === "highway" && v === "bus_stop") ||
          k === "public_transport" ||
          (k === "amenity" && v === "bus_station")
        ) {
          isBus = true;
        } else if (
          k === "shop" ||
          (k === "amenity" &&
            /restaurant|cafe|fast_food|bakery|pharmacy|bank|bar|ice_cream|marketplace|supermarket/.test(v))
        ) {
          isShop = true;
        }
      }
      if (isBus && busStops.length < 60 && isSafePoint(mgr, wx, wz, 0.55)) {
        busStops.push({ x: wx, z: wz, dirX: 1, dirZ: 0, y: getLandSurfaceY(wx, wz) + 0.14 });
      } else if (isShop && storefronts.length < 80) {
        let sx = wx;
        let sz = wz;
        if (mgr.world.collide) [sx, sz] = mgr.world.collide(wx, wz, 1.0);
        if (isWaterSurfaceAt(sx, sz, 1.2)) continue;
        const dx = sx - wx;
        const dz = sz - wz;
        const dl = Math.hypot(dx, dz);
        storefronts.push({
          x: sx,
          z: sz,
          faceX: dl > 0.05 ? -dx / dl : 0,
          faceZ: dl > 0.05 ? -dz / dl : 1,
          y: getLandSurfaceY(sx, sz) + 0.14,
        });
      }
    }
  }

  if (tile.landuse) {
    for (const lu of tile.landuse) {
      const t = strFn(lu.typeIdx);
      if (!/park|garden|village_green|recreation_ground|plaza|square/.test(t)) continue;
      const n = lu.pts.length / 2;
      if (n < 3) continue;
      let cx = 0;
      let cz = 0;
      for (let i = 0; i < n; i++) {
        cx += lu.pts[i * 2] + ox;
        cz += lu.pts[i * 2 + 1] + oz;
      }
      cx /= n;
      cz /= n;
      if (Math.abs(cx - px) < 280 && Math.abs(cz - pz) < 280 && !isWaterSurfaceAt(cx, cz, 1.2)) {
        plazas.push({ x: cx, z: cz, r: 16 });
      }
    }
  }
}

export function appendFallbackBusStops(
  mgr: PedManagerState,
  sidewalks: SidewalkSegment[],
  busStops: BusStopSpot[]
): void {
  if (busStops.length >= 8 || sidewalks.length === 0) return;
  for (let i = 0; i < sidewalks.length && busStops.length < 12; i += 4) {
    const sw = sidewalks[i];
    if (sw.cls === 6 || sw.cls > 4 || sw.len < 18) continue;
    const samp = sampleSidewalk(sw, sw.len * 0.45, 0);
    if (isSafePoint(mgr, samp.x, samp.z, 0.5)) {
      busStops.push({ x: samp.x, z: samp.z, dirX: -samp.nx, dirZ: -samp.nz, y: sw.y });
    }
  }
}
