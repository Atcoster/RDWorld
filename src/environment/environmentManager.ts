import * as THREE from "three";
import { setNightEmissive } from "../textures/index.ts";
import { applySkyAndLighting } from "./lightingShadows.ts";
import { animateOceanWater, buildCaribbeanSeaAndOzama } from "./oceanWater.ts";
import { createPmremState, disposePmremState, maybeBakePmremEnvironment, type PmremState } from "./pmremEnv.ts";
import { VALID_WEATHERS, WEATHER_PRESETS, computeDayPhase, smoothstep } from "./presets.ts";
import { createSkyAndLightRig } from "./skyDomes.ts";
import type {
  CloudUniforms,
  DayPhase,
  EnvironmentLightingInfo,
  EnvironmentState,
  OceanHandles,
  RainUniforms,
  SkyUniforms,
  WeatherMode,
} from "./types.ts";
import { buildRainSystem, stepWeatherState, updateRainUniforms, type WeatherState } from "./weatherSystem.ts";

export class EnvironmentManager {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer | null;
  timeHours: number;
  timeSpeed: number;
  weather: WeatherMode;
  wetness: number;
  isNight: boolean;
  phase: DayPhase;
  hemiLight: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  skyUniforms: SkyUniforms;
  skyDome: THREE.Mesh;
  cloudUniforms: CloudUniforms;
  clouds: THREE.Mesh;
  ocean: THREE.Group;
  rainMesh: THREE.LineSegments;

  private _elapsed = 0;
  private _frameCount = 0;
  private _lastNightEmissive = -1;
  private _shadowExtent = 120;
  private _weatherState: WeatherState;
  private _oceanHandles: OceanHandles;
  private _rainUniforms: RainUniforms;
  private _pmrem: PmremState;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer | null) {
    this.scene = scene;
    this.renderer = renderer || null;
    this.timeHours = 14.5;
    this.timeSpeed = 0;
    this.weather = "clear";
    this.wetness = 0;
    this.isNight = false;
    this.phase = "afternoon";

    this._weatherState = {
      blend: { ...WEATHER_PRESETS.clear },
      wetness: 0,
      lightningIntensity: 0,
      nextLightningIn: 3.5,
    };

    if (this.renderer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.scene.background = new THREE.Color(0xc7e3f7);
    this.scene.fog = new THREE.Fog(0xc7e3f7, 460, 2500);

    const rig = createSkyAndLightRig(this.scene, this._shadowExtent, this.renderer);
    this.hemiLight = rig.hemiLight;
    this.sun = rig.sun;
    this.bounceLight = rig.bounceLight;
    this.skyUniforms = rig.skyUniforms;
    this.skyDome = rig.skyDome;
    this.cloudUniforms = rig.cloudUniforms;
    this.clouds = rig.clouds;

    this._oceanHandles = buildCaribbeanSeaAndOzama();
    this.ocean = this._oceanHandles.group;
    this.scene.add(this.ocean);

    const rain = buildRainSystem();
    this._rainUniforms = rain.rainUniforms;
    this.rainMesh = rain.rainMesh;
    this.scene.add(this.rainMesh);

    this._pmrem = createPmremState(this.renderer);
    this._applyAtmosphere(0, 0, 0);
  }

  private _applyAtmosphere(dt: number, px: number, pz: number): void {
    const h = this.timeHours;
    this.phase = computeDayPhase(h);
    this.isNight = h >= 19.0 || h < 5.8;

    let nightFactor = 0;
    if (h >= 17.6) nightFactor = smoothstep(17.6, 19.2, h);
    else if (h <= 6.6) nightFactor = 1.0 - smoothstep(5.2, 6.6, h);

    if (Math.abs(nightFactor - this._lastNightEmissive) > 0.005) {
      this._lastNightEmissive = nightFactor;
      setNightEmissive(nightFactor);
    }

    this._weatherState.wetness = this.wetness;
    stepWeatherState(this._weatherState, this.weather, dt);
    this.wetness = this._weatherState.wetness;

    const wb = this._weatherState.blend;
    applySkyAndLighting(
      {
        scene: this.scene, renderer: this.renderer, hemiLight: this.hemiLight,
        sun: this.sun, bounceLight: this.bounceLight, shadowExtent: this._shadowExtent,
        skyDome: this.skyDome, clouds: this.clouds,
        skyUniforms: this.skyUniforms, cloudUniforms: this.cloudUniforms,
      },
      h, nightFactor, wb, this._weatherState.lightningIntensity, this._elapsed, px, pz
    );

    animateOceanWater(
      this._oceanHandles, dt, this._elapsed, wb.windSpeed, wb.cloudDarken, nightFactor, this.getLightingInfo()
    );
    updateRainUniforms(
      this.rainMesh, this._rainUniforms, wb, this._weatherState.lightningIntensity, nightFactor, this._elapsed, px, pz
    );
    maybeBakePmremEnvironment(this._pmrem, this.scene, this.skyUniforms, h, wb.cloudDarken, nightFactor);
  }

  update(dt: number, px = 0, pz = 0): void {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    this._frameCount++;
    this._elapsed += safeDt;

    if (this.timeSpeed !== 0 && safeDt > 0) {
      this.timeHours = (this.timeHours + safeDt * this.timeSpeed * 0.15) % 24;
      if (this.timeHours < 0) this.timeHours += 24;
    }

    this._applyAtmosphere(safeDt, px, pz);
  }

  setTimeOfDay(hours: number): void {
    const h = Number(hours);
    if (!Number.isFinite(h)) return;
    this.timeHours = ((h % 24) + 24) % 24;
    this._applyAtmosphere(0, this.skyDome.position.x, this.skyDome.position.z);
  }

  setTimeSpeed(mult: number): void {
    const m = Number(mult);
    this.timeSpeed = Number.isFinite(m) ? m : 0;
  }

  setWeather(mode: string): void {
    const m: WeatherMode = VALID_WEATHERS.has(mode) ? (mode as WeatherMode) : "clear";
    this.weather = m;
    if (this._frameCount < 3) {
      this._weatherState.blend = { ...WEATHER_PRESETS[m] };
      this.wetness = WEATHER_PRESETS[m].targetWetness;
      this._weatherState.wetness = this.wetness;
      this._applyAtmosphere(0, this.skyDome.position.x, this.skyDome.position.z);
    }
  }

  getState(): EnvironmentState {
    return {
      timeHours: this.timeHours,
      phase: this.phase,
      weather: this.weather,
      wetness: this.wetness,
      isNight: this.isNight,
    };
  }

  getLightingInfo(): EnvironmentLightingInfo {
    const fog = this.scene.fog instanceof THREE.Fog ? this.scene.fog : null;
    return {
      sunDir: this.skyUniforms.uSunDir.value,
      moonDir: this.skyUniforms.uMoonDir.value,
      sunColor: this.skyUniforms.uSunColor.value,
      zenithColor: this.skyUniforms.uZenithColor.value,
      horizonColor: this.skyUniforms.uHorizonColor.value,
      fogColor: fog ? fog.color : this.skyUniforms.uHorizonColor.value,
      fogNear: fog ? fog.near : 400,
      fogFar: fog ? fog.far : 2400,
      nightFactor: Math.max(0, this._lastNightEmissive),
      overcast: this._weatherState.blend.cloudDarken,
      wetness: this.wetness,
      windSpeed: this._weatherState.blend.windSpeed,
      elapsed: this._elapsed,
      lightning: this._weatherState.lightningIntensity,
    };
  }

  dispose(): void {
    disposePmremState(this._pmrem, this.scene);
    this._oceanHandles.waterMat?.dispose();
    this._oceanHandles.foamMat?.dispose();
    this._oceanHandles.seawallMat?.dispose();
  }
}
