import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createGltfLoader } from "../world/gltfLoaderFactory.ts";
import { getLandmarkById } from "../geo/index.ts";
import { getLandSurfaceY } from "../terrain/index.ts";
import {
  ALL_LANDMARKS,
  EXTRA_LANDMARK_BY_ID,
  FALLBACK_DELAY_MS,
  STREAM_RADIUS,
  UNLOAD_RADIUS,
  type AssetCacheItem,
  type LandmarkCollider,
  type LandmarkEntry,
  type LandmarkSpec,
  type LoadedLandmarkInfo,
} from "./catalog.ts";
import {
  attachLandmarkPlinth,
  disposeTransientGroup,
  mountLoadedGltfInGroup,
  normalizeAndAlignGltfRoot,
} from "./helpers.ts";
import { buildProceduralLandmark } from "./proceduralLandmarks.ts";
import {
  buildLandmarkColliders,
  collideLandmarks,
  refineColliderFromBox,
} from "./colliders.ts";

export class LandmarkManager {
  scene: THREE.Scene;
  world: unknown;
  loader: GLTFLoader;
  entries: Map<string, LandmarkEntry>;
  assetCache: Map<string, AssetCacheItem>;
  colliders: LandmarkCollider[];
  _collById: Map<string, LandmarkCollider>;
  _lastPx: number;
  _lastPz: number;
  _nightFactor: number;

  constructor(scene: THREE.Scene, world?: unknown) {
    this.scene = scene;
    this.world = world;
    this.loader = createGltfLoader();
    this.entries = new Map();
    this.assetCache = new Map();
    this._lastPx = 1e9;
    this._lastPz = 1e9;
    this._nightFactor = 0;

    const { colliders, collById } = buildLandmarkColliders();
    this.colliders = colliders;
    this._collById = collById;
  }

  update(px: number, pz: number, force = false): void {
    if (!force && Math.hypot(px - this._lastPx, pz - this._lastPz) < 20) return;
    this._lastPx = px;
    this._lastPz = pz;

    for (let i = 0; i < ALL_LANDMARKS.length; i++) {
      const lm = ALL_LANDMARKS[i];
      if (!lm.modelPath) continue;

      const dist = Math.hypot(lm.x - px, lm.z - pz);
      let entry = this.entries.get(lm.id);

      if (dist <= STREAM_RADIUS) {
        if (!entry) {
          entry = { lm, state: "idle", group: null, isGLB: false, fallbackTimer: null };
          this.entries.set(lm.id, entry);
        }
        if (entry.state === "idle" || entry.state === "unloaded") {
          this._mountLandmark(entry);
        }
      } else if (dist > UNLOAD_RADIUS && entry && entry.group) {
        this._unmountLandmark(entry);
      }
    }
  }

  _mountLandmark(entry: LandmarkEntry): void {
    const lm = entry.lm;
    const modelPath = lm.modelPath!;
    const group = new THREE.Group();
    group.name = `landmark_${lm.id}`;
    const baseY = getLandSurfaceY(lm.x, lm.z);
    group.position.set(lm.x, baseY, lm.z);
    group.rotation.y = lm.rotationY || 0;
    if (lm.scale) {
      group.scale.set(lm.scale[0] || 1, lm.scale[1] || 1, lm.scale[2] || 1);
    }
    attachLandmarkPlinth(group, lm);
    this.scene.add(group);
    entry.group = group;

    const cached = this.assetCache.get(modelPath);
    if (cached) {
      group.add(cached.scene.clone(true));
      entry.state = "loaded";
      entry.isGLB = true;
      this._refineColliderFromBox(lm.id, cached.localBox);
      return;
    }

    entry.state = "loading";
    entry.fallbackTimer = setTimeout(() => {
      if (entry.state === "loading" && entry.group) {
        entry.group.add(buildProceduralLandmark(lm));
      }
    }, FALLBACK_DELAY_MS);

    this.loader.load(
      modelPath,
      (gltf) => {
        this._clearFallbackTimer(entry);
        const root = gltf.scene;
        const box = normalizeAndAlignGltfRoot(root);
        this.assetCache.set(modelPath, { scene: root, localBox: box.clone() });
        this._refineColliderFromBox(lm.id, box);

        if (entry.group && entry.state !== "unloaded") {
          mountLoadedGltfInGroup(entry.group, root);
          entry.state = "loaded";
          entry.isGLB = true;
        }
      },
      undefined,
      () => {
        this._clearFallbackTimer(entry);
        if (entry.group && entry.state !== "unloaded") {
          if (entry.group.children.length === 0) {
            entry.group.add(buildProceduralLandmark(lm));
          }
          entry.state = "fallback";
          entry.isGLB = false;
        }
      }
    );
  }

  _clearFallbackTimer(entry: LandmarkEntry): void {
    if (entry.fallbackTimer) {
      clearTimeout(entry.fallbackTimer);
      entry.fallbackTimer = null;
    }
  }

  _unmountLandmark(entry: LandmarkEntry): void {
    this._clearFallbackTimer(entry);
    if (entry.group) {
      this.scene.remove(entry.group);
      if (!entry.isGLB) disposeTransientGroup(entry.group);
      entry.group = null;
    }
    entry.state = "unloaded";
    entry.isGLB = false;
  }

  _refineColliderFromBox(id: string, box: THREE.Box3): void {
    refineColliderFromBox(this._collById, id, box);
  }

  collide(x: number, z: number, r: number): [number, number] {
    return collideLandmarks(this.colliders, x, z, r);
  }

  setNightMode(factor01: number | boolean): void {
    this._nightFactor = typeof factor01 === "boolean"
      ? (factor01 ? 1 : 0)
      : Math.max(0, Math.min(1, Number(factor01) || 0));
  }

  getLoadedCount(): number {
    let n = 0;
    for (const e of this.entries.values()) {
      if (e.state === "loaded" || e.state === "fallback") n++;
    }
    return n;
  }

  getLoadedLandmarks(): LoadedLandmarkInfo[] {
    const out: LoadedLandmarkInfo[] = [];
    for (const e of this.entries.values()) {
      if (e.group) {
        out.push({
          id: e.lm.id,
          name: e.lm.name,
          state: e.state,
          isGLB: e.isGLB,
          x: e.lm.x,
          z: e.lm.z,
        });
      }
    }
    return out;
  }

  getLandmark(id: string): LandmarkSpec | null {
    return (getLandmarkById(id) as LandmarkSpec | null) || EXTRA_LANDMARK_BY_ID.get(id) || null;
  }
}
