import * as THREE from "three";
import { WATER_Y, getLandSurfaceY } from "../terrain/index.ts";
import {
  OZAMA_EAST_BANK,
  OZAMA_WEST_BANK,
  isPointInsideBridgeOrPier,
} from "../geo/index.ts";
import { getPBRMaterials } from "../textures/index.ts";
import { markKeep } from "./presets.ts";

export interface CoastPt {
  x: number;
  z: number;
}

export function buildOzamaSeawalls(
  rawCoastPts: CoastPt[] | null
): { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial } | null {
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];

  const cWaterline = new THREE.Color(0x283029); // wet tidal algae / damp coral limestone splash zone
  const cWallFace = new THREE.Color(0xa09788);  // salt-bleached Dominican coral-limestone seawall
  const cCoping = new THREE.Color(0xd6cfc2);    // sunlit concrete promenade coping cap
  const cParapet = new THREE.Color(0xcfc8ba);   // sculpted Malecon seawall parapet

  const pushTri = (
    p0: number[], p1: number[], p2: number[],
    c0: THREE.Color, c1: THREE.Color, c2: THREE.Color,
    horizUV: boolean
  ) => {
    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    for (const p of [p0, p1, p2]) {
      if (horizUV) uv.push(p[0] * 0.28, p[2] * 0.28);
      else uv.push((p[0] + p[2]) * 0.28, p[1] * 0.36);
    }
  };

  const pushQuadOutward = (
    p0: number[], p1: number[], p2: number[], p3: number[],
    c0: THREE.Color, c1: THREE.Color, c2: THREE.Color, c3: THREE.Color,
    expectDir: number[],
    horizUV = false
  ) => {
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const dot = nx * expectDir[0] + ny * expectDir[1] + nz * expectDir[2];
    if (dot >= 0) {
      pushTri(p0, p1, p2, c0, c1, c2, horizUV);
      pushTri(p0, p2, p3, c0, c2, c3, horizUV);
    } else {
      pushTri(p0, p2, p1, c0, c2, c1, horizUV);
      pushTri(p0, p3, p2, c0, c3, c2, horizUV);
    }
  };

  const addBankWall = (
    bankPts: ReadonlyArray<readonly number[]>,
    isWestBank: boolean,
    stopAfterZ: number,
    minTopH = 2.85,
    checkBridgeCut = true,
    withParapet = false
  ) => {
    if (!Array.isArray(bankPts) || bankPts.length < 2) return;
    for (let i = 0; i < bankPts.length - 1; i++) {
      const ax = bankPts[i][0], az = bankPts[i][1];
      const bx = bankPts[i + 1][0], bz = bankPts[i + 1][1];
      if (az > stopAfterZ && bz > stopAfterZ) continue;
      const dx = bx - ax, dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.8) continue;

      const nSub = Math.max(1, Math.ceil(segLen / 16));
      const ux = dx / segLen, uz = dz / segLen;
      const landX = isWestBank ? -uz : uz;
      const landZ = isWestBank ? ux : -ux;
      const waterX = -landX, waterZ = -landZ;

      for (let s = 0; s < nSub; s++) {
        const t0 = s / nSub, t1 = (s + 1) / nSub;
        const sx0 = ax + dx * t0, sz0 = az + dz * t0;
        const sx1 = ax + dx * t1, sz1 = az + dz * t1;
        const mx = (sx0 + sx1) * 0.5, mz = (sz0 + sz1) * 0.5;

        if (
          checkBridgeCut &&
          (isPointInsideBridgeOrPier(mx, mz, 1.5, { bridges: true, piers: true, seawallMode: true }) ||
            isPointInsideBridgeOrPier(sx0, sz0, 0.5, { bridges: true, piers: true, seawallMode: true }) ||
            isPointInsideBridgeOrPier(sx1, sz1, 0.5, { bridges: true, piers: true, seawallMode: true }))
        ) {
          continue;
        }

        const topY0 = Math.max(minTopH, getLandSurfaceY(sx0 + landX * 6.0, sz0 + landZ * 6.0) + 0.18);
        const topY1 = Math.max(minTopH, getLandSurfaceY(sx1 + landX * 6.0, sz1 + landZ * 6.0) + 0.18);
        const botY = WATER_Y - 2.4;

        const wFoot0 = [sx0 + waterX * 1.8, botY, sz0 + waterZ * 1.8];
        const wFoot1 = [sx1 + waterX * 1.8, botY, sz1 + waterZ * 1.8];
        const topF0 = [sx0, topY0, sz0];
        const topF1 = [sx1, topY1, sz1];
        const topB0 = [sx0 + landX * 4.8, topY0, sz0 + landZ * 4.8];
        const topB1 = [sx1 + landX * 4.8, topY1, sz1 + landZ * 4.8];
        const bFoot0 = [sx0 + landX * 4.8, botY, sz0 + landZ * 4.8];
        const bFoot1 = [sx1 + landX * 4.8, botY, sz1 + landZ * 4.8];

        pushQuadOutward(wFoot0, wFoot1, topF1, topF0, cWaterline, cWaterline, cWallFace, cWallFace, [waterX, 1.0, waterZ]);
        pushQuadOutward(topF0, topF1, topB1, topB0, cCoping, cCoping, cCoping, cCoping, [0, 1, 0], true);
        pushQuadOutward(topB0, topB1, bFoot1, bFoot0, cWallFace, cWallFace, cWaterline, cWaterline, [landX, 0, landZ]);

        // Sculpted Malecon concrete promenade parapet wall along oceanfront coping
        if (withParapet) {
          const pH = 0.82;
          const pW = 0.46;
          const pF0 = [sx0 + landX * 0.12, topY0, sz0 + landZ * 0.12];
          const pF1 = [sx1 + landX * 0.12, topY1, sz1 + landZ * 0.12];
          const pFT0 = [pF0[0], topY0 + pH, pF0[2]];
          const pFT1 = [pF1[0], topY1 + pH, pF1[2]];
          const pB0 = [sx0 + landX * (0.12 + pW), topY0, sz0 + landZ * (0.12 + pW)];
          const pB1 = [sx1 + landX * (0.12 + pW), topY1, sz1 + landZ * (0.12 + pW)];
          const pBT0 = [pB0[0], topY0 + pH, pB0[2]];
          const pBT1 = [pB1[0], topY1 + pH, pB1[2]];

          pushQuadOutward(pF0, pF1, pFT1, pFT0, cWallFace, cWallFace, cParapet, cParapet, [waterX, 0, waterZ]);
          pushQuadOutward(pFT0, pFT1, pBT1, pBT0, cCoping, cCoping, cCoping, cCoping, [0, 1, 0], true);
          pushQuadOutward(pB0, pB1, pBT1, pBT0, cWallFace, cWallFace, cParapet, cParapet, [landX, 0, landZ]);
        }
      }
    }
  };

  addBankWall(OZAMA_WEST_BANK, true, 460.0, 2.85, true, false);
  addBankWall(OZAMA_EAST_BANK, false, 460.0, 2.85, true, false);

  if (Array.isArray(rawCoastPts) && rawCoastPts.length >= 2) {
    const westCoast: number[][] = [];
    const eastCoast: number[][] = [];
    for (let i = 0; i < rawCoastPts.length; i++) {
      const pt = rawCoastPts[i];
      if (pt.x <= 1815) westCoast.push([pt.x, pt.z]);
      else if (pt.x >= 2410) eastCoast.push([pt.x, pt.z]);
    }
    if (westCoast.length >= 2) addBankWall(westCoast, false, 10000, 3.85, false, true);
    if (eastCoast.length >= 2) addBankWall(eastCoast, false, 10000, 3.55, false, false);
  }

  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();

  const stoneMat = getPBRMaterials().colonialStoneWall;
  if (stoneMat.map) stoneMat.map.userData = { ...(stoneMat.map.userData || {}), keep: true };
  if (stoneMat.normalMap) stoneMat.normalMap.userData = { ...(stoneMat.normalMap.userData || {}), keep: true };
  if (stoneMat.roughnessMap) stoneMat.roughnessMap.userData = { ...(stoneMat.roughnessMap.userData || {}), keep: true };

  const mat = markKeep(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stoneMat.map || null,
      normalMap: stoneMat.normalMap || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: stoneMat.roughnessMap || null,
      roughness: 0.90,
      metalness: 0.03,
      vertexColors: true,
    })
  );
  const mesh = markKeep(new THREE.Mesh(geo, mat));
  mesh.name = "OzamaSeawalls";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, mat };
}
