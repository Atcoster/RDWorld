import type * as THREE from "three";
import type {
  DrivenVehicleRig,
  EnvStateLike,
  PlayerVehicleState,
  VehicleSpec,
  VehicleType,
  WorldLike,
} from "../traffic/index.ts";

export interface DriveProfile {
  topSpeedKmh: number;
  reverseKmh: number;
  accel: number;
  brake: number;
  drag: number;
  rollDrag: number;
  steerMax: number;
  steerSpeed: number;
  steerReturn: number;
  grip: number;
  driftGrip: number;
  pitchScale: number;
  rollScale: number;
  leanMoto: boolean;
  hornFreqs: [number, number];
}

export interface CamModeConfig {
  mode: "chase" | "far" | "hood" | "cockpit";
  label: string;
}

export interface ActiveVehicleState {
  type: VehicleType;
  spec: VehicleSpec;
  profile: DriveProfile;
  rig: DrivenVehicleRig;
  colorHex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vForward: number;
  vLat: number;
  steerAngle: number;
  wheelSpin: number;
  pitch: number;
  roll: number;
  gear: string;
  rpm: number;
  braking: boolean;
  drifting: boolean;
  headlightsOn: boolean;
}

export interface CarjackState {
  active: boolean;
  phase: "approach" | "pull_driver" | "board";
  targetId: number;
  type: VehicleType;
  label: string;
  colorHex: number;
  driverSeed: number;
  hasPassenger: boolean;
  passengerSeed: number;
  startX: number;
  startZ: number;
  doorX: number;
  doorZ: number;
  doorSide: number;
  elapsed: number;
  duration: number;
  ejected: boolean;
}

export interface VehicleInteractable {
  id: number;
  type: VehicleType;
  label: string;
  isParked: boolean;
  hasDriver: boolean;
  dist: number;
  x: number;
  z: number;
}

export interface VehicleToggleResult {
  entered: boolean;
  exited: boolean;
  carjacking?: boolean;
  vehicleType: VehicleType | null;
  message: string;
}

export interface VehicleSpawnResult {
  spawned: boolean;
  entered: boolean;
  vehicleType: VehicleType;
  x: number;
  z: number;
  message: string;
}

export interface ActiveVehicleSummary {
  type: VehicleType;
  label: string;
  speedKmh: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  gear: string;
  headlightsOn: boolean;
  rpm: number;
  steering: number;
  drifting: boolean;
  boosting: boolean;
  cameraMode: CamModeConfig["mode"];
}

export interface IncidentEvent {
  type: "carjack" | "crash" | "ped_hit" | string;
  x: number;
  z: number;
  severity: number;
}

export interface PlayerLike {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facing: number;
  meshYaw: number;
  yaw?: number;
  dist?: number;
  radius?: number;
  moving: number;
  inVehicle: boolean;
  keys?: Record<string, boolean>;
  mesh?: THREE.Object3D | null;
  blob?: THREE.Object3D | null;
  mixer?: { update: (dt: number) => void } | null;
  _procRig?: {
    legL: THREE.Object3D;
    legR: THREE.Object3D;
    armL: THREE.Object3D;
    armR: THREE.Object3D;
    torso: THREE.Object3D;
  } | null;
  _setAnim?: (name: string) => void;
  setSeatedState?: (seated: boolean, pose: string | null) => void;
  clearMoveTarget?: () => void;
  syncCameraFromVehicle?: (pos: THREE.Vector3 | null, look: THREE.Vector3 | null, yaw: number) => void;
}

export interface PedestriansLike {
  getActivePeds?: () => { id: number; x: number; z: number; radius?: number }[];
  reactToPlayerVehicle?: (id: number, ax: number, az: number, fx: number, fz: number, speed: number) => boolean;
  spawnEjectedDriver?: (opts: {
    x: number;
    z: number;
    yaw: number;
    fleeFromX: number;
    fleeFromZ: number;
    driverSeed: number;
    vehicleType: VehicleType;
  }) => void;
}

export interface TrafficLike {
  cars?: { id: number; type: VehicleType; wx: number; wz: number; yaw: number; spec?: VehicleSpec; carjackLocked?: boolean; driverEjected?: boolean }[];
  parked?: { id: number; type: VehicleType; wx: number; wz: number; yaw: number; spec?: VehicleSpec; carjackLocked?: boolean }[];
  claimVehicle: (id: number) => any;
  releaseVehicle?: (info: { type: VehicleType; x: number; z: number; yaw: number; colorHex: number }) => void;
  freezeVehicleForJacking?: (id: number) => any;
  abortJacking?: (id: number) => boolean;
  setPlayerVehicle?: (state: PlayerVehicleState | null) => void;
  getNearestRoadSpawn?: (x: number, z: number, maxDist?: number) => { x: number; z: number; yaw: number } | null;
}

export type { EnvStateLike, WorldLike };
