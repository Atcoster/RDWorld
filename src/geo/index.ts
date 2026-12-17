export * from "./types.ts";
export * from "./projection.ts";
export { NEIGHBORHOODS, getNeighborhoodAt, getNeighborhoodById } from "./neighborhoodLookup.ts";
export { LANDMARKS, getLandmarkById } from "./landmarks.ts";
export { COASTLINE_POINTS, RIO_OZAMA_POINTS, getCoastlineZAtX } from "./coastline.ts";
export {
  OZAMA_WEST_BANK,
  OZAMA_EAST_BANK,
  OZAMA_CHANNEL_POLYGON,
  OZAMA_POLYGON_BOUNDS,
} from "./ozamaChannel.ts";
export { BRIDGE_EXCLUSIONS } from "./bridgeExclusions.ts";
export {
  WATERFRONT_STRUCTURES,
  CHANNEL_BUOYS,
  MOORED_VESSELS,
} from "./waterfrontStructures.ts";
export { MARITIME_ROUTES } from "./maritimeRoutes.ts";
export {
  isPointInPolygon,
  distanceToPolygonEdge,
  isPointInOBB,
  isPointInsideBridgeOrPier,
  isPointInNavigableWater,
} from "./waterfrontQueries.ts";
export {
  SUPPRESSED_BUILDING_IDS,
  WATERFRONT_PROMENADE_SPEC,
  HERO_LANDMARK_SPECS,
  HERO_BUILDING_OVERRIDES,
  PARQUE_COLON_SPEC,
} from "./zonaColonialSpecs.ts";
export {
  isPointInZonaColonial,
  ROAD_WIDTH_OVERRIDES,
  resolveRoadOverride,
} from "./zonaColonialOverrides.ts";
export { GeoData } from "./geodata.ts";
