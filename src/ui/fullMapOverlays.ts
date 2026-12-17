import type { CityPin, HudDestination, HudWaypoint } from "./hudTypes.ts";

export function drawCityTrafficLayer(
  ctx: CanvasRenderingContext2D,
  traffic: any,
  mapZoom: number,
  W: number,
  H: number,
  toX: (wx: number) => number,
  toY: (wz: number) => number
): void {
  if (mapZoom < 2.5 || !traffic || typeof traffic.getVehicles !== "function") return;
  const cars = traffic.getVehicles();
  const flashBlue = Math.floor(performance.now() / 280) % 2 === 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const sx = toX(c.x);
    const sy = toY(c.z);
    if (sx < 4 || sy < 4 || sx > W - 4 || sy > H - 4) continue;
    if (c.type === "police") {
      ctx.fillStyle = flashBlue ? "#3b82f6" : "#ef4444";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (!c.isParked || mapZoom >= 5.0) {
      ctx.fillStyle = c.isParked ? "rgba(180, 175, 165, 0.45)" : "#3caea3";
      ctx.beginPath();
      ctx.arc(sx, sy, c.isParked ? 2.0 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawCityLandmarksLayer(
  ctx: CanvasRenderingContext2D,
  destinations: HudDestination[],
  filteredSet: Set<HudDestination>,
  hoveredDest: HudDestination | null,
  mapZoom: number,
  W: number,
  H: number,
  toX: (wx: number) => number,
  toY: (wz: number) => number,
  cityPins: CityPin[]
): void {
  const placedLabels: Array<{ x: number; y: number }> = [];
  for (const d of destinations) {
    if (d.kind !== "landmark") continue;
    const sx = toX(d.x);
    const sy = toY(d.z);
    if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
    const isHovered = hoveredDest === d;
    const isMatched = filteredSet.has(d);
    const sz = isHovered ? 7.5 : 5.5;

    cityPins.push({ x: sx, y: sy, r: 13, dest: d, priority: 2 });

    ctx.save();
    ctx.translate(sx, sy);
    if (isHovered) {
      ctx.strokeStyle = "rgba(226, 182, 89, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = isMatched ? "#e2b659" : "rgba(226, 182, 89, 0.35)";
    ctx.strokeStyle = "#101417";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
    ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
    ctx.restore();

    const wantLabel = isHovered || (isMatched && mapZoom >= 3.2);
    if (!wantLabel) continue;
    const ly = sy - 14;
    let collides = false;
    if (!isHovered) {
      for (let li = 0; li < placedLabels.length; li++) {
        const p = placedLabels[li];
        if (Math.abs(sx - p.x) < 115 && Math.abs(ly - p.y) < 18) {
          collides = true;
          break;
        }
      }
    }
    if (!collides) {
      placedLabels.push({ x: sx, y: ly });
      ctx.save();
      ctx.font = isHovered ? "600 12px sans-serif" : "500 11px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(11, 17, 22, 0.92)";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeText(d.name, sx, ly);
      ctx.fillStyle = isHovered ? "#f2ede2" : "rgba(242, 237, 226, 0.90)";
      ctx.fillText(d.name, sx, ly);
      ctx.restore();
    }
  }
}

export function drawCityWaypointAndPlayer(
  ctx: CanvasRenderingContext2D,
  player: any,
  vehicles: any,
  waypoint: HudWaypoint | null,
  toX: (wx: number) => number,
  toY: (wz: number) => number
): void {
  const px = toX(player.pos.x);
  const py = toY(player.pos.z);
  if (waypoint) {
    const wx = toX(waypoint.x);
    const wy = toY(waypoint.z);
    ctx.save();
    ctx.strokeStyle = "rgba(242, 196, 109, 0.82)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "#e2b659";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, wy, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f2c46d";
    ctx.beginPath();
    ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let heading = player.facing || 0;
  let isDriving = false;
  if (vehicles && typeof vehicles.isDriving === "function" && vehicles.isDriving()) {
    isDriving = true;
    const av = vehicles.getActiveVehicle ? vehicles.getActiveVehicle() : null;
    if (av && typeof av.yaw === "number") heading = av.yaw;
  }

  ctx.save();
  ctx.translate(px, py);
  ctx.save();
  ctx.rotate(-player.yaw);
  ctx.fillStyle = "rgba(242, 237, 226, 0.14)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.42, -Math.PI * 0.5 + 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.rotate(Math.PI - heading);
  ctx.fillStyle = isDriving ? "#e2b659" : "#f2ede2";
  ctx.strokeStyle = "#101417";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 7);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "#e2b659";
  ctx.fillStyle = "#e2b659";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(29, 23);
  ctx.lineTo(29, 13);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(29, 11);
  ctx.lineTo(26, 16);
  ctx.lineTo(32, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
  ctx.font = "700 11px monospace";
  ctx.textAlign = "left";
  ctx.fillText("N", 13, 21);
  ctx.restore();
}
