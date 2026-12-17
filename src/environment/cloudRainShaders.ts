// DRIFTING CARIBBEAN CUMULUS & CIRRUS CLOUD DOME SHADER (Sun-Marched Beer-Lambert + Silver Lining)
export const CLOUD_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const CLOUD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uCoverage;
  uniform float uOpacity;
  uniform float uLightning;
  uniform vec3 uSunDir;
  uniform vec3 uCloudLight;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunColor;

  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float sampleCumulus(vec2 uv, vec2 drift1, vec2 drift2, float threshold) {
    float n1 = fbm(uv * 1.12 + drift1);
    float n2 = fbm(uv * 2.45 - drift2 + vec2(4.2, 8.7));
    float base = n1 * 0.68 + n2 * 0.32;
    return smoothstep(threshold, threshold + 0.28, base);
  }

  void main() {
    vec3 dir = normalize(vDir);
    if (dir.y < 0.015) discard;

    vec2 uv = dir.xz / (dir.y + 0.14);
    vec2 drift1 = vec2(uTime * 0.016, uTime * 0.006);
    vec2 drift2 = vec2(uTime * 0.009, -uTime * 0.005);

    float threshold = mix(0.64, 0.22, uCoverage);
    float density = sampleCumulus(uv, drift1, drift2, threshold);

    // High-altitude wispy tropical cirrus streaks
    vec2 cirrusUv = vec2(uv.x * 0.55 + uv.y * 0.35, uv.y * 1.85) + drift1 * 0.45;
    float cirrusN = fbm(cirrusUv * 0.85 + vec2(11.3, 5.1));
    float cirrus = smoothstep(0.56, 0.82, cirrusN) * 0.24 * smoothstep(0.05, 0.35, dir.y);

    float horizonFade = smoothstep(0.02, 0.22, dir.y);
    float alpha = clamp(density + cirrus * (1.0 - density), 0.0, 1.0) * horizonFade * uOpacity;
    if (alpha < 0.01) discard;

    // 3-step sun-march for Beer-Lambert self-shadowing & volumetric cumulus relief
    vec3 sunN = normalize(uSunDir);
    vec2 sunStep = normalize(sunN.xz + vec2(1e-5)) * 0.12;
    float shadowAcc = 0.0;
    shadowAcc += sampleCumulus(uv + sunStep * 0.7, drift1, drift2, threshold) * 0.45;
    shadowAcc += sampleCumulus(uv + sunStep * 1.6, drift1, drift2, threshold) * 0.35;
    shadowAcc += sampleCumulus(uv + sunStep * 2.8, drift1, drift2, threshold) * 0.20;

    float transmittance = exp(-shadowAcc * 1.95);
    float powder = 1.0 - exp(-density * 2.2);
    float lightFactor = clamp(mix(0.22, 1.0, transmittance) * (0.68 + 0.42 * powder), 0.0, 1.15);

    vec3 col = mix(uCloudShadow, uCloudLight, lightFactor);
    col = mix(col, mix(uCloudLight, uSunColor, 0.25), cirrus * (1.0 - density) * 0.65);

    // Henyey-Greenstein forward-scattered silver lining near sun
    float sunDot = max(dot(dir, sunN), 0.0);
    float silver = pow(sunDot, 7.0) * (1.0 - density * 0.52) * 0.65 + pow(sunDot, 28.0) * 0.45;
    col += uSunColor * silver * smoothstep(-0.05, 0.15, sunN.y);
    col += vec3(0.76, 0.86, 1.0) * uLightning * (0.45 + 0.55 * density);

    gl_FragColor = vec4(col, alpha);
  }
`;

// GPU-DRIVEN RAIN STREAKS SHADER (Zero per-frame CPU loop!)
export const RAIN_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aEnd;
  uniform vec3 uCenter;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uStreakLen;
  uniform vec2 uWind;
  varying float vAlpha;

  void main() {
    vec3 box = vec3(60.0, 30.0, 60.0);
    vec3 p = position;

    float t = uTime * uSpeed + aPhase * 30.0;
    p.y = mod(p.y - t, box.y);
    p.x += uWind.x * (box.y - p.y) * 0.14;
    p.z += uWind.y * (box.y - p.y) * 0.14;

    vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
    vec3 worldPos = vec3(uCenter.x + rel.x, p.y, uCenter.z + rel.z);

    worldPos += vec3(-uWind.x * 0.14, 1.0, -uWind.y * 0.14) * (aEnd * uStreakLen);

    float edgeDist = length(rel.xz) / (box.x * 0.5);
    float edgeFade = 1.0 - smoothstep(0.65, 1.0, edgeDist);
    float yFade = smoothstep(0.0, 1.2, worldPos.y) * (1.0 - smoothstep(box.y - 4.0, box.y, worldPos.y));
    vAlpha = edgeFade * yFade * mix(0.85, 0.25, aEnd);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

export const RAIN_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float a = vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

// PROCEDURAL PMREM IBL MINI-SCENE SHADER (HDR sky + sun reflection + warm ground bounce)
export const PMREM_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const PMREM_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunVisibility;
  uniform float uOvercast;
  uniform float uNightFactor;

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
      float t = pow(h, 0.48);
      col = mix(uHorizonColor, uZenithColor, t);
      // Soft procedural cloud variation in IBL so glass & water reflect natural sky texture
      vec2 cuv = dir.xz / (h + 0.18);
      float c = smoothstep(0.45, 0.78, noise2(cuv * 1.4) * 0.65 + noise2(cuv * 3.1) * 0.35);
      vec3 cloudGlow = mix(vec3(0.95, 0.97, 1.0), uSunColor, 0.25) * (1.0 - uNightFactor * 0.85);
      col = mix(col, cloudGlow, c * 0.35 * smoothstep(0.04, 0.28, h));
    } else {
      float t = pow(clamp(-h, 0.0, 1.0), 0.44);
      col = mix(uHorizonColor, uGroundColor, t);
    }

    float dayGain = mix(0.52, 0.36, uOvercast);
    float iblGain = mix(dayGain, 0.48, uNightFactor);
    col *= iblGain;

    // Crisp HDR solar reflection lobe for car paint, architectural glass & wet roads
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.985, 0.996, sunDot) * 3.2;
    float sunGlow = pow(sunDot, 9.0) * 0.48;
    float sunVis = uSunVisibility * (1.0 - uOvercast * 0.86) * (1.0 - uNightFactor * 0.94);
    col += uSunColor * (sunDisc + sunGlow) * sunVis * smoothstep(-0.05, 0.06, h);

    // Warm tropical limestone/sand bounce on lower hemisphere
    if (h < 0.0) {
      col += uGroundColor * (0.14 * (1.0 - uNightFactor * 0.85) * smoothstep(0.0, -0.45, h));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;
