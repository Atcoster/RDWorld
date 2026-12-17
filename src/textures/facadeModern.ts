import {
  drawWarmWindowLit,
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

export function buildModernFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.modern[variant % STYLE_PALETTES.modern.length];
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const mC = makeCanvas(S, S), m = getCtx(mC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = hexStr(P.spandrel);
  a.fillRect(0, 0, S, S);
  setGray(h, 0.72);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.68);
  r.fillRect(0, 0, S, S);
  setGray(m, 0.05);
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  fillNoiseSpeckle(a, S, S, 2400, rng, "rgba(30,28,24,0.04)", "rgba(255,255,255,0.05)", 2.2);

  const spandrelTop = 64;
  const spandrelBot = 78;
  const gY = spandrelTop;
  const gH = S - spandrelTop - spandrelBot;

  a.fillStyle = "rgba(0,0,0,0.16)";
  a.fillRect(0, 0, S, 3);
  a.fillRect(0, spandrelTop - 4, S, 4);
  a.fillRect(0, S - spandrelBot, S, 4);
  for (const sx of [128, 256, 384]) {
    a.fillRect(sx, 0, 2, spandrelTop);
    a.fillRect(sx, S - spandrelBot, 2, spandrelBot);
    setGray(h, 0.48);
    h.fillRect(sx, 0, 2, spandrelTop);
    h.fillRect(sx, S - spandrelBot, 2, spandrelBot);
  }

  const panes = 4;
  const paneW = S / panes;
  for (let i = 0; i < panes; i++) {
    const px = i * paneW;
    const shift = 0.92 + rng() * 0.16;
    const gg = a.createLinearGradient(0, gY, 0, gY + gH);
    gg.addColorStop(0, shadeHex(P.glassTop, shift));
    gg.addColorStop(0.55, shadeHex(P.glassBot, shift * 1.15));
    gg.addColorStop(1, shadeHex(P.glassBot, shift * 0.78));
    a.fillStyle = gg;
    a.fillRect(px + 6, gY + 5, paneW - 12, gH - 10);

    const blindFrac = 0.16 + rng() * 0.32;
    a.fillStyle = "rgba(235,240,245,0.12)";
    a.fillRect(px + 8, gY + 6, paneW - 16, gH * blindFrac);
    // Subtle recessed office ceiling & floor slab shadow inside curtain wall
    a.fillStyle = "rgba(10,18,26,0.34)";
    a.fillRect(px + 6, gY + 5, paneW - 12, 22);
    a.fillStyle = "rgba(245,235,215,0.07)";
    a.fillRect(px + 10, gY + gH * 0.62, paneW - 20, gH * 0.32);

    a.fillStyle = "rgba(215,242,255,0.18)";
    a.beginPath();
    a.moveTo(px + 6, gY + gH * 0.72);
    a.lineTo(px + paneW - 6, gY + gH * 0.12);
    a.lineTo(px + paneW - 6, gY + gH * 0.34);
    a.lineTo(px + 6, gY + gH * 0.94);
    a.closePath();
    a.fill();

    setGray(h, 0.22);
    h.fillRect(px + 6, gY + 5, paneW - 12, gH - 10);
    setGray(r, 0.04);
    r.fillRect(px + 6, gY + 5, paneW - 12, gH - 10);
    setGray(m, 0.78);
    m.fillRect(px + 6, gY + 5, paneW - 12, gH - 10);

    a.fillStyle = hexStr(P.mullion);
    a.fillRect(px, gY, 6, gH);
    a.fillRect(px + paneW - 6, gY, 6, gH);
    a.fillRect(px, gY, paneW, 6);
    a.fillRect(px, gY + gH - 6, paneW, 6);
    a.fillRect(px, gY + gH * 0.68, paneW, 5);

    setGray(h, 0.88);
    h.fillRect(px, gY, 6, gH);
    h.fillRect(px + paneW - 6, gY, 6, gH);
    h.fillRect(px, gY, paneW, 6);
    h.fillRect(px, gY + gH - 6, paneW, 6);
    h.fillRect(px, gY + gH * 0.68, paneW, 5);

    setGray(r, 0.22);
    r.fillRect(px, gY, 6, gH);
    r.fillRect(px + paneW - 6, gY, 6, gH);
    setGray(m, 0.86);
    m.fillRect(px, gY, 6, gH);
    m.fillRect(px + paneW - 6, gY, 6, gH);

    drawWarmWindowLit(e, px + 6, gY + 6, paneW - 12, gH - 12, rng, 0.58);
  }

  const ao = a.createLinearGradient(0, gY, 0, gY + 34);
  ao.addColorStop(0, "rgba(0,0,0,0.40)");
  ao.addColorStop(1, "rgba(0,0,0,0)");
  a.fillStyle = ao;
  a.fillRect(0, gY, S, 34);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.4),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
