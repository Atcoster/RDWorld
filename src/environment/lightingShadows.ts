import * as THREE from "three";
import { lerpNum, sampleSkyKey, smoothstep } from "./presets.ts";
import type { CloudUniforms, SkyUniforms, WeatherPreset } from "./types.ts";

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _whiteCol = new THREE.Color(0xffffff);
const _flashCol = new THREE.Color(0xdbe8ff);
const _stormFogCol = new THREE.Color(0x525d6b);
const _stormNightFogCol = new THREE.Color(0x101722);
const _lightDir = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _lightRight = new THREE.Vector3();
const _lightUp = new THREE.Vector3();
const _snapTarget = new THREE.Vector3();

const _nightFillCol = new THREE.Color(0x28436e);
const _bounceCol = new THREE.Color();

export interface LightingTargets {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer | null;
  hemiLight: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  shadowExtent: number;
  skyDome: THREE.Mesh;
  clouds: THREE.Mesh;
  skyUniforms: SkyUniforms;
  cloudUniforms: CloudUniforms;
}

export function applySkyAndLighting(
  targets: LightingTargets,
  hours: number,
  nightFactor: number,
  wb: WeatherPreset,
  lightningIntensity: number,
  elapsed: number,
  px: number,
  pz: number
): void {
  // Tropical Santo Domingo solar arc (18.47° N):
  // Rises East (+X) around 6:00, high zenith slightly south (+Z) at 12:30, sets West (-X) around 18:30
  const sunAngle = ((hours - 6.0) / 12.0) * Math.PI;
  const sinA = Math.sin(sunAngle);
  const cosA = Math.cos(sunAngle);
  const sunDir = targets.skyUniforms.uSunDir.value;
  sunDir.set(cosA * 0.94, sinA * 0.94, 0.28 + Math.abs(sinA) * 0.10).normalize();

  // Moon arc opposite sun
  const moonDir = targets.skyUniforms.uMoonDir.value;
  moonDir.set(-sunDir.x * 0.85, Math.max(-0.95, -sunDir.y * 0.85 + 0.12), -0.35).normalize();

  const { k0, k1, t } = sampleSkyKey(hours);

  const zenCol = targets.skyUniforms.uZenithColor.value;
  zenCol.copy(_cA.setHex(k0.zen)).lerp(_cB.setHex(k1.zen), t);

  const horCol = targets.skyUniforms.uHorizonColor.value;
  horCol.copy(_cA.setHex(k0.hor)).lerp(_cB.setHex(k1.hor), t);

  const gndCol = targets.skyUniforms.uGroundColor.value;
  gndCol.copy(_cA.setHex(k0.gnd)).lerp(_cB.setHex(k1.gnd), t);

  const sunCol = targets.skyUniforms.uSunColor.value;
  sunCol.copy(_cA.setHex(k0.sun)).lerp(_cB.setHex(k1.sun), t);

  // Blend horizon/fog color toward tropical rain/storm mist
  const mistBase = _cA.copy(_stormFogCol).lerp(_stormNightFogCol, nightFactor);
  horCol.lerp(mistBase, wb.fogMix * 0.72);
  zenCol.lerp(mistBase, wb.fogMix * 0.65);

  if (targets.scene.background instanceof THREE.Color) {
    targets.scene.background.copy(horCol);
  }
  if (targets.scene.fog instanceof THREE.Fog) {
    targets.scene.fog.color.copy(horCol);
    targets.scene.fog.near = wb.fogNear;
    targets.scene.fog.far = wb.fogFar;
  }

  // Update Sky Dome uniforms
  targets.skyUniforms.uSunVisibility.value = smoothstep(-0.08, 0.14, sunDir.y);
  targets.skyUniforms.uStarVisibility.value = smoothstep(0.35, 0.92, nightFactor);
  targets.skyUniforms.uOvercast.value = wb.cloudDarken;
  targets.skyUniforms.uLightning.value = lightningIntensity;
  targets.skyUniforms.uTime.value = elapsed;

  // Update Cloud Dome uniforms
  targets.cloudUniforms.uTime.value = elapsed * (0.7 + wb.windSpeed * 0.45);
  targets.cloudUniforms.uCoverage.value = wb.cloudCoverage;
  targets.cloudUniforms.uOpacity.value = wb.cloudOpacity;
  targets.cloudUniforms.uLightning.value = lightningIntensity;

  const cLight = targets.cloudUniforms.uCloudLight.value;
  const cShadow = targets.cloudUniforms.uCloudShadow.value;
  cLight.copy(sunCol).lerp(_whiteCol, 0.35 * (1 - nightFactor));
  cLight.multiplyScalar(lerpNum(1.0, 0.36, wb.cloudDarken) * lerpNum(1.0, 0.24, nightFactor));
  cShadow.copy(zenCol).lerp(horCol, 0.45);
  cShadow.multiplyScalar(lerpNum(0.88, 0.32, wb.cloudDarken));

  // Hemisphere Light (trimmed ~18% so daytime surfaces aren't washed out with PMREM IBL)
  const hSky = targets.hemiLight.color;
  hSky.copy(_cA.setHex(k0.hSky)).lerp(_cB.setHex(k1.hSky), t);
  hSky.lerp(mistBase, wb.fogMix * 0.5);
  const hGnd = targets.hemiLight.groundColor;
  hGnd.copy(_cA.setHex(k0.hGnd)).lerp(_cB.setHex(k1.hGnd), t);
  targets.hemiLight.intensity =
    lerpNum(k0.hInt, k1.hInt, t) * 0.82 * wb.hemiAtten + lightningIntensity * 1.1;

  // Directional Sun/Moon Light
  const useMoon = sunDir.y < 0.04;
  if (useMoon) {
    _lightDir.copy(moonDir);
    if (_lightDir.y < 0.22) {
      _lightDir.y = 0.22;
      _lightDir.normalize();
    }
  } else {
    _lightDir.copy(sunDir);
    if (_lightDir.y < 0.16) {
      _lightDir.y = 0.16;
      _lightDir.normalize();
    }
  }

  const baseSunInt = lerpNum(k0.sInt, k1.sInt, t);
  targets.sun.color.copy(sunCol);
  if (lightningIntensity > 0.05) {
    targets.sun.color.lerp(_flashCol, lightningIntensity * 0.75);
  }
  targets.sun.intensity =
    baseSunInt * (useMoon ? 1.0 - wb.cloudDarken * 0.55 : wb.sunAtten) +
    lightningIntensity * 3.2;

  // Texel-snapped directional shadow camera following player
  const shadowMapSize = Math.max(1024, targets.sun.shadow.mapSize.x || 2048);
  const texelSize = (targets.shadowExtent * 2) / shadowMapSize;
  _lightRight.crossVectors(_upVec, _lightDir);
  if (_lightRight.lengthSq() < 1e-5) _lightRight.set(1, 0, 0);
  else _lightRight.normalize();
  _lightUp.crossVectors(_lightDir, _lightRight).normalize();

  const projR = px * _lightRight.x + pz * _lightRight.z;
  const projU = px * _lightUp.x + pz * _lightUp.z;
  const projF = px * _lightDir.x + pz * _lightDir.z;

  const snappedR = Math.round(projR / texelSize) * texelSize;
  const snappedU = Math.round(projU / texelSize) * texelSize;

  _snapTarget
    .set(0, 0, 0)
    .addScaledVector(_lightRight, snappedR)
    .addScaledVector(_lightUp, snappedU)
    .addScaledVector(_lightDir, projF);

  targets.sun.target.position.set(_snapTarget.x, 0, _snapTarget.z);
  targets.sun.position.set(
    _snapTarget.x + _lightDir.x * 360,
    _lightDir.y * 360,
    _snapTarget.z + _lightDir.z * 360
  );
  targets.sun.target.updateMatrixWorld();

  // Indirect bounce fill opposite primary light at ~25° elevation
  const bDirX = -_lightDir.x;
  const bDirZ = -_lightDir.z;
  const bHorLen = Math.hypot(bDirX, bDirZ) || 1;
  const bx = (bDirX / bHorLen) * 0.906;
  const by = 0.422;
  const bz = (bDirZ / bHorLen) * 0.906;
  targets.bounceLight.target.position.set(px, 0, pz);
  targets.bounceLight.position.set(px + bx * 240, by * 240, pz + bz * 240);
  targets.bounceLight.target.updateMatrixWorld();

  _bounceCol.copy(hGnd).lerp(horCol, 0.42);
  _bounceCol.lerp(sunCol, 0.14 * (1 - nightFactor) * (1 - wb.cloudDarken));
  _bounceCol.lerp(_nightFillCol, nightFactor * 0.85);
  targets.bounceLight.color.copy(_bounceCol);
  const dayBounce = lerpNum(0.42, 0.20, wb.cloudDarken);
  targets.bounceLight.intensity = lerpNum(dayBounce, 0.12, nightFactor) + lightningIntensity * 0.45;

  if (targets.renderer) {
    const targetExp = lerpNum(k0.exp, k1.exp, t) * lerpNum(1.0, 0.94, wb.cloudDarken);
    targets.renderer.toneMappingExposure = targetExp;
  }

  targets.skyDome.position.set(px, 0, pz);
  targets.clouds.position.set(px, 0, pz);
}
