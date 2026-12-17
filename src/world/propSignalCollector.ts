import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { distSqPointToSeg, isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import type { PlacementContext } from "./propPlacementChecks.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import type { IntersectionEntry, OsmCoordNode, RoadSeg, TrafficLightItem } from "./worldTypes.ts";

export function collectTrafficSignals(
  tile: ParsedTile,
  osmSignals: OsmCoordNode[],
  intersections: IntersectionEntry[],
  roadSegs: RoadSeg[],
  ctx: PlacementContext
): TrafficLightItem[] {
  const trafficLights: TrafficLightItem[] = [];
  const addedSignalCenters: Array<{ x: number; z: number }> = [];

  const tryAddIntersectionSignals = (
    baseId: number, ix: number, iz: number,
    fallbackDirX: number, fallbackDirZ: number, fallbackCls: number, isSynthetic: boolean
  ): void => {
    if (trafficLights.length >= 18) return;
    for (let i = 0; i < addedSignalCenters.length; i++) {
      const c = addedSignalCenters[i];
      if ((c.x - ix) * (c.x - ix) + (c.z - iz) * (c.z - iz) < 26 * 26) return;
    }

    let bestNS: RoadSeg | null = null, bestNSD2 = 18 * 18;
    let bestEW: RoadSeg | null = null, bestEWD2 = 18 * 18;
    for (let s = 0; s < roadSegs.length; s++) {
      const seg = roadSegs[s];
      if (seg.cls > 4) continue;
      const res = distSqPointToSeg(ix, iz, seg.ax, seg.az, seg.bx, seg.bz);
      if (res.d2 >= 18 * 18) continue;
      const grp = Math.abs(seg.uz) >= Math.abs(seg.ux) ? 0 : 1;
      if (grp === 0) { if (res.d2 < bestNSD2) { bestNSD2 = res.d2; bestNS = seg; } }
      else { if (res.d2 < bestEWD2) { bestEWD2 = res.d2; bestEW = seg; } }
    }

    if (isSynthetic && (!bestNS || !bestEW)) return;

    const polesToEmit: Array<{ dirX: number; dirZ: number; hw: number; roadCls: number; crossHw: number }> = [];
    if (bestNS) polesToEmit.push({ dirX: bestNS.ux, dirZ: bestNS.uz, hw: bestNS.hw, roadCls: bestNS.cls, crossHw: bestEW ? bestEW.hw : 4.2 });
    if (bestEW) polesToEmit.push({ dirX: bestEW.ux, dirZ: bestEW.uz, hw: bestEW.hw, roadCls: bestEW.cls, crossHw: bestNS ? bestNS.hw : 4.2 });
    if (polesToEmit.length === 0) {
      polesToEmit.push({ dirX: fallbackDirX, dirZ: fallbackDirZ, hw: 4.5, roadCls: fallbackCls, crossHw: 4.2 });
    }

    let addedHere = 0;
    for (let k = 0; k < polesToEmit.length && trafficLights.length < 18; k++) {
      const p = polesToEmit[k];
      const approachGroup = Math.abs(p.dirZ) >= Math.abs(p.dirX) ? 0 : 1;
      const setback = Math.min(8.5, p.crossHw + 1.6);
      const curbLat = p.hw + 0.85;

      let poleX = NaN, poleZ = NaN, armYaw = Math.atan2(p.dirX, p.dirZ);
      outer: for (const extra of [0.0, 1.4]) {
        for (const sLat of [1, -1]) {
          for (const sFwd of [-1, 1]) {
            const cx = ix + (-p.dirZ * sLat) * (curbLat + extra) + p.dirX * sFwd * (setback + extra * 0.5);
            const cz = iz + (p.dirX * sLat) * (curbLat + extra) + p.dirZ * sFwd * (setback + extra * 0.5);
            if (
              !ctx.isOnRoad(cx, cz, 0.55, true) &&
              !ctx.isInsideBuilding(cx, cz, 0.45) &&
              !isWaterSurfaceAt(cx, cz, 1.5) &&
              !isPointInOzamaOrBridgeWorld(cx, cz, 6.0) &&
              !ctx.isInOverpassCorridor(cx, cz, 6.5)
            ) {
              poleX = cx; poleZ = cz;
              armYaw = sLat > 0 ? Math.atan2(p.dirX, p.dirZ) : Math.atan2(-p.dirX, -p.dirZ);
              break outer;
            }
          }
        }
      }
      if (!Number.isFinite(poleX)) continue;

      trafficLights.push({
        id: baseId * 2 + approachGroup,
        x: ix, z: iz, poleX, poleY: getLandSurfaceY(poleX, poleZ), poleZ,
        dirX: p.dirX, dirZ: p.dirZ, armYaw, roadCls: p.roadCls, approachGroup,
      });
      addedHere++;
    }
    if (addedHere > 0) addedSignalCenters.push({ x: ix, z: iz });
  };

  for (let i = 0; i < osmSignals.length; i++) {
    const s = osmSignals[i];
    tryAddIntersectionSignals(s.id, s.x, s.z, 1, 0, 2, false);
  }
  for (let i = 0; i < intersections.length; i++) {
    const it = intersections[i];
    tryAddIntersectionSignals(tile.tx * 10000 + tile.tz * 100 + i, it.x, it.z, it.dirX, it.dirZ, it.minCls, true);
  }
  return trafficLights;
}
