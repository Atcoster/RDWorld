import type { HudDestinationCategory, HudLatLon, HudWorldPoint } from "./hudTypes.ts";

export const KY_DEFAULT = 110540.0;

export function wrapAngle(a: number): number {
  let d = (a + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return wrapAngle(a + wrapAngle(b - a) * t);
}

export function fmtDist(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "0 m";
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

export function niceScaleMeters(approxMeters: number): number {
  const steps = [10, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 2000, 5000];
  let best = steps[0];
  let bestDiff = Infinity;
  for (let i = 0; i < steps.length; i++) {
    const d = Math.abs(steps[i] - approxMeters);
    if (d < bestDiff) {
      bestDiff = d;
      best = steps[i];
    }
  }
  return best;
}

export const WEATHER_LABELS: Record<string, string> = {
  clear: "Despejado",
  partly_cloudy: "Parcial",
  rain: "Lluvia tropical",
  storm: "Tormenta",
};

export const VEHICLE_LABELS: Record<string, string> = {
  taxi: "Taxi",
  sedan: "Sedán",
  suv: "Yipeta SUV",
  pickup: "Pickup",
  motoconcho: "Motoconcho",
  guagua: "Guagua",
  bus: "Autobús OMSA",
  truck: "Camión",
  police: "Patrulla PN",
};

export const ENV_ICONS: Record<string, string> = {
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`,
  moon: `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`,
  cloud: `<path d="M17.5 19H9a5 5 0 1 1 1.4-9.8A4.5 4.5 0 0 1 19 11a4 4 0 0 1-1.5 8z"/>`,
  rain: `<path d="M16 14.5H7.5a4 4 0 1 1 .8-7.9A4.5 4.5 0 0 1 17 8a3.2 3.2 0 0 1-1 6.5zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>`,
  storm: `<path d="M16 14.5H7.5a4 4 0 1 1 .8-7.9A4.5 4.5 0 0 1 17 8a3.2 3.2 0 0 1-1 6.5z"/><polyline points="13 14.5 10.5 18.5 13 18.5 11.5 22"/>`,
};

export const INTERACT_ICONS: Record<string, string> = {
  car: `<path d="M5 17h14M6 17l1.5-6.5A2 2 0 0 1 9.45 9h5.1a2 2 0 0 1 1.95 1.5L18 17"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>`,
  moto: `<circle cx="5.5" cy="16.5" r="2.8"/><circle cx="18.5" cy="16.5" r="2.8"/><path d="M8.3 16.5h4.2l2.6-5.5h2.4M10.5 11l2.2 5.5M14.5 8.5h3"/>`,
};

export function fmtClock(hours: number): string {
  const hNorm = ((hours % 24) + 24) % 24;
  const h = Math.floor(hNorm);
  const m = Math.floor((hNorm - h) * 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

export function fmtLatLon(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lon).toFixed(5)}° ${ew}`;
}

export function fmtCompactNum(n: number): string {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + "M";
  if (v >= 1_000) return (v / 1_000).toFixed(1) + "k";
  return String(Math.round(v));
}

export function normalizeCategory(rawCat: unknown): HudDestinationCategory {
  const c = String(rawCat || "").toLowerCase();
  if (/histor|colonial|monument|heritage|fort|cathedral|religious|district/.test(c)) return "historic";
  if (/civic|gov|cultur|sport|stadium|theater|theatre|museum/.test(c)) return "civic";
  if (/commerc|mall|shop|business|tower|retail/.test(c)) return "commercial";
  if (/park|parque|water|coast|plaza|malecon|nature|recreation/.test(c)) return "park";
  return "civic";
}

export function categoryBadgeLabel(catKey: string): string {
  switch (catKey) {
    case "historic": return "Histórico";
    case "civic": return "Cívico";
    case "commercial": return "Comercial";
    case "park": return "Parque";
    case "neighborhoods": return "Sector";
    default: return "Sitio";
  }
}

export function getWorldXY(item: any, latLonToWorld?: ((lat: number, lon: number) => HudWorldPoint) | null): HudWorldPoint {
  if (!item) return { x: 0, z: 0 };
  if (item.world && typeof item.world.x === "number") return item.world;
  if (item.worldCenter && typeof item.worldCenter.x === "number") return item.worldCenter;
  if (item.worldPos && typeof item.worldPos.x === "number") return item.worldPos;
  if (typeof item.x === "number" && typeof item.z === "number") return { x: item.x, z: item.z };
  const lat = item.lat ?? item.center?.lat ?? item.coords?.lat;
  const lon = item.lon ?? item.center?.lon ?? item.coords?.lon;
  if (typeof lat === "number" && typeof lon === "number" && latLonToWorld) {
    return latLonToWorld(lat, lon);
  }
  return { x: 0, z: 0 };
}

export function getLatLon(item: any, worldToLatLon?: ((x: number, z: number) => HudLatLon) | null): HudLatLon {
  if (!item) return { lat: 18.47, lon: -69.9 };
  const lat = item.lat ?? item.center?.lat ?? item.coords?.lat;
  const lon = item.lon ?? item.center?.lon ?? item.coords?.lon;
  if (typeof lat === "number" && typeof lon === "number") return { lat, lon };
  const wp = getWorldXY(item);
  if (worldToLatLon) return worldToLatLon(wp.x, wp.z);
  return { lat: 18.47, lon: -69.9 };
}

export function getCoastWorldPoints(
  coastline: any[],
  latLonToWorld?: ((lat: number, lon: number) => HudWorldPoint) | null
): HudWorldPoint[] {
  if (!coastline || !coastline.length) return [];
  const out: HudWorldPoint[] = [];
  for (const pt of coastline) {
    if (pt && typeof pt.x === "number" && typeof pt.z === "number") {
      out.push({ x: pt.x, z: pt.z });
    } else if (Array.isArray(pt) && pt.length >= 2 && latLonToWorld) {
      out.push(latLonToWorld(pt[0], pt[1]));
    } else if (pt && typeof pt.lat === "number" && typeof pt.lon === "number" && latLonToWorld) {
      out.push(latLonToWorld(pt.lat, pt.lon));
    }
  }
  return out;
}
