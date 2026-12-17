import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import { getPBRMaterials } from "../textures/index.ts";
import { pushQuad } from "./buildingHeightStyle.ts";
import {
  CAAMANO_MEDIAN_PTS,
  CAAMANO_WEST_CURB_X,
  CLIFF_WALL_PTS,
  addCorridorFoliageAndFlag,
  addMedianUtilityPolesAndCones,
  interpZTable,
} from "./caamanoProps.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import type { GeomBuf } from "./worldTypes.ts";

function buildGrassParkStrip(tz0: number, tz1: number): THREE.Mesh | null {
  const pbr = getPBRMaterials();
  const buf: GeomBuf = { pos: [], col: [], uv: [] };
  const step = 10;
  const zStart = Math.max(-740, tz0);
  const zEnd = Math.min(-240, tz1);
  if (zEnd <= zStart) return null;

  for (let wz = zStart; wz < zEnd; wz += step) {
    const zNext = Math.min(zEnd, wz + step);
    const xW0 = interpZTable(CLIFF_WALL_PTS, wz) - 1.5;
    const xE0 = interpZTable(CAAMANO_WEST_CURB_X, wz) + 0.6;
    const xW1 = interpZTable(CLIFF_WALL_PTS, zNext) - 1.5;
    const xE1 = interpZTable(CAAMANO_WEST_CURB_X, zNext) + 0.6;
    const ySW = getLandSurfaceY(xE0, wz) + 0.055;
    const ySE = getLandSurfaceY(xE1, zNext) + 0.055;
    const yW0 = Math.min(ySW + 0.45, getLandSurfaceY(xW0, wz) + 0.055);
    const yW1 = Math.min(ySE + 0.45, getLandSurfaceY(xW1, zNext) + 0.055);
    pushQuad(
      buf,
      xW0, yW0, wz, xE0, ySW, wz, xE1, ySE, zNext, xW1, yW1, zNext,
      xW0 / 6, wz / 6, xE0 / 6, zNext / 6, 0.34, 0.62, 0.25
    );
  }
  // Upper cliff-top green lawn beside Calle El Conde & oak trees (-550..-350)
  const uStart = Math.max(-550, tz0);
  const uEnd = Math.min(-350, tz1);
  for (let wz = uStart; wz < uEnd; wz += step) {
    const zNext = Math.min(uEnd, wz + step);
    const xE0 = interpZTable(CLIFF_WALL_PTS, wz) - 2.6;
    const xW0 = xE0 - 15.0;
    const xE1 = interpZTable(CLIFF_WALL_PTS, zNext) - 2.6;
    const xW1 = xE1 - 15.0;
    const y0 = getLandSurfaceY((xW0 + xE0) * 0.5, wz) + 0.06;
    const y1 = getLandSurfaceY((xW1 + xE1) * 0.5, zNext) + 0.06;
    pushQuad(
      buf,
      xW0, y0, wz, xE0, y0, wz, xE1, y1, zNext, xW1, y1, zNext,
      xW0 / 6, wz / 6, xE0 / 6, zNext / 6, 0.33, 0.58, 0.25
    );
  }
  if (!buf.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(buf.col!, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv!, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, pbr.grass);
  m.receiveShadow = true;
  m.name = "CaamanoWestGrassStrip";
  return m;
}

function buildCenterMedianAndCrosswalk(tz0: number, tz1: number): THREE.Group | null {
  const pbr = getPBRMaterials();
  const curbBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const grassBuf: GeomBuf = { pos: [], col: [], uv: [] };
  const grp = new THREE.Group();
  const hw = 0.62;

  for (let i = 0; i + 1 < CAAMANO_MEDIAN_PTS.length; i++) {
    const [ax, az] = CAAMANO_MEDIAN_PTS[i];
    const [bx, bz] = CAAMANO_MEDIAN_PTS[i + 1];
    const midZ = (az + bz) * 0.5;
    if (midZ < tz0 || midZ >= tz1) continue;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const subs = Math.max(1, Math.ceil(len / 8));
    const ux = dx / len, uz = dz / len, rx = -uz, rz = ux;

    for (let s = 0; s < subs; s++) {
      const t0 = s / subs, t1 = (s + 1) / subs;
      const sx0 = ax + dx * t0, sz0 = az + dz * t0;
      const sx1 = ax + dx * t1, sz1 = az + dz * t1;
      const smz = (sz0 + sz1) * 0.5;
      // Leave clean pedestrian crosswalk gap around z = -512
      if (smz >= -516 && smz <= -508) continue;
      const y0 = getLandSurfaceY(sx0, sz0), y1 = getLandSurfaceY(sx1, sz1);
      const yTop0 = y0 + 0.17, yTop1 = y1 + 0.17;
      // Top green grass crown
      pushQuad(
        grassBuf,
        sx0 - rx * (hw - 0.12), yTop0 + 0.02, sz0 - rz * (hw - 0.12),
        sx0 + rx * (hw - 0.12), yTop0 + 0.02, sz0 + rz * (hw - 0.12),
        sx1 + rx * (hw - 0.12), yTop1 + 0.02, sz1 + rz * (hw - 0.12),
        sx1 - rx * (hw - 0.12), yTop1 + 0.02, sz1 - rz * (hw - 0.12),
        0, 0, 1, 2, 0.36, 0.65, 0.24
      );
      // Raised concrete curbs along both sides
      pushQuad(curbBuf, sx0 - rx * hw, y0, sz0 - rz * hw, sx1 - rx * hw, y1, sz1 - rz * hw, sx1 - rx * hw, yTop1, sz1 - rz * hw, sx0 - rx * hw, yTop0, sz0 - rz * hw, 0, 0, 2, 0.2, 0.85, 0.80, 0.62);
      pushQuad(curbBuf, sx1 + rx * hw, y1, sz1 + rz * hw, sx0 + rx * hw, y0, sz0 + rz * hw, sx0 + rx * hw, yTop0, sz0 + rz * hw, sx1 + rx * hw, yTop1, sz1 + rz * hw, 0, 0, 2, 0.2, 0.85, 0.80, 0.62);
      pushQuad(curbBuf, sx0 - rx * hw, yTop0, sz0 - rz * hw, sx0 + rx * hw, yTop0, sz0 + rz * hw, sx1 + rx * hw, yTop1, sz1 + rz * hw, sx1 - rx * hw, yTop1, sz1 - rz * hw, 0, 0, 1, 2, 0.82, 0.80, 0.76);
    }
  }

  // Pedestrian Zebra Crosswalk spanning both carriageways at z = -512
  if (-512 >= tz0 && -512 < tz1) {
    const zC = -512.0;
    const yC = getLandSurfaceY(1881.2, zC) + 0.075;
    const stripePos: number[] = [];
    for (let sx = 1865.0; sx <= 1894.0; sx += 1.45) {
      stripePos.push(
        sx, yC, zC - 1.6, sx, yC, zC + 1.6, sx + 0.68, yC, zC + 1.6,
        sx, yC, zC - 1.6, sx + 0.68, yC, zC + 1.6, sx + 0.68, yC, zC - 1.6
      );
    }
    const xg = new THREE.BufferGeometry();
    xg.setAttribute("position", new THREE.Float32BufferAttribute(stripePos, 3));
    xg.computeVertexNormals();
    grp.add(new THREE.Mesh(xg, new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.78 })));
  }

  if (curbBuf.pos.length) {
    const cg = new THREE.BufferGeometry();
    cg.setAttribute("position", new THREE.Float32BufferAttribute(curbBuf.pos, 3));
    cg.setAttribute("color", new THREE.Float32BufferAttribute(curbBuf.col!, 3));
    cg.setAttribute("uv", new THREE.Float32BufferAttribute(curbBuf.uv!, 2));
    cg.computeVertexNormals();
    grp.add(new THREE.Mesh(cg, pbr.curb || pbr.sidewalk));
  }
  if (grassBuf.pos.length) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(grassBuf.pos, 3));
    gg.setAttribute("color", new THREE.Float32BufferAttribute(grassBuf.col!, 3));
    gg.setAttribute("uv", new THREE.Float32BufferAttribute(grassBuf.uv!, 2));
    gg.computeVertexNormals();
    grp.add(new THREE.Mesh(gg, pbr.grass));
  }
  return grp;
}

export function buildCaamanoCorridor(tile: ParsedTile): THREE.Group | null {
  if (tile.tx !== 4 || tile.tz < -2 || tile.tz > -1) return null;
  const tz0 = tile.tz * (tile.ts || 400);
  const tz1 = tz0 + (tile.ts || 400);
  const grp = new THREE.Group();
  grp.name = `caamano_corridor_${tile.tx}_${tile.tz}`;

  const grassStrip = buildGrassParkStrip(tz0, tz1);
  if (grassStrip) grp.add(grassStrip);
  const median = buildCenterMedianAndCrosswalk(tz0, tz1);
  if (median) grp.add(median);
  addMedianUtilityPolesAndCones(grp, tz0, tz1);
  addCorridorFoliageAndFlag(grp, tz0, tz1, tile.tx);
  return grp;
}
