import * as THREE from "three";
import { loadSunsetSkyTexture } from "../textures/cc0Loader.ts";
import { updateMacroAtmosphere } from "../textures/macroBreakup.ts";
import { updateFacadeShaderAtmosphere } from "../textures/proceduralFacadeShader.ts";
import { PMREM_VERT } from "./cloudRainShaders.ts";
import type { PmremUniforms, SkyUniforms } from "./types.ts";

const _dummySkyTex = new THREE.DataTexture(new Uint8Array([180, 180, 190, 255]), 1, 1);
_dummySkyTex.needsUpdate = true;

const PMREM_HDR_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunVisibility;
  uniform float uOvercast;
  uniform float uNightFactor;
  uniform sampler2D uSunsetSkyMap;
  uniform float uHasSunsetSky;
  uniform float uSunsetBlend;

  varying vec3 vDir;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col;

    if (h >= 0.0) {
      col = mix(uHorizonColor, uZenithColor, pow(h, 0.48));
      vec2 cuv = dir.xz / (h + 0.18);
      float c = smoothstep(0.45, 0.78, noise2(cuv * 1.4) * 0.65 + noise2(cuv * 3.1) * 0.35);
      vec3 cloudGlow = mix(vec3(0.95, 0.97, 1.0), uSunColor, 0.25) * (1.0 - uNightFactor * 0.85);
      col = mix(col, cloudGlow, c * 0.32 * smoothstep(0.04, 0.28, h));

      if (uHasSunsetSky > 0.5 && uSunsetBlend > 0.01) {
        float sunAz = atan(uSunDir.z, uSunDir.x);
        float dirAz = atan(dir.z, dir.x);
        float skyU = fract((dirAz - sunAz) / 6.2831853 + 0.5);
        float skyV = clamp(asin(clamp(h, 0.0, 1.0)) / 1.5707963, 0.002, 0.998);
        vec3 texSky = texture2D(uSunsetSkyMap, vec2(skyU, skyV)).rgb;
        vec3 hdrSky = pow(texSky, vec3(1.18)) * mix(vec3(1.15), uSunColor * 1.28, 0.34);
        col = mix(col, hdrSky, uSunsetBlend * smoothstep(0.0, 0.08, h + 0.03));
      }
    } else {
      col = mix(uHorizonColor, uGroundColor, pow(clamp(-h, 0.0, 1.0), 0.44));
    }

    float dayGain = mix(0.56, 0.36, uOvercast);
    col *= mix(dayGain, 0.48, uNightFactor);

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.985, 0.996, sunDot) * 3.4;
    float sunGlow = pow(sunDot, 9.0) * 0.52;
    float sunVis = uSunVisibility * (1.0 - uOvercast * 0.86) * (1.0 - uNightFactor * 0.94);
    col += uSunColor * (sunDisc + sunGlow) * sunVis * smoothstep(-0.05, 0.06, h);

    if (h < 0.0) {
      col += uGroundColor * (0.14 * (1.0 - uNightFactor * 0.85) * smoothstep(0.0, -0.45, h));
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface PmremHdrUniforms extends PmremUniforms {
  uSunsetSkyMap: { value: THREE.Texture };
  uHasSunsetSky: { value: number };
  uSunsetBlend: { value: number };
}

export interface PmremState {
  pmremGen: THREE.PMREMGenerator | null;
  pmremScene: THREE.Scene | null;
  pmremGeo: THREE.SphereGeometry | null;
  pmremMat: THREE.ShaderMaterial | null;
  pmremUniforms: PmremHdrUniforms | null;
  envRT: THREE.WebGLRenderTarget | null;
  lastEnvBakeMs: number;
  lastEnvHour: number;
  lastEnvOvercast: number;
}

export function createPmremState(renderer: THREE.WebGLRenderer | null): PmremState {
  if (!renderer) {
    return {
      pmremGen: null, pmremScene: null, pmremGeo: null, pmremMat: null,
      pmremUniforms: null, envRT: null, lastEnvBakeMs: -Infinity,
      lastEnvHour: NaN, lastEnvOvercast: NaN,
    };
  }

  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileCubemapShader();
  const pmremUniforms: PmremHdrUniforms = {
    uZenithColor: { value: new THREE.Color(0x1f67bd) },
    uHorizonColor: { value: new THREE.Color(0xc7e3f7) },
    uGroundColor: { value: new THREE.Color(0x7f7b64) },
    uSunColor: { value: new THREE.Color(0xfff3de) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
    uSunVisibility: { value: 1.0 },
    uOvercast: { value: 0.0 },
    uNightFactor: { value: 0.0 },
    uSunsetSkyMap: { value: _dummySkyTex },
    uHasSunsetSky: { value: 0.0 },
    uSunsetBlend: { value: 0.25 },
  };
  const pmremGeo = new THREE.SphereGeometry(20, 24, 16);
  const pmremMat = new THREE.ShaderMaterial({
    vertexShader: PMREM_VERT,
    fragmentShader: PMREM_HDR_FRAG,
    uniforms: pmremUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const pmremScene = new THREE.Scene();
  pmremScene.add(new THREE.Mesh(pmremGeo, pmremMat));

  const state: PmremState = {
    pmremGen, pmremScene, pmremGeo, pmremMat, pmremUniforms, envRT: null,
    lastEnvBakeMs: -Infinity, lastEnvHour: NaN, lastEnvOvercast: NaN,
  };
  loadSunsetSkyTexture((tex) => {
    pmremUniforms.uSunsetSkyMap.value = tex;
    pmremUniforms.uHasSunsetSky.value = 1.0;
    state.lastEnvHour = NaN;
  });
  return state;
}

export function maybeBakePmremEnvironment(
  state: PmremState,
  scene: THREE.Scene,
  skyUniforms: SkyUniforms,
  hour: number,
  overcast: number,
  nightFactor: number
): void {
  const sunElev = skyUniforms.uSunDir.value.y;
  updateFacadeShaderAtmosphere(nightFactor, skyUniforms.uHorizonColor.value, skyUniforms.uSunColor.value, sunElev);
  updateMacroAtmosphere(sunElev, Math.min(1, overcast * 0.65), skyUniforms.uSunColor.value, nightFactor);

  if (!state.pmremGen || !state.pmremScene || !state.pmremUniforms) return;
  const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
  const isInitial = !state.envRT;

  if (!isInitial && !Number.isNaN(state.lastEnvHour)) {
    if (nowMs - state.lastEnvBakeMs < 400) return;
    const rawDh = Math.abs(hour - state.lastEnvHour);
    const deltaHour = Math.min(rawDh, 24 - rawDh);
    const deltaOvercast = Math.abs(overcast - state.lastEnvOvercast);
    if (deltaHour <= 0.35 && deltaOvercast <= 0.15) return;
  }

  const sunsetProx = Math.max(
    Math.max(0, 1 - Math.abs(hour - 17.5) / 1.8),
    Math.max(0, 1 - Math.abs(hour - 6.3) / 1.2)
  );
  state.pmremUniforms.uZenithColor.value.copy(skyUniforms.uZenithColor.value);
  state.pmremUniforms.uHorizonColor.value.copy(skyUniforms.uHorizonColor.value);
  state.pmremUniforms.uGroundColor.value.copy(skyUniforms.uGroundColor.value);
  state.pmremUniforms.uSunColor.value.copy(skyUniforms.uSunColor.value);
  state.pmremUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
  state.pmremUniforms.uSunVisibility.value = skyUniforms.uSunVisibility.value;
  state.pmremUniforms.uOvercast.value = overcast;
  state.pmremUniforms.uNightFactor.value = nightFactor;
  state.pmremUniforms.uSunsetBlend.value =
    (0.20 + sunsetProx * 0.60) * (1 - overcast * 0.65) * (1 - nightFactor * 0.92);

  const nextRT = state.pmremGen.fromScene(state.pmremScene, 0.02, 0.1, 100);
  if (state.envRT) state.envRT.dispose();
  state.envRT = nextRT;
  scene.environment = nextRT.texture;
  state.lastEnvBakeMs = nowMs;
  state.lastEnvHour = hour;
  state.lastEnvOvercast = overcast;
}

export function disposePmremState(state: PmremState, scene: THREE.Scene): void {
  if (state.envRT) { state.envRT.dispose(); state.envRT = null; if (scene) scene.environment = null; }
  if (state.pmremGeo) { state.pmremGeo.dispose(); state.pmremGeo = null; }
  if (state.pmremMat) { state.pmremMat.dispose(); state.pmremMat = null; }
  if (state.pmremGen) { state.pmremGen.dispose(); state.pmremGen = null; }
}
