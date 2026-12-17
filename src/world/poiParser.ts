import type { ParsedTile } from "./tileBinaryParser.ts";
import type { OsmCoordNode, ParsedPoiItem, StrLookupFn } from "./worldTypes.ts";

export interface ParsedTilePOIsResult {
  pois: ParsedPoiItem[];
  osmSignals: OsmCoordNode[];
  osmCrossings: OsmCoordNode[];
}

export function parseTilePOIs(
  tile: ParsedTile,
  ox: number,
  oz: number,
  strFn: StrLookupFn
): ParsedTilePOIsResult {
  const pois: ParsedPoiItem[] = [];
  const osmSignals: OsmCoordNode[] = [];
  const osmCrossings: OsmCoordNode[] = [];

  for (let i = 0; i < tile.pois.length; i++) {
    const p = tile.pois[i];
    const wx = p.x + ox;
    const wz = p.z + oz;
    let name = "";
    let nameEs = "";
    let category = "";
    let type = "";
    let isSignal = false;
    let isCrossing = false;

    const tags = p.tags;
    for (let t = 0; t + 1 < tags.length; t += 2) {
      const k = strFn(tags[t]);
      const v = strFn(tags[t + 1]);
      if (k === "name") name = v;
      else if (k === "name:es") nameEs = v;
      else if (k === "highway") {
        if (v === "traffic_signals") isSignal = true;
        else if (v === "crossing") isCrossing = true;
        else if (v === "bus_stop" && !category) {
          category = "bus_station";
          type = "bus_stop";
        }
      } else if (k === "amenity" && !category) {
        category = v;
        type = "amenity";
      } else if (k === "tourism" && !category) {
        category = v;
        type = "tourism";
      } else if (k === "historic" && !category) {
        category = v;
        type = "historic";
      } else if (k === "shop" && !category) {
        category = v === "supermarket" || v === "mall" ? v : "shop";
        type = v;
      } else if (k === "leisure" && !category) {
        category = v;
        type = "leisure";
      } else if (k === "healthcare" && !category) {
        category = "clinic";
        type = v;
      } else if (k === "place" && !category) {
        category = v;
        type = "place";
      }
    }

    if (isSignal) osmSignals.push({ id: p.id, x: wx, z: wz });
    if (isCrossing) osmCrossings.push({ id: p.id, x: wx, z: wz });

    const finalName = nameEs || name;
    if (finalName) {
      pois.push({
        id: p.id,
        x: wx,
        z: wz,
        name: finalName,
        category: category || "poi",
        type: type || category || "poi",
      });
    }
  }

  return { pois, osmSignals, osmCrossings };
}
