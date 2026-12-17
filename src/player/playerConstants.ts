import * as THREE from "three";

export const CHAR_URLS: readonly string[] = [
  "./assets/characters/player_dr.glb",
  "./assets/casual_male.glb",
  "./assets/characters/ped_casual_2.glb",
];

export const MAX_CLICK_DIST = 220;
export const ARRIVAL_DIST = 0.75;
export const DRAG_THRESHOLD_PX = 6;
export const DOUBLE_CLICK_MS = 380;
export const DOUBLE_CLICK_PX = 28;
export const STUCK_TIMEOUT_S = 1.2;
export const BASE_WALK_FOV = 62;

export interface CamPreset {
  name: string;
  dist: number;
  pitch: number;
  shoulder: number;
}

export const CAM_PRESETS: readonly CamPreset[] = [
  { name: "Normal", dist: 7.4, pitch: 0.36, shoulder: 0.32 },
  { name: "Cerca", dist: 4.6, pitch: 0.28, shoulder: 0.45 },
  { name: "Amplia", dist: 12.0, pitch: 0.48, shoulder: 0.0 },
];

export const MOVE_KEY_CODES = new Set<string>([
  "KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

export interface RoadPointInfo {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  width: number;
  dist: number;
}

export interface PlayerWorld {
  collide?: (x: number, z: number, radius: number) => [number, number];
  isPointOnRoad?: (x: number, z: number, margin?: number) => boolean;
  sampleWalkSurfaceY?: (x: number, z: number, baseY: number) => number;
  getNearestRoadPoint?: (x: number, z: number, maxDist?: number) => RoadPointInfo | null;
  getSeatingSpotsNear?: (x: number, z: number, radius?: number) => Array<{ x: number; z: number }>;
}

export interface ProcRig {
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
}

export interface BoneRestPose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface MoveTarget {
  x: number;
  z: number;
  run: boolean;
}

export interface WaypointPos {
  x: number;
  z: number;
}

export interface MoveMarkerVisual {
  group: THREE.Group;
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  dot: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  dotMat: THREE.MeshBasicMaterial;
}

export interface WaypointBeaconVisual {
  group: THREE.Group;
  beam: THREE.Mesh;
  ring: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
}

export interface PlayerState {
  scene: THREE.Scene;
  world: PlayerWorld | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  dist: number;
  _targetYaw: number;
  _targetPitch: number;
  _targetDist: number;
  _camDist: number;
  _camPos: THREE.Vector3;
  _camLook: THREE.Vector3;
  _camInitialized: boolean;
  _currentFov: number;
  _camPresetIndex: number;
  _manualCamTimer: number;
  _sprintToggle: boolean;
  _coyoteTimer: number;
  _jumpBufferTimer: number;
  _leanRoll: number;
  _prevMeshYaw: number;
  radius: number;
  height: number;
  onGround: boolean;
  vy: number;
  keys: Record<string, boolean>;
  speedWalk: number;
  speedRun: number;
  walkSpeedLevel: 1 | 2 | 3 | 4;
  firstPerson: boolean;
  pathAssist: boolean;
  _saved3pPitch: number;
  _fpEyePos: THREE.Vector3;
  _fpLookPos: THREE.Vector3;
  facing: number;
  moving: number;
  inVehicle: boolean;
  topDownMode: boolean;
  seated: boolean;
  seatedType: string | null;
  _bones: Map<string, THREE.Bone> | null;
  _boneRest: Map<string, BoneRestPose>;
  _waypoint: WaypointPos | null;
  _waypointTime: number;
  _camera: THREE.Camera | null;
  _raycaster: THREE.Raycaster;
  _groundPlane: THREE.Plane;
  _rayNdc: THREE.Vector2;
  _rayHit: THREE.Vector3;
  _moveTarget: MoveTarget | null;
  _moveBestDist: number;
  _moveStuckTime: number;
  _markerTime: number;
  _mouseForward: boolean;
  _lastLeftClickMs: number;
  _lastLeftClickX: number;
  _lastLeftClickY: number;
  mesh: THREE.Group;
  meshYaw: number;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  _currentAction: THREE.AnimationAction | null;
  _animState: string;
  charRoot: THREE.Object3D | null;
  _procRig: ProcRig | null;
  _walkPhase: number;
  _idleTime: number;
  blob: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  _moveMarker: MoveMarkerVisual;
  _waypointBeacon: WaypointBeaconVisual;
  clearMoveTarget: () => void;
  setMoveTarget: (x: number, z: number, run?: boolean) => MoveTarget | null;
  setSeatedState: (seated: boolean, rigType?: string | null) => void;
  teleport: (x: number, z: number, facing?: number) => void;
  onRightClickContext?: ((x: number, z: number, clientX: number, clientY: number) => void) | null;
}

export function wrapAngle(a: number): number {
  let d = (a + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    (el as HTMLElement).isContentEditable
  );
}

export function hitsBuilding(
  world: PlayerWorld | null,
  x: number,
  z: number,
  radius: number
): boolean {
  if (!world || typeof world.collide !== "function") return false;
  const [rx, rz] = world.collide(x, z, radius);
  const dx = rx - x;
  const dz = rz - z;
  return dx * dx + dz * dz > 0.0016;
}
