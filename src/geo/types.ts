export * from "./zonaTypes.ts";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface BBox2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type Point2D = readonly [number, number];

export type NeighborhoodStyle = "colonial" | "urban_dr" | "gazcue" | "modern" | "industrial";

export interface RawNeighborhood {
  id: string;
  name: string;
  style: NeighborhoodStyle;
  center: LatLon;
  radius: number;
  polygon: readonly Point2D[];
  density: number;
  trafficFactor: number;
  pedFactor: number;
  minFloors: number;
  maxFloors: number;
  description: string;
  provenance: string;
}

export interface Neighborhood extends RawNeighborhood {
  worldCenter: Readonly<WorldPoint>;
  worldPolygon: readonly Point2D[];
  _bbox: BBox2D;
}

export type LandmarkCategory =
  | "district"
  | "historic"
  | "plaza"
  | "monument"
  | "civic"
  | "park"
  | "stadium"
  | "commercial";

export interface Dimensions3D {
  width: number;
  depth: number;
  height: number;
}

export interface RawLandmark {
  id: string;
  name: string;
  category: LandmarkCategory;
  neighborhoodId: string;
  lat: number;
  lon: number;
  dimensions: Dimensions3D;
  rotationY: number;
  exclusionRadius: number;
  spawnOffset: WorldPoint;
  spawnFacing: number;
  modelPath: string | null;
  description: string;
  provenance: string;
}

export interface Landmark extends RawLandmark {
  x: number;
  z: number;
  world: Readonly<WorldPoint>;
  spawnWorld: Readonly<WorldPoint>;
  tile: Readonly<{ tx: number; tz: number }>;
  dimensions: Readonly<Dimensions3D>;
  spawnOffset: Readonly<WorldPoint>;
}

export interface CoastlinePoint {
  lat: number;
  lon: number;
  x: number;
  z: number;
  name: string;
}

export interface RioOzamaPoint extends CoastlinePoint {
  width: number;
}

export interface BridgeExclusionSpec {
  id: string;
  name: string;
  cx: number;
  cz: number;
  yaw: number;
  halfLen: number;
  halfWid: number;
  clearanceY: number;
  seawallPad?: number;
}

export interface BridgeExclusion extends BridgeExclusionSpec {
  seawallPad: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WaterfrontStructure {
  id: string;
  name: string;
  site: string;
  kind: string;
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  exclusionHalfL: number;
  exclusionHalfW: number;
  seawallCutout: boolean;
  pierTiles: number;
  bollards: number;
  cranes: number;
  canopies: number;
}

export interface ChannelBuoy {
  id: string;
  x: number;
  z: number;
  color: "green" | "red";
  beaconPeriod: number;
}

export interface MooredVessel {
  id: string;
  type: string;
  x: number;
  z: number;
  yaw: number;
  halfBeam: number;
}

export interface MaritimeRoute {
  id: string;
  vesselType: string;
  speed: number;
  halfBeam: number;
  loop: boolean;
  waypoints: readonly Point2D[];
}

export interface BridgeOrPierQueryOptions {
  bridges?: boolean;
  piers?: boolean;
  seawallMode?: boolean;
}
