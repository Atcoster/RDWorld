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

export function buildPlazaBrickMaps(): SurfaceMapSet {
  const S = 1024;
  const rng = createRng(hashStr("sd_plaza_terracotta_brick_v2"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Recessed warm sandy mortar joints
  a.fillStyle = "#817360";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.12);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.96);
  r.fillRect(0, 0, S, S);

  const rows = 16;
  const cols = 8;
  const cellH = S / rows;
  const cellW = S / cols;
  const tones = [
    [184, 108, 76],
    [162, 92, 66],
    [196, 128, 94],
    [180, 138, 102],
    [154, 96, 74],
    [172, 114, 84],
  ];

  for (let ry = 0; ry < rows; ry++) {
    const stagger = (ry % 2) * (cellW * 0.5);
    const isBandRow = ry === 0 || ry === 8;
    for (let cx = -1; cx <= cols; cx++) {
      const bx = cx * cellW + stagger;
      const by = ry * cellH;
      const pad = 4.6;
      const pw = cellW - pad * 2;
      const ph = cellH - pad * 2;
      const tone = isBandRow ? [198, 180, 152] : tones[Math.floor(rng() * tones.length)];
      const shade = 0.86 + rng() * 0.24;
      const cr = Math.min(255, Math.round(tone[0] * shade));
      const cg = Math.min(255, Math.round(tone[1] * shade));
      const cb = Math.min(255, Math.round(tone[2] * shade));

      a.fillStyle = `rgb(${cr},${cg},${cb})`;
      a.beginPath();
      a.roundRect(bx + pad, by + pad, pw, ph, 5.5);
      a.fill();

      a.strokeStyle = "rgba(255,240,218,0.24)";
      a.lineWidth = 2.0;
      a.stroke();
      a.fillStyle = "rgba(42,24,14,0.16)";
      a.fillRect(bx + pad + 4, by + pad + ph - 4, pw - 8, 3.2);

      const hVal = 0.65 + rng() * 0.22;
      setGray(h, hVal * 0.70);
      h.beginPath();
      h.roundRect(bx + pad, by + pad, pw, ph, 5.5);
      h.fill();
      setGray(h, hVal);
      h.beginPath();
      h.roundRect(bx + pad + 4, by + pad + 4, pw - 8, ph - 8, 3.5);
      h.fill();

      setGray(r, (isBandRow ? 0.62 : 0.66) + rng() * 0.18);
      r.beginPath();
      r.roundRect(bx + pad + 2, by + pad + 2, pw - 4, ph - 4, 4.5);
      r.fill();
    }
  }

  drawSubtlePatches(a, S, S, 30, rng, "rgba(68,42,26,0.12)", 32, 110);
  drawSubtlePatches(a, S, S, 20, rng, "rgba(246,222,190,0.09)", 24, 88);
  drawSubtlePatches(a, S, S, 12, rng, "rgba(74,84,54,0.08)", 18, 60);
  fillNoiseSpeckle(a, S, S, 28000, rng, "rgba(38,22,14,0.15)", "rgba(250,236,214,0.11)", 2.8);
  fillNoiseSpeckle(h, S, S, 20000, rng, "rgba(86,86,86,0.38)", "rgba(218,218,218,0.32)", 2.5);
  fillNoiseSpeckle(r, S, S, 14000, rng, "rgba(138,138,138,0.38)", "rgba(240,240,240,0.38)", 2.8);
  drawHairlineCracks(a, h, r, S, 10, rng, "rgba(42,26,16,0.28)", "rgb(210,210,210)", 1.0);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 3.0),
    roughness: rC,
  };
}
