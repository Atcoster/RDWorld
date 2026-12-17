import { isWaterSurfaceAt } from "../terrain/index.ts";
import type { PedManagerState } from "./pedConstants.ts";

export interface MotorRoadHit {
  seg: any;
  dist: number;
  nx: number;
  nz: number;
  targetX: number;
  targetZ: number;
}

export function findMotorRoadHit(
  mgr: PedManagerState,
  x: number,
  z: number,
  margin = 0.35
): MotorRoadHit | null {
  if (!mgr.world || !mgr.world.tiles) return null;
  const ts = mgr.world.ts || 400;
  const pad = margin + 24;
  let best: MotorRoadHit | null = null;
  let bestPen = 0;

  for (const rec of mgr.world.tiles.values()) {
    if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    const segs = rec.roadSegs;
    if (!segs) continue;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.cls === 6 || s.cls > 5) continue;
      if (x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin) continue;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
      const px0 = s.ax + dx * t;
      const pz0 = s.az + dz * t;
      const ox = x - px0;
      const oz = z - pz0;
      const d2 = ox * ox + oz * oz;
      const minD = s.hw + margin;
      if (d2 < minD * minD) {
        const dist = Math.sqrt(d2);
        const pen = minD - dist;
        if (pen > bestPen) {
          bestPen = pen;
          let nx: number;
          let nz: number;
          if (dist > 1e-4) {
            nx = ox / dist;
            nz = oz / dist;
          } else {
            const fl = Math.sqrt(l2);
            nx = -dz / fl;
            nz = dx / fl;
          }
          const safeOff = s.hw + 0.78;
          best = { seg: s, dist, nx, nz, targetX: px0 + nx * safeOff, targetZ: pz0 + nz * safeOff };
        }
      }
    }
  }
  return best;
}

export function collidesWorld(mgr: PedManagerState, x: number, z: number, r = 0.35): boolean {
  if (!mgr.world || typeof mgr.world.collide !== "function") return false;
  const [rx, rz] = mgr.world.collide(x, z, r);
  const dx = rx - x;
  const dz = rz - z;
  return dx * dx + dz * dz >= 0.0036;
}

export function isSafePoint(mgr: PedManagerState, x: number, z: number, r = 0.45, checkRoad = true): boolean {
  if (!isFinite(x) || !isFinite(z)) return false;
  if (isWaterSurfaceAt(x, z, 1.2)) return false;
  if (!mgr.world) return true;
  if (checkRoad && findMotorRoadHit(mgr, x, z, Math.max(0.28, r * 0.7))) return false;
  return !collidesWorld(mgr, x, z, r);
}
