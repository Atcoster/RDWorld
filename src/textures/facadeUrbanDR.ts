import {
  drawSubtlePatches,
  drawWarmWindowLit,
  drawWeatheringStreaks,
  fillNoiseSpeckle,
  getCtx,
  heightCanvasToNormalCanvas,
  hexStr,
  makeCanvas,
  setGray,
  shadeHex,
} from "./canvasHelpers.ts";
import { STYLE_PALETTES } from "./stylePalettes.ts";
import type { FacadeMapSet, RngFn, UrbanDRPalette } from "./types.ts";

function drawDominicanGrilledWindow(
  a: CanvasRenderingContext2D,
  h: CanvasRenderingContext2D,
  r: CanvasRenderingContext2D,
  e: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  P: UrbanDRPalette,
  rng: RngFn,
  m: CanvasRenderingContext2D
): void {
  a.fillStyle = hexStr(P.trim);
  a.fillRect(wx - 12, wy - 20, ww + 24, 16);
  setGray(h, 0.94);
  h.fillRect(wx - 12, wy - 20, ww + 24, 16);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(wx - 6, wy - 4, ww + 12, wh + 10);
  setGray(h, 0.78);
  h.fillRect(wx - 6, wy - 4, ww + 12, wh + 10);

  const g = a.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, shadeHex(P.glass, 1.32));
  g.addColorStop(1, shadeHex(P.glass, 0.46));
  a.fillStyle = g;
  a.fillRect(wx, wy, ww, wh);
  setGray(h, 0.16);
  h.fillRect(wx, wy, ww, wh);
  setGray(r, 0.08);
  r.fillRect(wx, wy, ww, wh);
  setGray(m, 0.20);
  m.fillRect(wx, wy, ww, wh);

  for (let sy = wy + 12; sy < wy + wh - 6; sy += 13) {
    a.fillStyle = "rgba(220,232,238,0.20)";
    a.fillRect(wx + 3, sy, ww - 6, 3);
    a.fillStyle = "rgba(0,0,0,0.28)";
    a.fillRect(wx + 3, sy + 3, ww - 6, 2);
    setGray(h, 0.30);
    h.fillRect(wx + 3, sy, ww - 6, 3);
  }
  a.fillStyle = "#b8bec2";
  a.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);

  drawWarmWindowLit(e, wx, wy, ww, wh, rng, 0.50);

  a.fillStyle = hexStr(P.reja);
  a.strokeStyle = hexStr(P.reja);
  a.lineWidth = 3;
  a.strokeRect(wx - 2, wy - 2, ww + 4, wh + 4);
  for (let gx = wx + 22; gx < wx + ww - 10; gx += 24) {
    a.fillRect(gx, wy, 3, wh);
    setGray(h, 0.88);
    h.fillRect(gx, wy, 3, wh);
    setGray(m, 0.78);
    m.fillRect(gx, wy, 3, wh);
    setGray(r, 0.30);
    r.fillRect(gx, wy, 3, wh);
    e.fillStyle = "#000000";
    e.fillRect(gx, wy, 3, wh);
  }
  for (let gy = wy + wh * 0.33; gy < wy + wh - 20; gy += wh * 0.33) {
    a.fillRect(wx, gy, ww, 3);
    setGray(h, 0.88);
    h.fillRect(wx, gy, ww, 3);
    setGray(m, 0.82);
    m.fillRect(wx, gy, ww, 3);
  }
  a.lineWidth = 2.2;
  for (let rx = wx + 34; rx < wx + ww - 18; rx += 24) {
    a.beginPath();
    a.arc(rx, wy + wh * 0.17, 6.5, 0, Math.PI * 2);
    a.stroke();
  }

  a.fillStyle = hexStr(P.trim);
  a.fillRect(wx - 10, wy + wh + 4, ww + 20, 12);
  a.fillStyle = "rgba(0,0,0,0.34)";
  a.fillRect(wx - 10, wy + wh + 16, ww + 20, 14);
  setGray(h, 0.90);
  h.fillRect(wx - 10, wy + wh + 4, ww + 20, 12);
}

export function buildUrbanDRFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.urban_dr[variant % STYLE_PALETTES.urban_dr.length];
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const mC = makeCanvas(S, S), m = getCtx(mC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = hexStr(P.wall);
  a.fillRect(0, 0, S, S);
  setGray(h, 0.56);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.88);
  r.fillRect(0, 0, S, S);
  setGray(m, 0.02);
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  const blockH = 32;
  const blockW = 64;
  for (let row = 0; row < S / blockH; row++) {
    const y = row * blockH;
    a.fillStyle = "rgba(0,0,0,0.055)";
    a.fillRect(0, y, S, 2);
    setGray(h, 0.45);
    h.fillRect(0, y, S, 2);
    const off = (row % 2) * (blockW / 2);
    for (let x = off; x < S; x += blockW) {
      a.fillStyle = "rgba(0,0,0,0.045)";
      a.fillRect(x, y, 2, blockH);
      h.fillRect(x, y, 2, blockH);
    }
  }

  drawSubtlePatches(a, S, S, 20, rng, "rgba(35,30,24,0.09)", 20, 76);
  drawSubtlePatches(a, S, S, 12, rng, "rgba(255,252,240,0.07)", 18, 56);
  fillNoiseSpeckle(a, S, S, 4800, rng, "rgba(30,26,20,0.07)", "rgba(255,255,245,0.05)", 2.8);
  fillNoiseSpeckle(h, S, S, 3600, rng, "rgba(120,120,120,0.32)", "rgba(170,170,170,0.28)", 2.4);
  fillNoiseSpeckle(r, S, S, 2000, rng, "rgba(195,195,195,0.35)", "rgba(242,242,242,0.35)", 3.0);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, 0, S, 24);
  setGray(h, 0.84);
  h.fillRect(0, 0, S, 24);
  const topShadow = a.createLinearGradient(0, 24, 0, 56);
  topShadow.addColorStop(0, "rgba(15,15,15,0.28)");
  topShadow.addColorStop(1, "rgba(15,15,15,0)");
  a.fillStyle = topShadow;
  a.fillRect(0, 24, S, 32);

  a.fillStyle = shadeHex(P.wall, 0.78);
  a.fillRect(0, S - 74, S, 74);
  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, S - 78, S, 6);
  setGray(h, 0.68);
  h.fillRect(0, S - 78, S, 6);

  if (P.shop) {
    const sx = 34, sy = 116, sw = 196, sh = 370;
    a.fillStyle = hexStr(P.trim);
    a.fillRect(sx - 8, sy - 26, sw + 16, 26);
    setGray(h, 0.88);
    h.fillRect(sx - 8, sy - 26, sw + 16, 26);

    a.fillStyle = "#5c6770";
    a.fillRect(sx, sy, sw, sh);
    setGray(h, 0.36);
    h.fillRect(sx, sy, sw, sh);
    setGray(r, 0.38);
    r.fillRect(sx, sy, sw, sh);
    setGray(m, 0.72);
    m.fillRect(sx, sy, sw, sh);
    for (let y = sy; y < sy + sh; y += 12) {
      a.fillStyle = "rgba(255,255,255,0.14)";
      a.fillRect(sx, y, sw, 4);
      a.fillStyle = "rgba(0,0,0,0.26)";
      a.fillRect(sx, y + 8, sw, 4);
      setGray(h, 0.54);
      h.fillRect(sx, y, sw, 5);
    }
    drawWarmWindowLit(e, sx + 8, sy + sh - 80, sw - 16, 60, rng, 0.35);
    drawDominicanGrilledWindow(a, h, r, e, 286, 128, 184, 186, P, rng, m);
  } else {
    drawDominicanGrilledWindow(a, h, r, e, 48, 124, 176, 196, P, rng, m);
    drawDominicanGrilledWindow(a, h, r, e, 288, 124, 176, 196, P, rng, m);
  }

  drawWeatheringStreaks(a, S, S, 28, rng, "rgba(26,24,18,0.16)", 30, 125);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.9),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
