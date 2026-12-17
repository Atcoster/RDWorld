import { populateParkedCars } from "./parkedTraffic.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset, isPointInZonaColonial } from "./roadGraphHelpers.ts";
import type {
  ParkedVehicle,
  PlayerVehicleState,
  ProjOut,
  SampleOut,
  TrafficCar,
  TrafficPedestrian,
  WorldLike,
} from "./types.ts";

export interface TrafficUpdateState {
  world: WorldLike | null | undefined;
  graph: RoadGraph;
  cars: TrafficCar[];
  parked: ParkedVehicle[];
  densityFactor: number;
  simTime: number;
  tRebuild: number;
  lastTileSig: string;
  lastRebuildX: number;
  lastRebuildZ: number;
  playerVehicle: PlayerVehicleState | null;
  hornCallback: ((x: number, z: number, intensity: number) => void) | null;
  lastHornTime: number;
  edgeBuckets: Map<number, TrafficCar[]>;
  transitionCars: TrafficCar[];
  carGrid: Map<number, TrafficCar[]>;
  activeCarKeys: number[];
  pedGrid: Map<number, TrafficPedestrian[]>;
  activePedKeys: number[];
  parkedGrid: Map<number, ParkedVehicle[]>;
  activeParkedKeys: number[];
  parkedDirty: boolean;
  sample: SampleOut;
  sample2: SampleOut;
  proj: ProjOut;
  allocId: () => number;
  tileSignature: () => string;
}

export function rebuildTrafficGraph(state: TrafficUpdateState, px: number, pz: number): void {
  const oldCars = state.cars;
  state.graph.buildFromWorld(state.world, px, pz, 640);
  state.lastRebuildX = px;
  state.lastRebuildZ = pz;
  state.lastTileSig = state.tileSignature();

  if (state.graph.edges.length === 0) {
    state.cars = state.cars.filter((c) => c.carjackLocked);
    state.parked = state.parked.filter((p) => p.userLeft || p.carjackLocked);
    state.parkedDirty = true;
    return;
  }

  const kept: TrafficCar[] = [];
  for (let i = 0; i < oldCars.length; i++) {
    const c = oldCars[i];
    if (c.carjackLocked) {
      kept.push(c);
      continue;
    }
    if (Math.hypot(c.wx - px, c.wz - pz) > 580) continue;
    const pose = state.graph.findNearestEdgePose(c.wx, c.wz, 14);
    if (pose) {
      const isHeavy = c.type === "bus" || c.type === "truck";
      if (
        isHeavy &&
        (pose.edge.noHeavy || pose.edge.isColonial || pose.edge.width < 8.5 || isPointInZonaColonial(c.wx, c.wz))
      ) {
        continue;
      }
      c.edge = pose.edge;
      c.s = pose.s;
      c.transition = null;
      c.laneOffset = computeLaneOffset(c.edge, c.laneIdx, c.type);
      c.avoidOffset = 0;
      c.targetAvoid = 0;
      kept.push(c);
    }
  }
  state.cars = kept;
  state.parked = populateParkedCars(
    state.graph,
    state.world,
    state.parked,
    state.densityFactor,
    state.sample,
    state.allocId,
    px,
    pz
  );
  state.parkedDirty = true;
}
