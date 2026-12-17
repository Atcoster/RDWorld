import * as THREE from "three";
import { WATER_Y } from "../terrain/index.ts";
import { COASTLINE_POINTS } from "../geo/index.ts";
import { buildRiverGeometry } from "./ozamaRiver.ts";
import { buildOzamaSeawalls, type CoastPt } from "./ozamaSeawalls.ts";
import { markKeep } from "./presets.ts";
import { buildShorelineFoam } from "./shorelineFoam.ts";
import type { EnvironmentLightingInfo, OceanHandles, WaterUniforms } from "./types.ts";
import { WATER_FRAG, WATER_VERT } from "./waterShader.ts";

function subdivideCoastline(pts: CoastPt[], maxSegLen: number): CoastPt[] {
  const out: CoastPt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    out.push(a);
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist > maxSegLen && Math.abs(a.x) < 12000 && Math.abs(b.x) < 12000) {
      const steps = Math.min(24, Math.ceil(dist / maxSegLen));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
  }
  if (pts.length > 0) out.push(pts[pts.length - 1]);
  return out;
}

export function buildCaribbeanSeaAndOzama(): OceanHandles {
  const group = markKeep(new THREE.Group());
  group.name = "MarCaribeAndOzama";

  const rawPts: CoastPt[] =
    Array.isArray(COASTLINE_POINTS) && COASTLINE_POINTS.length >= 2
      ? COASTLINE_POINTS
      : [
          { x: -16000, z: 3800 }, { x: -4000, z: 1600 }, { x: 0, z: 880 },
          { x: 2000, z: 460 }, { x: 16000, z: 680 },
        ];

  const baseCoast: CoastPt[] = [
    { x: rawPts[0].x - 16000, z: rawPts[0].z + 250 },
    ...rawPts,
    { x: rawPts[rawPts.length - 1].x + 16000, z: rawPts[rawPts.length - 1].z + 180 },
  ];
  const coast = subdivideCoastline(baseCoast, 36);

  const bands = [
    { dz: 0,     mask: 0.0,  col: new THREE.Color(0x4ad2d8) },
    { dz: 14,    mask: 0.25, col: new THREE.Color(0x22bcc9) },
    { dz: 42,    mask: 0.70, col: new THREE.Color(0x119bb5) },
    { dz: 110,   mask: 1.0,  col: new THREE.Color(0x0b78a0) },
    { dz: 260,   mask: 1.0,  col: new THREE.Color(0x085585) },
    { dz: 680,   mask: 1.0,  col: new THREE.Color(0x053a68) },
    { dz: 2200,  mask: 1.0,  col: new THREE.Color(0x042952) },
    { dz: 24000, mask: 1.0,  col: new THREE.Color(0x031d3d) },
  ];

  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const shore: number[] = [];
  const uvScale = 1 / 52;

  for (let b = 0; b < bands.length - 1; b++) {
    const b0 = bands[b];
    const b1 = bands[b + 1];
    for (let i = 0; i < coast.length - 1; i++) {
      const pA = coast[i], pB = coast[i + 1];
      const ax0 = pA.x, az0 = pA.z + b0.dz, bx0 = pB.x, bz0 = pB.z + b0.dz;
      const ax1 = pA.x, az1 = pA.z + b1.dz, bx1 = pB.x, bz1 = pB.z + b1.dz;

      pos.push(ax0, 0, az0, ax1, 0, az1, bx1, 0, bz1);
      pos.push(ax0, 0, az0, bx1, 0, bz1, bx0, 0, bz0);
      col.push(
        b0.col.r, b0.col.g, b0.col.b, b1.col.r, b1.col.g, b1.col.b, b1.col.r, b1.col.g, b1.col.b,
        b0.col.r, b0.col.g, b0.col.b, b1.col.r, b1.col.g, b1.col.b, b0.col.r, b0.col.g, b0.col.b
      );
      uv.push(
        ax0 * uvScale, az0 * uvScale, ax1 * uvScale, az1 * uvScale, bx1 * uvScale, bz1 * uvScale,
        ax0 * uvScale, az0 * uvScale, bx1 * uvScale, bz1 * uvScale, bx0 * uvScale, bz0 * uvScale
      );
      shore.push(b0.mask, b1.mask, b1.mask, b0.mask, b1.mask, b0.mask);
    }
  }

  const riverGeo = buildRiverGeometry(uvScale);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("aShoreMask", new THREE.Float32BufferAttribute(shore, 1));
  geo.computeVertexNormals();

  const waterUniforms: WaterUniforms = {
    uTime: { value: 0 },
    uWindSpeed: { value: 1.0 },
    uCloudDarken: { value: 0 },
    uNightFactor: { value: 0 },
    uLightning: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(0xfff2db) },
    uMoonDir: { value: new THREE.Vector3(-0.4, -0.85, -0.3).normalize() },
    uZenithColor: { value: new THREE.Color(0x1652a8) },
    uHorizonColor: { value: new THREE.Color(0xc2e0f6) },
    uFogColor: { value: new THREE.Color(0xc2e0f6) },
    uFogNear: { value: 380 },
    uFogFar: { value: 2600 },
  };

  const waterMat = markKeep(
    new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: waterUniforms,
    })
  );

  const baseMesh = markKeep(new THREE.Mesh(geo, waterMat));
  baseMesh.position.y = WATER_Y;
  group.add(baseMesh);

  if (riverGeo) {
    const riverMesh = markKeep(new THREE.Mesh(riverGeo, waterMat));
    riverMesh.position.y = WATER_Y + 0.005;
    group.add(riverMesh);
  }

  const seawallRes = buildOzamaSeawalls(rawPts);
  if (seawallRes) group.add(seawallRes.mesh);

  const foamRes = buildShorelineFoam(rawPts);
  if (foamRes) group.add(foamRes.mesh);

  return {
    group,
    waterMat,
    waterUniforms,
    foamMat: foamRes ? foamRes.mat : null,
    foamUniforms: foamRes ? foamRes.uniforms : null,
    seawallMat: seawallRes ? seawallRes.mat : null,
  };
}

export function animateOceanWater(
  ocean: OceanHandles,
  _dt: number,
  elapsed: number,
  windSpeed: number,
  cloudDarken: number,
  nightFactor: number,
  lighting?: EnvironmentLightingInfo
): void {
  if (ocean.waterUniforms) {
    const u = ocean.waterUniforms;
    u.uTime.value = elapsed;
    u.uWindSpeed.value = windSpeed;
    u.uCloudDarken.value = cloudDarken;
    u.uNightFactor.value = nightFactor;
    if (lighting) {
      u.uLightning.value = lighting.lightning;
      u.uSunDir.value.copy(lighting.sunDir);
      u.uSunColor.value.copy(lighting.sunColor);
      u.uMoonDir.value.copy(lighting.moonDir);
      u.uZenithColor.value.copy(lighting.zenithColor);
      u.uHorizonColor.value.copy(lighting.horizonColor);
      u.uFogColor.value.copy(lighting.fogColor);
      u.uFogNear.value = lighting.fogNear;
      u.uFogFar.value = lighting.fogFar;
    }
  }
  if (ocean.foamUniforms) {
    const fu = ocean.foamUniforms;
    fu.uTime.value = elapsed;
    fu.uWindSpeed.value = windSpeed;
    fu.uNightFactor.value = nightFactor;
    fu.uCloudDarken.value = cloudDarken;
    if (lighting) {
      fu.uSunColor.value.copy(lighting.sunColor);
      fu.uHorizonColor.value.copy(lighting.horizonColor);
    }
  }
}
