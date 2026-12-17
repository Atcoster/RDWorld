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
import type { FacadeMapSet, RngFn } from "./types.ts";

export function buildGazcueFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.gazcue[variant % STYLE_PALETTES.gazcue.length];
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const mC = makeCanvas(S, S), m = getCtx(mC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = hexStr(P.wall);
  a.fillRect(0, 0, S, S);
  setGray(h, 0.58);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.84);
  r.fillRect(0, 0, S, S);
  setGray(m, 0.02);
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  drawSubtlePatches(a, S, S, 14, rng, "rgba(50,45,35,0.05)", 24, 70);
  fillNoiseSpeckle(a, S, S, 3600, rng, "rgba(35,30,25,0.05)", "rgba(255,255,250,0.05)", 2.2);
  fillNoiseSpeckle(h, S, S, 2800, rng, "rgba(130,130,130,0.25)", "rgba(165,165,165,0.25)", 2.0);
  fillNoiseSpeckle(r, S, S, 1600, rng, "rgba(185,185,185,0.25)", "rgba(225,225,225,0.25)", 2.6);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, 0, S, 34);
  setGray(h, 0.94);
  h.fillRect(0, 0, S, 34);
  const browShadow = a.createLinearGradient(0, 34, 0, 82);
  browShadow.addColorStop(0, "rgba(15,18,22,0.34)");
  browShadow.addColorStop(1, "rgba(15,18,22,0)");
  a.fillStyle = browShadow;
  a.fillRect(0, 34, S, 48);

  a.fillStyle = hexStr(P.accent);
  a.fillRect(0, S - 36, S, 36);
  setGray(h, 0.66);
  h.fillRect(0, S - 36, S, 36);

  const winY = 122;
  const winH = 212;
  const wx = 34;
  const ww = 292;
  a.fillStyle = hexStr(P.trim);
  a.fillRect(wx - 12, winY - 12, ww + 24, winH + 24);
  setGray(h, 0.90);
  h.fillRect(wx - 12, winY - 12, ww + 24, winH + 24);
  a.fillStyle = "rgba(10,16,22,0.45)";
  a.fillRect(wx, winY, ww, 14);

  const gGlass = a.createLinearGradient(0, winY, 0, winY + winH);
  gGlass.addColorStop(0, shadeHex(P.glass, 1.40));
  gGlass.addColorStop(0.45, shadeHex(P.glass, 0.90));
  gGlass.addColorStop(1, shadeHex(P.glass, 0.45));
  a.fillStyle = gGlass;
  a.fillRect(wx, winY + 8, ww, winH - 8);
  setGray(h, 0.16);
  h.fillRect(wx, winY, ww, winH);
  setGray(r, 0.05);
  r.fillRect(wx, winY, ww, winH);
  setGray(m, 0.34);
  m.fillRect(wx, winY, ww, winH);

  a.fillStyle = hexStr(P.metal);
  for (let mx = wx + ww / 3; mx < wx + ww - 20; mx += ww / 3) {
    a.fillRect(mx - 4, winY, 8, winH);
    setGray(h, 0.45);
    h.fillRect(mx - 4, winY, 8, winH);
    setGray(r, 0.24);
    r.fillRect(mx - 4, winY, 8, winH);
    setGray(m, 0.78);
    m.fillRect(mx - 4, winY, 8, winH);
  }
  for (let sy = winY + 18; sy < winY + winH - 8; sy += 15) {
    a.fillStyle = "rgba(255,255,255,0.18)";
    a.fillRect(wx + 2, sy, ww - 4, 2.5);
    a.fillStyle = "rgba(0,0,0,0.32)";
    a.fillRect(wx + 2, sy + 2.5, ww - 4, 2.5);
    setGray(h, 0.34);
    h.fillRect(wx + 2, sy, ww - 4, 3);
  }

  a.fillStyle = "rgba(215,240,255,0.14)";
  a.beginPath();
  a.moveTo(wx + 12, winY + winH);
  a.lineTo(wx + 145, winY + 8);
  a.lineTo(wx + 195, winY + 8);
  a.lineTo(wx + 62, winY + winH);
  a.closePath();
  a.fill();

  drawWarmWindowLit(e, wx, winY, ww, winH, rng, 0.48);

  const cx = 362;
  const cw = 116;
  const cy = winY - 8;
  const ch = winH + 16;
  a.fillStyle = hexStr(P.trim);
  a.fillRect(cx - 6, cy - 6, cw + 12, ch + 12);
  setGray(h, 0.84);
  h.fillRect(cx - 6, cy - 6, cw + 12, ch + 12);

  const cellW = cw / 3;
  const cellH = ch / 6;
  for (let gy = 0; gy < 6; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const bx = cx + gx * cellW;
      const by = cy + gy * cellH;
      a.fillStyle = hexStr(P.trim);
      a.fillRect(bx + 1, by + 1, cellW - 2, cellH - 2);
      setGray(h, 0.80);
      h.fillRect(bx + 1, by + 1, cellW - 2, cellH - 2);
      a.fillStyle = "#1b2329";
      a.beginPath();
      a.moveTo(bx + cellW * 0.5, by + 6);
      a.lineTo(bx + cellW - 6, by + cellH * 0.5);
      a.lineTo(bx + cellW * 0.5, by + cellH - 6);
      a.lineTo(bx + 6, by + cellH * 0.5);
      a.closePath();
      a.fill();
      setGray(h, 0.14);
      h.beginPath();
      h.moveTo(bx + cellW * 0.5, by + 6);
      h.lineTo(bx + cellW - 6, by + cellH * 0.5);
      h.lineTo(bx + cellW * 0.5, by + cellH - 6);
      h.lineTo(bx + 6, by + cellH * 0.5);
      h.closePath();
      h.fill();
    }
  }
  if (rng() < 0.35) {
    e.fillStyle = "rgba(255, 204, 120, 0.45)";
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        const bx = cx + gx * cellW + 9;
        const by = cy + gy * cellH + 9;
        e.fillRect(bx, by, cellW - 18, cellH - 18);
      }
    }
  }

  a.fillStyle = "rgba(18,22,26,0.32)";
  a.fillRect(wx - 12, winY + winH + 12, ww + 24, 16);
  drawWeatheringStreaks(a, S, S, 16, rng, "rgba(40,36,28,0.11)", 24, 78);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.7),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
