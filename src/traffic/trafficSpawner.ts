import { pickPaintColor, pickWeightedVehicleType } from "./driverAppearances.ts";
import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset, isPointInZonaColonial } from "./roadGraphHelpers.ts";
import type {
  ParkedVehicle,
  RoadEdge,
  SampleOut,
  TrafficCar,
  VehicleSpec,
} from "./types.ts";
import { VEHICLE_SPECS } from "./vehicleSpecs.ts";

export { getNearestRoadSpawnPoint } from "./roadSpawnLookup.ts";

export function isEdgeAllowedForSpec(edge: RoadEdge | null | undefined, spec: VehicleSpec | null | undefined): boolean {
  if (!edge || !spec) return false;
  const isHeavy = spec.type === "bus" || spec.type === "truck";
  if (isHeavy && (edge.noHeavy || edge.isColonial || edge.width < 8.5)) return false;
  if (edge.cls > spec.maxRoadCls || edge.width < spec.minRoadWidth) return false;
  return true;
}

export function pickSpawnEdge(
  graph: RoadGraph,
  px: number,
  pz: number,
  spec: VehicleSpec,
  preferRing: boolean
): RoadEdge | null {
  const edges = graph.edges;
  if (!edges.length) return null;
  let best: RoadEdge | null = null;
  let bestScore = Infinity;
  const tries = Math.min(32, edges.length);
  for (let t = 0; t < tries; t++) {
    const e = edges[(Math.random() * edges.length) | 0];
    if (!isEdgeAllowedForSpec(e, spec)) continue;
    const d = Math.hypot(e.midX - px, e.midZ - pz);
    if (preferRing && (d < 45 || d > 420)) continue;
    const idealDist = preferRing ? 150 : 120;
    const score = Math.abs(d - idealDist) + e.cls * 28 + Math.random() * 80;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (!best && preferRing) {
    const step = Math.max(1, (edges.length / 80) | 0);
    const offset = (Math.random() * step) | 0;
    for (let i = offset; i < edges.length; i += step) {
      const e = edges[i];
      if (!isEdgeAllowedForSpec(e, spec)) continue;
      const d = Math.hypot(e.midX - px, e.midZ - pz);
      if (d < 28 || d > 460) continue;
      const score = Math.abs(d - 150) + e.cls * 28;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
  }
  return best;
}

export function spawnTrafficCar(
  graph: RoadGraph,
  cars: TrafficCar[],
  parked: ParkedVehicle[],
  sample: SampleOut,
  allocId: () => number,
  px: number,
  pz: number,
  preferRing: boolean
): TrafficCar | null {
  const type = pickWeightedVehicleType();
  const spec = VEHICLE_SPECS[type];
  const isHeavy = type === "bus" || type === "truck";
  const edge = pickSpawnEdge(graph, px, pz, spec, preferRing);
  if (!edge || !isEdgeAllowedForSpec(edge, spec)) return null;

  const s = Math.random() * Math.max(1, edge.len - 8) + 4;
  const laneIdx = edge.width >= 10 && Math.random() < 0.45 ? 1 : 0;
  const laneOffset = computeLaneOffset(edge, laneIdx, type);
  graph.sampleEdge(edge, s, laneOffset, sample);
  if (isHeavy) {
    if (
      isPointInZonaColonial(sample.x, sample.z) ||
      isPointInZonaColonial(edge.fromNode.x, edge.fromNode.z) ||
      isPointInZonaColonial(edge.toNode.x, edge.toNode.z)
    ) {
      return null;
    }
  }

  if (Math.hypot(sample.x - px, sample.z - pz) < 22) return null;
  for (let i = 0; i < cars.length; i++) {
    const o = cars[i];
    const d = Math.hypot(o.wx - sample.x, o.wz - sample.z);
    const sameEdge = o.edge === edge || (o.transition && o.transition.nextEdge === edge);
    if (sameEdge && (Math.abs(o.s - s) < 12.0 || d < 12.0)) {
      return null;
    }
    const minCenter = spec.length * 0.5 + o.spec.length * 0.5 + 2.8;
    if (d < Math.max(minCenter + 1.0, 7.5)) {
      return null;
    }
  }
  for (let i = 0; i < parked.length; i++) {
    const p = parked[i];
    if (Math.hypot(p.wx - sample.x, p.wz - sample.z) < spec.length * 0.5 + p.spec.length * 0.5 + 2.4) {
      return null;
    }
  }

  const speedJitter = 0.84 + Math.random() * 0.30;
  const roadCap = edge.cls <= 1 ? 1.18 : edge.cls === 2 ? 1.05 : edge.cls === 3 ? 0.90 : 0.72;
  const id = allocId();
  const driverSeed = (Math.imul(id, 7919) + ((Math.random() * 99991) | 0)) | 0;
  const hasPassenger =
    type === "motoconcho"
      ? Math.random() < 0.25
      : type === "guagua"
        ? Math.random() < 0.55
        : type === "bus"
          ? Math.random() < 0.65
          : type === "taxi"
            ? Math.random() < 0.30
            : false;

  return {
    id, type, spec, edge, s, laneIdx, laneOffset,
    avoidOffset: 0, targetAvoid: 0, weavePhase: Math.random() * Math.PI * 2,
    speed: spec.aiSpeed * speedJitter * roadCap * 0.6,
    targetSpeed: spec.aiSpeed * speedJitter * roadCap,
    speedJitter, braking: false,
    wx: sample.x, wz: sample.z, yaw: sample.yaw,
    colorHex: pickPaintColor(type),
    driverSeed, hasPassenger, passengerSeed: (driverSeed + 104729) | 0,
    carjackLocked: false, transition: null, stuckTimer: 0,
    blockedByPlayerTime: 0, honkedForBlock: false, squeezeTried: false,
    alertTimer: 0, alertTargetX: 0, alertTargetZ: 0, alertType: "",
  };
}
