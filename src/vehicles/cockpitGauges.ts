import type { ActiveVehicleState } from "./types.ts";

function drawDial(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  frac: number, accent: string, label: string, maxTick: number
): void {
  const startA = Math.PI * 0.76;
  const spanA = Math.PI * 1.48;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, startA + spanA);
  ctx.strokeStyle = "#1b2430";
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, startA + spanA * Math.max(0.02, Math.min(1, frac)));
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.stroke();

  for (let i = 0; i <= 8; i++) {
    const a = startA + (i / 8) * spanA;
    const x0 = cx + Math.cos(a) * (r - 11);
    const y0 = cy + Math.sin(a) * (r - 11);
    const x1 = cx + Math.cos(a) * (r - 4);
    const y1 = cy + Math.sin(a) * (r - 4);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = i >= 7 ? "#e06359" : "#94a3b8";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const needleA = startA + Math.max(0, Math.min(1, frac)) * spanA;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleA) * (r - 13), cy + Math.sin(needleA) * (r - 13));
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#e2e8f0";
  ctx.fill();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + 32);
  ctx.fillStyle = "#64748b";
  ctx.font = "600 11px monospace";
  ctx.fillText(String(maxTick), cx + r - 12, cy + 28);
}

export function drawSportCluster(ctx: CanvasRenderingContext2D, a: ActiveVehicleState): void {
  const w = 512;
  const h = 192;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0b111a");
  bg.addColorStop(1, "#06090f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#2b394a";
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  const kmh = Math.round(Math.abs(a.vForward) * 3.6);
  const rpmFrac = Math.max(0.08, Math.min(1, (a.rpm || 850) / 6800));
  const spdFrac = Math.max(0, Math.min(1, kmh / 200));

  drawDial(ctx, 102, 104, 62, rpmFrac, rpmFrac > 0.82 ? "#e06359" : "#3caea3", "RPM x1000", 7);
  drawDial(ctx, 410, 104, 62, spdFrac, "#e2b659", "KM/H", 200);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 52px monospace";
  ctx.textAlign = "center";
  ctx.fillText(String(kmh), 256, 86);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("KM/H", 256, 108);

  ctx.fillStyle = "#16202c";
  ctx.fillRect(202, 124, 108, 42);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(202, 124, 108, 42);

  ctx.fillStyle = "#e2b659";
  ctx.font = "bold 24px monospace";
  ctx.fillText(a.gear || "N", 228, 153);

  ctx.fillStyle = a.headlightsOn ? "#49b675" : "#64748b";
  ctx.font = "700 12px sans-serif";
  ctx.fillText(a.headlightsOn ? "LUCES" : "OFF", 278, 150);
}

export function drawInfotainmentScreen(ctx: CanvasRenderingContext2D, a: ActiveVehicleState): void {
  const w = 256;
  const h = 160;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0f1722");
  bg.addColorStop(1, "#090d14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#182232";
  ctx.fillRect(0, 0, w, 28);
  ctx.fillStyle = "#e2b659";
  ctx.font = "700 12px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SANTO DOMINGO NAV", 12, 19);

  const deg = Math.round((((a.yaw * 180) / Math.PI) % 360 + 360) % 360);
  const dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  const dirLabel = dirs[Math.round(deg / 45) % 8];
  ctx.fillStyle = "#cbd5e1";
  ctx.textAlign = "right";
  ctx.font = "700 12px monospace";
  ctx.fillText(`${dirLabel} ${deg}°`, w - 12, 19);

  ctx.fillStyle = "#13222d";
  ctx.fillRect(12, 40, w - 24, 62);
  ctx.strokeStyle = "#264356";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 40, w - 24, 62);

  ctx.fillStyle = "#3caea3";
  ctx.textAlign = "left";
  ctx.font = "700 12px sans-serif";
  ctx.fillText("96.5 FM · ZONA COLONIAL", 22, 62);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 13px sans-serif";
  ctx.fillText(a.spec?.label || "Vehículo RD", 22, 86);

  ctx.fillStyle = "#111824";
  ctx.fillRect(0, h - 36, w, 36);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 12px monospace";
  ctx.fillText("27°C  ·  A/C AUTO", 14, h - 14);
  ctx.fillStyle = a.headlightsOn ? "#49b675" : "#64748b";
  ctx.textAlign = "right";
  ctx.fillText(a.headlightsOn ? "FAROS ON" : "FAROS OFF", w - 14, h - 14);
}
