import * as THREE from "three";
import { buildBarkMaps, buildLeafClusterCanvas, buildPalmFrondCanvas } from "./foliageMaps.ts";
import { buildGrassMaps, buildSandMaps, buildUrbanGroundMaps, buildUrbanPadMaps } from "./groundMaps.ts";
import { buildColonialStoneWallMaps } from "./stoneWallMaps.ts";
import { CC0_PATHS, bindCc0SurfaceMaps } from "./cc0Loader.ts";
import { applyWorldMacroBreakup, markGrassCc0Ready } from "./macroBreakup.ts";
import { getCachedCanvasTex, getSurfacePack, waterNormalTexture } from "./surfaceTextures.ts";
import type { PBRMaterials } from "./types.ts";

export type TerrainPBRSubset = Pick<
  PBRMaterials,
  | "leafClusterMap"
  | "barkMap"
  | "barkNormalMap"
  | "grass"
  | "colonialStoneWall"
  | "urbanGround"
  | "urbanPad"
  | "sand"
  | "palmFrondMap"
  | "water"
  | "inlandWater"
>;

export function buildTerrainPBRMats(): TerrainPBRSubset {
  const grsPack = getSurfacePack("grass_pbr", buildGrassMaps);
  const stonePack = getSurfacePack("colonial_stone_wall_pbr", buildColonialStoneWallMaps);
  const barkPack = getSurfacePack("bark_pbr", buildBarkMaps);
  const leafClusterTex = getCachedCanvasTex("leaf_cluster_map", buildLeafClusterCanvas, true, false);
  const palmFrondTex = getCachedCanvasTex("palm_frond_map", buildPalmFrondCanvas, true, false);
  const urbanGroundPack = getSurfacePack("urban_ground_pbr", buildUrbanGroundMaps);
  const urbanPadPack = getSurfacePack("urban_pad_pbr", buildUrbanPadMaps);
  const sandPack = getSurfacePack("sand_pbr", buildSandMaps);
  const waterNorm = waterNormalTexture();

  const grassMat = applyWorldMacroBreakup(
    new THREE.MeshStandardMaterial({
      map: grsPack.map,
      normalMap: grsPack.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: grsPack.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    { scale: 0.042, amp: 0.16, rough: 0.16, warm: 0.80, isGrass: true }
  );
  bindCc0SurfaceMaps(grassMat, {
    mapPath: CC0_PATHS.grassDiff,
    normalPath: CC0_PATHS.grassNormal,
    onSwap: () => markGrassCc0Ready(grassMat),
  });

  return {
    leafClusterMap: leafClusterTex,
    barkMap: barkPack.map,
    barkNormalMap: barkPack.normalMap,
    grass: grassMat,
    colonialStoneWall: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: stonePack.map,
        normalMap: stonePack.normalMap,
        normalScale: new THREE.Vector2(1.08, 1.08),
        roughnessMap: stonePack.roughnessMap,
        roughness: 0.92,
        metalness: 0.0,
        vertexColors: true,
      }),
      { scale: 0.09, amp: 0.12, rough: 0.14, warm: 0.65 }
    ),
    urbanGround: {
      map: urbanGroundPack.map,
      normalMap: urbanGroundPack.normalMap,
      roughnessMap: urbanGroundPack.roughnessMap,
    },
    urbanPad: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: urbanPadPack.map,
        normalMap: urbanPadPack.normalMap,
        normalScale: new THREE.Vector2(0.68, 0.68),
        roughnessMap: urbanPadPack.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      { scale: 0.060, amp: 0.13, rough: 0.16, warm: 0.60 }
    ),
    sand: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: sandPack.map,
        normalMap: sandPack.normalMap,
        normalScale: new THREE.Vector2(0.62, 0.62),
        roughnessMap: sandPack.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      { scale: 0.038, amp: 0.11, rough: 0.12, warm: 0.50 }
    ),
    palmFrondMap: palmFrondTex,
    water: new THREE.MeshStandardMaterial({
      color: 0x167c98,
      normalMap: waterNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.92,
    }),
    inlandWater: new THREE.MeshStandardMaterial({
      color: 0x1b6482,
      normalMap: waterNorm,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.12,
      metalness: 0.12,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide,
    }),
  };
}
