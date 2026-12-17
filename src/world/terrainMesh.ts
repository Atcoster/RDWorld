import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { WATER_Y, getHiResElevationBounds, getTerrainY, isOpenWaterChannel } from "../terrain/index.ts";
import { requestTileSatelliteTexture } from "./satelliteImagery.ts";

let _sharedTerrainMat: THREE.MeshStandardMaterial | null = null;

const SAT_VERT_PARS = /* glsl */ `
  attribute vec2 aSatUv;
  attribute float aSatLand;
  varying vec2 vSatUv;
  varying float vSatLand;
`;

const SAT_VERT_BODY = /* glsl */ `
  vSatUv = aSatUv;
  vSatLand = aSatLand;
`;

const SAT_FRAG_PARS = /* glsl */ `
  uniform sampler2D uSatMap;
  uniform float uSatMix;
  varying vec2 vSatUv;
  varying float vSatLand;
`;

const SAT_COLOR_CHUNK = /* glsl */ `
  #include <color_fragment>
  vec4 satSample = texture2D(uSatMap, vSatUv);
  float satBlend = clamp(uSatMix * vSatLand * satSample.a, 0.0, 1.0);
  if (satBlend > 0.001) {
    float microDetail = dot(sampledDiffuseColor.rgb, vec3(0.3333)) * 0.24 + 0.88;
    float edgeContrast = clamp(0.96 + (microDetail - 1.0) * 0.9, 0.84, 1.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, satSample.rgb * edgeContrast, satBlend);
  }
`;

export function getTerrainMaterial(): THREE.MeshStandardMaterial {
  if (!_sharedTerrainMat) {
    const pbr = getPBRMaterials();
    _sharedTerrainMat = new THREE.MeshStandardMaterial({
      map: pbr.urbanGround.map,
      normalMap: pbr.urbanGround.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbr.urbanGround.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: 3,
      polygonOffsetUnits: 4,
    });
  }
  return _sharedTerrainMat;
}

function createTileTerrainMaterial(ox: number, oz: number, ts: number): THREE.MeshStandardMaterial {
  const pbr = getPBRMaterials();
  const uniforms = {
    uSatMap: { value: null as THREE.Texture | null },
    uSatMix: { value: 0.0 },
  };
  const sat = requestTileSatelliteTexture(ox, oz, ts, () => {
    uniforms.uSatMix.value = 1.0;
  });
  uniforms.uSatMap.value = sat.texture;
  if (sat.isLoaded()) uniforms.uSatMix.value = 1.0;

  const mat = new THREE.MeshStandardMaterial({
    map: pbr.urbanGround.map,
    normalMap: pbr.urbanGround.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: pbr.urbanGround.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  mat.customProgramCacheKey = () => "rdw_sat_terrain_v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSatMap = uniforms.uSatMap;
    shader.uniforms.uSatMix = uniforms.uSatMix;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${SAT_VERT_PARS}`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n${SAT_VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SAT_FRAG_PARS}`)
      .replace("#include <color_fragment>", SAT_COLOR_CHUNK);
  };
  return mat;
}

export function buildTileTerrain(ox: number, oz: number, ts = 400): THREE.Mesh {
  const hi = getHiResElevationBounds();
  const isInnerCore = ox + ts >= 200 && ox <= 2800 && oz + ts >= -1600 && oz <= 600;
  const isHiDem = hi.ready && ox + ts >= hi.minX && ox <= hi.maxX && oz + ts >= hi.minZ && oz <= hi.maxZ;
  const isUrbanHiTile = ox + ts >= -6400 && ox <= 3800 && oz + ts >= -2800 && oz <= 3200;
  const segs = isInnerCore ? 80 : isHiDem || isUrbanHiTile ? 48 : 32;
  const cols = segs + 1;
  const step = ts / segs;
  const count = cols * cols;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const satUv = new Float32Array(count * 2);
  const satLand = new Float32Array(count);

  let idx = 0;
  for (let iz = 0; iz <= segs; iz++) {
    const wz = oz + iz * step;
    for (let ix = 0; ix <= segs; ix++) {
      const wx = ox + ix * step;
      const inWater = isOpenWaterChannel(wx, wz, 0.0);
      let y = getTerrainY(wx, wz);
      if (!inWater && y < WATER_Y + 0.55) y = WATER_Y + 0.55;
      if (inWater && y > WATER_Y - 0.8) y = WATER_Y - 0.8;
      pos[idx * 3] = wx;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = wz;
      uv[idx * 2] = wx / 16;
      uv[idx * 2 + 1] = wz / 16;
      satUv[idx * 2] = (wx - ox) / ts;
      satUv[idx * 2 + 1] = 1 - (wz - oz) / ts;

      const macro =
        Math.sin(wx * 0.031 + wz * 0.019) * 0.032 +
        Math.cos(wx * 0.073 - wz * 0.061) * 0.020;

      if (inWater) {
        satLand[idx] = 0.0;
        const nearBank = !isOpenWaterChannel(wx, wz, -12.0);
        if (nearBank) {
          col[idx * 3] = 0.36;
          col[idx * 3 + 1] = 0.38;
          col[idx * 3 + 2] = 0.34;
        } else {
          const depthT = Math.min(1, (WATER_Y - y) / 3.5);
          col[idx * 3] = 0.09 - depthT * 0.05;
          col[idx * 3 + 1] = 0.22 - depthT * 0.11;
          col[idx * 3 + 2] = 0.23 - depthT * 0.09;
        }
      } else if (isOpenWaterChannel(wx, wz, 22.0) && wz > 400) {
        satLand[idx] = 0.55;
        const lawnWave = Math.sin(wx * 0.048) * Math.cos(wz * 0.052);
        const greenShift = lawnWave > 0 ? lawnWave * 0.065 : 0;
        col[idx * 3] = 0.65 - greenShift * 0.65 + macro;
        col[idx * 3 + 1] = 0.68 + greenShift * 0.45 + macro;
        col[idx * 3 + 2] = 0.56 - greenShift * 0.70 + macro * 0.8;
      } else if (isOpenWaterChannel(wx, wz, 14.0)) {
        satLand[idx] = 0.35;
        col[idx * 3] = 0.70 + macro;
        col[idx * 3 + 1] = 0.68 + macro;
        col[idx * 3 + 2] = 0.58 + macro * 0.8;
      } else {
        satLand[idx] = 0.94;
        const elevTint = Math.min(0.10, (y - WATER_Y) * 0.0018);
        col[idx * 3] = 0.60 + elevTint * 0.35 + macro;
        col[idx * 3 + 1] = 0.59 + elevTint * 0.30 + macro;
        col[idx * 3 + 2] = 0.52 + elevTint * 0.22 + macro * 0.8;
      }
      idx++;
    }
  }

  const indices: number[] = [];
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = (iz + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geom.setAttribute("aSatUv", new THREE.BufferAttribute(satUv, 2));
  geom.setAttribute("aSatLand", new THREE.BufferAttribute(satLand, 1));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, createTileTerrainMaterial(ox, oz, ts));
  mesh.receiveShadow = true;
  mesh.name = "tile_terrain";
  return mesh;
}
