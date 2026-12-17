import type { HudWaypoint } from "./hudTypes.ts";
import {
  clampMapCenter,
  ensureCityBounds,
  getCityMapTransform,
  mountMapLayerToggle,
} from "./fullMapMath.ts";
import {
  handleCityMapMove,
  handleCityMapRightClick,
  handleCityMapSingleClick,
  updateMapCursorReadout,
  zoomCityMapAt,
  type FullMapViewportDeps,
  type FullMapViewportState,
} from "./fullMapViewport.ts";

export interface FullMapControlRefs {
  mapModal: HTMLElement | null;
  btnMap: HTMLButtonElement | null;
  btnCloseMap: HTMLButtonElement | null;
  mapSearch: HTMLInputElement | null;
  mapFilters: HTMLElement | null;
  cityCanvas: HTMLCanvasElement | null;
  btnMapZoomIn: HTMLButtonElement | null;
  btnMapZoomOut: HTMLButtonElement | null;
  btnMapCenter: HTMLButtonElement | null;
  btnMapReset: HTMLButtonElement | null;
  btnMapWpTravel: HTMLButtonElement | null;
  btnMapWpClear: HTMLButtonElement | null;
  mapHoverCard: HTMLElement | null;
}

export interface FullMapModalHooks {
  viewport: FullMapViewportState;
  viewportDeps: FullMapViewportDeps;
  getPlayerPos: () => { x: number; z: number };
  getWaypoint: () => HudWaypoint | null;
  clearWaypoint: () => void;
  setQuery: (q: string) => void;
  setCategory: (cat: string) => void;
  onFastTravel: ((dest: any) => void) | null;
  onMapRightClick?: ((target: { clientX: number; clientY: number; x: number; z: number }) => void) | null;
  closeMap: () => void;
  renderList: () => void;
  drawCityMap: () => void;
  showToast: (msg: string) => void;
}

export function bindFullMapEvents(refs: FullMapControlRefs, hooks: FullMapModalHooks): void {
  const { viewport, viewportDeps } = hooks;
  if (refs.btnCloseMap) refs.btnCloseMap.addEventListener("click", () => hooks.closeMap());
  if (refs.mapModal) {
    refs.mapModal.addEventListener("click", (e) => {
      if (e.target === refs.mapModal) hooks.closeMap();
    });
  }
  if (refs.mapSearch) {
    refs.mapSearch.addEventListener("input", () => {
      hooks.setQuery(refs.mapSearch ? refs.mapSearch.value.trim().toLowerCase() : "");
      hooks.renderList();
      hooks.drawCityMap();
    });
  }
  if (refs.mapFilters) {
    refs.mapFilters.addEventListener("click", (e) => {
      const target = e.target as HTMLElement | null;
      const btn = target ? target.closest<HTMLButtonElement>("button[data-cat]") : null;
      if (!btn || !btn.dataset.cat) return;
      hooks.setCategory(btn.dataset.cat);
      if (refs.mapFilters) {
        for (const el of refs.mapFilters.querySelectorAll("button[data-cat]")) {
          el.setAttribute("aria-pressed", el === btn ? "true" : "false");
        }
      }
      hooks.renderList();
      hooks.drawCityMap();
    });
  }

  if (refs.cityCanvas) {
    const canvas = refs.cityCanvas;
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.24 : 1 / 1.24;
        zoomCityMapAt(viewport, viewportDeps, factor, e.clientX, e.clientY);
      },
      { passive: false }
    );
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      viewport.mapDragging = true;
      viewport.mapDragMoved = false;
      viewport.mapDownX = e.clientX;
      viewport.mapDownY = e.clientY;
      viewport.mapLastX = e.clientX;
      viewport.mapLastY = e.clientY;
      canvas.classList.add("is-dragging");
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });
    canvas.addEventListener("pointermove", (e) => handleCityMapMove(viewport, viewportDeps, e));
    const finishPointer = (e: PointerEvent, cancelled: boolean) => {
      if (!viewport.mapDragging) return;
      const wasMoved = viewport.mapDragMoved;
      viewport.mapDragging = false;
      canvas.classList.remove("is-dragging");
      if (!cancelled && e.button === 0 && !wasMoved) {
        handleCityMapSingleClick(viewport, viewportDeps, e);
      }
    };
    canvas.addEventListener("pointerup", (e) => finishPointer(e, false));
    canvas.addEventListener("pointercancel", (e) => finishPointer(e, true));
    canvas.addEventListener("contextmenu", (e) => {
      handleCityMapRightClick(e, canvas, viewport, viewportDeps, (x, z, name) => {
        if (hooks.onMapRightClick) hooks.onMapRightClick({ clientX: e.clientX, clientY: e.clientY, x, z });
        else { hooks.clearWaypoint(); hooks.closeMap(); hooks.onFastTravel?.({ name, x, z, snapToRoad: false, placeAndWalk: true }); }
      });
    });

    canvas.addEventListener("dblclick", (e) => {
      handleCityMapMove(viewport, viewportDeps, e);
      if (viewport.hoveredPin && hooks.onFastTravel) {
        const dest = viewport.hoveredPin.dest;
        viewportDeps.setWaypoint({ x: dest.x, z: dest.z, name: dest.name, lat: dest.lat, lon: dest.lon });
        hooks.closeMap();
        hooks.onFastTravel(dest);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const tf = getCityMapTransform(viewport, viewportDeps.destinations, rect.width, rect.height);
      const wpt = tf.fromScreen(e.clientX - rect.left, e.clientY - rect.top);
      const nb = viewportDeps.getNeighborhoodAt(wpt.x, wpt.z);
      const street = viewportDeps.world && typeof viewportDeps.world.nearestStreetName === "function"
        ? viewportDeps.world.nearestStreetName(wpt.x, wpt.z, 90)
        : "";
      const name = street || (nb && nb.name) || "Santo Domingo";
      hooks.clearWaypoint();
      hooks.closeMap();
      if (hooks.onFastTravel) hooks.onFastTravel({ name, x: wpt.x, z: wpt.z, snapToRoad: true });
    });

    canvas.addEventListener("mouseleave", () => {
      viewport.hoveredPin = null;
      viewport.mapCursorWorld = null;
      if (refs.mapHoverCard) refs.mapHoverCard.classList.add("hidden");
      updateMapCursorReadout(viewport, viewportDeps);
      hooks.drawCityMap();
    });

    mountMapLayerToggle(
      canvas,
      () => viewport.mapLayer ?? "vector",
      (mode) => {
        viewport.mapLayer = mode;
        hooks.drawCityMap();
      }
    );
  }

  const zoomCenter = (factor: number) => {
    if (!refs.cityCanvas) return;
    const rect = refs.cityCanvas.getBoundingClientRect();
    zoomCityMapAt(viewport, viewportDeps, factor, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
  };
  if (refs.btnMapZoomIn) refs.btnMapZoomIn.addEventListener("click", () => zoomCenter(1.45));
  if (refs.btnMapZoomOut) refs.btnMapZoomOut.addEventListener("click", () => zoomCenter(1 / 1.45));
  if (refs.btnMapCenter) {
    refs.btnMapCenter.addEventListener("click", () => {
      ensureCityBounds(viewport, viewportDeps.destinations);
      const p = hooks.getPlayerPos();
      viewport.mapCenter = { x: p.x, z: p.z };
      viewport.mapZoom = Math.max(viewport.mapZoom, 5.5);
      clampMapCenter(viewport, viewportDeps.destinations);
      updateMapCursorReadout(viewport, viewportDeps);
      hooks.drawCityMap();
    });
  }
  if (refs.btnMapReset) {
    refs.btnMapReset.addEventListener("click", () => {
      const b = ensureCityBounds(viewport, viewportDeps.destinations);
      viewport.mapZoom = 1.0;
      viewport.mapCenter = { x: b.centerX, z: b.centerZ };
      updateMapCursorReadout(viewport, viewportDeps);
      hooks.drawCityMap();
    });
  }
  if (refs.btnMapWpTravel) {
    refs.btnMapWpTravel.addEventListener("click", () => {
      const wp = hooks.getWaypoint();
      if (!wp || !hooks.onFastTravel) return;
      const target = wp.dest || { name: wp.name, x: wp.x, z: wp.z, snapToRoad: true };
      hooks.closeMap();
      hooks.onFastTravel(target);
    });
  }
  if (refs.btnMapWpClear) {
    refs.btnMapWpClear.addEventListener("click", () => {
      hooks.clearWaypoint();
      hooks.drawCityMap();
      hooks.showToast("Ruta GPS cancelada");
    });
  }
}
