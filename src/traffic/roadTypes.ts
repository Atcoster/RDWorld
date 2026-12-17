import type * as THREE from "three";

export interface RoadNode {
  id: number;
  x: number;
  z: number;
  outEdges: RoadEdge[];
  inEdges: RoadEdge[];
  physicalRoads: Set<number>;
  hasSignal: boolean;
  phaseOffset: number;
  radius: number;
}

export interface RoadEdge {
  id: number;
  roadId: number;
  name: string;
  cls: number;
  oneway: boolean;
  lanes: number;
  width: number;
  isColonial: boolean;
  noHeavy: boolean;
  isReverse: boolean;
  pts: Float32Array;
  cum: Float32Array;
  len: number;
  midX: number;
  midZ: number;
  fromNode: RoadNode;
  toNode: RoadNode;
  startDirX: number;
  startDirZ: number;
  endDirX: number;
  endDirZ: number;
  approachGroup: 0 | 1;
  twin: RoadEdge | null;
}

export interface SampleOut {
  x: number;
  z: number;
  fx: number;
  fz: number;
  yaw: number;
}

export interface ProjOut {
  s: number;
  lat: number;
  yaw: number;
  d2: number;
}

export interface NearestEdgePose {
  edge: RoadEdge;
  s: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  width: number;
  dist: number;
}

export interface TrafficLightMast {
  x: number;
  z: number;
  poleX?: number;
  poleY?: number;
  poleZ?: number;
  armYaw?: number;
  approachGroup?: number;
  dirX?: number;
  dirZ?: number;
}

export interface WorldLike {
  tiles?: Map<string, any>;
  loaded?: number;
  geo?: { str: (idx: number) => string };
  collide?: (x: number, z: number, radius: number) => [number, number];
  getTrafficLightsNear?: (x: number, z: number, radius: number) => TrafficLightMast[];
  getNearestRoadPoint?: (x: number, z: number, maxDist: number) => {
    x: number; z: number; dirX?: number; dirZ?: number; width?: number;
  } | null;
}

export interface EnvStateLike {
  timeHours?: number;
  isNight?: boolean;
  weather?: string;
}

export interface DrivenVehicleRigBase {
  root: THREE.Group;
  chassisPivot: THREE.Group;
  frontWheelPivots: THREE.Object3D[];
  wheelSpinMeshes: THREE.Object3D[];
  headlightMats: THREE.Material[];
  taillightMats: THREE.Material[];
}
