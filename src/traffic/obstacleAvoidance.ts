import type { RoadGraph } from "./roadGraph.ts";
import type {
  ParkedVehicle,
  PlayerVehicleState,
  ProjOut,
  SampleOut,
  TrafficCar,
  WorldLike,
} from "./types.ts";

export interface OvertakeContext {
  graph: RoadGraph;
  world: WorldLike | null | undefined;
  parkedGrid: Map<number, ParkedVehicle[]>;
  edgeBuckets: Map<number, TrafficCar[]>;
  playerVehicle: PlayerVehicleState | null;
  proj: ProjOut;
  sample2: SampleOut;
}

export function isPassOffsetValid(ctx: OvertakeContext, c: TrafficCar, candAvoid: number): boolean {
  const edge = c.edge;
  const spec = c.spec;
  const testLat = c.laneOffset + candAvoid;

  if (Math.abs(testLat) + spec.halfWidth > edge.width * 0.5 - 0.15) {
    return false;
  }

  const sMin = c.s - 2.0;
  const sMax = c.s + 18.0;
  const minGx = Math.floor((c.wx - 24) / 16);
  const maxGx = Math.floor((c.wx + 24) / 16);
  const minGz = Math.floor((c.wz - 24) / 16);
  const maxGz = Math.floor((c.wz + 24) / 16);

  for (let gz = minGz; gz <= maxGz; gz++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      const key = ((gx + 32768) << 16) | ((gz + 32768) & 0xffff);
      const arr = ctx.parkedGrid.get(key);
      if (!arr || !arr.length) continue;
      for (let k = 0; k < arr.length; k++) {
        const p = arr[k];
        ctx.graph.projectOntoEdge(edge, p.wx, p.wz, ctx.proj);
        if (ctx.proj.d2 > 400.0) continue;
        const cosR = Math.abs(Math.cos(p.yaw - ctx.proj.yaw));
        const sinR = Math.abs(Math.sin(p.yaw - ctx.proj.yaw));
        const pHalfW = p.spec.halfWidth * cosR + p.spec.length * 0.5 * sinR;
        const pHalfL = p.spec.length * 0.5 * cosR + p.spec.halfWidth * sinR;
        if (ctx.proj.s + pHalfL < sMin || ctx.proj.s - pHalfL > sMax) continue;
        if (Math.abs(ctx.proj.lat - testLat) < spec.halfWidth + pHalfW + 0.30) {
          return false;
        }
      }
    }
  }

  const myBucket = ctx.edgeBuckets.get(edge.id);
  if (myBucket) {
    for (let j = 0; j < myBucket.length; j++) {
      const other = myBucket[j];
      if (other === c) continue;
      const oHalfL = other.spec.length * 0.5;
      if (other.s + oHalfL < sMin || other.s - oHalfL > sMax) continue;
      const oLat = other.laneOffset + (other.avoidOffset || 0);
      if (Math.abs(oLat - testLat) < Math.max(spec.halfWidth + other.spec.halfWidth + 0.45, 3.25)) {
        return false;
      }
    }
  }

  const pv = ctx.playerVehicle;
  if (pv) {
    ctx.graph.projectOntoEdge(edge, pv.x, pv.z, ctx.proj);
    if (ctx.proj.d2 <= 400.0) {
      const pvHalfW = pv.halfWidth || Math.min(1.05, (pv.radius || 2.2) * 0.45);
      const pvHalfL = pv.radius || 2.2;
      if (ctx.proj.s + pvHalfL >= sMin && ctx.proj.s - pvHalfL <= sMax) {
        if (Math.abs(ctx.proj.lat - testLat) < spec.halfWidth + pvHalfW + 0.35) {
          return false;
        }
      }
    }
  }

  if (ctx.world && typeof ctx.world.collide === "function") {
    const sEnd = Math.min(edge.len, c.s + 15.0);
    for (let step = 0; step < 3; step++) {
      const probeS = Math.min(sEnd, c.s + 3.0 + step * 5.5);
      ctx.graph.sampleEdge(edge, probeS, testLat, ctx.sample2);
      const [rx, rz] = ctx.world.collide(ctx.sample2.x, ctx.sample2.z, spec.halfWidth + 0.15);
      if ((rx - ctx.sample2.x) ** 2 + (rz - ctx.sample2.z) ** 2 > 0.0225) {
        return false;
      }
    }
  }

  if (edge.twin) {
    const twinBucket = ctx.edgeBuckets.get(edge.twin.id);
    if (twinBucket) {
      for (let j = 0; j < twinBucket.length; j++) {
        const other = twinBucket[j];
        const sOnMyEdge = edge.len - other.s;
        const lookAhead = Math.max(22.0, (c.speed + other.speed) * 2.5);
        if (sOnMyEdge < c.s - 4.0 || sOnMyEdge > c.s + lookAhead) continue;
        const otherLatInMyFrame = -(other.laneOffset + (other.avoidOffset || 0));
        if (Math.abs(testLat - otherLatInMyFrame) < spec.halfWidth + other.spec.halfWidth + 0.45) {
          return false;
        }
      }
    }
  }

  return true;
}

export function findOvertakeOffset(
  ctx: OvertakeContext,
  c: TrafficCar,
  obsLat: number,
  obsHalfW: number
): number | null {
  const spec = c.spec;
  const minClear = spec.halfWidth + obsHalfW + 0.42;
  const leftAvoid = obsLat - minClear - c.laneOffset;
  if (isPassOffsetValid(ctx, c, leftAvoid)) return leftAvoid;

  const tightLeftAvoid = obsLat - (spec.halfWidth + obsHalfW + 0.25) - c.laneOffset;
  if (isPassOffsetValid(ctx, c, tightLeftAvoid)) return tightLeftAvoid;

  if (c.edge.oneway) {
    const rightAvoid = obsLat + minClear - c.laneOffset;
    if (isPassOffsetValid(ctx, c, rightAvoid)) return rightAvoid;
  }
  return null;
}

export function checkHazardAhead(car: TrafficCar, hx: number, hz: number, hazardRadius: number): boolean {
  const dx = hx - car.wx;
  const dz = hz - car.wz;
  const d2 = dx * dx + dz * dz;
  const stopRange = Math.max(9.5, car.spec.length * 0.5 + hazardRadius + car.speed * 1.05);
  if (d2 > stopRange * stopRange || d2 < 1e-4) return false;

  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const forward = dx * fx + dz * fz;
  if (forward < car.spec.length * 0.35) return false;

  const lateral = Math.abs(dx * (-fz) + dz * fx);
  return lateral < car.spec.halfWidth + hazardRadius + 0.45;
}
