import { getLandSurfaceY } from "../terrain/index.ts";
import { getNeighborhoodAt } from "../geo/index.ts";
import { resolveRoadOverride } from "../geo/index.ts";
import {
  hash01,
  type BusStopSpot,
  type PedManagerState,
  type PlazaSpot,
  type SidewalkSegment,
  type StorefrontSpot,
} from "./pedConstants.ts";
import {
  appendFallbackBusStops,
  collectTileBusProps,
  collectTilePoisAndLanduse,
} from "./pedNetworkPois.ts";
import {
  findMotorRoadHit,
  findNearestSafeSidewalk,
  isSafePoint,
} from "./pedPathfinding.ts";

export function getTileSignature(mgr: PedManagerState, px: number, pz: number): string {
  if (!mgr.world || !mgr.world.tiles) return "";
  const keys: string[] = [];
  for (const [k, rec] of mgr.world.tiles) {
    const cx = rec.ox + (rec.tile.ts || 400) * 0.5;
    const cz = rec.oz + (rec.tile.ts || 400) * 0.5;
    if (Math.abs(cx - px) < 520 && Math.abs(cz - pz) < 520) keys.push(k);
  }
  keys.sort();
  return keys.join("|");
}

export function rebuildPedNetwork(mgr: PedManagerState, px: number, pz: number): void {
  if (!mgr.world || !mgr.world.tiles) return;
  const sidewalks: SidewalkSegment[] = [];
  const nodes = new Map<string, number[]>();
  const busStops: BusStopSpot[] = [];
  const storefronts: StorefrontSpot[] = [];
  const plazas: PlazaSpot[] = [];
  const strFn = (idx: number): string => (mgr.world.geo && mgr.world.geo.str ? mgr.world.geo.str(idx) : "");

  const nodeKey = (x: number, z: number) => `${Math.round(x / 10)},${Math.round(z / 10)}`;
  const linkNode = (k: string, swIdx: number) => {
    let arr = nodes.get(k);
    if (!arr) {
      arr = [];
      nodes.set(k, arr);
    }
    if (arr.length < 16) arr.push(swIdx);
  };

  const verifiedRoadOv = mgr.world.verifiedOverlays?.roadOverrides || null;

  for (const [, rec] of mgr.world.tiles) {
    const tile = rec.tile;
    const ox = rec.ox || 0;
    const oz = rec.oz || 0;
    const ts = tile.ts || 400;
    if (Math.abs(ox + ts * 0.5 - px) > 520 || Math.abs(oz + ts * 0.5 - pz) > 520) continue;

    const resolvedSegWidthByRoadId = new Map<number, number>();
    if (Array.isArray(rec.roadSegs)) {
      for (let sIdx = 0; sIdx < rec.roadSegs.length; sIdx++) {
        const rs = rec.roadSegs[sIdx];
        if (rs && rs.roadId !== undefined && Number.isFinite(rs.hw)) {
          resolvedSegWidthByRoadId.set(rs.roadId, rs.hw * 2);
        }
      }
    }

    collectTileBusProps(mgr, rec, busStops);

    for (const rd of tile.roads) {
      if (rd.cls === 0 || rd.cls > 8) continue;
      const n = rd.pts.length / 2;
      if (n < 2) continue;

      const pts = new Float32Array(rd.pts.length);
      for (let i = 0; i < n; i++) {
        pts[i * 2] = rd.pts[i * 2] + ox;
        pts[i * 2 + 1] = rd.pts[i * 2 + 1] + oz;
      }
      const cum = new Float32Array(n);
      let len = 0;
      for (let i = 1; i < n; i++) {
        len += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
        cum[i] = len;
      }
      if (len < 12) continue;

      const midX = pts[(n >> 1) * 2];
      const midZ = pts[(n >> 1) * 2 + 1];
      const roadName = strFn(rd.nameIdx);
      let isZonaCol = false;
      try {
        isZonaCol =
          getNeighborhoodAt(midX, midZ)?.id === "zona_colonial" ||
          getNeighborhoodAt(pts[0], pts[1])?.id === "zona_colonial";
      } catch {}
      const ov = resolveRoadOverride(rd.id, roadName, rd.cls, rd.width, isZonaCol, verifiedRoadOv);
      const segW = resolvedSegWidthByRoadId.get(rd.id);
      const resolvedW = Number.isFinite(segW) ? (segW as number) : ov.width;
      const halfW = Math.max(1.6, resolvedW) * 0.5;

      let sides: number[];
      let offset: number;
      let y: number;
      let weight: number;
      let isNarrow = false;

      if (rd.cls === 6) {
        sides = [1];
        offset = 0;
        y = 0.085;
        weight = 1.6;
      } else if (rd.cls >= 1 && rd.cls <= 4 && halfW >= 1.6) {
        sides = rd.cls === 4 && halfW < 3.5 ? [hash01((rd.id || 1) + 7) < 0.5 ? 1 : -1] : [1, -1];
        const swMargin = rd.cls <= 2 ? 1.35 : Math.min(1.45, Math.max(1.05, (ov.sidewalkW || 1.45) * 0.72));
        offset = halfW + swMargin;
        y = 0.14;
        weight = rd.cls === 3 ? 1.4 : rd.cls <= 2 ? 1.15 : 0.9;
        isNarrow = rd.cls === 4 || halfW < 3.5;
      } else {
        sides = [1];
        offset = halfW + 1.05;
        y = 0.08;
        weight = 0.45;
        isNarrow = true;
      }

      const startIdx = sidewalks.length;
      const startK = nodeKey(pts[0], pts[1]);
      const endK = nodeKey(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);

      for (let si = 0; si < sides.length; si++) {
        const swIdx = sidewalks.length;
        sidewalks.push({
          id: Math.floor(rd.id || swIdx),
          cls: rd.cls,
          halfW,
          side: sides[si],
          offset,
          y,
          pts,
          cum,
          len,
          midX,
          midZ,
          hasOpposite: sides.length === 2,
          oppositeIdx: sides.length === 2 ? startIdx + (1 - si) : -1,
          startNode: startK,
          endNode: endK,
          weight,
          isNarrow,
        });
        linkNode(startK, swIdx);
        linkNode(endK, swIdx);
      }

      if (rd.cls >= 1 && rd.cls <= 3 && len > 28 && busStops.length < 48) {
        const idx = Math.floor(n * 0.35);
        const ax = pts[idx * 2];
        const az = pts[idx * 2 + 1];
        const bx = pts[Math.min(n - 1, idx + 1) * 2];
        const bz = pts[Math.min(n - 1, idx + 1) * 2 + 1];
        const dl = Math.hypot(bx - ax, bz - az) || 1;
        const nx = -(bz - az) / dl;
        const nz = (bx - ax) / dl;
        const sx = ax + nx * (halfW + 1.45);
        const sz = az + nz * (halfW + 1.45);
        if (
          (rd.cls <= 2 || busStops.length < 10 || hash01(Math.floor(rd.id || 9) + 31) < 0.35) &&
          isSafePoint(mgr, sx, sz, 0.55)
        ) {
          busStops.push({ x: sx, z: sz, dirX: (bx - ax) / dl, dirZ: (bz - az) / dl, y: getLandSurfaceY(sx, sz) + 0.14 });
        }
      }
    }

    collectTilePoisAndLanduse(mgr, tile, ox, oz, px, pz, strFn, busStops, storefronts, plazas);
  }

  appendFallbackBusStops(mgr, sidewalks, busStops);

  mgr.sidewalks = sidewalks;
  mgr.nodes = nodes;
  mgr.busStops = busStops;
  mgr.storefronts = storefronts;
  mgr.plazas = plazas;

  for (const ped of mgr.peds) {
    if (!ped.active || ped.role === "vendor") continue;
    if (ped.state === "walk" || ped.state === "crossing_wait") {
      ped.swIdx = -1;
      if (ped.state === "walk" && findMotorRoadHit(mgr, ped.x, ped.z, 0.35)) {
        const safe = findNearestSafeSidewalk(mgr, ped.x, ped.z);
        if (safe) {
          ped.x = safe.x;
          ped.z = safe.z;
          ped.visual.root.position.set(ped.x, ped.y, ped.z);
        }
      }
    } else if (ped.state === "crossing") {
      ped.crossTargetSw = -1;
    }
  }
}
