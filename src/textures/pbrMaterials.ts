import * as THREE from "three";
import { getStyleFacadeMaterials, LEGACY_FACADE_MAP } from "./facadeMaterials.ts";
import { buildDetailPBRMats } from "./pbrDetailMats.ts";
import { buildSurfacePBRMats } from "./pbrSurfaceMats.ts";
import { buildTerrainPBRMats } from "./pbrTerrainMats.ts";
import {
  getCachedPBRMats,
  getCachedSharedMats,
  getNightFactor,
  getWetness,
  markKeep,
  setCachedPBRMats,
  setCachedSharedMats,
} from "./state.ts";
import type { PBRMaterials, SharedMaterials } from "./types.ts";
import { applyNightToMats, applyWetnessToMats } from "./weatherMaterials.ts";

export function getPBRMaterials(): PBRMaterials {
  const cached = getCachedPBRMats();
  if (cached) return cached;

  const pbrMats: PBRMaterials = {
    ...buildSurfacePBRMats(),
    ...buildTerrainPBRMats(),
    ...buildDetailPBRMats(),
  };

  for (const m of Object.values(pbrMats)) markKeep(m);
  setCachedPBRMats(pbrMats);

  const wetness = getWetness();
  const nightFactor = getNightFactor();
  if (wetness > 0) applyWetnessToMats(wetness);
  if (nightFactor > 0) applyNightToMats(nightFactor);
  return pbrMats;
}

export function sharedMaterials(): SharedMaterials {
  const cached = getCachedSharedMats();
  if (cached) return cached;

  const pbr = getPBRMaterials();
  const facades = LEGACY_FACADE_MAP.map(([style, variant]) => {
    const arr = getStyleFacadeMaterials(style);
    return arr[variant % arr.length];
  });

  const sharedMats: SharedMaterials = {
    facades,
    roof: pbr.roof,
    asphalt: pbr.asphalt,
    sidewalk: pbr.sidewalk,
    markings: pbr.markings,
    grass: pbr.grass,
    trunk: markKeep(new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.92, metalness: 0.0 })),
    trunkPalm: markKeep(new THREE.MeshStandardMaterial({ color: 0x8a7558, roughness: 0.88, metalness: 0.0 })),
    leaves: markKeep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0, flatShading: true })),
    frond: markKeep(new THREE.MeshStandardMaterial({ color: 0x3f7a34, roughness: 0.68, metalness: 0.0, side: THREE.DoubleSide, flatShading: true })),
    pole: pbr.pole,
    lamp: pbr.lamp,
    cable: markKeep(new THREE.LineBasicMaterial({ color: 0x191c20 })),
    manhole: markKeep(new THREE.MeshStandardMaterial({ color: 0x2d3035, roughness: 0.56, metalness: 0.58 })),
  };

  for (const m of Object.values(sharedMats)) markKeep(m);
  setCachedSharedMats(sharedMats);
  return sharedMats;
}
