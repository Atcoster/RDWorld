import { getCoastlineZAtX, isPointInZonaColonial } from "../geo/index.ts";
import { isWaterSurfaceAt } from "../terrain/index.ts";
import { sampleOverpassesAt } from "../terrain/overpassQuery.ts";
import {
  distSqPointToSeg,
  isInsideLandmarkExclusion,
  isPointInOzamaOrBridgeWorld,
  pointInRing,
} from "./polygonUtils.ts";
import {
  PARQUE_COLON_LM,
  type IntersectionEntry,
  type PropItem,
  type Ring2D,
  type RoadSeg,
} from "./worldTypes.ts";

export interface PlacementContext {
  isInsideBuilding: (wx: number, wz: number, pad?: number) => boolean;
  isOnRoad: (wx: number, wz: number, extraClear?: number, skipFootpaths?: boolean) => boolean;
  isOnFootpathOnly: (wx: number, wz: number, extraClear?: number) => boolean;
  isValidTreeSpot: (wx: number, wz: number, allowFootpath?: boolean) => boolean;
  isValidShrubSpot: (wx: number, wz: number) => boolean;
  isNearIntersection: (wx: number, wz: number, minDist?: number) => boolean;
  isInOverpassCorridor: (wx: number, wz: number, pad?: number) => boolean;
  canPlaceCafe: (cx: number, cz: number, cafeTerraces: PropItem[], cafeUmbrellas: PropItem[]) => boolean;
}

export function isInOverpassCorridor(wx: number, wz: number, pad = 4.5): boolean {
  return sampleOverpassesAt(wx, wz, pad) !== null;
}

export function createPlacementContext(
  footprints: Ring2D[],
  roadSegs: RoadSeg[],
  intersections: IntersectionEntry[],
  extraCollPolys: Ring2D[],
  isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null,
  isInGlobalBldg: ((wx: number, wz: number, pad: number) => boolean) | null
): PlacementContext {
  const isInsideBuilding = (wx: number, wz: number, pad = 1.6): boolean => {
    if (isInsideLandmarkExclusion(wx, wz)) return true;
    for (let i = 0; i < footprints.length; i++) {
      const fp = footprints[i];
      if (wx < fp.x0 - pad || wx > fp.x1 + pad || wz < fp.z0 - pad || wz > fp.z1 + pad) continue;
      if (pointInRing(wx, wz, fp.pts, fp.n)) return true;
      if (wx >= fp.x0 - pad * 0.5 && wx <= fp.x1 + pad * 0.5 && wz >= fp.z0 - pad * 0.5 && wz <= fp.z1 + pad * 0.5) {
        return true;
      }
    }
    for (let i = 0; i < extraCollPolys.length; i++) {
      const ep = extraCollPolys[i];
      if (wx >= ep.x0 - pad && wx <= ep.x1 + pad && wz >= ep.z0 - pad && wz <= ep.z1 + pad) return true;
    }
    if (isInGlobalBldg && isInGlobalBldg(wx, wz, pad)) return true;
    return false;
  };

  const isOnRoad = (wx: number, wz: number, extraClear = 1.45, skipFootpaths = false): boolean => {
    for (let i = 0; i < roadSegs.length; i++) {
      const s = roadSegs[i];
      if (skipFootpaths && s.cls === 6) continue;
      if (wx < s.minX - extraClear || wx > s.maxX + extraClear || wz < s.minZ - extraClear || wz > s.maxZ + extraClear) continue;
      const minD = s.hw + extraClear;
      if (distSqPointToSeg(wx, wz, s.ax, s.az, s.bx, s.bz).d2 < minD * minD) return true;
    }
    if (isOnOtherTileRoad && isOnOtherTileRoad(wx, wz, extraClear)) return true;
    return false;
  };

  const isOnFootpathOnly = (wx: number, wz: number, extraClear = 0.45): boolean => {
    for (let i = 0; i < roadSegs.length; i++) {
      const s = roadSegs[i];
      if (s.cls !== 6) continue;
      if (wx < s.minX - extraClear || wx > s.maxX + extraClear || wz < s.minZ - extraClear || wz > s.maxZ + extraClear) continue;
      const minD = s.hw + extraClear;
      if (distSqPointToSeg(wx, wz, s.ax, s.az, s.bx, s.bz).d2 < minD * minD) return true;
    }
    return false;
  };

  const isValidTreeSpot = (wx: number, wz: number, allowFootpath = false): boolean => {
    if (wz > getCoastlineZAtX(wx) - 4) return false;
    if (isWaterSurfaceAt(wx, wz, 1.5)) return false;
    if (isPointInOzamaOrBridgeWorld(wx, wz, 5.0)) return false;
    if (isInOverpassCorridor(wx, wz, 5.0)) return false;
    if (Math.hypot(wx - PARQUE_COLON_LM.x, wz - PARQUE_COLON_LM.z) < 7.0) return false;
    if (isInsideBuilding(wx, wz, 1.9)) return false;
    if (allowFootpath) {
      if (isOnRoad(wx, wz, 1.6, true)) return false;
      if (isOnFootpathOnly(wx, wz, 0.45)) return false;
      return true;
    }
    if (isOnRoad(wx, wz, 1.6)) return false;
    return true;
  };

  const isValidShrubSpot = (wx: number, wz: number): boolean => {
    if (wz > getCoastlineZAtX(wx) - 3.5) return false;
    if (isWaterSurfaceAt(wx, wz, 1.5)) return false;
    if (isPointInOzamaOrBridgeWorld(wx, wz, 4.5)) return false;
    if (isInOverpassCorridor(wx, wz, 3.0)) return false;
    if (Math.hypot(wx - PARQUE_COLON_LM.x, wz - PARQUE_COLON_LM.z) < 6.0) return false;
    if (isInsideBuilding(wx, wz, 0.85)) return false;
    if (isOnRoad(wx, wz, 1.1, true)) return false;
    if (isOnFootpathOnly(wx, wz, 0.45)) return false;
    return true;
  };

  const isNearIntersection = (wx: number, wz: number, minDist = 6.0): boolean => {
    const r2 = minDist * minDist;
    for (let i = 0; i < intersections.length; i++) {
      const it = intersections[i];
      const dx = wx - it.x, dz = wz - it.z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  };

  const canPlaceCafe = (cx: number, cz: number, cafeTerraces: PropItem[], cafeUmbrellas: PropItem[]): boolean => {
    if (cz > getCoastlineZAtX(cx) - 3) return false;
    if (isWaterSurfaceAt(cx, cz, 1.5) || isPointInOzamaOrBridgeWorld(cx, cz, 5.0)) return false;
    if (isInOverpassCorridor(cx, cz, 4.0)) return false;
    if (!isPointInZonaColonial(cx, cz)) return false;
    if (Math.hypot(cx - PARQUE_COLON_LM.x, cz - PARQUE_COLON_LM.z) < 6.5) return false;
    if (isOnRoad(cx, cz, 0.7)) return false;
    if (isInsideBuilding(cx, cz, 1.25)) return false;
    for (let i = 0; i < cafeTerraces.length; i++) {
      const ct = cafeTerraces[i];
      if ((ct.x - cx) ** 2 + (ct.z - cz) ** 2 < 3.4 * 3.4) return false;
    }
    for (let i = 0; i < cafeUmbrellas.length; i++) {
      const ct = cafeUmbrellas[i];
      if ((ct.x - cx) ** 2 + (ct.z - cz) ** 2 < 3.4 * 3.4) return false;
    }
    return true;
  };

  return {
    isInsideBuilding, isOnRoad, isOnFootpathOnly,
    isValidTreeSpot, isValidShrubSpot, isNearIntersection, isInOverpassCorridor, canPlaceCafe,
  };
}
