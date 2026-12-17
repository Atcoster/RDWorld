import * as THREE from "three";
import { setWeatherWetness } from "../textures/index.ts";
import { RAIN_FRAG, RAIN_VERT } from "./cloudRainShaders.ts";
import { WEATHER_PRESETS, lerpNum, markKeep } from "./presets.ts";
import type { RainUniforms, WeatherMode, WeatherPreset } from "./types.ts";

const _rainNightCol = new THREE.Color(0x8899b0);

export interface WeatherState {
  blend: WeatherPreset;
  wetness: number;
  lightningIntensity: number;
  nextLightningIn: number;
}

export function buildRainSystem(): {
  rainMesh: THREE.LineSegments;
  rainUniforms: RainUniforms;
} {
  const COUNT = 1800;
  const positions = new Float32Array(COUNT * 2 * 3);
  const phases = new Float32Array(COUNT * 2);
  const ends = new Float32Array(COUNT * 2);

  // Deterministic LCG for rain distribution
  let seed = 0x517cc1b7;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < COUNT; i++) {
    const x = (rnd() - 0.5) * 60;
    const y = rnd() * 30;
    const z = (rnd() - 0.5) * 60;
    const ph = rnd();
    const v0 = i * 2;
    const v1 = v0 + 1;

    positions[v0 * 3] = x;
    positions[v0 * 3 + 1] = y;
    positions[v0 * 3 + 2] = z;
    positions[v1 * 3] = x;
    positions[v1 * 3 + 1] = y;
    positions[v1 * 3 + 2] = z;

    phases[v0] = ph;
    phases[v1] = ph;
    ends[v0] = 0.0;
    ends[v1] = 1.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));

  const rainUniforms: RainUniforms = {
    uCenter: { value: new THREE.Vector3(0, 0, 0) },
    uTime: { value: 0.0 },
    uSpeed: { value: 26.0 },
    uStreakLen: { value: 0.95 },
    uWind: { value: new THREE.Vector2(1.4, 0.8) },
    uColor: { value: new THREE.Color(0xcbdbe8) },
    uOpacity: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    uniforms: rainUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const rainMesh = markKeep(new THREE.LineSegments(geo, mat));
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 5;
  return { rainMesh, rainUniforms };
}

export function stepWeatherState(
  state: WeatherState,
  weather: WeatherMode,
  dt: number
): void {
  const target = WEATHER_PRESETS[weather] || WEATHER_PRESETS.clear;
  const blendRate = dt > 0 ? 1 - Math.exp(-dt * 2.2) : 1.0;
  const wb = state.blend;
  wb.cloudCoverage = lerpNum(wb.cloudCoverage, target.cloudCoverage, blendRate);
  wb.cloudOpacity = lerpNum(wb.cloudOpacity, target.cloudOpacity, blendRate);
  wb.cloudDarken = lerpNum(wb.cloudDarken, target.cloudDarken, blendRate);
  wb.fogNear = lerpNum(wb.fogNear, target.fogNear, blendRate);
  wb.fogFar = lerpNum(wb.fogFar, target.fogFar, blendRate);
  wb.fogMix = lerpNum(wb.fogMix, target.fogMix, blendRate);
  wb.sunAtten = lerpNum(wb.sunAtten, target.sunAtten, blendRate);
  wb.hemiAtten = lerpNum(wb.hemiAtten, target.hemiAtten, blendRate);
  wb.rainIntensity = lerpNum(wb.rainIntensity, target.rainIntensity, blendRate);
  wb.windSpeed = lerpNum(wb.windSpeed, target.windSpeed, blendRate);

  // Wetness ramps faster when raining, dries gently when clear
  const wetRate = target.targetWetness > state.wetness ? 0.65 : 0.25;
  if (dt > 0) {
    state.wetness = lerpNum(state.wetness, target.targetWetness, 1 - Math.exp(-dt * wetRate));
  } else {
    state.wetness = target.targetWetness;
  }
  setWeatherWetness(state.wetness);

  // Storm lightning generator
  if (weather === "storm" && dt > 0) {
    state.nextLightningIn -= dt;
    if (state.nextLightningIn <= 0) {
      state.lightningIntensity = 1.0;
      state.nextLightningIn =
        Math.random() < 0.35 ? 0.18 + Math.random() * 0.14 : 4.5 + Math.random() * 6.5;
    }
    state.lightningIntensity = Math.max(0, state.lightningIntensity - dt * 5.2);
  } else {
    state.lightningIntensity = Math.max(0, state.lightningIntensity - (dt > 0 ? dt * 6.0 : 1.0));
  }
}

export function updateRainUniforms(
  rainMesh: THREE.LineSegments,
  rainUniforms: RainUniforms | null,
  wb: WeatherPreset,
  lightningIntensity: number,
  nightFactor: number,
  elapsed: number,
  px: number,
  pz: number
): void {
  if (!rainUniforms) return;
  const showRain = wb.rainIntensity > 0.02;
  rainMesh.visible = showRain;
  if (!showRain) return;

  rainUniforms.uCenter.value.set(px, 0, pz);
  rainUniforms.uTime.value = elapsed;
  rainUniforms.uSpeed.value = 24.0 + wb.windSpeed * 4.5;
  rainUniforms.uStreakLen.value = 0.75 + wb.rainIntensity * 0.55;
  rainUniforms.uWind.value.set(wb.windSpeed * 1.15, wb.windSpeed * 0.55);
  rainUniforms.uOpacity.value = wb.rainIntensity * (0.48 + lightningIntensity * 0.25);
  rainUniforms.uColor.value
    .setHex(0xd2e2ef)
    .lerp(_rainNightCol, nightFactor * 0.65);
}
