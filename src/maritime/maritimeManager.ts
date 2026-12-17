import * as THREE from "three";
import * as DefaultGeoWaterfront from "../geo/index.ts";
import { buildWaterfrontStructures } from "./dockBuilders.ts";
import { buildChannelBuoys, buildMooredVessels, buildMovingVessels } from "./fleetBuilders.ts";
import { buildWakeTexture, loadMaritimeTemplates } from "./meshUtils.ts";
import { buildNavLights, stepNavLights } from "./navLights.ts";
import type {
  BakedBuckets,
  BuoyEntry,
  GeoWaterfrontLike,
  MaritimeBuildContext,
  MaritimeDebugStats,
  MaritimeEnvState,
  MooredVesselEntry,
  MovingVesselEntry,
  NavLightEntry,
} from "./types.ts";
import { clamp } from "./vesselCatalog.ts";
import {
  checkAllInWater,
  computeChopFactor,
  computeNavAlpha,
  stepChannelBuoys,
  stepMooredVessels,
  stepMovingVessels,
} from "./vesselSim.ts";

export class MaritimeManager {
  scene: THREE.Scene;
  gw: GeoWaterfrontLike;
  group: THREE.Group;

  private _templates = new Map<string, BakedBuckets>();
  private _materials: THREE.Material[] = [];
  private _geometries: THREE.BufferGeometry[] = [];
  private _textures: THREE.Texture[] = [];

  private _matteMat: THREE.MeshStandardMaterial;
  private _glossMat: THREE.MeshStandardMaterial;
  private _wakeTex: THREE.CanvasTexture;
  private _wakeMat: THREE.MeshBasicMaterial;

  private _buoys: BuoyEntry[] = [];
  private _buoyInstanced: THREE.InstancedMesh[] = [];
  private _moored: MooredVesselEntry[] = [];
  private _moving: MovingVesselEntry[] = [];
  private _navLightInstanced: THREE.InstancedMesh | null = null;
  private _navLightEntries: NavLightEntry[] = [];
  private _navLightMat: THREE.MeshBasicMaterial | null = null;

  private _elapsed = 0;
  private _initialized = false;
  private _allInWater = true;

  constructor(
    scene: THREE.Scene,
    { geoWaterfront }: { geoWaterfront?: GeoWaterfrontLike } = {}
  ) {
    this.scene = scene;
    this.gw = geoWaterfront || (DefaultGeoWaterfront as unknown as GeoWaterfrontLike);

    this.group = new THREE.Group();
    this.group.name = "MaritimeManager";
    this.group.userData = { keep: true };
    if (this.scene) this.scene.add(this.group);

    this._matteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.14,
    });
    this._glossMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.68,
    });
    this._materials.push(this._matteMat, this._glossMat);

    this._wakeTex = buildWakeTexture();
    this._textures.push(this._wakeTex);
    this._wakeMat = new THREE.MeshBasicMaterial({
      map: this._wakeTex,
      color: 0xeefaff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this._materials.push(this._wakeMat);
  }

  async init(): Promise<void> {
    if (this._initialized) return;
    await loadMaritimeTemplates(this._templates, this._geometries);

    const ctx: MaritimeBuildContext = {
      group: this.group,
      gw: this.gw,
      templates: this._templates,
      matteMat: this._matteMat,
      glossMat: this._glossMat,
      wakeMat: this._wakeMat,
      geometries: this._geometries,
      materials: this._materials,
    };

    buildWaterfrontStructures(ctx);
    const buoyRes = buildChannelBuoys(ctx);
    this._buoys = buoyRes.buoys;
    this._buoyInstanced = buoyRes.buoyInstanced;
    this._moored = buildMooredVessels(ctx);
    this._moving = buildMovingVessels(ctx);
    const navRes = buildNavLights(ctx, this._moored, this._moving, this._buoys);
    this._navLightInstanced = navRes.instanced;
    this._navLightEntries = navRes.entries;
    this._navLightMat = navRes.mat;

    this._initialized = true;
    this.update(0, 1810, -825, { isNight: false, weather: "clear" });
  }

  update(dt: number, px = 0, pz = 0, envState: MaritimeEnvState | null = null): void {
    if (!this._initialized) return;
    const safeDt = clamp(Number(dt) || 0, 0, 0.1);
    this._elapsed += safeDt;

    const chop = computeChopFactor(envState);
    const navAlpha = computeNavAlpha(envState);

    if (safeDt > 0 && this._wakeTex) {
      this._wakeTex.offset.y = (this._wakeTex.offset.y - safeDt * 1.45) % 1;
    }

    stepMooredVessels(this._moored, this._elapsed, px, pz, chop);
    this._allInWater = stepMovingVessels(
      this._moving,
      this.gw,
      safeDt,
      this._elapsed,
      px,
      pz,
      chop
    );
    stepChannelBuoys(this._buoys, this._buoyInstanced, this._elapsed, chop);
    stepNavLights(
      this._navLightInstanced,
      this._navLightMat,
      this._navLightEntries,
      this._elapsed,
      navAlpha
    );
  }

  getDebugStats(): MaritimeDebugStats {
    const allInWater =
      this._initialized &&
      checkAllInWater(this.gw, this._moored, this._moving, this._buoys);
    return {
      mooredCount: this._moored.length,
      movingCount: this._moving.length,
      buoyCount: this._buoys.length,
      allInWater,
    };
  }

  dispose(): void {
    for (const g of this._geometries) {
      if (g && typeof g.dispose === "function") g.dispose();
    }
    for (const m of this._materials) {
      if (m && typeof m.dispose === "function") m.dispose();
    }
    for (const t of this._textures) {
      if (t && typeof t.dispose === "function") t.dispose();
    }
    this._geometries.length = 0;
    this._materials.length = 0;
    this._textures.length = 0;
    this._templates.clear();
    if (this.group && this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}
