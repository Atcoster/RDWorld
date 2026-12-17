import type { EnrichedBridgeSpec } from "../terrain/types.ts";
import { getBridgeDeckY, WATER_Y } from "../terrain/index.ts";
import {
  pushOrientedBox,
  pushPrismSegment,
  type GeometryBuffer,
  type Vec2,
} from "./geometryHelpers.ts";

/**
 * Append Puente Flotante floating pontoon barges, walkways, guardrails,
 * shore abutments, lamp standards, and cantilevered operator booth.
 */
export function appendFloatingBridge(
  b: EnrichedBridgeSpec,
  concreteBuf: GeometryBuffer,
  steelBuf: GeometryBuffer
): void {
  const { ux, uz, rx, rz } = b;
  const roadHW = b.roadHalfWid || 7.2;
  const walkW = b.walkWidth || 1.6;
  const outerHW = roadHW + walkW;
  const nSegs = Math.max(4, Math.ceil(b.len / 6.0));

  for (let i = 0; i < nSegs; i++) {
    const s0 = (i / nSegs) * b.len;
    const s1 = ((i + 1) / nSegs) * b.len;
    const p0: Vec2 = [b.ax + ux * s0, b.az + uz * s0];
    const p1: Vec2 = [b.ax + ux * s1, b.az + uz * s1];
    const y0 = getBridgeDeckY(p0[0], p0[1], 1.0) ?? b.deckY;
    const y1 = getBridgeDeckY(p1[0], p1[1], 1.0) ?? b.deckY;

    const inRiver = s0 >= 14.0 && s1 <= b.len - 14.0;
    const hullBot0 = inRiver ? -1.15 : y0 - 2.6;
    const hullBot1 = inRiver ? -1.15 : y1 - 2.6;

    pushPrismSegment(
      steelBuf, p0, p1, ux, uz, rx, rz,
      -roadHW, roadHW, hullBot0, y0 + 0.04, hullBot1, y1 + 0.04,
      0.22, 0.25, 0.28
    );

    for (const side of [-1, 1] as const) {
      const latA = side < 0 ? -outerHW : roadHW;
      const latB = side < 0 ? -roadHW : outerHW;
      const bargeLatA = side < 0 ? -(outerHW + 1.05) : roadHW + 0.2;
      const bargeLatB = side < 0 ? -(roadHW + 0.2) : outerHW + 1.05;

      pushPrismSegment(
        concreteBuf, p0, p1, ux, uz, rx, rz,
        latA, latB, y0 - 0.15, y0 + 0.20, y1 - 0.15, y1 + 0.20,
        0.76, 0.75, 0.72
      );

      if (inRiver) {
        pushPrismSegment(
          steelBuf, p0, p1, ux, uz, rx, rz,
          bargeLatA, bargeLatB, WATER_Y - 1.15, y0 + 0.05, WATER_Y - 1.15, y1 + 0.05,
          0.26, 0.28, 0.31
        );
      }

      const railEdge = side * (outerHW - 0.12);
      pushPrismSegment(
        steelBuf, p0, p1, ux, uz, rx, rz,
        railEdge - 0.05, railEdge + 0.05, y0 + 1.02, y0 + 1.12, y1 + 1.02, y1 + 1.12,
        0.66, 0.70, 0.74
      );
      pushPrismSegment(
        steelBuf, p0, p1, ux, uz, rx, rz,
        railEdge - 0.04, railEdge + 0.04, y0 + 0.56, y0 + 0.64, y1 + 0.56, y1 + 0.64,
        0.58, 0.62, 0.66
      );
    }
  }

  for (const endS of [4.0, b.len - 4.0]) {
    const ex = b.ax + ux * endS;
    const ez = b.az + uz * endS;
    const ey = getBridgeDeckY(ex, ez, 2.0) ?? 2.7;
    pushOrientedBox(
      concreteBuf, ex, WATER_Y - 2.2, ez, ux, uz, rx, rz,
      9.0, outerHW * 2 + 1.6, ey + 0.02, 0.74, 0.72, 0.68
    );
  }

  for (let s = 4.0; s <= b.len - 4.0; s += 5.5) {
    const sx = b.ax + ux * s;
    const sz = b.az + uz * s;
    const sy = getBridgeDeckY(sx, sz, 1.0) ?? b.deckY;
    const hasLamp = Math.round(s) % 22 < 6;
    for (const side of [-1, 1] as const) {
      const px = sx + rx * side * (outerHW - 0.14);
      const pz = sz + rz * side * (outerHW - 0.14);
      pushOrientedBox(
        steelBuf, px, sy + 0.18, pz, ux, uz, rx, rz,
        0.14, 0.14, sy + 1.15, 0.60, 0.64, 0.68
      );
      if (hasLamp) {
        pushOrientedBox(
          steelBuf, px, sy + 1.15, pz, ux, uz, rx, rz,
          0.16, 0.16, sy + 5.6, 0.35, 0.38, 0.42
        );
        pushOrientedBox(
          steelBuf, px - rx * side * 0.65, sy + 5.45, pz - rz * side * 0.65,
          ux, uz, rx, rz, 0.42, 1.4, sy + 5.65, 0.48, 0.50, 0.54
        );
      }
    }
  }

  const boothS = b.len * 0.38;
  const boothX = b.ax + ux * boothS + rx * (outerHW + 1.6);
  const boothZ = b.az + uz * boothS + rz * (outerHW + 1.6);
  const boothY = (getBridgeDeckY(boothX, boothZ, 4.0) ?? b.deckY) + 0.15;
  pushOrientedBox(steelBuf, boothX, boothY - 1.2, boothZ, ux, uz, rx, rz, 6.2, 3.2, boothY + 0.05, 0.28, 0.30, 0.33);
  pushOrientedBox(concreteBuf, boothX, boothY + 0.05, boothZ, ux, uz, rx, rz, 5.2, 2.6, boothY + 3.1, 0.84, 0.83, 0.78);
  pushOrientedBox(steelBuf, boothX, boothY + 3.1, boothZ, ux, uz, rx, rz, 5.6, 2.9, boothY + 3.45, 0.24, 0.28, 0.34);
}
