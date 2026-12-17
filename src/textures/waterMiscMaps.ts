import {
  createRng,
  fillNoiseSpeckle,
  getCtx,
  hashStr,
  heightCanvasToNormalCanvas,
  makeCanvas,
  setGray,
} from "./canvasHelpers.ts";
import type { SurfaceMapSet } from "./types.ts";

export function buildWaterNormalCanvas(): HTMLCanvasElement {
  const S = 512;
  const hC = makeCanvas(S, S);
  const hCtx = getCtx(hC);
  const img = hCtx.createImageData(S, S);
  const d = img.data;

  const waves = [
    { kx: 2, ky: 1, amp: 0.24, ph: 0.4 },
    { kx: -1, ky: 3, amp: 0.20, ph: 1.7 },
    { kx: 3, ky: 4, amp: 0.14, ph: 2.9 },
    { kx: -4, ky: 2, amp: 0.12, ph: 0.9 },
    { kx: 6, ky: -5, amp: 0.08, ph: 4.1 },
    { kx: -7, ky: -6, amp: 0.06, ph: 2.2 },
    { kx: 10, ky: 8, amp: 0.045, ph: 5.0 },
    { kx: -12, ky: 9, amp: 0.035, ph: 1.1 },
    { kx: 16, ky: -14, amp: 0.025, ph: 3.6 },
  ];
  const tau = Math.PI * 2;
  const invS = 1 / S;

  for (let y = 0; y < S; y++) {
    const v = y * invS * tau;
    for (let x = 0; x < S; x++) {
      const u = x * invS * tau;
      let val = 0.5;
      for (let i = 0; i < waves.length; i++) {
        const w = waves[i];
        val += Math.sin(u * w.kx + v * w.ky + w.ph) * w.amp;
      }
      const g = Math.max(0, Math.min(255, Math.round(val * 255)));
      const idx = (y * S + x) * 4;
      d[idx] = g;
      d[idx + 1] = g;
      d[idx + 2] = g;
      d[idx + 3] = 255;
    }
  }
  hCtx.putImageData(img, 0, 0);
  return heightCanvasToNormalCanvas(hC, 2.2);
}

export function buildAcUnitMaps(): SurfaceMapSet {
  const S = 256;
  const rng = createRng(hashStr("sd_ac_unit_pbr_v2"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);

  a.fillStyle = "#d5d3ca";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.65);
  h.fillRect(0, 0, S, S);
  fillNoiseSpeckle(a, S, S, 1800, rng, "rgba(40,36,30,0.08)", "rgba(255,255,255,0.06)", 2.0);

  a.fillStyle = "#2b3035";
  a.beginPath();
  a.arc(96, 128, 72, 0, Math.PI * 2);
  a.fill();
  setGray(h, 0.18);
  h.beginPath();
  h.arc(96, 128, 72, 0, Math.PI * 2);
  h.fill();

  a.strokeStyle = "#8a8d90";
  a.lineWidth = 3;
  for (let rad = 18; rad <= 66; rad += 14) {
    a.beginPath();
    a.arc(96, 128, rad, 0, Math.PI * 2);
    a.stroke();
  }

  for (let y = 44; y < 212; y += 12) {
    a.fillStyle = "#5a5e62";
    a.fillRect(184, y, 52, 5);
    setGray(h, 0.30);
    h.fillRect(184, y, 52, 5);
  }
  return { albedo: aC, normal: heightCanvasToNormalCanvas(hC, 2.2) };
}
