import type { HudDomRefs } from "./hudDomRefs.ts";
import { updateInteractPrompt, updateLocationPlate } from "./hudLocation.ts";
import { updateSpeedometer } from "./hudSpeedo.ts";
import type { HudModeState, HudWaypoint } from "./hudTypes.ts";
import { syncWaypointDisplays } from "./minimapInteraction.ts";
import { syncEnvironmentControlsUI, updateStudioTelemetry, type StudioHooks } from "./studioDrawer.ts";

export interface HudTickTimers {
  fps: number;
  acc: number;
  frames: number;
  tText: number;
  tMap: number;
  tCityMap: number;
  tStreet: number;
  tTele: number;
  street: string;
  neighborhood: string;
}

export interface HudTickContext {
  refs: HudDomRefs;
  modeState: HudModeState;
  timers: HudTickTimers;
  world: any;
  player: any;
  env: any;
  vehicles: any;
  satelliteOn: boolean;
  flightOn: boolean;
  mapOpen: boolean;
  studioOpen: boolean;
  mapDragging: boolean;
  waypoint: HudWaypoint | null;
  getNeighborhoodAt: (x: number, z: number) => any;
  worldToLatLon: (x: number, z: number) => { lat: number; lon: number };
  clearWaypoint: () => void;
  showToast: (msg: string) => void;
  drawMinimap: (dt: number) => void;
  drawCityMap: () => void;
  studioHooks: StudioHooks;
}

export function tickHudFrame(ctx: HudTickContext, now: number, dt: number): void {
  const { timers, refs } = ctx;
  const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
  timers.acc += safeDt;
  timers.frames++;
  if (timers.acc >= 0.5) {
    timers.fps = Math.round(timers.frames / timers.acc);
    timers.acc = 0;
    timers.frames = 0;
    if (refs.elMinimapFps) refs.elMinimapFps.textContent = timers.fps + " FPS";
  }

  if (ctx.waypoint && Math.hypot(ctx.player.pos.x - ctx.waypoint.x, ctx.player.pos.z - ctx.waypoint.z) < 15) {
    const doneName = ctx.waypoint.name;
    ctx.clearWaypoint();
    ctx.showToast(`Llegaste a ${doneName}`);
  }

  if (now - timers.tStreet > 500) {
    timers.tStreet = now;
    const p = ctx.player.pos;
    timers.street = ctx.world.nearestStreetName(p.x, p.z, 90) || "";
    const nb = ctx.getNeighborhoodAt(p.x, p.z);
    timers.neighborhood = (nb && nb.name) || "Santo Domingo";
  }

  if (now - timers.tText > 140) {
    timers.tText = now;
    updateLocationPlate(refs, ctx.modeState, {
      neighborhood: timers.neighborhood,
      street: timers.street,
      ll: ctx.worldToLatLon(ctx.player.pos.x, ctx.player.pos.z),
      env: ctx.env,
      vehicles: ctx.vehicles,
      satelliteOn: ctx.satelliteOn,
      flightOn: ctx.flightOn,
    });
    updateSpeedometer(refs, ctx.vehicles);
    updateInteractPrompt(refs, ctx.modeState, {
      vehicles: ctx.vehicles,
      mapOpen: ctx.mapOpen,
      studioOpen: ctx.studioOpen,
      satelliteOn: ctx.satelliteOn,
      flightOn: ctx.flightOn,
    });
    if (ctx.waypoint) syncWaypointDisplays(refs, ctx.waypoint, ctx.player.pos);
  }

  if (now - timers.tMap > 33) {
    const mmDt = Math.min(0.1, (now - timers.tMap) / 1000 || 0.033);
    timers.tMap = now;
    ctx.drawMinimap(mmDt);
  }

  if (ctx.mapOpen && !ctx.mapDragging && now - timers.tCityMap > 240) {
    timers.tCityMap = now;
    ctx.drawCityMap();
  }

  if (ctx.studioOpen && now - timers.tTele > 300) {
    timers.tTele = now;
    updateStudioTelemetry(refs, ctx.studioHooks, timers.fps);
    syncEnvironmentControlsUI(refs, ctx.env);
  }
}
