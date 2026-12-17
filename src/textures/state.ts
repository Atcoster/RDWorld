import type * as THREE from "three";
import type { PBRMaterials, SharedMaterials, SurfacePack } from "./types.ts";

export const texCache = new Map<string, SurfacePack | THREE.CanvasTexture>();
export const styleMatCache = new Map<string, THREE.MeshStandardMaterial[]>();

let _pbrMats: PBRMaterials | null = null;
let _sharedMats: SharedMaterials | null = null;
let _wetness = 0;
let _nightFactor = 0;

export function getCachedPBRMats(): PBRMaterials | null {
  return _pbrMats;
}

export function setCachedPBRMats(mats: PBRMaterials): void {
  _pbrMats = mats;
}

export function getCachedSharedMats(): SharedMaterials | null {
  return _sharedMats;
}

export function setCachedSharedMats(mats: SharedMaterials): void {
  _sharedMats = mats;
}

export function getWetness(): number {
  return _wetness;
}

export function setWetnessState(w: number): void {
  _wetness = w;
}

export function getNightFactor(): number {
  return _nightFactor;
}

export function setNightFactorState(f: number): void {
  _nightFactor = f;
}

export function markKeep<T>(mat: T): T {
  if (!mat) return mat;
  if (Array.isArray(mat)) {
    for (const m of mat) markKeep(m);
    return mat;
  }
  const obj = mat as { userData?: Record<string, unknown> };
  obj.userData = { ...(obj.userData || {}), keep: true };
  return mat;
}
