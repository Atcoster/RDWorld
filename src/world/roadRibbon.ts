import * as THREE from "three";
import { getBridgeDeckY, getLandSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import { isPointInZonaColonial } from "../geo/index.ts";
import { isPointInOzamaOrBridgeWorld } from "./polygonUtils.ts";
import type { TileRoad } from "./tileBinaryParser.ts";
import type { GeomBuf, IntersectionEntry } from "./worldTypes.ts";

export interface CapBucket {
  x: number;
  z: number;
  count: number;
  minRoadY: number;
  maxHalfW: number;
  cobbleCount: number;
  totalCount: number;
  r: number;
  g: number;
  b: number;
  minCls: number;
}

export function trackRoadEndpoints(
  rd: TileRoad,
  wPts: number[],
  n: number,
  w: number,
  roadOff: number,
  isFootpath: boolean,
  isBridgeOrArterial: boolean,
  isRoadOvCobble: boolean,
  c: THREE.Color,
  endpointBuckets: Map<string, IntersectionEntry>,
  capBuckets: Map<string, CapBucket>
): void {
  if (rd.cls <= 3) {
    for (const idx of [0, n - 1]) {
      const ex = wPts[idx * 2];
      const ez = wPts[idx * 2 + 1];
      const bk = Math.round(ex / 8) + "," + Math.round(ez / 8);
      let entry = endpointBuckets.get(bk);
      if (!entry) {
        entry = { x: ex, z: ez, count: 0, minCls: rd.cls, dirX: 1, dirZ: 0, dirs: [] };
        endpointBuckets.set(bk, entry);
      }
      entry.count++;
      if (rd.cls < entry.minCls) entry.minCls = rd.cls;
      const other = idx === 0 ? 1 : n - 2;
      const dx = wPts[other * 2] - ex;
      const dz = wPts[other * 2 + 1] - ez;
      const dl = Math.hypot(dx, dz);
      if (dl > 0.5) {
        const dux = dx / dl;
        const duz = dz / dl;
        entry.dirX = dux;
        entry.dirZ = duz;
        entry.dirs.push({ dirX: dux, dirZ: duz, cls: rd.cls, hw: w });
      }
    }
  }
  if (!isFootpath && rd.cls <= 5) {
    for (const idx of [0, n - 1]) {
      const ex = wPts[idx * 2];
      const ez = wPts[idx * 2 + 1];
      if (isWaterSurfaceAt(ex, ez, 0.5)) continue;
      const ck = Math.round(ex / 4) + "," + Math.round(ez / 4);
      let cap = capBuckets.get(ck);
      if (!cap) {
        cap = {
          x: ex, z: ez, count: 0, minRoadY: roadOff, maxHalfW: w,
          cobbleCount: 0, totalCount: 0, r: c.r, g: c.g, b: c.b, minCls: rd.cls,
        };
        capBuckets.set(ck, cap);
      }
      cap.count++;
      cap.totalCount++;
      if (roadOff < cap.minRoadY) cap.minRoadY = roadOff;
      if (w > cap.maxHalfW) cap.maxHalfW = w;
      if (rd.cls < cap.minCls) {
        cap.minCls = rd.cls;
        cap.r = c.r; cap.g = c.g; cap.b = c.b;
      }
      if (
        !isBridgeOrArterial &&
        !isPointInOzamaOrBridgeWorld(ex, ez, 5.0) &&
        (isRoadOvCobble || (rd.cls >= 2 && rd.cls <= 5 && w <= 3.4 && isPointInZonaColonial(ex, ez)))
      ) {
        cap.cobbleCount++;
      }
    }
  }
}

export function pushRoadRibbonQuad(
  buf: GeomBuf,
  ax: number, az: number, bx: number, bz: number,
  axL: number, azL: number, axR: number, azR: number,
  bxL: number, bzL: number, bxR: number, bzR: number,
  wLeft: number, wRight: number,
  yA: number, yB: number, yAL: number, yAR: number, yBL: number, yBR: number,
  uB: number, v0: number, v1: number, cr: number, cg: number, cb: number
): void {
  if (wLeft + wRight >= 10.0) {
    const uMid = uB * (wLeft / Math.max(0.1, wLeft + wRight));
    buf.pos.push(
      axL, yAL, azL, bxL, yBL, bzL, bx, yB, bz,
      axL, yAL, azL, bx, yB, bz, ax, yA, az,
      ax, yA, az, bx, yB, bz, bxR, yBR, bzR,
      ax, yA, az, bxR, yBR, bzR, axR, yAR, azR
    );
    buf.uv?.push(
      0, v0, 0, v1, uMid, v1, 0, v0, uMid, v1, uMid, v0,
      uMid, v0, uMid, v1, uB, v1, uMid, v0, uB, v1, uB, v0
    );
    if (buf.col) for (let v = 0; v < 12; v++) buf.col.push(cr, cg, cb);
  } else {
    buf.pos.push(
      axL, yAL, azL, bxL, yBL, bzL, bxR, yBR, bzR,
      axL, yAL, azL, bxR, yBR, bzR, axR, yAR, azR
    );
    buf.uv?.push(0, v0, 0, v1, uB, v1, 0, v0, uB, v1, uB, v0);
    if (buf.col) for (let v = 0; v < 6; v++) buf.col.push(cr, cg, cb);
  }
}

export function pushAsphaltShoulderSkirt(
  asp: GeomBuf,
  axL: number, azL: number, axR: number, azR: number,
  bxL: number, bzL: number, bxR: number, bzR: number,
  yAL: number, yAR: number, yBL: number, yBR: number,
  v0: number, v1: number, cr: number, cg: number, cb: number,
  emitLeft: boolean, emitRight: boolean
): void {
  const drop = 1.45;
  const sc = Math.min(1, cr * 0.78);
  const sg = Math.min(1, cg * 0.78);
  const sb = Math.min(1, cb * 0.78);
  if (emitLeft) {
    asp.pos.push(
      axL, yAL, azL, axL, yAL - drop, azL, bxL, yBL - drop, bzL,
      axL, yAL, azL, bxL, yBL - drop, bzL, bxL, yBL, bzL
    );
    asp.uv?.push(0, v0, 0, v0 + 0.1, 0, v1 + 0.1, 0, v0, 0, v1 + 0.1, 0, v1);
    if (asp.col) for (let v = 0; v < 6; v++) asp.col.push(sc, sg, sb);
  }
  if (emitRight) {
    asp.pos.push(
      axR, yAR, azR, bxR, yBR, bzR, bxR, yBR - drop, bzR,
      axR, yAR, azR, bxR, yBR - drop, bzR, axR, yAR - drop, azR
    );
    asp.uv?.push(1, v0, 1, v1, 1, v1 + 0.1, 1, v0, 1, v1 + 0.1, 1, v0 + 0.1);
    if (asp.col) for (let v = 0; v < 6; v++) asp.col.push(sc, sg, sb);
  }
}

export function emitRoadJunctionCaps(
  capBuckets: Map<string, CapBucket>,
  cobble: GeomBuf,
  asp: GeomBuf
): void {
  for (const cap of capBuckets.values()) {
    if (cap.count < 2) continue;
    if (isWaterSurfaceAt(cap.x, cap.z, 0.5)) continue;
    const landY = getLandSurfaceY(cap.x, cap.z);
    const bridgeY = getBridgeDeckY(cap.x, cap.z, 2.0);
    if (bridgeY !== null && bridgeY > landY + 3.5) continue;
    const capR = Math.min(10, cap.maxHalfW * 1.02);
    const capY = landY + cap.minRoadY - 0.002;
    const useCobble = cap.cobbleCount > cap.totalCount * 0.5;
    const targetBuf = useCobble ? cobble : asp;
    const uvScale = useCobble ? 4 : 8;
    const cr = useCobble ? 0.94 : cap.r;
    const cg = useCobble ? 0.91 : cap.g;
    const cb = useCobble ? 0.86 : cap.b;
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const x0 = cap.x + Math.cos(a0) * capR, z0 = cap.z + Math.sin(a0) * capR;
      const x1 = cap.x + Math.cos(a1) * capR, z1 = cap.z + Math.sin(a1) * capR;
      const y0 = isWaterSurfaceAt(x0, z0, 0.0) ? capY : getLandSurfaceY(x0, z0) + cap.minRoadY - 0.002;
      const y1 = isWaterSurfaceAt(x1, z1, 0.0) ? capY : getLandSurfaceY(x1, z1) + cap.minRoadY - 0.002;
      targetBuf.pos.push(cap.x, capY, cap.z, x1, y1, z1, x0, y0, z0);
      targetBuf.col?.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
      targetBuf.uv?.push(cap.x / uvScale, cap.z / uvScale, x1 / uvScale, z1 / uvScale, x0 / uvScale, z0 / uvScale);
    }
  }
}
