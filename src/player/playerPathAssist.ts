import { hitsBuilding, type PlayerState } from "./playerConstants.ts";

export interface WalkSpeedTier {
  level: 1 | 2 | 3 | 4;
  speed: number;
  key: string;
  i18nKey: string;
}

export const WALK_SPEED_TIERS: readonly WalkSpeedTier[] = Object.freeze([
  { level: 1, speed: 2.2, key: "1", i18nKey: "walk.speed1" },
  { level: 2, speed: 4.6, key: "2", i18nKey: "walk.speed2" },
  { level: 3, speed: 7.8, key: "3", i18nKey: "walk.speed3" },
  { level: 4, speed: 12.0, key: "4", i18nKey: "walk.speed4" },
]);

export function clampSpeedLevel(level: number): 1 | 2 | 3 | 4 {
  const n = Math.round(Number(level) || 2);
  if (n <= 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  return 4;
}

export function resolveWalkSpeed(
  level: number,
  boostOneTier: boolean
): { speed: number; effectiveTier: 1 | 2 | 3 | 4 } {
  const base = clampSpeedLevel(level);
  const eff = boostOneTier ? clampSpeedLevel(base + 1) : base;
  return { speed: WALK_SPEED_TIERS[eff - 1].speed, effectiveTier: eff };
}

/**
 * Gently steers a walking player toward nearby sidewalks, roads, or plazas
 * when Path-Assist is enabled, without fighting sharp turns or crossing streets.
 */
export function applyPathAssist(
  player: PlayerState,
  tvx: number,
  tvz: number,
  targetSpeed: number
): [number, number] {
  if (!player.pathAssist || targetSpeed <= 0.05 || !player.world) {
    return [tvx, tvz];
  }
  const px = player.pos.x;
  const pz = player.pos.z;

  if (typeof player.world.getSeatingSpotsNear === "function") {
    const spots = player.world.getSeatingSpotsNear(px, pz, 11);
    if (spots && spots.length >= 2) {
      return [tvx, tvz];
    }
  }

  if (typeof player.world.getNearestRoadPoint !== "function") {
    return [tvx, tvz];
  }
  const road = player.world.getNearestRoadPoint(px, pz, 34);
  if (!road || !Number.isFinite(road.dist)) {
    return [tvx, tvz];
  }

  const rx = -road.dirZ;
  const rz = road.dirX;
  const dxFromRoad = px - road.x;
  const dzFromRoad = pz - road.z;
  const signedSide = dxFromRoad * rx + dzFromRoad * rz >= 0 ? 1 : -1;
  const sidewalkOffset = Math.max(2.6, road.width * 0.5 + 0.85);
  const targetX = road.x + rx * signedSide * sidewalkOffset;
  const targetZ = road.z + rz * signedSide * sidewalkOffset;

  const errX = targetX - px;
  const errZ = targetZ - pz;
  const errDist = Math.hypot(errX, errZ);
  if (errDist < 0.35) return [tvx, tvz];

  const ux = tvx / targetSpeed;
  const uz = tvz / targetSpeed;
  const dotTangent = ux * road.dirX + uz * road.dirZ;
  const align = Math.abs(dotTangent);

  let pullWeight = 0;
  if (errDist > 3.5) {
    pullWeight = align > 0.25 ? 0.38 : 0.14;
  } else if (align > 0.45) {
    pullWeight = 0.26 * Math.min(1, errDist / 2.2);
  }

  if (pullWeight <= 0.01) return [tvx, tvz];

  const nx = errX / errDist;
  const nz = errZ / errDist;
  let sx = ux * (1 - pullWeight) + nx * pullWeight;
  let sz = uz * (1 - pullWeight) + nz * pullWeight;

  if (align > 0.7 && errDist < 2.5) {
    const dirSign = dotTangent >= 0 ? 1 : -1;
    sx = sx * 0.86 + road.dirX * dirSign * 0.14;
    sz = sz * 0.86 + road.dirZ * dirSign * 0.14;
  }

  const sLen = Math.hypot(sx, sz);
  if (sLen < 1e-4) return [tvx, tvz];
  sx /= sLen;
  sz /= sLen;

  if (hitsBuilding(player.world, px + sx * 0.55, pz + sz * 0.55, player.radius)) {
    return [tvx, tvz];
  }
  return [sx * targetSpeed, sz * targetSpeed];
}
