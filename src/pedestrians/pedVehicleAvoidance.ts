import type { PedManagerState } from "./pedConstants.ts";

export interface ApproachingVehicleInfo {
  dist: number;
  vx: number;
  vz: number;
  speed: number;
}

export function getApproachingVehicleInfo(
  x: number,
  z: number,
  vehicles: any[] | null,
  maxDist = 10.0
): ApproachingVehicleInfo | null {
  if (!vehicles || !vehicles.length) return null;
  const maxD2 = maxDist * maxDist;
  let best: ApproachingVehicleInfo | null = null;
  let bestD2 = maxD2;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v || v.isParked) continue;
    const spd = v.speed !== undefined ? Math.abs(v.speed) : 0;
    if (spd < 0.8) continue;
    const vx = v.x !== undefined ? v.x : v.wx;
    const vz = v.z !== undefined ? v.z : v.wz;
    if (vx === undefined || vz === undefined) continue;
    const dx = x - vx;
    const dz = z - vz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) continue;
    const yaw = v.yaw || 0;
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (along < -2.0) continue;
    bestD2 = d2;
    best = { dist: Math.sqrt(d2), vx, vz, speed: spd };
  }
  return best;
}

export function getNearestCurbNormal(
  mgr: PedManagerState,
  x: number,
  z: number
): { nx: number; nz: number } | null {
  let best: { nx: number; nz: number } | null = null;
  let bestD2 = 16 * 16;
  for (let i = 0; i < mgr.sidewalks.length; i++) {
    const sw = mgr.sidewalks[i];
    const mdx = sw.midX - x;
    const mdz = sw.midZ - z;
    const maxReach = sw.len * 0.5 + 16;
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
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const px0 = ax + dx * t;
      const pz0 = az + dz * t;
      const d2 = (x - px0) * (x - px0) + (z - pz0) * (z - pz0);
      if (d2 < bestD2) {
        bestD2 = d2;
        const fl = Math.sqrt(l2);
        best = { nx: -(dz / fl) * sw.side, nz: (dx / fl) * sw.side };
      }
    }
  }
  return best;
}

export function avoidVehicles(
  x: number,
  z: number,
  vehicles: any[] | null,
  strength: number,
  curbNormal: { nx: number; nz: number } | null = null
): [number, number] {
  if (!vehicles) return [x, z];
  let pushX = 0;
  let pushZ = 0;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v) continue;
    const vx = v.x !== undefined ? v.x : v.wx;
    const vz = v.z !== undefined ? v.z : v.wz;
    if (vx === undefined || vz === undefined) continue;
    const r = (v.radius || 1.9) + 1.1;
    const dx = x - vx;
    const dz = z - vz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-5) {
      const d = Math.sqrt(d2);
      const push = (r - d) * strength;
      pushX += (dx / d) * push;
      pushZ += (dz / d) * push;
    }
  }
  if (curbNormal && (pushX !== 0 || pushZ !== 0)) {
    const mag = Math.hypot(pushX, pushZ);
    const dot = pushX * curbNormal.nx + pushZ * curbNormal.nz;
    if (mag > 1e-5 && dot < 0.35 * mag) {
      const outPush = Math.max(mag * 0.85, dot);
      pushX = curbNormal.nx * outPush;
      pushZ = curbNormal.nz * outPush;
    }
  }
  return [x + pushX, z + pushZ];
}
