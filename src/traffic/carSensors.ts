import { evaluateParkedAndPlayerObstacles, type ObstacleSensorAccum } from "./carObstacleSensors.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { vehiclesObbClose } from "./roadGraphHelpers.ts";
import { getSignalStateAt } from "./signalSystem.ts";
import type { ParkedVehicle, PlayerVehicleState, ProjOut, TrafficCar } from "./types.ts";

export interface SensorState extends ObstacleSensorAccum {
  atRedSignal: boolean;
  emergencyHeadwayBrake: boolean;
}

export function evaluateCarSensors(
  c: TrafficCar,
  baseDesiredSpeed: number,
  distToEnd: number,
  graph: RoadGraph,
  simTime: number,
  edgeBuckets: Map<number, TrafficCar[]>,
  transitionCars: TrafficCar[],
  parkedGrid: Map<number, ParkedVehicle[]>,
  proj: ProjOut,
  pv: PlayerVehicleState | null,
  pvHalfW: number,
  pvHalfL: number,
  px: number,
  pz: number
): SensorState {
  const spec = c.spec;
  const curLat = c.laneOffset + c.avoidOffset;
  let desiredSpeed = baseDesiredSpeed;
  let atRedSignal = false;
  let emergencyHeadwayBrake = false;
  let baseLaneBlocked = false;
  let obsNeedAvoid = false;
  let bestObsGap = Infinity;
  let bestObsLat = c.laneOffset;
  let bestObsHalfW = 0.95;

  const toNode = c.edge.toNode;
  if (toNode && toNode.hasSignal && distToEnd < 32.0) {
    const stopLine = Math.max(4.8, toNode.radius + spec.length * 0.5);
    const distToStop = distToEnd - stopLine;
    const sigState = getSignalStateAt(graph, simTime, toNode.x, toNode.z, c.edge.approachGroup);
    if (sigState === "red" || (sigState === "yellow" && distToStop > 7.5)) {
      atRedSignal = true;
      if (distToStop <= 0.6) {
        desiredSpeed = 0;
      } else if (distToStop < 24.0) {
        const maxSafeV = Math.sqrt(Math.max(0, 2 * (spec.aiDecel * 0.65) * distToStop));
        desiredSpeed = Math.min(desiredSpeed, maxSafeV);
      }
    }
  } else if (distToEnd < 16.0 && toNode && toNode.outEdges.length > 1) {
    desiredSpeed = Math.min(desiredSpeed, 9.5);
  }

  const bucket = edgeBuckets.get(c.edge.id);
  if (bucket && bucket.length > 1) {
    let minGap = Infinity;
    let leadSpeed = desiredSpeed;
    let leadOther: TrafficCar | null = null;
    for (let j = 0; j < bucket.length; j++) {
      const other = bucket[j];
      if (other === c) continue;
      const oLat = other.laneOffset + (other.avoidOffset || 0);
      const ds = other.s - c.s;
      const isAhead = ds > 0 || (ds === 0 && other.id > c.id);
      const bumperGap = ds - (spec.length * 0.5 + other.spec.length * 0.5);
      if (ds >= -other.spec.length * 0.5 - 2.0 && ds <= 18.0) {
        if (Math.abs(oLat - c.laneOffset) < spec.halfWidth + other.spec.halfWidth + 0.40) {
          if (other.speed < Math.max(2.5, baseDesiredSpeed * 0.45)) baseLaneBlocked = true;
        }
      }
      if (!isAhead || ds > 38) continue;
      const latDiff = Math.abs(oLat - curLat);
      const latLimit = Math.max(spec.halfWidth + other.spec.halfWidth + 0.48, 3.25);
      if (latDiff > latLimit && Math.hypot(ds, latDiff) > 3.45) continue;
      if (bumperGap < minGap) {
        minGap = bumperGap;
        leadSpeed = other.speed;
        leadOther = other;
      }
    }
    if (minGap < 28.0) {
      const minRequiredBumperGap = 2.8;
      const safeGap = minRequiredBumperGap + 1.0 + c.speed * 1.05;
      if (minGap <= minRequiredBumperGap + 0.25) {
        desiredSpeed = 0;
        if (minGap < minRequiredBumperGap + 0.05) emergencyHeadwayBrake = true;
      } else if (minGap < safeGap) {
        const ratio = Math.max(0, (minGap - minRequiredBumperGap) / Math.max(0.6, safeGap - minRequiredBumperGap));
        const brakeV = Math.sqrt(Math.max(0, 2 * (spec.aiDecel * 0.72) * (minGap - minRequiredBumperGap)));
        desiredSpeed = Math.min(desiredSpeed, leadSpeed * ratio, brakeV + leadSpeed * 0.5);
      } else {
        desiredSpeed = Math.min(desiredSpeed, leadSpeed + (minGap - safeGap) * 0.5);
      }
      if (!atRedSignal && leadOther && minGap < 18.0 && leadOther.speed < Math.max(2.5, baseDesiredSpeed * 0.45)) {
        if (minGap < bestObsGap) {
          obsNeedAvoid = true;
          bestObsGap = minGap;
          bestObsLat = leadOther.laneOffset + (leadOther.avoidOffset || 0);
          bestObsHalfW = leadOther.spec.halfWidth;
        }
      }
    }
  }

  if (distToEnd < 22.0) {
    const fx = Math.sin(c.yaw);
    const fz = Math.cos(c.yaw);
    const cHL = spec.length * 0.5;
    for (let j = 0; j < transitionCars.length; j++) {
      const other = transitionCars[j];
      const dx = other.wx - c.wx;
      const dz = other.wz - c.wz;
      const d2 = dx * dx + dz * dz;
      if (d2 > 26.0 * 26.0) continue;
      const d = Math.sqrt(d2);
      const forward = dx * fx + dz * fz;
      if (forward <= 0.1 && d > 4.0) continue;
      const oHL = other.spec.length * 0.5;
      const lateral = Math.abs(dx * (-fz) + dz * fx);
      const obbClose = d < 9.5 && vehiclesObbClose(
        c.wx, c.wz, c.yaw, spec.halfWidth, cHL,
        other.wx, other.wz, other.yaw, other.spec.halfWidth, oHL, 0.55
      );
      if (!obbClose && lateral >= Math.max(spec.halfWidth + other.spec.halfWidth + 0.55, 3.25) && d >= 3.6) continue;
      const bumperGap = (forward > 0 ? forward : d) - (cHL + oHL);
      if (bumperGap <= 3.0 || d < 3.45 || obbClose) {
        desiredSpeed = 0;
        if (bumperGap < 2.8 || d < 3.3) emergencyHeadwayBrake = true;
      } else if (bumperGap < 16.0) {
        const safeV = Math.sqrt(Math.max(0, 2 * (spec.aiDecel * 0.75) * (bumperGap - 2.8)));
        desiredSpeed = Math.min(desiredSpeed, safeV);
      }
    }
  }

  const acc: SensorState = {
    desiredSpeed,
    atRedSignal,
    emergencyHeadwayBrake,
    baseLaneBlocked,
    obsNeedAvoid,
    bestObsGap,
    bestObsLat,
    bestObsHalfW,
    blockedByPlayer: false,
  };
  evaluateParkedAndPlayerObstacles(c, graph, parkedGrid, proj, pv, pvHalfW, pvHalfL, px, pz, acc);
  return acc;
}
