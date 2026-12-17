import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import type { PedManagerState, Pedestrian, SidewalkSample, SidewalkSegment } from "./pedConstants.ts";
import { collidesWorld, findMotorRoadHit } from "./pedRoadQuery.ts";

export { collidesWorld, findMotorRoadHit, isSafePoint, type MotorRoadHit } from "./pedRoadQuery.ts";

export function clampLatBiasForSidewalk(sw: SidewalkSegment | undefined, bias: number): number {
  const maxLat = sw && sw.isNarrow ? 0.22 : sw && sw.cls === 3 ? 0.52 : 0.70;
  return Math.max(-maxLat, Math.min(maxLat, bias));
}

export function sampleSidewalk(sw: SidewalkSegment, s: number, lateralExtra = 0): SidewalkSample {
  const cum = sw.cum;
  const pts = sw.pts;
  const n = cum.length;
  const clampedS = Math.max(0, Math.min(sw.len, s));
  let seg = 0;
  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < clampedS) lo = mid + 1;
    else if (cum[mid] > clampedS) hi = mid - 1;
    else {
      seg = mid;
      break;
    }
  }
  if (lo > hi) seg = Math.max(0, Math.min(n - 2, lo));
  const segLen = cum[seg + 1] - cum[seg] || 1e-6;
  const t = Math.max(0, Math.min(1, (clampedS - cum[seg]) / segLen));
  const ax = pts[seg * 2];
  const az = pts[seg * 2 + 1];
  const bx = pts[(seg + 1) * 2];
  const bz = pts[(seg + 1) * 2 + 1];
  let fx = bx - ax;
  let fz = bz - az;
  const fl = Math.hypot(fx, fz) || 1e-6;
  fx /= fl;
  fz /= fl;
  const nx = -fz * sw.side;
  const nz = fx * sw.side;
  const off = sw.offset + lateralExtra;
  const cx = ax + (bx - ax) * t;
  const cz = az + (bz - az) * t;
  const rx = cx + nx * off;
  const rz = cz + nz * off;
  return { x: rx, z: rz, cx, cz, fx, fz, nx, nz, y: getSurfaceY(rx, rz) + sw.y };
}

export function findNearestSafeSidewalk(
  mgr: PedManagerState,
  x: number,
  z: number
): { x: number; z: number; swIdx?: number; s?: number; y?: number } | null {
  const radii = [0.8, 1.6, 2.5, 3.6, 4.8];
  for (let ri = 0; ri < radii.length; ri++) {
    const r = radii[ri];
    for (let ai = 0; ai < 12; ai++) {
      const ang = (ai * Math.PI) / 6;
      const cx = x + Math.cos(ang) * r;
      const cz = z + Math.sin(ang) * r;
      if (!isWaterSurfaceAt(cx, cz, 1.2) && !findMotorRoadHit(mgr, cx, cz, 0.38) && !collidesWorld(mgr, cx, cz, 0.35)) {
        return { x: cx, z: cz };
      }
    }
  }
  let best: { x: number; z: number; swIdx: number; s: number; y: number } | null = null;
  let bestD2 = 32 * 32;
  for (let i = 0; i < mgr.sidewalks.length; i++) {
    const sw = mgr.sidewalks[i];
    if (Math.hypot(sw.midX - x, sw.midZ - z) > sw.len * 0.5 + 32) continue;
    for (const frac of [0.25, 0.5, 0.75]) {
      const samp = sampleSidewalk(sw, sw.len * frac, 0);
      const d2 = (samp.x - x) ** 2 + (samp.z - z) ** 2;
      if (d2 >= bestD2) continue;
      if (!isWaterSurfaceAt(samp.x, samp.z, 1.2) && !findMotorRoadHit(mgr, samp.x, samp.z, 0.38) && !collidesWorld(mgr, samp.x, samp.z, 0.35)) {
        bestD2 = d2;
        best = { x: samp.x, z: samp.z, swIdx: i, s: sw.len * frac, y: samp.y };
      }
    }
  }
  return best;
}

export function snapToNearestSidewalk(mgr: PedManagerState, ped: Pedestrian): boolean {
  let best = -1;
  let bestD2 = 42 * 42;
  let bestS = 0;
  for (let i = 0; i < mgr.sidewalks.length; i++) {
    const sw = mgr.sidewalks[i];
    const mdx = sw.midX - ped.x;
    const mdz = sw.midZ - ped.z;
    const maxReach = sw.len * 0.5 + 45;
    if (mdx * mdx + mdz * mdz > maxReach * maxReach) continue;
    const pts = sw.pts;
    const n = sw.cum.length;
    for (let j = 0; j < n - 1; j++) {
      const ax = pts[j * 2];
      const az = pts[j * 2 + 1];
      const bx = pts[(j + 1) * 2];
      const bz = pts[(j + 1) * 2 + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((ped.x - ax) * dx + (ped.z - az) * dz) / l2));
      const px0 = ax + dx * t;
      const pz0 = az + dz * t;
      const d2 = (ped.x - px0) * (ped.x - px0) + (ped.z - pz0) * (ped.z - pz0);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
        bestS = sw.cum[j] + Math.sqrt(l2) * t;
      }
    }
  }
  if (best >= 0) {
    const sw = mgr.sidewalks[best];
    ped.swIdx = best;
    ped.s = Math.max(0.5, Math.min(sw.len - 0.5, bestS));
    ped.dir = Math.random() < 0.5 ? 1 : -1;
    ped.latBias = clampLatBiasForSidewalk(sw, ped.latBias);
    ped.state = "walk";
    if (sw.cls !== 6 && findMotorRoadHit(mgr, ped.x, ped.z, 0.35)) {
      const safe = findNearestSafeSidewalk(mgr, ped.x, ped.z);
      if (safe) {
        ped.x = safe.x;
        ped.z = safe.z;
      }
    }
    return true;
  }
  return false;
}
