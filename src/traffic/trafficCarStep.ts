import { evaluateCarSensors } from "./carSensors.ts";
import { isEdgeEntryClear } from "./headwayControl.ts";
import { chooseNextEdge, startCarTransition, stepCarTransition } from "./laneNavigation.ts";
import { checkHazardAhead, findOvertakeOffset, type OvertakeContext } from "./obstacleAvoidance.ts";
import { computePedestrianSpeedCap, hasVehicleWithin } from "./pedestrianAvoidance.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset, lerpAngle } from "./roadGraphHelpers.ts";
import type {
  EnvStateLike,
  ParkedVehicle,
  PlayerVehicleState,
  ProjOut,
  SampleOut,
  TrafficCar,
  TrafficPedestrian,
  WorldLike,
} from "./types.ts";

export interface CarStepEnv {
  graph: RoadGraph;
  world: WorldLike | null | undefined;
  cars: TrafficCar[];
  edgeBuckets: Map<number, TrafficCar[]>;
  transitionCars: TrafficCar[];
  carGrid: Map<number, TrafficCar[]>;
  pedGrid: Map<number, TrafficPedestrian[]>;
  activePedKeys: number[];
  parkedGrid: Map<number, ParkedVehicle[]>;
  playerVehicle: PlayerVehicleState | null;
  sample: SampleOut;
  sample2: SampleOut;
  proj: ProjOut;
  simTime: number;
  lastHornTime: number;
  hornCallback: ((x: number, z: number, intensity: number) => void) | null;
  spawnReplacement: (px: number, pz: number) => TrafficCar | null;
}

export function stepTrafficCars(
  env: CarStepEnv,
  safeDt: number,
  px: number,
  pz: number,
  envState: EnvStateLike | null | undefined
): void {
  const pv = env.playerVehicle;
  const pvHalfW = pv ? (pv.halfWidth || Math.min(1.05, (pv.radius || 2.2) * 0.45)) : 0;
  const pvHalfL = pv ? (pv.radius || 2.2) : 0;

  const overtakeCtx: OvertakeContext = {
    graph: env.graph,
    world: env.world,
    parkedGrid: env.parkedGrid,
    edgeBuckets: env.edgeBuckets,
    playerVehicle: pv,
    proj: env.proj,
    sample2: env.sample2,
  };

  for (let i = 0; i < env.cars.length; i++) {
    const c = env.cars[i];
    const spec = c.spec;

    if (c.alertTimer > 0) c.alertTimer = Math.max(0, c.alertTimer - safeDt);

    if (c.carjackLocked) {
      c.braking = true;
      c.speed = Math.max(0, c.speed - Math.max(spec.aiDecel * 2.4, 20.0) * safeDt);
      if (c.speed > 0.02) {
        let wx = c.wx + Math.sin(c.yaw) * c.speed * safeDt;
        let wz = c.wz + Math.cos(c.yaw) * c.speed * safeDt;
        if (env.world && typeof env.world.collide === "function") {
          [wx, wz] = env.world.collide(wx, wz, spec.halfWidth * 0.82);
        }
        c.wx = wx;
        c.wz = wz;
      }
      continue;
    }

    const roadCap = c.edge.cls <= 1 ? 1.18 : c.edge.cls === 2 ? 1.04 : c.edge.cls === 3 ? 0.88 : 0.70;
    const alertBoost = c.type === "police" && c.alertTimer > 0 ? 1.32 : 1.0;
    const baseDesiredSpeed =
      spec.aiSpeed *
      c.speedJitter *
      roadCap *
      alertBoost *
      (envState && (envState.weather === "rain" || envState.weather === "storm") ? 0.82 : 1.0);

    if (c.transition) {
      stepCarTransition(
        {
          carGrid: env.carGrid,
          computePedSpeedCap: (car, spd) => computePedestrianSpeedCap(env.pedGrid, env.activePedKeys, car, spd),
          checkHazardAhead,
          isEdgeEntryClear: (car, nextEdge, startS, nextOff) =>
            isEdgeEntryClear(env.graph, env.edgeBuckets, env.transitionCars, env.carGrid, env.sample2, car, nextEdge, startS, nextOff),
        },
        c, baseDesiredSpeed, safeDt, px, pz, Boolean(pv), pv ? pv.x : 0, pv ? pv.z : 0, pvHalfW
      );
      continue;
    }

    const distToEnd = c.edge.len - c.s;
    const sens = evaluateCarSensors(
      c, baseDesiredSpeed, distToEnd, env.graph, env.simTime,
      env.edgeBuckets, env.transitionCars, env.parkedGrid, env.proj,
      pv, pvHalfW, pvHalfL, px, pz
    );

    if (sens.obsNeedAvoid && !sens.atRedSignal && distToEnd > 8.0) {
      const passAvoid = findOvertakeOffset(overtakeCtx, c, sens.bestObsLat, sens.bestObsHalfW);
      if (passAvoid !== null) c.targetAvoid = passAvoid;
      else if (Math.abs(c.avoidOffset) > 0.3 && sens.bestObsGap > 2.0) c.targetAvoid = 0;
    } else if (!sens.baseLaneBlocked && !c.squeezeTried) {
      c.targetAvoid = 0;
    }

    const avoidRate = Math.min(1, safeDt * 4.5);
    c.avoidOffset += (c.targetAvoid - c.avoidOffset) * avoidRate;
    if (c.avoidOffset !== 0) {
      const maxAllowedLat = Math.max(0.2, c.edge.width * 0.5 - spec.halfWidth - 0.15);
      if (Math.abs(c.laneOffset) <= maxAllowedLat && Math.abs(c.laneOffset + c.avoidOffset) > maxAllowedLat) {
        c.avoidOffset = Math.sign(c.laneOffset + c.avoidOffset) * maxAllowedLat - c.laneOffset;
      }
    }

    const desiredSpeed = computePedestrianSpeedCap(env.pedGrid, env.activePedKeys, c, sens.desiredSpeed);

    if (sens.blockedByPlayer && c.speed < 0.8) {
      c.blockedByPlayerTime += safeDt;
      if (c.blockedByPlayerTime > 2.5 && !c.honkedForBlock && env.simTime - env.lastHornTime >= 3.0) {
        c.honkedForBlock = true;
        env.lastHornTime = env.simTime;
        if (env.hornCallback) env.hornCallback(c.wx, c.wz, 0.85);
      }
    } else if (c.speed > 2.5 || !sens.blockedByPlayer) {
      c.blockedByPlayerTime = 0;
      c.honkedForBlock = false;
    }

    if (c.speed < 0.4 && !sens.atRedSignal) {
      c.stuckTimer += safeDt;
      if (c.stuckTimer > 6.0) {
        const distToPlayer = Math.hypot(c.wx - px, c.wz - pz);
        if (distToPlayer > 38.0) {
          const fresh = env.spawnReplacement(px, pz);
          if (fresh) { env.cars[i] = fresh; continue; }
        } else if (!c.squeezeTried) {
          c.squeezeTried = true;
          const sq = findOvertakeOffset(overtakeCtx, c, c.laneOffset, spec.halfWidth * 0.7);
          if (sq !== null) {
            c.targetAvoid = sq;
          } else {
            const maxLat = Math.max(0.2, c.edge.width * 0.5 - spec.halfWidth - 0.15);
            c.targetAvoid = c.laneOffset > 0 ? Math.max(-maxLat, c.laneOffset - 1.1) - c.laneOffset : 0;
          }
        } else if (c.stuckTimer > 13.0) {
          const fresh = env.spawnReplacement(px, pz);
          if (fresh) { env.cars[i] = fresh; continue; }
        }
      }
    } else {
      c.stuckTimer = 0;
      c.squeezeTried = false;
    }

    c.braking = desiredSpeed < c.speed - 0.9 || (desiredSpeed < 0.25 && c.speed < 0.5);
    const accelRate = c.type === "police" && c.alertTimer > 0 ? spec.aiAccel * 1.35 : spec.aiAccel;
    const decelRate = sens.emergencyHeadwayBrake ? Math.max(spec.aiDecel * 2.8, 24.0) : spec.aiDecel;
    if (c.speed < desiredSpeed) c.speed = Math.min(desiredSpeed, c.speed + accelRate * safeDt);
    else c.speed = Math.max(desiredSpeed, c.speed - decelRate * safeDt);

    c.s += c.speed * safeDt;

    if (c.s >= c.edge.len - 1.0) {
      const nextEdge = chooseNextEdge(c);
      if (nextEdge) {
        const nextLaneIdx = nextEdge.width >= 10 && Math.random() < 0.45 ? 1 : 0;
        const nextOffset = computeLaneOffset(nextEdge, nextLaneIdx, c.type);
        const startS = Math.min(nextEdge.len * 0.25, 3.0);
        if (isEdgeEntryClear(env.graph, env.edgeBuckets, env.transitionCars, env.carGrid, env.sample2, c, nextEdge, startS, nextOffset)) {
          startCarTransition(env.graph, env.sample2, c, nextEdge, nextLaneIdx, nextOffset, startS);
        } else {
          c.s = Math.max(0, c.edge.len - 1.0);
          c.speed = 0;
          c.braking = true;
        }
      } else {
        const fresh = env.spawnReplacement(px, pz);
        if (fresh) env.cars[i] = fresh;
        else env.cars.splice(i, 1);
        continue;
      }
    }

    let effOffset = c.laneOffset + c.avoidOffset;
    if (c.type === "motoconcho" && !hasVehicleWithin(env.carGrid, env.parkedGrid, pv, c, 7.0)) {
      effOffset += Math.sin(env.simTime * 1.6 + c.weavePhase) * 0.34;
    }
    env.graph.sampleEdge(c.edge, c.s, effOffset, env.sample);
    let wx = env.sample.x;
    let wz = env.sample.z;
    if (env.world && typeof env.world.collide === "function") {
      [wx, wz] = env.world.collide(wx, wz, spec.halfWidth * 0.82);
    }

    const moveDx = wx - c.wx;
    const moveDz = wz - c.wz;
    c.wx = wx;
    c.wz = wz;
    if (moveDx * moveDx + moveDz * moveDz > 1e-4 && (Math.abs(c.avoidOffset) > 0.05 || Math.abs(c.targetAvoid - c.avoidOffset) > 0.05)) {
      const blendedYaw = lerpAngle(env.sample.yaw, Math.atan2(moveDx, moveDz), 0.78);
      c.yaw = lerpAngle(c.yaw, blendedYaw, Math.min(1, safeDt * 11));
    } else {
      c.yaw = lerpAngle(c.yaw, env.sample.yaw, Math.min(1, safeDt * 14));
    }
  }
}
