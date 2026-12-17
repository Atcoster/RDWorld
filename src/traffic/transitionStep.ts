import { lerpAngle, vehiclesObbClose } from "./roadGraphHelpers.ts";
import type { RoadEdge, TrafficCar } from "./types.ts";

export interface TransitionStepContext {
  carGrid: Map<number, TrafficCar[]>;
  computePedSpeedCap: (c: TrafficCar, desiredSpeed: number) => number;
  checkHazardAhead: (c: TrafficCar, hx: number, hz: number, r: number) => boolean;
  isEdgeEntryClear: (c: TrafficCar, nextEdge: RoadEdge, startS: number, nextOffset: number) => boolean;
}

export function stepCarTransition(
  ctx: TransitionStepContext,
  c: TrafficCar,
  desiredSpeed: number,
  safeDt: number,
  px: number,
  pz: number,
  hasPv: boolean,
  pvX: number,
  pvZ: number,
  pvHalfW: number
): void {
  const tr = c.transition!;
  const spec = c.spec;
  const turnSpeed = Math.min(desiredSpeed, c.type === "police" && c.alertTimer > 0 ? 11.5 : 8.5);
  const turnPedCap = ctx.computePedSpeedCap(c, turnSpeed);
  let yieldStop =
    turnPedCap < 0.2 ||
    ctx.checkHazardAhead(c, px, pz, 0.45) ||
    (hasPv && ctx.checkHazardAhead(c, pvX, pvZ, pvHalfW));
  let turnCap = Math.min(turnSpeed, turnPedCap);
  let emergencyBrake = false;

  const cfx = Math.sin(c.yaw);
  const cfz = Math.cos(c.yaw);
  const cHL = spec.length * 0.5;
  const minGx = Math.floor((c.wx - 12) / 16);
  const maxGx = Math.floor((c.wx + 12) / 16);
  const minGz = Math.floor((c.wz - 12) / 16);
  const maxGz = Math.floor((c.wz + 12) / 16);

  for (let gz = minGz; gz <= maxGz; gz++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
      const arr = ctx.carGrid.get(key);
      if (!arr || !arr.length) continue;
      for (let j = 0; j < arr.length; j++) {
        const other = arr[j];
        if (other === c) continue;
        const dx = other.wx - c.wx;
        const dz = other.wz - c.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 11.5 * 11.5) continue;
        const d = Math.sqrt(d2);
        const oHL = other.spec.length * 0.5;
        const reqDist = Math.max(3.4, cHL + oHL + 0.8);
        const forward = dx * cfx + dz * cfz;
        const ofx = Math.sin(other.yaw);
        const ofz = Math.cos(other.yaw);
        const relVx = cfx * c.speed - ofx * other.speed;
        const relVz = cfz * c.speed - ofz * other.speed;
        const closing = d > 1e-4 ? (dx * relVx + dz * relVz) / d : 0;
        const obbClose = d < 9.5 && vehiclesObbClose(
          c.wx, c.wz, c.yaw, spec.halfWidth, cHL,
          other.wx, other.wz, other.yaw, other.spec.halfWidth, oHL, 0.55
        );

        if (d < 9.0 && (d < reqDist + 1.2 || obbClose)) {
          const shouldYield =
            forward > 0.25 ||
            (closing > 0.05 && (!other.transition || other.speed < 0.6 || c.id < other.id)) ||
            (d < 3.45 && c.id < other.id);
          if (shouldYield) {
            if (d < 3.45 || obbClose || d < reqDist * 0.88) {
              yieldStop = true;
              emergencyBrake = true;
            } else {
              const safeV = Math.max(0, (d - 3.2) * 1.35);
              if (safeV < turnCap) turnCap = safeV;
            }
          }
        }
      }
    }
  }

  const targetV = yieldStop ? 0 : turnCap;
  c.braking = targetV < c.speed - 0.8 || targetV < 0.2;
  const decelRate = emergencyBrake ? Math.max(spec.aiDecel * 3.0, 26.0) : spec.aiDecel;
  if (c.speed < targetV) c.speed = Math.min(targetV, c.speed + spec.aiAccel * safeDt);
  else c.speed = Math.max(targetV, c.speed - decelRate * safeDt);

  const nextProg = tr.progress + (c.speed * safeDt) / tr.length;
  if (nextProg >= 1.0) {
    if (ctx.isEdgeEntryClear(c, tr.nextEdge, tr.nextS, tr.nextOffset)) {
      c.edge = tr.nextEdge;
      c.s = tr.nextS;
      c.laneIdx = tr.nextLaneIdx;
      c.laneOffset = tr.nextOffset;
      c.avoidOffset = 0;
      c.targetAvoid = 0;
      c.transition = null;
    } else {
      tr.progress = Math.min(0.99, tr.progress);
      c.speed = 0;
      c.braking = true;
    }
  } else {
    tr.progress = nextProg;
    const u = Math.max(0, Math.min(1, tr.progress));
    const inv = 1 - u;
    const b0 = inv * inv * inv;
    const b1 = 3 * inv * inv * u;
    const b2 = 3 * inv * u * u;
    const b3 = u * u * u;
    c.wx = b0 * tr.p0x + b1 * tr.p1x + b2 * tr.p2x + b3 * tr.p3x;
    c.wz = b0 * tr.p0z + b1 * tr.p1z + b2 * tr.p2z + b3 * tr.p3z;
    const tx = 3 * inv * inv * (tr.p1x - tr.p0x) + 6 * inv * u * (tr.p2x - tr.p1x) + 3 * u * u * (tr.p3x - tr.p2x);
    const tz = 3 * inv * inv * (tr.p1z - tr.p0z) + 6 * inv * u * (tr.p2z - tr.p1z) + 3 * u * u * (tr.p3z - tr.p2z);
    if (tx * tx + tz * tz > 1e-5) {
      c.yaw = lerpAngle(c.yaw, Math.atan2(tx, tz), Math.min(1, safeDt * 12));
    }
  }
}
