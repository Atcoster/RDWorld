import type { PlayerState } from "./playerConstants.ts";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

export function setGlbAnim(player: PlayerState, state: string): void {
  if (!player.mixer || state === player._animState) return;
  const next = player.actions[state];
  const prev = player._currentAction;
  if (!next) return;
  player._animState = state;
  if (prev === next) {
    next.paused = false;
    next.timeScale = 1;
    return;
  }
  next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
  if (prev) prev.crossFadeTo(next, 0.22, false);
  player._currentAction = next;
}

export function animateProceduralRig(
  player: PlayerState,
  dt: number,
  horizSpeed: number,
  run: boolean
): void {
  const r = player._procRig;
  if (!r) return;
  const k = 1 - Math.exp(-10 * dt);
  if (horizSpeed > 0.12) {
    const jogBlend = Math.max(run ? 0.35 : 0, smoothstep(4.2, 8.8, horizSpeed));
    const sprintBlend = smoothstep(8.0, 12.0, horizSpeed);
    const s = Math.sin(player._walkPhase);
    const c = Math.cos(player._walkPhase);
    const amp = 0.36 + 0.22 * smoothstep(1.8, 5.2, horizSpeed) + 0.22 * jogBlend + 0.08 * sprintBlend;

    r.legL.rotation.x += (s * amp - r.legL.rotation.x) * k;
    r.legR.rotation.x += (-s * amp - r.legR.rotation.x) * k;
    r.armL.rotation.x += (-s * amp * 0.88 - r.armL.rotation.x) * k;
    r.armR.rotation.x += (s * amp * 0.88 - r.armR.rotation.x) * k;
    r.armL.rotation.z += ((0.06 + 0.05 * jogBlend) - r.armL.rotation.z) * k;
    r.armR.rotation.z += (-(0.06 + 0.05 * jogBlend) - r.armR.rotation.z) * k;

    const bounce = Math.abs(c) * (0.018 + 0.028 * jogBlend + 0.012 * sprintBlend);
    r.torso.position.y += (0.92 + bounce - r.torso.position.y) * k;
    r.torso.position.x += (0 - r.torso.position.x) * k;
    r.torso.rotation.x += (0.02 + 0.11 * jogBlend + 0.04 * sprintBlend - r.torso.rotation.x) * k;
    r.torso.rotation.y += (s * (0.04 + 0.05 * jogBlend) - r.torso.rotation.y) * k;
    r.torso.rotation.z += (player._leanRoll - r.torso.rotation.z) * k;

    r.head.rotation.y += (Math.sin(player._walkPhase * 0.5) * 0.04 - r.head.rotation.y) * k;
    r.head.rotation.x += (-0.02 * jogBlend - r.head.rotation.x) * k;
    r.head.rotation.z += (-player._leanRoll * 0.45 - r.head.rotation.z) * k;
  } else {
    const idleK = 1 - Math.exp(-8 * dt);
    const shift = Math.sin(player._idleTime * 0.85);
    const breath = Math.sin(player._idleTime * 2.05);
    r.legL.rotation.x *= 1 - idleK;
    r.legR.rotation.x *= 1 - idleK;
    r.armL.rotation.x += (shift * 0.03 - r.armL.rotation.x) * idleK;
    r.armR.rotation.x += (-shift * 0.03 - r.armR.rotation.x) * idleK;
    r.armL.rotation.z += ((0.065 + breath * 0.014) - r.armL.rotation.z) * idleK;
    r.armR.rotation.z += (-(0.065 + breath * 0.014) - r.armR.rotation.z) * idleK;

    r.torso.position.x += (shift * 0.016 - r.torso.position.x) * idleK;
    r.torso.position.y += (0.92 + breath * 0.011 - r.torso.position.y) * idleK;
    r.torso.rotation.x *= 1 - idleK;
    r.torso.rotation.y += (shift * 0.025 - r.torso.rotation.y) * idleK;
    r.torso.rotation.z += (-shift * 0.022 - r.torso.rotation.z) * idleK;

    r.head.rotation.y += (Math.sin(player._idleTime * 0.58) * 0.13 - r.head.rotation.y) * idleK;
    r.head.rotation.x += (Math.sin(player._idleTime * 1.15) * 0.025 - r.head.rotation.x) * idleK;
    r.head.rotation.z += (shift * 0.018 - r.head.rotation.z) * idleK;
  }
}

export function updatePlayerAnimation(
  player: PlayerState,
  safeDt: number,
  horizSpeed: number,
  wantRun: boolean
): void {
  player._idleTime += safeDt;
  if (horizSpeed > 0.12) {
    const strideFreq = 6.2 + smoothstep(2.0, 12.0, horizSpeed) * 7.6;
    player._walkPhase += safeDt * strideFreq;
  }

  if (player.mixer) {
    const jogThreshold = 6.1;
    const isRunning = (wantRun && horizSpeed > 5.4) || horizSpeed > jogThreshold;
    const animState =
      player.moving === 0 ? "idle" : isRunning && player.actions.run ? "run" : "walk";
    setGlbAnim(player, animState);
    if (player._currentAction) {
      if (player._animState === "idle") {
        player._currentAction.timeScale = 1.0;
      } else if (player._animState === "run") {
        player._currentAction.timeScale = clamp(horizSpeed / 8.2, 0.72, 1.42);
      } else {
        player._currentAction.timeScale =
          player.moving > 0 ? clamp(horizSpeed / 4.4, 0.5, 1.55) : 0;
      }
    }
    player.mixer.update(safeDt);
    if (player.charRoot) {
      const k = 1 - Math.exp(-10 * safeDt);
      const speedLean = smoothstep(5.5, 12.0, horizSpeed) * 0.075;
      const idleSway = player.moving === 0 ? Math.sin(player._idleTime * 0.9) * 0.014 : 0;
      player.charRoot.rotation.z += (player._leanRoll * 0.85 + idleSway - player.charRoot.rotation.z) * k;
      player.charRoot.rotation.x += (speedLean - player.charRoot.rotation.x) * k;
    }
  } else if (player._procRig) {
    animateProceduralRig(player, safeDt, horizSpeed, wantRun);
  }
}
