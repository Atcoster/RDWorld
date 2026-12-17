import { getCtx, makeCanvas } from "./canvasHelpers.ts";

export function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = getCtx(heightCanvas, { willReadFrequently: true });
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = makeCanvas(w, h);
  const outCtx = getCtx(outCanvas);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const wm = w - 1;
  const hm = h - 1;
  const hgt = new Float32Array(w * h);
  for (let i = 0, p = 0; i < hgt.length; i++, p += 4) {
    hgt[i] = srcData[p] * (1 / 255);
  }

  for (let y = 0; y < h; y++) {
    const ym1 = ((y - 1) & hm) * w;
    const y0 = y * w;
    const yp1 = ((y + 1) & hm) * w;
    for (let x = 0; x < w; x++) {
      const xm1 = (x - 1) & wm;
      const xp1 = (x + 1) & wm;

      const tl = hgt[ym1 + xm1];
      const t = hgt[ym1 + x];
      const tr = hgt[ym1 + xp1];
      const l = hgt[y0 + xm1];
      const r = hgt[y0 + xp1];
      const bl = hgt[yp1 + xm1];
      const b = hgt[yp1 + x];
      const br = hgt[yp1 + xp1];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y0 + x) * 4;
      dst[idx] = Math.max(0, Math.min(255, Math.round((nx * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * invLen * 0.5 + 0.5) * 255)));
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}
