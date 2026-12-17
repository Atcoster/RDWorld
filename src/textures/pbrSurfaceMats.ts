import * as THREE from "three";
import { buildAsphaltMaps } from "./asphaltMaps.ts";
import { buildCobblestoneMaps } from "./cobbleMaps.ts";
import { buildColonialArcadeMaps } from "./colonialArcadeMaps.ts";
import { buildDominicanFlagMaps } from "./flagMaps.ts";
import { buildPlazaBrickMaps } from "./plazaBrickMaps.ts";
import { buildRoofMaps } from "./roofMaps.ts";
import { buildShopfrontMaps } from "./shopfrontMaps.ts";
import { buildCurbMaps, buildSidewalkMaps } from "./sidewalkMaps.ts";
import { CC0_PATHS, bindCc0SurfaceMaps } from "./cc0Loader.ts";
import { applyWorldMacroBreakup } from "./macroBreakup.ts";
import { getNightFactor } from "./state.ts";
import { getSurfacePack } from "./surfaceTextures.ts";
import type { PBRMaterials } from "./types.ts";

export type SurfacePBRSubset = Pick<
  PBRMaterials,
  | "asphalt"
  | "cobblestone"
  | "plazaBrick"
  | "colonialArcade"
  | "dominicanFlag"
  | "shopfront"
  | "sidewalk"
  | "curb"
  | "roof"
>;

export function buildSurfacePBRMats(): SurfacePBRSubset {
  const nightFactor = getNightFactor();
  const aspPack = getSurfacePack("asphalt_pbr", buildAsphaltMaps);
  const sidPack = getSurfacePack("sidewalk_pbr", buildSidewalkMaps);
  const roofPack = getSurfacePack("roof_pbr", buildRoofMaps);
  const curbPack = getSurfacePack("curb_pbr", buildCurbMaps);
  const cobblePack = getSurfacePack("cobblestone_pbr", buildCobblestoneMaps);
  const plazaPack = getSurfacePack("plaza_brick_pbr", buildPlazaBrickMaps);
  const arcadePack = getSurfacePack("colonial_arcade_pbr", buildColonialArcadeMaps);
  const flagPack = getSurfacePack("dominican_flag_pbr", buildDominicanFlagMaps);
  const shopPack = getSurfacePack("shopfront_pbr", buildShopfrontMaps);

  const asphaltMat = applyWorldMacroBreakup(
    new THREE.MeshStandardMaterial({
      map: aspPack.map,
      normalMap: aspPack.normalMap,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: aspPack.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    { scale: 0.045, amp: 0.12, rough: 0.18, warm: 0.14, isAsphalt: true }
  );
  bindCc0SurfaceMaps(asphaltMat, {
    mapPath: CC0_PATHS.asphaltAerialDiff,
    roughnessPath: CC0_PATHS.asphaltRough,
  });

  const cobbleMat = applyWorldMacroBreakup(
    new THREE.MeshStandardMaterial({
      map: cobblePack.map,
      normalMap: cobblePack.normalMap,
      normalScale: new THREE.Vector2(1.12, 1.12),
      roughnessMap: cobblePack.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    { scale: 0.085, amp: 0.13, rough: 0.20, warm: 0.65 }
  );
  bindCc0SurfaceMaps(cobbleMat, {
    mapPath: CC0_PATHS.cobbleDiff,
    normalPath: CC0_PATHS.cobbleNormal,
    roughnessPath: CC0_PATHS.cobbleRough,
  });

  const sidewalkMat = applyWorldMacroBreakup(
    new THREE.MeshStandardMaterial({
      map: sidPack.map,
      normalMap: sidPack.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: sidPack.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    { scale: 0.065, amp: 0.11, rough: 0.16, warm: 0.55 }
  );
  bindCc0SurfaceMaps(sidewalkMat, {
    mapPath: CC0_PATHS.sidewalkDiff,
    normalPath: CC0_PATHS.sidewalkNormal,
    roughnessPath: CC0_PATHS.sidewalkRough,
  });

  return {
    asphalt: asphaltMat,
    cobblestone: cobbleMat,
    plazaBrick: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: plazaPack.map,
        normalMap: plazaPack.normalMap,
        normalScale: new THREE.Vector2(1.02, 1.02),
        roughnessMap: plazaPack.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      { scale: 0.075, amp: 0.14, rough: 0.20, warm: 0.75 }
    ),
    colonialArcade: new THREE.MeshStandardMaterial({
      map: arcadePack.map,
      normalMap: arcadePack.normalMap,
      normalScale: new THREE.Vector2(0.90, 0.90),
      roughnessMap: arcadePack.roughnessMap,
      roughness: 1.0,
      metalness: 0.05,
      emissive: new THREE.Color(0xffd699),
      emissiveMap: arcadePack.emissiveMap,
      emissiveIntensity: nightFactor * 1.25,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    dominicanFlag: new THREE.MeshStandardMaterial({
      map: flagPack.map,
      normalMap: flagPack.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: flagPack.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    shopfront: new THREE.MeshStandardMaterial({
      map: shopPack.map,
      normalMap: shopPack.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: shopPack.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      emissive: new THREE.Color(0xffe6b8),
      emissiveMap: shopPack.emissiveMap,
      emissiveIntensity: nightFactor * 1.35,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    sidewalk: sidewalkMat,
    curb: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: curbPack.map,
        normalMap: curbPack.normalMap,
        normalScale: new THREE.Vector2(0.90, 0.90),
        roughnessMap: curbPack.roughnessMap,
        roughness: 0.86,
        metalness: 0.02,
        vertexColors: true,
      }),
      { scale: 0.08, amp: 0.09, rough: 0.14, warm: 0.45 }
    ),
    roof: applyWorldMacroBreakup(
      new THREE.MeshStandardMaterial({
        map: roofPack.map,
        normalMap: roofPack.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: roofPack.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        vertexColors: true,
      }),
      { scale: 0.07, amp: 0.16, rough: 0.22, warm: 0.60 }
    ),
  };
}
