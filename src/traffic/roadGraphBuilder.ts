import { collectRawRoadsAndSignals } from "./roadCollector.ts";
import {
  addDirectedRoadEdge,
  buildVertexGrid,
  createNodeLookup,
  type RawRoad,
} from "./roadGraphEdgeOps.ts";
import { SNAP_CELL, SPLIT_CELL } from "./roadGraphHelpers.ts";
import type { RoadEdge, RoadNode, WorldLike } from "./types.ts";

export interface RoadGraphTarget {
  nodes: RoadNode[];
  edges: RoadEdge[];
  signalNodes: RoadNode[];
  parkableEdges: RoadEdge[];
}

function splitAndEmitEdges(
  graph: RoadGraphTarget,
  rawRoads: RawRoad[],
  vertexGrid: Map<string, number[]>,
  getOrCreateNode: (x: number, z: number) => RoadNode
): void {
  for (let r = 0; r < rawRoads.length; r++) {
    const road = rawRoads[r];
    const splitIndices = [0];
    for (let k = 1; k < road.n - 1; k++) {
      const vx = road.pts[k * 2];
      const vz = road.pts[k * 2 + 1];
      const gx = Math.floor(vx / SPLIT_CELL);
      const gz = Math.floor(vz / SPLIT_CELL);
      let hitsOther = false;
      for (let dz = -1; dz <= 1 && !hitsOther; dz++) {
        for (let dx = -1; dx <= 1 && !hitsOther; dx++) {
          const bucket = vertexGrid.get((gx + dx) + "," + (gz + dz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b += 3) {
            if (bucket[b + 2] === r) continue;
            const ddx = bucket[b] - vx;
            const ddz = bucket[b + 1] - vz;
            if (ddx * ddx + ddz * ddz < 25.0) {
              hitsOther = true;
              break;
            }
          }
        }
      }
      if (hitsOther) splitIndices.push(k);
    }
    splitIndices.push(road.n - 1);

    for (let s = 0; s < splitIndices.length - 1; s++) {
      const i0 = splitIndices[s];
      const i1 = splitIndices[s + 1];
      const cnt = i1 - i0 + 1;
      if (cnt < 2) continue;

      const fwdPts = new Float32Array(cnt * 2);
      for (let k = 0; k < cnt; k++) {
        fwdPts[k * 2] = road.pts[(i0 + k) * 2];
        fwdPts[k * 2 + 1] = road.pts[(i0 + k) * 2 + 1];
      }
      const fwdEdge = addDirectedRoadEdge(
        graph.edges, graph.parkableEdges, getOrCreateNode, fwdPts, road, false, null
      );
      if (!road.oneway) {
        const revPts = new Float32Array(cnt * 2);
        for (let k = 0; k < cnt; k++) {
          const src = i1 - k;
          revPts[k * 2] = road.pts[src * 2];
          revPts[k * 2 + 1] = road.pts[src * 2 + 1];
        }
        addDirectedRoadEdge(
          graph.edges, graph.parkableEdges, getOrCreateNode, revPts, road, true, fwdEdge
        );
      }
    }
  }
}

function markSignalNodes(
  graph: RoadGraphTarget,
  nodeGrid: Map<string, RoadNode[]>,
  osmSignals: { x: number; z: number }[]
): void {
  for (let i = 0; i < graph.nodes.length; i++) {
    const nd = graph.nodes[i];
    const deg = nd.outEdges.length + nd.inEdges.length;
    let hasMajor = false;
    for (let e = 0; e < nd.inEdges.length; e++) {
      if (nd.inEdges[e].cls <= 3) {
        hasMajor = true;
        break;
      }
    }
    if ((nd.physicalRoads.size >= 3 && hasMajor) || (deg >= 6 && hasMajor)) {
      nd.hasSignal = true;
      graph.signalNodes.push(nd);
    }
  }

  for (let i = 0; i < osmSignals.length; i++) {
    const sig = osmSignals[i];
    const gx = Math.floor(sig.x / SNAP_CELL);
    const gz = Math.floor(sig.z / SNAP_CELL);
    let best: RoadNode | null = null;
    let bestD2 = 400.0;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const arr = nodeGrid.get((gx + dx) + "," + (gz + dz));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const nd = arr[j];
          const d2 = (nd.x - sig.x) ** 2 + (nd.z - sig.z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = nd;
          }
        }
      }
    }
    if (best && !best.hasSignal && best.inEdges.length >= 2) {
      best.hasSignal = true;
      graph.signalNodes.push(best);
    }
  }
}

export function buildRoadGraphFromWorld(
  graph: RoadGraphTarget,
  world: WorldLike | null | undefined,
  px: number,
  pz: number,
  maxRange = 640
): void {
  graph.nodes = [];
  graph.edges = [];
  graph.signalNodes = [];
  graph.parkableEdges = [];
  if (!world || !world.tiles || world.tiles.size === 0) return;

  const { rawRoads, osmSignals } = collectRawRoadsAndSignals(world, px, pz, maxRange);
  if (rawRoads.length === 0) return;

  const vertexGrid = buildVertexGrid(rawRoads);
  const nodeGrid = new Map<string, RoadNode[]>();
  const getOrCreateNode = createNodeLookup(graph.nodes, nodeGrid);

  splitAndEmitEdges(graph, rawRoads, vertexGrid, getOrCreateNode);
  markSignalNodes(graph, nodeGrid, osmSignals);
}
