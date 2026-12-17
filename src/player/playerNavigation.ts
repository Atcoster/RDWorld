import { getSurfaceY, isWaterSurfaceAt } from "../terrain/index.ts";
import {
  ARRIVAL_DIST,
  CAM_PRESETS,
  MAX_CLICK_DIST,
  wrapAngle,
  type MoveTarget,
  type PlayerState,
} from "./playerConstants.ts";

export function pickGroundPoint(
  player: PlayerState,
  clientX: number,
  clientY: number
): { x: number; z: number } | null {
  if (!player._camera || typeof document === "undefined") return null;
  const dom = document.getElementById("c");
  if (!dom) return null;
  const rect = dom.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;

  player._rayNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  player._rayNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  player._raycaster.setFromCamera(player._rayNdc, player._camera);

  player._groundPlane.constant = -player.pos.y;
  let hit = player._raycaster.ray.intersectPlane(player._groundPlane, player._rayHit);
  if (!hit) return null;
  const surfY = getSurfaceY(hit.x, hit.z);
  if (Math.abs(surfY - player.pos.y) > 0.25) {
    player._groundPlane.constant = -surfY;
    const hit2 = player._raycaster.ray.intersectPlane(player._groundPlane, player._rayHit);
    if (hit2) hit = hit2;
  }

  let tx = hit.x;
  let tz = hit.z;
  const dx = tx - player.pos.x;
  const dz = tz - player.pos.z;
  const dist = Math.hypot(dx, dz);
  if (!isFinite(dist)) return null;
  if (dist > MAX_CLICK_DIST) {
    const s = MAX_CLICK_DIST / dist;
    tx = player.pos.x + dx * s;
    tz = player.pos.z + dz * s;
  }
  return { x: tx, z: tz };
}

export function setPlayerMoveTarget(
  player: PlayerState,
  x: number,
  z: number,
  run = false
): MoveTarget | null {
  if (!isFinite(x) || !isFinite(z)) return null;
  let tx = x;
  let tz = z;
  const dx = tx - player.pos.x;
  const dz = tz - player.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > MAX_CLICK_DIST && dist > 1e-6) {
    const s = MAX_CLICK_DIST / dist;
    tx = player.pos.x + dx * s;
    tz = player.pos.z + dz * s;
  }
  if (player.world && typeof player.world.collide === "function") {
    [tx, tz] = player.world.collide(tx, tz, player.radius + 0.12);
  }
  if (isWaterSurfaceAt(tx, tz, 0.4)) return null;
  const finalDist = Math.hypot(tx - player.pos.x, tz - player.pos.z);
  if (finalDist < ARRIVAL_DIST) {
    player.clearMoveTarget();
    return null;
  }
  const isRun = Boolean(run);
  player._moveTarget = { x: tx, z: tz, run: isRun };
  player._moveBestDist = finalDist;
  player._moveStuckTime = 0;
  player._markerTime = 0;
  player._moveMarker.group.position.set(tx, getSurfaceY(tx, tz) + 0.16, tz);
  player._moveMarker.group.visible = true;
  player._moveMarker.outerMat.color.setHex(isRun ? 0xf2c46d : 0xe2b659);
  player._moveMarker.innerMat.color.setHex(isRun ? 0x4fd1c5 : 0x3caea3);
  return { x: tx, z: tz, run: isRun };
}

export function teleportPlayer(
  player: PlayerState,
  x: number,
  z: number,
  facing = Math.PI
): void {
  if (!isFinite(x) || !isFinite(z)) return;
  player.clearMoveTarget();
  player._mouseForward = false;
  let tx = x;
  let tz = z;
  if (player.world && typeof player.world.collide === "function") {
    [tx, tz] = player.world.collide(tx, tz, player.radius);
  }
  const rawY = getSurfaceY(tx, tz);
  const baseY =
    player.world && typeof player.world.sampleWalkSurfaceY === "function"
      ? player.world.sampleWalkSurfaceY(tx, tz, rawY)
      : rawY;
  player.pos.set(tx, baseY, tz);
  player.vel.set(0, 0, 0);
  player.vy = 0;
  player.onGround = true;
  player._coyoteTimer = 0.12;
  player._jumpBufferTimer = 0;
  player._sprintToggle = false;
  player.moving = 0;
  player.facing = facing;
  player.meshYaw = facing;
  player._prevMeshYaw = facing;
  player._leanRoll = 0;
  player.yaw = wrapAngle(facing + Math.PI);
  player._targetYaw = player.yaw;
  player._targetPitch = CAM_PRESETS[player._camPresetIndex].pitch;
  player.pitch = player._targetPitch;
  player._targetDist = CAM_PRESETS[player._camPresetIndex].dist;
  player.dist = player._targetDist;
  player._camDist = player.dist;
  player._camInitialized = false;
  if (!player.seated) {
    player.mesh.position.copy(player.pos);
    player.mesh.rotation.y = player.meshYaw;
    player.blob.position.set(player.pos.x, baseY + 0.025, player.pos.z);
    player.blob.scale.setScalar(1);
  }
}
