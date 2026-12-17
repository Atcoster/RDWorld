import { ROAD_STYLE } from "../world/index.ts";
import { fmtDist, getCoastWorldPoints, lerpAngle, niceScaleMeters, wrapAngle } from "./hudFormatting.ts";
import type { HudWaypoint, HudWorldPoint } from "./hudTypes.ts";
import {
  drawBuildingsLayer,
  drawCoastStroke,
  drawLanduseLayer,
  drawRioOzamaLayer,
  drawRoadsLayer,
} from "./mapLayers.ts";
import {
  drawMinimapLandmarksAndMove,
  drawMinimapTraffic,
  drawMinimapWaypointWorld,
} from "./minimapOverlays.ts";
import { drawMinimapScreenOverlay } from "./minimapScreenOverlay.ts";

export interface MinimapState {
  mmRotate: boolean;
  mmZoomMul: number;
  mmView: number;
  mmAngle: number;
  view: number;
  lastScaleText: string;
  lastScaleBarW: number;
  reducedMotion: boolean;
}

export interface MinimapDrawParams {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  mmScaleBar: HTMLElement | null;
  mmScaleText: HTMLElement | null;
  world: any;
  player: any;
  vehicles: any;
  traffic: any;
  landmarks: any[];
  coastline: any[];
  rioOzama: any[];
  latLonToWorld: ((lat: number, lon: number) => HudWorldPoint) | null;
  waypoint: HudWaypoint | null;
  state: MinimapState;
  dt: number;
}

export function drawMinimapCanvas(params: MinimapDrawParams): void {
  const { canvas, ctx, state } = params;
  if (!ctx || !canvas) return;
  const safeDt = Math.min(0.1, Math.max(0.008, params.dt || 0.033));
  const W = canvas.width;
  const H = canvas.height;
  const px = params.player.pos.x;
  const pz = params.player.pos.z;

  let heading = params.player.facing || 0;
  let isDriving = false;
  let speedKmh = 0;
  if (params.vehicles && typeof params.vehicles.isDriving === "function" && params.vehicles.isDriving()) {
    isDriving = true;
    const av = params.vehicles.getActiveVehicle ? params.vehicles.getActiveVehicle() : null;
    if (av) {
      if (typeof av.yaw === "number") heading = av.yaw;
      speedKmh = Math.abs(av.speedKmh || 0);
    }
  }

  const targetView = Math.max(130, Math.min(820, (250 + Math.min(230, speedKmh * 2.1)) * state.mmZoomMul));
  state.mmView = state.reducedMotion
    ? targetView
    : state.mmView + (targetView - state.mmView) * (1 - Math.exp(-5.5 * safeDt));
  state.view = state.mmView;

  const camFwdYaw = wrapAngle(params.player.yaw + Math.PI);
  const radarTargetYaw = !state.mmRotate ? Math.PI : (isDriving ? heading : camFwdYaw);
  const targetRot = wrapAngle(radarTargetYaw - Math.PI);
  state.mmAngle = state.reducedMotion
    ? targetRot
    : lerpAngle(state.mmAngle, targetRot, 1 - Math.exp(-12 * safeDt));
  const rotAngle = state.mmRotate ? state.mmAngle : 0;

  const s = W / state.view;
  const cssScale = (canvas.clientWidth || 230) / W;
  const half = state.view * 0.78 + 40;

  if (params.mmScaleText && params.mmScaleBar) {
    const niceM = niceScaleMeters(64 / s);
    const label = fmtDist(niceM);
    const barCssW = Math.max(18, Math.min(64, Math.round(niceM * s * cssScale)));
    if (label !== state.lastScaleText) {
      state.lastScaleText = label;
      params.mmScaleText.textContent = label;
    }
    if (Math.abs(barCssW - state.lastScaleBarW) >= 2) {
      state.lastScaleBarW = barCssW;
      params.mmScaleBar.style.transform = `scaleX(${(barCssW / 64).toFixed(3)})`;
    }
  }

  ctx.fillStyle = "#0e1418";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(216, 205, 184, 0.08)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, Math.min(W * 0.24, 60 * s), 0, Math.PI * 2);
  ctx.arc(W * 0.5, H * 0.5, Math.min(W * 0.43, 120 * s), 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.rotate(rotAngle);
  const X = (wx: number) => (wx - px) * s;
  const Y = (wz: number) => (wz - pz) * s;

  const coastPts = getCoastWorldPoints(params.coastline, params.latLonToWorld);
  if (coastPts.length >= 2) {
    ctx.fillStyle = "#0c2635";
    ctx.beginPath();
    ctx.moveTo(X(coastPts[0].x) - 3000, Y(coastPts[0].z) + 4000);
    ctx.lineTo(X(coastPts[0].x) - 3000, Y(coastPts[0].z));
    for (const pt of coastPts) ctx.lineTo(X(pt.x), Y(pt.z));
    const lastPt = coastPts[coastPts.length - 1];
    ctx.lineTo(X(lastPt.x) + 3000, Y(lastPt.z));
    ctx.lineTo(X(lastPt.x) + 3000, Y(lastPt.z) + 4000);
    ctx.closePath();
    ctx.fill();
    drawCoastStroke(ctx, coastPts, X, Y, "rgba(60, 174, 163, 0.55)", Math.max(2, 3.2 * (s / 1.4)));
  }

  drawRioOzamaLayer(ctx, params.rioOzama, X, Y, "rgba(36, 122, 152, 0.72)", Math.max(6, 180 * s));

  const bounds = { minX: px - half, maxX: px + half, minZ: pz - half, maxZ: pz + half };
  if (params.world && params.world.tiles) {
    drawLanduseLayer(ctx, params.world, X, Y, bounds, "b8");
    drawBuildingsLayer(ctx, params.world, X, Y, bounds, "rgba(216, 205, 184, 0.34)", true);
    drawRoadsLayer(ctx, params.world, X, Y, bounds, s, {
      maxCls: ROAD_STYLE.length - 1,
      casing: true,
      widthFactor: 0.95,
      minWidth: 2.2,
    });
  }

  drawMinimapTraffic(ctx, params.traffic, px, pz, half, X, Y);
  drawMinimapLandmarksAndMove(ctx, params.landmarks, params.latLonToWorld, params.player, px, pz, half, rotAngle, X, Y);
  const { wpWorldAngle, wpInside } = drawMinimapWaypointWorld(ctx, params.waypoint, W, rotAngle, X, Y);
  ctx.restore();

  drawMinimapScreenOverlay(
    ctx, W, H, params.player.yaw, heading, rotAngle, isDriving,
    state.mmRotate, params.waypoint, wpInside, wpWorldAngle
  );
}
