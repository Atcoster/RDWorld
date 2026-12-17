import * as THREE from "three";
import type { DayPhase, SkyKeyframe, WeatherMode, WeatherPreset } from "./types.ts";

export const VALID_WEATHERS = new Set<string>([
  "clear",
  "partly_cloudy",
  "rain",
  "storm",
]);

export const WEATHER_PRESETS: Record<WeatherMode, WeatherPreset> = {
  clear: {
    cloudCoverage: 0.34,
    cloudOpacity: 0.80,
    cloudDarken: 0.0,
    fogNear: 420,
    fogFar: 2700,
    fogMix: 0.0,
    sunAtten: 1.0,
    hemiAtten: 1.0,
    rainIntensity: 0.0,
    targetWetness: 0.0,
    windSpeed: 1.0,
  },
  partly_cloudy: {
    cloudCoverage: 0.48,
    cloudOpacity: 0.82,
    cloudDarken: 0.14,
    fogNear: 380,
    fogFar: 2150,
    fogMix: 0.12,
    sunAtten: 0.86,
    hemiAtten: 0.96,
    rainIntensity: 0.0,
    targetWetness: 0.0,
    windSpeed: 1.35,
  },
  rain: {
    cloudCoverage: 0.84,
    cloudOpacity: 0.95,
    cloudDarken: 0.54,
    fogNear: 135,
    fogFar: 920,
    fogMix: 0.62,
    sunAtten: 0.34,
    hemiAtten: 0.72,
    rainIntensity: 0.72,
    targetWetness: 0.88,
    windSpeed: 2.0,
  },
  storm: {
    cloudCoverage: 0.96,
    cloudOpacity: 0.99,
    cloudDarken: 0.78,
    fogNear: 85,
    fogFar: 640,
    fogMix: 0.82,
    sunAtten: 0.18,
    hemiAtten: 0.54,
    rainIntensity: 1.0,
    targetWetness: 1.0,
    windSpeed: 3.1,
  },
};

// Keyframes across 24h Santo Domingo tropical solar cycle (18.47° N)
export const SKY_KEYS: SkyKeyframe[] = [
  { h: 0.0,  zen: 0x060f20, hor: 0x132440, gnd: 0x0e1724, sun: 0x9ec0f2, sInt: 0.72, hSky: 0x355380, hGnd: 0x222630, hInt: 0.68, exp: 1.04 },
  { h: 5.0,  zen: 0x0a162b, hor: 0x1d304e, gnd: 0x131b2a, sun: 0xa4c4f0, sInt: 0.68, hSky: 0x3a5886, hGnd: 0x262a34, hInt: 0.66, exp: 1.04 },
  { h: 6.1,  zen: 0x224074, hor: 0xee9264, gnd: 0x5f483d, sun: 0xffa058, sInt: 1.62, hSky: 0x9ab0d6, hGnd: 0x624f40, hInt: 0.70, exp: 1.05 },
  { h: 7.4,  zen: 0x1a58a8, hor: 0xd4e8f6, gnd: 0x7e7960, sun: 0xffe5bd, sInt: 2.62, hSky: 0xb6d8f6, hGnd: 0x786c50, hInt: 0.82, exp: 1.06 },
  { h: 12.0, zen: 0x114ca4, hor: 0xb8dff6, gnd: 0x868167, sun: 0xfff8eb, sInt: 3.24, hSky: 0xc2e0ff, hGnd: 0x857859, hInt: 0.88, exp: 1.08 },
  { h: 14.5, zen: 0x1453aa, hor: 0xc2e2f7, gnd: 0x847e65, sun: 0xfff1da, sInt: 3.04, hSky: 0xc4dfff, hGnd: 0x817456, hInt: 0.86, exp: 1.07 },
  { h: 16.8, zen: 0x1a488e, hor: 0xf6b87a, gnd: 0x7a624a, sun: 0xffc06c, sInt: 2.68, hSky: 0xdac69a, hGnd: 0x745e45, hInt: 0.80, exp: 1.06 },
  { h: 18.0, zen: 0x182d60, hor: 0xf57e42, gnd: 0x593a2e, sun: 0xff7a38, sInt: 1.98, hSky: 0xb97e64, hGnd: 0x503a2f, hInt: 0.70, exp: 1.04 },
  { h: 19.0, zen: 0x0f1d40, hor: 0x6e4a65, gnd: 0x261f2e, sun: 0xa4bde8, sInt: 0.70, hSky: 0x47507a, hGnd: 0x282634, hInt: 0.66, exp: 1.04 },
  { h: 20.5, zen: 0x060f20, hor: 0x142644, gnd: 0x0e1724, sun: 0x9ec0f2, sInt: 0.72, hSky: 0x355380, hGnd: 0x222630, hInt: 0.68, exp: 1.04 },
  { h: 24.0, zen: 0x060f20, hor: 0x132440, gnd: 0x0e1724, sun: 0x9ec0f2, sInt: 0.72, hSky: 0x355380, hGnd: 0x222630, hInt: 0.68, exp: 1.04 },
];

export function markKeep<T extends THREE.Object3D | THREE.Material | THREE.Texture>(obj: T): T {
  obj.userData = { ...(obj.userData || {}), keep: true };
  const maybeWithMat = obj as unknown as { material?: THREE.Material | THREE.Material[] };
  if (maybeWithMat.material) {
    const ms = Array.isArray(maybeWithMat.material)
      ? maybeWithMat.material
      : [maybeWithMat.material];
    for (const m of ms) m.userData = { ...(m.userData || {}), keep: true };
  }
  return obj;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sampleSkyKey(hours: number): { k0: SkyKeyframe; k1: SkyKeyframe; t: number } {
  let k0 = SKY_KEYS[0];
  let k1 = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (hours >= SKY_KEYS[i].h && hours <= SKY_KEYS[i + 1].h) {
      k0 = SKY_KEYS[i];
      k1 = SKY_KEYS[i + 1];
      break;
    }
  }
  const span = k1.h - k0.h || 1;
  const t = smoothstep(0, 1, (hours - k0.h) / span);
  return { k0, k1, t };
}

export function computeDayPhase(h: number): DayPhase {
  if (h >= 5.5 && h < 7.2) return "dawn";
  if (h >= 7.2 && h < 11.2) return "morning";
  if (h >= 11.2 && h < 14.0) return "midday";
  if (h >= 14.0 && h < 16.3) return "afternoon";
  if (h >= 16.3 && h < 17.8) return "golden_hour";
  if (h >= 17.8 && h < 19.3) return "sunset";
  return "night";
}
