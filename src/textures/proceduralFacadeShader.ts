import * as THREE from "three";

export interface FacadeShaderOptions {
  isGlassTower: boolean;
  amp: number;
  rough: number;
  warm: number;
}

const _facadeAtmosphere = {
  uFacadeNight: { value: 0.0 },
  uDuskWarmth: { value: 0.0 },
  uSkyReflectCol: { value: new THREE.Color(0xc2e2f7) },
};

export function updateFacadeShaderAtmosphere(
  nightFactor: number,
  horizonColor: THREE.Color,
  sunColor: THREE.Color,
  sunElev: number
): void {
  const dusk =
    Math.max(0, Math.min(1, (0.32 - sunElev) / 0.26)) *
    Math.max(0, Math.min(1, (sunElev + 0.08) / 0.14));
  _facadeAtmosphere.uFacadeNight.value = nightFactor;
  _facadeAtmosphere.uDuskWarmth.value = Math.max(nightFactor * 0.85, dusk * 0.92);
  _facadeAtmosphere.uSkyReflectCol.value
    .copy(horizonColor)
    .lerp(sunColor, 0.34 * (1 - nightFactor))
    .multiplyScalar(1 - nightFactor * 0.72);
}

const FAC_VERT_PARS = /* glsl */ `
  varying vec3 vFacadeWp;
`;

const FAC_VERT_BODY = /* glsl */ `
  vec4 facWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    facWp = instanceMatrix * facWp;
  #endif
  facWp = modelMatrix * facWp;
  vFacadeWp = facWp.xyz;
`;

const FAC_FRAG_PARS = /* glsl */ `
  varying vec3 vFacadeWp;
  uniform float uFacadeMode;
  uniform float uFacadeAmp;
  uniform float uFacadeRough;
  uniform float uFacadeWarm;
  uniform float uFacadeNight;
  uniform float uDuskWarmth;
  uniform vec3 uSkyReflectCol;

  float facHash2(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float facNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(facHash2(i), facHash2(i + vec2(1.0, 0.0)), u.x),
      mix(facHash2(i + vec2(0.0, 1.0)), facHash2(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
`;

const FAC_COLOR_CHUNK = /* glsl */ `
  #include <color_fragment>
  vec2 fCoord = vFacadeWp.xz + vec2(vFacadeWp.y * 0.32, -vFacadeWp.y * 0.22);
  float fMacro = facNoise2(fCoord * 0.075) * 0.65 + facNoise2(fCoord * 0.21 + 5.3) * 0.35;
  diffuseColor.rgb *= mix(1.0 - uFacadeAmp, 1.0 + uFacadeAmp, fMacro);
  vec3 fWarm = mix(vec3(0.96, 0.985, 1.03), vec3(1.04, 1.002, 0.94), fMacro);
  diffuseColor.rgb *= mix(vec3(1.0), fWarm, uFacadeWarm);

  float isGlassPane = 0.0;
  float mullionMask = 0.0;
  float blindMask = 0.0;
  float litPane = 0.0;
  float paneSeed = 0.5;
  #ifdef USE_MAP
    if (uFacadeMode > 0.5) {
      vec2 bayUv = vMapUv * vec2(4.0, 1.0);
      vec2 cell = fract(bayUv);
      vec2 fw = max(fwidth(bayUv), vec2(0.002));
      float edgeX = 1.0 - smoothstep(0.018, 0.018 + fw.x * 1.5, min(cell.x, 1.0 - cell.x));
      float transY = 1.0 - smoothstep(0.011, 0.011 + fw.y * 1.5, abs(cell.y - 0.31));
      float glassBand = smoothstep(0.14, 0.17, vMapUv.y) * (1.0 - smoothstep(0.85, 0.88, vMapUv.y));
      mullionMask = clamp(edgeX + transY, 0.0, 1.0) * glassBand;
      isGlassPane = glassBand * (1.0 - mullionMask);
      vec2 paneId = floor(bayUv) + floor(vFacadeWp.xz * 0.12);
      paneSeed = facHash2(paneId);
      litPane = step(0.42, facHash2(paneId + vec2(3.7, 9.1)));
      blindMask = step(1.0 - (0.18 + 0.52 * paneSeed), cell.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72 + vec3(0.14, 0.16, 0.19), mullionMask * 0.65);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(0.88, 1.12, blindMask), isGlassPane * 0.42);
    } else {
      float fLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float revealContrast = 1.0 - smoothstep(0.12, 0.36, fLuma) * 0.10;
      diffuseColor.rgb *= mix(0.92, 1.03, smoothstep(0.15, 0.65, fLuma)) * revealContrast;
    }
  #endif
`;

const FAC_ROUGH_CHUNK = /* glsl */ `
  #include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (fMacro - 0.5) * uFacadeRough, 0.035, 0.99);
  if (uFacadeMode > 0.5) {
    roughnessFactor = mix(roughnessFactor, 0.035, isGlassPane);
    roughnessFactor = mix(roughnessFactor, 0.24, mullionMask);
  }
`;

const FAC_METAL_CHUNK = /* glsl */ `
  #include <metalnessmap_fragment>
  if (uFacadeMode > 0.5) {
    metalnessFactor = mix(metalnessFactor, 0.82, isGlassPane);
    metalnessFactor = mix(metalnessFactor, 0.88, mullionMask);
  }
`;

const FAC_EMISSIVE_CHUNK = /* glsl */ `
  #include <emissivemap_fragment>
  float duskLit = max(uFacadeNight, uDuskWarmth * 0.58);
  if (uFacadeMode > 0.5) {
    vec3 warmRoom = mix(vec3(1.0, 0.76, 0.42), vec3(1.0, 0.88, 0.68), fract(paneSeed * 7.3));
    totalEmissiveRadiance += warmRoom * litPane * isGlassPane * (0.45 + 0.55 * (1.0 - blindMask)) * duskLit * 0.85;
  } else if (uDuskWarmth > 0.02) {
    float glassSlot = 1.0 - smoothstep(0.06, 0.16, roughnessFactor);
    totalEmissiveRadiance += vec3(1.0, 0.75, 0.38) * glassSlot * uDuskWarmth * 0.36;
  }
`;

const FAC_LIGHTS_CHUNK = /* glsl */ `
  #include <lights_fragment_end>
  if (uFacadeMode > 0.5 && isGlassPane > 0.01) {
    float gFres = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 3.4) * isGlassPane;
    reflectedLight.indirectSpecular += uSkyReflectCol * (gFres * 0.38);
  }
`;

export function applyProceduralFacadeShader<T extends THREE.MeshStandardMaterial>(
  mat: T,
  opts: FacadeShaderOptions
): T {
  const uniforms = {
    uFacadeMode: { value: opts.isGlassTower ? 1.0 : 0.0 },
    uFacadeAmp: { value: opts.amp },
    uFacadeRough: { value: opts.rough },
    uFacadeWarm: { value: opts.warm },
    uFacadeNight: _facadeAtmosphere.uFacadeNight,
    uDuskWarmth: _facadeAtmosphere.uDuskWarmth,
    uSkyReflectCol: _facadeAtmosphere.uSkyReflectCol,
  };
  mat.userData = { ...(mat.userData || {}), facadeUniforms: uniforms };
  mat.customProgramCacheKey = () => "rdw_proc_facade_v1";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FAC_VERT_PARS}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${FAC_VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FAC_FRAG_PARS}`)
      .replace("#include <color_fragment>", FAC_COLOR_CHUNK)
      .replace("#include <roughnessmap_fragment>", FAC_ROUGH_CHUNK)
      .replace("#include <metalnessmap_fragment>", FAC_METAL_CHUNK)
      .replace("#include <emissivemap_fragment>", FAC_EMISSIVE_CHUNK)
      .replace("#include <lights_fragment_end>", FAC_LIGHTS_CHUNK);
  };
  return mat;
}
