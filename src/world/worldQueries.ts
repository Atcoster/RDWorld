import { isPointInZonaColonial, resolveRoadOverride } from "../geo/index.ts";
import { distSqPointToSeg } from "./polygonUtils.ts";
import type { SeatingSpot, TileRecord, TrafficLightItem } from "./worldTypes.ts";

export function queryIsPointOnRoad(
  tiles: Map<string, TileRecord>,
  ts: number,
  x: number,
  z: number,
  margin = 0
): boolean {
  for (const rec of tiles.values()) {
    const rb = rec.roadBounds;
    if (rb) {
      if (x < rb.minX - margin || x > rb.maxX + margin || z < rb.minZ - margin || z > rb.maxZ + margin) continue;
    } else {
      const pad = margin + 24;
      if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    }
    const segs = rec.roadSegs;
    if (!segs) continue;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin) continue;
      const minD = s.hw + margin;
      if (distSqPointToSeg(x, z, s.ax, s.az, s.bx, s.bz).d2 < minD * minD) return true;
    }
  }
  return false;
}

export function queryNearestStreetInfo(
  tiles: Map<string, TileRecord>,
  ts: number,
  geo: any,
  x: number,
  z: number,
  maxD = 80
): any {
  let best: any = null;
  let bestD2 = maxD * maxD;
  const pad = maxD + ts;
  for (const rec of tiles.values()) {
    if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    const segs = rec.roadSegs;
    if (segs && segs.length) {
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (!s.name) continue;
        const res = distSqPointToSeg(x, z, s.ax, s.az, s.bx, s.bz);
        if (res.d2 < bestD2) {
          bestD2 = res.d2;
          best = {
            name: s.name, dist: Math.sqrt(res.d2), cls: s.cls, roadId: s.roadId,
            width: s.effectiveWidth, effectiveWidth: s.effectiveWidth, isCobble: s.isCobble, sidewalkW: s.sidewalkW,
          };
        }
      }
    } else {
      const roads = rec.tile.roads;
      for (let r = 0; r < roads.length; r++) {
        const rd = roads[r];
        if (!rd.nameIdx) continue;
        const pts = rd.pts, n = pts.length >> 1;
        for (let i = 0; i + 1 < n; i++) {
          const res = distSqPointToSeg(x, z, pts[i * 2] + rec.ox, pts[i * 2 + 1] + rec.oz, pts[(i + 1) * 2] + rec.ox, pts[(i + 1) * 2 + 1] + rec.oz);
          if (res.d2 < bestD2) {
            bestD2 = res.d2;
            best = { name: geo.str(rd.nameIdx), dist: Math.sqrt(res.d2), cls: rd.cls, roadId: rd.id };
          }
        }
      }
    }
  }
  return best;
}

export function queryNearbyPOIs(
  tiles: Map<string, TileRecord>,
  ts: number,
  x: number,
  z: number,
  radius = 165,
  limit = 25
): any[] {
  const r2 = radius * radius, pad = radius + ts, found: any[] = [];
  for (const rec of tiles.values()) {
    if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    for (let i = 0; i < rec.pois.length; i++) {
      const p = rec.pois[i];
      if (!p.name) continue;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 <= r2) found.push({ id: p.id, name: p.name, category: p.category, type: p.type, x: p.x, z: p.z, dist: Math.sqrt(d2) });
    }
  }
  found.sort((a, b) => a.dist - b.dist);
  return found.length > limit ? found.slice(0, limit) : found;
}

export function queryTrafficLightsNear(
  tiles: Map<string, TileRecord>,
  ts: number,
  x: number,
  z: number,
  radius = 250
): TrafficLightItem[] {
  const r2 = radius * radius, pad = radius + ts, out: TrafficLightItem[] = [];
  for (const rec of tiles.values()) {
    if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    for (let i = 0; i < rec.trafficLights.length; i++) {
      const tl = rec.trafficLights[i];
      if ((tl.x - x) ** 2 + (tl.z - z) ** 2 <= r2) out.push(tl);
    }
  }
  return out;
}

export function querySeatingSpotsNear(
  tiles: Map<string, TileRecord>,
  ts: number,
  x: number,
  z: number,
  radius = 140
): SeatingSpot[] {
  const r2 = radius * radius, pad = radius + ts, out: SeatingSpot[] = [];
  for (const rec of tiles.values()) {
    if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
    const list = rec.seatingSpots;
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if ((s.x - x) ** 2 + (s.z - z) ** 2 <= r2) out.push(s);
    }
  }
  return out;
}

export function queryNearestRoadPoint(
  tiles: Map<string, TileRecord>,
  ts: number,
  geo: any,
  overlays: any,
  x: number,
  z: number,
  maxDist = 200
): any {
  let best: any = null, bestD2 = maxDist * maxDist;
  const pad = maxDist + ts;
  for (let pass = 0; pass < 2; pass++) {
    for (const rec of tiles.values()) {
      if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
      const roads = rec.tile.roads;
      for (let r = 0; r < roads.length; r++) {
        const rd = roads[r];
        if (pass === 0 && rd.cls > 4) continue;
        const pts = rd.pts, n = pts.length >> 1;
        for (let i = 0; i + 1 < n; i++) {
          const ax = pts[i * 2] + rec.ox, az = pts[i * 2 + 1] + rec.oz;
          const bx = pts[(i + 1) * 2] + rec.ox, bz = pts[(i + 1) * 2 + 1] + rec.oz;
          const segLen = Math.hypot(bx - ax, bz - az);
          if (segLen < 0.2) continue;
          const res = distSqPointToSeg(x, z, ax, az, bx, bz);
          if (res.d2 < bestD2) {
            bestD2 = res.d2;
            const rName = rd.nameIdx ? geo.str(rd.nameIdx) : "";
            const ov = resolveRoadOverride(rd.id, rName, rd.cls, rd.width, isPointInZonaColonial(res.cx, res.cz), overlays?.roadOverrides);
            best = {
              x: res.cx, z: res.cz, dirX: (bx - ax) / segLen, dirZ: (bz - az) / segLen,
              width: Math.max(4, ov.width || 7), isCobble: ov.isCobble, cls: rd.cls, name: rName, dist: Math.sqrt(res.d2),
            };
          }
        }
      }
    }
    if (best) break;
  }
  return best;
}
