import {
  SIGNAL_CYCLE_SEC,
  SNAP_CELL,
  SNAP_DIST,
  SPLIT_CELL,
  hashCoord,
  isPointInZonaColonial,
} from "./roadGraphHelpers.ts";
import type { RoadEdge, RoadNode } from "./types.ts";

export interface RawRoad {
  id: number;
  name: string;
  cls: number;
  oneway: boolean;
  lanes: number;
  width: number;
  forceNoHeavy: boolean;
  pts: Float32Array;
  n: number;
}

export function buildVertexGrid(rawRoads: RawRoad[]): Map<string, number[]> {
  const vertexGrid = new Map<string, number[]>();
  const putVert = (x: number, z: number, roadIdx: number): void => {
    const gx = Math.floor(x / SPLIT_CELL);
    const gz = Math.floor(z / SPLIT_CELL);
    const key = gx + "," + gz;
    let bucket = vertexGrid.get(key);
    if (!bucket) {
      bucket = [];
      vertexGrid.set(key, bucket);
    }
    bucket.push(x, z, roadIdx);
  };

  for (let r = 0; r < rawRoads.length; r++) {
    const road = rawRoads[r];
    putVert(road.pts[0], road.pts[1], r);
    putVert(road.pts[(road.n - 1) * 2], road.pts[(road.n - 1) * 2 + 1], r);
    for (let k = 1; k < road.n - 1; k++) {
      putVert(road.pts[k * 2], road.pts[k * 2 + 1], r);
    }
  }
  return vertexGrid;
}

export function createNodeLookup(nodes: RoadNode[], nodeGrid: Map<string, RoadNode[]>) {
  return (x: number, z: number): RoadNode => {
    const gx = Math.floor(x / SNAP_CELL);
    const gz = Math.floor(z / SNAP_CELL);
    let best: RoadNode | null = null;
    let bestD2 = SNAP_DIST * SNAP_DIST;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = nodeGrid.get((gx + dx) + "," + (gz + dz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const nd = arr[i];
          const ddx = nd.x - x;
          const ddz = nd.z - z;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = nd;
          }
        }
      }
    }
    if (best) return best;
    const nd: RoadNode = {
      id: nodes.length,
      x,
      z,
      outEdges: [],
      inEdges: [],
      physicalRoads: new Set<number>(),
      hasSignal: false,
      phaseOffset: hashCoord(x, z) * SIGNAL_CYCLE_SEC,
      radius: 5.0,
    };
    nodes.push(nd);
    const key = gx + "," + gz;
    let arr = nodeGrid.get(key);
    if (!arr) {
      arr = [];
      nodeGrid.set(key, arr);
    }
    arr.push(nd);
    return nd;
  };
}

function checkEdgeInColonial(pts: Float32Array, n: number, len: number, fromNode: RoadNode, toNode: RoadNode): boolean {
  if (isPointInZonaColonial(fromNode.x, fromNode.z) || isPointInZonaColonial(toNode.x, toNode.z)) {
    return true;
  }
  for (let i = 0; i < n; i++) {
    if (isPointInZonaColonial(pts[i * 2], pts[i * 2 + 1])) return true;
  }
  if (len > 20) {
    const ex = pts[(n - 1) * 2];
    const ez = pts[(n - 1) * 2 + 1];
    if (
      isPointInZonaColonial(pts[0] * 0.75 + ex * 0.25, pts[1] * 0.75 + ez * 0.25) ||
      isPointInZonaColonial(pts[0] * 0.5 + ex * 0.5, pts[1] * 0.5 + ez * 0.5) ||
      isPointInZonaColonial(pts[0] * 0.25 + ex * 0.75, pts[1] * 0.25 + ez * 0.75)
    ) {
      return true;
    }
  }
  return false;
}

export function addDirectedRoadEdge(
  edges: RoadEdge[],
  parkableEdges: RoadEdge[],
  getOrCreateNode: (x: number, z: number) => RoadNode,
  pts: Float32Array,
  road: RawRoad,
  isReverse: boolean,
  twinEdge: RoadEdge | null
): RoadEdge | null {
  const n = pts.length >> 1;
  if (n < 2) return null;
  const cum = new Float32Array(n);
  let len = 0;
  for (let i = 1; i < n; i++) {
    len += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    cum[i] = len;
  }
  if (len < 7.0) return null;

  const fromNode = getOrCreateNode(pts[0], pts[1]);
  const toNode = getOrCreateNode(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
  if (fromNode === toNode && len < 18.0) return null;

  let sfx = pts[2] - pts[0];
  let sfz = pts[3] - pts[1];
  const sl = Math.hypot(sfx, sfz) || 1;
  sfx /= sl;
  sfz /= sl;

  let efx = pts[(n - 1) * 2] - pts[(n - 2) * 2];
  let efz = pts[(n - 1) * 2 + 1] - pts[(n - 2) * 2 + 1];
  const el = Math.hypot(efx, efz) || 1;
  efx /= el;
  efz /= el;

  const midIdx = n >> 1;
  const inColonial = checkEdgeInColonial(pts, n, len, fromNode, toNode);
  const effEdgeWidth = inColonial && road.cls >= 2 && road.cls <= 5 ? Math.min(road.width, 6.4) : road.width;
  const edge: RoadEdge = {
    id: edges.length,
    roadId: road.id,
    name: road.name || "",
    cls: road.cls,
    oneway: road.oneway,
    lanes: road.lanes,
    width: effEdgeWidth,
    isColonial: inColonial,
    noHeavy: Boolean(inColonial || road.forceNoHeavy || effEdgeWidth < 8.5),
    isReverse,
    pts,
    cum,
    len,
    midX: pts[midIdx * 2],
    midZ: pts[midIdx * 2 + 1],
    fromNode,
    toNode,
    startDirX: sfx,
    startDirZ: sfz,
    endDirX: efx,
    endDirZ: efz,
    approachGroup: Math.abs(efz) >= Math.abs(efx) ? 0 : 1,
    twin: twinEdge || null,
  };
  if (twinEdge) twinEdge.twin = edge;

  edges.push(edge);
  fromNode.outEdges.push(edge);
  toNode.inEdges.push(edge);
  fromNode.physicalRoads.add(road.id);
  toNode.physicalRoads.add(road.id);
  if (road.width * 0.65 > toNode.radius) toNode.radius = Math.min(10, road.width * 0.65);

  if (road.cls >= 2 && road.cls <= 4 && road.width >= 6.4 && len >= 28 && !isReverse) {
    parkableEdges.push(edge);
  }
  return edge;
}
