import * as THREE from "three";
import { getSurfaceY } from "../terrain/index.ts";
import { setGlbAnim } from "./playerAnimation.ts";
import { cyclePlayerCameraPreset, setPlayerFirstPerson, syncPlayerCameraFromVehicle, updatePlayerCamera } from "./playerCamera.ts";
import { BASE_WALK_FOV, type BoneRestPose, type MoveMarkerVisual, type MoveTarget, type PlayerState, type PlayerWorld, type ProcRig, type WaypointBeaconVisual, type WaypointPos } from "./playerConstants.ts";
import { bindPlayerInput } from "./playerInput.ts";
import { createContactShadowBlob, createMoveMarker, createWaypointBeacon } from "./playerMarkers.ts";
import { loadPlayerCharacter } from "./playerModel.ts";
import { stepPlayerMovement } from "./playerMovement.ts";
import { setPlayerMoveTarget, teleportPlayer } from "./playerNavigation.ts";
import { clampSpeedLevel, resolveWalkSpeed } from "./playerPathAssist.ts";
import { applySeatedState } from "./playerSeating.ts";

export class Player implements PlayerState {
  scene: THREE.Scene;
  world: PlayerWorld | null;
  pos = new THREE.Vector3(0, 0, 0);
  vel = new THREE.Vector3(0, 0, 0);
  yaw = 0;
  pitch = 0.36;
  dist = 7.4;
  _targetYaw = 0;
  _targetPitch = 0.36;
  _targetDist = 7.4;
  _camDist = 7.4;
  _camPos = new THREE.Vector3();
  _camLook = new THREE.Vector3();
  _camInitialized = false;
  _currentFov = BASE_WALK_FOV;
  _camPresetIndex = 0;
  _manualCamTimer = 0;
  _sprintToggle = false;
  _coyoteTimer = 0;
  _jumpBufferTimer = 0;
  _leanRoll = 0;
  _prevMeshYaw = Math.PI;
  radius = 0.45;
  height = 1.75;
  onGround = true;
  vy = 0;
  keys: Record<string, boolean> = {};
  speedWalk = 4.6;
  speedRun = 7.8;
  walkSpeedLevel: 1 | 2 | 3 | 4 = 2;
  firstPerson = false;
  pathAssist = false;
  _saved3pPitch = 0.36;
  _fpEyePos = new THREE.Vector3();
  _fpLookPos = new THREE.Vector3();
  facing = 0;
  moving = 0;
  inVehicle = false;
  topDownMode = false;
  seated = false;
  seatedType: string | null = null;
  _bones: Map<string, THREE.Bone> | null = null;
  _boneRest = new Map<string, BoneRestPose>();
  _waypoint: WaypointPos | null = null;
  _waypointTime = 0;
  _camera: THREE.Camera | null = null;
  _raycaster = new THREE.Raycaster();
  _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  _rayNdc = new THREE.Vector2();
  _rayHit = new THREE.Vector3();
  _moveTarget: MoveTarget | null = null;
  _moveBestDist = Infinity;
  _moveStuckTime = 0;
  _markerTime = 0;
  _mouseForward = false;
  _lastLeftClickMs = 0;
  _lastLeftClickX = 0;
  _lastLeftClickY = 0;
  mesh: THREE.Group;
  meshYaw = Math.PI;
  mixer: THREE.AnimationMixer | null = null;
  actions: Record<string, THREE.AnimationAction> = {};
  _currentAction: THREE.AnimationAction | null = null;
  _animState = "";
  charRoot: THREE.Object3D | null = null;
  _procRig: ProcRig | null = null;
  _walkPhase = 0;
  _idleTime = 0;
  onRightClickContext: ((x: number, z: number, clientX: number, clientY: number) => void) | null = null;
  blob: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  _moveMarker: MoveMarkerVisual;
  _waypointBeacon: WaypointBeaconVisual;

  constructor(scene: THREE.Scene, world: PlayerWorld | null = null) {
    this.scene = scene;
    this.world = world;
    this.mesh = new THREE.Group();
    scene.add(this.mesh);
    loadPlayerCharacter(this);
    this.blob = createContactShadowBlob();
    scene.add(this.blob);
    this._moveMarker = createMoveMarker();
    scene.add(this._moveMarker.group);
    this._waypointBeacon = createWaypointBeacon();
    scene.add(this._waypointBeacon.group);
    bindPlayerInput(this);
  }

  setWaypoint(x: number, z: number): WaypointPos | null {
    if (!isFinite(x) || !isFinite(z)) return null;
    this._waypoint = { x, z };
    this._waypointTime = 0;
    this._waypointBeacon.group.position.set(x, getSurfaceY(x, z), z);
    this._waypointBeacon.group.visible = true;
    return { x, z };
  }

  clearWaypoint(): void {
    this._waypoint = null;
    this._waypointBeacon.group.visible = false;
  }

  getWaypoint(): WaypointPos | null {
    return this._waypoint ? { x: this._waypoint.x, z: this._waypoint.z } : null;
  }

  cycleCameraPreset(): string { return cyclePlayerCameraPreset(this); }
  setFirstPerson(enabled: boolean): boolean { return setPlayerFirstPerson(this, enabled); }
  toggleFirstPerson(): boolean { return setPlayerFirstPerson(this, !this.firstPerson); }
  setWalkSpeedLevel(level: number): 1 | 2 | 3 | 4 {
    const next = clampSpeedLevel(level);
    this.walkSpeedLevel = next;
    this.speedWalk = resolveWalkSpeed(next, false).speed;
    this.speedRun = resolveWalkSpeed(next, true).speed;
    return next;
  }
  setPathAssist(enabled: boolean): boolean { this.pathAssist = Boolean(enabled); return this.pathAssist; }
  syncCameraFromVehicle(camPos?: THREE.Vector3 | null, camLook?: THREE.Vector3 | null, yaw?: number): void {
    syncPlayerCameraFromVehicle(this, camPos, camLook, yaw);
  }
  setCamera(cam: THREE.Camera | null): void { this._camera = cam || null; }
  setTopDownMode(enabled: boolean): void {
    this.topDownMode = Boolean(enabled);
    if (this.topDownMode) this._mouseForward = false;
  }
  setMoveTarget(x: number, z: number, run = false): MoveTarget | null { return setPlayerMoveTarget(this, x, z, run); }

  clearMoveTarget(): void {
    this._moveTarget = null;
    this._moveBestDist = Infinity;
    this._moveStuckTime = 0;
    this._moveMarker.group.visible = false;
  }

  getMoveTarget(): MoveTarget | null {
    return this._moveTarget ? { ...this._moveTarget } : null;
  }

  _setAnim(state: string): void {
    setGlbAnim(this, state);
  }

  setSeatedState(seated: boolean, rigType: string | null = "car"): void {
    applySeatedState(this, seated, rigType);
  }

  setInVehicle(flag: boolean): void {
    if (!flag && this.seated) {
      this.setSeatedState(false, null);
      return;
    }
    this.inVehicle = Boolean(flag);
    this.mesh.visible = !this.inVehicle && !this.firstPerson;
    this.blob.visible = !this.inVehicle && !this.firstPerson;
    if (this.inVehicle) {
      this._sprintToggle = false;
      this.clearMoveTarget();
      this._mouseForward = false;
      this.vel.set(0, 0, 0);
      this.vy = 0;
      this.onGround = true;
      this.moving = 0;
    }
  }

  teleport(x: number, z: number, facing = Math.PI): void {
    teleportPlayer(this, x, z, facing);
  }

  update(dt: number): void {
    stepPlayerMovement(this, dt);
  }

  cameraPlacement(cam: THREE.PerspectiveCamera, dt = 0.016): void {
    updatePlayerCamera(this, cam, dt);
  }
}
