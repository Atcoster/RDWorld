import { ROAD_STYLE } from "../world/index.ts";
import { getCoastWorldPoints } from "./hudFormatting.ts";
import type { HudDestination, HudWaypoint, HudWorldPoint } from "./hudTypes.ts";
import {
  drawCityLandmarksLayer,
  drawCityTrafficLayer,
  drawCityWaypointAndPlayer,
} from "./fullMapOverlays.ts";
import { getCityMapTransform, type FullMapViewportState } from "./fullMapMath.ts";
import {
  drawBuildingsLayer,
  drawCoastStroke,
  drawLanduseLayer,
  drawRioOzamaLayer,
  drawRoadsLayer,
} from "./mapLayers.ts";
import { drawCityMapSatelliteLayer, drawSatelliteOfflineBadge } from "./mapSatelliteLayer.ts";

export interface CityMapDrawParams {
  cityCanvas: HTMLCanvasElement | null;
  cityCtx: CanvasRenderingContext2D | null;
  world: any;
  player: any;
  vehicles: any;
  traffic: any;
  coastline: any[];
  rioOzama: any[];
  latLonToWorld: ((lat: number, lon: number) => HudWorldPoint) | null;
  destinations: HudDestination[];
  filteredDestinations: HudDestination[];
  waypoint: HudWaypoint | null;
  viewport: FullMapViewportState;
}

let lastSatParams: CityMapDrawParams | null = null;
let satRafId = 0;

function scheduleSatRedraw(): void {
  if (satRafId || !lastSatParams) return;
  satRafId = requestAnimationFrame(() => {
    satRafId = 0;
    const p = lastSatParams;
    if (!p?.cityCanvas) return;
    const modal = p.cityCanvas.closest("#map-modal");
    if (modal && modal.classList.contains("hidden")) return;
    drawCityMapCanvas(p);
  });
}

export function drawCityMapCanvas(params: CityMapDrawParams): void {
  const { cityCanvas, cityCtx, viewport } = params;
  if (!cityCanvas || !cityCtx || !cityCanvas.parentElement) return;
  const rect = cityCanvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(260, Math.round(rect.width));
  const H = Math.max(220, Math.round(rect.height));
  if (cityCanvas.width !== Math.round(W * dpr) || cityCanvas.height !== Math.round(H * dpr)) {
    cityCanvas.width = Math.round(W * dpr);
    cityCanvas.height = Math.round(H * dpr);
  }

  const ctx = cityCtx;
  ctx.save();
  ctx.scale(dpr, dpr);

  const tf = getCityMapTransform(viewport, params.destinations, W, H);
  const { scale, toX, toY } = tf;
  const topLeft = tf.fromScreen(-60, -60);
  const botRight = tf.fromScreen(W + 60, H + 60);
  const bounds = { minX: topLeft.x, maxX: botRight.x, minZ: topLeft.z, maxZ: botRight.z };

  ctx.fillStyle = "#11171c";
  ctx.fillRect(0, 0, W, H);

  const isSat = (viewport.mapLayer ?? "vector") === "satellite";
  let satDrawn = 0;
  let satOffline = false;
  if (isSat) {
    lastSatParams = params;
    const res = drawCityMapSatelliteLayer(ctx, tf, W, H, scheduleSatRedraw);
    satDrawn = res.drawn;
    satOffline = res.offline;
  }

  const drawVectorBase = !isSat || satDrawn === 0;
  if (drawVectorBase) {
    const gridStep = viewport.mapZoom >= 6 ? 250 : viewport.mapZoom >= 2.5 ? 500 : 2000;
    ctx.strokeStyle = "rgba(216, 205, 184, 0.055)";
    ctx.lineWidth = 1;
    for (let x = Math.floor(bounds.minX / gridStep) * gridStep; x <= bounds.maxX; x += gridStep) {
      const sx = toX(x);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();
    }
    for (let z = Math.floor(bounds.minZ / gridStep) * gridStep; z <= bounds.maxZ; z += gridStep) {
      const sy = toY(z);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke();
    }
  }

  const coastPts = getCoastWorldPoints(params.coastline, params.latLonToWorld);
  if (coastPts.length >= 2) {
    if (drawVectorBase) {
      ctx.fillStyle = "#0d2533";
      ctx.beginPath();
      ctx.moveTo(Math.min(0, toX(coastPts[0].x) - 2000), H + 200);
      ctx.lineTo(Math.min(0, toX(coastPts[0].x) - 2000), toY(coastPts[0].z));
      for (const pt of coastPts) ctx.lineTo(toX(pt.x), toY(pt.z));
      const lastPt = coastPts[coastPts.length - 1];
      ctx.lineTo(Math.max(W, toX(lastPt.x) + 2000), toY(lastPt.z));
      ctx.lineTo(Math.max(W, toX(lastPt.x) + 2000), H + 200);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(130, 195, 205, 0.45)";
      ctx.font = "600 11px var(--font-sans), sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("MAR CARIBE", toX(0), Math.min(H - 22, toY(1650)));
    }
    drawCoastStroke(ctx, coastPts, toX, toY, isSat && satDrawn > 0 ? "rgba(60, 174, 163, 0.72)" : "rgba(60, 174, 163, 0.55)", 1.8);
  }
  if (drawVectorBase) drawRioOzamaLayer(ctx, params.rioOzama, toX, toY, "rgba(36, 118, 145, 0.68)", Math.max(4, 185 * scale));

  const filteredSet = new Set(params.filteredDestinations);
  viewport.cityPins = [];
  const polyAlpha = isSat && satDrawn > 0 ? 0.025 : viewport.mapZoom >= 4.0 ? 0.05 : 0.11;
  for (const d of params.destinations) {
    if (d.kind !== "neighborhood") continue;
    const sx = toX(d.x), sy = toY(d.z), active = filteredSet.has(d), poly = d.raw && d.raw.worldPolygon;
    ctx.fillStyle = active ? `rgba(60, 174, 163, ${polyAlpha})` : "rgba(60, 174, 163, 0.02)";
    ctx.strokeStyle = active ? "rgba(60, 174, 163, 0.44)" : "rgba(60, 174, 163, 0.14)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    if (Array.isArray(poly) && poly.length >= 3) {
      ctx.moveTo(toX(poly[0][0]), toY(poly[0][1]));
      for (let i = 1; i < poly.length; i++) ctx.lineTo(toX(poly[i][0]), toY(poly[i][1]));
      ctx.closePath();
    } else {
      ctx.arc(sx, sy, Math.max(12, (d.raw.radius || 650) * scale * 0.65), 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    viewport.cityPins.push({ x: sx, y: sy, r: 10, dest: d, priority: 1 });
  }

  if (params.world && params.world.tiles) {
    if (drawVectorBase) {
      if (viewport.mapZoom >= 1.4) drawLanduseLayer(ctx, params.world, toX, toY, bounds, "90");
      if (viewport.mapZoom >= 3.5) drawBuildingsLayer(ctx, params.world, toX, toY, bounds, "rgba(216, 205, 184, 0.22)", false);
    }
    const maxCls = viewport.mapZoom < 2.2 ? 3 : ROAD_STYLE.length - 1;
    ctx.save();
    if (isSat && satDrawn > 0) ctx.globalAlpha = 0.48;
    drawRoadsLayer(ctx, params.world, toX, toY, bounds, scale, {
      maxCls, casing: false, widthFactor: isSat && satDrawn > 0 ? 0.6 : 0.85, minWidth: viewport.mapZoom < 2.2 ? 1.1 : 1.3,
    });
    ctx.restore();
  }

  ctx.textAlign = "center";
  for (const d of params.destinations) {
    if (d.kind !== "neighborhood") continue;
    const sx = toX(d.x), sy = toY(d.z);
    if (sx < -80 || sx > W + 80 || sy < -30 || sy > H + 30) continue;
    ctx.font = viewport.mapZoom >= 2.2 ? "600 12px sans-serif" : "500 11px sans-serif";
    if (isSat && satDrawn > 0) {
      ctx.strokeStyle = "rgba(8, 12, 16, 0.88)";
      ctx.lineWidth = 3;
      ctx.strokeText(d.name, sx, sy + 3);
      ctx.fillStyle = filteredSet.has(d) ? "#f8fafc" : "rgba(203, 213, 225, 0.72)";
    } else {
      ctx.fillStyle = filteredSet.has(d) ? "rgba(216, 205, 184, 0.82)" : "rgba(191, 184, 168, 0.35)";
    }
    ctx.fillText(d.name, sx, sy + 3);
  }

  drawCityTrafficLayer(ctx, params.traffic, viewport.mapZoom, W, H, toX, toY);
  drawCityLandmarksLayer(ctx, params.destinations, filteredSet, viewport.hoveredPin ? viewport.hoveredPin.dest : null, viewport.mapZoom, W, H, toX, toY, viewport.cityPins);
  drawCityWaypointAndPlayer(ctx, params.player, params.vehicles, params.waypoint, toX, toY);
  if (isSat && satOffline) drawSatelliteOfflineBadge(ctx, W);
  ctx.restore();
}
