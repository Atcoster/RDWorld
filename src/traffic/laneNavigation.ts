import type { RoadGraph } from "./roadGraph.ts";
import { computeLaneOffset } from "./roadGraphHelpers.ts";
import type { RoadEdge, SampleOut, TrafficCar } from "./types.ts";

export { stepCarTransition, type TransitionStepContext } from "./transitionStep.ts";

export function chooseNextEdge(car: TrafficCar): RoadEdge | null {
  const cur = car.edge;
  const node = cur.toNode;
  if (!node || !node.outEdges.length) return null;

  const spec = car.spec;
  const isHeavy = car.type === "bus" || car.type === "truck";
  const candidates: { edge: RoadEdge; w: number }[] = [];
  let totalW = 0;

  let toTargetX = 0;
  let toTargetZ = 0;
  const hasAlertTarget = car.type === "police" && car.alertTimer > 0 && Number.isFinite(car.alertTargetX);
  if (hasAlertTarget) {
    toTargetX = car.alertTargetX - node.x;
    toTargetZ = car.alertTargetZ - node.z;
    const tl = Math.hypot(toTargetX, toTargetZ);
    if (tl > 6.0) {
      toTargetX /= tl;
      toTargetZ /= tl;
    } else {
      toTargetX = 0;
      toTargetZ = 0;
    }
  }

  for (let i = 0; i < node.outEdges.length; i++) {
    const next = node.outEdges[i];
    if (next === cur.twin || next === cur) continue;
    if (isHeavy && (next.noHeavy || next.isColonial || next.width < 8.5)) continue;
    if (next.cls > spec.maxRoadCls || next.width < spec.minRoadWidth) continue;

    const dot = cur.endDirX * next.startDirX + cur.endDirZ * next.startDirZ;
    let w = 1.0;
    if (dot > 0.65) w = 3.6;
    else if (dot > -0.15) w = 1.3;
    else w = 0.25;

    if (next.cls <= cur.cls) w *= 1.35;
    if (hasAlertTarget && (toTargetX !== 0 || toTargetZ !== 0)) {
      const align = next.startDirX * toTargetX + next.startDirZ * toTargetZ;
      if (align > 0.15) w *= 1.0 + align * 5.0;
      else if (align < -0.25) w *= 0.25;
    }
    candidates.push({ edge: next, w });
    totalW += w;
  }

  if (candidates.length === 0) {
    for (let i = 0; i < node.outEdges.length; i++) {
      const next = node.outEdges[i];
      if (next === cur.twin || next === cur) continue;
      if (isHeavy && (next.noHeavy || next.isColonial || next.width < 8.5)) continue;
      candidates.push({ edge: next, w: 1 });
      totalW += 1;
    }
  }

  if (candidates.length === 0) {
    if (cur.twin && !(isHeavy && (cur.twin.noHeavy || cur.twin.isColonial || cur.twin.width < 8.5))) {
      return cur.twin;
    }
    return null;
  }

  let r = Math.random() * totalW;
  for (let i = 0; i < candidates.length; i++) {
    r -= candidates[i].w;
    if (r <= 0) return candidates[i].edge;
  }
  return candidates[0].edge;
}

export function startCarTransition(
  graph: RoadGraph,
  sample2: SampleOut,
  car: TrafficCar,
  nextEdge: RoadEdge,
  explicitLaneIdx: number | null = null,
  explicitOffset: number | null = null,
  explicitStartS: number | null = null
): void {
  const nextLaneIdx =
    explicitLaneIdx !== null ? explicitLaneIdx : (nextEdge.width >= 10 && Math.random() < 0.45 ? 1 : 0);
  const nextOffset = explicitOffset !== null ? explicitOffset : computeLaneOffset(nextEdge, nextLaneIdx, car.type);
  const startS = explicitStartS !== null ? explicitStartS : Math.min(nextEdge.len * 0.25, 3.0);
  graph.sampleEdge(nextEdge, startS, nextOffset, sample2);

  const p0x = car.wx;
  const p0z = car.wz;
  const p3x = sample2.x;
  const p3z = sample2.z;
  const dist = Math.hypot(p3x - p0x, p3z - p0z);

  if (dist < 1.2) {
    car.edge = nextEdge;
    car.s = startS;
    car.laneIdx = nextLaneIdx;
    car.laneOffset = nextOffset;
    return;
  }

  const curFx = Math.sin(car.yaw);
  const curFz = Math.cos(car.yaw);
  const handle = Math.min(dist * 0.48, 8.5);
  const isUTurn = nextEdge === car.edge.twin;
  const uKick = isUTurn ? 3.2 : 0;
  let turnDelta = Math.atan2(nextEdge.startDirX, nextEdge.startDirZ) - car.yaw;
  while (turnDelta > Math.PI) turnDelta -= Math.PI * 2;
  while (turnDelta < -Math.PI) turnDelta += Math.PI * 2;
  const turnDir = Math.abs(turnDelta) > 0.25 ? (turnDelta > 0 ? 1 : -1) : 0;

  car.transition = {
    nextEdge,
    nextS: startS,
    nextLaneIdx,
    nextOffset,
    turnDir,
    p0x,
    p0z,
    p1x: p0x + curFx * (handle + uKick),
    p1z: p0z + curFz * (handle + uKick),
    p2x: p3x - sample2.fx * (handle + uKick),
    p2z: p3z - sample2.fz * (handle + uKick),
    p3x,
    p3z,
    length: Math.max(dist * (isUTurn ? 1.7 : 1.15), 2.5),
    progress: 0,
  };
}
