import type { LatLon, WorldPoint } from "./types.ts";

export const ORIGIN: Readonly<LatLon> = Object.freeze({ lat: 18.47, lon: -69.9 });
export const TILE_SIZE = 400.0;
export const TILE_RANGE: readonly [number, number, number, number] = Object.freeze([-42, 36, -36, 19] as const);

export const KY = 110540.0;
export const KX = KY * Math.cos((ORIGIN.lat * Math.PI) / 180);

/**
 * Convert WGS84 latitude/longitude to RepDomWorld metric world coordinates (Three.js X, Z).
 * +X = East, -Z = North, +Z = South.
 */
export function latLonToWorld(lat: number, lon: number): WorldPoint {
  return {
    x: (lon - ORIGIN.lon) * KX,
    z: (ORIGIN.lat - lat) * KY,
  };
}

/**
 * Convert RepDomWorld metric world coordinates (X, Z) to WGS84 latitude/longitude.
 */
export function worldToLatLon(x: number, z: number): LatLon {
  return {
    lat: ORIGIN.lat - z / KY,
    lon: ORIGIN.lon + x / KX,
  };
}
