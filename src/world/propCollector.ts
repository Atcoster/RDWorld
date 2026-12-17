import { getLandSurfaceY } from "../terrain/index.ts";
import { PARQUE_COLON_SPEC } from "../geo/index.ts";
import { buildSeatingSpots, collectBusStops, collectParkAndPlazaProps } from "./propParkCollector.ts";
import { createPlacementContext } from "./propPlacementChecks.ts";
import { collectRoadSideProps } from "./propRoadCollector.ts";
import { collectTrafficSignals } from "./propSignalCollector.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import {
  mulberry,
  PARQUE_COLON_LM,
  type IntersectionEntry,
  type OsmCoordNode,
  type ParsedPoiItem,
  type PropData,
  type PropItem,
  type Ring2D,
  type RoadSeg,
  type RoofProps,
  type StrLookupFn,
} from "./worldTypes.ts";

export function collectStreetAndRoofProps(
  tile: ParsedTile,
  ox: number,
  oz: number,
  strFn: StrLookupFn,
  footprints: Ring2D[],
  roofProps: RoofProps,
  osmSignals: OsmCoordNode[],
  intersections: IntersectionEntry[],
  allRoadSegs: RoadSeg[] = [],
  _zcPlazaRings: Ring2D[] = [],
  extraCollPolys: Ring2D[] = [],
  historicRailings: PropItem[] = [],
  isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null = null,
  isInGlobalBldg: ((wx: number, wz: number, pad: number) => boolean) | null = null,
  pois: ParsedPoiItem[] = [],
  overlays: any = null,
  egmFeatures: any = null
): PropData {
  const rand = mulberry((((tile.tx * 73856093) ^ (tile.tz * 19349663)) >>> 0) || 1);
  const ctx = createPlacementContext(
    footprints, allRoadSegs, intersections, extraCollPolys, isOnOtherTileRoad, isInGlobalBldg
  );

  const out: PropData = {
    royalPalms: [],
    coconutPalms: [],
    streetTrees: [],
    tropicalTrees: [],
    colonialOaks: [],
    shrubs: [],
    poles: [],
    colonialLamps: [],
    bollards: [],
    cafeTerraces: [],
    cafeUmbrellas: [],
    historicRailings,
    plazaBenches: [],
    seatingSpots: [],
    manholes: [],
    drains: [],
    signs: [],
    trashBins: [],
    hydrants: [],
    parkedMotos: [],
    streetBarriers: [],
    utilityBoxes: [],
    busStops: [],
    marketStalls: [],
    trafficLights: [],
    roofProps,
  };

  if (
    PARQUE_COLON_LM.x >= ox && PARQUE_COLON_LM.x < ox + tile.ts &&
    PARQUE_COLON_LM.z >= oz && PARQUE_COLON_LM.z < oz + tile.ts
  ) {
    for (let i = 0; i < PARQUE_COLON_SPEC.laurelTrees.length; i++) {
      const lt = PARQUE_COLON_SPEC.laurelTrees[i];
      if (!ctx.isOnRoad(lt.x, lt.z, 1.4) && !ctx.isInsideBuilding(lt.x, lt.z, 1.5)) {
        out.colonialOaks.push({ x: lt.x, y: getLandSurfaceY(lt.x, lt.z), z: lt.z, scale: lt.scale, yaw: lt.yaw });
      }
    }
  }

  collectRoadSideProps(tile, ox, oz, strFn, overlays, rand, ctx, out);
  collectBusStops(pois, allRoadSegs, ctx, out);
  collectParkAndPlazaProps(tile, ox, oz, strFn, rand, ctx, out);
  buildSeatingSpots(out);

  const osmTreeList = egmFeatures?.osmTreesByTile?.[`${tile.tx}_${tile.tz}`] || null;
  if (Array.isArray(osmTreeList) && osmTreeList.length) {
    for (let oi = 0; oi < osmTreeList.length; oi++) {
      const ot = osmTreeList[oi];
      if (!Number.isFinite(ot.x) || !Number.isFinite(ot.z)) continue;
      if (!ctx.isValidTreeSpot(ot.x, ot.z, true)) continue;
      const py = getLandSurfaceY(ot.x, ot.z);
      const yaw = ot.yaw !== undefined ? ot.yaw : rand() * Math.PI * 2;
      if (ot.kind === "palm") out.royalPalms.push({ x: ot.x, y: py, z: ot.z, scale: ot.scale || 0.95, yaw });
      else out.tropicalTrees.push({ x: ot.x, y: py, z: ot.z, scale: ot.scale || 0.95, yaw });
    }
  }

  out.trafficLights = collectTrafficSignals(tile, osmSignals, intersections, allRoadSegs, ctx);
  return out;
}
