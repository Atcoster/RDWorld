import { NEIGHBORHOODS } from "./neighborhoodLookup.ts";
import type {
  ResolvedRoadOverride,
  RoadIdOverride,
  RoadNameOverride,
  RoadWidthOverrides,
  VerifiedRoadOverrides,
} from "./types.ts";

const ZONA_COLONIAL_NB = NEIGHBORHOODS.find((n) => n.id === "zona_colonial");
const ZONA_COLONIAL_POLY = ZONA_COLONIAL_NB ? ZONA_COLONIAL_NB.worldPolygon : null;
const ZONA_COLONIAL_BBOX = ZONA_COLONIAL_NB ? ZONA_COLONIAL_NB._bbox : null;

/**
 * Exact polygon containment check for Zona Colonial (NEVER falls back to centroid!).
 * Prevents east-bank Villa Duarte / Ozama avenues and bridges from matching Zona Colonial.
 */
export function isPointInZonaColonial(x: number, z: number): boolean {
  if (!ZONA_COLONIAL_POLY || !ZONA_COLONIAL_BBOX) return false;
  if (
    x < ZONA_COLONIAL_BBOX.minX ||
    x > ZONA_COLONIAL_BBOX.maxX ||
    z < ZONA_COLONIAL_BBOX.minZ ||
    z > ZONA_COLONIAL_BBOX.maxZ
  ) {
    return false;
  }
  let inside = false;
  const poly = ZONA_COLONIAL_POLY;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

const NON_COLONIAL_ARTERIAL_RE =
  /puente|avenida|\bav\.|autopista|elevado|tunel|túnel|malec[oó]n|caama[nñ]o|puerto|m[eé]xico|george washington/i;

const ONEWAY_CAP = [10.0, 9.0, 7.2, 6.2, 5.4, 4.6, 2.4] as const;
const TWOWAY_WIDTH = [14.5, 12.5, 10.2, 8.6, 6.6, 4.8, 2.4] as const;

function computeBaseRoadWidth(cls: number, rawWidth: number | null | undefined, isOneWay: boolean, lanes: number): number {
  const idx = Math.max(0, Math.min(6, cls));
  if (lanes > 0) {
    const w = Math.max(3.6, Math.min(isOneWay ? 13.0 : 17.0, lanes * 3.25 + 0.55));
    return cls === 6 ? Math.min(w, 2.6) : w;
  }
  const minW = cls === 6 ? 2.0 : 3.2;
  if (isOneWay) {
    const cap = ONEWAY_CAP[idx] ?? 4.6;
    return Math.min(Math.max(minW, rawWidth || cap), cap);
  }
  const target = TWOWAY_WIDTH[idx] ?? 4.8;
  return Math.min(Math.max(minW, rawWidth || target), target);
}

export const ROAD_WIDTH_OVERRIDES: Readonly<RoadWidthOverrides> = Object.freeze({
  byId: new Map<number, Readonly<RoadIdOverride>>([
    [406786260, Object.freeze({ name: "Calle Arzobispo Meriño", width: 6.0, isCobble: true, sidewalkW: 1.45 })],
    [28106566, Object.freeze({ name: "Calle El Conde", width: 6.2, isCobble: true, sidewalkW: 1.60 })],
    [46687048, Object.freeze({ name: "Calle El Conde", width: 6.2, isCobble: true, sidewalkW: 1.60 })],
    [46687049, Object.freeze({ name: "Calle El Conde", width: 6.2, isCobble: true, sidewalkW: 1.60 })],
    [207369953, Object.freeze({ name: "Calle Las Damas", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [711870362, Object.freeze({ name: "Calle Las Damas", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [28101949, Object.freeze({ name: "Calle Isabel La Católica", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [28101951, Object.freeze({ name: "Calle Hostos", width: 6.0, isCobble: true, sidewalkW: 1.35 })],
    [28101953, Object.freeze({ name: "Calle Sánchez", width: 6.0, isCobble: true, sidewalkW: 1.35 })],
    [28101961, Object.freeze({ name: "Calle Duarte", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [28101963, Object.freeze({ name: "Calle Pellerano Alfau", width: 6.0, isCobble: true, sidewalkW: 1.35 })],
    [28106563, Object.freeze({ name: "Calle Las Mercedes", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [406676214, Object.freeze({ name: "Calle Padre Billini", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [406797081, Object.freeze({ name: "Calle Padre Billini", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [1387057797, Object.freeze({ name: "Calle Arzobispo Nouel", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [1387057798, Object.freeze({ name: "Calle Arzobispo Nouel", width: 6.0, isCobble: true, sidewalkW: 1.40 })],
    [1273797894, Object.freeze({ name: "Calle General Luperón", width: 6.0, isCobble: true, sidewalkW: 1.35 })],
    [403279754, Object.freeze({ name: "Calle Emiliano Tejera", width: 6.0, isCobble: true, sidewalkW: 1.35 })],
  ]),
  byName: new Map<string, Readonly<RoadNameOverride>>([
    ["Calle Arzobispo Meriño", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.45 })],
    ["Calle El Conde", Object.freeze({ maxWidth: 6.2, isCobble: true, sidewalkW: 1.60 })],
    ["Calle Las Damas", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Isabel La Católica", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Hostos", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Duarte", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Sánchez", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Arzobispo Nouel", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Arzobispo Portes", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Padre Billini", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Las Mercedes", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Mercedes", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.40 })],
    ["Calle Salomé Ureña", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle General Luperón", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Luperón", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Emiliano Tejera", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle José Reyes", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Santomé", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Espaillat", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle 19 de Marzo", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Pellerano Alfau", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Restauración", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle La Atarazana", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
    ["Calle Palo Hincado", Object.freeze({ maxWidth: 6.4, isCobble: true, sidewalkW: 1.45 })],
    ["Calle Vicente Celestino Duarte", Object.freeze({ maxWidth: 6.0, isCobble: true, sidewalkW: 1.35 })],
  ]),
});

/**
 * Resolve effective road width, cobblestone flag, and sidewalk width using local
 * Zona Colonial rules + verified_overlays.json overrides.
 */
export function resolveRoadOverride(
  roadId: number | string,
  roadName: string | null | undefined,
  cls: number,
  rawWidth: number | null | undefined,
  isZonaColonial: boolean,
  verifiedRoadOverrides: VerifiedRoadOverrides | null = null,
  isOneWay = false,
  lanes = 0
): ResolvedRoadOverride {
  let width = computeBaseRoadWidth(cls, rawWidth, isOneWay, lanes);
  let sidewalkW = cls <= 2 ? 2.6 : 2.15;
  let forceCobble = false;

  const nameKey = roadName ? roadName.trim() : "";
  const isBridgeOrArterial = cls <= 1 || NON_COLONIAL_ARTERIAL_RE.test(nameKey);

  const idNum = Number(roadId);
  const idStr = String(roadId);

  const staticById = ROAD_WIDTH_OVERRIDES.byId.get(idNum);
  const jsonById = verifiedRoadOverrides?.byId?.[idStr] || null;
  const ovId = !isBridgeOrArterial || idNum === 28106450 ? staticById || jsonById : null;

  if (ovId) {
    if (typeof ovId.width === "number" && ovId.width > 0) width = ovId.width;
    if (typeof ovId.sidewalkW === "number" && ovId.sidewalkW > 0) sidewalkW = ovId.sidewalkW;
    if (ovId.isCobble) forceCobble = true;
  }

  const staticByName = nameKey ? ROAD_WIDTH_OVERRIDES.byName.get(nameKey) : null;
  const jsonByName = nameKey ? verifiedRoadOverrides?.byName?.[nameKey] : null;
  const ovName = isBridgeOrArterial ? null : staticByName || jsonByName;

  if (ovName && (isZonaColonial || !("neighborhood" in ovName) || !ovName.neighborhood || ovName.neighborhood === "zona_colonial")) {
    if ("maxWidth" in ovName && typeof ovName.maxWidth === "number" && ovName.maxWidth > 0) {
      width = Math.min(width, ovName.maxWidth);
    }
    if ("width" in ovName && typeof ovName.width === "number" && ovName.width > 0) {
      width = ovName.width;
    }
    if (typeof ovName.sidewalkW === "number" && ovName.sidewalkW > 0) {
      sidewalkW = ovName.sidewalkW;
    }
    if (ovName.isCobble) forceCobble = true;
  }

  if (isZonaColonial && !isBridgeOrArterial && cls >= 2 && cls <= 5) {
    if (width > 6.8 && !ovId && !ovName) {
      width = Math.min(width, 6.4);
    }
    if (width <= 6.8) {
      forceCobble = true;
      if (sidewalkW > 1.65) sidewalkW = 1.45;
    }
  }

  const isCobble =
    cls !== 6 &&
    !isBridgeOrArterial &&
    isZonaColonial &&
    (forceCobble || (cls >= 2 && cls <= 5 && width <= 6.8));

  return { width, isCobble, sidewalkW };
}
