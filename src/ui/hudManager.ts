import { buildDestinationCatalog, filterDestinations } from "./destinationCatalog.ts";
import { renderDestinationList } from "./fullMapList.ts";
import { bindFullMapEvents } from "./fullMapModal.ts";
import { drawCityMapCanvas } from "./fullMapCanvas.ts";
import type { FullMapViewportDeps } from "./fullMapViewport.ts";
import { createHudRuntimeState, queryHudDomRefs, type HudDomRefs, type HudRuntimeState } from "./hudDomRefs.ts";
import { bindHudFocusTrap } from "./hudFocusTrap.ts";
import { KY_DEFAULT } from "./hudFormatting.ts";
import { renderHudHints } from "./hudLocation.ts";
import { closeCityMapModal, closeStudioDrawerModal, openCityMapModal, openStudioDrawerModal } from "./hudModalActions.ts";
import { showHudToast } from "./hudSpeedo.ts";
import { tickHudFrame } from "./hudTick.ts";
import type { HudDestination, HudOptions, HudWaypoint, HudWaypointInput } from "./hudTypes.ts";
import { drawMinimapCanvas } from "./minimapCanvas.ts";
import { bindMinimapControls, syncWaypointDisplays } from "./minimapInteraction.ts";
import { bindStudioEvents, syncEnvironmentControlsUI, type StudioHooks } from "./studioDrawer.ts";

export class Hud {
  world: any; player: any; manifest: any; env: any; traffic: any;
  vehicles: any; pedestrians: any; nav: any; renderer: any; geoSD: any;
  landmarks: any[]; neighborhoods: any[]; coastline: any[]; rioOzama: any[];
  getNeighborhoodAt: (x: number, z: number) => any;
  latLonToWorld: ((lat: number, lon: number) => { x: number; z: number }) | null;
  worldToLatLon: (x: number, z: number) => { lat: number; lon: number };
  onFastTravel: ((dest: any) => void) | null;
  onSummonVehicle: ((type?: string) => void) | null;
  onToggleVehicle: (() => void) | null;
  onToggleLabels: (() => void) | null;
  onToggleSatellite: (() => void) | null;
  onWaypointChange: ((wp: HudWaypoint | null) => void) | null; onMapRightClick: ((t: { clientX: number; clientY: number; x: number; z: number }) => void) | null;

  selectedVehicleType = "taxi";
  _satelliteOn = false;
  _flightOn = false;
  mapCategory = "all";
  mapQuery = "";
  destinations: HudDestination[] = [];
  waypoint: HudWaypoint | null = null;
  view = 260;

  private _rt: HudRuntimeState;
  private _toastTimer: ReturnType<typeof setTimeout> | null = null;
  private _refs: HudDomRefs;

  constructor(opts: HudOptions) {
    this.world = opts.world; this.player = opts.player; this.manifest = opts.manifest || {};
    this.env = opts.env || null; this.traffic = opts.traffic || null; this.vehicles = opts.vehicles || null;
    this.pedestrians = opts.pedestrians || null; this.nav = opts.nav || null; this.renderer = opts.renderer || null;
    this.geoSD = opts.geoSantoDomingo || {};
    this.landmarks = Array.isArray(this.geoSD.LANDMARKS) ? this.geoSD.LANDMARKS : [];
    this.neighborhoods = Array.isArray(this.geoSD.NEIGHBORHOODS) ? this.geoSD.NEIGHBORHOODS : [];
    this.coastline = Array.isArray(this.geoSD.COASTLINE_POINTS) ? this.geoSD.COASTLINE_POINTS : [];
    this.rioOzama = Array.isArray(this.geoSD.RIO_OZAMA_POINTS) ? this.geoSD.RIO_OZAMA_POINTS : [];
    this.getNeighborhoodAt = this.geoSD.getNeighborhoodAt || (() => ({ name: "Santo Domingo", style: "urban_dr" }));
    this.latLonToWorld = this.geoSD.latLonToWorld || null;
    this.worldToLatLon = this.geoSD.worldToLatLon || ((x: number, z: number) => {
      const o = this.manifest.origin || { lat: 18.47, lon: -69.9 };
      return { lat: o.lat - z / KY_DEFAULT, lon: o.lon + x / (KY_DEFAULT * Math.cos((o.lat * Math.PI) / 180)) };
    });
    this.onFastTravel = opts.onFastTravel || null; this.onSummonVehicle = opts.onSummonVehicle || null;
    this.onToggleVehicle = opts.onToggleVehicle || null; this.onToggleLabels = opts.onToggleLabels || null;
    this.onToggleSatellite = opts.onToggleSatellite || null; this.onWaypointChange = opts.onWaypointChange || null; this.onMapRightClick = opts.onMapRightClick || null;
    this._rt = createHudRuntimeState();
    this._refs = queryHudDomRefs();
    this._buildDestinationCatalog();
    this._bindEvents();
    renderHudHints(this._refs.elHints, false, this._satelliteOn, this._rt.modeState);
    this.syncEnvironmentControls();
  }

  get mapOpen(): boolean { return this._rt.modal.mapOpen; }
  set mapOpen(v: boolean) { this._rt.modal.mapOpen = v; }
  get studioOpen(): boolean { return this._rt.modal.studioOpen; }
  set studioOpen(v: boolean) { this._rt.modal.studioOpen = v; }
  get _fps(): number { return this._rt.timers.fps; }
  get street(): string { return this._rt.timers.street; }
  get neighborhood(): string { return this._rt.timers.neighborhood; }
  get mmRotate(): boolean { return this._rt.mmState.mmRotate; }
  set mmRotate(v: boolean) { this._rt.mmState.mmRotate = v; }
  get mmZoomMul(): number { return this._rt.mmState.mmZoomMul; }
  set mmZoomMul(v: number) { this._rt.mmState.mmZoomMul = v; }

  private _buildDestinationCatalog(): void {
    this.destinations = buildDestinationCatalog(this.landmarks, this.neighborhoods, this.latLonToWorld, this.worldToLatLon);
  }

  private _viewportDeps(): FullMapViewportDeps {
    return {
      cityCanvas: this._refs.cityCanvas, mapCursorReadout: this._refs.mapCursorReadout,
      mapHoverCard: this._refs.mapHoverCard, mapHoverTitle: this._refs.mapHoverTitle,
      mapHoverMeta: this._refs.mapHoverMeta, world: this.world, getNeighborhoodAt: this.getNeighborhoodAt,
      destinations: this.destinations, setWaypoint: (wp) => this.setWaypoint(wp),
      showToast: (m) => this.showToast(m), drawCityMap: () => this._drawCityMap(),
    };
  }

  private _studioHooks(): StudioHooks {
    return {
      env: this.env, traffic: this.traffic, pedestrians: this.pedestrians, world: this.world, renderer: this.renderer,
      getSelectedVehicleType: () => this.selectedVehicleType, setSelectedVehicleType: (t) => { this.selectedVehicleType = t; },
      closeStudio: () => this.closeStudio(), onToggleLabels: this.onToggleLabels,
      onSummonVehicle: this.onSummonVehicle, onToggleVehicle: this.onToggleVehicle, showToast: (m) => this.showToast(m),
    };
  }

  private _bindEvents(): void {
    const r = this._refs;
    r.btnMap?.addEventListener("click", () => this.toggleMap());
    r.btnStudio?.addEventListener("click", () => this.toggleStudio());
    r.btnSummon?.addEventListener("click", () => this.onSummonVehicle?.(this.selectedVehicleType));
    r.btnLabels?.addEventListener("click", () => this.onToggleLabels?.());
    r.btnSatellite?.addEventListener("click", () => this.onToggleSatellite?.());
    r.elInteractPrompt?.addEventListener("click", () => this.onToggleVehicle?.());

    bindMinimapControls(r, {
      getZoomMul: () => this._rt.mmState.mmZoomMul, setMinimapZoom: (m) => this.setMinimapZoom(m),
      toggleRotate: () => (this._rt.mmState.mmRotate = !this._rt.mmState.mmRotate), openMap: () => this.openMap(),
      clearWaypoint: () => this.clearWaypoint(), redrawMinimap: () => this.drawMinimap(0.016), showToast: (m) => this.showToast(m),
    });
    bindFullMapEvents(r, {
      viewport: this._rt.mapViewport, viewportDeps: this._viewportDeps(), getPlayerPos: () => this.player.pos,
      getWaypoint: () => this.waypoint, clearWaypoint: () => this.clearWaypoint(),
      setQuery: (q) => { this.mapQuery = q; }, setCategory: (c) => { this.mapCategory = c; },
      onFastTravel: this.onFastTravel, onMapRightClick: this.onMapRightClick, closeMap: () => this.closeMap(),
      renderList: () => this._renderDestinationList(), drawCityMap: () => this._drawCityMap(), showToast: (m) => this.showToast(m),
    });
    bindStudioEvents(r, this._studioHooks());
    window.addEventListener("resize", () => { if (this.mapOpen) this._drawCityMap(); });
    bindHudFocusTrap({
      isMapOpen: () => this.mapOpen, isStudioOpen: () => this.studioOpen,
      getMapModal: () => r.mapModal, getStudioDrawer: () => r.studioDrawer,
      closeMap: () => this.closeMap(), closeStudio: () => this.closeStudio(),
    });
  }

  show(): void { this._refs.rootEl?.classList.remove("hidden"); }
  isModalOpen(): boolean { return this.mapOpen; }
  toggleMap(): void { if (this.mapOpen) this.closeMap(); else this.openMap(); }
  toggleStudio(): void { if (this.studioOpen) this.closeStudio(); else this.openStudio(); }
  openMap(): void {
    openCityMapModal(this._rt.modal, this._refs, this._rt.modeState, this._rt.mapViewport, this._viewportDeps(), {
      vehicles: this.vehicles, player: this.player, waypoint: this.waypoint, destinations: this.destinations,
      rebuildCatalog: () => this._buildDestinationCatalog(), closeStudio: () => this.closeStudio(),
      renderList: () => this._renderDestinationList(), drawCityMap: () => this._drawCityMap(),
    });
  }
  closeMap(): void { closeCityMapModal(this._rt.modal, this._refs); }
  openStudio(): void { openStudioDrawerModal(this._rt.modal, this._refs, this._rt.modeState, this._studioHooks(), this.vehicles, this._rt.timers.fps, () => this.closeMap()); }
  closeStudio(): void { closeStudioDrawerModal(this._rt.modal, this._refs); }
  setMinimapZoom(mul: number): void { this._rt.mmState.mmZoomMul = Math.max(0.55, Math.min(2.2, Number(mul) || 1.0)); this.drawMinimap(0.016); }

  setWaypoint(wp: HudWaypointInput): HudWaypoint | null {
    if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) return null;
    const ll = typeof wp.lat === "number" && typeof wp.lon === "number" ? { lat: wp.lat, lon: wp.lon } : this.worldToLatLon(wp.x, wp.z);
    const nb = this.getNeighborhoodAt(wp.x, wp.z);
    this.waypoint = { x: wp.x, z: wp.z, name: wp.name || nb?.name || "Destino marcado", sector: nb?.name || "Santo Domingo", lat: ll.lat, lon: ll.lon, dest: wp.dest || null };
    syncWaypointDisplays(this._refs, this.waypoint, this.player.pos);
    this.onWaypointChange?.(this.waypoint);
    this.drawMinimap(0.016);
    if (this.mapOpen) this._drawCityMap();
    return this.waypoint;
  }

  clearWaypoint(): void {
    this.waypoint = null; syncWaypointDisplays(this._refs, null, this.player.pos);
    this.onWaypointChange?.(null); this.drawMinimap(0.016); if (this.mapOpen) this._drawCityMap();
  }

  syncLabelsState(enabled: boolean): void {
    const val = enabled ? "true" : "false";
    this._refs.btnLabels?.setAttribute("aria-pressed", val);
    this._refs.toggleLabelsBtn?.setAttribute("aria-checked", val);
  }

  syncSatelliteState(enabled: boolean): void {
    this._satelliteOn = Boolean(enabled);
    this._refs.btnSatellite?.setAttribute("aria-pressed", this._satelliteOn ? "true" : "false");
    this.refreshLanguage();
  }

  syncFlightState(enabled: boolean): void {
    this._flightOn = Boolean(enabled);
    this.refreshLanguage();
  }

  refreshLanguage(): void {
    this._rt.modeState.lastMode = null;
    const driving = Boolean(this.vehicles && typeof this.vehicles.isDriving === "function" && this.vehicles.isDriving());
    renderHudHints(this._refs.elHints, driving, this._satelliteOn, this._rt.modeState, this._flightOn);
  }

  syncEnvironmentControls(): void { syncEnvironmentControlsUI(this._refs, this.env); }
  showToast(message: string, durationMs = 2800): void { this._toastTimer = showHudToast(this._refs.elToast, this._refs.elToastText, this._toastTimer, message, durationMs); }

  private _renderDestinationList(): void {
    renderDestinationList(
      { destinations: this.destinations, mapCategory: this.mapCategory, mapQuery: this.mapQuery, mapListLoading: this._rt.modal.mapListLoading, mapListError: this._rt.modal.mapListError, waypoint: this.waypoint },
      this._refs,
      { rebuildCatalog: () => this._buildDestinationCatalog(), closeMap: () => this.closeMap(), onFastTravel: this.onFastTravel, setHoveredDest: (d) => { this._rt.mapViewport.hoveredPin = d ? { dest: d } : null; this._drawCityMap(); }, drawCityMap: () => this._drawCityMap() }
    );
  }

  private _drawCityMap(): void {
    drawCityMapCanvas({
      cityCanvas: this._refs.cityCanvas, cityCtx: this._refs.cityCtx, world: this.world, player: this.player, vehicles: this.vehicles, traffic: this.traffic, coastline: this.coastline, rioOzama: this.rioOzama, latLonToWorld: this.latLonToWorld, destinations: this.destinations, filteredDestinations: filterDestinations(this.destinations, this.mapQuery, this.mapCategory), waypoint: this.waypoint, viewport: this._rt.mapViewport,
    });
  }

  drawMinimap(dt = 0.033): void {
    drawMinimapCanvas({
      canvas: this._refs.mm, ctx: this._refs.ctx, mmScaleBar: this._refs.mmScaleBar, mmScaleText: this._refs.mmScaleText, world: this.world, player: this.player, vehicles: this.vehicles, traffic: this.traffic, landmarks: this.landmarks, coastline: this.coastline, rioOzama: this.rioOzama, latLonToWorld: this.latLonToWorld, waypoint: this.waypoint, state: this._rt.mmState, dt,
    });
    this.view = this._rt.mmState.view;
  }

  tick(now: number, dt: number): void {
    tickHudFrame({
      refs: this._refs, modeState: this._rt.modeState, timers: this._rt.timers, world: this.world, player: this.player, env: this.env, vehicles: this.vehicles, satelliteOn: this._satelliteOn, flightOn: this._flightOn, mapOpen: this.mapOpen, studioOpen: this.studioOpen, mapDragging: this._rt.mapViewport.mapDragging, waypoint: this.waypoint, getNeighborhoodAt: this.getNeighborhoodAt, worldToLatLon: this.worldToLatLon, clearWaypoint: () => this.clearWaypoint(), showToast: (m) => this.showToast(m), drawMinimap: (d) => this.drawMinimap(d), drawCityMap: () => this._drawCityMap(), studioHooks: this._studioHooks(),
    }, now, dt);
  }
}
