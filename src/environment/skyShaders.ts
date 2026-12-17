// SKY DOME SHADER (Rayleigh + Henyey-Greenstein Mie + Azimuthal Horizon + Milky Way Stars)
export const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uSunColor;
  uniform float uSunVisibility;
  uniform float uStarVisibility;
  uniform float uOvercast;
  uniform float uLightning;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x),
          mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
          mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }

  float hgPhase(float cosTheta, float g) {
    float g2 = g * g;
    float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.001);
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunN = normalize(uSunDir);
    float h = dir.y;
    float sunDot = max(dot(dir, sunN), 0.0);

    // Rayleigh vertical sky gradient with Caribbean humid horizon scatter
    vec3 skyCol;
    if (h >= 0.0) {
      float rayleighT = pow(h, 0.48);
      skyCol = mix(uHorizonColor, uZenithColor, rayleighT);

      // Humid tropical lower-troposphere horizon haze band
      float tropBand = exp(-h * 8.5);
      skyCol = mix(skyCol, uHorizonColor * 1.10, tropBand * 0.42);

      // Azimuthal warm sun-side horizon glow vs deep azure anti-solar sky
      vec2 hDir = normalize(dir.xz + vec2(1e-5));
      vec2 hSun = normalize(sunN.xz + vec2(1e-5));
      float azAlign = max(dot(hDir, hSun) * 0.5 + 0.5, 0.0);
      float lowSunWeight = smoothstep(0.65, -0.05, sunN.y);
      float horBand = exp(-h * 5.2);
      vec3 warmHor = mix(uHorizonColor, uSunColor * 1.18, 0.48);
      skyCol = mix(skyCol, warmHor, pow(azAlign, 2.2) * horBand * (0.28 + 0.52 * lowSunWeight) * uSunVisibility * (1.0 - uOvercast * 0.8));
    } else {
      float gndT = pow(clamp(-h, 0.0, 1.0), 0.44);
      skyCol = mix(uHorizonColor, uGroundColor, gndT);
    }

    // Henyey-Greenstein Mie aureole + intense HDR solar corona & disc
    float mieBroad = hgPhase(sunDot, 0.62) * 0.42;
    float mieTight = hgPhase(sunDot, 0.90) * 0.14;
    float corona = pow(sunDot, 128.0) * 0.95;
    float sunDisc = smoothstep(0.99915, 0.99968, sunDot) * 3.85;
    float sunVis = uSunVisibility * (1.0 - uOvercast * 0.88);
    float aboveHor = smoothstep(-0.08, 0.04, h);
    skyCol += uSunColor * (mieBroad + mieTight + corona + sunDisc) * sunVis * aboveHor;

    // Moon disc, cool lunar halo, Milky Way dust & multi-magnitude starfield
    float moonVis = uStarVisibility * (1.0 - uOvercast * 0.86);
    if (moonVis > 0.01 && h > -0.02) {
      float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
      float moonHalo = pow(moonDot, 22.0) * 0.28;
      float moonDisc = smoothstep(0.99945, 0.99976, moonDot) * 1.45;
      skyCol += vec3(0.76, 0.86, 1.0) * (moonHalo + moonDisc) * moonVis;

      if (h > 0.04) {
        float altMask = smoothstep(0.04, 0.30, h);
        // Subtle diagonal Caribbean Milky Way band
        float mwPlane = abs(dot(dir, normalize(vec3(0.55, 0.42, -0.72))));
        float mwBand = exp(-mwPlane * 5.2);
        float mwDust = noise3(dir * 7.5) * 0.6 + noise3(dir * 16.0) * 0.4;
        skyCol += vec3(0.11, 0.15, 0.24) * mwBand * mwDust * 0.22 * altMask * moonVis;

        // Multi-scale crisp circular pinpoint twinkling stars
        vec3 starGrid = dir * 270.0;
        vec3 cell = floor(starGrid);
        vec3 cellDelta = fract(starGrid) - 0.5;
        float rnd = hash31(cell);
        if (rnd > 0.9925) {
          vec3 jitter = (vec3(fract(rnd * 19.3), fract(rnd * 47.7), fract(rnd * 83.1)) - 0.5) * 0.34;
          float starCore = smoothstep(0.28, 0.04, length(cellDelta - jitter));
          float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + fract(rnd * 73.1) * 4.2) + rnd * 60.0);
          float mag = smoothstep(0.9925, 0.9998, rnd);
          vec3 starTint = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.93, 0.82), fract(rnd * 31.7));
          skyCol += starTint * (0.40 + mag * 1.45) * starCore * twinkle * altMask * moonVis;
        }
      }
    }

    // Overcast desaturation / flattening
    float luma = dot(skyCol, vec3(0.299, 0.587, 0.114));
    skyCol = mix(skyCol, vec3(luma) * vec3(0.92, 0.95, 1.0), uOvercast * 0.54);

    // Storm lightning wash
    skyCol += vec3(0.76, 0.86, 1.0) * uLightning * 0.62 * smoothstep(-0.05, 0.35, h);

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;
