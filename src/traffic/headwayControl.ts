import type { RoadGraph } from "./roadGraph.ts";
import { vehiclesObbClose } from "./roadGraphHelpers.ts";
import type { RoadEdge, SampleOut, TrafficCar, WorldLike } from "./types.ts";

export function isEdgeEntryClear(
  graph: RoadGraph,
  edgeBuckets: Map<number, TrafficCar[]>,
  transitionCars: TrafficCar[],
  carGrid: Map<number, TrafficCar[]>,
  sample2: SampleOut,
  car: TrafficCar,
  nextEdge: RoadEdge,
  startS: number,
  nextOffset: number
): boolean {
  if (!nextEdge) return false;
  const spec = car.spec;
  const bucket = edgeBuckets.get(nextEdge.id);
  if (bucket) {
    for (let j = 0; j < bucket.length; j++) {
      const other = bucket[j];
      if (other === car) continue;
      const oLat = other.laneOffset + (other.avoidOffset || 0);
      if (Math.abs(oLat - nextOffset) >= Math.max(spec.halfWidth + other.spec.halfWidth + 0.45, 3.25)) continue;
      const minGap = spec.length * 0.5 + other.spec.length * 0.5 + 3.0;
      if (other.s < startS + minGap + 1.5 && other.s >= -1.0) {
        return false;
      }
    }
  }

  for (let j = 0; j < transitionCars.length; j++) {
    const other = transitionCars[j];
    if (other === car || !other.transition) continue;
    if (other.transition.nextEdge === nextEdge) {
      if (Math.abs(other.transition.nextOffset - nextOffset) < Math.max(spec.halfWidth + other.spec.halfWidth + 0.45, 3.25)) {
        return false;
      }
    }
    const node = nextEdge.fromNode || (car.edge && car.edge.toNode);
    if (node && Math.hypot(other.wx - node.x, other.wz - node.z) < 8.5) {
      const crossSin = Math.abs(Math.sin(car.yaw) * Math.cos(other.yaw) - Math.cos(car.yaw) * Math.sin(other.yaw));
      const pairDist = Math.hypot(other.wx - car.wx, other.wz - car.wz);
      if (crossSin > 0.35 || pairDist < spec.radius + other.spec.radius + 1.2) {
        return false;
      }
    }
  }

  for (const checkS of [0, startS]) {
    graph.sampleEdge(nextEdge, checkS, nextOffset, sample2);
    const sx = sample2.x;
    const sz = sample2.z;
    const syaw = sample2.yaw;
    const minGx = Math.floor((sx - 10) / 16);
    const maxGx = Math.floor((sx + 10) / 16);
    const minGz = Math.floor((sz - 10) / 16);
    const maxGz = Math.floor((sz + 10) / 16);
    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
        const arr = carGrid.get(key);
        if (!arr || !arr.length) continue;
        for (let j = 0; j < arr.length; j++) {
          const other = arr[j];
          if (other === car) continue;
          const d = Math.hypot(other.wx - sx, other.wz - sz);
          if (d < 3.6 || d < spec.length * 0.5 + other.spec.length * 0.5 + 1.0) return false;
          if (d < 9.5 && vehiclesObbClose(
            sx, sz, syaw, spec.halfWidth, spec.length * 0.5,
            other.wx, other.wz, other.yaw, other.spec.halfWidth, other.spec.length * 0.5, 0.45
          )) {
            return false;
          }
        }
      }
    }
  }
  return true;
}

export function clampEdgeHeadways(
  edgeBuckets: Map<number, TrafficCar[]>,
  graph: RoadGraph,
  world: WorldLike | null | undefined,
  sample: SampleOut
): void {
  for (const bucket of edgeBuckets.values()) {
    if (bucket.length < 2) continue;
    bucket.sort((a, b) => (b.s - a.s) || (b.id - a.id));
    for (let k = 1; k < bucket.length; k++) {
      const c = bucket[k];
      if (c.transition || c.carjackLocked) continue;
      const cLat = c.laneOffset + c.avoidOffset;
      for (let j = k - 1; j >= 0; j--) {
        const lead = bucket[j];
        if (lead.transition) continue;
        const lLat = lead.laneOffset + lead.avoidOffset;
        const latDiff = Math.abs(lLat - cLat);
        const latLimit = Math.max(c.spec.halfWidth + lead.spec.halfWidth + 0.45, 3.22);
        if (latDiff >= latLimit && Math.hypot(lead.s - c.s, latDiff) >= 3.45) continue;
        const minCenter = c.spec.length * 0.5 + lead.spec.length * 0.5 + 2.85;
        const maxS = lead.s - minCenter;
        if (c.s > maxS) {
          c.speed = Math.min(c.speed, Math.max(0, lead.speed));
          c.braking = true;
          if (maxS < 0.05 && lead.s < minCenter) {
            const prevD = c._prevWx !== undefined && c._prevWz !== undefined
              ? Math.hypot(c._prevWx - lead.wx, c._prevWz - lead.wz)
              : 0;
            if (prevD >= 3.15) {
              c.wx = c._prevWx!;
              c.wz = c._prevWz!;
              c.yaw = c._prevYaw!;
              c.s = c._prevS!;
            }
            continue;
          }
          const candS = Math.max(0, maxS);
          const effOffset = c.laneOffset + c.avoidOffset;
          graph.sampleEdge(c.edge, candS, effOffset, sample);
          let wx = sample.x;
          let wz = sample.z;
          if (world && typeof world.collide === "function") {
            [wx, wz] = world.collide(wx, wz, c.spec.halfWidth * 0.82);
          }
          if (Math.hypot(wx - lead.wx, wz - lead.wz) >= 3.15) {
            c.s = candS;
            c.wx = wx;
            c.wz = wz;
          } else if (
            c._prevWx !== undefined &&
            c._prevWz !== undefined &&
            Math.hypot(c._prevWx - lead.wx, c._prevWz - lead.wz) >= 3.15
          ) {
            c.wx = c._prevWx;
            c.wz = c._prevWz;
            c.yaw = c._prevYaw!;
            c.s = c._prevS!;
          }
        }
      }
    }
  }
}
