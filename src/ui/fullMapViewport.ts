import { fmtLatLon } from "./hudFormatting.ts";
import {
  clampMapCenter,
  getCityMapTransform,
  type FullMapViewportState,
} from "./fullMapMath.ts";
import type {
  CityPin,
  HudDestination,
  HudWaypointInput,
} from "./hudTypes.ts";

export type { FullMapViewportState };

export interface FullMapViewportDeps {
  cityCanvas: HTMLCanvasElement | null;
  mapCursorReadout: HTMLElement | null;
  mapHoverCard: HTMLElement | null;
  mapHoverTitle: HTMLElement | null;
  mapHoverMeta: HTMLElement | null;
  world: any;
  getNeighborhoodAt: (x: number, z: number) => { name?: string } | null;
  destinations: HudDestination[];
  setWaypoint: (wp: HudWaypointInput) => any;
  showToast: (msg: string) => void;
  drawCityMap: () => void;
}

export function updateMapCursorReadout(state: FullMapViewportState, deps: FullMapViewportDeps): void {
  if (!deps.mapCursorReadout) return;
  const zText = `${state.mapZoom.toFixed(1)}×`;
  if (state.mapCursorWorld) {
    const nb = deps.getNeighborhoodAt(state.mapCursorWorld.x, state.mapCursorWorld.z);
    const st = deps.world && typeof deps.world.nearestStreetName === "function"
      ? deps.world.nearestStreetName(state.mapCursorWorld.x, state.mapCursorWorld.z, 75)
      : "";
    const place = st || (nb && nb.name) || "Santo Domingo";
    deps.mapCursorReadout.textContent = `${place} · ${zText}`;
  } else {
    deps.mapCursorReadout.textContent = `${zText} · Santo Domingo`;
  }
}

export function zoomCityMapAt(
  state: FullMapViewportState,
  deps: FullMapViewportDeps,
  factor: number,
  clientX: number,
  clientY: number
): void {
  if (!deps.cityCanvas) return;
  const rect = deps.cityCanvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const before = getCityMapTransform(state, deps.destinations, rect.width, rect.height).fromScreen(sx, sy);
  state.mapZoom = Math.max(1.0, Math.min(18.0, state.mapZoom * factor));
  const after = getCityMapTransform(state, deps.destinations, rect.width, rect.height).fromScreen(sx, sy);
  state.mapCenter.x += before.x - after.x;
  state.mapCenter.z += before.z - after.z;
  clampMapCenter(state, deps.destinations);
  updateMapCursorReadout(state, deps);
  deps.drawCityMap();
}

export function handleCityMapMove(state: FullMapViewportState, deps: FullMapViewportDeps, e: MouseEvent): void {
  if (!deps.cityCanvas) return;
  const rect = deps.cityCanvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  if (state.mapDragging) {
    const dx = e.clientX - state.mapLastX;
    const dy = e.clientY - state.mapLastY;
    state.mapLastX = e.clientX;
    state.mapLastY = e.clientY;
    if (!state.mapDragMoved && Math.hypot(e.clientX - state.mapDownX, e.clientY - state.mapDownY) > 5) {
      state.mapDragMoved = true;
    }
    if (state.mapDragMoved) {
      const tf = getCityMapTransform(state, deps.destinations, rect.width, rect.height);
      state.mapCenter.x -= dx / tf.scale;
      state.mapCenter.z -= dy / tf.scale;
      clampMapCenter(state, deps.destinations);
      deps.drawCityMap();
    }
    return;
  }

  const tf = getCityMapTransform(state, deps.destinations, rect.width, rect.height);
  state.mapCursorWorld = tf.fromScreen(mx, my);
  updateMapCursorReadout(state, deps);

  let best: CityPin | null = null;
  let bestScore = Infinity;
  for (const pin of state.cityPins) {
    const dist = Math.hypot(mx - pin.x, my - pin.y);
    if (dist <= pin.r) {
      const score = dist - pin.priority * 6;
      if (score < bestScore) {
        bestScore = score;
        best = pin;
      }
    }
  }

  if (best !== state.hoveredPin) {
    state.hoveredPin = best;
    deps.cityCanvas.style.cursor = best ? "pointer" : "grab";
    if (best && deps.mapHoverCard && deps.mapHoverTitle && deps.mapHoverMeta) {
      deps.mapHoverTitle.textContent = best.dest.name;
      deps.mapHoverMeta.textContent = `${fmtLatLon(best.dest.lat, best.dest.lon)} · Clic ruta · 2×Clic viajar`;
      deps.mapHoverCard.classList.remove("hidden");
    } else if (deps.mapHoverCard) {
      deps.mapHoverCard.classList.add("hidden");
    }
    deps.drawCityMap();
  }
}

export function handleCityMapSingleClick(state: FullMapViewportState, deps: FullMapViewportDeps, e: MouseEvent): void {
  handleCityMapMove(state, deps, e);
  if (state.hoveredPin) {
    const dest = state.hoveredPin.dest;
    deps.setWaypoint({ x: dest.x, z: dest.z, name: dest.name, lat: dest.lat, lon: dest.lon, dest });
    deps.showToast(`Ruta GPS hacia ${dest.name}`);
    return;
  }
  if (!deps.cityCanvas) return;
  const rect = deps.cityCanvas.getBoundingClientRect();
  const tf = getCityMapTransform(state, deps.destinations, rect.width, rect.height);
  const wpt = tf.fromScreen(e.clientX - rect.left, e.clientY - rect.top);
  const nb = deps.getNeighborhoodAt(wpt.x, wpt.z);
  const street = deps.world && typeof deps.world.nearestStreetName === "function"
    ? deps.world.nearestStreetName(wpt.x, wpt.z, 90)
    : "";
  const label = street || (nb && nb.name) || "Punto marcado";
  deps.setWaypoint({ x: wpt.x, z: wpt.z, name: label });
  deps.showToast(`Ruta GPS fijada: ${label}`);
}

export function handleCityMapRightClick(
  e: MouseEvent,
  canvas: HTMLCanvasElement,
  state: FullMapViewportState,
  deps: FullMapViewportDeps,
  onPlace: (x: number, z: number, name: string) => void
): void {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const tf = getCityMapTransform(state, deps.destinations, rect.width, rect.height);
  const wpt = tf.fromScreen(e.clientX - rect.left, e.clientY - rect.top);
  const nb = deps.getNeighborhoodAt(wpt.x, wpt.z);
  const street = deps.world && typeof deps.world.nearestStreetName === "function"
    ? deps.world.nearestStreetName(wpt.x, wpt.z, 90)
    : "";
  onPlace(wpt.x, wpt.z, street || (nb && nb.name) || "Santo Domingo");
}
