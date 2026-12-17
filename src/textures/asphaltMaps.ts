import {
  createRng,
  drawHairlineCracks,
  drawSubtlePatches,
  fillNoiseSpeckle,
  getCtx,
  hashStr,
  heightCanvasToNormalCanvas,
  makeCanvas,
  setGray,
} from "./canvasHelpers.ts";
import type { SurfaceMapSet } from "./types.ts";

export function buildAsphaltMaps(): SurfaceMapSet {
  const S = 1024;
  const rng = createRng(hashStr("sd_asphalt_pbr_v5_aaa"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Sun-baked Caribbean charcoal-slate asphalt base
  a.fillStyle = "#464a50";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.50);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.82);
  r.fillRect(0, 0, S, S);

  // Organic large-scale weathering variation & subtle patched asphalt repairs
  drawSubtlePatches(a, S, S, 40, rng, "rgba(20,22,26,0.13)", 48, 175);
  drawSubtlePatches(a, S, S, 30, rng, "rgba(142,136,126,0.09)", 44, 155);
  drawSubtlePatches(a, S, S, 8, rng, "rgba(26,28,32,0.16)", 36, 95);
  drawSubtlePatches(r, S, S, 32, rng, "rgba(140,140,140,0.24)", 48, 165);

  // Multi-scale crushed basalt, dark tar binder & coral-limestone aggregate glints
  fillNoiseSpeckle(a, S, S, 58000, rng, "rgba(14,16,20,0.28)", "rgba(202,202,206,0.17)", 2.3);
  fillNoiseSpeckle(a, S, S, 18000, rng, "rgba(28,30,34,0.20)", "rgba(232,226,212,0.13)", 1.4);
  fillNoiseSpeckle(h, S, S, 54000, rng, "rgba(58,58,58,0.52)", "rgba(214,214,214,0.52)", 2.3);
  fillNoiseSpeckle(r, S, S, 32000, rng, "rgba(154,154,154,0.46)", "rgba(248,248,248,0.44)", 2.4);

  // Feathered shoulder dust along road curbs
  for (const [x0, x1] of [[0, 82], [S, S - 82]]) {
    const gDust = a.createLinearGradient(x0, 0, x1, 0);
    gDust.addColorStop(0, "rgba(156,146,128,0.24)");
    gDust.addColorStop(0.55, "rgba(92,86,76,0.10)");
    gDust.addColorStop(1, "rgba(0,0,0,0)");
    a.fillStyle = gDust;
    a.fillRect(Math.min(x0, x1), 0, 82, S);

    const gRough = r.createLinearGradient(x0, 0, x1, 0);
    gRough.addColorStop(0, "rgba(242,242,242,0.48)");
    gRough.addColorStop(1, "rgba(242,242,242,0)");
    r.fillStyle = gRough;
    r.fillRect(Math.min(x0, x1), 0, 82, S);
  }

  // Polished longitudinal tire-wear tracks (smoother roughness ~0.52 for grazing sun specular)
  for (const tx of [S * 0.24, S * 0.36, S * 0.64, S * 0.76]) {
    const gA = a.createLinearGradient(tx - 64, 0, tx + 64, 0);
    gA.addColorStop(0, "rgba(0,0,0,0)");
    gA.addColorStop(0.5, "rgba(14,16,20,0.16)");
    gA.addColorStop(1, "rgba(0,0,0,0)");
    a.fillStyle = gA;
    a.fillRect(tx - 64, 0, 128, S);

    const gR = r.createLinearGradient(tx - 58, 0, tx + 58, 0);
    gR.addColorStop(0, "rgba(136,136,136,0)");
    gR.addColorStop(0.5, "rgba(136,136,136,0.56)");
    gR.addColorStop(1, "rgba(136,136,136,0)");
    r.fillStyle = gR;
    r.fillRect(tx - 58, 0, 116, S);
  }

  // Fine organic hairline tar-sealed cracks (glossy bitumen fill + recessed normal)
  drawHairlineCracks(a, h, r, S, 18, rng, "rgba(16,17,20,0.38)", "rgb(108,108,108)", 1.05);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.9),
    roughness: rC,
  };
}
