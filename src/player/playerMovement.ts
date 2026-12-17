import { updatePlayerAnimation } from "./playerAnimation.ts";
import {
  ARRIVAL_DIST,
  STUCK_TIMEOUT_S,
  lerpAngle,
  wrapAngle,
  type PlayerState,
} from "./playerConstants.ts";
import { applyPathAssist, resolveWalkSpeed } from "./playerPathAssist.ts";
import { stepHorizontalCollision, stepVerticalAndJump } from "./playerPhysics.ts";

function updateBeaconsAndMarkers(player: PlayerState, safeDt: number): void {
  if (player._waypoint && player._waypointBeacon && player._waypointBeacon.group.visible) {
    player._waypointTime += safeDt;
    const pulse = 0.5 + 0.5 * Math.sin(player._waypointTime * 3.4);
    player._waypointBeacon.ring.scale.setScalar(0.88 + pulse * 0.36);
    player._waypointBeacon.ringMat.opacity = 0.52 + (1 - pulse) * 0.4;
    player._waypointBeacon.beamMat.opacity = 0.17 + pulse * 0.11;
  }
  if (player._moveTarget && player._moveMarker && player._moveMarker.group.visible) {
    player._markerTime += safeDt;
    const freq = player._moveTarget.run ? 5.6 : 3.8;
    const wave = 0.5 + 0.5 * Math.sin(player._markerTime * freq);
    player._moveMarker.outer.scale.setScalar(0.92 + wave * 0.24);
    player._moveMarker.outerMat.opacity = 0.48 + (1 - wave) * 0.42;
    player._moveMarker.inner.scale.setScalar(1.0 + (1 - wave) * 0.14);
    player._moveMarker.innerMat.opacity = 0.65 + wave * 0.30;
    player._moveMarker.group.rotation.y += safeDt * (player._moveTarget.run ? 1.8 : 1.0);
  }
}

export function stepPlayerMovement(player: PlayerState, dt: number): void {
  const safeDt = Math.min(0.05, Math.max(0, dt || 0));
  player._manualCamTimer = Math.max(0, player._manualCamTimer - safeDt);
  updateBeaconsAndMarkers(player, safeDt);

  if (player.seated) {
    if (player._moveTarget) player.clearMoveTarget();
    player._mouseForward = false;
    player.vel.set(0, 0, 0);
    player.vy = 0;
    player.onGround = true;
    player.moving = 0;
    if (!player.mesh.visible) player.mesh.visible = true;
    if (player.blob && player.blob.visible) player.blob.visible = false;
    return;
  }

  const visible = !player.inVehicle && !player.firstPerson;
  if (player.mesh.visible !== visible) player.mesh.visible = visible;
  if (player.blob.visible !== visible) player.blob.visible = visible;
  if (player.inVehicle) {
    if (player._moveTarget) player.clearMoveTarget();
    player._mouseForward = false;
    player.vel.set(0, 0, 0);
    player.vy = 0;
    player.onGround = true;
    player.moving = 0;
    player.mesh.position.copy(player.pos);
    player.blob.position.set(player.pos.x, 0.025, player.pos.z);
    return;
  }

  const k = player.keys;
  let ix = 0;
  let iz = 0;
  if (k["KeyW"] || k["ArrowUp"]) iz -= 1;
  if (k["KeyS"] || k["ArrowDown"]) iz += 1;
  if (k["KeyA"] || k["ArrowLeft"]) ix -= 1;
  if (k["KeyD"] || k["ArrowRight"]) ix += 1;
  const shiftHeld = Boolean(k["ShiftLeft"] || k["ShiftRight"]);

  let tvx = 0;
  let tvz = 0;
  let hasInput = false;
  let wantRun = shiftHeld || (player._sprintToggle && (ix !== 0 || iz !== 0 || player._mouseForward));
  let targetSpeed = resolveWalkSpeed(player.walkSpeedLevel, wantRun).speed;

  if (ix !== 0 || iz !== 0) {
    if (player._moveTarget) player.clearMoveTarget();
    const rawIx = ix;
    const rawIz = iz;
    const len = Math.hypot(ix, iz);
    ix /= len;
    iz /= len;
    const effYaw = player.topDownMode ? 0 : player.yaw;
    const sy = Math.sin(effYaw);
    const cy = Math.cos(effYaw);
    const mx = ix * cy + iz * sy;
    const mz = -ix * sy + iz * cy;
    tvx = mx * targetSpeed;
    tvz = mz * targetSpeed;
    player.facing = Math.atan2(mx, mz);
    hasInput = true;
    if (!player.topDownMode && !player.firstPerson && player._manualCamTimer <= 0 && rawIz <= 0.15 && rawIx !== 0) {
      const wantCamYaw = wrapAngle(player.facing + Math.PI);
      player._targetYaw = lerpAngle(player._targetYaw, wantCamYaw, Math.min(1, safeDt * 1.9 * Math.abs(ix)));
    }
  } else if (player._mouseForward) {
    const mx = -Math.sin(player.yaw);
    const mz = -Math.cos(player.yaw);
    tvx = mx * targetSpeed;
    tvz = mz * targetSpeed;
    player.facing = Math.atan2(mx, mz);
    hasInput = true;
  } else if (player._moveTarget) {
    const target = player._moveTarget;
    const dx = target.x - player.pos.x;
    const dz = target.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (!isFinite(dist) || dist < ARRIVAL_DIST) {
      player.clearMoveTarget();
    } else {
      if (dist < player._moveBestDist - 0.16) {
        player._moveBestDist = dist;
        player._moveStuckTime = 0;
      } else {
        player._moveStuckTime += safeDt;
      }
      if (player._moveStuckTime > STUCK_TIMEOUT_S) {
        player.clearMoveTarget();
      } else {
        const mx = dx / dist;
        const mz = dz / dist;
        wantRun = Boolean(target.run || shiftHeld);
        targetSpeed = resolveWalkSpeed(player.walkSpeedLevel, wantRun).speed;
        const easeStop = dist < 1.35 ? Math.max(0.45, dist / 1.35) : 1.0;
        tvx = mx * targetSpeed * easeStop;
        tvz = mz * targetSpeed * easeStop;
        player.facing = Math.atan2(mx, mz);
        hasInput = true;
      }
    }
  } else if (player._sprintToggle && player.moving < 0.05) {
    player._sprintToggle = false;
  }

  if (hasInput && player.pathAssist && !player._moveTarget) {
    const [ax, az] = applyPathAssist(player, tvx, tvz, targetSpeed);
    tvx = ax;
    tvz = az;
    if (Math.hypot(tvx, tvz) > 0.05) {
      player.facing = Math.atan2(tvx, tvz);
    }
  }

  const aimAlpha = 1 - Math.exp(-22 * safeDt);
  player.yaw = lerpAngle(player.yaw, player._targetYaw, aimAlpha);
  player.pitch += (player._targetPitch - player.pitch) * aimAlpha;
  player.dist += (player._targetDist - player.dist) * (1 - Math.exp(-14 * safeDt));

  const rate = hasInput ? (player.onGround ? 18.0 : 8.0) : player.onGround ? 22.0 : 3.5;
  const blend = 1 - Math.exp(-rate * safeDt);
  player.vel.x += (tvx - player.vel.x) * blend;
  player.vel.z += (tvz - player.vel.z) * blend;

  let horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (!hasInput && horizSpeed < 0.06) {
    player.vel.x = 0;
    player.vel.z = 0;
    horizSpeed = 0;
  }
  player.moving = horizSpeed > 0.08 ? Math.min(1, horizSpeed / player.speedWalk) : 0;

  horizSpeed = stepHorizontalCollision(player, horizSpeed, safeDt);
  const groundY = stepVerticalAndJump(player, safeDt);

  player.mesh.position.set(player.pos.x, player.pos.y, player.pos.z);
  const turnAlpha = 1 - Math.exp(-18 * safeDt);
  player._prevMeshYaw = player.meshYaw;
  if (player.moving > 0) {
    player.meshYaw = lerpAngle(player.meshYaw, player.facing, turnAlpha);
  } else if (player.charRoot) {
    player.meshYaw = lerpAngle(player.meshYaw, player.facing, Math.min(1, safeDt * 12));
  }
  player.mesh.rotation.y = player.meshYaw;
  const turnRate = safeDt > 0.001 ? wrapAngle(player.meshYaw - player._prevMeshYaw) / safeDt : 0;
  const targetLean = Math.max(-0.14, Math.min(0.14, -turnRate * 0.015 * Math.min(1, player.moving)));
  player._leanRoll += (targetLean - player._leanRoll) * (1 - Math.exp(-14 * safeDt));

  updatePlayerAnimation(player, safeDt, horizSpeed, wantRun);

  const jumpH = Math.max(0, player.pos.y - groundY);
  const blobScale = Math.max(0.55, 1 - jumpH * 0.14);
  player.blob.position.set(player.pos.x, groundY + 0.025, player.pos.z);
  player.blob.scale.setScalar(blobScale);
  player.blob.material.opacity = 0.3 * blobScale;
}
