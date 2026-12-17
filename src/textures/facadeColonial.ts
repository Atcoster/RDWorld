import {
  drawSubtlePatches,
  drawWeatheringStreaks,
  fillNoiseSpeckle,
  getCtx,
  heightCanvasToNormalCanvas,
  hexStr,
  makeCanvas,
  setGray,
  shadeHex,
} from "./canvasHelpers.ts";
import { drawColonialWindow } from "./facadeColonialWindows.ts";
import { STYLE_PALETTES } from "./stylePalettes.ts";
import type { FacadeMapSet, RngFn } from "./types.ts";

export function buildColonialFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.colonial[variant % STYLE_PALETTES.colonial.length];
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

  const rows = 8;
  const rowH = S / rows;
  for (let ry = 0; ry < rows; ry++) {
    const y = ry * rowH;
    a.fillStyle = "rgba(50,35,20,0.06)";
    a.fillRect(0, y, S, 2);
    h.fillStyle = "rgba(110,110,110,0.45)";
    h.fillRect(0, y, S, 2);
    const cols = 4;
    const off = (ry % 2) * (S / (cols * 2));
    for (let rx = 0; rx < cols; rx++) {
      const bx = (rx * (S / cols) + off) % S;
      a.fillStyle = rng() < 0.5 ? "rgba(255,250,235,0.035)" : "rgba(40,25,10,0.035)";
      a.fillRect(bx, y, S / cols - 2, rowH - 2);
      h.fillStyle = "rgba(115,115,115,0.35)";
      h.fillRect(bx, y, 2, rowH);
    }
  }

  drawSubtlePatches(a, S, S, 28, rng, "rgba(70,50,30,0.09)", 22, 74);
  drawSubtlePatches(a, S, S, 18, rng, "rgba(255,248,230,0.08)", 18, 58);
  // Exposed porous coral-limestone masonry patches peeking through weathered colonial stucco
  for (let cp = 0; cp < 4; cp++) {
    const px = 22 + rng() * (S - 90);
    const py = S - 150 + rng() * 90;
    const pw = 38 + rng() * 44;
    const ph = 22 + rng() * 28;
    a.fillStyle = shadeHex(P.accent, 0.92 + rng() * 0.14);
    a.fillRect(px, py, pw, ph);
    setGray(h, 0.44);
    h.fillRect(px, py, pw, ph);
    setGray(r, 0.94);
    r.fillRect(px, py, pw, ph);
    fillNoiseSpeckle(a, S, S, 180, rng, "rgba(42,32,20,0.16)", "rgba(240,228,205,0.12)", 2.2);
  }
  fillNoiseSpeckle(a, S, S, 6400, rng, "rgba(45,30,18,0.08)", "rgba(255,250,235,0.07)", 2.8);
  fillNoiseSpeckle(h, S, S, 5200, rng, "rgba(105,105,105,0.38)", "rgba(182,182,182,0.34)", 2.6);
  fillNoiseSpeckle(r, S, S, 2600, rng, "rgba(188,188,188,0.36)", "rgba(244,244,244,0.36)", 3.0);

  const baseGrad = a.createLinearGradient(0, S - 82, 0, S);
  baseGrad.addColorStop(0, "rgba(30,24,16,0)");
  baseGrad.addColorStop(1, "rgba(28,22,14,0.30)");
  a.fillStyle = baseGrad;
  a.fillRect(0, S - 82, S, 82);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, 0, S, 24);
  a.fillStyle = shadeHex(P.trim, 0.88);
  a.fillRect(0, 20, S, 5);
  setGray(h, 0.90);
  h.fillRect(0, 0, S, 20);
  setGray(h, 0.72);
  h.fillRect(0, 20, S, 8);
  for (let dx = 4; dx < S; dx += 20) {
    a.fillStyle = shadeHex(P.trim, 0.86);
    a.fillRect(dx, 22, 10, 10);
    setGray(h, 0.82);
    h.fillRect(dx, 22, 10, 10);
  }
  const corniceAo = a.createLinearGradient(0, 32, 0, 72);
  corniceAo.addColorStop(0, "rgba(18,12,6,0.42)");
  corniceAo.addColorStop(1, "rgba(18,12,6,0)");
  a.fillStyle = corniceAo;
  a.fillRect(0, 32, S, 40);

  a.fillStyle = hexStr(P.trim);
  a.fillRect(0, S - 18, S, 18);
  setGray(h, 0.78);
  h.fillRect(0, S - 18, S, 18);

  for (const cx of [132, 380]) {
    drawColonialWindow(a, h, r, e, cx, P, rng, m);
  }

  drawWeatheringStreaks(a, S, S, 26, rng, "rgba(38,28,16,0.16)", 26, 98);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 3.2),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
