import type { RawRoad } from "./roadGraphEdgeOps.ts";
import { COLONIAL_NARROW_STREETS_RE, isPointInZonaColonial } from "./roadGraphHelpers.ts";
import type { WorldLike } from "./types.ts";

export function collectRawRoadsAndSignals(
  world: WorldLike,
  px: number,
  pz: number,
  maxRange: number
): { rawRoads: RawRoad[]; osmSignals: { x: number; z: number }[] } {
  const rawRoads: RawRoad[] = [];
  const rangeSq = maxRange * maxRange;
  const osmSignals: { x: number; z: number }[] = [];

  if (typeof world.getTrafficLightsNear === "function") {
    const lights = world.getTrafficLightsNear(px, pz, maxRange);
    if (Array.isArray(lights)) {
      for (const l of lights) osmSignals.push({ x: l.x, z: l.z });
    }
  }

  if (!world.tiles) return { rawRoads, osmSignals };
  for (const [, rec] of world.tiles) {
    const ox = rec.ox || 0;
    const oz = rec.oz || 0;
    if (Math.hypot(ox + 200 - px, oz + 200 - pz) > maxRange + 320) continue;
    const tile = rec.tile;
    if (!tile) continue;

    if (osmSignals.length === 0 && tile.pois && world.geo) {
      for (let i = 0; i < tile.pois.length; i++) {
        const p = tile.pois[i];
        const tags = p.tags;
        if (!tags) continue;
        for (let t = 0; t + 1 < tags.length; t += 2) {
          if (world.geo.str(tags[t + 1]) === "traffic_signals") {
            osmSignals.push({ x: p.x + ox, z: p.z + oz });
            break;
          }
        }
      }
    }

    if (!tile.roads) continue;
    for (let i = 0; i < tile.roads.length; i++) {
      const rd = tile.roads[i];
      if (rd.cls > 4) continue;
      const n = rd.pts.length >> 1;
      if (n < 2) continue;
      const mx = rd.pts[(n >> 1) * 2] + ox;
      const mz = rd.pts[(n >> 1) * 2 + 1] + oz;
      if ((mx - px) * (mx - px) + (mz - pz) * (mz - pz) > rangeSq) continue;

      const pts = new Float32Array(rd.pts.length);
      for (let k = 0; k < n; k++) {
        pts[k * 2] = rd.pts[k * 2] + ox;
        pts[k * 2 + 1] = rd.pts[k * 2 + 1] + oz;
      }
      const roadName =
        world.geo && typeof world.geo.str === "function" && rd.nameIdx
          ? world.geo.str(rd.nameIdx)
          : "";
      let effWidth = Math.max(4.4, rd.width || (rd.cls <= 1 ? 12 : rd.cls === 2 ? 9.5 : rd.cls === 3 ? 7.8 : 6.5));
      const isMerino = rd.id === 406786260 || /arzobispo meri[ñn]o/i.test(roadName);
      if (isMerino) {
        effWidth = Math.min(effWidth, 6.0);
      } else if (rd.cls >= 2 && rd.cls <= 5 && COLONIAL_NARROW_STREETS_RE.test(roadName) && isPointInZonaColonial(mx, mz)) {
        effWidth = Math.min(effWidth, 6.4);
      }
      rawRoads.push({
        id: rd.id || rawRoads.length + 1,
        name: roadName,
        cls: rd.cls,
        oneway: (rd.flags & 1) !== 0,
        lanes: rd.lanes || (rd.cls <= 1 ? 4 : 2),
        width: effWidth,
        forceNoHeavy: isMerino || COLONIAL_NARROW_STREETS_RE.test(roadName),
        pts,
        n,
      });
    }
  }
  return { rawRoads, osmSignals };
}
