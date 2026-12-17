import { drawWarmWindowLit, hexStr, setGray, shadeHex } from "./canvasHelpers.ts";
import type { ColonialPalette, RngFn } from "./types.ts";

export function drawColonialWindow(
  a: CanvasRenderingContext2D,
  h: CanvasRenderingContext2D,
  r: CanvasRenderingContext2D,
  e: CanvasRenderingContext2D,
  cx: number,
  P: ColonialPalette,
  rng: RngFn,
  m?: CanvasRenderingContext2D
): void {
  const winW = 128;
  const winTop = 92;
  const winBot = 420;
  const archR = winW / 2;
  const rectTop = winTop + archR;
  const wx = cx - winW / 2;

  a.fillStyle = hexStr(P.trim);
  a.beginPath();
  a.arc(cx, rectTop, archR + 14, Math.PI, 0);
  a.lineTo(wx + winW + 14, winBot + 10);
  a.lineTo(wx - 14, winBot + 10);
  a.closePath();
  a.fill();

  setGray(h, 0.82);
  h.beginPath();
  h.arc(cx, rectTop, archR + 14, Math.PI, 0);
  h.lineTo(wx + winW + 14, winBot + 10);
  h.lineTo(wx - 14, winBot + 10);
  h.closePath();
  h.fill();

  a.fillStyle = shadeHex(P.trim, 0.94);
  a.fillRect(cx - 12, winTop - 20, 24, 24);
  setGray(h, 0.94);
  h.fillRect(cx - 12, winTop - 20, 24, 24);

  a.save();
  a.beginPath();
  a.arc(cx, rectTop, archR, Math.PI, 0);
  a.lineTo(wx + winW, winBot);
  a.lineTo(wx, winBot);
  a.closePath();
  a.clip();

  const gGlass = a.createLinearGradient(0, winTop, 0, winBot);
  gGlass.addColorStop(0, shadeHex(P.glass, 1.35));
  gGlass.addColorStop(0.35, shadeHex(P.glass, 0.85));
  gGlass.addColorStop(1, shadeHex(P.glass, 0.42));
  a.fillStyle = gGlass;
  a.fillRect(wx, winTop, winW, winBot - winTop);
  a.fillStyle = "rgba(8,14,18,0.36)";
  a.fillRect(wx, winTop, winW, 18);

  a.strokeStyle = hexStr(P.trim);
  a.lineWidth = 4;
  for (let ang = 0.25; ang < Math.PI; ang += Math.PI / 5) {
    a.beginPath();
    a.moveTo(cx, rectTop);
    a.lineTo(cx + Math.cos(ang) * archR, rectTop - Math.sin(ang) * archR);
    a.stroke();
  }
  a.beginPath();
  a.moveTo(wx, rectTop);
  a.lineTo(wx + winW, rectTop);
  a.stroke();

  const halfOpen = rng() < 0.48;
  const leafW = halfOpen ? winW * 0.28 : winW * 0.48;
  const shutterCol = hexStr(P.shutter);
  const shutterDark = shadeHex(P.shutter, 0.56);
  const shutterHi = shadeHex(P.shutter, 1.18);

  // Recessed wooden persiana shutter leaves with stile frames & angled louvres
  for (const side of [0, 1]) {
    const lx = side === 0 ? wx + 2 : wx + winW - leafW - 2;
    a.fillStyle = shutterDark;
    a.fillRect(lx, rectTop + 3, leafW, winBot - rectTop - 5);
    a.fillStyle = shutterCol;
    a.fillRect(lx + 2, rectTop + 5, leafW - 4, winBot - rectTop - 9);
    for (let sy = rectTop + 14; sy < winBot - 16; sy += 9) {
      a.fillStyle = shutterDark;
      a.fillRect(lx + 5, sy, leafW - 10, 4);
      a.fillStyle = shutterHi;
      a.fillRect(lx + 5, sy + 4, leafW - 10, 2);
      a.fillStyle = "rgba(255,250,235,0.14)";
      a.fillRect(lx + 6, sy + 4, leafW - 12, 1);
    }
    a.fillStyle = "#b89a56";
    a.fillRect(side === 0 ? lx + leafW - 5 : lx + 2, (rectTop + winBot) * 0.5, 3, 12);
  }

  if (halfOpen) {
    const gx = wx + leafW + 4;
    const gw = winW - leafW * 2 - 8;
    a.fillStyle = "rgba(180,215,235,0.20)";
    a.beginPath();
    a.moveTo(gx, winBot - 40);
    a.lineTo(gx + gw, rectTop + 30);
    a.lineTo(gx + gw, rectTop + 65);
    a.lineTo(gx, winBot - 5);
    a.closePath();
    a.fill();
  }

  a.restore();

  setGray(h, 0.16);
  h.beginPath();
  h.arc(cx, rectTop, archR, Math.PI, 0);
  h.lineTo(wx + winW, winBot);
  h.lineTo(wx, winBot);
  h.closePath();
  h.fill();

  for (let sy = rectTop + 14; sy < winBot - 16; sy += 9) {
    setGray(h, 0.44);
    h.fillRect(wx + 6, sy + 3, winW - 12, 3);
  }

  setGray(r, 0.05);
  r.beginPath();
  r.arc(cx, rectTop, archR, Math.PI, 0);
  r.lineTo(wx + winW, winBot);
  r.lineTo(wx, winBot);
  r.closePath();
  r.fill();
  if (m) {
    setGray(m, 0.24);
    m.beginPath();
    m.arc(cx, rectTop, archR, Math.PI, 0);
    m.lineTo(wx + winW, winBot);
    m.lineTo(wx, winBot);
    m.closePath();
    m.fill();
    setGray(m, 0.02);
    m.fillRect(wx, rectTop + 2, winW, winBot - rectTop - 4);
  }
  setGray(r, 0.56);
  r.fillRect(wx, rectTop, winW, winBot - rectTop);

  e.save();
  e.beginPath();
  e.arc(cx, rectTop, archR - 3, Math.PI, 0);
  e.lineTo(wx + winW - 3, winBot - 4);
  e.lineTo(wx + 3, winBot - 4);
  e.closePath();
  e.clip();
  drawWarmWindowLit(e, wx, winTop, winW, winBot - winTop, rng, 0.54);
  e.fillStyle = "rgba(0,0,0,0.58)";
  for (let sy = rectTop + 14; sy < winBot - 16; sy += 9) {
    e.fillRect(wx, sy, winW, 5);
  }
  e.restore();

  // Wrought-iron colonial balcony railing with pickets, toe-rail & scroll rings
  const railTop = winBot - 110;
  const railX = wx - 16;
  const railW = winW + 32;
  a.fillStyle = "rgba(0,0,0,0.26)";
  a.fillRect(railX + 4, railTop + 6, railW, 7);
  a.fillStyle = "#1b1f23";
  a.fillRect(railX, railTop, railW, 6);
  a.fillRect(railX, winBot - 12, railW, 6);
  setGray(h, 0.96);
  h.fillRect(railX, railTop, railW, 6);
  setGray(r, 0.24);
  r.fillRect(railX, railTop, railW, 6);
  if (m) {
    setGray(m, 0.84);
    m.fillRect(railX, railTop, railW, 6);
    m.fillRect(railX, winBot - 12, railW, 6);
  }

  for (let bx = railX + 8; bx <= railX + railW - 8; bx += 11) {
    a.fillStyle = "#1a1e22";
    a.fillRect(bx, railTop, 3.5, winBot - railTop - 6);
    setGray(h, 0.92);
    h.fillRect(bx, railTop, 3.5, winBot - railTop - 6);
    if (m) { setGray(m, 0.84); m.fillRect(bx, railTop, 3.5, winBot - railTop - 6); }
  }
  a.strokeStyle = "#1c2024";
  a.lineWidth = 2.6;
  for (let bx = railX + 20; bx < railX + railW - 16; bx += 22) {
    a.beginPath();
    a.arc(bx, railTop + 26, 8, 0, Math.PI * 2);
    a.stroke();
    a.beginPath();
    a.arc(bx, winBot - 32, 6, 0, Math.PI * 2);
    a.stroke();
  }

  a.fillStyle = hexStr(P.trim);
  a.fillRect(railX - 4, winBot, railW + 8, 16);
  a.fillStyle = "rgba(0,0,0,0.30)";
  a.fillRect(railX - 4, winBot + 16, railW + 8, 13);
  setGray(h, 0.95);
  h.fillRect(railX - 4, winBot, railW + 8, 16);
}
