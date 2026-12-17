import * as THREE from "three";
import type { ParsedTile } from "./tileBinaryParser.ts";
export { PARQUE_COLON_LM, EXCLUDING_LANDMARKS, hash01, mulberry } from "./worldMath.ts";

export type StrLookupFn = (idx: number) => string;

export interface Ring2D {
  pts: number[];
  n: number;
  area: number;
  cx: number;
  cz: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  nonSolid?: boolean;
  isHero?: boolean;
}

export interface GeomBuf {
  pos: number[];
  col: number[] | null;
  uv: number[] | null;
}

export interface RoadSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ux: number;
  uz: number;
  hw: number;
  effectiveWidth: number;
  isCobble: boolean;
  sidewalkW: number;
  cls: number;
  name: string;
  roadId: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ActiveRoadSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ux: number;
  uz: number;
  w: number;
  cls: number;
  isOneWay: boolean;
  roadOff: number;
  len: number;
}

export interface IntersectionEntry {
  x: number;
  z: number;
  count: number;
  minCls: number;
  dirX: number;
  dirZ: number;
  dirs: Array<{ dirX: number; dirZ: number; cls: number; hw: number }>;
}

export interface CollisionBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  pts: number[];
  n: number;
  tileKey: string;
  _stamp: number;
}

export interface ParsedPoiItem {
  id: number;
  x: number;
  z: number;
  name: string;
  category: string;
  type: string;
}

export interface OsmCoordNode {
  id: number;
  x: number;
  z: number;
}

export interface PropItem {
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  scale?: number;
  variant?: number;
  isBlue?: boolean;
  chainId?: number;
  _pruned?: boolean;
}

export interface StreetSignItem {
  x: number;
  y: number;
  z: number;
  yaw: number;
  name: string;
  isAvenue: boolean;
}

export interface TrafficLightItem {
  id: number;
  x: number;
  z: number;
  poleX: number;
  poleY: number;
  poleZ: number;
  dirX: number;
  dirZ: number;
  armYaw: number;
  roadCls: number;
  approachGroup: number;
}

export interface SeatingSpot {
  x: number;
  z: number;
  y: number;
  yaw: number;
  kind: string;
}

export interface RoofProps {
  tinacos: PropItem[];
  acs: PropItem[];
  bulkheads: PropItem[];
  antennas: PropItem[];
}

export interface PropData {
  royalPalms: PropItem[];
  coconutPalms: PropItem[];
  streetTrees: PropItem[];
  tropicalTrees: PropItem[];
  colonialOaks: PropItem[];
  shrubs: PropItem[];
  poles: PropItem[];
  colonialLamps: PropItem[];
  bollards: PropItem[];
  cafeTerraces: PropItem[];
  cafeUmbrellas: PropItem[];
  historicRailings: PropItem[];
  plazaBenches: PropItem[];
  seatingSpots: SeatingSpot[];
  manholes: PropItem[];
  drains: PropItem[];
  signs: StreetSignItem[];
  trashBins: PropItem[];
  hydrants: PropItem[];
  parkedMotos: PropItem[];
  streetBarriers: PropItem[];
  utilityBoxes: PropItem[];
  busStops: PropItem[];
  marketStalls: PropItem[];
  trafficLights: TrafficLightItem[];
  roofProps: RoofProps;
  [key: string]: any;
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TileRecord {
  tile: ParsedTile;
  group: THREE.Group;
  detailGroup: THREE.Group;
  microDetailGroup: THREE.Group;
  coll: Map<string, CollisionBox[]>;
  ox: number;
  oz: number;
  pois: ParsedPoiItem[];
  footprints: Ring2D[];
  fpBounds: Bounds2D;
  roadSegs: RoadSeg[];
  roadBounds: Bounds2D;
  trafficLights: TrafficLightItem[];
  seatingSpots: SeatingSpot[];
  propData: PropData;
  propMeshes: Map<string, THREE.InstancedMesh[]>;
  signGroup: THREE.Group;
  dynamicPropHolder: THREE.Group;
  dynamicDetailHolder: THREE.Group;
  dynamicMicroHolder: THREE.Group;
  walkSurfaces: THREE.Object3D[];
  usesGLBProps: boolean;
}
