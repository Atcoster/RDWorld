import type { EnvStateLike } from "../traffic/index.ts";
import type { ActiveVehicleState, PlayerLike, TrafficLike } from "./types.ts";
import type { MouseInputState } from "./vehicleInputBindings.ts";

export function syncFastTravelVehicle(
  a: ActiveVehicleState,
  player: PlayerLike | null | undefined,
  traffic: TrafficLike | null | undefined,
  onTeleport: () => void
): void {
  if (!player) return;
  if (Math.hypot(player.pos.x - a.x, player.pos.z - a.z) <= 15.0) return;
  let tx = player.pos.x;
  let tz = player.pos.z;
  let tyaw = player.facing || a.yaw;
  if (traffic && typeof traffic.getNearestRoadSpawn === "function") {
    const spot = traffic.getNearestRoadSpawn(tx, tz, 90);
    if (spot) {
      tx = spot.x;
      tz = spot.z;
      tyaw = spot.yaw;
    }
  }
  a.x = tx;
  a.z = tz;
  a.yaw = tyaw;
  a.vx = 0;
  a.vz = 0;
  a.vForward = 0;
  a.vLat = 0;
  onTeleport();
}

export interface DriveInputs {
  throttleIn: number;
  brakeIn: number;
  steerInput: number;
  handbrake: boolean;
  boostIn: boolean;
}

export interface DynamicsStepResult {
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  prevVFwd: number;
  absFwd: number;
  drifting: boolean;
}

export function readDriveInputs(
  typing: boolean,
  keys: Record<string, boolean>,
  player: PlayerLike | null | undefined,
  _mouse: MouseInputState
): DriveInputs {
  const k = typing ? {} : keys;
  const pk = (!typing && player && player.keys) || {};
  const kbThrottle = k["KeyW"] || k["ArrowUp"] || pk["KeyW"] || pk["ArrowUp"] ? 1 : 0;
  const kbBrake = k["KeyS"] || k["ArrowDown"] || pk["KeyS"] || pk["ArrowDown"] ? 1 : 0;
  const kbLeft = k["KeyA"] || k["ArrowLeft"] || pk["KeyA"] || pk["ArrowLeft"] ? 1 : 0;
  const kbRight = k["KeyD"] || k["ArrowRight"] || pk["KeyD"] || pk["ArrowRight"] ? 1 : 0;
  const handbrake = Boolean(k["Space"] || pk["Space"]);

  const throttleIn = kbThrottle;
  const brakeIn = kbBrake;
  const steerInput = kbLeft - kbRight;
  const boostIn = Boolean(
    (k["ShiftLeft"] || k["ShiftRight"] || pk["ShiftLeft"] || pk["ShiftRight"]) &&
    throttleIn > 0 &&
    !handbrake
  );
  return { throttleIn, brakeIn, steerInput, handbrake, boostIn };
}

export function stepVehicleDynamics(
  a: ActiveVehicleState,
  inputs: DriveInputs,
  envState: EnvStateLike | null | undefined,
  safeDt: number
): DynamicsStepResult {
  const spec = a.spec;
  const prof = a.profile;
  const { throttleIn, brakeIn, steerInput, handbrake, boostIn } = inputs;

  let fx = Math.sin(a.yaw);
  let fz = Math.cos(a.yaw);
  let rx = -fz;
  let rz = fx;

  let vFwd = a.vx * fx + a.vz * fz;
  let vLat = a.vx * rx + a.vz * rz;
  const absFwd = Math.abs(vFwd);

  const maxFwd = prof.topSpeedKmh / 3.6;
  const maxRev = prof.reverseKmh / 3.6;
  const effMaxFwd = maxFwd * (boostIn ? 1.16 : 1.0);
  const effAccel = prof.accel * (boostIn ? 1.26 : 1.0);

  let accelCmd = 0;
  let braking = false;

  if (throttleIn > 0) {
    if (vFwd < -0.25) {
      accelCmd = prof.brake * throttleIn;
      braking = true;
    } else {
      const speedRatio = Math.min(1, Math.max(0, vFwd / effMaxFwd));
      const torqueCurve = 1.08 - 0.62 * Math.pow(speedRatio, 1.35);
      accelCmd = effAccel * Math.max(0.20, torqueCurve) * throttleIn;
    }
  } else if (brakeIn > 0) {
    if (vFwd > 0.25) {
      accelCmd = -prof.brake * brakeIn;
      braking = true;
    } else {
      const revRatio = Math.min(1, Math.max(0, -vFwd / maxRev));
      accelCmd = -prof.accel * 0.74 * (1 - 0.60 * revRatio) * brakeIn;
    }
  } else if (absFwd > 0.08) {
    accelCmd = -Math.sign(vFwd) * (prof.rollDrag + prof.drag * absFwd * 0.12);
  } else {
    vFwd = 0;
  }

  if (handbrake) {
    braking = true;
    if (absFwd > 0.25) accelCmd -= Math.sign(vFwd) * (prof.brake * 0.40);
    else vFwd = 0;
  }

  const rainSlip = envState && (envState.weather === "rain" || envState.weather === "storm") ? 0.84 : 1.0;

  const prevVFwd = vFwd;
  vFwd += accelCmd * safeDt;
  if (vFwd > effMaxFwd) vFwd = effMaxFwd;
  if (vFwd < -maxRev) vFwd = -maxRev;
  if (throttleIn <= 0 && brakeIn <= 0 && prevVFwd * vFwd < 0) vFwd = 0;

  const speedAtten = 1 / (1 + Math.pow(absFwd * 0.046, 1.25));
  const targetSteer = steerInput * prof.steerMax * speedAtten;
  const isCounterSteer = Math.abs(steerInput) > 0.01 && steerInput * a.steerAngle < -0.01;
  const steerRate =
    Math.abs(steerInput) > 0.01 ? prof.steerSpeed * (isCounterSteer ? 1.85 : 1.0) : prof.steerReturn;
  a.steerAngle += (targetSteer - a.steerAngle) * (1 - Math.exp(-steerRate * safeDt));

  if (absFwd > 0.10) {
    const lowSpeedBoost = absFwd < 6.0 ? 1 + 0.34 * (1 - absFwd / 6.0) : 1.0;
    let yawRate = (vFwd / spec.wheelbase) * Math.tan(a.steerAngle) * lowSpeedBoost;
    if (handbrake && absFwd > 4.2 && Math.abs(steerInput) > 0) yawRate *= 1.42;
    a.yaw += yawRate * safeDt;
  }

  fx = Math.sin(a.yaw);
  fz = Math.cos(a.yaw);
  rx = -fz;
  rz = fx;

  const drifting = handbrake && absFwd > 5.0 && Math.abs(a.steerAngle) > 0.08;
  const effGrip = (drifting ? prof.driftGrip : prof.grip) * rainSlip;
  if (drifting) {
    vLat -= Math.sign(a.steerAngle) * Math.min(3.5, absFwd * 0.18) * safeDt * 4.5;
  }
  vLat *= Math.exp(-effGrip * safeDt);
  if (Math.abs(vLat) < 0.02) vLat = 0;

  a.vx = fx * vFwd + rx * vLat;
  a.vz = fz * vFwd + rz * vLat;
  a.vForward = vFwd;
  a.vLat = vLat;
  a.braking = braking;
  a.drifting = drifting;

  return { fx, fz, rx, rz, prevVFwd, absFwd, drifting };
}

export function computeGearAndRpm(a: ActiveVehicleState, throttleIn: number): void {
  const kmh = Math.abs(a.vForward) * 3.6;
  if (a.vForward < -0.4) {
    a.gear = "R";
    a.rpm = 1200 + Math.min(3500, kmh * 110);
  } else if (kmh < 1.2) {
    a.gear = "N";
    a.rpm = 820 + (throttleIn ? 1400 : 0);
  } else if (kmh < 22) {
    a.gear = "1";
    a.rpm = 1400 + (kmh / 22) * 3600;
  } else if (kmh < 45) {
    a.gear = "2";
    a.rpm = 1900 + ((kmh - 22) / 23) * 3400;
  } else if (kmh < 72) {
    a.gear = "3";
    a.rpm = 2100 + ((kmh - 45) / 27) * 3200;
  } else if (kmh < 98) {
    a.gear = "4";
    a.rpm = 2300 + ((kmh - 72) / 26) * 3000;
  } else {
    a.gear = "5";
    a.rpm = 2500 + Math.min(3200, ((kmh - 98) / 30) * 3000);
  }
}
