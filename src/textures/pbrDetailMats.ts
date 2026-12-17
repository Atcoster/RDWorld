import * as THREE from "three";
import { getNightFactor } from "./state.ts";
import { getSurfacePack } from "./surfaceTextures.ts";
import type { PBRMaterials } from "./types.ts";
import { buildAcUnitMaps } from "./waterMiscMaps.ts";

export type DetailPBRSubset = Pick<
  PBRMaterials,
  | "colonialIron"
  | "awningFabric"
  | "markings"
  | "crosswalk"
  | "yellowMarking"
  | "pole"
  | "lamp"
  | "signGreen"
  | "signBlue"
  | "tinacoBlue"
  | "tinacoBlack"
  | "acUnit"
  | "metalDark"
  | "glassDark"
  | "balconyRail"
>;

export function buildDetailPBRMats(): DetailPBRSubset {
  const nightFactor = getNightFactor();
  const acPack = getSurfacePack("ac_pbr", buildAcUnitMaps);

  return {
    colonialIron: new THREE.MeshStandardMaterial({
      color: 0x2c2e2b,
      roughness: 0.52,
      metalness: 0.55,
    }),
    awningFabric: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    markings: new THREE.MeshStandardMaterial({
      color: 0xf2eee4,
      roughness: 0.74,
      metalness: 0.02,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    crosswalk: new THREE.MeshStandardMaterial({
      color: 0xf4f0e6,
      roughness: 0.68,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    yellowMarking: new THREE.MeshStandardMaterial({
      color: 0xe6b52c,
      roughness: 0.70,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    pole: new THREE.MeshStandardMaterial({
      color: 0x353a3d,
      roughness: 0.50,
      metalness: 0.52,
    }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: new THREE.Color(0xffc864),
      emissiveIntensity: 0.18 + nightFactor * 2.6,
      roughness: 0.25,
      metalness: 0.1,
    }),
    signGreen: new THREE.MeshStandardMaterial({
      color: 0x136a40,
      roughness: 0.36,
      metalness: 0.22,
    }),
    signBlue: new THREE.MeshStandardMaterial({
      color: 0x154b8c,
      roughness: 0.36,
      metalness: 0.22,
    }),
    tinacoBlue: new THREE.MeshStandardMaterial({
      color: 0x1c65ba,
      roughness: 0.38,
      metalness: 0.06,
    }),
    tinacoBlack: new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.42,
      metalness: 0.08,
    }),
    acUnit: new THREE.MeshStandardMaterial({
      map: acPack.map,
      normalMap: acPack.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.56,
      metalness: 0.24,
    }),
    metalDark: new THREE.MeshStandardMaterial({
      color: 0x252a30,
      roughness: 0.38,
      metalness: 0.72,
    }),
    glassDark: new THREE.MeshStandardMaterial({
      color: 0x1d3444,
      roughness: 0.12,
      metalness: 0.48,
      transparent: true,
      opacity: 0.88,
    }),
    balconyRail: new THREE.MeshStandardMaterial({
      color: 0x2d3338,
      roughness: 0.40,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
  };
}
