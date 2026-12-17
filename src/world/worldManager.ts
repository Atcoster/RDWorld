import * as THREE from "three";
import { LandmarkManager } from "../landmarks/index.ts";
import { setNightEmissive } from "../textures/index.ts";
import { SUPPRESSED_BUILDING_IDS } from "../geo/index.ts";
import { propLib } from "./propAssets.ts";
import { loadRoadUnion, type RoadUnionData } from "./roadUnionLoader.ts";
import { resolveGridCircleCollision, SpatialCollisionIndex } from "./spatialIndex.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import { disposeGroup } from "./tileDispose.ts";
import { fetchEgmFeatures, fetchVerifiedOverlays } from "./worldMath.ts";
import { pruneAdjacentTilePropsAgainstNewTile, upgradeAllTilesWithGLBProps } from "./worldPropPruner.ts";
import {
  queryIsPointOnRoad, queryNearbyPOIs, queryNearestRoadPoint,
  queryNearestStreetInfo, querySeatingSpotsNear, queryTrafficLightsNear,
} from "./worldQueries.ts";
import { addTileToGlobalColl, applyTileLODVisibility, buildWorldTile, getWorldDebugStats, removeTileFromGlobalColl } from "./worldTileBuilder.ts";
import { queryWalkSurfaceY } from "./walkSurfaceQuery.ts";
import type { CollisionBox, TileRecord } from "./worldTypes.ts";

export class WorldManager {
  scene: THREE.Scene;
  geo: any;
  tiles = new Map<string, TileRecord>();
  empty = new Set<string>();
  queue: Array<[number, number]> = [];
  active = 0;
  maxConcurrent = 6;
  R = 3;
  unloadR = 5;
  lodDetailR = 1;
  microDetailR = 1;
  lastTX = 1e9;
  lastTZ = 1e9;
  _lastPx = 0;
  _lastPz = 0;
  _lastHighAerial = false;
  pending = 0;
  loaded = 0;
  onFirstTiles: (() => void) | null = null;
  ts = 400;
  _nightFactor = 0;
  overlays: any = null;
  egmFeatures: any = null;
  _urbanOverpassesBuilt = false;
  _suppressedBuildingIds = new Set<number>(SUPPRESSED_BUILDING_IDS);
  _overlaysPromise: Promise<any>;
  _egmFeaturesPromise: Promise<any>;
  globalColl = new Map<string, CollisionBox[]>();
  spatialIndex = new SpatialCollisionIndex();
  _collStampRef = { value: 0 };
  landmarks: LandmarkManager;
  extraWalkSurfaces: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene, geo: any) {
    this.scene = scene;
    this.geo = geo;
    this._overlaysPromise = this._loadVerifiedOverlays();
    this._egmFeaturesPromise = this._loadEgmFeatures();
    this.landmarks = new LandmarkManager(scene, this);
    propLib.ensureLoaded(() => this._upgradeAllTilesWithGLBProps());
  }

  addExtraWalkSurface(obj: THREE.Object3D | null | undefined): void { if (obj) this.extraWalkSurfaces.push(obj); }
  async _loadVerifiedOverlays(): Promise<any> {
    this.overlays = await fetchVerifiedOverlays(this._suppressedBuildingIds);
    return this.overlays;
  }

  async _loadEgmFeatures(): Promise<any> {
    const builtRef = { value: this._urbanOverpassesBuilt };
    this.egmFeatures = await fetchEgmFeatures(this.scene, builtRef, (g) => this.addExtraWalkSurface(g));
    this._urbanOverpassesBuilt = builtRef.value;
    return this.egmFeatures;
  }

  key(tx: number, tz: number): string {
    return tx + "," + tz;
  }

  _applyTileLODVisibility(rec: TileRecord, px: number, pz: number, tx: number, tz: number, isHighAerial: boolean): void {
    applyTileLODVisibility(rec, px, pz, tx, tz, this.ts, this.lodDetailR, isHighAerial);
  }

  update(px: number, pz: number, viewOpts: { satelliteMode?: boolean; camY?: number } | null = null): void {
    if (this.landmarks) this.landmarks.update(px, pz);
    const isHighAerial = Boolean(viewOpts?.satelliteMode || ((viewOpts?.camY ?? 0) > 140));
    this._lastPx = px;
    this._lastPz = pz;
    const tx = Math.floor(px / this.ts), tz = Math.floor(pz / this.ts);
    const tileChanged = tx !== this.lastTX || tz !== this.lastTZ;
    const aerialChanged = isHighAerial !== this._lastHighAerial;

    if (!tileChanged && !aerialChanged) {
      if (!isHighAerial && this.tiles.size) {
        for (const rec of this.tiles.values()) {
          if (rec.microDetailGroup) {
            const d2 = (rec.ox + this.ts * 0.5 - px) ** 2 + (rec.oz + this.ts * 0.5 - pz) ** 2;
            rec.microDetailGroup.visible = d2 <= (this.ts * 0.95) ** 2;
          }
        }
      }
      return;
    }

    this.lastTX = tx; this.lastTZ = tz; this._lastHighAerial = isHighAerial;
    if (tileChanged) {
      const want: Array<[number, number, number]> = [];
      for (let dz = -this.R; dz <= this.R; dz++) {
        for (let dx = -this.R; dx <= this.R; dx++) {
          const k = this.key(tx + dx, tz + dz);
          if (!this.tiles.has(k) && !this.empty.has(k)) want.push([dx * dx + dz * dz, tx + dx, tz + dz]);
        }
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, x, z] of want) this.queue.push([x, z]);
      this.pending = this.queue.length + this.active;
    }

    for (const [k, rec] of this.tiles) {
      if (Math.max(Math.abs(rec.tile.tx - tx), Math.abs(rec.tile.tz - tz)) > this.unloadR) {
        this._removeTileFromGlobalColl(k, rec);
        this.scene.remove(rec.group);
        disposeGroup(rec.group);
        this.tiles.delete(k);
      } else {
        this._applyTileLODVisibility(rec, px, pz, tx, tz, isHighAerial);
      }
    }
  }

  pump(): void {
    while (this.active < this.maxConcurrent && this.queue.length) {
      const [tx, tz] = this.queue.shift()!;
      const k = this.key(tx, tz);
      if (this.tiles.has(k) || this.empty.has(k)) continue;
      this.active++;
      Promise.all([
        this.geo.loadTile(tx, tz),
        loadRoadUnion(this.geo.baseUrl, tx, tz),
        this._overlaysPromise,
        this._egmFeaturesPromise,
      ])
        .then(([tile, roadUnion]) => {
          this.active--;
          if (!tile) this.empty.add(k);
          else {
            const rec = this.buildTile(tile, k, roadUnion);
            this.tiles.set(k, rec);
            this._addTileToGlobalColl(k, rec);
            if (this.lastTX < 1e8) this._applyTileLODVisibility(rec, this._lastPx, this._lastPz, this.lastTX, this.lastTZ, this._lastHighAerial);
            this.loaded++;
            if (this.loaded === 1 && this.onFirstTiles) this.onFirstTiles();
          }
          this.pending = this.queue.length + this.active;
        })
        .catch((err) => {
          console.error("[WorldManager] buildTile error", k, err);
          this.active--;
          this.empty.add(k);
          this.pending = this.queue.length + this.active;
        });
    }
  }

  buildTile(tile: ParsedTile, tileKey: string, roadUnion: RoadUnionData | null = null): TileRecord {
    const rec = buildWorldTile({
      scene: this.scene, geo: this.geo, overlays: this.overlays,
      egmFeatures: this.egmFeatures, suppressedBuildingIds: this._suppressedBuildingIds,
      isPointOnRoad: (wx, wz, margin) => this.isPointOnRoad(wx, wz, margin),
      isInsideGlobalBuilding: (wx, wz, pad) => this.isInsideGlobalBuilding(wx, wz, pad),
    }, tile, tileKey, roadUnion);
    this._pruneAdjacentTilePropsAgainstNewTile(tile.tx, tile.tz, rec);
    return rec;
  }

  _upgradeAllTilesWithGLBProps(): void { upgradeAllTilesWithGLBProps(this.tiles); }
  isInsideGlobalBuilding(wx: number, wz: number, pad = 1.4): boolean { return this.spatialIndex.isInsideBuilding(wx, wz, pad); }
  _pruneAdjacentTilePropsAgainstNewTile(_tx: number, _tz: number, newRec: TileRecord): void { pruneAdjacentTilePropsAgainstNewTile(this.tiles, this.ts, newRec); }
  getDebugStats() { return getWorldDebugStats(this.tiles, this.landmarks, this._suppressedBuildingIds); }
  _addTileToGlobalColl(tileKey: string, rec: TileRecord): void { addTileToGlobalColl(this.globalColl, this.spatialIndex, tileKey, rec); }
  _removeTileFromGlobalColl(tileKey: string, rec: TileRecord): void { removeTileFromGlobalColl(this.globalColl, this.spatialIndex, tileKey, rec); }
  collCells(cx: number, cz: number): CollisionBox[] | null { const arr = this.globalColl.get(cx + "," + cz); return arr && arr.length ? arr : null; }
  collide(x: number, z: number, r: number): [number, number] {
    [x, z] = resolveGridCircleCollision(this.globalColl, this._collStampRef, x, z, r);
    return this.landmarks ? this.landmarks.collide(x, z, r) : [x, z];
  }
  isPointOnRoad(x: number, z: number, margin = 0): boolean { return queryIsPointOnRoad(this.tiles, this.ts, x, z, margin); }
  sampleWalkSurfaceY(x: number, z: number, baseY: number): number { return queryWalkSurfaceY(this.tiles, this.ts, x, z, baseY, this.extraWalkSurfaces); }
  nearestStreetInfo(x: number, z: number, maxD = 80): any { return queryNearestStreetInfo(this.tiles, this.ts, this.geo, x, z, maxD); }
  nearestStreetName(x: number, z: number, maxD = 80): string | null { const info = this.nearestStreetInfo(x, z, maxD); return info ? info.name : null; }
  getLoadedTiles() { const out = []; for (const rec of this.tiles.values()) out.push({ tx: rec.tile.tx, tz: rec.tile.tz, ox: rec.ox, oz: rec.oz, tile: rec.tile }); return out; }
  getNearbyPOIs(x: number, z: number, radius = 165, limit = 25) { return queryNearbyPOIs(this.tiles, this.ts, x, z, radius, limit); }
  getTrafficLightsNear(x: number, z: number, radius = 250) { return queryTrafficLightsNear(this.tiles, this.ts, x, z, radius); }
  getSeatingSpotsNear(x: number, z: number, radius = 140) { return querySeatingSpotsNear(this.tiles, this.ts, x, z, radius); }
  getNearestRoadPoint(x: number, z: number, maxDist = 200) { return queryNearestRoadPoint(this.tiles, this.ts, this.geo, this.overlays, x, z, maxDist); }
  setNightMode(isNight: boolean | number): void {
    const f = typeof isNight === "boolean" ? (isNight ? 1.0 : 0.0) : Math.max(0, Math.min(1, Number(isNight) || 0));
    this._nightFactor = f;
    setNightEmissive(f);
    if (this.landmarks) this.landmarks.setNightMode(f);
  }
}
