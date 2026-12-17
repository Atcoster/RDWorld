// PHYSICAL CARIBBEAN OCEAN & OZAMA RIVER SHADER (Gerstner Waves, Fresnel, SSS, GGX Glints)
export const WATER_VERT = /* glsl */ `
  attribute vec3 color;
  attribute float aShoreMask;

  uniform float uTime;
  uniform float uWindSpeed;

  varying vec3 vWorldPos;
  varying vec3 vBaseColor;
  varying float vShoreMask;
  varying float vWaveCrest;
  varying vec3 vMacroNormal;

  void addGerstner(
    vec2 dir,
    float steepness,
    float wavelength,
    float speedMul,
    vec2 xz,
    float mask,
    inout vec3 disp,
    inout float dHdx,
    inout float dHdz,
    inout float crestAcc
  ) {
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k) * speedMul;
    float f = k * dot(dir, xz) - c * uTime * k;
    float a = (steepness / k) * mask;
    float s = sin(f);
    float cs = cos(f);

    disp.x += dir.x * (a * cs * 0.55);
    disp.z += dir.y * (a * cs * 0.55);
    disp.y += a * s;

    float wa = steepness * mask;
    dHdx += dir.x * wa * cs;
    dHdz += dir.y * wa * cs;
    crestAcc += max(0.0, s) * mask * steepness;
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec2 xz = worldBase.xz;
    float wind = clamp(0.75 + uWindSpeed * 0.32, 0.7, 2.1);
    float mask = clamp(aShoreMask, 0.0, 1.0);

    vec3 disp = vec3(0.0);
    float dHdx = 0.0;
    float dHdz = 0.0;
    float crest = 0.0;

    addGerstner(normalize(vec2(-0.34, -0.94)), 0.052 * wind, 42.0, 1.0, xz, mask, disp, dHdx, dHdz, crest);
    addGerstner(normalize(vec2(-0.78, -0.62)), 0.045 * wind, 18.0, 1.15, xz, mask, disp, dHdx, dHdz, crest);
    addGerstner(normalize(vec2(0.46, -0.89)), 0.038 * wind, 10.5, 1.25, xz, mask, disp, dHdx, dHdz, crest);
    addGerstner(normalize(vec2(-0.91, 0.41)), 0.028 * wind, 5.2, 1.4, xz, mask, disp, dHdx, dHdz, crest);

    vec3 worldPos = worldBase.xyz + disp;
    vWorldPos = worldPos;
    vBaseColor = color;
    vShoreMask = mask;
    vWaveCrest = clamp(crest * 4.2, 0.0, 1.0);
    vMacroNormal = normalize(vec3(-dHdx, 1.0, -dHdz));

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

export const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uWindSpeed;
  uniform float uCloudDarken;
  uniform float uNightFactor;
  uniform float uLightning;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec3 vBaseColor;
  varying float vShoreMask;
  varying float vWaveCrest;
  varying vec3 vMacroNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  vec2 rippleGrad(vec2 p, float t) {
    vec2 g = vec2(0.0);
    float s1 = sin(p.x * 1.15 + p.y * 0.65 + t * 1.45);
    float c1 = cos(p.x * 1.15 + p.y * 0.65 + t * 1.45);
    g += vec2(1.15, 0.65) * c1 * 0.065;

    float s2 = sin(-p.x * 1.85 + p.y * 1.35 - t * 1.9);
    float c2 = cos(-p.x * 1.85 + p.y * 1.35 - t * 1.9);
    g += vec2(-1.85, 1.35) * c2 * 0.042;

    float s3 = sin(p.x * 3.4 - p.y * 2.9 + t * 2.6 + s1 * 0.6);
    float c3 = cos(p.x * 3.4 - p.y * 2.9 + t * 2.6 + s1 * 0.6);
    g += vec2(3.4, -2.9) * c3 * 0.022;

    vec2 p4 = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 6.4;
    float c4 = cos(p4.x + p4.y * 0.7 - t * 3.4 + s2 * 0.4);
    g += vec2(0.8, 0.6) * c4 * 0.032;
    return g;
  }

  float ggxSpec(vec3 N, vec3 V, vec3 L, float rough) {
    vec3 H = normalize(V + L);
    float ndh = max(dot(N, H), 0.0);
    float ndl = max(dot(N, L), 0.0);
    float a = rough * rough;
    float a2 = a * a;
    float d = (ndh * ndh) * (a2 - 1.0) + 1.0;
    return (a2 / (3.14159265 * d * d + 1e-5)) * ndl;
  }

  void main() {
    vec3 toCam = cameraPosition - vWorldPos;
    float viewDist = length(toCam);
    vec3 V = toCam / max(viewDist, 0.001);

    // Distance-attenuated multi-scale ripple normals (anti-aliased at horizon)
    float wind = clamp(0.75 + uWindSpeed * 0.35, 0.7, 2.2);
    float rippleAtten = exp(-viewDist * 0.0020) * (0.45 + 0.55 * vShoreMask);
    vec2 g1 = rippleGrad(vWorldPos.xz * 0.24, uTime * wind);
    vec2 g2 = rippleGrad(vWorldPos.xz * 0.68 + vec2(14.2, -9.7), uTime * wind * 1.15);
    vec2 grad = (g1 * 0.65 + g2 * 0.45) * (0.65 + 0.35 * wind) * rippleAtten;

    vec3 N = normalize(vMacroNormal + vec3(-grad.x, 0.0, -grad.y));
    float ndv = max(dot(N, V), 0.02);

    // Schlick Fresnel (water F0 = 0.02)
    float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    fresnel = clamp(mix(fresnel, fresnel * 0.85, uCloudDarken * 0.4), 0.02, 0.96);

    // Sky reflection along reflected view vector
    vec3 R = reflect(-V, N);
    float ry = clamp(R.y, 0.0, 1.0);
    vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(ry, 0.52));
    // Subtle reflected sunlit clouds
    vec2 rUv = R.xz / (ry + 0.22);
    float rCloud = smoothstep(0.46, 0.78, noise2(rUv * 1.4 + uTime * 0.012));
    vec3 cloudCol = mix(uHorizonColor, uSunColor, 0.28) * (1.0 - uNightFactor * 0.86);
    skyRefl = mix(skyRefl, cloudCol, rCloud * 0.28 * (1.0 - uCloudDarken * 0.5) * smoothstep(0.03, 0.25, ry));

    // Caribbean body color (shallow turquoise near shore, Beer-Lambert depth darkening at angle)
    float dayScale = mix(1.0, 0.56, uCloudDarken) * mix(1.0, 0.26, uNightFactor);
    vec3 bodyCol = vBaseColor * dayScale;
    bodyCol *= mix(0.62, 1.12, ndv);

    // Subsurface scattering & shallow reef caustics near shoreline
    vec3 sunN = normalize(uSunDir);
    float sunUp = smoothstep(-0.04, 0.20, sunN.y);
    float sssView = pow(clamp(dot(V, -sunN + N * 0.55), 0.0, 1.0), 3.0);
    float sssAmount = (sssView * 0.48 + vWaveCrest * 0.38) * (1.0 - uCloudDarken * 0.7) * sunUp * (1.0 - uNightFactor);
    vec3 sssCol = vec3(0.04, 0.66, 0.58) * mix(vec3(1.0), uSunColor, 0.32);
    bodyCol += sssCol * sssAmount * (0.45 + 0.55 * (1.0 - vShoreMask));
    float shallowGlow = (1.0 - smoothstep(0.0, 0.08, vShoreMask)) * exp(-viewDist * 0.0075);
    if (shallowGlow > 0.005) {
      float c1 = noise2(vWorldPos.xz * 0.34 + vec2(uTime * 0.22, -uTime * 0.16));
      float c2 = noise2(vWorldPos.xz * 0.68 - vec2(uTime * 0.26, uTime * 0.19));
      float caustic = smoothstep(0.46, 0.86, 1.0 - abs(c1 - c2) * 2.4);
      bodyCol += vec3(0.16, 0.56, 0.52) * caustic * shallowGlow * 0.11 * sunUp * (1.0 - uCloudDarken) * (1.0 - uNightFactor);
    }

    vec3 waterCol = mix(bodyCol, skyRefl, fresnel);

    // Dual-lobe GGX sun specular + sunlit diamond wave sparkles
    float roughTight = mix(0.038, 0.18, uCloudDarken);
    float roughBroad = mix(0.22, 0.42, uCloudDarken);
    float glitter = pow(max(dot(N, normalize(V + sunN)), 0.0), 380.0) * (0.4 + 0.6 * noise2(vWorldPos.xz * 1.9 + uTime * 2.1));
    float sunSpec = ggxSpec(N, V, sunN, roughTight) * 0.24 + ggxSpec(N, V, sunN, roughBroad) * 0.14 + glitter * 1.65;
    waterCol += uSunColor * sunSpec * sunUp * (1.0 - uCloudDarken * 0.82) * (1.0 - uNightFactor);

    // Cool lunar water shimmer at night
    if (uNightFactor > 0.05) {
      vec3 moonN = normalize(uMoonDir);
      float moonUp = smoothstep(-0.02, 0.18, moonN.y);
      float moonSpec = ggxSpec(N, V, moonN, 0.075) * 0.16 + ggxSpec(N, V, moonN, 0.26) * 0.08;
      waterCol += vec3(0.72, 0.84, 1.0) * moonSpec * moonUp * uNightFactor * (1.0 - uCloudDarken * 0.75);
    }

    // Procedural wind-driven offshore whitecaps on steep crests
    float capNoise = noise2(vWorldPos.xz * 0.42 + vec2(uTime * 0.25, -uTime * 0.18));
    float capDetail = noise2(vWorldPos.xz * 1.45 - vec2(uTime * 0.38, uTime * 0.22));
    float capMask = smoothstep(0.56, 0.90, vWaveCrest * 0.75 + capNoise * 0.45) * smoothstep(0.35, 0.75, capDetail);
    float capStrength = clamp((uWindSpeed - 0.5) * 0.42, 0.08, 0.65) * vShoreMask * exp(-viewDist * 0.0025);
    vec3 foamCol = mix(uHorizonColor * 0.92, uSunColor, 0.32 * sunUp) * mix(1.0, 0.25, uNightFactor);
    waterCol = mix(waterCol, foamCol, clamp(capMask * capStrength, 0.0, 0.65));

    // Storm lightning sheen
    waterCol += vec3(0.65, 0.78, 1.0) * uLightning * 0.32;

    // Seamless aerial perspective fog into the Caribbean horizon
    float fogFactor = smoothstep(uFogNear, uFogFar, viewDist);
    vec3 fogTarget = mix(uFogColor, mix(uFogColor, uSunColor, 0.18), pow(max(dot(-V, sunN), 0.0), 4.0) * sunUp * 0.5 * (1.0 - uCloudDarken));
    waterCol = mix(waterCol, fogTarget, fogFactor);

    gl_FragColor = vec4(waterCol, 1.0);
  }
`;
