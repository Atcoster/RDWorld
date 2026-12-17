import { getLandSurfaceY } from "../terrain/index.ts";

export type NavLabelKind = "landmark" | "poi";

export interface NavSafeRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface NavCandidate {
  kind: NavLabelKind;
  tier: number;
  name: string;
  category: string;
  x: number;
  y: number;
  z: number;
  dist: number;
  priority: number;
  raw: any;
}

export interface NavPoolSlot {
  el: HTMLButtonElement & { _item?: NavCandidate | null };
  iconWrap: HTMLElement | null;
  nameEl: HTMLElement | null;
  distEl: HTMLElement | null;
  lastIconKey: string;
  lastName: string;
  lastDist: string;
  lastKind: string;
}

export interface NavigationLabelsOptions {
  landmarks?: readonly any[];
  onSelectLandmark?: ((lm: any) => void) | null;
  onSelectPOI?: ((poi: any, dist: number) => void) | null;
}

export const MAX_LABELS = 10;
export const MIN_GAP_X = 12;
export const MIN_GAP_Y = 8;
export const LANDMARK_MAX_DIST = 1150;
export const LANDMARK_FADE_START = 750;
export const POI_MAX_DIST = 165;
export const POI_FADE_START = 115;

// Strip any stray Unicode emojis/pictographs from OSM POI names so labels stay crisp
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\u{FE0F}/gu;

export function cleanLabelText(str: unknown): string {
  return String(str || "").replace(EMOJI_RE, "").replace(/\s{2,}/g, " ").trim();
}

const PRIMARY_POI_CATS = new Set([
  "museum", "attraction", "monument", "viewpoint", "artwork",
  "place_of_worship", "hospital", "university", "bus_station",
  "park", "plaza", "square", "hotel", "theatre", "library", "mall",
]);

const POI_PRIORITY_CATS = new Set([
  "restaurant", "cafe", "fast_food", "bar", "ice_cream",
  "pharmacy", "hospital", "clinic",
  "museum", "attraction", "monument", "viewpoint", "artwork", "hotel",
  "bank", "place_of_worship", "school", "university", "library", "cinema", "theatre",
  "park", "plaza", "square", "mall", "supermarket", "marketplace", "bus_station",
]);

const ICONS: Record<string, string> = {
  landmark: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/></svg>`,
  food: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v8a3 3 0 0 0 6 0V2"/><path d="M9 13v9"/><path d="M18 2v20"/><path d="M18 2a4 4 0 0 0-3 4v4h3"/></svg>`,
  health: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/></svg>`,
  park: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22v-7"/><path d="M12 15c-3.5 0-6-2.5-6-5.5 0-2.5 2-4.5 4.5-4.5.6-1.8 2.2-3 4-3 2.5 0 4.5 2 4.5 4.5 0 .4-.1.8-.2 1.2 1.3.7 2.2 2 2.2 3.5 0 2.1-1.7 3.8-3.8 3.8H12z"/></svg>`,
  shop: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>`,
  pin: `<svg class="nav-label__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>`,
};

export function iconForCategory(kind: NavLabelKind, cat: string): string {
  if (kind === "landmark") return ICONS.landmark;
  const c = String(cat || "").toLowerCase();
  if (/restaurant|cafe|fast_food|bar|ice_cream|bakery/.test(c)) return ICONS.food;
  if (/pharmacy|hospital|clinic|doctors|dentist/.test(c)) return ICONS.health;
  if (/park|plaza|garden|beach|viewpoint/.test(c)) return ICONS.park;
  if (/mall|shop|supermarket|market|bank/.test(c)) return ICONS.shop;
  return ICONS.pin;
}

export function formatNavDistance(m: number): string {
  if (m >= 1000) return (m / 1000).toFixed(1) + " km";
  return Math.round(m) + " m";
}

export function getLandmarkWorldPos(lm: any): { x: number; z: number } {
  if (!lm) return { x: 0, z: 0 };
  if (lm.world && typeof lm.world.x === "number") return lm.world;
  if (lm.worldPos && typeof lm.worldPos.x === "number") return lm.worldPos;
  if (typeof lm.x === "number" && typeof lm.z === "number") return { x: lm.x, z: lm.z };
  return { x: 0, z: 0 };
}

export function getLandmarkHeight(lm: any): number {
  if (!lm) return 18;
  if (lm.dimensions && typeof lm.dimensions.height === "number") return lm.dimensions.height;
  if (typeof lm.height === "number") return lm.height;
  return 18;
}

export function readHudSafeZones(): { mapOpen: boolean; rects: NavSafeRect[] } {
  const mapEl = document.getElementById("map-modal");
  const mapOpen = Boolean(mapEl && !mapEl.classList.contains("hidden"));
  const rects: NavSafeRect[] = [];
  const ids = [
    "hud-location", "hud-mode-bar", "hud-toolbar", "hud-radar",
    "hud-hints", "walk-controls-bar", "explore-rail", "flight-bar", "landmark-card", "studio-drawer",
  ];
  const pad = 8;
  for (let i = 0; i < ids.length; i++) {
    const el = document.getElementById(ids[i]);
    if (!el || el.classList.contains("hidden")) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    rects.push({ x0: r.left - pad, x1: r.right + pad, y0: r.top - pad, y1: r.bottom + pad });
  }
  return { mapOpen, rects };
}

export function buildNavCandidates(landmarks: readonly any[], poiCache: any[], px: number, pz: number): NavCandidate[] {
  const candidates: NavCandidate[] = [];
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    const wp = getLandmarkWorldPos(lm);
    const dist = Math.hypot(wp.x - px, wp.z - pz);
    if (dist > LANDMARK_MAX_DIST || dist < 6) continue;
    const labelName = cleanLabelText(lm.name || lm.id);
    if (!labelName) continue;
    const anchorY = getLandSurfaceY(wp.x, wp.z) + Math.max(11, Math.min(48, getLandmarkHeight(lm) + 4.5));
    candidates.push({
      kind: "landmark", tier: 3, name: labelName, category: lm.category || "landmark",
      x: wp.x, y: anchorY, z: wp.z, dist, priority: 3000 - dist * 0.5, raw: lm,
    });
  }
  for (let i = 0; i < poiCache.length; i++) {
    const poi = poiCache[i];
    if (!poi || !poi.name) continue;
    const dist = Math.hypot(poi.x - px, poi.z - pz);
    if (dist > POI_MAX_DIST || dist < 10) continue;
    const cat = String(poi.category || poi.type || "").toLowerCase();
    if (cat && !POI_PRIORITY_CATS.has(cat)) continue;
    const labelName = cleanLabelText(poi.name);
    if (!labelName) continue;
    const isPrimary = PRIMARY_POI_CATS.has(cat);
    candidates.push({
      kind: "poi", tier: isPrimary ? 2 : 1, name: labelName, category: cat || "poi",
      x: poi.x, y: getLandSurfaceY(poi.x, poi.z) + 5.5, z: poi.z,
      dist, priority: (isPrimary ? 2000 : 1000) - dist, raw: poi,
    });
  }
  candidates.sort((a, b) => (b.tier - a.tier) || (b.priority - a.priority) || a.name.localeCompare(b.name));
  return candidates;
}

export function rectsOverlapAny(
  x0: number, x1: number, y0: number, y1: number,
  rects: NavSafeRect[], gapX = 0, gapY = 0
): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (x0 - gapX < r.x1 && x1 + gapX > r.x0 && y0 - gapY < r.y1 && y1 + gapY > r.y0) return true;
  }
  return false;
}

export function computeLabelVisuals(item: NavCandidate, reducedMotion: boolean): { alpha: number; scale: number } {
  if (item.kind === "landmark") {
    const alpha = item.dist > LANDMARK_FADE_START
      ? Math.max(0.25, 1 - (item.dist - LANDMARK_FADE_START) / (LANDMARK_MAX_DIST - LANDMARK_FADE_START))
      : 1;
    const scale = reducedMotion ? 1 : Math.max(0.86, 1 - item.dist / 3600);
    return { alpha, scale };
  }
  const alpha = item.dist > POI_FADE_START
    ? Math.max(0.2, 1 - (item.dist - POI_FADE_START) / (POI_MAX_DIST - POI_FADE_START))
    : 1;
  const scale = reducedMotion ? 1 : Math.max(0.88, 1 - item.dist / 900);
  return { alpha, scale };
}
