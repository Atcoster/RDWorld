import type * as THREE from "three";
import type { DrivenVehicleRigBase, RoadEdge } from "./roadTypes.ts";

export type {
  EnvStateLike,
  NearestEdgePose,
  ProjOut,
  RoadEdge,
  RoadNode,
  SampleOut,
  TrafficLightMast,
  WorldLike,
} from "./roadTypes.ts";

export type VehicleType =
  | "sedan"
  | "suv"
  | "pickup"
  | "taxi"
  | "guagua"
  | "bus"
  | "truck"
  | "motoconcho"
  | "police";

export interface VehicleSpec {
  type: VehicleType;
  label: string;
  glb: string;
  length: number;
  width: number;
  height: number;
  radius: number;
  halfWidth: number;
  wheelRadius: number;
  wheelbase: number;
  aiSpeed: number;
  aiAccel: number;
  aiDecel: number;
  weight: number;
  maxRoadCls: number;
  minRoadWidth: number;
  livery: boolean;
  liveryPalette?: number[];
  headlightPos: [number, number, number][];
  taillightPos: [number, number, number][];
}

export interface SeatOffset {
  x: number;
  y: number;
  z: number;
  pose?: "car" | "van" | "moto";
  passenger?: { x: number; y: number; z: number };
}

export interface DriverAppearance {
  skinHex: number;
  topHex: number;
  bottomHex: number;
  hairHex: number;
  helmetHex: number;
  hasVest: boolean;
  vestHex: number;
  hasHelmet: boolean;
}

export interface ProceduralVehicleBuffers {
  bodyGeo: THREE.BufferGeometry | null;
  trimGeo: THREE.BufferGeometry | null;
}

export interface InstancedAssetPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  paintable: boolean;
}

export interface VehicleAssetEntry {
  type: VehicleType;
  loading: boolean;
  loaded: boolean;
  failed: boolean;
  glbRoot: THREE.Object3D | null;
  instancedParts: InstancedAssetPart[] | null;
  procedural: ProceduralVehicleBuffers;
}

export interface DrivenVehicleRig extends DrivenVehicleRigBase {
  spec: VehicleSpec;
  colorHex: number;
}

export interface CarTransition {
  nextEdge: RoadEdge;
  nextS: number;
  nextLaneIdx: number;
  nextOffset: number;
  turnDir: number;
  p0x: number;
  p0z: number;
  p1x: number;
  p1z: number;
  p2x: number;
  p2z: number;
  p3x: number;
  p3z: number;
  length: number;
  progress: number;
}

export interface TrafficCar {
  id: number;
  type: VehicleType;
  spec: VehicleSpec;
  edge: RoadEdge;
  s: number;
  laneIdx: number;
  laneOffset: number;
  avoidOffset: number;
  targetAvoid: number;
  weavePhase: number;
  speed: number;
  targetSpeed: number;
  speedJitter: number;
  braking: boolean;
  wx: number;
  wy?: number;
  wz: number;
  yaw: number;
  colorHex: number;
  driverSeed: number;
  hasPassenger: boolean;
  passengerSeed: number;
  carjackLocked: boolean;
  driverEjected?: boolean;
  transition: CarTransition | null;
  stuckTimer: number;
  blockedByPlayerTime: number;
  honkedForBlock: boolean;
  squeezeTried: boolean;
  alertTimer: number;
  alertTargetX: number;
  alertTargetZ: number;
  alertType: string;
  _prevWx?: number;
  _prevWz?: number;
  _prevYaw?: number;
  _prevS?: number;
  _prevProg?: number;
  _recycleOverlap?: boolean;
}

export interface ParkedVehicle {
  id: number;
  type: VehicleType;
  spec: VehicleSpec;
  wx: number;
  wy?: number;
  wz: number;
  yaw: number;
  colorHex: number;
  userLeft: boolean;
  carjackLocked?: boolean;
}

export interface PlayerVehicleState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  radius: number;
  halfWidth?: number;
}

export interface TrafficPedestrian {
  id: number;
  x: number;
  z: number;
  isOnRoad?: boolean;
  role?: string;
}

export interface OccupantCounters {
  carCount: number;
  carArmCount: number;
  motoCount: number;
  motoArmCount: number;
  motoLegCount: number;
}
