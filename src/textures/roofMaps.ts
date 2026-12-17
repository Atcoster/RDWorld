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

export function buildRoofMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_roof_pbr_v3"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Sun-bleached Caribbean concrete rooftop slab
  a.fillStyle = "#8a857b";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.54);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.88);
  r.fillRect(0, 0, S, S);

  // Tar-sealed expansion joints & concrete pour seams
  for (let p = 0; p < S; p += 128) {
    a.fillStyle = "rgba(255,255,248,0.06)";
    a.fillRect(0, p, S, 62);
    a.fillStyle = "rgba(24,22,18,0.24)";
    a.fillRect(0, p, S, 4);
    a.fillRect(p, 0, 3, S);
    setGray(h, 0.34);
    h.fillRect(0, p, S, 4);
    h.fillRect(p, 0, 3, S);
    setGray(h, 0.66);
    h.fillRect(0, p + 4, S, 4);
    setGray(r, 0.48);
    r.fillRect(0, p, S, 4);
  }

  // Tropical roof moss, rain-puddle grime & sun-bleached lime patina
  drawSubtlePatches(a, S, S, 28, rng, "rgba(38,34,28,0.18)", 26, 94);
  drawSubtlePatches(a, S, S, 16, rng, "rgba(198,195,186,0.14)", 22, 74);
  drawSubtlePatches(a, S, S, 12, rng, "rgba(44,54,36,0.12)", 18, 60);

  fillNoiseSpeckle(a, S, S, 14000, rng, "rgba(24,22,18,0.15)", "rgba(238,234,226,0.11)", 2.8);
  fillNoiseSpeckle(h, S, S, 12000, rng, "rgba(84,84,84,0.42)", "rgba(196,196,196,0.42)", 2.6);
  fillNoiseSpeckle(r, S, S, 8500, rng, "rgba(154,154,154,0.42)", "rgba(248,248,248,0.42)", 3.0);
  drawHairlineCracks(a, h, r, S, 8, rng, "rgba(28,25,20,0.28)", "rgb(140,140,140)", 0.9);

  // Santo Domingo waterproof elastomeric membrane repair patches (smooth satin sheen)
  for (let i = 0; i < 4; i++) {
    const px = rng() * (S - 110);
    const py = rng() * (S - 90);
    const pw = 56 + rng() * 88;
    const ph = 42 + rng() * 76;
    a.fillStyle = i === 0 ? "rgba(176,102,80,0.24)" : "rgba(186,190,192,0.24)";
    a.fillRect(px, py, pw, ph);
    setGray(r, 0.52);
    r.fillRect(px, py, pw, ph);
  }

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.6),
    roughness: rC,
  };
}
