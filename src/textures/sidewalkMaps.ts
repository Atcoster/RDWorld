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

export function buildSidewalkMaps(): SurfaceMapSet {
  const S = 1024;
  const rng = createRng(hashStr("sd_sidewalk_pbr_v4"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Warm weathered Caribbean concrete / coral-travertine slabs
  a.fillStyle = "#c4bdb0";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.62);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.80);
  r.fillRect(0, 0, S, S);

  const slab = S / 4;
  for (let sy = 0; sy < 4; sy++) {
    for (let sx = 0; sx < 4; sx++) {
      a.fillStyle = rng() < 0.5 ? "rgba(255,249,236,0.05)" : "rgba(55,50,42,0.055)";
      a.fillRect(sx * slab, sy * slab, slab, slab);
      setGray(r, 0.72 + rng() * 0.14);
      r.fillRect(sx * slab, sy * slab, slab, slab);
    }
  }

  drawSubtlePatches(a, S, S, 36, rng, "rgba(62,56,46,0.09)", 34, 118);
  drawSubtlePatches(a, S, S, 24, rng, "rgba(246,240,226,0.07)", 28, 92);
  drawSubtlePatches(r, S, S, 26, rng, "rgba(176,176,176,0.24)", 36, 110);
  fillNoiseSpeckle(a, S, S, 32000, rng, "rgba(42,38,32,0.11)", "rgba(255,252,244,0.10)", 2.4);
  fillNoiseSpeckle(h, S, S, 26000, rng, "rgba(94,94,94,0.38)", "rgba(202,202,202,0.38)", 2.2);
  fillNoiseSpeckle(r, S, S, 18000, rng, "rgba(164,164,164,0.40)", "rgba(240,240,240,0.40)", 2.8);

  // Subtle broom-finish concrete grain
  for (let y = 0; y < S; y += 4) {
    a.fillStyle = rng() < 0.5 ? "rgba(0,0,0,0.025)" : "rgba(255,255,255,0.025)";
    a.fillRect(0, y, S, 1.5);
  }

  // Hairline slab weathering cracks
  drawHairlineCracks(a, h, r, S, 12, rng, "rgba(44,40,34,0.28)", "rgb(208,208,208)", 1.0);

  // Soft bevelled expansion joints with gentle AO
  for (let p = 0; p < S; p += slab) {
    a.fillStyle = "rgba(48,44,36,0.32)";
    a.fillRect(p, 0, 5, S);
    a.fillRect(0, p, S, 5);
    a.fillStyle = "rgba(255,252,242,0.18)";
    a.fillRect(p + 5, 0, 3, S);
    a.fillRect(0, p + 5, S, 3);

    setGray(h, 0.20);
    h.fillRect(p, 0, 5, S);
    h.fillRect(0, p, S, 5);
    setGray(h, 0.76);
    h.fillRect(p + 5, 0, 4, S);
    h.fillRect(0, p + 5, S, 4);
    setGray(r, 0.94);
    r.fillRect(p, 0, 5, S);
    r.fillRect(0, p, S, 5);
  }

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.6),
    roughness: rC,
  };
}

export function buildCurbMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_curb_pbr_v5"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  a.fillStyle = "#bab3a7";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.58);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.84);
  r.fillRect(0, 0, S, S);

  drawSubtlePatches(a, S, S, 20, rng, "rgba(55,50,42,0.11)", 22, 68);
  drawSubtlePatches(a, S, S, 12, rng, "rgba(244,238,224,0.08)", 18, 52);
  fillNoiseSpeckle(a, S, S, 12000, rng, "rgba(25,24,22,0.14)", "rgba(245,242,235,0.11)", 2.4);
  fillNoiseSpeckle(h, S, S, 9500, rng, "rgba(78,78,78,0.46)", "rgba(196,196,196,0.46)", 2.4);
  fillNoiseSpeckle(r, S, S, 6500, rng, "rgba(165,165,165,0.38)", "rgba(236,236,236,0.38)", 2.6);

  // Road grime & tire-scuff wear near gutter base, polished upper chamfer
  const scuff = a.createLinearGradient(0, S - 136, 0, S);
  scuff.addColorStop(0, "rgba(20,20,22,0)");
  scuff.addColorStop(1, "rgba(20,20,22,0.32)");
  a.fillStyle = scuff;
  a.fillRect(0, S - 136, S, 136);

  a.fillStyle = "rgba(255,250,240,0.12)";
  a.fillRect(0, 0, S, 18);
  setGray(r, 0.64);
  r.fillRect(0, 0, S, 18);

  // Concrete curb expansion seams & chipped joint edges
  for (const jx of [0, 256]) {
    a.fillStyle = "rgba(32,30,26,0.30)";
    a.fillRect(jx, 0, 5, S);
    setGray(h, 0.22);
    h.fillRect(jx, 0, 5, S);
    setGray(r, 0.94);
    r.fillRect(jx, 0, 5, S);
  }
  drawHairlineCracks(a, h, r, S, 6, rng, "rgba(30,28,24,0.26)", "rgb(205,205,205)", 0.75);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.6),
    roughness: rC,
  };
}
