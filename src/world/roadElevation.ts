import { getLandSurfaceY, getRoadSurfaceY } from "../terrain/index.ts";

export interface RoadCrossHeights {
  yA: number;
  yB: number;
  yAL: number;
  yAR: number;
  yBL: number;
  yBR: number;
  elevated: boolean;
}

export function sampleRoadCrossHeights(
  ax: number, az: number, bx: number, bz: number,
  ux: number, uz: number, px: number, pz: number,
  w: number, roadOff: number, isBridgeFlag: boolean, cls: number
): RoadCrossHeights {
  let resA = getRoadSurfaceY(ax, az, ux, uz, isBridgeFlag, cls);
  let resB = getRoadSurfaceY(bx, bz, ux, uz, isBridgeFlag, cls);
  if (resA.elevated !== resB.elevated && Math.abs(resB.y - resA.y) > 2.8) {
    resA = { y: getLandSurfaceY(ax, az), elevated: false };
    resB = { y: getLandSurfaceY(bx, bz), elevated: false };
  }
  if (resA.elevated || resB.elevated) {
    const yA = resA.y + roadOff;
    const yB = resB.y + roadOff;
    return { yA, yB, yAL: yA, yAR: yA, yBL: yB, yBR: yB, elevated: true };
  }

  const gAL = getLandSurfaceY(ax + px, az + pz);
  const gAR = getLandSurfaceY(ax - px, az - pz);
  const gBL = getLandSurfaceY(bx + px, bz + pz);
  const gBR = getLandSurfaceY(bx - px, bz - pz);

  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;
  const bulgeC = Math.max(0, getLandSurfaceY(mx, mz) - (resA.y + resB.y) * 0.5);
  const bulgeL = Math.max(0, getLandSurfaceY(mx + px, mz + pz) - (gAL + gBL) * 0.5);
  const bulgeR = Math.max(0, getLandSurfaceY(mx - px, mz - pz) - (gAR + gBR) * 0.5);

  const maxDrop = Math.min(0.65, w * 0.14);
  const baseA = resA.y + roadOff + bulgeC;
  const baseB = resB.y + roadOff + bulgeC;
  const yAL = Math.max(baseA - maxDrop, gAL + roadOff + bulgeL);
  const yAR = Math.max(baseA - maxDrop, gAR + roadOff + bulgeR);
  const yBL = Math.max(baseB - maxDrop, gBL + roadOff + bulgeL);
  const yBR = Math.max(baseB - maxDrop, gBR + roadOff + bulgeR);

  return {
    yA: Math.max(baseA, (yAL + yAR) * 0.5),
    yB: Math.max(baseB, (yBL + yBR) * 0.5),
    yAL,
    yAR,
    yBL,
    yBR,
    elevated: false,
  };
}

export function interpRoadLateralY(
  lo: number, w: number, yL: number, yC: number, yR: number
): number {
  const hw = Math.max(0.1, w);
  if (lo >= 0) {
    const u = Math.min(1, lo / hw);
    return yC + (yL - yC) * u;
  }
  const u = Math.min(1, -lo / hw);
  return yC + (yR - yC) * u;
}
