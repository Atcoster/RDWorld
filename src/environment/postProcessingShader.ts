import * as THREE from "three";

export const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVeil: { value: 0.0 },
    uSunColor: { value: new THREE.Color(0xfff3de) },
    uNightFactor: { value: 0.0 },
    uOvercast: { value: 0.0 },
    uSharpen: { value: 0.16 },
    uMicroAO: { value: 0.24 },
    uVignette: { value: 0.13 },
    uVibrance: { value: 0.11 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform vec2 uSunScreenPos;
    uniform float uSunVeil;
    uniform vec3 uSunColor;
    uniform float uNightFactor;
    uniform float uOvercast;
    uniform float uSharpen;
    uniform float uMicroAO;
    uniform float uVignette;
    uniform float uVibrance;

    varying vec2 vUv;

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 c = base.rgb;
      const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

      // Subtle 4-tap Contrast-Adaptive Sharpening + diagonal cavity micro-AO (60 FPS safe)
      if (uSharpen > 0.001 || uMicroAO > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;

        if (uSharpen > 0.001) {
          vec3 mn = min(min(n, s), min(e, w));
          vec3 mx = max(max(n, s), max(e, w));
          mn = min(mn, c);
          mx = max(mx, c);
          vec3 blur = 0.25 * (n + s + e + w);
          vec3 detail = c - blur;
          vec3 contrastSpan = mx - mn;
          vec3 weight = clamp(1.0 - contrastSpan * 1.4, 0.15, 1.0);
          c = clamp(c + detail * (uSharpen * 1.50) * weight, mn * 0.96, mx * 1.04);
        }

        if (uMicroAO > 0.001) {
          vec2 dOff = uTexelSize * 2.25;
          vec3 nw = texture2D(tDiffuse, vUv + vec2(-dOff.x, dOff.y)).rgb;
          vec3 ne = texture2D(tDiffuse, vUv + vec2(dOff.x, dOff.y)).rgb;
          vec3 sw = texture2D(tDiffuse, vUv + vec2(-dOff.x, -dOff.y)).rgb;
          vec3 se = texture2D(tDiffuse, vUv + vec2(dOff.x, -dOff.y)).rgb;
          float wideLuma = dot((nw + ne + sw + se) * 0.25, LUMA);
          float curLuma = dot(c, LUMA);
          float cavity = clamp((wideLuma - curLuma) * smoothstep(0.05, 0.36, wideLuma), 0.0, 0.18);
          c *= 1.0 - cavity * uMicroAO * 1.45;
        }
      }

      // Subtle horizontal anamorphic-inspired bloom streak on bright HDR solar/glass highlights
      vec3 hStreak = vec3(0.0);
      float streakScale = (1.0 - uOvercast * 0.65) * 0.11;
      for (int i = 1; i <= 2; i++) {
        float off = float(i) * 2.5 * uTexelSize.x;
        vec3 tL = texture2D(tDiffuse, vUv - vec2(off, 0.0)).rgb;
        vec3 tR = texture2D(tDiffuse, vUv + vec2(off, 0.0)).rgb;
        float wL = smoothstep(0.84, 0.99, dot(tL, LUMA));
        float wR = smoothstep(0.84, 0.99, dot(tR, LUMA));
        hStreak += (tL * wL + tR * wR) * (1.0 / float(i));
      }
      c += hStreak * mix(vec3(1.0), uSunColor, 0.45) * streakScale;

      // Soft screen-space solar atmospheric veil when looking toward the sun
      if (uSunVeil > 0.001) {
        vec2 aspectFix = vec2(uTexelSize.y / max(uTexelSize.x, 1e-6), 1.0);
        float d = length((vUv - uSunScreenPos) * aspectFix);
        float veil = exp(-d * 3.4) * 0.14 + exp(-d * 10.0) * 0.16;
        c += uSunColor * veil * uSunVeil;
      }

      // ACES-inspired filmic split-tone grade + golden-hour highlight warmth + soft shoulder
      float luma = dot(c, LUMA);
      float dayClean = (1.0 - uNightFactor * 0.78) * (1.0 - uOvercast * 0.55);
      float goldenWarm = clamp((uSunColor.r - uSunColor.b) * 2.4, 0.0, 1.0) * dayClean;
      vec3 shadowTint = mix(vec3(1.0), vec3(0.970, 0.992, 1.035), dayClean);
      vec3 warmGold = mix(vec3(1.030, 1.008, 0.966), vec3(1.065, 1.012, 0.925), goldenWarm);
      vec3 highTint = mix(vec3(1.0), warmGold, dayClean);
      float hiMask = smoothstep(0.20, 0.80, luma);
      c *= mix(shadowTint, highTint, hiMask);

      // Gentle filmic highlight shoulder + S-curve micro-contrast
      vec3 over = max(c - 0.82, vec3(0.0));
      c = c - over * 0.22 / (1.0 + over);
      vec3 sCurve = c * c * (3.0 - 2.0 * c);
      c = mix(c, sCurve, mix(0.12, 0.05, uOvercast));

      // Smart vibrance (lifts muted tones without clipping saturated primaries)
      float maxC = max(c.r, max(c.g, c.b));
      float minC = min(c.r, min(c.g, c.b));
      float sat = maxC - minC;
      float vibAmt = uVibrance * (1.0 - uOvercast * 0.45) * (1.0 - clamp(sat * 1.4, 0.0, 1.0));
      float postLuma = dot(c, LUMA);
      c = mix(vec3(postLuma), c, 1.0 + vibAmt);

      // Subtle cinematic edge vignette
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.18, 0.78, r2) * uVignette;
      c *= vig;

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), base.a);
    }
  `,
};
