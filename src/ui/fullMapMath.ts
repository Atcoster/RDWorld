import type {
  CityBounds,
  CityMapTransform,
  CityPin,
  HudDestination,
  HudWorldPoint,
} from "./hudTypes.ts";
import { getLang, onLangChange } from "./i18n.ts";

export type MapLayerMode = "vector" | "satellite";
const LAYER_STORAGE_KEY = "rdw_map_layer";

export interface FullMapViewportState {
  mapZoom: number;
  mapCenter: HudWorldPoint;
  mapInitialized: boolean;
  mapDragging: boolean;
  mapDragMoved: boolean;
  mapDownX: number;
  mapDownY: number;
  mapLastX: number;
  mapLastY: number;
  mapCursorWorld: HudWorldPoint | null;
  cityBounds: CityBounds | null;
  hoveredPin: { dest: HudDestination } | CityPin | null;
  cityPins: CityPin[];
  mapLayer?: MapLayerMode;
}

export function ensureCityBounds(state: FullMapViewportState, destinations: HudDestination[]): CityBounds {
  if (state.cityBounds) return state.cityBounds;
  let minX = -5200, maxX = 5200, minZ = -4800, maxZ = 3400;
  if (destinations.length) {
    minX = Infinity; maxX = -Infinity; minZ = Infinity; maxZ = -Infinity;
    for (const d of destinations) {
      if (d.x < minX) minX = d.x;
      if (d.x > maxX) maxX = d.x;
      if (d.z < minZ) minZ = d.z;
      if (d.z > maxZ) maxZ = d.z;
    }
    const padX = Math.max(1100, (maxX - minX) * 0.14);
    const padZ = Math.max(900, (maxZ - minZ) * 0.18);
    minX -= padX; maxX += padX; minZ -= padZ; maxZ += padZ;
  }
  state.cityBounds = {
    minX, maxX, minZ, maxZ,
    spanX: Math.max(1000, maxX - minX),
    spanZ: Math.max(1000, maxZ - minZ),
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
  };
  return state.cityBounds;
}

export function clampMapCenter(state: FullMapViewportState, destinations: HudDestination[]): void {
  const b = ensureCityBounds(state, destinations);
  state.mapCenter.x = Math.max(b.minX, Math.min(b.maxX, state.mapCenter.x));
  state.mapCenter.z = Math.max(b.minZ, Math.min(b.maxZ, state.mapCenter.z));
}

export function getCityMapTransform(
  state: FullMapViewportState, destinations: HudDestination[], W: number, H: number
): CityMapTransform {
  const b = ensureCityBounds(state, destinations);
  const baseScale = Math.min((W - 44) / b.spanX, (H - 44) / b.spanZ);
  const scale = baseScale * state.mapZoom;
  const cx = state.mapCenter.x;
  const cz = state.mapCenter.z;
  return {
    scale, baseScale,
    toX: (wx) => W * 0.5 + (wx - cx) * scale,
    toY: (wz) => H * 0.5 + (wz - cz) * scale,
    fromScreen: (sx, sy) => ({
      x: cx + (sx - W * 0.5) / scale,
      z: cz + (sy - H * 0.5) / scale,
    }),
  };
}

export function mountMapLayerToggle(
  canvas: HTMLCanvasElement | null,
  getLayer: () => MapLayerMode,
  setLayer: (mode: MapLayerMode) => void
): void {
  const pane = canvas?.parentElement;
  if (!pane || pane.querySelector(".map-layer-toggle")) return;
  let initial: MapLayerMode = getLayer();
  try {
    const saved = localStorage.getItem(LAYER_STORAGE_KEY);
    if (saved === "vector" || saved === "satellite") initial = saved;
  } catch {}
  setLayer(initial);

  const wrap = document.createElement("div");
  wrap.className = "map-layer-toggle";
  wrap.setAttribute("role", "tablist");
  const mkBtn = (mode: MapLayerMode, svg: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "map-layer-btn";
    b.dataset.layer = mode;
    b.setAttribute("role", "tab");
    b.innerHTML = `${svg}<span class="map-layer-btn__label"></span>`;
    return b;
  };
  const vecBtn = mkBtn("vector", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`);
  const satBtn = mkBtn("satellite", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>`);
  wrap.append(vecBtn, satBtn);
  pane.appendChild(wrap);

  const syncText = () => {
    const en = getLang() === "en";
    wrap.setAttribute("aria-label", en ? "Map layer" : "Capa del mapa");
    vecBtn.querySelector(".map-layer-btn__label")!.textContent = "Vector";
    satBtn.querySelector(".map-layer-btn__label")!.textContent = en ? "Satellite" : "Satélite";
  };
  const syncActive = (mode: MapLayerMode) => {
    vecBtn.setAttribute("aria-selected", mode === "vector" ? "true" : "false");
    satBtn.setAttribute("aria-selected", mode === "satellite" ? "true" : "false");
    vecBtn.tabIndex = mode === "vector" ? 0 : -1;
    satBtn.tabIndex = mode === "satellite" ? 0 : -1;
  };
  const select = (mode: MapLayerMode) => {
    setLayer(mode);
    try { localStorage.setItem(LAYER_STORAGE_KEY, mode); } catch {}
    syncActive(mode);
  };
  vecBtn.addEventListener("click", () => select("vector"));
  satBtn.addEventListener("click", () => select("satellite"));
  wrap.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next: MapLayerMode = e.key === "Home" ? "vector" : e.key === "End" ? "satellite" : getLayer() === "vector" ? "satellite" : "vector";
    select(next);
    (next === "vector" ? vecBtn : satBtn).focus();
  });
  syncText();
  syncActive(getLayer());
  onLangChange(syncText);
}
