import * as THREE from "three";
import { HERO_BUILDING_OVERRIDES } from "../geo/index.ts";
import { ensureGroupBoundsTree } from "./bvhSetup.ts";
import { buildBuildings } from "./buildingBuilder.ts";
import { buildCaamanoCorridor } from "./caamanoCorridor.ts";
import { buildStepsAndTerraces } from "./egmStepsWalls.ts";
import { buildLanduse } from "./landuseMesh.ts";
import { buildParqueColonMonumentAndPlanters } from "./parqueColon.ts";
import { parseTilePOIs } from "./poiParser.ts";
import { buildPortAprons } from "./portAprons.ts";
import { propLib } from "./propAssets.ts";
import { collectStreetAndRoofProps } from "./propCollector.ts";
import { buildRoads } from "./roadGeometry.ts";
import type { RoadUnionData } from "./roadUnionLoader.ts";
import { addCollRingToGrid, type SpatialCollisionIndex } from "./spatialIndex.ts";
import { buildPropsMeshes } from "./streetPropsMesh.ts";
import { buildStreetSigns } from "./streetSigns.ts";
import { buildTileTerrain } from "./terrainMesh.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import type { CollisionBox, TileRecord } from "./worldTypes.ts";

export interface TileBuildContext {
  scene: THREE.Scene;
  geo: any;
  overlays: any;
  egmFeatures: any;
  suppressedBuildingIds: Set<number>;
  isPointOnRoad: (wx: number, wz: number, margin: number) => boolean;
  isInsideGlobalBuilding: (wx: number, wz: number, pad: number) => boolean;
}

export function buildWorldTile(
  ctx: TileBuildContext,
  tile: ParsedTile,
  tileKey: string,
  roadUnion: RoadUnionData | null = null
): TileRecord {
  const group = new THREE.Group();
  const detailGroup = new THREE.Group();
  detailGroup.name = `tile_detail_${tile.tx}_${tile.tz}`;
  const microDetailGroup = new THREE.Group();
  microDetailGroup.name = `tile_micro_${tile.tx}_${tile.tz}`;
  const ox = tile.tx * tile.ts;
  const oz = tile.tz * tile.ts;
  const strFn = (i: number) => ctx.geo.str(i);

  const terrainMesh = buildTileTerrain(ox, oz, tile.ts || 400);
  if (terrainMesh) group.add(terrainMesh);

  const { pois, osmSignals, osmCrossings } = parseTilePOIs(tile, ox, oz, strFn);

  const bldgResult = buildBuildings(
    tile, ox, oz, strFn, ctx.overlays, ctx.suppressedBuildingIds, pois, tile.roads
  );
  group.add(bldgResult.baseGroup);
  detailGroup.add(bldgResult.detailGroup);
  if (bldgResult.microGroup) microDetailGroup.add(bldgResult.microGroup);

  const roadResult = buildRoads(
    tile, ox, oz, strFn, osmSignals, osmCrossings, ctx.overlays, bldgResult.footprints, ctx.isPointOnRoad, roadUnion
  );
  group.add(roadResult.baseGroup);
  detailGroup.add(roadResult.detailGroup);

  const luResult = buildLanduse(tile, ox, oz, strFn, ctx.overlays);
  group.add(luResult.group);

  const parqueColonResult = buildParqueColonMonumentAndPlanters(
    tile, ox, oz, luResult.zcPlazaRings, bldgResult.footprints, roadResult.allRoadSegs
  );
  if (parqueColonResult.group) group.add(parqueColonResult.group);

  const walkSurfaces: THREE.Object3D[] = [roadResult.baseGroup, luResult.group];
  const stepsWallGroup = buildStepsAndTerraces(tile, ctx.egmFeatures);
  if (stepsWallGroup) { group.add(stepsWallGroup); walkSurfaces.push(stepsWallGroup); }
  const portApronGroup = buildPortAprons(tile, ctx.egmFeatures);
  if (portApronGroup) { group.add(portApronGroup); walkSurfaces.push(portApronGroup); }
  const caamanoGroup = buildCaamanoCorridor(tile);
  if (caamanoGroup) { group.add(caamanoGroup); walkSurfaces.push(caamanoGroup); }
  for (let i = 0; i < walkSurfaces.length; i++) ensureGroupBoundsTree(walkSurfaces[i]);

  const propData = collectStreetAndRoofProps(
    tile, ox, oz, strFn,
    bldgResult.footprints, bldgResult.roofProps, osmSignals,
    roadResult.intersections, roadResult.allRoadSegs, luResult.zcPlazaRings,
    parqueColonResult.collPolys, parqueColonResult.historicRailings,
    ctx.isPointOnRoad, ctx.isInsideGlobalBuilding,
    pois, ctx.overlays, ctx.egmFeatures
  );

  const dynamicPropHolder = new THREE.Group();
  dynamicPropHolder.name = "dynamic_glb_props";
  const builtProps = buildPropsMeshes(propData, tile, propLib.loaded);
  dynamicPropHolder.add(builtProps.alwaysVisible);
  group.add(dynamicPropHolder);

  const dynamicDetailHolder = new THREE.Group();
  dynamicDetailHolder.name = "dynamic_glb_detail_props";
  dynamicDetailHolder.add(builtProps.detailVisible);
  detailGroup.add(dynamicDetailHolder);

  const dynamicMicroHolder = new THREE.Group();
  dynamicMicroHolder.name = "dynamic_glb_micro_props";
  if (builtProps.microVisible) dynamicMicroHolder.add(builtProps.microVisible);
  microDetailGroup.add(dynamicMicroHolder);

  const signGroup = buildStreetSigns(propData.signs);
  microDetailGroup.add(signGroup);
  if (builtProps.lampsAndCables) group.add(builtProps.lampsAndCables);

  group.add(detailGroup);
  group.add(microDetailGroup);
  ctx.scene.add(group);

  const cell = 64;
  const coll = new Map<string, CollisionBox[]>();
  for (let i = 0; i < bldgResult.footprints.length; i++) {
    const fp = bldgResult.footprints[i];
    if (fp.nonSolid) continue;
    addCollRingToGrid(coll, fp, tileKey, cell);
  }
  for (let i = 0; i < parqueColonResult.collPolys.length; i++) {
    addCollRingToGrid(coll, parqueColonResult.collPolys[i], tileKey, cell);
  }

  let rMinX = Infinity, rMaxX = -Infinity, rMinZ = Infinity, rMaxZ = -Infinity;
  for (let i = 0; i < roadResult.allRoadSegs.length; i++) {
    const s = roadResult.allRoadSegs[i];
    if (s.minX < rMinX) rMinX = s.minX;
    if (s.maxX > rMaxX) rMaxX = s.maxX;
    if (s.minZ < rMinZ) rMinZ = s.minZ;
    if (s.maxZ > rMaxZ) rMaxZ = s.maxZ;
  }
  let fMinX = Infinity, fMaxX = -Infinity, fMinZ = Infinity, fMaxZ = -Infinity;
  for (let i = 0; i < bldgResult.footprints.length; i++) {
    const fp = bldgResult.footprints[i];
    if (fp.x0 < fMinX) fMinX = fp.x0;
    if (fp.x1 > fMaxX) fMaxX = fp.x1;
    if (fp.z0 < fMinZ) fMinZ = fp.z0;
    if (fp.z1 > fMaxZ) fMaxZ = fp.z1;
  }

  return {
    tile, group, detailGroup, microDetailGroup, coll, ox, oz, pois,
    footprints: bldgResult.footprints,
    fpBounds: { minX: fMinX, maxX: fMaxX, minZ: fMinZ, maxZ: fMaxZ },
    roadSegs: roadResult.allRoadSegs,
    roadBounds: { minX: rMinX, maxX: rMaxX, minZ: rMinZ, maxZ: rMaxZ },
    trafficLights: propData.trafficLights,
    seatingSpots: propData.seatingSpots,
    propData,
    propMeshes: builtProps.propMeshes,
    signGroup, dynamicPropHolder, dynamicDetailHolder, dynamicMicroHolder,
    walkSurfaces,
    usesGLBProps: propLib.loaded,
  };
}

export function applyTileLODVisibility(
  rec: TileRecord, px: number, pz: number, tx: number, tz: number, ts: number, lodDetailR: number, isHighAerial: boolean
): void {
  const distTiles = Math.max(Math.abs(rec.tile.tx - tx), Math.abs(rec.tile.tz - tz));
  const distSq = (rec.ox + ts * 0.5 - px) ** 2 + (rec.oz + ts * 0.5 - pz) ** 2;
  if (isHighAerial) {
    if (rec.microDetailGroup) rec.microDetailGroup.visible = false;
    if (rec.detailGroup) rec.detailGroup.visible = distSq <= (ts * 0.6) ** 2;
  } else {
    if (rec.detailGroup) rec.detailGroup.visible = distTiles <= lodDetailR;
    if (rec.microDetailGroup) rec.microDetailGroup.visible = distSq <= (ts * 0.95) ** 2;
  }
}

export function addTileToGlobalColl(
  globalColl: Map<string, CollisionBox[]>, spatialIndex: SpatialCollisionIndex, tileKey: string, rec: TileRecord
): void {
  spatialIndex.addTileFootprints(tileKey, rec.footprints);
  for (const [kk, arr] of rec.coll) {
    let gArr = globalColl.get(kk);
    if (!gArr) { gArr = []; globalColl.set(kk, gArr); }
    for (let i = 0; i < arr.length; i++) gArr.push(arr[i]);
  }
}

export function removeTileFromGlobalColl(
  globalColl: Map<string, CollisionBox[]>, spatialIndex: SpatialCollisionIndex, tileKey: string, rec: TileRecord
): void {
  spatialIndex.removeTile(tileKey);
  for (const kk of rec.coll.keys()) {
    const gArr = globalColl.get(kk);
    if (!gArr) continue;
    let write = 0;
    for (let i = 0; i < gArr.length; i++) if (gArr[i].tileKey !== tileKey) gArr[write++] = gArr[i];
    gArr.length = write;
    if (write === 0) globalColl.delete(kk);
  }
}

const DEBUG_PROP_KEYS = [
  "royalPalms", "coconutPalms", "streetTrees", "tropicalTrees", "colonialOaks", "colonialLamps",
  "poles", "bollards", "trashBins", "hydrants", "parkedMotos", "streetBarriers", "utilityBoxes",
  "busStops", "marketStalls", "cafeTerraces", "cafeUmbrellas", "historicRailings", "plazaBenches",
  "manholes", "drains", "signs", "trafficLights",
];

export function getWorldDebugStats(
  tiles: Map<string, TileRecord>, landmarks: any, suppressedBuildingIds: Set<number>
) {
  let propBatches = 0, totalProps = 0;
  for (const rec of tiles.values()) {
    if (!rec.propData) continue;
    for (const k of DEBUG_PROP_KEYS) {
      if (rec.propData[k]?.length) { propBatches++; totalProps += rec.propData[k].length; }
    }
  }
  return {
    tilesLoaded: tiles.size,
    landmarksLoaded: landmarks ? landmarks.getLoadedCount() : 0,
    heroBuildingsSuppressed: HERO_BUILDING_OVERRIDES.size + suppressedBuildingIds.size,
    propBatches,
    totalProps,
  };
}
