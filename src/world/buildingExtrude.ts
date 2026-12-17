import { getLandSurfaceY } from "../terrain/index.ts";
import { pushBox, pushQuad, pushQuadAO } from "./buildingHeightStyle.ts";
import { hash01, type GeomBuf, type Ring2D } from "./worldTypes.ts";

export interface ExtrudeParams {
  bId: number;
  ring: Ring2D;
  style: string;
  h: number;
  baseY: number;
  gradeY: number;
  wallBot: number;
  wallTop: number;
  tr: number;
  tg: number;
  tb: number;
  trimR: number;
  trimG: number;
  trimB: number;
  shopR: number;
  shopG: number;
  shopB: number;
  hasParapet: boolean;
  parapetH: number;
  parapetThick: number;
  hasPlinth: boolean;
  hasCornice: boolean;
  wantsColonialArcade: boolean;
  wantsShopfront: boolean;
  isZonaColonial: boolean;
  nearParqueColon: boolean;
}

export function extrudeBuildingWallsAndTrim(
  p: ExtrudeParams,
  batch: GeomBuf,
  colonialGroundBuf: GeomBuf,
  shopBuf: GeomBuf,
  trimBuf: GeomBuf
): { longestEdgeLen: number; longestEdgeIdx: number } {
  const { pts, n } = p.ring;
  let longestEdgeLen = 0;
  let longestEdgeIdx = -1;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = pts[i * 2], az = pts[i * 2 + 1];
    const bx = pts[j * 2], bz = pts[j * 2 + 1];
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz);
    if (L < 0.1) continue;
    const ux = dx / L, uz = dz / L;
    const nx = -uz, nz = ux;

    if (L > longestEdgeLen) {
      longestEdgeLen = L;
      longestEdgeIdx = i;
    }

    const yEdgeA = getLandSurfaceY(ax, az);
    const yEdgeB = getLandSurfaceY(bx, bz);
    const edgeBaseY = p.gradeY;
    const edgeSkirtBot = Math.min(yEdgeA, yEdgeB, p.gradeY) - 0.35;
    if (p.gradeY > p.wallBot + 0.5) {
      pushQuadAO(
        trimBuf,
        ax, p.wallBot, az, bx, p.wallBot, bz, bx, p.gradeY, bz, ax, p.gradeY, az,
        0, 0, L / 2, (p.gradeY - p.wallBot) / 2,
        p.trimR * 0.78, p.trimG * 0.77, p.trimB * 0.74, 0.62, 0.94
      );
    }
    pushQuadAO(
      batch,
      ax, p.gradeY, az, bx, p.gradeY, bz, bx, p.wallTop, bz, ax, p.wallTop, az,
      0, 0, L / 4, (p.wallTop - p.gradeY) / 3, p.tr, p.tg, p.tb, 0.86, 1.0
    );

    const isColonialEdge = p.wantsColonialArcade && L >= 2.8;
    if (isColonialEdge) {
      const cAx = ax + nx * 0.03, cAz = az + nz * 0.03;
      const cBx = bx + nx * 0.03, cBz = bz + nz * 0.03;
      pushQuadAO(
        colonialGroundBuf,
        cAx, edgeSkirtBot, cAz, cBx, edgeSkirtBot, cBz, cBx, edgeBaseY + 3.55, cBz, cAx, edgeBaseY + 3.55, cAz,
        0, 0, L / 4, 1, p.tr, p.tg, p.tb, 0.68, 1.0
      );
    }

    const isShopEdge = !isColonialEdge && p.wantsShopfront && L >= 3.2;
    if (isShopEdge) {
      const sAx = ax + nx * 0.03, sAz = az + nz * 0.03;
      const sBx = bx + nx * 0.03, sBz = bz + nz * 0.03;
      pushQuadAO(
        shopBuf,
        sAx, edgeSkirtBot, sAz, sBx, edgeSkirtBot, sBz, sBx, edgeBaseY + 3.4, sBz, sAx, edgeBaseY + 3.4, sAz,
        0, 0, L / 4, 1, p.shopR, p.shopG, p.shopB, 0.68, 1.0
      );
    }

    if (p.hasPlinth && !isShopEdge && !isColonialEdge && L >= 2.0) {
      const pAx = ax + nx * 0.06, pAz = az + nz * 0.06;
      const pBx = bx + nx * 0.06, pBz = bz + nz * 0.06;
      pushQuad(
        trimBuf,
        pAx, edgeSkirtBot, pAz, pBx, edgeSkirtBot, pBz, pBx, edgeBaseY + 0.55, pBz, pAx, edgeBaseY + 0.55, pAz,
        0, 0, L / 2, 0.28, p.trimR * 0.85, p.trimG * 0.84, p.trimB * 0.82
      );
      pushQuad(
        trimBuf,
        ax, edgeBaseY + 0.55, az, pAx, edgeBaseY + 0.55, pAz, pBx, edgeBaseY + 0.55, pBz, bx, edgeBaseY + 0.55, bz,
        0, 0, L / 2, 0.1, p.trimR * 0.92, p.trimG * 0.91, p.trimB * 0.88
      );
    }

    if (p.hasCornice && L >= 2.2) {
      const cAx = ax + nx * 0.17, cAz = az + nz * 0.17;
      const cBx = bx + nx * 0.17, cBz = bz + nz * 0.17;
      const yBot = p.wallTop - 0.36, yTop = p.wallTop + 0.03;
      pushQuad(trimBuf, cAx, yBot, cAz, cBx, yBot, cBz, cBx, yTop, cBz, cAx, yTop, cAz, 0, 0, L / 2, 0.22, p.trimR * 0.94, p.trimG * 0.93, p.trimB * 0.89);
      pushQuad(trimBuf, ax, yTop, az, cAx, yTop, cAz, cBx, yTop, cBz, bx, yTop, bz, 0, 0, L / 2, 0.16, p.trimR * 0.98, p.trimG * 0.97, p.trimB * 0.93);
      pushQuad(trimBuf, cAx, yBot, cAz, ax, yBot, az, bx, yBot, bz, cBx, yBot, cBz, 0, 0, L / 2, 0.16, p.trimR * 0.66, p.trimG * 0.65, p.trimB * 0.63);
      if (p.h >= 24) {
        const midY = p.baseY + Math.floor(p.h * 0.5 / 3.25) * 3.25;
        pushQuad(trimBuf, cAx, midY - 0.25, cAz, cBx, midY - 0.25, cBz, cBx, midY + 0.12, cBz, cAx, midY + 0.12, cAz, 0, 0, L / 2, 0.2, p.trimR * 0.95, p.trimG * 0.94, p.trimB * 0.91);
        pushQuad(trimBuf, ax, midY + 0.12, az, cAx, midY + 0.12, cAz, cBx, midY + 0.12, cBz, bx, midY + 0.12, bz, 0, 0, L / 2, 0.15, p.trimR * 0.97, p.trimG * 0.96, p.trimB * 0.93);
      }
    }

    if (p.hasParapet && L >= 1.2) {
      const py0 = p.wallTop, py1 = p.wallTop + p.parapetH;
      const iAx = ax - nx * p.parapetThick, iAz = az - nz * p.parapetThick;
      const iBx = bx - nx * p.parapetThick, iBz = bz - nz * p.parapetThick;
      pushQuadAO(trimBuf, ax, py0, az, bx, py0, bz, bx, py1, bz, ax, py1, az, 0, 0, L / 2, p.parapetH / 2, p.trimR, p.trimG, p.trimB, 0.88, 0.98);
      pushQuad(trimBuf, iAx, py1, iAz, ax, py1, az, bx, py1, bz, iBx, py1, iBz, 0, 0, L / 2, 0.2, p.trimR * 0.92, p.trimG * 0.91, p.trimB * 0.87);
      pushQuadAO(trimBuf, iBx, py0, iBz, iAx, py0, iAz, iAx, py1, iAz, iBx, py1, iBz, 0, 0, L / 2, p.parapetH / 2, p.trimR * 0.76, p.trimG * 0.75, p.trimB * 0.72, 0.82, 0.95);
    }
  }
  return { longestEdgeLen, longestEdgeIdx };
}

export function emitBuildingBalconiesAndFlags(
  p: ExtrudeParams, longestEdgeIdx: number, longestEdgeLen: number,
  trimBuf: GeomBuf, railBuf: GeomBuf, flagBuf: GeomBuf
): void {
  if (longestEdgeIdx < 0 || longestEdgeLen < 6.5) return;
  const { pts, n } = p.ring;
  const j = (longestEdgeIdx + 1) % n;
  const ax = pts[longestEdgeIdx * 2], az = pts[longestEdgeIdx * 2 + 1];
  const bx = pts[j * 2], bz = pts[j * 2 + 1];
  const ux = (bx - ax) / longestEdgeLen, uz = (bz - az) / longestEdgeLen;
  const nx = -uz, nz = ux;
  const primaryEdgeY = p.gradeY;
  const floorH = p.style === "colonial" ? 3.55 : 3.05;
  const maxBalcFloors = Math.min(5, Math.floor((p.wallTop - primaryEdgeY - 1.4) / floorH));
  const bayCount = Math.min(3, Math.max(1, Math.floor((longestEdgeLen - 2.2) / 5.2)));
  const balcW = Math.min(3.4, (longestEdgeLen - 2.0) / bayCount - 0.8);
  const balcD = 0.82;
  if (balcW < 1.8 || maxBalcFloors < 1) return;

  for (let fl = 1; fl <= maxBalcFloors; fl++) {
    const by = primaryEdgeY + fl * floorH;
    if (by + 1.1 > p.wallTop) break;
    for (let bay = 0; bay < bayCount; bay++) {
      const along = 1.0 + ((bay + 0.5) / bayCount) * (longestEdgeLen - 2.0);
      const cx = ax + ux * along + nx * (balcD * 0.5);
      const cz = az + uz * along + nz * (balcD * 0.5);
      pushBox(trimBuf, cx, by, cz, balcW, 0.14, balcD, ux, uz, nx, nz, p.trimR, p.trimG, p.trimB, true);
      const rh = 0.92;
      const frontX = cx + nx * (balcD * 0.5 - 0.04);
      const frontZ = cz + nz * (balcD * 0.5 - 0.04);
      pushBox(railBuf, frontX, by + rh, frontZ, balcW, 0.06, 0.06, ux, uz, nx, nz, 1, 1, 1, false);
      pushBox(railBuf, frontX, by + rh * 0.55, frontZ, balcW, 0.04, 0.04, ux, uz, nx, nz, 1, 1, 1, false);
      pushBox(railBuf, frontX, by + 0.14, frontZ, balcW, 0.035, 0.035, ux, uz, nx, nz, 1, 1, 1, false);
      const pickets = Math.max(4, Math.floor(balcW / 0.44) + 1);
      for (let pk = 0; pk < pickets; pk++) {
        const off = -balcW * 0.48 + (pk / (pickets - 1)) * (balcW * 0.96);
        pushBox(railBuf, frontX + ux * off, by + rh * 0.5, frontZ + uz * off, 0.04, rh, 0.04, ux, uz, nx, nz, 1, 1, 1, false);
      }
      for (const sgn of [-1, 1]) {
        pushBox(railBuf, cx + ux * (balcW * 0.48 * sgn), by + rh, cz + uz * (balcW * 0.48 * sgn), 0.05, 0.06, balcD, ux, uz, nx, nz, 1, 1, 1, false);
      }
    }
  }

  const wantsFlag = p.isZonaColonial && (p.nearParqueColon ? hash01(p.bId + 773) < 0.72 : hash01(p.bId + 773) < 0.24);
  if (!wantsFlag) return;
  const flagBaseY = primaryEdgeY + floorH + 0.92 - 0.05;
  const along = 1.0 + ((Math.floor(bayCount * 0.5) + 0.5) / bayCount) * (longestEdgeLen - 2.0);
  const baseX = ax + ux * along + nx * (balcD - 0.04), baseZ = az + uz * along + nz * (balcD - 0.04);
  const tipX = baseX + nx * 1.25, tipY = flagBaseY + 0.82, tipZ = baseZ + nz * 1.25;
  const pr = 0.022;
  pushQuad(railBuf, baseX - ux * pr, flagBaseY, baseZ - uz * pr, baseX + ux * pr, flagBaseY, baseZ + uz * pr, tipX + ux * pr, tipY, tipZ + uz * pr, tipX - ux * pr, tipY, tipZ - uz * pr, 0, 0, 1, 1, 1, 1, 1);
  pushQuad(railBuf, baseX, flagBaseY - pr, baseZ, baseX, flagBaseY + pr, baseZ, tipX, tipY + pr, tipZ, tipX, tipY - pr, tipZ, 0, 0, 1, 1, 1, 1, 1);

  const h0X = baseX + (tipX - baseX) * 0.24, h0Y = flagBaseY + (tipY - flagBaseY) * 0.24, h0Z = baseZ + (tipZ - baseZ) * 0.24;
  const midX = (h0X + tipX) * 0.5 + ux * 0.07, midY = (h0Y + tipY) * 0.5, midZ = (h0Z + tipZ) * 0.5 + uz * 0.07;
  const fDrop = 0.66, sway = (hash01(p.bId + 787) < 0.5 ? 1 : -1) * 0.11;
  pushQuad(flagBuf, h0X, h0Y - fDrop, h0Z, midX + ux * sway * 0.6, midY - fDrop, midZ + uz * sway * 0.6, midX, midY, midZ, h0X, h0Y, h0Z, 0, 0, 0.5, 1, 1, 1, 1);
  pushQuad(flagBuf, midX + ux * sway * 0.6, midY - fDrop, midZ + uz * sway * 0.6, tipX + ux * sway, tipY - fDrop, tipZ + uz * sway, tipX - ux * 0.04, tipY, tipZ - uz * 0.04, midX, midY, midZ, 0.5, 0, 1, 1, 1, 1, 1);
}
