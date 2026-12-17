import { getRoadSurfaceY, getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { distSqPointToSeg, isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import { isPointInOtherRoad, type RoadSpatialGrid } from "./roadClearance.ts";
import { interpRoadLateralY, type RoadCrossHeights } from "./roadElevation.ts";
import type { TileRoad } from "./tileBinaryParser.ts";
import { hash01, type ActiveRoadSeg, type GeomBuf, type OsmCoordNode } from "./worldTypes.ts";

export interface SpeedBumpItem {
  x: number;
  z: number;
  yaw: number;
  width: number;
}

export function pushStopBar(
  whiteMarks: GeomBuf,
  cx: number, cz: number, ux: number, uz: number,
  lat0: number, lat1: number, y: number
): void {
  const nx = -uz, nz = ux;
  const p0x = cx + nx * lat0, p0z = cz + nz * lat0;
  const p1x = cx + nx * lat1, p1z = cz + nz * lat1;
  const fx = ux * 0.21, fz = uz * 0.21;
  whiteMarks.pos.push(
    p0x - fx, y, p0z - fz, p1x - fx, y, p1z - fz, p1x + fx, y, p1z + fz,
    p0x - fx, y, p0z - fz, p1x + fx, y, p1z + fz, p0x + fx, y, p0z + fz
  );
  if (whiteMarks.col) for (let v = 0; v < 6; v++) whiteMarks.col.push(0.96, 0.95, 0.92);
}

export function pushCrosswalk(
  out: number[],
  cx: number, cz: number, ux: number, uz: number,
  halfW: number, y: number
): void {
  const usableW = Math.max(2.0, halfW * 1.72);
  const stripeW = 0.42, gap = 0.48, pitch = stripeW + gap;
  const count = Math.min(14, Math.max(3, Math.floor(usableW / pitch)));
  const span = (count - 1) * pitch;
  const stripeLen = 2.4;
  const nx = -uz, nz = ux;

  for (let s = 0; s < count; s++) {
    const lat = -span * 0.5 + s * pitch;
    const sx = cx + nx * lat, sz = cz + nz * lat;
    const fx = ux * (stripeLen * 0.5), fz = uz * (stripeLen * 0.5);
    const rx = nx * (stripeW * 0.5), rz = nz * (stripeW * 0.5);
    out.push(
      sx - fx - rx, y, sz - fz - rz, sx + fx - rx, y, sz + fz - rz, sx + fx + rx, y, sz + fz + rz,
      sx - fx - rx, y, sz - fz - rz, sx + fx + rx, y, sz + fz + rz, sx - fx + rx, y, sz - fz + rz
    );
  }
}

export function emitSegmentLaneMarkings(
  rd: TileRoad, i: number, n: number,
  ax: number, az: number, bx: number, bz: number,
  dx: number, dz: number, len: number, ux: number, uz: number,
  w: number, cross: RoadCrossHeights, roadOff: number,
  dist: number, rawTotalLen: number, isOneWay: boolean, segOnBridgeOrWater: boolean,
  whiteMarks: GeomBuf, yellowMarks: number[], crosswalks: number[], bumps: SpeedBumpItem[],
  roadGrid: RoadSpatialGrid | null = null,
  isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null = null
): void {
  const mOff = 0.032;
  const dir = { ux, uz };
  const smx = (ax + bx) * 0.5;
  const smz = (az + bz) * 0.5;
  const blockedPt = (px: number, pz: number): boolean =>
    (roadGrid ? isPointInOtherRoad(roadGrid, px, pz, rd.id, 1.8, dir) || isPointInOtherRoad(roadGrid, px, pz, rd.id, 0.75) : false) ||
    Boolean(isOnOtherTileRoad && isOnOtherTileRoad(px, pz, 0.6));
  const segInIntersection = blockedPt(smx, smz) || blockedPt(ax, az) || blockedPt(bx, bz);
  const hasDoubleYellow = !isOneWay && (rd.cls <= 1 || (rd.cls === 2 && w >= 5.2));
  if (hasDoubleYellow && !segInIntersection) {
    const off = 0.15, hw = 0.06;
    for (const sgn of [-1, 1]) {
      const lo = off * sgn;
      const cx0 = -uz * lo, cz0 = ux * lo;
      const ex = -uz * hw, ez = ux * hw;
      const mYA = interpRoadLateralY(lo, w, cross.yAL, cross.yA, cross.yAR) + mOff;
      const mYB = interpRoadLateralY(lo, w, cross.yBL, cross.yB, cross.yBR) + mOff;
      yellowMarks.push(
        ax + cx0 + ex, mYA, az + cz0 + ez, bx + cx0 + ex, mYB, bz + cz0 + ez, bx + cx0 - ex, mYB, bz + cz0 - ez,
        ax + cx0 + ex, mYA, az + cz0 + ez, bx + cx0 - ex, mYB, bz + cz0 - ez, ax + cx0 - ex, mYA, az + cz0 - ez
      );
    }
  }

  if (rd.cls <= 2) {
    const offsets: number[] = [];
    if (!hasDoubleYellow) offsets.push(0);
    if (w >= 5.8) {
      const laneOff = w * 0.48;
      offsets.push(-laneOff, laneOff);
    }
    const step = 6.5, dashLen = 3.0, mw = 0.08;
    for (let oi = 0; oi < offsets.length; oi++) {
      const lo = offsets[oi];
      const oxL = -uz * lo, ozL = ux * lo;
      const laneYA = interpRoadLateralY(lo, w, cross.yAL, cross.yA, cross.yAR) + mOff;
      const laneYB = interpRoadLateralY(lo, w, cross.yBL, cross.yB, cross.yBR) + mOff;
      for (let s0 = dist % step; s0 + 0.4 < dist + len; s0 += step) {
        const t0 = Math.max(0, (s0 - dist) / len);
        const t1 = Math.min(1, (s0 + dashLen - dist) / len);
        if (t1 - t0 < 0.01) continue;
        const m0x = ax + dx * t0 + oxL, m0z = az + dz * t0 + ozL;
        const m1x = ax + dx * t1 + oxL, m1z = az + dz * t1 + ozL;
        const mmx = (m0x + m1x) * 0.5, mmz = (m0z + m1z) * 0.5;
        if (blockedPt(mmx, mmz) || blockedPt(m0x, m0z) || blockedPt(m1x, m1z)) continue;
        const m0y = Math.max(laneYA + (laneYB - laneYA) * t0, getSurfaceY(m0x, m0z) + roadOff + mOff);
        const m1y = Math.max(laneYA + (laneYB - laneYA) * t1, getSurfaceY(m1x, m1z) + roadOff + mOff);
        const ex = -uz * mw, ez = ux * mw;
        whiteMarks.pos.push(
          m0x + ex, m0y, m0z + ez, m1x + ex, m1y, m1z + ez, m1x - ex, m1y, m1z - ez,
          m0x + ex, m0y, m0z + ez, m1x - ex, m1y, m1z - ez, m0x - ex, m0y, m0z - ez
        );
        if (whiteMarks.col) for (let v = 0; v < 6; v++) whiteMarks.col.push(0.95, 0.94, 0.90);
      }
    }
  }

  if (!segOnBridgeOrWater && rd.cls >= 1 && rd.cls <= 3 && rawTotalLen >= 18 && len >= 8.5 && crosswalks.length < 4800) {
    const hasCrossA = !roadGrid || isPointInOtherRoad(roadGrid, ax, az, rd.id, 3.0, dir);
    const hasCrossB = !roadGrid || isPointInOtherRoad(roadGrid, bx, bz, rd.id, 3.0, dir);
    if (i === 0 && hasCrossA) {
      const cwx = ax + ux * 3.8, cwz = az + uz * 3.8;
      pushCrosswalk(crosswalks, cwx, cwz, ux, uz, w, getSurfaceY(cwx, cwz) + roadOff + 0.018);
      if (!isOneWay && w >= 2.6 && len >= 9.0) {
        const sbx = ax + ux * 6.4, sbz = az + uz * 6.4;
        pushStopBar(whiteMarks, sbx, sbz, ux, uz, -w * 0.86, -0.18, getSurfaceY(sbx, sbz) + roadOff + 0.018);
      }
    }
    if (i === n - 2 && hasCrossB) {
      const cwx = bx - ux * 3.8, cwz = bz - uz * 3.8;
      pushCrosswalk(crosswalks, cwx, cwz, ux, uz, w, getSurfaceY(cwx, cwz) + roadOff + 0.018);
      if (w >= 2.6 && len >= 9.0) {
        const sbx = bx - ux * 6.4, sbz = bz - uz * 6.4;
        pushStopBar(whiteMarks, sbx, sbz, ux, uz, isOneWay ? -w * 0.86 : 0.18, w * 0.86, getSurfaceY(sbx, sbz) + roadOff + 0.018);
      }
    }
  }

  if (!segOnBridgeOrWater && !segInIntersection && rd.cls === 4 && len >= 12 && rawTotalLen >= 34 && bumps.length < 14 && hash01((rd.id || 17) + i * 31) < 0.28) {
    bumps.push({ x: (ax + bx) * 0.5, z: (az + bz) * 0.5, yaw: Math.atan2(ux, uz), width: Math.max(3.2, w * 1.85) });
  }
}

export function emitOsmCrossingsAndSignals(
  osmCrossings: OsmCoordNode[], osmSignals: OsmCoordNode[],
  roadSegs: ActiveRoadSeg[], crosswalks: number[], whiteMarks: GeomBuf
): void {
  for (let pass = 0; pass < 2; pass++) {
    const list = pass === 0 ? osmCrossings : osmSignals;
    const isSignalNode = pass === 1;
    for (let i = 0; i < list.length && crosswalks.length < 7200; i++) {
      const pt = list[i];
      if (isWaterSurfaceAt(pt.x, pt.z, 0.5) || isPointInOzamaOrBridgeWorld(pt.x, pt.z, 5.0)) continue;
      let bestSeg: ActiveRoadSeg | null = null;
      let bestD2 = 14 * 14, bestCx = pt.x, bestCz = pt.z;
      for (let s = 0; s < roadSegs.length; s++) {
        const seg = roadSegs[s];
        const res = distSqPointToSeg(pt.x, pt.z, seg.ax, seg.az, seg.bx, seg.bz);
        if (res.d2 < bestD2) { bestD2 = res.d2; bestSeg = seg; bestCx = res.cx; bestCz = res.cz; }
      }
      if (!bestSeg) continue;
      const crossRes = getRoadSurfaceY(bestCx, bestCz, bestSeg.ux, bestSeg.uz, false, bestSeg.cls);
      if (crossRes.elevated) continue;
      const crossSurfY = crossRes.y;
      pushCrosswalk(crosswalks, bestCx, bestCz, bestSeg.ux, bestSeg.uz, bestSeg.w, crossSurfY + 0.185);
      if (isSignalNode && bestSeg.w >= 2.5) {
        const along = (bestCx - bestSeg.ax) * bestSeg.ux + (bestCz - bestSeg.az) * bestSeg.uz;
        const stopY = crossSurfY + bestSeg.roadOff + 0.018;
        if (along >= 3.2) {
          pushStopBar(whiteMarks, bestCx - bestSeg.ux * 2.6, bestCz - bestSeg.uz * 2.6, bestSeg.ux, bestSeg.uz, bestSeg.isOneWay ? -bestSeg.w * 0.86 : 0.18, bestSeg.w * 0.86, stopY);
        }
        if (!bestSeg.isOneWay && bestSeg.len - along >= 3.2) {
          pushStopBar(whiteMarks, bestCx + bestSeg.ux * 2.6, bestCz + bestSeg.uz * 2.6, bestSeg.ux, bestSeg.uz, -bestSeg.w * 0.86, -0.18, stopY);
        }
      }
    }
  }
}
