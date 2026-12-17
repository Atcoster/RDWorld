import { isPointInZonaColonial, resolveRoadOverride } from "../geo/index.ts";
import { distSqPointToSeg, pointInRing } from "./polygonUtils.ts";
import type { TileRoad } from "./tileBinaryParser.ts";
import type { Ring2D, RoadSeg, StrLookupFn } from "./worldTypes.ts";

export interface RoadSpatialGrid {
  cellSize: number;
  cells: Map<string, RoadSeg[]>;
}

export function buildRoadSpatialGrid(segs: readonly RoadSeg[], cellSize = 24): RoadSpatialGrid {
  const cells = new Map<string, RoadSeg[]>();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const x0 = Math.floor(s.minX / cellSize), x1 = Math.floor(s.maxX / cellSize);
    const z0 = Math.floor(s.minZ / cellSize), z1 = Math.floor(s.maxZ / cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = `${cx},${cz}`;
        let arr = cells.get(k);
        if (!arr) { arr = []; cells.set(k, arr); }
        arr.push(s);
      }
    }
  }
  return { cellSize, cells };
}

export function isPointInOtherRoad(
  grid: RoadSpatialGrid, x: number, z: number, selfRoadId: number, pad = 0.45,
  excludeParallelDir?: { ux: number; uz: number }
): boolean {
  const cs = grid.cellSize;
  const x0 = Math.floor((x - pad - 1) / cs), x1 = Math.floor((x + pad + 1) / cs);
  const z0 = Math.floor((z - pad - 1) / cs), z1 = Math.floor((z + pad + 1) / cs);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cz = z0; cz <= z1; cz++) {
      const arr = grid.cells.get(`${cx},${cz}`);
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const s = arr[i];
        if (s.cls > 5 || s.roadId === selfRoadId) continue;
        if (excludeParallelDir && Math.abs(s.ux * excludeParallelDir.ux + s.uz * excludeParallelDir.uz) >= 0.78) continue;
        const r = s.hw + pad;
        if (distSqPointToSeg(x, z, s.ax, s.az, s.bx, s.bz).d2 <= r * r) return true;
      }
    }
  }
  return false;
}

export function isPointInBuildings(x: number, z: number, footprints: readonly Ring2D[], pad = 0): boolean {
  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    if (fp.nonSolid) continue;
    if (x < fp.x0 - pad || x > fp.x1 + pad || z < fp.z0 - pad || z > fp.z1 + pad) continue;
    if (pointInRing(x, z, fp.pts, fp.n)) return true;
    if (pad > 0) {
      const pts = fp.pts;
      for (let k = 0; k < fp.n; k++) {
        const j = (k + 1) % fp.n;
        if (distSqPointToSeg(x, z, pts[k * 2], pts[k * 2 + 1], pts[j * 2], pts[j * 2 + 1]).d2 <= pad * pad) return true;
      }
    }
  }
  return false;
}

export function clampHalfWidthAgainstBuildings(
  ax: number, az: number, bx: number, bz: number, ux: number, uz: number,
  baseW: number, footprints: readonly Ring2D[], minFloor = Math.min(1.6, baseW)
): { wLeft: number; wRight: number } {
  if (!footprints.length) return { wLeft: baseW, wRight: baseW };
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.05) return { wLeft: baseW, wRight: baseW };
  const lx = -uz, lz = ux, pad = baseW + 0.6;
  const minX = Math.min(ax, bx) - pad, maxX = Math.max(ax, bx) + pad;
  const minZ = Math.min(az, bz) - pad, maxZ = Math.max(az, bz) + pad;
  let minLeft = Infinity, minRight = Infinity;

  for (let fi = 0; fi < footprints.length; fi++) {
    const fp = footprints[fi];
    if (fp.nonSolid || fp.x1 < minX || fp.x0 > maxX || fp.z1 < minZ || fp.z0 > maxZ) continue;
    const pts = fp.pts;
    for (let k = 0; k < fp.n; k++) {
      const j = (k + 1) % fp.n;
      const vx0 = pts[k * 2], vz0 = pts[k * 2 + 1], vx1 = pts[j * 2], vz1 = pts[j * 2 + 1];
      const a0 = (vx0 - ax) * ux + (vz0 - az) * uz, a1 = (vx1 - ax) * ux + (vz1 - az) * uz;
      if (Math.max(a0, a1) < -0.25 || Math.min(a0, a1) > len + 0.25) continue;
      const l0 = (vx0 - ax) * lx + (vz0 - az) * lz, l1 = (vx1 - ax) * lx + (vz1 - az) * lz;
      let latLo = l0, latHi = l1;
      const da = a1 - a0;
      if (Math.abs(da) > 1e-6) {
        const ta = (-0.25 - a0) / da, tb = (len + 0.25 - a0) / da;
        const lo = Math.max(0, Math.min(ta, tb)), hi = Math.min(1, Math.max(ta, tb));
        if (lo > hi) continue;
        latLo = l0 + (l1 - l0) * lo;
        latHi = l0 + (l1 - l0) * hi;
      }
      if (latLo > 0 && latHi > 0) minLeft = Math.min(minLeft, latLo, latHi);
      else if (latLo < 0 && latHi < 0) minRight = Math.min(minRight, -latLo, -latHi);
      else { minLeft = 0; minRight = 0; }
    }
  }
  const wLeft = Number.isFinite(minLeft) ? Math.max(minFloor, Math.min(baseW, minLeft - 0.35)) : baseW;
  const wRight = Number.isFinite(minRight) ? Math.max(minFloor, Math.min(baseW, minRight - 0.35)) : baseW;
  return { wLeft, wRight };
}

export function isSegmentInsideBuilding(
  ax: number, az: number, bx: number, bz: number, footprints: readonly Ring2D[]
): boolean {
  if (!footprints.length) return false;
  if (isPointInBuildings((ax + bx) * 0.5, (az + bz) * 0.5, footprints, 0)) return true;
  return isPointInBuildings(ax, az, footprints, 0) && isPointInBuildings(bx, bz, footprints, 0);
}

export function isBuildingBlockedByMajorRoad(
  ring: Ring2D, tileRoads: readonly TileRoad[], ox: number, oz: number,
  strFn?: StrLookupFn, verifiedRoadOv: any = null
): boolean {
  if (!tileRoads.length || ring.isHero) return false;
  const { pts, n, cx, cz } = ring;
  const threshold = Math.ceil(n * 0.45);
  const vertIn = new Uint8Array(n);
  let vertHits = 0;
  for (let ri = 0; ri < tileRoads.length; ri++) {
    const rd = tileRoads[ri];
    if (rd.cls > 3) continue;
    const rn = rd.pts.length >> 1;
    if (rn < 2) continue;
    const roadName = rd.nameIdx && strFn ? strFn(rd.nameIdx) : "";
    const isZc = isPointInZonaColonial(rd.pts[0] + ox, rd.pts[1] + oz);
    const ov = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZc, verifiedRoadOv, Boolean(rd.flags & 1), rd.lanes || 0);
    const hw = ov.width * 0.5, pad = Math.max(2.4, hw);
    for (let i = 0; i + 1 < rn; i++) {
      const ax = rd.pts[i * 2] + ox, az = rd.pts[i * 2 + 1] + oz;
      const bx = rd.pts[(i + 1) * 2] + ox, bz = rd.pts[(i + 1) * 2 + 1] + oz;
      if (Math.max(ax, bx) < ring.x0 - pad || Math.min(ax, bx) > ring.x1 + pad) continue;
      if (Math.max(az, bz) < ring.z0 - pad || Math.min(az, bz) > ring.z1 + pad) continue;
      if (distSqPointToSeg(cx, cz, ax, az, bx, bz).d2 <= 2.4 * 2.4) return true;
      for (let vi = 0; vi < n; vi++) {
        if (vertIn[vi]) continue;
        if (distSqPointToSeg(pts[vi * 2], pts[vi * 2 + 1], ax, az, bx, bz).d2 <= hw * hw) {
          vertIn[vi] = 1;
          if (++vertHits >= threshold) return true;
        }
      }
    }
  }
  return false;
}
