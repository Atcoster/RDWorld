import { getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import { isPointInBuildings, isPointInOtherRoad, type RoadSpatialGrid } from "./roadClearance.ts";
import type { MiteredRoadProfile } from "./roadMiter.ts";
import type { TileRoad } from "./tileBinaryParser.ts";
import { hash01, type GeomBuf, type Ring2D } from "./worldTypes.ts";

export function pushCurbPiece(
  curb: GeomBuf,
  a1x: number, a1z: number, b1x: number, b1z: number,
  a2x: number, a2z: number, b2x: number, b2z: number,
  len: number,
  swYInA: number, swYInB: number, swYOutA: number, swYOutB: number,
  ir: number, ig: number, ib: number
): void {
  const y0InA = swYInA - 0.16, y0InB = swYInB - 0.16;
  const y0OutA = swYOutA - 1.60, y0OutB = swYOutB - 1.60;
  curb.pos.push(
    a1x, y0InA, a1z, b1x, y0InB, b1z, b1x, swYInB, b1z,
    a1x, y0InA, a1z, b1x, swYInB, b1z, a1x, swYInA, a1z
  );
  if (curb.col) for (let v = 0; v < 6; v++) curb.col.push(ir, ig, ib);
  curb.pos.push(
    b2x, y0OutB, b2z, a2x, y0OutA, a2z, a2x, swYOutA, a2z,
    b2x, y0OutB, b2z, a2x, swYOutA, a2z, b2x, swYOutB, b2z
  );
  if (curb.col) for (let v = 0; v < 6; v++) curb.col.push(0.84, 0.83, 0.80);
  curb.uv?.push(
    0, 0, len / 2, 0, len / 2, 0.14, 0, 0, len / 2, 0.14, 0, 0.14,
    0, 0, len / 2, 0, len / 2, 0.14, 0, 0, len / 2, 0.14, 0, 0.14
  );
}

function isSidewalkPieceBlocked(
  grid: RoadSpatialGrid | null,
  isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null,
  footprints: readonly Ring2D[],
  roadId: number,
  a1x: number, a1z: number, b1x: number, b1z: number,
  a2x: number, a2z: number, b2x: number, b2z: number
): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(b1x - a1x, b1z - a1z) / 2.0));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const ix = a1x + (b1x - a1x) * t, iz = a1z + (b1z - a1z) * t;
    const ox = a2x + (b2x - a2x) * t, oz = a2z + (b2z - a2z) * t;
    const samples: ReadonlyArray<[number, number]> = [[ix, iz], [(ix + ox) * 0.5, (iz + oz) * 0.5], [ox, oz]];
    for (let k = 0; k < samples.length; k++) {
      const [px, pz] = samples[k];
      if (grid && isPointInOtherRoad(grid, px, pz, roadId, 0.85)) return true;
      if (isOnOtherTileRoad && isOnOtherTileRoad(px, pz, 0.75)) return true;
      if (footprints.length && isPointInBuildings(px, pz, footprints, 0.12)) return true;
    }
  }
  return false;
}

export function emitRoadSidewalksAndCurbs(
  rd: TileRoad,
  wPts: number[],
  prof: MiteredRoadProfile,
  baseW: number,
  sidewalkW: number,
  totalLen: number,
  isBridgeFlag: boolean,
  walk: GeomBuf,
  curb: GeomBuf,
  roadGrid: RoadSpatialGrid | null = null,
  bldgFootprints: readonly Ring2D[] = [],
  isOnOtherTileRoad: ((wx: number, wz: number, margin: number) => boolean) | null = null
): void {
  if (rd.cls < 1 || rd.cls > 4 || baseW < 2.0 || totalLen < 16 || isBridgeFlag) return;
  if (rd.cls === 1 && totalLen < 28) return;
  if (prof.totalTurnRad > 2.0 && totalLen < 50) return;

  const n = prof.n;
  const segCount = Math.max(0, n - 1);
  if (!segCount) return;
  const sides = rd.cls === 4 && baseW < 3.5 ? [hash01((rd.id || 1) + 7) < 0.5 ? 1 : -1] : [1, -1];
  const ok = new Uint8Array(segCount);

  for (let si = 0; si < sides.length; si++) {
    const side = sides[si];
    ok.fill(0);
    const miterScale = (i: number): number => {
      const mLen = Math.hypot(prof.mx[i], prof.mz[i]);
      if (mLen <= 1.55 || mLen < 1e-4) return 1;
      return 1.55 / mLen;
    };
    const cornerXZ = (i: number, distOff: number): [number, number] => {
      const s = miterScale(i) * distOff * side;
      return [wPts[i * 2] + prof.mx[i] * s, wPts[i * 2 + 1] + prof.mz[i] * s];
    };
    if (Boolean(rd.flags & 1) && rd.cls <= 2 && roadGrid) {
      let medianHits = 0, medianProbes = 0;
      for (let i = 0; i < segCount; i++) {
        if (prof.segLen[i] < 0.05) continue;
        medianProbes++;
        const wProbe = (side > 0 ? prof.wL[i] : prof.wR[i]) + 7.0;
        const [px, pz] = cornerXZ(i, wProbe);
        if (isPointInOtherRoad(roadGrid, px, pz, rd.id, 6.5)) medianHits++;
      }
      if (medianProbes > 0 && medianHits >= medianProbes * 0.5) continue;
    }

    for (let i = 0; i < segCount; i++) {
      const len = prof.segLen[i];
      if (len < 0.05 || prof.elev[i] || prof.elev[i + 1]) continue;
      const ax = wPts[i * 2], az = wPts[i * 2 + 1];
      const bx = wPts[(i + 1) * 2], bz = wPts[(i + 1) * 2 + 1];
      const smx = (ax + bx) * 0.5, smz = (az + bz) * 0.5;
      if (isPointInOzamaOrBridgeWorld(smx, smz, 5.0) || isWaterSurfaceAt(smx, smz, 0.5)) continue;

      const wA = side > 0 ? prof.wL[i] : prof.wR[i];
      const wB = side > 0 ? prof.wL[i + 1] : prof.wR[i + 1];
      const [a1x, a1z] = cornerXZ(i, wA + 0.08);
      const [a2x, a2z] = cornerXZ(i, wA + sidewalkW);
      const [b1x, b1z] = cornerXZ(i + 1, wB + 0.08);
      const [b2x, b2z] = cornerXZ(i + 1, wB + sidewalkW);
      if (
        !isSidewalkPieceBlocked(
          roadGrid, isOnOtherTileRoad, bldgFootprints, rd.id,
          a1x, a1z, b1x, b1z, a2x, a2z, b2x, b2z
        )
      ) {
        ok[i] = 1;
      }
    }

    let sDist = 0;
    let i = 0;
    while (i < segCount) {
      if (!ok[i]) { sDist += prof.segLen[i++]; continue; }
      const runStart = i;
      let runLen = 0;
      while (i < segCount && ok[i]) { runLen += prof.segLen[i++]; }
      const runEnd = i;
      if (runLen < 8.5) { sDist += runLen; continue; }

      for (let k = runStart; k < runEnd; k++) {
        const len = prof.segLen[k];
        const wA = side > 0 ? prof.wL[k] : prof.wR[k];
        const wB = side > 0 ? prof.wL[k + 1] : prof.wR[k + 1];
        const [a1x, a1z] = cornerXZ(k, wA + 0.08);
        const [a2x, a2z] = cornerXZ(k, wA + sidewalkW);
        const [b1x, b1z] = cornerXZ(k + 1, wB + 0.08);
        const [b2x, b2z] = cornerXZ(k + 1, wB + sidewalkW);

        const rYA = side > 0 ? prof.yL[k] : prof.yR[k];
        const rYB = side > 0 ? prof.yL[k + 1] : prof.yR[k + 1];
        const swYInA = rYA + 0.085;
        const swYInB = rYB + 0.085;
        const swYOutA = Math.max(swYInA - 0.10, getLandSurfaceY(a2x, a2z) + 0.20);
        const swYOutB = Math.max(swYInB - 0.10, getLandSurfaceY(b2x, b2z) + 0.20);
        const v0 = sDist / 2, v1 = (sDist + len) / 2;

        walk.pos.push(
          a1x, swYInA, a1z, b1x, swYInB, b1z, b2x, swYOutB, b2z,
          a1x, swYInA, a1z, b2x, swYOutB, b2z, a2x, swYOutA, a2z
        );
        const wc = 0.90 + 0.14 * hash01((rd.id || 3) + k * 7);
        if (walk.col) for (let v = 0; v < 6; v++) walk.col.push(wc, wc, wc * 0.98);
        walk.uv?.push(0, v0, 0, v1, 1.15, v1, 0, v0, 1.15, v1, 1.15, v0);

        const paintStart = rd.cls <= 3 && k === 0;
        const paintEnd = rd.cls <= 3 && k === segCount - 1;
        if (paintStart || paintEnd) {
          const isRed = rd.cls <= 1 || hash01((rd.id || 13) + k * 17 + si * 31) < 0.38;
          const pr = isRed ? 0.80 : 0.92, pg = isRed ? 0.18 : 0.74, pb = isRed ? 0.15 : 0.14;
          if (len <= 8.5) {
            pushCurbPiece(curb, a1x, a1z, b1x, b1z, a2x, a2z, b2x, b2z, len, swYInA, swYInB, swYOutA, swYOutB, pr, pg, pb);
          } else {
            const tS = paintStart ? Math.min(0.34, 6.5 / len) : 0;
            const tE = paintEnd ? 1 - Math.min(0.34, 6.5 / len) : 1;
            const swYInS = swYInA + (swYInB - swYInA) * tS, swYOutS = swYOutA + (swYOutB - swYOutA) * tS;
            const swYInE = swYInA + (swYInB - swYInA) * tE, swYOutE = swYOutA + (swYOutB - swYOutA) * tE;
            if (tS > 0) pushCurbPiece(curb, a1x, a1z, a1x + (b1x - a1x) * tS, a1z + (b1z - a1z) * tS, a2x, a2z, a2x + (b2x - a2x) * tS, a2z + (b2z - a2z) * tS, len * tS, swYInA, swYInS, swYOutA, swYOutS, pr, pg, pb);
            if (tE > tS) pushCurbPiece(curb, a1x + (b1x - a1x) * tS, a1z + (b1z - a1z) * tS, a1x + (b1x - a1x) * tE, a1z + (b1z - a1z) * tE, a2x + (b2x - a2x) * tS, a2z + (b2z - a2z) * tS, a2x + (b2x - a2x) * tE, a2z + (b2z - a2z) * tE, len * (tE - tS), swYInS, swYInE, swYOutS, swYOutE, 0.84, 0.83, 0.80);
            if (tE < 1) pushCurbPiece(curb, a1x + (b1x - a1x) * tE, a1z + (b1z - a1z) * tE, b1x, b1z, a2x + (b2x - a2x) * tE, a2z + (b2z - a2z) * tE, b2x, b2z, len * (1 - tE), swYInE, swYInB, swYOutE, swYOutB, pr, pg, pb);
          }
        } else {
          pushCurbPiece(curb, a1x, a1z, b1x, b1z, a2x, a2z, b2x, b2z, len, swYInA, swYInB, swYOutA, swYOutB, 0.84, 0.83, 0.80);
        }
        sDist += len;
      }
    }
  }
}
