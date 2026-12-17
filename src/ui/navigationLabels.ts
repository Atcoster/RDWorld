import * as THREE from "three";
import {
  MAX_LABELS,
  MIN_GAP_X,
  MIN_GAP_Y,
  POI_MAX_DIST,
  buildNavCandidates,
  computeLabelVisuals,
  readHudSafeZones,
  rectsOverlapAny,
  type NavPoolSlot,
  type NavSafeRect,
  type NavigationLabelsOptions,
} from "./navHelpers.ts";
import { applyNavSlot, createNavPool } from "./navPool.ts";

export class NavigationLabels {
  container: HTMLElement | null;
  world: any;
  landmarks: readonly any[];
  onSelectLandmark: ((lm: any) => void) | null;
  onSelectPOI: ((poi: any, dist: number) => void) | null;
  enabled: boolean;
  visibleCount: number;
  private _proj: THREE.Vector3;
  private _poiCache: any[];
  private _lastPoiFetch: number;
  private _hudSafeRects: NavSafeRect[];
  private _lastSafeRectRead: number;
  private _mapOpen: boolean;
  private _reducedMotion: boolean;
  private _pool: NavPoolSlot[];

  constructor(containerEl: HTMLElement | null, world: any, options: NavigationLabelsOptions = {}) {
    this.container = containerEl;
    this.world = world;
    this.landmarks = Array.isArray(options.landmarks) ? options.landmarks : [];
    this.onSelectLandmark = options.onSelectLandmark || null;
    this.onSelectPOI = options.onSelectPOI || null;

    this.enabled = true;
    this.visibleCount = 0;
    this._proj = new THREE.Vector3();
    this._poiCache = [];
    this._lastPoiFetch = 0;
    this._hudSafeRects = [];
    this._lastSafeRectRead = -1000;
    this._mapOpen = false;
    this._reducedMotion = Boolean(
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    this._pool = createNavPool(this.container, this.onSelectLandmark, this.onSelectPOI);
  }

  private _refreshHudSafeRects(now: number): void {
    if (now - this._lastSafeRectRead < 220) return;
    this._lastSafeRectRead = now;
    const zones = readHudSafeZones();
    this._mapOpen = zones.mapOpen;
    this._hudSafeRects = zones.rects;
  }

  setLandmarks(landmarks: readonly any[]): void {
    this.landmarks = Array.isArray(landmarks) ? landmarks : [];
  }

  setEnabled(flag: boolean): void {
    this.enabled = Boolean(flag);
    if (!this.enabled) this._hideAll();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  getVisibleCount(): number {
    return this.visibleCount;
  }

  private _hideAll(): void {
    this.visibleCount = 0;
    for (const slot of this._pool) {
      slot.el.classList.add("hidden");
      slot.el._item = null;
    }
  }

  update(camera: THREE.Camera | null, px: number, pz: number, now: number): void {
    if (!this.enabled || !this.container || !camera) {
      if (this.visibleCount > 0) this._hideAll();
      return;
    }
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (W < 200 || H < 200) return;

    this._refreshHudSafeRects(now);
    if (this._mapOpen) {
      if (this.visibleCount > 0) this._hideAll();
      return;
    }

    if (now - this._lastPoiFetch > 450 && this.world && typeof this.world.getNearbyPOIs === "function") {
      this._lastPoiFetch = now;
      try {
        this._poiCache = this.world.getNearbyPOIs(px, pz, POI_MAX_DIST, 28) || [];
      } catch {
        this._poiCache = [];
      }
    }

    const candidates = buildNavCandidates(this.landmarks, this._poiCache, px, pz);
    const placed: NavSafeRect[] = [];
    let used = 0;
    let landmarkUsed = 0;
    let poiUsed = 0;

    for (let i = 0; i < candidates.length && used < MAX_LABELS; i++) {
      const item = candidates[i];
      if (item.kind === "landmark" && landmarkUsed >= 6) continue;
      if (item.kind === "poi" && poiUsed >= 4) continue;

      this._proj.set(item.x, item.y, item.z).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;

      const sx = (this._proj.x * 0.5 + 0.5) * W;
      const sy = (-this._proj.y * 0.5 + 0.5) * H;
      const estW = Math.min(248, 86 + item.name.length * 7.2);
      const x0 = sx - estW * 0.5;
      const x1 = sx + estW * 0.5;
      const y0 = sy - 32;
      const y1 = sy;

      if (x0 < 14 || x1 > W - 14 || y0 < 14 || y1 > H - 14) continue;
      if (rectsOverlapAny(x0, x1, y0, y1, this._hudSafeRects)) continue;
      if (rectsOverlapAny(x0, x1, y0, y1, placed, MIN_GAP_X, MIN_GAP_Y)) continue;
      placed.push({ x0, x1, y0, y1 });

      const { alpha, scale } = computeLabelVisuals(item, this._reducedMotion);
      const slot = this._pool[used++];
      if (item.kind === "landmark") landmarkUsed++;
      else poiUsed++;
      applyNavSlot(slot, item, sx, sy, alpha, scale);
    }

    this.visibleCount = used;
    for (let i = used; i < this._pool.length; i++) {
      const slot = this._pool[i];
      if (!slot.el.classList.contains("hidden")) {
        slot.el.classList.add("hidden");
        slot.el._item = null;
      }
    }
  }
}
