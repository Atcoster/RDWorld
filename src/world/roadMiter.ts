import { getBridgeDeckY, getLandSurfaceY, getRoadSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import { clampHalfWidthAgainstBuildings } from "./roadClearance.ts";
import type { Ring2D } from "./worldTypes.ts";

export function subdivideRoadPts(pts: Float32Array, ox: number, oz: number, maxSeg = 4.0): number[] {
  const rawN = pts.length >> 1;
  const out = [pts[0] + ox, pts[1] + oz];
  for (let i = 0; i + 1 < rawN; i++) {
    const ax = pts[i * 2] + ox, az = pts[i * 2 + 1] + oz;
    const bx = pts[(i + 1) * 2] + ox, bz = pts[(i + 1) * 2 + 1] + oz;
    const len = Math.hypot(bx - ax, bz - az);
    if (len > maxSeg) {
      const steps = Math.ceil(len / maxSeg);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        out.push(ax + (bx - ax) * t, az + (bz - az) * t);
      }
    } else {
      out.push(bx, bz);
    }
  }
  return out;
}

export interface MiteredRoadProfile {
  n: number;
  mx: Float32Array;
  mz: Float32Array;
  wL: Float32Array;
  wR: Float32Array;
  yC: Float32Array;
  yL: Float32Array;
  yR: Float32Array;
  elev: Uint8Array;
  segUx: Float32Array;
  segUz: Float32Array;
  segLen: Float32Array;
  totalTurnRad: number;
}

export function computeMiteredRoadProfile(
  wPts: number[],
  baseW: number,
  roadOff: number,
  isBridgeFlag: boolean,
  cls: number,
  bldgFootprints: readonly Ring2D[]
): MiteredRoadProfile {
  const n = wPts.length >> 1;
  const segCount = Math.max(0, n - 1);
  const segUx = new Float32Array(segCount);
  const segUz = new Float32Array(segCount);
  const segLen = new Float32Array(segCount);
  let lastUx = 1, lastUz = 0;
  for (let i = 0; i < segCount; i++) {
    const dx = wPts[(i + 1) * 2] - wPts[i * 2];
    const dz = wPts[(i + 1) * 2 + 1] - wPts[i * 2 + 1];
    const len = Math.hypot(dx, dz);
    segLen[i] = len;
    if (len >= 0.05) { lastUx = dx / len; lastUz = dz / len; }
    segUx[i] = lastUx; segUz[i] = lastUz;
  }

  const mx = new Float32Array(n), mz = new Float32Array(n);
  const baseY = new Float32Array(n), elev = new Uint8Array(n);
  let totalTurnRad = 0;

  for (let i = 0; i < n; i++) {
    const hasIn = i > 0 && segLen[i - 1] >= 0.05;
    const hasOut = i < segCount && segLen[i] >= 0.05;
    const uxIn = hasIn ? segUx[i - 1] : (hasOut ? segUx[i] : 1);
    const uzIn = hasIn ? segUz[i - 1] : (hasOut ? segUz[i] : 0);
    const uxOut = hasOut ? segUx[i] : uxIn;
    const uzOut = hasOut ? segUz[i] : uzIn;

    if (hasIn && hasOut) {
      const dotT = Math.max(-1, Math.min(1, uxIn * uxOut + uzIn * uzOut));
      totalTurnRad += Math.acos(dotT);
    }

    const nLx = -uzIn - uzOut, nLz = uxIn + uxOut;
    const nLen = Math.hypot(nLx, nLz);
    if (nLen > 1e-4) {
      const unx = nLx / nLen, unz = nLz / nLen;
      const proj = Math.max(0.35, unx * (-uzOut) + unz * uxOut);
      const scale = Math.min(1.65, 1 / proj);
      mx[i] = unx * scale; mz[i] = unz * scale;
    } else {
      mx[i] = -uzOut; mz[i] = uxOut;
    }

    let tx = uxIn + uxOut, tz = uzIn + uzOut;
    const tLen = Math.hypot(tx, tz);
    if (tLen > 1e-4) { tx /= tLen; tz /= tLen; }
    else { tx = uxOut; tz = uzOut; }

    const res = getRoadSurfaceY(wPts[i * 2], wPts[i * 2 + 1], tx, tz, isBridgeFlag, cls);
    baseY[i] = res.y;
    elev[i] = res.elevated ? 1 : 0;
  }

  if (!isBridgeFlag) {
    const origElev = elev.slice();
    const origY = baseY.slice();
    for (let i = 0; i < segCount; i++) {
      if (origElev[i] !== origElev[i + 1] && Math.abs(origY[i + 1] - origY[i]) > 2.8) {
        const k = origElev[i] ? i : i + 1;
        elev[k] = 0;
        baseY[k] = getLandSurfaceY(wPts[k * 2], wPts[k * 2 + 1]);
      }
    }
  }

  const wL = new Float32Array(n).fill(baseW);
  const wR = new Float32Array(n).fill(baseW);
  const segBulge = new Float32Array(segCount);

  const clampFloor = cls <= 2 ? Math.min(2.6, baseW) : Math.min(1.6, baseW);
  for (let i = 0; i < segCount; i++) {
    if (segLen[i] < 0.05) continue;
    const ax = wPts[i * 2], az = wPts[i * 2 + 1];
    const bx = wPts[(i + 1) * 2], bz = wPts[(i + 1) * 2 + 1];
    const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
    const segElevated = elev[i] === 1 || elev[i + 1] === 1;
    if (!segElevated) {
      segBulge[i] = Math.max(0, getLandSurfaceY(midX, midZ) - 0.5 * (baseY[i] + baseY[i + 1]));
    }
    const skipClamp =
      isBridgeFlag || segElevated || getBridgeDeckY(midX, midZ, 0.0) !== null ||
      isPointInOzamaOrBridgeWorld(midX, midZ, 5.0) || isWaterSurfaceAt(midX, midZ, 0.5);
    if (!skipClamp && bldgFootprints.length) {
      const clamped = clampHalfWidthAgainstBuildings(ax, az, bx, bz, segUx[i], segUz[i], baseW, bldgFootprints, clampFloor);
      if (clamped.wLeft < wL[i]) wL[i] = clamped.wLeft;
      if (clamped.wLeft < wL[i + 1]) wL[i + 1] = clamped.wLeft;
      if (clamped.wRight < wR[i]) wR[i] = clamped.wRight;
      if (clamped.wRight < wR[i + 1]) wR[i + 1] = clamped.wRight;
    }
  }
  const maxStep = 0.65;
  for (let i = 0; i + 1 < n; i++) {
    if (wL[i + 1] > wL[i] + maxStep) wL[i + 1] = wL[i] + maxStep;
    if (wR[i + 1] > wR[i] + maxStep) wR[i + 1] = wR[i] + maxStep;
  }
  for (let i = n - 2; i >= 0; i--) {
    if (wL[i] > wL[i + 1] + maxStep) wL[i] = wL[i + 1] + maxStep;
    if (wR[i] > wR[i + 1] + maxStep) wR[i] = wR[i + 1] + maxStep;
  }

  const yC = new Float32Array(n), yL = new Float32Array(n), yR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (elev[i] === 1) {
      yC[i] = yL[i] = yR[i] = baseY[i] + roadOff;
      continue;
    }
    const bulge = Math.max(i > 0 ? segBulge[i - 1] : 0, i < segCount ? segBulge[i] : 0);
    const vx = wPts[i * 2], vz = wPts[i * 2 + 1];
    const gL = getLandSurfaceY(vx + mx[i] * wL[i], vz + mz[i] * wL[i]) + roadOff + bulge;
    const gR = getLandSurfaceY(vx - mx[i] * wR[i], vz - mz[i] * wR[i]) + roadOff + bulge;
    const maxDrop = Math.min(0.65, ((wL[i] + wR[i]) * 0.5) * 0.14);
    const baseC = baseY[i] + roadOff + bulge;
    yL[i] = Math.max(baseC - maxDrop, gL);
    yR[i] = Math.max(baseC - maxDrop, gR);
    yC[i] = Math.max(baseC, (yL[i] + yR[i]) * 0.5);
  }

  return { n, mx, mz, wL, wR, yC, yL, yR, elev, segUx, segUz, segLen, totalTurnRad };
}
