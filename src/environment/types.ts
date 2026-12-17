import type * as THREE from "three";

export type WeatherMode = "clear" | "partly_cloudy" | "rain" | "storm";

export type DayPhase =
  | "dawn"
  | "morning"
  | "midday"
  | "afternoon"
  | "golden_hour"
  | "sunset"
  | "night";

export interface WeatherPreset {
  cloudCoverage: number;
  cloudOpacity: number;
  cloudDarken: number;
  fogNear: number;
  fogFar: number;
  fogMix: number;
  sunAtten: number;
  hemiAtten: number;
  rainIntensity: number;
  targetWetness: number;
  windSpeed: number;
}

export interface SkyKeyframe {
  h: number;
  zen: number;
  hor: number;
  gnd: number;
  sun: number;
  sInt: number;
  hSky: number;
  hGnd: number;
  hInt: number;
  exp: number;
}

export interface EnvironmentState {
  timeHours: number;
  phase: DayPhase;
  weather: WeatherMode;
  wetness: number;
  isNight: boolean;
}

export interface EnvironmentLightingInfo {
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  sunColor: THREE.Color;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  nightFactor: number;
  overcast: number;
  wetness: number;
  windSpeed: number;
  elapsed: number;
  lightning: number;
}

export interface SkyUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uZenithColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uGroundColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunVisibility: THREE.IUniform<number>;
  uStarVisibility: THREE.IUniform<number>;
  uOvercast: THREE.IUniform<number>;
  uLightning: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
}

export interface CloudUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uTime: THREE.IUniform<number>;
  uCoverage: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uLightning: THREE.IUniform<number>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uCloudLight: THREE.IUniform<THREE.Color>;
  uCloudShadow: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
}

export interface RainUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uCenter: THREE.IUniform<THREE.Vector3>;
  uTime: THREE.IUniform<number>;
  uSpeed: THREE.IUniform<number>;
  uStreakLen: THREE.IUniform<number>;
  uWind: THREE.IUniform<THREE.Vector2>;
  uColor: THREE.IUniform<THREE.Color>;
  uOpacity: THREE.IUniform<number>;
}

export interface PmremUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uZenithColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uGroundColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunVisibility: THREE.IUniform<number>;
  uOvercast: THREE.IUniform<number>;
  uNightFactor: THREE.IUniform<number>;
}

export interface WaterUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uTime: THREE.IUniform<number>;
  uWindSpeed: THREE.IUniform<number>;
  uCloudDarken: THREE.IUniform<number>;
  uNightFactor: THREE.IUniform<number>;
  uLightning: THREE.IUniform<number>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uZenithColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogNear: THREE.IUniform<number>;
  uFogFar: THREE.IUniform<number>;
}

export interface FoamUniforms {
  [uniform: string]: THREE.IUniform<any>;
  uTime: THREE.IUniform<number>;
  uWindSpeed: THREE.IUniform<number>;
  uNightFactor: THREE.IUniform<number>;
  uCloudDarken: THREE.IUniform<number>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
}

export interface OceanHandles {
  group: THREE.Group;
  waterMat: THREE.ShaderMaterial | null;
  waterUniforms: WaterUniforms | null;
  foamMat: THREE.ShaderMaterial | null;
  foamUniforms: FoamUniforms | null;
  seawallMat: THREE.MeshStandardMaterial | null;
}
