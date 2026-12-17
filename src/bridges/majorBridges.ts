import type { EnrichedBridgeSpec } from "../terrain/types.ts";
import { getBridgeDeckY, getLandSurfaceY, isOpenWaterChannel, WATER_Y } from "../terrain/index.ts";
import {
  appendBridgeLaneDashes,
  pushOrientedBox,
  pushPrismSegment,
  type GeometryBuffer,
  type Vec2,
} from "./geometryHelpers.ts";

function appendSuspensionTowersAndCables(
  b: EnrichedBridgeSpec,
  outerHW: number,
  steelBuf: GeometryBuffer,
  cablePositions: number[]
): void {
  const { ux, uz, rx, rz } = b;
  const towerXs = [0.34, 0.66].map((tt) => {
    const s = tt * b.len;
    const cx = b.ax + ux * s;
    const cz = b.az + uz * s;
    return { s, cx, cz, deckY: getBridgeDeckY(cx, cz, 2.0) ?? b.deckY };
  });
  const towerTopY = Math.max(towerXs[0].deckY, towerXs[1].deckY) + 26.0;

  for (const t of towerXs) {
    const baseBot = Math.min(WATER_Y - 4.2, getLandSurfaceY(t.cx, t.cz) - 2.0);
    for (const side of [-1, 1] as const) {
      const colX = t.cx + rx * side * (outerHW - 0.8);
      const colZ = t.cz + rz * side * (outerHW - 0.8);
      pushOrientedBox(
        steelBuf, colX, baseBot, colZ, ux, uz, rx, rz,
        2.8, 2.2, towerTopY, 0.62, 0.65, 0.68
      );
    }
    pushOrientedBox(
      steelBuf, t.cx, towerTopY - 2.8, t.cz, ux, uz, rx, rz,
      2.4, outerHW * 2 - 1.0, towerTopY - 0.4, 0.60, 0.63, 0.66
    );
    pushOrientedBox(
      steelBuf, t.cx, t.deckY + 11.0, t.cz, ux, uz, rx, rz,
      2.0, outerHW * 2 - 1.0, t.deckY + 13.0, 0.60, 0.63, 0.66
    );
  }

  const sA = towerXs[0].s;
  const sB = towerXs[1].s;
  const s0 = Math.max(24, sA - (sB - sA) * 0.55);
  const s1 = Math.min(b.len - 24, sB + (sB - sA) * 0.55);
  const cableAt = (s: number, localDeckY: number): number => {
    if (s <= sA) {
      const u = (s - s0) / Math.max(1, sA - s0);
      return localDeckY + 1.2 + (towerTopY - localDeckY - 1.2) * (u * u);
    }
    if (s >= sB) {
      const u = (s1 - s) / Math.max(1, s1 - sB);
      return localDeckY + 1.2 + (towerTopY - localDeckY - 1.2) * (u * u);
    }
    const u = (s - (sA + sB) * 0.5) / ((sB - sA) * 0.5);
    return localDeckY + 2.8 + (towerTopY - localDeckY - 2.8) * (u * u);
  };

  const cStep = 14.0;
  for (const side of [-1, 1] as const) {
    const lat = side * (outerHW - 0.8);
    for (let s = s0; s + cStep <= s1 + 0.1; s += cStep) {
      const sn = Math.min(s1, s + cStep);
      const x0 = b.ax + ux * s + rx * lat, z0 = b.az + uz * s + rz * lat;
      const x1 = b.ax + ux * sn + rx * lat, z1 = b.az + uz * sn + rz * lat;
      const dy0 = getBridgeDeckY(x0, z0, 1.0) ?? b.deckY;
      const dy1 = getBridgeDeckY(x1, z1, 1.0) ?? b.deckY;
      const cy0 = cableAt(s, dy0), cy1 = cableAt(sn, dy1);
      cablePositions.push(x0, cy0, z0, x1, cy1, z1);
      if (cy0 > dy0 + 1.6) {
        cablePositions.push(x0, cy0, z0, x0, dy0 + 0.85, z0);
      }
    }
  }
}

function appendCableStayedPylons(
  b: EnrichedBridgeSpec,
  outerHW: number,
  concreteBuf: GeometryBuffer,
  cablePositions: number[]
): void {
  const { ux, uz, rx, rz } = b;
  for (const tt of [0.36, 0.64]) {
    const ts = tt * b.len;
    const cx = b.ax + ux * ts;
    const cz = b.az + uz * ts;
    const dy = getBridgeDeckY(cx, cz, 2.0) ?? b.deckY;
    const pylonTopY = dy + 30.0;
    const baseBot = Math.min(WATER_Y - 4.2, getLandSurfaceY(cx, cz) - 2.0);
    for (const side of [-1, 1] as const) {
      const colX = cx + rx * side * (outerHW - 0.6);
      const colZ = cz + rz * side * (outerHW - 0.6);
      pushOrientedBox(
        concreteBuf, colX, baseBot, colZ, ux, uz, rx, rz,
        3.2, 2.4, pylonTopY, 0.84, 0.83, 0.79
      );
      for (let k = 1; k <= 6; k++) {
        const anchorTopY = pylonTopY - k * 2.1;
        for (const dir of [-1, 1] as const) {
          const targetS = Math.max(20, Math.min(b.len - 20, ts + dir * k * 14.5));
          const ax = b.ax + ux * targetS + rx * side * (outerHW - 0.4);
          const az = b.az + uz * targetS + rz * side * (outerHW - 0.4);
          const ay = (getBridgeDeckY(ax, az, 1.0) ?? dy) + 0.9;
          cablePositions.push(colX, anchorTopY, colZ, ax, ay, az);
        }
      }
    }
    pushOrientedBox(
      concreteBuf, cx, pylonTopY - 3.5, cz, ux, uz, rx, rz,
      2.6, outerHW * 2 - 0.8, pylonTopY - 1.2, 0.84, 0.83, 0.79
    );
  }
}

export function appendMajorBridge(
  b: EnrichedBridgeSpec,
  concreteBuf: GeometryBuffer,
  steelBuf: GeometryBuffer,
  cablePositions: number[]
): void {
  const { ux, uz, rx, rz } = b;
  const roadHW = b.roadHalfWid || 7.2;
  const walkW = b.walkWidth || 1.6;
  const outerHW = roadHW + walkW;
  const nSegs = Math.max(4, Math.ceil(b.len / 12.0));

  for (let i = 0; i < nSegs; i++) {
    const s0 = (i / nSegs) * b.len;
    const s1 = ((i + 1) / nSegs) * b.len;
    const p0: Vec2 = [b.ax + ux * s0, b.az + uz * s0];
    const p1: Vec2 = [b.ax + ux * s1, b.az + uz * s1];
    const y0 = getBridgeDeckY(p0[0], p0[1], 1.0) ?? b.deckY;
    const y1 = getBridgeDeckY(p1[0], p1[1], 1.0) ?? b.deckY;

    pushPrismSegment(
      concreteBuf, p0, p1, ux, uz, rx, rz,
      -outerHW, outerHW, y0 - 1.75, y0 - 0.24, y1 - 1.75, y1 - 0.24,
      0.72, 0.71, 0.68
    );
    for (const [sA, sB] of [[-outerHW, -roadHW], [roadHW, outerHW]] as const) {
      pushPrismSegment(
        concreteBuf, p0, p1, ux, uz, rx, rz,
        sA, sB, y0 - 0.24, y0 + 0.04, y1 - 0.24, y1 + 0.04,
        0.78, 0.77, 0.74
      );
    }
    pushPrismSegment(
      steelBuf, p0, p1, ux, uz, rx, rz,
      -roadHW, roadHW, y0 - 0.24, y0 + 0.02, y1 - 0.24, y1 + 0.02,
      0.24, 0.25, 0.27
    );
    appendBridgeLaneDashes(concreteBuf, p0, p1, rx, rz, y0, y1, roadHW);
    const parH = (s: number): number =>
      s < 14 ? 0.16 + (s / 14) * 0.94 : s > b.len - 14 ? 0.16 + ((b.len - s) / 14) * 0.94 : 1.10;
    const h0 = parH(s0), h1 = parH(s1);
    for (const side of [-1, 1] as const) {
      const b0 = side * (outerHW - 0.55);
      const b1 = side * outerHW;
      pushPrismSegment(
        concreteBuf, p0, p1, ux, uz, rx, rz,
        Math.min(b0, b1), Math.max(b0, b1),
        y0 - 0.03, y0 + h0, y1 - 0.03, y1 + h1,
        0.80, 0.79, 0.76
      );
    }
  }
  for (const sEnd of [5.0, b.len - 5.0]) {
    const ex = b.ax + ux * sEnd, ez = b.az + uz * sEnd;
    const ey = getBridgeDeckY(ex, ez, 1.0) ?? b.deckY;
    pushOrientedBox(concreteBuf, ex, ey - 8.5, ez, ux, uz, rx, rz, 10.5, outerHW * 2.0, ey - 0.18, 0.70, 0.69, 0.66);
  }

  for (let s = 32.0; s <= b.len - 32.0; s += 38.0) {
    const sx = b.ax + ux * s;
    const sz = b.az + uz * s;
    const sy = getBridgeDeckY(sx, sz, 1.0) ?? b.deckY;
    const landY = getLandSurfaceY(sx, sz);
    const overWater = isOpenWaterChannel(sx, sz, 0.0);
    if (!overWater && sy - landY <= 3.2) continue;
    const baseBot = Math.min(WATER_Y - 4.2, landY - 3.0);
    pushOrientedBox(
      concreteBuf, sx, sy - 2.7, sz, ux, uz, rx, rz,
      2.4, outerHW * 1.85, sy - 1.65, 0.68, 0.67, 0.64
    );
    for (const side of [-1, 1] as const) {
      const colLat = side * (outerHW * 0.56);
      pushOrientedBox(
        concreteBuf, sx + rx * colLat, baseBot, sz + rz * colLat,
        ux, uz, rx, rz, 2.2, 2.2, sy - 2.65, 0.66, 0.65, 0.62
      );
    }
  }

  if (b.style === "suspension") {
    appendSuspensionTowersAndCables(b, outerHW, steelBuf, cablePositions);
  }
  if (b.style === "cable_stayed") {
    appendCableStayedPylons(b, outerHW, concreteBuf, cablePositions);
  }
}
