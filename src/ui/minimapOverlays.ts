import { getWorldXY } from "./hudFormatting.ts";
import type { HudWaypoint, HudWorldPoint } from "./hudTypes.ts";

export function drawMinimapTraffic(
  ctx: CanvasRenderingContext2D,
  traffic: any,
  px: number,
  pz: number,
  half: number,
  toX: (wx: number) => number,
  toY: (wz: number) => number
): void {
  if (!traffic || typeof traffic.getVehicles !== "function") return;
  const cars = traffic.getVehicles();
  const flashBlue = Math.floor(performance.now() / 280) % 2 === 0;
  const cullR = half * 1.1;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (Math.abs(c.x - px) > cullR || Math.abs(c.z - pz) > cullR) continue;
    const sx = toX(c.x);
    const sy = toY(c.z);
    if (c.type === "police") {
      ctx.fillStyle = flashBlue ? "#3b82f6" : "#ef4444";
      ctx.strokeStyle = "#f2ede2";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (c.isParked) {
      ctx.fillStyle = "rgba(180, 175, 165, 0.42)";
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#3caea3";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawMinimapLandmarksAndMove(
  ctx: CanvasRenderingContext2D,
  landmarks: any[],
  latLonToWorld: ((lat: number, lon: number) => HudWorldPoint) | null,
  player: any,
  px: number,
  pz: number,
  half: number,
  rotAngle: number,
  toX: (wx: number) => number,
  toY: (wz: number) => number
): void {
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    const wp = getWorldXY(lm, latLonToWorld);
    if (Math.abs(wp.x - px) > half || Math.abs(wp.z - pz) > half) continue;
    ctx.save();
    ctx.translate(toX(wp.x), toY(wp.z));
    ctx.rotate(Math.PI / 4 - rotAngle);
    ctx.fillStyle = "#e2b659";
    ctx.strokeStyle = "#101417";
    ctx.lineWidth = 2;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
  }

  const moveT = player && typeof player.getMoveTarget === "function" ? player.getMoveTarget() : null;
  if (moveT) {
    ctx.strokeStyle = "#4fd1c5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toX(moveT.x), toY(moveT.z), 6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawMinimapWaypointWorld(
  ctx: CanvasRenderingContext2D,
  waypoint: HudWaypoint | null,
  W: number,
  rotAngle: number,
  toX: (wx: number) => number,
  toY: (wz: number) => number
): { wpWorldAngle: number | null; wpInside: boolean } {
  if (!waypoint) return { wpWorldAngle: null, wpInside: false };
  const wpx = toX(waypoint.x);
  const wpy = toY(waypoint.z);
  ctx.save();
  ctx.strokeStyle = "rgba(242, 196, 109, 0.85)";
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(wpx, wpy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const lim = W * 0.44;
  if (Math.abs(wpx) <= lim && Math.abs(wpy) <= lim) {
    ctx.save();
    ctx.fillStyle = "#f2c46d";
    ctx.strokeStyle = "#101417";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wpx, wpy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return { wpWorldAngle: null, wpInside: true };
  }
  return { wpWorldAngle: Math.atan2(wpy, wpx) + rotAngle, wpInside: false };
}
