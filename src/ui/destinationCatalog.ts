import { getLatLon, getWorldXY, normalizeCategory } from "./hudFormatting.ts";
import type { HudDestination, HudLatLon, HudWorldPoint } from "./hudTypes.ts";

export function buildDestinationCatalog(
  landmarks: any[],
  neighborhoods: any[],
  latLonToWorld: ((lat: number, lon: number) => HudWorldPoint) | null,
  worldToLatLon: ((x: number, z: number) => HudLatLon) | null
): HudDestination[] {
  const out: HudDestination[] = [];
  for (const lm of landmarks) {
    const wp = getWorldXY(lm, latLonToWorld);
    const ll = getLatLon(lm, worldToLatLon);
    out.push({
      kind: "landmark",
      id: lm.id,
      name: lm.name || lm.id,
      category: normalizeCategory(lm.category),
      rawCategory: lm.category || "",
      description: lm.description || "Monumento emblemático de Santo Domingo",
      x: wp.x,
      z: wp.z,
      lat: ll.lat,
      lon: ll.lon,
      raw: lm,
    });
  }
  for (const nb of neighborhoods) {
    const wp = getWorldXY(nb, latLonToWorld);
    const ll = getLatLon(nb, worldToLatLon);
    out.push({
      kind: "neighborhood",
      id: nb.id || nb.name,
      name: nb.name,
      category: "neighborhoods",
      rawCategory: nb.style || "sector",
      description: nb.description || "Sector urbano de Santo Domingo",
      x: wp.x,
      z: wp.z,
      lat: ll.lat,
      lon: ll.lon,
      raw: nb,
    });
  }
  return out;
}

export function filterDestinations(
  destinations: HudDestination[],
  mapQuery: string,
  mapCategory: string
): HudDestination[] {
  return destinations.filter((d) => {
    if (mapCategory === "neighborhoods") {
      if (d.kind !== "neighborhood") return false;
    } else if (mapCategory !== "all") {
      if (d.kind !== "landmark" || d.category !== mapCategory) return false;
    }
    if (mapQuery) {
      const hay = `${d.name} ${d.description} ${d.rawCategory} ${d.id}`.toLowerCase();
      if (!hay.includes(mapQuery)) return false;
    }
    return true;
  });
}
