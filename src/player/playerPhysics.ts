import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import type { PlayerState } from "./playerConstants.ts";

export function stepHorizontalCollision(
  player: PlayerState,
  horizSpeed: number,
  safeDt: number
): number {
  if (horizSpeed <= 0.001 || safeDt <= 0) return horizSpeed;
  const steps = Math.max(1, Math.ceil((horizSpeed * safeDt) / 0.26));
  const sdt = safeDt / steps;
  for (let i = 0; i < steps; i++) {
    const wantX = player.pos.x + player.vel.x * sdt;
    const wantZ = player.pos.z + player.vel.z * sdt;
    let [nx, nz] =
      player.world && player.world.collide
        ? player.world.collide(wantX, wantZ, player.radius)
        : [wantX, wantZ];
    if (isWaterSurfaceAt(nx, nz, 0.4) && !isWaterSurfaceAt(player.pos.x, player.pos.z, 0.4)) {
      if (!isWaterSurfaceAt(nx, player.pos.z, 0.4)) {
        nz = player.pos.z;
        player.vel.z = 0;
      } else if (!isWaterSurfaceAt(player.pos.x, nz, 0.4)) {
        nx = player.pos.x;
        player.vel.x = 0;
      } else {
        nx = player.pos.x;
        nz = player.pos.z;
        player.vel.x *= 0.2;
        player.vel.z *= 0.2;
      }
    }
    const pushX = nx - wantX;
    const pushZ = nz - wantZ;
    const pushLen = Math.hypot(pushX, pushZ);
    if (pushLen > 1e-4) {
      const pnx = pushX / pushLen;
      const pnz = pushZ / pushLen;
      const vn = player.vel.x * pnx + player.vel.z * pnz;
      if (vn < 0) {
        player.vel.x -= vn * pnx;
        player.vel.z -= vn * pnz;
      }
    }
    player.pos.x = nx;
    player.pos.z = nz;
  }
  return Math.hypot(player.vel.x, player.vel.z);
}

export function stepVerticalAndJump(player: PlayerState, safeDt: number): number {
  const rawY = getSurfaceY(player.pos.x, player.pos.z, player.pos.y);
  const groundY =
    player.world && typeof player.world.sampleWalkSurfaceY === "function"
      ? player.world.sampleWalkSurfaceY(player.pos.x, player.pos.z, rawY)
      : rawY;
  if (player.onGround) {
    player._coyoteTimer = 0.12;
    const dy = groundY - player.pos.y;
    if (Math.abs(dy) <= 0.35 && Math.abs(dy) > 0.002) {
      player.pos.y += dy * Math.min(1, safeDt * 24);
    } else {
      player.pos.y = groundY;
    }
  } else {
    player._coyoteTimer = Math.max(0, player._coyoteTimer - safeDt);
  }
  player._jumpBufferTimer = Math.max(0, player._jumpBufferTimer - safeDt);

  if (player.keys["Space"] && player.onGround && player._jumpBufferTimer <= 0) {
    player._jumpBufferTimer = 0.12;
  }
  if (player._jumpBufferTimer > 0 && player._coyoteTimer > 0) {
    player.vy = 5.8;
    player.onGround = false;
    player._coyoteTimer = 0;
    player._jumpBufferTimer = 0;
  }
  if (!player.onGround) {
    player.vy -= 16.5 * safeDt;
    player.pos.y += player.vy * safeDt;
    if (player.pos.y <= groundY) {
      player.pos.y = groundY;
      player.vy = 0;
      player.onGround = true;
    }
  }
  player.vel.y = player.vy;
  return groundY;
}
