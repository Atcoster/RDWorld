import type * as THREE from "three";

export type VesselType =
  | "cargo_ship"
  | "ferry_don_diego"
  | "tugboat"
  | "yacht_sport"
  | "sailboat"
  | "fishing_boat"
  | "speedboat"
  | "buoy";

export type PropType =
  | "dock_pier"
  | "cleat_bollard"
  | "port_crane"
  | "terminal_canopy";

export type AssetKey = VesselType | PropType;

export interface VesselSpec {
  length: number;
  beam: number;
  draftY: number;
  heaveAmp: number;
  rollAmp: number;
  pitchAmp: number;
  cullDist: number;
}

export interface BakedBuckets {
  matte: THREE.BufferGeometry | null;
  gloss: THREE.BufferGeometry | null;
}

export interface WaterfrontStructureSpec {
  id: string;
  name?: string;
  site?: string;
  kind?: string;
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  pierTiles?: number;
  bollards?: number;
  cranes?: number;
  canopies?: number;
  seawallCutout?: boolean;
}

export interface ChannelBuoySpec {
  id: string;
  x: number;
  z: number;
  color: string;
  beaconPeriod?: number;
}

export interface MooredVesselSpec {
  id: string;
  type: VesselType;
  x: number;
  z: number;
  yaw: number;
  halfBeam: number;
}

export interface MaritimeRouteSpec {
  id: string;
  vesselType: VesselType;
  speed: number;
  halfBeam: number;
  waypoints: ReadonlyArray<readonly [number, number]>;
}

export interface GeoWaterfrontLike {
  WATERFRONT_STRUCTURES?: ReadonlyArray<WaterfrontStructureSpec>;
  CHANNEL_BUOYS?: ReadonlyArray<ChannelBuoySpec>;
  MOORED_VESSELS?: ReadonlyArray<MooredVesselSpec>;
  MARITIME_ROUTES?: ReadonlyArray<MaritimeRouteSpec>;
  isPointInNavigableWater(x: number, z: number, margin?: number): boolean;
}

export interface MaritimeEnvState {
  isNight?: boolean;
  timeHours?: number;
  weather?: string;
}

export interface MaritimeDebugStats {
  mooredCount: number;
  movingCount: number;
  buoyCount: number;
  allInWater: boolean;
}

export interface VesselInstance {
  root: THREE.Group;
  hull: THREE.Group;
  wakeMesh: THREE.Mesh | null;
  spec: VesselSpec;
}

export interface MooredVesselEntry extends VesselInstance {
  id: string;
  type: VesselType;
  x: number;
  z: number;
  yaw: number;
  halfBeam: number;
  phase: number;
}

export interface MovingVesselEntry extends VesselInstance {
  id: string;
  type: VesselType;
  speed: number;
  halfBeam: number;
  waypoints: ReadonlyArray<readonly [number, number]>;
  wpIndex: number;
  x: number;
  z: number;
  yaw: number;
  phase: number;
}

export interface BuoyEntry extends ChannelBuoySpec {
  instanceIndex: number;
  phase: number;
}

export interface NavLightEntry {
  target: MooredVesselEntry | MovingVesselEntry | BuoyEntry;
  local: [number, number, number];
  color: number;
  isBuoy: boolean;
  scale: number;
}

export interface MaritimeBuildContext {
  group: THREE.Group;
  gw: GeoWaterfrontLike;
  templates: Map<string, BakedBuckets>;
  matteMat: THREE.MeshStandardMaterial;
  glossMat: THREE.MeshStandardMaterial;
  wakeMat: THREE.MeshBasicMaterial;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}
