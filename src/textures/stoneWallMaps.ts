import { createRng, drawSubtlePatches, drawWeatheringStreaks, fillNoiseSpeckle, getCtx, makeCanvas } from "./canvasHelpers.ts";
import { heightCanvasToNormalCanvas } from "./normalMap.ts";
import type { SurfaceMapSet } from "./types.ts";

export function buildColonialStoneWallMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(991001);
  const aCan = makeCanvas(S, S), a = getCtx(aCan);
  const hCan = makeCanvas(S, S), h = getCtx(hCan);
  const rCan = makeCanvas(S, S), r = getCtx(rCan);

  // Dark recessed mortar & rough backing
  a.fillStyle = "#564d3e";
  a.fillRect(0, 0, S, S);
  h.fillStyle = "#343434";
  h.fillRect(0, 0, S, S);
  r.fillStyle = "#e8e8e8";
  r.fillRect(0, 0, S, S);

  const stoneColors = [
    [130, 118, 97],
    [114, 103, 84],
    [142, 130, 108],
    [98, 90, 74],
    [122, 113, 94],
  ];

  const rows = 10;
  const rowH = S / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    let x = (row % 2) * -28;
    while (x < S) {
      const bw = 38 + Math.floor(rng() * 44);
      const bh = rowH - 4;
      const base = stoneColors[Math.floor(rng() * stoneColors.length)];
      const j = (rng() - 0.5) * 18;
      const cr = Math.max(40, Math.min(200, Math.round(base[0] + j)));
      const cg = Math.max(35, Math.min(190, Math.round(base[1] + j * 0.9)));
      const cb = Math.max(30, Math.min(175, Math.round(base[2] + j * 0.8)));

      a.fillStyle = `rgb(${cr},${cg},${cb})`;
      a.fillRect(x + 2, y + 2, bw - 3, bh);

      const hv = Math.round(145 + rng() * 68);
      h.fillStyle = `rgb(${hv},${hv},${hv})`;
      h.fillRect(x + 3, y + 3, bw - 5, bh - 2);

      const rv = Math.round(190 + rng() * 46);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fillRect(x + 2, y + 2, bw - 3, bh);

      x += bw;
    }
  }

  fillNoiseSpeckle(a, S, S, 4200, rng, "rgba(24,20,14,0.22)", "rgba(210,198,175,0.16)", 2.8);
  fillNoiseSpeckle(h, S, S, 2400, rng, "rgba(60,60,60,0.28)", "rgba(225,225,225,0.24)", 2.2);
  drawWeatheringStreaks(a, S, S, 28, rng, "rgba(42,46,32,0.16)", 34, 145);
  drawSubtlePatches(a, S, S, 18, rng, "rgba(72,82,52,0.12)", 14, 52);

  return { albedo: aCan, normal: heightCanvasToNormalCanvas(hCan, 3.2), roughness: rCan };
}
