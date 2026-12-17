import earcut from "earcut";
import {
  OZAMA_CHANNEL_POLYGON,
  OZAMA_POLYGON_BOUNDS,
  BRIDGE_EXCLUSIONS,
  isPointInPolygon,
  isPointInOBB,
} from "../geo/index.ts";
import { EXCLUDING_LANDMARKS, type Ring2D } from "./worldTypes.ts";

export function isPointInOzamaOrBridgeWorld(wx: number, wz: number, margin = 2.5): boolean {
  if (
    wx >= OZAMA_POLYGON_BOUNDS.minX - margin &&
    wx <= OZAMA_POLYGON_BOUNDS.maxX + margin &&
    wz >= OZAMA_POLYGON_BOUNDS.minZ - margin &&
    wz <= OZAMA_POLYGON_BOUNDS.maxZ + margin
  ) {
    if (
      isPointInPolygon(wx, wz, OZAMA_CHANNEL_POLYGON) ||
      isPointInPolygon(wx + margin, wz, OZAMA_CHANNEL_POLYGON) ||
      isPointInPolygon(wx - margin, wz, OZAMA_CHANNEL_POLYGON) ||
      isPointInPolygon(wx, wz + margin, OZAMA_CHANNEL_POLYGON) ||
      isPointInPolygon(wx, wz - margin, OZAMA_CHANNEL_POLYGON)
    ) {
      return true;
    }
  }
  for (let i = 0; i < BRIDGE_EXCLUSIONS.length; i++) {
    const b = BRIDGE_EXCLUSIONS[i];
    if (isPointInOBB(wx, wz, b.cx, b.cz, b.halfLen, b.halfWid, b.yaw, margin)) return true;
  }
  return false;
}

// Clean OSM polygon ring into world [x0,z0, x1,z1, ...] guaranteed CCW from +Y
export function extractCleanRing(pts: ArrayLike<number>, ox: number, oz: number): Ring2D | null {
  let n = pts.length >> 1;
  if (n < 3) return null;
  if (
    n > 3 &&
    Math.abs(pts[0] - pts[(n - 1) * 2]) < 1e-3 &&
    Math.abs(pts[1] - pts[(n - 1) * 2 + 1]) < 1e-3
  ) {
    n--;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2] + ox;
    const z = pts[i * 2 + 1] + oz;
    if (out.length >= 2) {
      const px = out[out.length - 2];
      const pz = out[out.length - 1];
      if ((x - px) * (x - px) + (z - pz) * (z - pz) < 0.01) continue;
    }
    out.push(x, z);
  }
  if (out.length >= 6) {
    const dx = out[0] - out[out.length - 2];
    const dz = out[1] - out[out.length - 1];
    if (dx * dx + dz * dz < 0.01) out.length -= 2;
  }
  const m = out.length >> 1;
  if (m < 3) return null;

  let area2 = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    area2 += out[i * 2] * out[j * 2 + 1] - out[j * 2] * out[i * 2 + 1];
  }
  if (Math.abs(area2) < 1.0) return null;

  if (area2 > 0) {
    for (let l = 0, r = m - 1; l < r; l++, r--) {
      const tx = out[l * 2], tz = out[l * 2 + 1];
      out[l * 2] = out[r * 2]; out[l * 2 + 1] = out[r * 2 + 1];
      out[r * 2] = tx; out[r * 2 + 1] = tz;
    }
    area2 = -area2;
  }

  let cx = 0, cz = 0;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < m; i++) {
    const x = out[i * 2], z = out[i * 2 + 1];
    cx += x; cz += z;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return {
    pts: out,
    n: m,
    area: -area2 * 0.5,
    cx: cx / m,
    cz: cz / m,
    x0, x1, z0, z1,
  };
}

export function pointInRing(px: number, pz: number, pts: number[], n: number): boolean {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2], zi = pts[i * 2 + 1];
    const xj = pts[j * 2], zj = pts[j * 2 + 1];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distSqPointToSeg(
  px: number, pz: number, ax: number, az: number, bx: number, bz: number
): { d2: number; t: number; cx: number; cz: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  if (l2 < 1e-8) {
    const dx = px - ax, dz = pz - az;
    return { d2: dx * dx + dz * dz, t: 0, cx: ax, cz: az };
  }
  let t = ((px - ax) * vx + (pz - az) * vz) / l2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  const dx = px - cx, dz = pz - cz;
  return { d2: dx * dx + dz * dz, t, cx, cz };
}

export function isInsideLandmarkExclusion(wx: number, wz: number): boolean {
  for (let i = 0; i < EXCLUDING_LANDMARKS.length; i++) {
    const lm = EXCLUDING_LANDMARKS[i];
    const dx = wx - lm.x;
    const dz = wz - lm.z;
    if (dx * dx + dz * dz < lm.exclusionRadius * lm.exclusionRadius) return true;
  }
  return false;
}

export function triangulateRingXZ(pts: number[]): number[] | null {
  try {
    const indices = earcut(pts, undefined, 2);
    if (!indices || indices.length < 3) return null;
    // Enforce +Y upward normal per triangle
    for (let k = 0; k + 2 < indices.length; k += 3) {
      const ia = indices[k], ib = indices[k + 1], ic = indices[k + 2];
      const px = pts[ia * 2], pz = pts[ia * 2 + 1];
      const qx = pts[ib * 2], qz = pts[ib * 2 + 1];
      const rx = pts[ic * 2], rz = pts[ic * 2 + 1];
      if ((qz - pz) * (rx - px) - (qx - px) * (rz - pz) < 0) {
        indices[k + 1] = ic;
        indices[k + 2] = ib;
      }
    }
    return indices;
  } catch {
    return null;
  }
}
