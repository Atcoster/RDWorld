import * as THREE from "three";
import { OccupantSystem } from "./occupantSystem.ts";
import { MAX_PARKED_CARS } from "./parkedTraffic.ts";
import { getTrafficDebugStats, reportPoliceIncident, type IncidentInput, type IncidentReportResult, type TrafficDebugStats } from "./policeAndAmet.ts";
import { RoadGraph, type SignalState } from "./roadGraph.ts";
import { getSignalStateAt } from "./signalSystem.ts";
import {
  abortVehicleJacking,
  claimTrafficVehicle,
  freezeVehicleForJacking,
  getVehicleSnapshots,
  releaseVehicleToParked,
  type ClaimedVehicleResult,
  type JackingFreezeResult,
  type ReleaseVehicleInput,
  type VehicleSnapshot,
} from "./trafficInteraction.ts";
import { TrafficRenderer } from "./trafficRenderer.ts";
import { pushPlayerOutOfVehicles } from "./trafficSeparation.ts";
import { getNearestRoadSpawnPoint } from "./trafficSpawner.ts";
import { MAX_MOVING_CARS, rebuildTrafficGraph, runTrafficUpdateStep, type TrafficUpdateState } from "./trafficUpdate.ts";
import type {
  EnvStateLike,
  ParkedVehicle,
  PlayerVehicleState,
  TrafficCar,
  TrafficPedestrian,
  VehicleType,
  WorldLike,
} from "./types.ts";
import { VehicleTypePool } from "./vehiclePool.ts";
import { VEHICLE_TYPES } from "./vehicleSpecs.ts";

export class Traffic {
  scene: THREE.Scene;
  world: WorldLike | null | undefined;
  group: THREE.Group;
  graph: RoadGraph;
  pools: Map<VehicleType, VehicleTypePool>;
  private occupants: OccupantSystem;
  private renderer: TrafficRenderer;
  get _dummy(): THREE.Object3D { return this.renderer.dummy; }
  private _nextId = 1;
  private _px = 0;
  private _pz = 0;
  private state: TrafficUpdateState;

  constructor(scene: THREE.Scene, world: WorldLike | null | undefined) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "SantoDomingoTraffic";
    scene.add(this.group);

    this.graph = new RoadGraph();
    this.state = {
      world,
      graph: this.graph,
      cars: [],
      parked: [],
      densityFactor: 1.0,
      simTime: 0,
      tRebuild: -10000,
      lastTileSig: "",
      lastRebuildX: 1e9,
      lastRebuildZ: 1e9,
      playerVehicle: null,
      hornCallback: null,
      lastHornTime: -100,
      edgeBuckets: new Map(),
      transitionCars: [],
      carGrid: new Map(),
      activeCarKeys: [],
      pedGrid: new Map(),
      activePedKeys: [],
      parkedGrid: new Map(),
      activeParkedKeys: [],
      parkedDirty: true,
      sample: { x: 0, z: 0, fx: 0, fz: 1, yaw: 0 },
      sample2: { x: 0, z: 0, fx: 0, fz: 1, yaw: 0 },
      proj: { s: 0, lat: 0, yaw: 0, d2: 0 },
      allocId: () => this._nextId++,
      tileSignature: () => this._tileSignature(),
    };

    this.pools = new Map();
    const capacities: Record<VehicleType, number> = {
      sedan: 110, suv: 85, pickup: 55, taxi: 55,
      guagua: 30, bus: 18, truck: 24, motoconcho: 75, police: 12,
    };
    for (const type of VEHICLE_TYPES) {
      this.pools.set(type, new VehicleTypePool(type, capacities[type] || 30, this.group));
    }

    this.occupants = new OccupantSystem(this.group);
    this.renderer = new TrafficRenderer(this.group, Math.max(520, (MAX_MOVING_CARS + MAX_PARKED_CARS) * 2));
  }

  get cars(): TrafficCar[] {
    return this.state.cars;
  }

  set cars(val: TrafficCar[]) {
    this.state.cars = val;
  }

  get parked(): ParkedVehicle[] {
    return this.state.parked;
  }

  set parked(val: ParkedVehicle[]) {
    this.state.parked = val;
  }

  setDensity(factor: number): void {
    this.state.densityFactor = Math.max(0, Math.min(2.5, Number(factor) || 0));
  }

  setPlayerVehicle(vehState: PlayerVehicleState | null): void {
    this.state.playerVehicle = vehState || null;
  }

  setHornCallback(fn: ((x: number, z: number, intensity: number) => void) | null): void {
    this.state.hornCallback = typeof fn === "function" ? fn : null;
  }

  getSignalStateAt(x: number, z: number, approachGroup = 0): SignalState {
    return getSignalStateAt(this.graph, this.state.simTime, x, z, approachGroup);
  }

  reportIncident(opts: IncidentInput = {}): IncidentReportResult {
    return reportPoliceIncident(this.state.cars, opts);
  }

  getCount(): number {
    return this.state.cars.length + this.state.parked.length;
  }

  getVehicles(): VehicleSnapshot[] {
    return getVehicleSnapshots(this.state.cars, this.state.parked);
  }

  freezeVehicleForJacking(id: number): JackingFreezeResult | null {
    return freezeVehicleForJacking(this.state.cars, this.state.parked, id);
  }

  abortJacking(id: number): boolean {
    return abortVehicleJacking(this.state.cars, this.state.parked, this.graph, id);
  }

  claimVehicle(id: number): ClaimedVehicleResult | null {
    return claimTrafficVehicle(this.state.cars, this.state.parked, id, () => {
      this.state.parkedDirty = true;
    });
  }

  getDebugStats(): TrafficDebugStats {
    return getTrafficDebugStats(
      this.state.cars,
      this.state.parked,
      this.occupants.lastCarDriverCount,
      this.occupants.lastMotoRiderCount
    );
  }

  releaseVehicle(info: ReleaseVehicleInput): void {
    if (releaseVehicleToParked(this.state.parked, info, () => this._nextId++)) {
      this.state.parkedDirty = true;
    }
  }

  getNearestRoadSpawn(x: number, z: number, maxDist = 140): { x: number; z: number; yaw: number } {
    return getNearestRoadSpawnPoint(this.world, this.graph, x, z, maxDist);
  }

  _tileSignature(): string {
    if (!this.world || !this.world.tiles) return "";
    return this.world.tiles.size + ":" + (this.world.loaded || 0);
  }

  _rebuildGraph(px: number, pz: number): void {
    rebuildTrafficGraph(this.state, px, pz);
  }

  update(
    dt: number,
    px: number,
    pz: number,
    envState?: EnvStateLike | null,
    pedList: TrafficPedestrian[] | null = null
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    this.state.simTime += safeDt;
    this._px = px;
    this._pz = pz;

    const ok = runTrafficUpdateStep(this.state, safeDt, px, pz, envState, pedList);
    if (!ok) {
      this.renderer.renderEmpty(this.pools, this.occupants);
      return;
    }

    this.renderer.renderAll(
      this.pools,
      this.occupants,
      this.state.cars,
      this.state.parked,
      this.world,
      this.graph,
      this.state.simTime,
      px,
      pz,
      envState
    );
  }

  pushOutOf(x: number, z: number, r: number): [number, number] {
    return pushPlayerOutOfVehicles(this.state.cars, this.state.parked, x, z, r);
  }
}
