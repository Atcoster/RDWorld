import type { HudWaypoint } from "./hudTypes.ts";

export function drawMinimapScreenOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  playerYaw: number,
  heading: number,
  rotAngle: number,
  isDriving: boolean,
  mmRotate: boolean,
  waypoint: HudWaypoint | null,
  wpInside: boolean,
  wpWorldAngle: number | null
): void {
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);

  ctx.save();
  ctx.rotate(-playerYaw + rotAngle);
  const coneGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 74);
  coneGrad.addColorStop(0, "rgba(242, 237, 226, 0.20)");
  coneGrad.addColorStop(1, "rgba(242, 237, 226, 0.0)");
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 74, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.rotate(Math.PI - heading + rotAngle);
  ctx.fillStyle = isDriving ? "#e2b659" : "#f2ede2";
  ctx.strokeStyle = "#101417";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 9);
  ctx.lineTo(0, 4.5);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (waypoint && !wpInside && wpWorldAngle !== null) {
    const rEdge = W * 0.45;
    ctx.save();
    ctx.translate(Math.cos(wpWorldAngle) * rEdge, Math.sin(wpWorldAngle) * rEdge);
    ctx.rotate(wpWorldAngle);
    ctx.fillStyle = "#f2c46d";
    ctx.strokeStyle = "#101417";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  let nX = W * 0.5;
  let nY = 20;
  if (mmRotate) {
    const nAngle = -Math.PI * 0.5 + rotAngle;
    const rx = Math.cos(nAngle);
    const ry = Math.sin(nAngle);
    const padEdge = W * 0.5 - 18;
    const scaleSq = padEdge / Math.max(Math.abs(rx), Math.abs(ry), 1e-4);
    nX = W * 0.5 + rx * scaleSq;
    nY = H * 0.5 + ry * scaleSq;
  }

  ctx.fillStyle = "rgba(16, 20, 23, 0.90)";
  ctx.strokeStyle = "rgba(226, 182, 89, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(nX - 13, nY - 11, 26, 22, 5);
  else ctx.rect(nX - 13, nY - 11, 26, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e2b659";
  ctx.font = "700 13px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", nX, nY + 0.5);
}
