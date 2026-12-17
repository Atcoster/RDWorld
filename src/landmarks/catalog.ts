import type * as THREE from "three";
import { LANDMARKS } from "../geo/index.ts";
import { HERO_LANDMARK_SPECS } from "../geo/index.ts";

export interface LandmarkDimensions {
  width: number;
  depth: number;
  height: number;
}

export interface LandmarkSpec {
  id: string;
  name: string;
  category?: string;
  neighborhoodId?: string;
  x: number;
  z: number;
  rotationY?: number;
  scale?: readonly number[] | number[];
  dimensions?: LandmarkDimensions;
  exclusionRadius?: number;
  modelPath?: string | null;
  osmId?: number;
  spawnOffset?: { x: number; z: number };
  spawnFacing?: number;
  description?: string;
  provenance?: string;
}

export interface ColliderPart {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type CustomColliderSpec =
  | { kind: "circle"; radius: number }
  | { kind?: undefined; parts: ColliderPart[] };

export interface CircleCollider {
  id: string;
  kind: "circle";
  x: number;
  z: number;
  radius: number;
  boundR: number;
}

export interface MultiPartObbCollider {
  id: string;
  kind?: undefined;
  x: number;
  z: number;
  cos: number;
  sin: number;
  cosInv: number;
  sinInv: number;
  parts: ColliderPart[];
  boundR: number;
}

export interface ObbCollider {
  id: string;
  kind?: undefined;
  parts?: undefined;
  x: number;
  z: number;
  cos: number;
  sin: number;
  cosInv: number;
  sinInv: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  boundR: number;
}

export type LandmarkCollider = CircleCollider | MultiPartObbCollider | ObbCollider;

export interface DefaultHalfExtents {
  hw: number;
  hd: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LoadedLandmarkInfo {
  id: string;
  name: string;
  state: string;
  isGLB: boolean;
  x: number;
  z: number;
}

export type LandmarkEntryState = "idle" | "loading" | "loaded" | "fallback" | "unloaded";

export interface LandmarkEntry {
  lm: LandmarkSpec;
  state: LandmarkEntryState;
  group: THREE.Group | null;
  isGLB: boolean;
  fallbackTimer: ReturnType<typeof setTimeout> | null;
}

export interface AssetCacheItem {
  scene: THREE.Group;
  localBox: THREE.Box3;
}

export const STREAM_RADIUS = 1650;
export const UNLOAD_RADIUS = 2100;
export const FALLBACK_DELAY_MS = 1200;

export const ALL_LANDMARKS: readonly LandmarkSpec[] = (() => {
  const seen = new Set((LANDMARKS as readonly LandmarkSpec[]).map((l) => l.id));
  const combined: LandmarkSpec[] = [...(LANDMARKS as readonly LandmarkSpec[])];
  for (const h of HERO_LANDMARK_SPECS as readonly LandmarkSpec[]) {
    if (!seen.has(h.id)) {
      combined.push(h);
      seen.add(h.id);
    }
  }
  return combined;
})();

export const EXTRA_LANDMARK_BY_ID = new Map<string, LandmarkSpec>(
  ALL_LANDMARKS.map((l) => [l.id, l])
);

// Custom accurate colliders so circular stadiums, cruciform monuments, and tight historic plazas
// never create oversized rectangular invisible walls on adjacent streets/plazas.
export const CUSTOM_LANDMARK_COLLIDERS: Record<string, CustomColliderSpec> = {
  estadio_quisqueya: {
    kind: "circle",
    radius: 64,
  },
  faro_a_colon: {
    parts: [
      { minX: -104, maxX: 104, minZ: -15.5, maxZ: 15.5 },
      { minX: 31.5, maxX: 64.5, minZ: -21.5, maxZ: 21.5 },
    ],
  },
  catedral_primada: {
    parts: [
      { minX: -24.2, maxX: 21.0, minZ: -10.0, maxZ: 10.0 },
      { minX: 15.0, maxX: 26.0, minZ: -5.6, maxZ: 5.6 },
    ],
  },
  alcazar_de_colon: {
    parts: [{ minX: -20.2, maxX: 20.2, minZ: -8.8, maxZ: 8.8 }],
  },
  fortaleza_ozama: {
    parts: [{ minX: -16.8, maxX: 16.8, minZ: -12.8, maxZ: 12.8 }],
  },
  parque_colon: {
    kind: "circle",
    radius: 3.2,
  },
};

export function defaultHalfExtents(lm: LandmarkSpec): DefaultHalfExtents {
  const d = lm.dimensions || { width: 30, depth: 24, height: 18 };
  const hw = Math.max(4, d.width * 0.43);
  const hd = Math.max(4, d.depth * 0.43);
  return {
    hw,
    hd,
    minX: -hw,
    maxX: hw,
    minZ: -hd,
    maxZ: hd,
  };
}
