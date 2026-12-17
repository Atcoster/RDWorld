import { BRIDGE_EXCLUSIONS } from "./bridgeExclusions.ts";
import { getCoastlineZAtX } from "./coastline.ts";
import { OZAMA_CHANNEL_POLYGON, OZAMA_POLYGON_BOUNDS } from "./ozamaChannel.ts";
import { WATERFRONT_STRUCTURES } from "./waterfrontStructures.ts";
import type { BridgeOrPierQueryOptions } from "./types.ts";

export function isPointInPolygon(x: number, z: number, poly: ReadonlyArray<readonly number[]>): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distanceToPolygonEdge(x: number, z: number, poly: ReadonlyArray<readonly number[]>): number {
  let bestSq = Infinity;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / lenSq)) : 0;
    const px = a[0] + t * dx;
    const pz = a[1] + t * dz;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}

export function isPointInOBB(
  x: number,
  z: number,
  cx: number,
  cz: number,
  halfLen: number,
  halfWid: number,
  yaw: number,
  pad = 0
): boolean {
  const dx = x - cx;
  const dz = z - cz;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const along = dx * fx + dz * fz;
  const across = dx * rx + dz * rz;
  return Math.abs(along) <= halfLen + pad && Math.abs(across) <= halfWid + pad;
}

export function isPointInsideBridgeOrPier(
  x: number,
  z: number,
  pad = 0,
  { bridges = true, piers = true, seawallMode = false }: BridgeOrPierQueryOptions = {}
): boolean {
  if (bridges) {
    for (let i = 0; i < BRIDGE_EXCLUSIONS.length; i++) {
      const b = BRIDGE_EXCLUSIONS[i];
      const p = seawallMode ? b.seawallPad : pad;
      if (x < b.minX - p || x > b.maxX + p || z < b.minZ - p || z > b.maxZ + p) continue;
      if (isPointInOBB(x, z, b.cx, b.cz, b.halfLen, b.halfWid, b.yaw, p)) {
        return true;
      }
    }
  }
  if (piers) {
    for (let i = 0; i < WATERFRONT_STRUCTURES.length; i++) {
      const s = WATERFRONT_STRUCTURES[i];
      if (seawallMode && !s.seawallCutout) continue;
      const hw = s.exclusionHalfW ?? s.width * 0.5;
      const hl = s.exclusionHalfL ?? s.length * 0.5;
      const maxR = hw + hl + pad;
      if (Math.abs(x - s.x) > maxR || Math.abs(z - s.z) > maxR) continue;
      if (isPointInOBB(x, z, s.x, s.z, hl, hw, s.yaw, pad)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true iff (x, z) is safely inside navigable water (Río Ozama channel inset by margin
 * OR Caribbean Sea south of coastline + margin), and NOT inside any pier/dock/bridge exclusion.
 */
export function isPointInNavigableWater(x: number, z: number, margin = 6.0): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const m = Math.max(0, Number(margin) || 0);

  if (isPointInsideBridgeOrPier(x, z, m, { bridges: true, piers: true })) {
    return false;
  }

  if (z > getCoastlineZAtX(x) + m) {
    return true;
  }

  const b = OZAMA_POLYGON_BOUNDS;
  if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
    if (isPointInPolygon(x, z, OZAMA_CHANNEL_POLYGON)) {
      if (m <= 0) return true;
      if (z > getCoastlineZAtX(x) - m) {
        return (
          distanceToPolygonEdge(x, z, OZAMA_CHANNEL_POLYGON) >= Math.min(m, 3.0) ||
          z > getCoastlineZAtX(x)
        );
      }
      return distanceToPolygonEdge(x, z, OZAMA_CHANNEL_POLYGON) >= m;
    }
  }

  return false;
}
