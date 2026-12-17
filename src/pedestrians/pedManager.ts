import * as THREE from "three";
import { loadGLBTemplates } from "./pedAssetLoader.ts";
import { getSharedAssets } from "./pedCatalog.ts";
import {
  SHADOW_POOL_CAP,
  type ActivePedSnapshot,
  type BusStopSpot,
  type GlbTemplate,
  type KioskEntry,
  type PedDebugStats,
  type PedManagerState,
  type Pedestrian,
  type PlazaSpot,
  type SidewalkSegment,
  type StorefrontSpot,
} from "./pedConstants.ts";
import { reactToPlayerVehicle } from "./pedCrossingAndAvoidance.ts";
import { spawnEjectedDriver, type EjectedDriverParams } from "./pedEjection.ts";
import { updatePedestrianManager } from "./pedStateUpdate.ts";

export class PedestrianManager implements PedManagerState {
  scene: THREE.Scene;
  world: any;
  traffic: any = null;
  densityFactor = 1.0;
  root: THREE.Group;
  kioskRoot: THREE.Group;
  _shadowDummy = new THREE.Object3D();
  _shadowMesh: THREE.InstancedMesh;
  sidewalks: SidewalkSegment[] = [];
  nodes = new Map<string, number[]>();
  busStops: BusStopSpot[] = [];
  storefronts: StorefrontSpot[] = [];
  plazas: PlazaSpot[] = [];
  _tileSig = "";
  _rebuildTimer = 0;
  _kioskTimer = 0;
  _specialTimer = 0;
  _frameCounter = 0;
  _nextSeed = 1001;
  peds: Pedestrian[] = [];
  activeCount = 0;
  _activePedSnapshot: ActivePedSnapshot[] = [];
  kiosks = new Map<string, KioskEntry>();
  _glbTemplates: GlbTemplate[] = [];
  _glbUsedCount = 0;
  _glbCycleIdx = 0;

  constructor(scene: THREE.Scene, world: any) {
    this.scene = scene;
    this.world = world;
    this.root = new THREE.Group();
    this.root.name = "PedestrianManager";
    scene.add(this.root);

    this.kioskRoot = new THREE.Group();
    this.kioskRoot.name = "StreetLifeKiosks";
    scene.add(this.kioskRoot);

    const A = getSharedAssets();
    this._shadowMesh = new THREE.InstancedMesh(A.geo.shadow, A.shadowMat, SHADOW_POOL_CAP);
    this._shadowMesh.name = "PedestrianShadows";
    this._shadowMesh.frustumCulled = false;
    this._shadowMesh.castShadow = false;
    this._shadowMesh.receiveShadow = false;
    this._shadowMesh.count = 0;
    this.root.add(this._shadowMesh);

    loadGLBTemplates(this);
  }

  setTraffic(traffic: any): void {
    this.traffic = traffic || null;
  }

  setDensity(factor: number): void {
    const f = Number(factor);
    if (!isFinite(f)) return;
    this.densityFactor = Math.max(0, Math.min(2.5, f));
  }

  getCount(): number {
    return this.activeCount;
  }

  getFleeingCount(): number {
    let count = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.active && (p.state === "stumble" || p.state === "flee")) count++;
    }
    return count;
  }

  spawnEjectedDriver(params: EjectedDriverParams): { id: number; x: number; z: number } {
    return spawnEjectedDriver(this, params);
  }

  reactToPlayerVehicle(
    pedId: number,
    carX: number,
    carZ: number,
    carFwdX: number,
    carFwdZ: number,
    carSpeed: number
  ): boolean {
    return reactToPlayerVehicle(this, pedId, carX, carZ, carFwdX, carFwdZ, carSpeed);
  }

  reportIncident({
    type,
    x,
    z,
    severity = 1.0,
  }: { type?: string; x?: number; z?: number; severity?: number } = {}): {
    alerted: boolean;
    count: number;
  } {
    if (typeof x !== "number" || typeof z !== "number" || !Number.isFinite(x) || !Number.isFinite(z)) {
      return { alerted: false, count: 0 };
    }
    let count = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (!ped.active) continue;
      if (ped.role !== "politur" && ped.role !== "policia_nacional") continue;
      if (Math.hypot(ped.x - x, ped.z - z) <= 145) {
        ped.alertTarget = { x, z, type: type || "incident", severity, timer: 12.0 };
        count++;
      }
    }
    return { alerted: count > 0, count };
  }

  getActivePeds(): ActivePedSnapshot[] {
    const out = this._activePedSnapshot;
    out.length = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (!p.active) continue;
      const isOnRoad =
        p.state === "crossing" || p.state === "flee" || p.state === "stumble" || p.state === "dodge";
      out.push({
        id: p.id, x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, radius: 0.38,
        state: p.state, role: p.role, isOnRoad,
      });
    }
    return out;
  }

  getDebugStats(): PedDebugStats {
    let total = 0;
    let ametCount = 0;
    let politurCount = 0;
    let seatedCount = 0;
    let conversationCount = 0;
    let busWaitCount = 0;
    let shopPauseCount = 0;
    let glbPedCount = 0;
    let meshSum = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (!p.active) continue;
      total++;
      if (p.visual && p.visual.isGLB) glbPedCount++;
      if (p.role === "amet") ametCount++;
      else if (p.role === "politur" || p.role === "policia_nacional") politurCount++;
      else if (p.state === "seated" || p.role === "seated") seatedCount++;
      else if (p.state === "conversation") conversationCount++;
      else if (p.state === "bus_wait") busWaitCount++;
      else if (p.state === "shop_pause") shopPauseCount++;
      meshSum += p.visual && p.visual.meshCount ? p.visual.meshCount : 6;
    }
    return {
      total, ametCount, politurCount, seatedCount, conversationCount,
      busWaitCount, shopPauseCount, glbPedCount,
      avgMeshesPerPed: total > 0 ? +(meshSum / total).toFixed(2) : 0,
    };
  }

  update(
    dt: number,
    px: number,
    pz: number,
    envState: any = null,
    vehicles: any[] | null = null,
    viewOpts: any = null
  ): void {
    updatePedestrianManager(this, dt, px, pz, envState, vehicles, viewOpts);
  }
}
