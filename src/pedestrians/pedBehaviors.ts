import type { Pedestrian } from "./pedConstants.ts";

export function animatePed(
  ped: Pedestrian,
  dt: number,
  moveSpeed: number,
  isPaused: boolean,
  distToPlayer: number
): void {
  const v = ped.visual;
  if (v.isGLB && v.mixer) {
    if (distToPlayer < 100 && v.actions) {
      const want = isPaused ? v.actions.idle || v.actions.walk : v.actions.walk || v.actions.idle;
      if (want && want !== v.currentAction) {
        want.reset().play();
        if (v.currentAction) v.currentAction.crossFadeTo(want, 0.2, false);
        v.currentAction = want;
      }
      if (v.currentAction) {
        if (isPaused && v.currentAction === v.actions.walk && !v.actions.idle) {
          v.currentAction.timeScale = 0;
        } else {
          v.currentAction.timeScale = isPaused ? 0.85 : Math.max(0.65, moveSpeed / 1.35);
        }
      }
      v.mixer.update(dt);
    }
    return;
  }

  const r = v.rig;
  if (!r) return;

  if (ped.state === "seated") {
    ped.phase += dt * 1.4;
    r.torso.position.y = 0.50;
    r.torso.rotation.x = -0.06;
    r.torso.rotation.y = Math.sin(ped.phase * 0.4 + ped.id) * 0.06;
    r.legL.position.y = 0.50;
    r.legR.position.y = 0.50;
    r.legL.rotation.x = 0;
    r.legR.rotation.x = 0;
    r.armL.rotation.x = -0.58 + Math.sin(ped.phase * 0.7) * 0.06;
    r.armR.rotation.x = -0.62 + Math.cos(ped.phase * 0.9 + ped.id) * 0.12;
    r.armL.rotation.z = 0.08;
    r.armR.rotation.z = -0.08;
    r.head.rotation.y = ped.headYaw + Math.sin(ped.phase * 0.55 + ped.id) * 0.28;
    return;
  }

  if (ped.role === "amet") {
    ped.phase += dt * 2.8;
    const damp = 1 - Math.exp(-8 * dt);
    r.legL.rotation.x *= 1 - damp;
    r.legR.rotation.x *= 1 - damp;
    r.torso.position.y = 0.90 + Math.sin(ped.phase * 0.6) * 0.008;
    r.torso.rotation.x *= 1 - damp;
    r.torso.rotation.y = Math.sin(ped.phase * 0.4) * 0.06;
    if (ped.signalState === "red" || ped.signalState === "yellow") {
      r.armR.rotation.x = -1.52 + Math.sin(ped.phase * 0.8) * 0.04;
      r.armR.rotation.z = -0.14;
      r.armL.rotation.x = -0.55;
      r.armL.rotation.z = 0.18;
    } else {
      r.armR.rotation.x = -0.95 + Math.sin(ped.phase * 2.2) * 0.36;
      r.armR.rotation.y = 0.32 + Math.cos(ped.phase * 2.2) * 0.38;
      r.armR.rotation.z = -0.22;
      r.armL.rotation.x = -0.35;
      r.armL.rotation.z = 0.12;
    }
    r.head.rotation.y = ped.headYaw + Math.sin(ped.phase * 0.75) * 0.38;
    return;
  }

  if (ped.role === "tourist") {
    ped.phase += dt * 1.6;
    const damp = 1 - Math.exp(-8 * dt);
    r.legL.rotation.x *= 1 - damp;
    r.legR.rotation.x *= 1 - damp;
    r.torso.position.y = 0.90 + Math.sin(ped.phase) * 0.007;
    r.torso.rotation.x *= 1 - damp;
    if (Math.sin(ped.phase * 0.45 + ped.id) > 0.15) {
      r.armR.rotation.x = -1.32;
      r.armR.rotation.z = 0.12;
      r.armL.rotation.x = -0.85;
      r.armL.rotation.z = -0.18;
      r.head.rotation.y = ped.headYaw * 0.4;
    } else {
      r.armR.rotation.x = -0.45 + Math.sin(ped.phase * 0.8) * 0.06;
      r.armR.rotation.z = -0.08;
      r.armL.rotation.x = -0.18;
      r.armL.rotation.z = 0.08;
      r.head.rotation.y = ped.headYaw + Math.sin(ped.phase * 0.55 + ped.id) * 0.36;
    }
    return;
  }

  if (ped.state === "stumble") {
    ped.phase += dt * 12.0;
    r.torso.position.y = 0.88;
    r.torso.rotation.x = -0.18;
    r.torso.rotation.y = Math.sin(ped.phase) * 0.14;
    r.armL.rotation.x = -1.05;
    r.armR.rotation.x = -0.95;
    r.armL.rotation.z = 0.34;
    r.armR.rotation.z = -0.34;
    r.legL.rotation.x = -0.24;
    r.legR.rotation.x = 0.28;
    r.head.rotation.y = Math.sin(ped.phase * 1.4) * 0.35;
    return;
  }

  if (!isPaused && moveSpeed > 0.15) {
    const isFlee = ped.state === "flee" || ped.state === "dodge" || Boolean(ped.alertTarget);
    ped.phase += dt * (isFlee ? 4.8 + moveSpeed * 1.85 : 4.6 + moveSpeed * 1.9);
    const s = Math.sin(ped.phase);
    const amp = isFlee ? Math.min(0.75, 0.30 + moveSpeed * 0.08) : Math.min(0.55, 0.25 + moveSpeed * 0.18);
    r.legL.rotation.x = s * amp;
    r.legR.rotation.x = -s * amp;
    r.armL.rotation.x = -s * amp * (isFlee ? 1.05 : 0.8);
    r.armR.rotation.x = s * amp * (isFlee ? 1.05 : 0.8);
    r.armR.rotation.y = 0;
    r.armL.rotation.z = isFlee ? 0.10 : 0.05;
    r.armR.rotation.z = isFlee ? -0.10 : -0.05;
    r.torso.position.y = 0.90 + Math.abs(Math.cos(ped.phase)) * (isFlee ? 0.036 : 0.022);
    r.torso.rotation.x = isFlee ? 0.16 : 0;
    r.torso.rotation.y = s * (isFlee ? 0.09 : 0.05);
    const lookAmp = ped.partnerId >= 0 ? 0.26 : 0.10;
    const idleGlance = Math.sin(ped.phase * 0.35 + ped.id) * lookAmp;
    r.head.rotation.y = Math.abs(ped.headYaw) > 0.03 ? ped.headYaw : idleGlance;
    return;
  }

  ped.phase += dt * 1.8;
  const damp = 1 - Math.exp(-8 * dt);
  r.legL.rotation.x *= 1 - damp;
  r.legR.rotation.x *= 1 - damp;
  r.torso.rotation.x *= 1 - damp;
  r.torso.rotation.y *= 1 - damp;
  r.torso.position.y = 0.90 + Math.sin(ped.phase) * 0.008;

  if (ped.state === "crossing_wait") {
    r.head.rotation.y = Math.abs(ped.headYaw) > 0.03 ? ped.headYaw : Math.sin(ped.phase * 1.4) * 0.62;
    r.armL.rotation.x *= 1 - damp;
    r.armR.rotation.x *= 1 - damp;
  } else if (ped.state === "conversation") {
    r.head.rotation.y = Math.sin(ped.phase * 0.8 + ped.id) * 0.24;
    r.head.rotation.x = Math.sin(ped.phase * 1.9 + ped.id) * 0.08;
    r.armR.rotation.x = -0.48 + Math.sin(ped.phase * 1.7 + ped.id) * 0.28;
    r.armR.rotation.z = -0.10 + Math.cos(ped.phase * 1.3) * 0.06;
    r.armL.rotation.x = -0.26 + Math.cos(ped.phase * 1.2 + ped.id) * 0.14;
  } else if (ped.state === "bus_wait") {
    r.head.rotation.y = Math.abs(ped.headYaw) > 0.03 ? ped.headYaw : Math.sin(ped.phase * 0.7 + ped.id) * 0.45;
    r.armL.rotation.x = -0.55 + Math.sin(ped.phase * 0.6) * 0.08;
    r.armR.rotation.x *= 1 - damp;
  } else if (ped.role === "vendor" || ped.role === "shopper" || ped.state === "shop_pause") {
    r.head.rotation.y = Math.abs(ped.headYaw) > 0.03 ? ped.headYaw : Math.sin(ped.phase * 0.6 + ped.id) * 0.35;
    r.armR.rotation.x = -0.28 + Math.sin(ped.phase * 1.1) * 0.14;
    r.armL.rotation.x = -0.14 + Math.cos(ped.phase * 0.9) * 0.08;
  } else {
    r.head.rotation.y = Math.abs(ped.headYaw) > 0.03 ? ped.headYaw : Math.sin(ped.phase * 0.5 + ped.id) * 0.32;
    r.armL.rotation.x *= 1 - damp;
    r.armR.rotation.x *= 1 - damp;
  }
}
