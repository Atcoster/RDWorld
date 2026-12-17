import type * as THREE from "three";
import { buildAsphaltMaps } from "./asphaltMaps.ts";
import { makeTexture } from "./canvasHelpers.ts";
import { buildGrassMaps } from "./groundMaps.ts";
import { buildRoofMaps } from "./roofMaps.ts";
import { buildSidewalkMaps } from "./sidewalkMaps.ts";
import { texCache } from "./state.ts";
import type { SurfaceMapSet, SurfacePack } from "./types.ts";
import { buildWaterNormalCanvas } from "./waterMiscMaps.ts";

export function getSurfacePack(key: string, builder: () => SurfaceMapSet): SurfacePack {
  if (!texCache.has(key)) {
    const maps = builder();
    const pack: SurfacePack = {
      map: makeTexture(maps.albedo, true, true),
      normalMap: makeTexture(maps.normal, false, true),
      roughnessMap: maps.roughness ? makeTexture(maps.roughness, false, true) : null,
      emissiveMap: maps.emissive ? makeTexture(maps.emissive, true, true) : null,
    };
    texCache.set(key, pack);
  }
  return texCache.get(key) as SurfacePack;
}

export function getCachedCanvasTex(
  key: string,
  builder: () => HTMLCanvasElement,
  isColor: boolean,
  repeat: boolean
): THREE.CanvasTexture {
  if (!texCache.has(key)) {
    texCache.set(key, makeTexture(builder(), isColor, repeat));
  }
  return texCache.get(key) as THREE.CanvasTexture;
}

export function asphaltTexture(): THREE.CanvasTexture {
  return getSurfacePack("asphalt_pbr", buildAsphaltMaps).map;
}

export function sidewalkTexture(): THREE.CanvasTexture {
  return getSurfacePack("sidewalk_pbr", buildSidewalkMaps).map;
}

export function roofTexture(): THREE.CanvasTexture {
  return getSurfacePack("roof_pbr", buildRoofMaps).map;
}

export function grassTexture(): THREE.CanvasTexture {
  return getSurfacePack("grass_pbr", buildGrassMaps).map;
}

export function waterNormalTexture(): THREE.CanvasTexture {
  return getCachedCanvasTex("water_normal", buildWaterNormalCanvas, false, true);
}

export const asphaltTex = asphaltTexture;
export const sidewalkTex = sidewalkTexture;
export const roofTex = roofTexture;
export const grassTex = grassTexture;
