import type * as THREE from "three";

export interface CuratedSeatingSpot {
  x: number;
  z: number;
  y: number;
  yaw: number;
  kind: string;
}

export interface ProceduralRig {
  torso: THREE.Mesh;
  head: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
}

export interface PedVisual {
  root: THREE.Group;
  rig: ProceduralRig | null;
  isGLB: boolean;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction> | null;
  currentAction?: THREE.AnimationAction | null;
  meshCount: number;
}

export interface SidewalkSegment {
  id: number;
  cls: number;
  halfW: number;
  side: number;
  offset: number;
  y: number;
  pts: Float32Array;
  cum: Float32Array;
  len: number;
  midX: number;
  midZ: number;
  hasOpposite: boolean;
  oppositeIdx: number;
  startNode: string;
  endNode: string;
  weight: number;
  isNarrow: boolean;
}

export interface SidewalkSample {
  x: number;
  z: number;
  cx: number;
  cz: number;
  fx: number;
  fz: number;
  nx: number;
  nz: number;
  y: number;
}

export interface BusStopSpot {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  y: number;
}

export interface StorefrontSpot {
  x: number;
  z: number;
  faceX: number;
  faceZ: number;
  y: number;
}

export interface PlazaSpot {
  x: number;
  z: number;
  r: number;
}

export interface GlbTemplate {
  url: string;
  order: number;
  roleTag: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  normScale: number;
  yOffset: number;
}

export interface Pedestrian {
  id: number;
  active: boolean;
  isVendorRig: boolean;
  isEjectedRig: boolean;
  isSpecialRig: boolean;
  visual: PedVisual;
  role: string;
  state: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  swIdx: number;
  s: number;
  dir: number;
  latBias: number;
  phase: number;
  stateTimer: number;
  fleeFromX?: number;
  fleeFromZ?: number;
  fleeDuration?: number;
  crossStartX: number;
  crossStartZ: number;
  crossEndX: number;
  crossEndZ: number;
  crossT: number;
  crossTargetSw: number;
  crossTargetS: number;
  partnerId: number;
  headYaw: number;
  waitFacing: number;
  stuckTime: number;
  tlRef: { x: number; z: number; approachGroup: number } | null;
  signalState: string;
  alertTarget: { x: number; z: number; type: string; severity: number; timer: number } | null;
}

export interface KioskEntry {
  key: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  kind: string;
  group: THREE.Group;
  vendorPed: Pedestrian | null;
}

export interface ActivePedSnapshot {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  radius: number;
  state: string;
  role: string;
  isOnRoad: boolean;
}

export interface PedDebugStats {
  total: number;
  ametCount: number;
  politurCount: number;
  seatedCount: number;
  conversationCount: number;
  busWaitCount: number;
  shopPauseCount: number;
  glbPedCount: number;
  avgMeshesPerPed: number;
}

export interface PedManagerState {
  scene: THREE.Scene;
  world: any;
  traffic: any;
  densityFactor: number;
  root: THREE.Group;
  kioskRoot: THREE.Group;
  _shadowDummy: THREE.Object3D;
  _shadowMesh: THREE.InstancedMesh;
  sidewalks: SidewalkSegment[];
  nodes: Map<string, number[]>;
  busStops: BusStopSpot[];
  storefronts: StorefrontSpot[];
  plazas: PlazaSpot[];
  _tileSig: string;
  _rebuildTimer: number;
  _kioskTimer: number;
  _specialTimer: number;
  _frameCounter: number;
  _nextSeed: number;
  peds: Pedestrian[];
  activeCount: number;
  _activePedSnapshot: ActivePedSnapshot[];
  kiosks: Map<string, KioskEntry>;
  _glbTemplates: GlbTemplate[];
  _glbUsedCount: number;
  _glbCycleIdx: number;
}
