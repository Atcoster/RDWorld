import * as THREE from "three";

export interface WorldMacroOptions {
  scale: number;
  amp: number;
  rough: number;
  warm: number;
  isAsphalt?: boolean;
  isGrass?: boolean;
}

const _dummyTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
_dummyTex.needsUpdate = true;

const _sharedAtmosphere = {
  uSunsetSheen: { value: 0.18 },
  uSunSheenCol: { value: new THREE.Color(0xffb46a) },
  uWetness: { value: 0.0 },
};

export function updateMacroAtmosphere(
  sunElev: number,
  wetness: number,
  sunColor: THREE.Color,
  nightFactor: number
): void {
  const golden =
    Math.max(0, Math.min(1, (0.48 - sunElev) / 0.42)) *
    Math.max(0, Math.min(1, (sunElev + 0.06) / 0.14)) *
    (1 - nightFactor);
  _sharedAtmosphere.uSunsetSheen.value = Math.min(1.0, 0.14 + golden * 0.62 + wetness * 0.72);
  _sharedAtmosphere.uWetness.value = Math.max(0, Math.min(1, wetness));
  _sharedAtmosphere.uSunSheenCol.value
    .setHex(0xffbe78)
    .lerp(sunColor, 0.55)
    .multiplyScalar(1 - nightFactor * 0.65);
}

export function setAsphaltAerialMap(mat: THREE.MeshStandardMaterial, tex: THREE.Texture): void {
  const u = mat.userData?.macroUniforms;
  if (!u) return;
  u.uAerialMap.value = tex;
  u.uHasAerialMap.value = 1.0;
}

export function markGrassCc0Ready(mat: THREE.MeshStandardMaterial): void {
  const u = mat.userData?.macroUniforms;
  if (u) u.uGrassLift.value = 1.0;
}

const MACRO_VERT_PARS = /* glsl */ `
  varying vec3 vMacroWp;
`;

const MACRO_VERT_BODY = /* glsl */ `
  vec4 macroWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    macroWp = instanceMatrix * macroWp;
  #endif
  macroWp = modelMatrix * macroWp;
  vMacroWp = macroWp.xyz;
`;

const MACRO_FRAG_PARS = /* glsl */ `
  varying vec3 vMacroWp;
  uniform float uMacroScale;
  uniform float uMacroAmp;
  uniform float uMacroRough;
  uniform float uMacroWarm;
  uniform float uIsAsphalt;
  uniform float uGrassLift;
  uniform float uHasAerialMap;
  uniform sampler2D uAerialMap;
  uniform float uSunsetSheen;
  uniform float uWetness;
  uniform vec3 uSunSheenCol;

  float macroHash2(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float macroNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(macroHash2(i), macroHash2(i + vec2(1.0, 0.0)), u.x),
      mix(macroHash2(i + vec2(0.0, 1.0)), macroHash2(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float macroFbm2(vec2 p) {
    return macroNoise2(p) * 0.65 + macroNoise2(p * 2.13 + vec2(7.4, -5.2)) * 0.35;
  }
`;

const MACRO_COLOR_CHUNK = /* glsl */ `
  #include <color_fragment>
  vec2 mCoord = vMacroWp.xz + vec2(vMacroWp.y * 0.35, -vMacroWp.y * 0.25);
  float mMacro = macroFbm2(mCoord * uMacroScale);
  float mDetail = macroNoise2(mCoord * (uMacroScale * 3.85) + vec2(11.7, -4.3));
  float mBlend = mMacro * 0.72 + mDetail * 0.28;
  diffuseColor.rgb *= mix(1.0 - uMacroAmp, 1.0 + uMacroAmp, mBlend);
  vec3 mWarmTint = mix(vec3(0.955, 0.985, 1.035), vec3(1.045, 1.002, 0.935), mMacro);
  diffuseColor.rgb *= mix(vec3(1.0), mWarmTint, uMacroWarm);
  if (uIsAsphalt > 0.5) {
    if (uHasAerialMap > 0.5) {
      vec3 det = texture2D(uAerialMap, vMacroWp.xz * 0.075).rgb;
      float detLuma = dot(det, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb *= mix(0.84, 1.16, detLuma);
    }
    float aspLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    diffuseColor.rgb = mix(vec3(aspLuma), diffuseColor.rgb, 0.42) * vec3(0.74, 0.76, 0.80);
  }
  if (uGrassLift > 0.5) {
    diffuseColor.rgb *= vec3(1.16, 1.36, 1.02);
  }
`;

const MACRO_ROUGH_CHUNK = /* glsl */ `
  #include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (mDetail - 0.5) * uMacroRough, 0.08, 0.99);
  if (uIsAsphalt > 0.5) {
    float wearMask = smoothstep(0.32, 0.74, mMacro * 0.68 + mDetail * 0.32);
    roughnessFactor = clamp(roughnessFactor - wearMask * 0.16, 0.08, 0.98);
    if (uWetness > 0.01) {
      float puddle = smoothstep(0.46, 0.78, macroFbm2(mCoord * 0.065 + vec2(3.1, -7.4)));
      roughnessFactor = mix(roughnessFactor, 0.06, clamp(uWetness * puddle * 0.92, 0.0, 0.95));
    }
  }
`;

const MACRO_SHEEN_CHUNK = /* glsl */ `
  #include <lights_fragment_end>
  if (uIsAsphalt > 0.5 && uSunsetSheen > 0.01) {
    float ndvAsp = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
    float aspFres = pow(1.0 - ndvAsp, 4.2) * uSunsetSheen;
    float trackPolish = mix(0.42, 1.0, 1.0 - roughnessFactor);
    reflectedLight.indirectSpecular += uSunSheenCol * (0.16 * aspFres * trackPolish);
  }
`;

export function applyWorldMacroBreakup<T extends THREE.MeshStandardMaterial>(
  mat: T,
  opts: WorldMacroOptions
): T {
  const uniforms = {
    uMacroScale: { value: opts.scale },
    uMacroAmp: { value: opts.amp },
    uMacroRough: { value: opts.rough },
    uMacroWarm: { value: opts.warm },
    uIsAsphalt: { value: opts.isAsphalt ? 1.0 : 0.0 },
    uGrassLift: { value: 0.0 },
    uHasAerialMap: { value: 0.0 },
    uAerialMap: { value: _dummyTex },
    uSunsetSheen: _sharedAtmosphere.uSunsetSheen,
    uWetness: _sharedAtmosphere.uWetness,
    uSunSheenCol: _sharedAtmosphere.uSunSheenCol,
  };
  mat.userData = { ...(mat.userData || {}), macroUniforms: uniforms };
  mat.customProgramCacheKey = () => "rdw_world_macro_v3";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${MACRO_VERT_PARS}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${MACRO_VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${MACRO_FRAG_PARS}`)
      .replace("#include <color_fragment>", MACRO_COLOR_CHUNK)
      .replace("#include <roughnessmap_fragment>", MACRO_ROUGH_CHUNK)
      .replace("#include <lights_fragment_end>", MACRO_SHEEN_CHUNK);
  };
  return mat;
}
