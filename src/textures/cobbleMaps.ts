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

export function buildCobblestoneMaps(): SurfaceMapSet {
  const S = 1024;
  const rng = createRng(hashStr("sd_cobblestone_herringbone_v3"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  // Sandy coral-lime mortar joint base
  a.fillStyle = "#56534b";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.10);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.96);
  r.fillRect(0, 0, S, S);

  const u = 32;
  const cells = S / u;
  const tones = [
    [118, 121, 126],
    [136, 138, 141],
    [96, 100, 106],
    [146, 144, 138],
    [129, 122, 112],
    [110, 114, 116],
  ];

  function drawWrappedStone(bx: number, by: number, bw: number, bh: number): void {
    const tone = tones[Math.floor(rng() * tones.length)];
    const shade = 0.84 + rng() * 0.28;
    const cr = Math.min(255, Math.round(tone[0] * shade));
    const cg = Math.min(255, Math.round(tone[1] * shade));
    const cb = Math.min(255, Math.round(tone[2] * shade));
    const hVal = 0.68 + rng() * 0.24;
    const rVal = 0.45 + rng() * 0.20;
    const pad = 3.6;

    for (const ox of [0, -S]) {
      for (const oy of [0, -S]) {
        const x = bx + ox + pad;
        const y = by + oy + pad;
        const pw = bw - pad * 2;
        const ph = bh - pad * 2;
        if (x + pw < 0 || y + ph < 0 || x > S || y > S) continue;

        a.fillStyle = `rgb(${cr},${cg},${cb})`;
        a.beginPath();
        a.roundRect(x, y, pw, ph, 5.5);
        a.fill();

        a.strokeStyle = "rgba(255,250,240,0.22)";
        a.lineWidth = 2.0;
        a.stroke();
        a.fillStyle = "rgba(16,18,22,0.22)";
        a.fillRect(x + 4, y + ph - 4, pw - 8, 3.6);

        // Subtle stone dome bevel in height & worn smooth center in roughness
        setGray(h, hVal * 0.66);
        h.beginPath();
        h.roundRect(x, y, pw, ph, 5.0);
        h.fill();
        setGray(h, hVal);
        h.beginPath();
        h.roundRect(x + 4, y + 4, pw - 8, ph - 8, 3.2);
        h.fill();

        setGray(r, rVal);
        r.beginPath();
        r.roundRect(x + 2, y + 2, pw - 4, ph - 4, 4.0);
        r.fill();
      }
    }
  }

  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const mx = gx & 3;
      const my = gy & 3;
      if (mx === my) {
        drawWrappedStone(gx * u, gy * u, u * 2, u);
      } else if (((mx + 1) & 3) === my) {
        drawWrappedStone(gx * u, gy * u, u, u * 2);
      }
    }
  }

  drawSubtlePatches(a, S, S, 24, rng, "rgba(26,28,32,0.12)", 34, 110);
  drawSubtlePatches(a, S, S, 16, rng, "rgba(92,86,68,0.10)", 28, 90);
  fillNoiseSpeckle(a, S, S, 36000, rng, "rgba(16,18,22,0.18)", "rgba(244,244,246,0.14)", 2.6);
  fillNoiseSpeckle(h, S, S, 24000, rng, "rgba(84,84,84,0.38)", "rgba(224,224,224,0.32)", 2.4);
  fillNoiseSpeckle(r, S, S, 16000, rng, "rgba(116,116,116,0.38)", "rgba(238,238,238,0.36)", 2.8);
  drawHairlineCracks(a, h, r, S, 8, rng, "rgba(22,22,20,0.28)", "rgb(200,200,200)", 1.1);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 3.1),
    roughness: rC,
  };
}
