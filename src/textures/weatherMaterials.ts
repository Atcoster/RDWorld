import * as THREE from "three";
import {
  getCachedPBRMats,
  getNightFactor,
  getWetness,
  setNightFactorState,
  setWetnessState,
  styleMatCache,
} from "./state.ts";
import { setStreetLightNightFactor } from "../world/streetLampNight.ts";

const _tmpColor = new THREE.Color();

export function applyWetnessToMats(w: number): void {
  const pbrMats = getCachedPBRMats();
  if (!pbrMats) return;

  const asp = pbrMats.asphalt;
  asp.roughness = 1.0 - w * 0.82;
  asp.metalness = 0.03 + w * 0.18;
  _tmpColor.setRGB(1.0 - w * 0.28, 1.0 - w * 0.26, 1.0 - w * 0.22);
  asp.color.copy(_tmpColor);

  const sid = pbrMats.sidewalk;
  sid.roughness = 1.0 - w * 0.74;
  sid.metalness = 0.02 + w * 0.12;
  _tmpColor.setRGB(1.0 - w * 0.22, 1.0 - w * 0.20, 1.0 - w * 0.17);
  sid.color.copy(_tmpColor);

  const curb = pbrMats.curb;
  curb.roughness = 0.86 - w * 0.60;
  curb.metalness = 0.02 + w * 0.08;
  _tmpColor.setRGB(1.0 - w * 0.20, 1.0 - w * 0.19, 1.0 - w * 0.16);
  curb.color.copy(_tmpColor);

  if (pbrMats.cobblestone) {
    const cob = pbrMats.cobblestone;
    cob.roughness = 1.0 - w * 0.78;
    cob.metalness = 0.02 + w * 0.14;
    _tmpColor.setRGB(1.0 - w * 0.24, 1.0 - w * 0.22, 1.0 - w * 0.18);
    cob.color.copy(_tmpColor);
  }

  if (pbrMats.plazaBrick) {
    const pb = pbrMats.plazaBrick;
    pb.roughness = 1.0 - w * 0.74;
    pb.metalness = 0.02 + w * 0.12;
    _tmpColor.setRGB(1.0 - w * 0.22, 1.0 - w * 0.20, 1.0 - w * 0.17);
    pb.color.copy(_tmpColor);
  }

  if (pbrMats.shopfront) {
    pbrMats.shopfront.roughness = 1.0 - w * 0.18;
  }

  const roof = pbrMats.roof;
  roof.roughness = 1.0 - w * 0.78;
  roof.metalness = 0.04 + w * 0.14;
  _tmpColor.setRGB(1.0 - w * 0.24, 1.0 - w * 0.22, 1.0 - w * 0.19);
  roof.color.copy(_tmpColor);

  pbrMats.markings.roughness = 0.74 - w * 0.52;
  pbrMats.crosswalk.roughness = 0.68 - w * 0.48;
  pbrMats.yellowMarking.roughness = 0.70 - w * 0.50;
}

export function setWeatherWetness(wetness01: number): void {
  const w = Math.max(0, Math.min(1, Number(wetness01) || 0));
  if (Math.abs(w - getWetness()) < 1e-4 && getCachedPBRMats()) return;
  setWetnessState(w);
  applyWetnessToMats(w);
}

export function applyNightToMats(f: number): void {
  setStreetLightNightFactor(f);
  for (const mats of styleMatCache.values()) {
    for (const mat of mats) {
      const boost = (mat.userData && typeof mat.userData.nightBoost === "number" ? mat.userData.nightBoost : 1.0);
      mat.emissiveIntensity = f * boost;
    }
  }
  const pbrMats = getCachedPBRMats();
  if (pbrMats) {
    if (pbrMats.lamp) {
      pbrMats.lamp.emissiveIntensity = 0.16 + f * 2.8;
    }
    if (pbrMats.shopfront) {
      pbrMats.shopfront.emissiveIntensity = f * 1.35;
    }
    if (pbrMats.colonialArcade) {
      pbrMats.colonialArcade.emissiveIntensity = f * 1.25;
    }
  }
}

export function setNightEmissive(factor01: number): void {
  const f = Math.max(0, Math.min(1, Number(factor01) || 0));
  if (Math.abs(f - getNightFactor()) < 1e-4) return;
  setNightFactorState(f);
  applyNightToMats(f);
}
