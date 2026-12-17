import * as THREE from "three";
import { createRng, hashStr, makeTexture } from "./canvasHelpers.ts";
import { buildColonialFacade } from "./facadeColonial.ts";
import { buildCommercialFacade } from "./facadeCommercial.ts";
import { buildGazcueFacade } from "./facadeGazcue.ts";
import { buildIndustrialFacade } from "./facadeIndustrial.ts";
import { buildModernFacade } from "./facadeModern.ts";
import { buildUrbanDRFacade } from "./facadeUrbanDR.ts";
import { getNightFactor, styleMatCache } from "./state.ts";
import { applyProceduralFacadeShader } from "./proceduralFacadeShader.ts";
import { STYLE_CONFIG, STYLE_PALETTES } from "./stylePalettes.ts";
import type { FacadeMapSet, FacadeStyleName, RngFn } from "./types.ts";

type FacadeBuilder = (variant: number, rng: RngFn) => FacadeMapSet;

const STYLE_BUILDERS: Record<FacadeStyleName, FacadeBuilder> = {
  colonial: buildColonialFacade,
  gazcue: buildGazcueFacade,
  modern: buildModernFacade,
  urban_dr: buildUrbanDRFacade,
  commercial: buildCommercialFacade,
  industrial: buildIndustrialFacade,
};

export const LEGACY_FACADE_MAP: ReadonlyArray<readonly [FacadeStyleName, number]> = [
  ["colonial", 2],
  ["gazcue", 0],
  ["colonial", 1],
  ["colonial", 3],
  ["gazcue", 2],
  ["urban_dr", 4],
  ["colonial", 0],
  ["urban_dr", 0],
];

export const FACADE_COUNT = LEGACY_FACADE_MAP.length;

function isFacadeStyleName(style: string): style is FacadeStyleName {
  return Object.prototype.hasOwnProperty.call(STYLE_BUILDERS, style);
}

export function getStyleFacadeMaterials(styleName: string): THREE.MeshStandardMaterial[] {
  const key: FacadeStyleName = isFacadeStyleName(styleName) ? styleName : "urban_dr";
  const cached = styleMatCache.get(key);
  if (cached) return cached;

  const builder = STYLE_BUILDERS[key];
  const cfg = STYLE_CONFIG[key];
  const variants = STYLE_PALETTES[key].length;
  const arr: THREE.MeshStandardMaterial[] = [];
  const nightFactor = getNightFactor();

  for (let i = 0; i < variants; i++) {
    const rng = createRng(hashStr(`facade_${key}_${i}_v2`));
    const maps = builder(i, rng);
    const matOpts: THREE.MeshStandardMaterialParameters = {
      map: makeTexture(maps.albedo, true, true),
      normalMap: makeTexture(maps.normal, false, true),
      normalScale: new THREE.Vector2(cfg.normalScale, cfg.normalScale),
      roughnessMap: makeTexture(maps.roughness, false, true),
      roughness: 1.0,
      metalness: maps.metalness ? 1.0 : cfg.metalness,
      envMapIntensity: cfg.envMapIntensity ?? 1.15,
      emissive: new THREE.Color(cfg.emissiveHex),
      emissiveMap: makeTexture(maps.emissive, true, true),
      emissiveIntensity: nightFactor * cfg.nightBoost,
      vertexColors: true,
    };
    if (maps.metalness) {
      matOpts.metalnessMap = makeTexture(maps.metalness, false, true);
    }
    const isGlassTower = key === "modern" || key === "commercial";
    const mat = applyProceduralFacadeShader(new THREE.MeshStandardMaterial(matOpts), {
      isGlassTower,
      amp: isGlassTower ? 0.045 : 0.09,
      rough: isGlassTower ? 0.02 : 0.12,
      warm: isGlassTower ? 0.25 : 0.55,
    });
    mat.userData = {
      ...(mat.userData || {}),
      keep: true,
      style: key,
      variant: i,
      nightBoost: cfg.nightBoost,
    };
    arr.push(mat);
  }

  styleMatCache.set(key, arr);
  return arr;
}

export function facadeTexture(v: number): THREE.Texture | null {
  const idx = ((v | 0) % FACADE_COUNT + FACADE_COUNT) % FACADE_COUNT;
  const [style, variant] = LEGACY_FACADE_MAP[idx];
  const mats = getStyleFacadeMaterials(style);
  return mats[variant % mats.length].map;
}

export const facadeTex = facadeTexture;
