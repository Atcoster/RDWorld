import * as THREE from "three";
import { WATER_Y } from "../terrain/index.ts";
import {
  OZAMA_EAST_BANK,
  OZAMA_WEST_BANK,
  isPointInsideBridgeOrPier,
} from "../geo/index.ts";
import type { CoastPt } from "./ozamaSeawalls.ts";
import { markKeep } from "./presets.ts";
import type { FoamUniforms } from "./types.ts";

const FOAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FOAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uWindSpeed;
  uniform float uNightFactor;
  uniform float uCloudDarken;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.2);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = p * 2.07 + vec2(13.4, 7.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // vUv.y = 0 at seawall/shore edge, 1 seaward
    float wind = clamp(0.75 + uWindSpeed * 0.35, 0.7, 2.2);
    float distToCam = length(cameraPosition - vWorldPos);
    float distFade = 1.0 - smoothstep(450.0, 1450.0, distToCam);
    if (distFade < 0.01) discard;

    // Two rolling surf swash waves pushing inward toward the seawall
    float wobble = fbm(vec2(vUv.x * 1.6, uTime * 0.14)) * 0.28;
    float wavePhase1 = fract(vUv.y * 1.35 + uTime * 0.24 * wind + wobble);
    float wavePhase2 = fract(vUv.y * 2.15 + uTime * 0.33 * wind + 0.45 - wobble * 0.6);

    float band1 = exp(-pow((wavePhase1 - 0.18) * 6.5, 2.0));
    float band2 = exp(-pow((wavePhase2 - 0.24) * 7.8, 2.0)) * 0.72;
    float shoreHug = exp(-vUv.y * 4.8) * 0.92;

    float lace = fbm(vec2(vUv.x * 6.5 - uTime * 0.08, vUv.y * 7.2 + uTime * 0.18));
    float laceFine = noise2(vec2(vUv.x * 18.0 + uTime * 0.14, vUv.y * 20.0 - uTime * 0.22));
    float bubbles = smoothstep(0.28, 0.72, lace * 0.72 + laceFine * 0.28);

    float seaFade = smoothstep(1.0, 0.14, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
    float alpha = (shoreHug + (band1 + band2) * 0.86) * (0.42 + 0.58 * bubbles) * seaFade;
    alpha *= mix(0.66, 0.84, uCloudDarken) * mix(1.0, 0.32, uNightFactor) * distFade;
    if (alpha < 0.01) discard;

    vec3 foamCol = mix(vec3(0.88, 0.98, 1.0), uSunColor, 0.18 * (1.0 - uCloudDarken));
    foamCol = mix(foamCol, uHorizonColor * 0.88, 0.24 + uCloudDarken * 0.28);
    foamCol *= mix(1.0, 0.22, uNightFactor);

    gl_FragColor = vec4(foamCol, clamp(alpha, 0.0, 0.85));
  }
`;

export function buildShorelineFoam(
  rawCoastPts: CoastPt[]
): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; uniforms: FoamUniforms } | null {
  const pos: number[] = [];
  const uv: number[] = [];

  const pushRibbon = (
    pts: ReadonlyArray<readonly number[]>,
    offsetFn: (ux: number, uz: number) => [number, number],
    width: number,
    minZ: number,
    maxZ: number,
    skipPiers: boolean
  ) => {
    let accDist = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1];
      const bx = pts[i + 1][0], bz = pts[i + 1][1];
      if ((az < minZ && bz < minZ) || (az > maxZ && bz > maxZ)) continue;
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) continue;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      if (skipPiers && isPointInsideBridgeOrPier(mx, mz, 2.0, { bridges: false, piers: true })) continue;

      const [nx, nz] = offsetFn(dx / len, dz / len);
      const u0 = accDist / 32;
      accDist += len;
      const u1 = accDist / 32;

      const a0x = ax + nx * 0.35, a0z = az + nz * 0.35;
      const a1x = ax + nx * (0.35 + width), a1z = az + nz * (0.35 + width);
      const b0x = bx + nx * 0.35, b0z = bz + nz * 0.35;
      const b1x = bx + nx * (0.35 + width), b1z = bz + nz * (0.35 + width);

      pos.push(a0x, 0, a0z, a1x, 0, a1z, b1x, 0, b1z);
      pos.push(a0x, 0, a0z, b1x, 0, b1z, b0x, 0, b0z);
      uv.push(u0, 0, u0, 1, u1, 1, u0, 0, u1, 1, u1, 0);
    }
  };

  const coastPairs = rawCoastPts.map((p) => [p.x, p.z]);
  pushRibbon(coastPairs, () => [0, 1], 14.0, -10000, 10000, false);
  pushRibbon(OZAMA_WEST_BANK, (ux, uz) => [uz, -ux], 5.5, -1060, 450, true);
  pushRibbon(OZAMA_EAST_BANK, (ux, uz) => [-uz, ux], 5.5, -1060, 310, true);

  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();

  const uniforms: FoamUniforms = {
    uTime: { value: 0 },
    uWindSpeed: { value: 1.0 },
    uNightFactor: { value: 0 },
    uCloudDarken: { value: 0 },
    uSunColor: { value: new THREE.Color(0xfff2db) },
    uHorizonColor: { value: new THREE.Color(0xc2e0f6) },
  };

  const foamMat = markKeep(
    new THREE.ShaderMaterial({
      vertexShader: FOAM_VERT,
      fragmentShader: FOAM_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const foamMesh = markKeep(new THREE.Mesh(geo, foamMat));
  foamMesh.name = "ShorelineSurfFoam";
  foamMesh.position.y = WATER_Y + 0.04;
  return { mesh: foamMesh, mat: foamMat, uniforms };
}
