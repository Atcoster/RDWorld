import { getNeighborhoodAt } from "../geo/index.ts";
import { clampEdgeHeadways } from "./headwayControl.ts";
import { getTimeOfDayTrafficFactor, isPointInZonaColonial } from "./roadGraphHelpers.ts";
import { stepTrafficCars, type CarStepEnv } from "./trafficCarStep.ts";
import { rebuildTrafficGraph, type TrafficUpdateState } from "./trafficGraphSync.ts";
import { rebuildCarGrid, rebuildParkedGrid, rebuildPedGrid } from "./trafficGrid.ts";
import { enforceActiveVehicleSeparation } from "./trafficSeparation.ts";
import { spawnTrafficCar } from "./trafficSpawner.ts";
import type { EnvStateLike, TrafficCar, TrafficPedestrian } from "./types.ts";

export { rebuildTrafficGraph, type TrafficUpdateState };

export const MAX_MOVING_CARS = 140;
export const BASE_MOVING_TARGET = 86;

export function runTrafficUpdateStep(
  state: TrafficUpdateState,
  safeDt: number,
  px: number,
  pz: number,
  envState: EnvStateLike | null | undefined,
  pedList: TrafficPedestrian[] | null
): boolean {
  const now = performance.now();
  const sig = state.tileSignature();
  const moved = Math.hypot(px - state.lastRebuildX, pz - state.lastRebuildZ);
  if (
    (sig !== state.lastTileSig && now - state.tRebuild > 900) ||
    moved > 190 ||
    (state.graph.edges.length === 0 && now - state.tRebuild > 1200)
  ) {
    state.tRebuild = now;
    rebuildTrafficGraph(state, px, pz);
  }

  if (state.graph.edges.length === 0) return false;

  let nbFactor = 1.0;
  try {
    const nb = getNeighborhoodAt(px, pz);
    if (nb && typeof nb.trafficFactor === "number") nbFactor = nb.trafficFactor;
  } catch {
    nbFactor = 1.0;
  }
  const todFactor = getTimeOfDayTrafficFactor(envState && envState.timeHours);
  const targetCount = Math.min(
    MAX_MOVING_CARS,
    Math.max(0, Math.round(BASE_MOVING_TARGET * nbFactor * todFactor * state.densityFactor))
  );

  for (let i = state.cars.length - 1; i >= 0; i--) {
    const c = state.cars[i];
    if (c.carjackLocked) continue;
    const d = Math.hypot(c.wx - px, c.wz - pz);
    if (d > 540 || (state.cars.length > targetCount + 12 && d > 210)) {
      state.cars.splice(i, 1);
    }
  }

  let spawns = 0;
  const initialFill = state.cars.length < targetCount * 0.45;
  while (state.cars.length < targetCount && spawns < (initialFill ? 14 : 3)) {
    spawns++;
    const nc = spawnTrafficCar(
      state.graph, state.cars, state.parked, state.sample, state.allocId, px, pz, !initialFill
    );
    if (nc) state.cars.push(nc);
  }

  state.edgeBuckets.clear();
  state.transitionCars.length = 0;
  rebuildCarGrid(state.cars, state.carGrid, state.activeCarKeys);
  for (let i = state.cars.length - 1; i >= 0; i--) {
    const c = state.cars[i];
    if (!c.carjackLocked && (c.type === "bus" || c.type === "truck")) {
      const edgeBad =
        !c.edge ||
        c.edge.noHeavy ||
        c.edge.isColonial ||
        c.edge.width < 8.5 ||
        (c.transition &&
          c.transition.nextEdge &&
          (c.transition.nextEdge.noHeavy || c.transition.nextEdge.isColonial || c.transition.nextEdge.width < 8.5));
      if (edgeBad || isPointInZonaColonial(c.wx, c.wz)) {
        state.cars.splice(i, 1);
        continue;
      }
    }
    c._prevWx = c.wx;
    c._prevWz = c.wz;
    c._prevYaw = c.yaw;
    c._prevS = c.s;
    c._prevProg = c.transition ? c.transition.progress : 0;
    if (c.transition) {
      state.transitionCars.push(c);
      continue;
    }
    if (!c.edge) continue;
    let arr = state.edgeBuckets.get(c.edge.id);
    if (!arr) {
      arr = [];
      state.edgeBuckets.set(c.edge.id, arr);
    }
    arr.push(c);
  }
  rebuildCarGrid(state.cars, state.carGrid, state.activeCarKeys);
  rebuildPedGrid(pedList, state.pedGrid, state.activePedKeys);
  if (state.parkedDirty) {
    rebuildParkedGrid(state.parked, state.parkedGrid, state.activeParkedKeys);
    state.parkedDirty = false;
  }

  const spawnReplacement = (rx: number, rz: number): TrafficCar | null =>
    spawnTrafficCar(state.graph, state.cars, state.parked, state.sample, state.allocId, rx, rz, true);

  const stepEnv: CarStepEnv = {
    graph: state.graph,
    world: state.world,
    cars: state.cars,
    edgeBuckets: state.edgeBuckets,
    transitionCars: state.transitionCars,
    carGrid: state.carGrid,
    pedGrid: state.pedGrid,
    activePedKeys: state.activePedKeys,
    parkedGrid: state.parkedGrid,
    playerVehicle: state.playerVehicle,
    sample: state.sample,
    sample2: state.sample2,
    proj: state.proj,
    simTime: state.simTime,
    lastHornTime: state.lastHornTime,
    hornCallback: state.hornCallback,
    spawnReplacement,
  };

  stepTrafficCars(stepEnv, safeDt, px, pz, envState);
  state.lastHornTime = stepEnv.lastHornTime;

  clampEdgeHeadways(state.edgeBuckets, state.graph, state.world, state.sample);
  enforceActiveVehicleSeparation(
    state.cars,
    state.carGrid,
    state.activeCarKeys,
    state.graph,
    state.world,
    state.sample,
    spawnReplacement,
    px,
    pz
  );
  return true;
}
