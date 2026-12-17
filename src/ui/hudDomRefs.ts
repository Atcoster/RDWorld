import type { FullMapControlRefs } from "./fullMapModal.ts";
import type { FullMapViewportState } from "./fullMapMath.ts";
import type { LocationPlateRefs } from "./hudLocation.ts";
import type { ModalLifecycleState } from "./hudModalActions.ts";
import type { SpeedoRefs } from "./hudSpeedo.ts";
import type { HudTickTimers } from "./hudTick.ts";
import type { HudModeState } from "./hudTypes.ts";
import type { MinimapState } from "./minimapCanvas.ts";
import type { MinimapControlRefs } from "./minimapInteraction.ts";
import type { StudioRefs } from "./studioDrawer.ts";

export interface HudDomRefs
  extends LocationPlateRefs,
    SpeedoRefs,
    MinimapControlRefs,
    FullMapControlRefs,
    StudioRefs {
  rootEl: HTMLElement | null;
  ctx: CanvasRenderingContext2D | null;
  mmScaleBar: HTMLElement | null;
  mmScaleText: HTMLElement | null;
  cityCtx: CanvasRenderingContext2D | null;
  mapCursorReadout: HTMLElement | null;
  elMinimapFps: HTMLElement | null;
  elToast: HTMLElement | null;
  elToastText: HTMLElement | null;
  btnStudio: HTMLButtonElement | null;
  btnSummon: HTMLButtonElement | null;
  btnLabels: HTMLButtonElement | null;
  btnSatellite: HTMLButtonElement | null;
  mapResultsCount: HTMLElement | null;
  mapList: HTMLElement | null;
  mapHoverTitle: HTMLElement | null;
  mapHoverMeta: HTMLElement | null;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export function queryHudDomRefs(): HudDomRefs {
  const mm = byId<HTMLCanvasElement>("minimap");
  const cityCanvas = byId<HTMLCanvasElement>("city-map-canvas");
  return {
    rootEl: byId("hud"),
    mm,
    ctx: mm ? mm.getContext("2d") : null,
    btnMmRotate: byId<HTMLButtonElement>("btn-mm-rotate"),
    btnMmZoomIn: byId<HTMLButtonElement>("btn-mm-zoom-in"),
    btnMmZoomOut: byId<HTMLButtonElement>("btn-mm-zoom-out"),
    btnMmExpand: byId<HTMLButtonElement>("btn-mm-expand"),
    mmWpChip: byId<HTMLButtonElement>("minimap-wp-chip"),
    mmWpDist: byId("minimap-wp-dist"),
    mmScaleBar: byId("minimap-scale-bar"),
    mmScaleText: byId("minimap-scale-text"),

    cityCanvas,
    cityCtx: cityCanvas ? cityCanvas.getContext("2d") : null,
    btnMapZoomIn: byId<HTMLButtonElement>("btn-map-zoom-in"),
    btnMapZoomOut: byId<HTMLButtonElement>("btn-map-zoom-out"),
    btnMapCenter: byId<HTMLButtonElement>("btn-map-center"),
    btnMapReset: byId<HTMLButtonElement>("btn-map-reset"),
    mapWaypointBar: byId("map-waypoint-bar"),
    mapWpTitle: byId("map-wp-title"),
    mapWpMeta: byId("map-wp-meta"),
    btnMapWpTravel: byId<HTMLButtonElement>("btn-map-wp-travel"),
    btnMapWpClear: byId<HTMLButtonElement>("btn-map-wp-clear"),
    mapCursorReadout: byId("map-cursor-readout"),

    elNeighborhood: byId("hud-neighborhood"),
    elStreet: byId("hud-street"),
    elCoords: byId("hud-coords"),
    elClock: byId("hud-clock"),
    elWeatherText: byId("hud-weather-text"),
    elEnvIcon: byId("hud-env-icon"),
    elModeBadge: byId("hud-mode-badge"),
    elHints: byId("hud-hints"),
    elMinimapFps: byId("minimap-fps"),

    elSpeedo: byId("hud-speedo"),
    elSpeedoVal: byId("speedo-val"),
    elSpeedoGear: byId("speedo-gear"),
    elSpeedoType: byId("speedo-type"),
    elSpeedoLights: byId("speedo-lights"),

    elToast: byId("hud-toast"),
    elToastText: byId("hud-toast-text"),
    elInteractPrompt: byId("hud-interact-prompt"),
    elInteractIcon: byId("hud-interact-icon"),
    elInteractText: byId("hud-interact-text"),

    btnMap: byId<HTMLButtonElement>("btn-map"),
    btnStudio: byId<HTMLButtonElement>("btn-studio"),
    btnSummon: byId<HTMLButtonElement>("btn-summon"),
    btnLabels: byId<HTMLButtonElement>("btn-labels"),
    btnSatellite: byId<HTMLButtonElement>("btn-satellite"),

    mapModal: byId("map-modal"),
    btnCloseMap: byId<HTMLButtonElement>("btn-close-map"),
    mapSearch: byId<HTMLInputElement>("map-search"),
    mapFilters: byId("map-filters"),
    mapResultsCount: byId("map-results-count"),
    mapList: byId("map-list"),
    mapHoverCard: byId("map-hover-card"),
    mapHoverTitle: byId("map-hover-title"),
    mapHoverMeta: byId("map-hover-meta"),

    studioDrawer: byId("studio-drawer"),
    btnCloseStudio: byId<HTMLButtonElement>("btn-close-studio"),
    timeSlider: byId<HTMLInputElement>("studio-time-slider"),
    timeReadout: byId("studio-time-readout"),
    weatherReadout: byId("studio-weather-readout"),
    toggleAutoCycle: byId<HTMLButtonElement>("toggle-autocycle"),
    trafficSlider: byId<HTMLInputElement>("studio-traffic-slider"),
    trafficVal: byId("studio-traffic-val"),
    pedsSlider: byId<HTMLInputElement>("studio-peds-slider"),
    pedsVal: byId("studio-peds-val"),
    toggleLabelsBtn: byId<HTMLButtonElement>("toggle-labels"),
    studioBtnSummon: byId<HTMLButtonElement>("studio-btn-summon"),
    studioBtnEnter: byId<HTMLButtonElement>("studio-btn-enter"),

    teleFps: byId("tele-fps"),
    teleTiles: byId("tele-tiles"),
    teleCars: byId("tele-cars"),
    telePeds: byId("tele-peds"),
    teleCalls: byId("tele-calls"),
    teleTris: byId("tele-tris"),
  };
}

export interface HudRuntimeState {
  modal: ModalLifecycleState;
  timers: HudTickTimers;
  modeState: HudModeState;
  mmState: MinimapState;
  mapViewport: FullMapViewportState;
}

export function createHudRuntimeState(): HudRuntimeState {
  const reducedMotion = Boolean(
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  return {
    modal: { mapOpen: false, studioOpen: false, lastFocusEl: null, mapListLoading: false, mapListError: null },
    timers: { fps: 60, acc: 0, frames: 0, tText: 0, tMap: 0, tCityMap: 0, tStreet: 0, tTele: 0, street: "", neighborhood: "Zona Colonial" },
    modeState: { lastMode: null, lastEnvIconKey: "", interactCache: { visible: false, key: "" } },
    mmState: { mmRotate: true, mmZoomMul: 1.0, mmView: 260, mmAngle: 0, view: 260, lastScaleText: "", lastScaleBarW: -1, reducedMotion },
    mapViewport: {
      mapZoom: 1.0, mapCenter: { x: 0, z: 0 }, mapInitialized: false, mapDragging: false, mapDragMoved: false,
      mapDownX: 0, mapDownY: 0, mapLastX: 0, mapLastY: 0, mapCursorWorld: null, cityBounds: null, hoveredPin: null, cityPins: [],
    },
  };
}
