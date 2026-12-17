export { WorldManager } from "./worldManager.ts";
export { ROAD_STYLE, buildRoads } from "./roadGeometry.ts";
export { LU_COLOR, buildLanduse } from "./landuseMesh.ts";
export { buildPortAprons } from "./portAprons.ts";
export { buildTileTerrain, getTerrainMaterial } from "./terrainMesh.ts";
export { foliageWindUniforms, updateFoliageUniforms } from "./foliageShader.ts";
export { buildBuildings } from "./buildingBuilder.ts";
export { buildStepsAndTerraces } from "./egmStepsWalls.ts";
export { buildParqueColonMonumentAndPlanters } from "./parqueColon.ts";
export { parseTilePOIs } from "./poiParser.ts";
export { collectStreetAndRoofProps } from "./propCollector.ts";
export { buildPropsMeshes } from "./streetPropsMesh.ts";
export { buildStreetSigns } from "./streetSigns.ts";
export { disposeGroup } from "./tileDispose.ts";
export { PropAssetLibrary, propLib, propGeo, getPropGeo } from "./propAssets.ts";
export { parseTileBinary, type ParsedTile } from "./tileBinaryParser.ts";
export { decodeTileInWorker } from "./tileWorkerClient.ts";
export {
  SpatialCollisionIndex,
  addCollRingToGrid,
  makeRectCollPoly,
  resolveGridCircleCollision,
} from "./spatialIndex.ts";
export {
  extractCleanRing,
  pointInRing,
  distSqPointToSeg,
  isInsideLandmarkExclusion,
  isPointInOzamaOrBridgeWorld,
  triangulateRingXZ,
} from "./polygonUtils.ts";
