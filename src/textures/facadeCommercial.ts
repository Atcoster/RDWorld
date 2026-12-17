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

export function buildCommercialFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.commercial[variant % STYLE_PALETTES.commercial.length];
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const mC = makeCanvas(S, S), m = getCtx(mC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = hexStr(P.wall);
  a.fillRect(0, 0, S, S);
  setGray(h, 0.66);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.70);
  r.fillRect(0, 0, S, S);
  setGray(m, 0.10);
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  fillNoiseSpeckle(a, S, S, 2200, rng, "rgba(0,0,0,0.04)", "rgba(255,255,255,0.04)", 2.0);

  a.fillStyle = hexStr(P.band);
  a.fillRect(0, 16, S, 76);
  setGray(h, 0.88);
  h.fillRect(0, 16, S, 76);
  setGray(r, 0.36);
  r.fillRect(0, 16, S, 76);
  setGray(m, 0.30);
  m.fillRect(0, 16, S, 76);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, 14, S, 5);
  a.fillRect(0, 90, S, 6);
  e.fillStyle = "rgba(255, 240, 200, 0.28)";
  e.fillRect(42, 42, S - 84, 24);

  const pilW = 36;
  const gY = 114;
  const gH = 318;
  for (const px of [0, S - pilW]) {
    a.fillStyle = hexStr(P.trim);
    a.fillRect(px, gY - 12, pilW, gH + 80);
    setGray(h, 0.84);
    h.fillRect(px, gY - 12, pilW, gH + 80);
  }

  const bayLeft = pilW + 6;
  const bayTotal = S - (pilW + 6) * 2;
  const bayW = bayTotal / 3;
  for (let i = 0; i < 3; i++) {
    const bx = bayLeft + i * bayW;
    const gg = a.createLinearGradient(0, gY, 0, gY + gH);
    gg.addColorStop(0, hexStr(P.glassTop));
    gg.addColorStop(0.55, hexStr(P.glassBot));
    gg.addColorStop(1, shadeHex(P.glassBot, 0.72));
    a.fillStyle = gg;
    a.fillRect(bx + 5, gY + 5, bayW - 10, gH - 10);
    a.fillStyle = "rgba(8,14,18,0.34)";
    a.fillRect(bx + 5, gY + 5, bayW - 10, 22);

    a.fillStyle = "rgba(225,245,255,0.18)";
    a.beginPath();
    a.moveTo(bx + 6, gY + gH - 40);
    a.lineTo(bx + bayW - 6, gY + 30);
    a.lineTo(bx + bayW - 6, gY + 90);
    a.lineTo(bx + 6, gY + gH);
    a.closePath();
    a.fill();

    setGray(h, 0.16);
    h.fillRect(bx + 5, gY + 5, bayW - 10, gH - 10);
    setGray(r, 0.05);
    r.fillRect(bx + 5, gY + 5, bayW - 10, gH - 10);
    setGray(m, 0.72);
    m.fillRect(bx + 5, gY + 5, bayW - 10, gH - 10);

    a.strokeStyle = "#363c42";
    a.lineWidth = 8;
    a.strokeRect(bx + 3, gY + 3, bayW - 6, gH - 6);
    setGray(h, 0.72);
    h.strokeStyle = "#cccccc";
    h.lineWidth = 8;
    h.strokeRect(bx + 3, gY + 3, bayW - 6, gH - 6);

    drawWarmWindowLit(e, bx + 6, gY + 6, bayW - 12, gH - 12, rng, 0.65);
  }

  a.fillStyle = shadeHex(P.wall, 0.72);
  a.fillRect(pilW, gY + gH, S - pilW * 2, S - (gY + gH));
  setGray(h, 0.76);
  h.fillRect(pilW, gY + gH, S - pilW * 2, S - (gY + gH));

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.3),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
