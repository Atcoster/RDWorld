import { isWaterSurfaceAt } from "../terrain/index.ts";
import { VEHICLE_SPECS } from "../traffic/index.ts";
import { getCircleFracs } from "./driveProfiles.ts";
import type { ActiveVehicleState, PedestriansLike, TrafficLike, WorldLike } from "./types.ts";

export interface CollisionHooks {
  world: WorldLike | null | undefined;
  traffic: TrafficLike | null | undefined;
  pedestrians: PedestriansLike | null | undefined;
  addShake: (delta: number, cap: number) => void;
  emitIncident: (type: string, x: number, z: number, severity: number) => void;
}

export function integrateSubsteppedWorldCollisions(
  hooks: CollisionHooks,
  a: ActiveVehicleState,
  fx: number,
  fz: number,
  safeDt: number
): void {
  const spec = a.spec;
  const speedMag = Math.hypot(a.vx, a.vz);
  const steps = Math.max(1, Math.min(6, Math.ceil((speedMag * safeDt) / 0.45)));
  const sdt = safeDt / steps;
  const axleHalf = spec.length * 0.28;
  const bodyR = spec.halfWidth + 0.12;
  const hasWorldCollide = Boolean(hooks.world && typeof hooks.world.collide === "function");
  let scraped = false;

  for (let s = 0; s < steps; s++) {
    let nx = a.x + a.vx * sdt;
    let nz = a.z + a.vz * sdt;

    if (hasWorldCollide) {
      for (let b = 0; b < 2; b++) {
        const sign = b === 0 ? 1 : -1;
        const bx = nx + fx * axleHalf * sign;
        const bz = nz + fz * axleHalf * sign;
        const [rxHit, rzHit] = hooks.world!.collide!(bx, bz, bodyR);
        const pushX = rxHit - bx;
        const pushZ = rzHit - bz;
        const pushLen = Math.hypot(pushX, pushZ);
        if (pushLen > 0.002) {
          nx += pushX;
          nz += pushZ;
          const pnx = pushX / pushLen;
          const pnz = pushZ / pushLen;
          const vn = a.vx * pnx + a.vz * pnz;
          if (vn < 0) {
            const impact = -vn;
            a.vx -= 1.05 * vn * pnx;
            a.vz -= 1.05 * vn * pnz;
            scraped = true;
            if (impact > 3.5) hooks.addShake(impact * 0.025, 0.45);
            if (impact > 9.5) hooks.emitIncident("crash", a.x, a.z, Math.min(1.0, impact / 18.0));
          }
        }
      }
    }

    if (isWaterSurfaceAt(nx, nz, 0.6) && !isWaterSurfaceAt(a.x, a.z, 0.6)) {
      if (!isWaterSurfaceAt(nx, a.z, 0.6)) {
        nz = a.z;
        a.vz *= -0.15;
      } else if (!isWaterSurfaceAt(a.x, nz, 0.6)) {
        nx = a.x;
        a.vx *= -0.15;
      } else {
        nx = a.x;
        nz = a.z;
        a.vx *= -0.25;
        a.vz *= -0.25;
      }
      scraped = true;
    }

    a.x = nx;
    a.z = nz;
  }

  if (scraped) {
    const wallDamp = Math.exp(-1.5 * safeDt);
    a.vx *= wallDamp;
    a.vz *= wallDamp;
  }
}

export function collideTrafficVehicles(
  hooks: CollisionHooks,
  a: ActiveVehicleState,
  fx: number,
  fz: number
): void {
  if (!hooks.traffic) return;
  const spec = a.spec;
  const pFracs = getCircleFracs(a.type);
  const pRad = spec.halfWidth + 0.08;

  const collideAgainstList = (arr?: TrafficLike["cars"]): void => {
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const o = arr[i];
      if (!o) continue;
      const oSpec = o.spec || VEHICLE_SPECS[o.type] || VEHICLE_SPECS.sedan;
      const maxReach = spec.radius + oSpec.radius + 0.6;
      const bdx = a.x - o.wx;
      const bdz = a.z - o.wz;
      if (bdx * bdx + bdz * bdz > maxReach * maxReach) continue;

      const oFracs = getCircleFracs(o.type);
      const ofx = Math.sin(o.yaw);
      const ofz = Math.cos(o.yaw);
      const minR = pRad + oSpec.halfWidth + 0.08;
      const minR2 = minR * minR;

      for (let pi = 0; pi < pFracs.length; pi++) {
        const pcx = a.x + fx * (pFracs[pi] * spec.length);
        const pcz = a.z + fz * (pFracs[pi] * spec.length);
        for (let oi = 0; oi < oFracs.length; oi++) {
          const ocx = o.wx + ofx * (oFracs[oi] * oSpec.length);
          const ocz = o.wz + ofz * (oFracs[oi] * oSpec.length);
          const dx = pcx - ocx;
          const dz = pcz - ocz;
          const d2 = dx * dx + dz * dz;
          if (d2 < minR2 && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const nz = dz / d;
            const pen = minR - d;
            a.x += nx * pen;
            a.z += nz * pen;
            const vn = a.vx * nx + a.vz * nz;
            if (vn < 0) {
              a.vx -= 1.24 * vn * nx;
              a.vz -= 1.24 * vn * nz;
              a.vx *= 0.88;
              a.vz *= 0.88;
              if (-vn > 2.5) hooks.addShake((-vn) * 0.02, 0.35);
              if (-vn > 7.5) hooks.emitIncident("crash", a.x, a.z, Math.min(1.0, -vn / 15.0));
            }
          }
        }
      }
    }
  };

  collideAgainstList(hooks.traffic.cars);
  collideAgainstList(hooks.traffic.parked);
}

export function collidePedestrians(
  hooks: CollisionHooks,
  a: ActiveVehicleState,
  fx: number,
  fz: number
): void {
  if (!hooks.pedestrians || typeof hooks.pedestrians.getActivePeds !== "function") return;
  const spec = a.spec;
  const peds = hooks.pedestrians.getActivePeds();
  const pFracs = getCircleFracs(a.type);
  const maxReach = spec.radius + 1.25;
  const maxReach2 = maxReach * maxReach;
  const carSpd = Math.hypot(a.vx, a.vz);

  for (let i = 0; i < peds.length; i++) {
    const p = peds[i];
    const bdx = p.x - a.x;
    const bdz = p.z - a.z;
    if (bdx * bdx + bdz * bdz > maxReach2) continue;

    const minR = spec.halfWidth + (p.radius || 0.38) + 0.10;
    const minR2 = minR * minR;
    let hit = false;
    for (let pi = 0; pi < pFracs.length; pi++) {
      const pcx = a.x + fx * (pFracs[pi] * spec.length);
      const pcz = a.z + fz * (pFracs[pi] * spec.length);
      const dx = p.x - pcx;
      const dz = p.z - pcz;
      if (dx * dx + dz * dz < minR2) {
        hit = true;
        break;
      }
    }
    if (!hit) continue;

    if (typeof hooks.pedestrians.reactToPlayerVehicle === "function") {
      const seriousHit = hooks.pedestrians.reactToPlayerVehicle(p.id, a.x, a.z, fx, fz, carSpd);
      if (seriousHit && carSpd > 4.0) {
        hooks.emitIncident("ped_hit", p.x, p.z, Math.min(1.0, carSpd / 12.0));
        a.vx *= 0.94;
        a.vz *= 0.94;
        hooks.addShake(0.06, 0.25);
      }
    } else if (carSpd > 4.0) {
      hooks.emitIncident("ped_hit", p.x, p.z, Math.min(1.0, carSpd / 12.0));
    }
  }
}
