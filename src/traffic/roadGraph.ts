import { buildRoadGraphFromWorld } from "./roadGraphBuilder.ts";
import { SIGNAL_CYCLE_SEC, computeLaneOffset } from "./roadGraphHelpers.ts";
import type {
  NearestEdgePose,
  ProjOut,
  RoadEdge,
  RoadNode,
  SampleOut,
  WorldLike,
} from "./types.ts";

export type SignalState = "green" | "yellow" | "red";

export class RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
  signalNodes: RoadNode[];
  parkableEdges: RoadEdge[];

  constructor() {
    this.nodes = [];
    this.edges = [];
    this.signalNodes = [];
    this.parkableEdges = [];
  }

  buildFromWorld(world: WorldLike | null | undefined, px: number, pz: number, maxRange = 640): void {
    buildRoadGraphFromWorld(this, world, px, pz, maxRange);
  }

  getSignalState(node: RoadNode | null | undefined, approachGroup: number, simTime: number): SignalState {
    if (!node || !node.hasSignal) return "green";
    const t = (simTime + node.phaseOffset) % SIGNAL_CYCLE_SEC;
    if (approachGroup === 0) {
      if (t < 11.0) return "green";
      if (t < 13.5) return "yellow";
      return "red";
    }
    if (t >= 14.0 && t < 25.0) return "green";
    if (t >= 25.0 && t < 27.5) return "yellow";
    return "red";
  }

  sampleEdge(edge: RoadEdge, s: number, laneOffset: number, out: SampleOut): SampleOut {
    const cum = edge.cum;
    const pts = edge.pts;
    const n = cum.length;
    const clampedS = s < 0 ? 0 : (s > edge.len ? edge.len : s);

    let lo = 0;
    let hi = n - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= clampedS) lo = mid;
      else hi = mid - 1;
    }
    const a = lo;
    const b = lo + 1;
    const segLen = (cum[b] - cum[a]) || 1e-6;
    const t = Math.min(1, Math.max(0, (clampedS - cum[a]) / segLen));

    const ax = pts[a * 2];
    const az = pts[a * 2 + 1];
    const bx = pts[b * 2];
    const bz = pts[b * 2 + 1];
    let fx = bx - ax;
    let fz = bz - az;
    const fl = Math.hypot(fx, fz) || 1e-6;
    fx /= fl;
    fz /= fl;

    const rx = -fz;
    const rz = fx;
    out.x = ax + (bx - ax) * t + rx * laneOffset;
    out.z = az + (bz - az) * t + rz * laneOffset;
    out.fx = fx;
    out.fz = fz;
    out.yaw = Math.atan2(fx, fz);
    return out;
  }

  projectOntoEdge(edge: RoadEdge, x: number, z: number, out: ProjOut): ProjOut {
    const pts = edge.pts;
    const cum = edge.cum;
    const n = pts.length >> 1;
    let bestD2 = Infinity;
    let bestS = 0;
    let bestLat = 0;
    let bestYaw = 0;
    for (let k = 0; k < n - 1; k++) {
      const ax = pts[k * 2];
      const az = pts[k * 2 + 1];
      const bx = pts[k * 2 + 2];
      const bz = pts[k * 2 + 3];
      const vx = bx - ax;
      const vz = bz - az;
      const l2 = vx * vx + vz * vz;
      if (l2 < 1e-6) continue;
      let t = ((x - ax) * vx + (z - az) * vz) / l2;
      const rawT = t;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = ax + vx * t;
      const pz = az + vz * t;
      const dx = x - px;
      const dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        const len = Math.sqrt(l2);
        const fx = vx / len;
        const fz = vz / len;
        const rx = -fz;
        const rz = fx;
        const extraS = (rawT < 0 || rawT > 1) ? (dx * fx + dz * fz) : 0;
        bestS = cum[k] + t * len + extraS;
        bestLat = dx * rx + dz * rz;
        bestYaw = Math.atan2(fx, fz);
      }
    }
    out.s = bestS;
    out.lat = bestLat;
    out.yaw = bestYaw;
    out.d2 = bestD2;
    return out;
  }

  findNearestEdgePose(x: number, z: number, maxDist = 120): NearestEdgePose | null {
    let best: NearestEdgePose | null = null;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      const pts = e.pts;
      const n = pts.length >> 1;
      for (let k = 0; k < n - 1; k++) {
        const ax = pts[k * 2];
        const az = pts[k * 2 + 1];
        const bx = pts[k * 2 + 2];
        const bz = pts[k * 2 + 3];
        const vx = bx - ax;
        const vz = bz - az;
        const l2 = vx * vx + vz * vz;
        if (l2 < 1e-6) continue;
        let t = ((x - ax) * vx + (z - az) * vz) / l2;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const px = ax + vx * t;
        const pz = az + vz * t;
        const d2 = (x - px) ** 2 + (z - pz) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          const len = Math.sqrt(l2);
          const fx = vx / len;
          const fz = vz / len;
          const off = computeLaneOffset(e, 0, "sedan");
          best = {
            edge: e,
            s: e.cum[k] + t * len,
            x: px - fz * off,
            z: pz + fx * off,
            dirX: fx,
            dirZ: fz,
            yaw: Math.atan2(fx, fz),
            width: e.width,
            dist: Math.sqrt(d2),
          };
        }
      }
    }
    return best;
  }
}
