import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import { getLandSurfaceY } from "../terrain/index.ts";
import { pushQuad } from "./buildingHeightStyle.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import type { GeomBuf } from "./worldTypes.ts";

function pushBoxUv(
  buf: GeomBuf, cx: number, cy: number, cz: number,
  w: number, h: number, d: number,
  ux: number, uz: number, nx: number, nz: number,
  cr: number, cg: number, cb: number, uvScale = 0.28
): void {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const x0 = cx - ux * hw - nx * hd, z0 = cz - uz * hw - nz * hd;
  const x1 = cx + ux * hw - nx * hd, z1 = cz + uz * hw - nz * hd;
  const x2 = cx + ux * hw + nx * hd, z2 = cz + uz * hw + nz * hd;
  const x3 = cx - ux * hw + nx * hd, z3 = cz - uz * hw + nz * hd;
  const y0 = cy - hh, y1 = cy + hh;
  pushQuad(buf, x0, y1, z0, x1, y1, z1, x2, y1, z2, x3, y1, z3, 0, 0, w * uvScale, d * uvScale, cr * 1.04, cg * 1.04, cb * 1.02);
  pushQuad(buf, x3, y0, z3, x2, y0, z2, x2, y1, z2, x3, y1, z3, 0, 0, w * uvScale, h * uvScale, cr * 0.88, cg * 0.88, cb * 0.86);
  pushQuad(buf, x1, y0, z1, x0, y0, z0, x0, y1, z0, x1, y1, z1, 0, 0, w * uvScale, h * uvScale, cr * 0.84, cg * 0.84, cb * 0.82);
  pushQuad(buf, x0, y0, z0, x3, y0, z3, x3, y1, z3, x0, y1, z0, 0, 0, d * uvScale, h * uvScale, cr * 0.91, cg * 0.91, cb * 0.89);
  pushQuad(buf, x2, y0, z2, x1, y0, z1, x1, y1, z1, x2, y1, z2, 0, 0, d * uvScale, h * uvScale, cr * 0.91, cg * 0.91, cb * 0.89);
}

function appendStairFlights(stepsList: any[], stoneBuf: GeomBuf): void {
  for (let si = 0; si < stepsList.length; si++) {
    const st = stepsList[si];
    const pts = st.pts;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const width = st.width || 3.6;

    for (let pi = 0; pi + 1 < pts.length; pi++) {
      const ax = pts[pi][0], az = pts[pi][1];
      const bx = pts[pi + 1][0], bz = pts[pi + 1][1];
      const dx = bx - ax, dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1.2) continue;
      const ux = dx / segLen, uz = dz / segLen;
      const nx = -uz, nz = ux;
      const yA = getLandSurfaceY(ax, az);
      const yB = getLandSurfaceY(bx, bz);
      const deltaY = Math.abs(yB - yA);
      const numSteps = Math.min(48, Math.max(6, Math.round(Math.max(deltaY, segLen * 0.14) / 0.16)));
      const tread = segLen / numSteps;

      for (let k = 0; k < numSteps; k++) {
        const t = (k + 0.5) / numSteps;
        const sx = ax + dx * t, sz = az + dz * t;
        const stepTop = yA + (yB - yA) * t + 0.12 + (k % 2 === 0 ? 0.01 : 0.0);
        const stepBot = Math.min(yA, yB) - 1.2;
        const hStep = Math.max(0.28, stepTop - stepBot);
        pushBoxUv(stoneBuf, sx, stepBot + hStep * 0.5, sz, tread * 1.06, hStep, width, ux, uz, nx, nz, 0.80, 0.76, 0.68, 0.35);
      }

      const cheekTopA = yA + 0.62, cheekTopB = yB + 0.62, cheekBot = Math.min(yA, yB) - 1.4;
      for (const side of [-1, 1]) {
        const off = (width * 0.5 + 0.20) * side;
        const cx0 = ax + nx * off, cz0 = az + nz * off, cx1 = bx + nx * off, cz1 = bz + nz * off;
        const i0x = cx0 - nx * (0.18 * side), i0z = cz0 - nz * (0.18 * side);
        const i1x = cx1 - nx * (0.18 * side), i1z = cz1 - nz * (0.18 * side);
        const o0x = cx0 + nx * (0.18 * side), o0z = cz0 + nz * (0.18 * side);
        const o1x = cx1 + nx * (0.18 * side), o1z = cz1 + nz * (0.18 * side);
        pushQuad(stoneBuf, i0x, cheekTopA, i0z, i1x, cheekTopB, i1z, o1x, cheekTopB, o1z, o0x, cheekTopA, o0z, 0, 0, segLen * 0.5, 0.2, 0.74, 0.70, 0.62);
        pushQuad(stoneBuf, o0x, cheekBot, o0z, o1x, cheekBot, o1z, o1x, cheekTopB, o1z, o0x, cheekTopA, o0z, 0, 0, segLen * 0.5, 1.0, 0.66, 0.62, 0.55);
        pushQuad(stoneBuf, i1x, cheekBot, i1z, i0x, cheekBot, i0z, i0x, cheekTopA, i0z, i1x, cheekTopB, i1z, 0, 0, segLen * 0.5, 1.0, 0.66, 0.62, 0.55);
      }
    }
  }
}

function appendRetainingWalls(wallsList: any[], tile: ParsedTile, stoneBuf: GeomBuf): void {
  const tx0 = tile.tx * (tile.ts || 400);
  const tz0 = tile.tz * (tile.ts || 400);
  const tx1 = tx0 + (tile.ts || 400);
  const tz1 = tz0 + (tile.ts || 400);

  for (let wi = 0; wi < wallsList.length; wi++) {
    const wObj = wallsList[wi];
    const pts = wObj.pts;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const isCityWall = wObj.kind === "city_wall";
    const isColonialEscarpment = wObj.id === 991001;
    const thick = isCityWall ? 0.95 : 0.70;
    const topExtra = isCityWall ? 2.45 : 0.45;

    for (let pi = 0; pi + 1 < pts.length; pi++) {
      const ax = pts[pi][0], az = pts[pi][1], bx = pts[pi + 1][0], bz = pts[pi + 1][1];
      const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
      // Clip shared multi-tile wall segments so each segment builds once in its owning tile
      if (isColonialEscarpment && (midX < tx0 || midX >= tx1 || midZ < tz0 || midZ >= tz1)) continue;
      const dx = bx - ax, dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.8) continue;
      const ux = dx / segLen, uz = dz / segLen, nx = -uz, nz = ux;
      const spanBand = (px: number, pz: number): [number, number] => {
        const y0 = getLandSurfaceY(px, pz);
        const yL = getLandSurfaceY(px + nx * 8.5, pz + nz * 8.5);
        const yR = getLandSurfaceY(px - nx * 8.5, pz - nz * 8.5);
        return [Math.min(y0, yL, yR), Math.max(y0, yL, yR)];
      };
      const [lowA, highA] = spanBand(ax, az);
      const [lowB, highB] = spanBand(bx, bz);
      const wallBot = Math.min(lowA, lowB) - 1.6;
      const wallTop = Math.max(highA, highB) + topExtra;
      const wallH = Math.max(1.2, wallTop - wallBot);
      const cr = isCityWall ? 0.84 : 0.86, cg = isCityWall ? 0.79 : 0.82, cb = isCityWall ? 0.69 : 0.73;

      pushBoxUv(stoneBuf, midX, wallBot + wallH * 0.5, midZ, segLen + 0.25, wallH, thick, ux, uz, nx, nz, cr, cg, cb, 0.22);
      pushBoxUv(stoneBuf, midX, wallTop + 0.08, midZ, segLen + 0.28, 0.18, thick + 0.22, ux, uz, nx, nz, cr * 1.05, cg * 1.04, cb * 1.02, 0.22);

      // Street View 18.474724 detail: stepped bastion terrace (-625..-540), buttress pilasters (>=-535),
      // and upper stone belvedere cap slab extending west so upper Calle El Conde never leaves a trench behind wall
      if (isColonialEscarpment) {
        const outNx = -uz, outNz = ux;
        const faceSign = outNx >= 0 ? 1 : -1;
        // Upper terrace belvedere cap extending west (-faceSign) behind wall top
        const capW = 3.8;
        pushBoxUv(
          stoneBuf,
          midX - outNx * faceSign * (capW * 0.5 + 0.15),
          wallTop - 0.55,
          midZ - outNz * faceSign * (capW * 0.5 + 0.15),
          segLen + 0.3, 1.35, capW, ux, uz, nx, nz, 0.80, 0.76, 0.67, 0.24
        );
        if (midZ >= -625 && midZ <= -562) {
          const bH = Math.min(3.4, wallH * 0.34);
          pushBoxUv(
            stoneBuf, midX + outNx * faceSign * 0.90, wallBot + bH * 0.5, midZ + outNz * faceSign * 0.90,
            segLen * 0.68, bH, 1.35, ux, uz, nx, nz, 0.82, 0.78, 0.69, 0.24
          );
        } else if (midZ > -540) {
          const nButt = Math.max(2, Math.floor(segLen / 7.2));
          for (let bi = 0; bi < nButt; bi++) {
            const bt = (bi + 0.5) / nButt;
            const px = ax + dx * bt + outNx * faceSign * 0.68;
            const pz = az + dz * bt + outNz * faceSign * 0.68;
            pushBoxUv(
              stoneBuf, px, wallBot + wallH * 0.48, pz,
              0.92, wallH * 0.96, 1.25, ux, uz, nx, nz, 0.85, 0.81, 0.71, 0.24
            );
          }
        }
      }
    }
  }
}

export function buildStepsAndTerraces(tile: ParsedTile, egmFeatures: any): THREE.Group | null {
  if (!egmFeatures) return null;
  const egmKey = `${tile.tx}_${tile.tz}`;
  const stepsList = egmFeatures.stepsByTile?.[egmKey] || [];
  const wallsList = egmFeatures.retainingWallsByTile?.[egmKey] || [];
  if (!stepsList.length && !wallsList.length) return null;

  const pbr = getPBRMaterials();
  const stoneBuf: GeomBuf = { pos: [], col: [], uv: [] };
  appendStairFlights(stepsList, stoneBuf);
  appendRetainingWalls(wallsList, tile, stoneBuf);

  if (!stoneBuf.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(stoneBuf.pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(stoneBuf.col!, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(stoneBuf.uv!, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, pbr.colonialStoneWall || pbr.curb || pbr.sidewalk);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = "tile_steps_and_walls";
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}
