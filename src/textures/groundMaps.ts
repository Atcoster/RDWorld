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

export function buildGrassMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_grass_pbr_v4"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  a.fillStyle = "#85b260";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.46);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.88);
  r.fillRect(0, 0, S, S);

  drawSubtlePatches(a, S, S, 46, rng, "rgba(28,60,18,0.24)", 18, 72);
  drawSubtlePatches(a, S, S, 34, rng, "rgba(178,210,104,0.18)", 16, 58);
  drawSubtlePatches(a, S, S, 20, rng, "rgba(104,88,56,0.16)", 14, 48);

  for (let i = 0; i < 14000; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 3 + rng() * 6.8;
    const dx = (rng() - 0.5) * 3.4;
    a.strokeStyle = rng() < 0.52 ? "rgba(26,56,18,0.34)" : "rgba(186,220,114,0.26)";
    a.lineWidth = 1.1;
    a.beginPath();
    a.moveTo(x, y);
    a.lineTo(x + dx, y - len);
    a.stroke();

    h.strokeStyle = rng() < 0.5 ? "rgb(194,194,194)" : "rgb(82,82,82)";
    h.lineWidth = 1.2;
    h.beginPath();
    h.moveTo(x, y);
    h.lineTo(x + dx, y - len);
    h.stroke();
  }

  fillNoiseSpeckle(r, S, S, 8000, rng, "rgba(172,172,172,0.38)", "rgba(248,248,248,0.38)", 2.8);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.5),
    roughness: rC,
  };
}

export function buildUrbanGroundMaps(): SurfaceMapSet {
  const S = 1024;
  const rng = createRng(hashStr("sd_urban_ground_pbr_v4"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Rich Caribbean dry turf + coral-limestone soil + fine gravel
  a.fillStyle = "#8a836e";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.50);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.88);
  r.fillRect(0, 0, S, S);

  drawSubtlePatches(a, S, S, 42, rng, "rgba(72,88,50,0.21)", 36, 130);
  drawSubtlePatches(a, S, S, 36, rng, "rgba(118,104,78,0.19)", 34, 120);
  drawSubtlePatches(a, S, S, 24, rng, "rgba(196,188,166,0.16)", 28, 96);
  drawSubtlePatches(r, S, S, 32, rng, "rgba(186,186,186,0.26)", 36, 118);

  fillNoiseSpeckle(a, S, S, 36000, rng, "rgba(40,36,26,0.18)", "rgba(232,222,200,0.15)", 2.6);
  fillNoiseSpeckle(a, S, S, 10000, rng, "rgba(62,74,44,0.16)", "rgba(208,198,176,0.14)", 3.4);
  fillNoiseSpeckle(h, S, S, 32000, rng, "rgba(72,72,72,0.44)", "rgba(208,208,208,0.44)", 2.6);
  fillNoiseSpeckle(r, S, S, 18000, rng, "rgba(178,178,178,0.40)", "rgba(248,248,248,0.40)", 2.8);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.7),
    roughness: rC,
  };
}

export function buildUrbanPadMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_urban_pad_pbr_v4"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  a.fillStyle = "#aba393";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.54);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.85);
  r.fillRect(0, 0, S, S);

  drawSubtlePatches(a, S, S, 26, rng, "rgba(72,66,56,0.14)", 20, 74);
  drawSubtlePatches(a, S, S, 18, rng, "rgba(238,230,212,0.12)", 16, 58);
  drawSubtlePatches(r, S, S, 20, rng, "rgba(182,182,182,0.24)", 22, 68);
  fillNoiseSpeckle(a, S, S, 15000, rng, "rgba(44,40,32,0.14)", "rgba(244,238,222,0.12)", 2.2);
  fillNoiseSpeckle(h, S, S, 12000, rng, "rgba(86,86,86,0.40)", "rgba(200,200,200,0.40)", 2.2);
  fillNoiseSpeckle(r, S, S, 8000, rng, "rgba(176,176,176,0.38)", "rgba(244,244,244,0.38)", 2.4);
  drawHairlineCracks(a, h, r, S, 7, rng, "rgba(46,42,34,0.24)", "rgb(205,205,205)", 0.85);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.5),
    roughness: rC,
  };
}

export function buildSandMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_sand_pbr_v3"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  a.fillStyle = "#dac69f";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.52);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.90);
  r.fillRect(0, 0, S, S);

  // Subtle wind-blown coastal sand ripples
  for (let y = 0; y < S; y += 2) {
    const wave = Math.sin((y / S) * Math.PI * 12) * 0.5 + 0.5;
    a.fillStyle = wave > 0.5 ? "rgba(255,248,228,0.03)" : "rgba(140,118,82,0.03)";
    a.fillRect(0, y, S, 2);
    const hv = Math.round(118 + wave * 28);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(0, y, S, 2);
  }

  drawSubtlePatches(a, S, S, 24, rng, "rgba(185,160,115,0.18)", 24, 90);
  drawSubtlePatches(a, S, S, 18, rng, "rgba(248,238,210,0.15)", 18, 65);
  fillNoiseSpeckle(a, S, S, 16000, rng, "rgba(142,118,78,0.14)", "rgba(255,250,234,0.16)", 1.9);
  fillNoiseSpeckle(h, S, S, 12000, rng, "rgba(105,105,105,0.32)", "rgba(185,185,185,0.32)", 1.8);
  fillNoiseSpeckle(r, S, S, 7000, rng, "rgba(192,192,192,0.30)", "rgba(248,248,248,0.30)", 2.2);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.0),
    roughness: rC,
  };
}
