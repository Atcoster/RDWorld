import type { HudDomRefs } from "./hudDomRefs.ts";
import { ensureCityBounds, type FullMapViewportState } from "./fullMapMath.ts";
import { updateMapCursorReadout, type FullMapViewportDeps } from "./fullMapViewport.ts";
import { updateInteractPrompt } from "./hudLocation.ts";
import type { HudDestination, HudModeState, HudWaypoint } from "./hudTypes.ts";
import { syncWaypointDisplays } from "./minimapInteraction.ts";
import { syncEnvironmentControlsUI, updateStudioTelemetry, type StudioHooks } from "./studioDrawer.ts";

export interface ModalLifecycleState {
  mapOpen: boolean;
  studioOpen: boolean;
  lastFocusEl: HTMLElement | null;
  mapListLoading: boolean;
  mapListError: string | null;
}

export function openCityMapModal(
  state: ModalLifecycleState,
  refs: HudDomRefs,
  modeState: HudModeState,
  viewport: FullMapViewportState,
  viewportDeps: FullMapViewportDeps,
  hooks: {
    vehicles: any;
    player: any;
    waypoint: HudWaypoint | null;
    destinations: HudDestination[];
    rebuildCatalog: () => void;
    closeStudio: () => void;
    renderList: () => void;
    drawCityMap: () => void;
  }
): void {
  if (state.studioOpen) hooks.closeStudio();
  if (typeof document !== "undefined" && document.activeElement && document.activeElement !== document.body) {
    state.lastFocusEl = document.activeElement as HTMLElement;
  }
  state.mapOpen = true;
  updateInteractPrompt(refs, modeState, { vehicles: hooks.vehicles, mapOpen: true, studioOpen: false });
  refs.mapModal?.classList.remove("hidden");
  refs.btnMap?.setAttribute("aria-expanded", "true");
  const b = ensureCityBounds(viewport, hooks.destinations);
  if (!viewport.mapInitialized) {
    viewport.mapZoom = 1.0;
    viewport.mapCenter = { x: b.centerX, z: b.centerZ };
    viewport.mapInitialized = true;
  }
  syncWaypointDisplays(refs, hooks.waypoint, hooks.player.pos);
  updateMapCursorReadout(viewport, viewportDeps);
  if (!hooks.destinations.length) {
    state.mapListLoading = true;
    hooks.renderList();
    try {
      hooks.rebuildCatalog();
      state.mapListError = null;
    } catch (err: any) {
      state.mapListError = err?.message || "No se pudo cargar el catálogo de destinos.";
    }
    state.mapListLoading = false;
  }
  hooks.renderList();
  requestAnimationFrame(() => {
    hooks.drawCityMap();
    refs.mapSearch?.focus();
  });
}

export function closeCityMapModal(state: ModalLifecycleState, refs: HudDomRefs): void {
  if (!state.mapOpen) return;
  state.mapOpen = false;
  refs.mapModal?.classList.add("hidden");
  refs.btnMap?.setAttribute("aria-expanded", "false");
  const target = state.lastFocusEl && document.contains(state.lastFocusEl) ? state.lastFocusEl : refs.btnMap;
  state.lastFocusEl = null;
  target?.focus?.();
}

export function openStudioDrawerModal(
  state: ModalLifecycleState,
  refs: HudDomRefs,
  modeState: HudModeState,
  studioHooks: StudioHooks,
  vehicles: any,
  fps: number,
  closeMap: () => void
): void {
  if (state.mapOpen) closeMap();
  if (typeof document !== "undefined" && document.activeElement && document.activeElement !== document.body) {
    state.lastFocusEl = document.activeElement as HTMLElement;
  }
  state.studioOpen = true;
  updateInteractPrompt(refs, modeState, { vehicles, mapOpen: false, studioOpen: true });
  refs.studioDrawer?.classList.remove("hidden");
  refs.btnStudio?.setAttribute("aria-expanded", "true");
  syncEnvironmentControlsUI(refs, studioHooks.env);
  updateStudioTelemetry(refs, studioHooks, fps);
  requestAnimationFrame(() => refs.btnCloseStudio?.focus());
}

export function closeStudioDrawerModal(state: ModalLifecycleState, refs: HudDomRefs): void {
  if (!state.studioOpen) return;
  state.studioOpen = false;
  refs.studioDrawer?.classList.add("hidden");
  refs.btnStudio?.setAttribute("aria-expanded", "false");
  const target = state.lastFocusEl && document.contains(state.lastFocusEl) ? state.lastFocusEl : refs.btnStudio;
  state.lastFocusEl = null;
  target?.focus?.();
}
