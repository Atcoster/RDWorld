import * as THREE from "three";
import {
  BASE_WALK_FOV,
  CAM_PRESETS,
  hitsBuilding,
  wrapAngle,
  type PlayerState,
} from "./playerConstants.ts";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function setPlayerFirstPerson(player: PlayerState, enabled: boolean): boolean {
  const next = Boolean(enabled);
  if (next === player.firstPerson) return player.firstPerson;
  player.firstPerson = next;
  if (next) {
    player._saved3pPitch = Math.max(0.06, Math.min(1.28, player._targetPitch));
    player._targetPitch = 0.03;
    player.pitch = 0.03;
    player.mesh.visible = false;
    player.blob.visible = false;
    player._camInitialized = false;
  } else {
    const restorePitch =
      Number.isFinite(player._saved3pPitch) && player._saved3pPitch >= 0.06
        ? player._saved3pPitch
        : CAM_PRESETS[player._camPresetIndex].pitch;
    player._targetPitch = restorePitch;
    player.pitch = restorePitch;
    player.mesh.visible = !player.inVehicle;
    player.blob.visible = !player.inVehicle && !player.seated;
    player._camInitialized = false;
  }
  return player.firstPerson;
}

export function cyclePlayerCameraPreset(player: PlayerState): string {
  if (player.firstPerson) {
    setPlayerFirstPerson(player, false);
    return CAM_PRESETS[player._camPresetIndex].name;
  }
  player._camPresetIndex = (player._camPresetIndex + 1) % CAM_PRESETS.length;
  const preset = CAM_PRESETS[player._camPresetIndex];
  player._targetDist = preset.dist;
  player._targetPitch = preset.pitch;
  player._manualCamTimer = 0.9;
  return preset.name;
}

export function syncPlayerCameraFromVehicle(
  player: PlayerState,
  camPos: THREE.Vector3 | null | undefined,
  camLook: THREE.Vector3 | null | undefined,
  yaw?: number
): void {
  if (typeof yaw === "number" && isFinite(yaw)) {
    const wrapped = wrapAngle(yaw);
    player.yaw = wrapped;
    player._targetYaw = wrapped;
  }
  const preset = CAM_PRESETS[player._camPresetIndex];
  player._targetPitch = preset.pitch;
  player.pitch = preset.pitch;
  player._targetDist = preset.dist;
  player.dist = preset.dist;
  player._camDist = preset.dist;
  player._manualCamTimer = 0.6;
  if (camPos && camLook) {
    player._camPos.copy(camPos);
    player._camLook.copy(camLook);
    player._camInitialized = true;
  } else {
    player._camInitialized = false;
  }
}

export function updatePlayerCamera(
  player: PlayerState,
  cam: THREE.PerspectiveCamera,
  dt = 0.016
): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
  if (player.firstPerson && !player.inVehicle && !player.seated && !player.topDownMode) {
    const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
    const reduced = prefersReducedMotion();
    const canBob = !reduced && player.onGround && horizSpeed > 0.25;
    const bobAmp = canBob ? Math.min(0.042, 0.012 + horizSpeed * 0.0026) : 0;
    const bobY = canBob ? Math.abs(Math.sin(player._walkPhase)) * bobAmp - bobAmp * 0.4 : 0;
    const swayLat = canBob ? Math.cos(player._walkPhase) * bobAmp * 0.35 : 0;

    const cp = Math.cos(player.pitch);
    const fwdX = -Math.sin(player.yaw) * cp;
    const fwdY = -Math.sin(player.pitch);
    const fwdZ = -Math.cos(player.yaw) * cp;
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);

    const eyeX = player.pos.x + rightX * swayLat;
    const eyeY = player.pos.y + 1.62 + bobY;
    const eyeZ = player.pos.z + rightZ * swayLat;
    player._fpEyePos.set(eyeX, eyeY, eyeZ);
    player._fpLookPos.set(eyeX + fwdX * 12, eyeY + fwdY * 12, eyeZ + fwdZ * 12);
    cam.position.copy(player._fpEyePos);
    cam.lookAt(player._fpLookPos);

    const boostFrac = Math.max(0, Math.min(1, (horizSpeed - 4.6) / 7.4));
    const targetFov = BASE_WALK_FOV + 4.0 + boostFrac * 5.0;
    player._currentFov += (targetFov - player._currentFov) * (1 - Math.exp(-7.0 * safeDt));
    if (Math.abs(cam.fov - player._currentFov) > 0.03) {
      cam.fov = player._currentFov;
      cam.updateProjectionMatrix();
    }
    return;
  }

  const px = player.pos.x;
  const py = player.pos.y + 1.44;
  const pz = player.pos.z;

  const cp = Math.cos(player.pitch);
  const dx = Math.sin(player.yaw) * cp;
  const dz = Math.cos(player.yaw) * cp;
  const dy = Math.sin(player.pitch);

  const preset = CAM_PRESETS[player._camPresetIndex] || CAM_PRESETS[0];
  const shoulderBase = preset.shoulder || 0;

  let targetDist = player.dist;
  const camRadius = 0.42;
  const step = 0.45;
  let prevS = 0.5;
  for (let s = 0.7; s <= player.dist + 0.001; s += step) {
    const curS = Math.min(s, player.dist);
    const sy = py + dy * curS;
    if (sy < 28 && hitsBuilding(player.world, px + dx * curS, pz + dz * curS, camRadius)) {
      let lo = prevS;
      let hi = curS;
      for (let b = 0; b < 4; b++) {
        const mid = (lo + hi) * 0.5;
        if (hitsBuilding(player.world, px + dx * mid, pz + dz * mid, camRadius)) hi = mid;
        else lo = mid;
      }
      targetDist = Math.max(1.4, lo - 0.2);
      break;
    }
    prevS = curS;
    if (curS >= player.dist) break;
  }

  const distRate = targetDist < player._camDist ? 24.0 : 8.0;
  player._camDist += (targetDist - player._camDist) * (1 - Math.exp(-distRate * safeDt));

  const clearFrac = Math.max(0, Math.min(1, (player._camDist - 1.6) / 4.0));
  const shoulder = shoulderBase * clearFrac;
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  const desiredX = px + dx * player._camDist + rightX * shoulder;
  const desiredY = Math.max(player.pos.y + 0.55, py + dy * player._camDist);
  const desiredZ = pz + dz * player._camDist + rightZ * shoulder;

  const targetLookX = px + player.vel.x * 0.14 + rightX * shoulder * 0.65;
  const targetLookY = player.pos.y + 1.36;
  const targetLookZ = pz + player.vel.z * 0.14 + rightZ * shoulder * 0.65;

  if (!player._camInitialized) {
    player._camPos.set(desiredX, desiredY, desiredZ);
    player._camLook.set(targetLookX, targetLookY, targetLookZ);
    player._camInitialized = true;
  } else {
    const posAlpha = 1 - Math.exp(-16 * safeDt);
    const lookAlpha = 1 - Math.exp(-20 * safeDt);
    player._camPos.x += (desiredX - player._camPos.x) * posAlpha;
    player._camPos.y += (desiredY - player._camPos.y) * posAlpha;
    player._camPos.z += (desiredZ - player._camPos.z) * posAlpha;
    player._camLook.x += (targetLookX - player._camLook.x) * lookAlpha;
    player._camLook.y += (targetLookY - player._camLook.y) * lookAlpha;
    player._camLook.z += (targetLookZ - player._camLook.z) * lookAlpha;
  }

  cam.position.copy(player._camPos);
  cam.lookAt(player._camLook);

  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  const sprintT = Math.max(
    0,
    Math.min(1, (horizSpeed - player.speedWalk) / Math.max(0.5, player.speedRun - player.speedWalk))
  );
  const targetFov = BASE_WALK_FOV + sprintT * 6.0;
  player._currentFov += (targetFov - player._currentFov) * (1 - Math.exp(-6.5 * safeDt));
  if (Math.abs(cam.fov - player._currentFov) > 0.03) {
    cam.fov = player._currentFov;
    cam.updateProjectionMatrix();
  }
}
