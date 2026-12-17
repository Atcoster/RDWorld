import {
  getCtx,
  heightCanvasToNormalCanvas,
  makeCanvas,
} from "./canvasHelpers.ts";
import type { SurfaceMapSet } from "./types.ts";

export function buildDominicanFlagMaps(): SurfaceMapSet {
  const S = 512;
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);

  const crossW = Math.round(S * 0.18);
  const mid = S * 0.5;
  const halfC = crossW * 0.5;

  a.fillStyle = "#002d62";
  a.fillRect(0, 0, mid, mid);
  a.fillRect(mid, mid, mid, mid);

  a.fillStyle = "#ce1126";
  a.fillRect(mid, 0, mid, mid);
  a.fillRect(0, mid, mid, mid);

  a.fillStyle = "#f7f6f1";
  a.fillRect(mid - halfC, 0, crossW, S);
  a.fillRect(0, mid - halfC, S, crossW);

  const cr = 36;
  a.strokeStyle = "#2b7a38";
  a.lineWidth = 7;
  a.beginPath();
  a.arc(mid, mid, cr, 0.35, Math.PI - 0.35);
  a.stroke();
  a.beginPath();
  a.arc(mid, mid, cr, Math.PI + 0.35, Math.PI * 2 - 0.35);
  a.stroke();

  const sw = 34;
  const sh = 38;
  a.save();
  a.beginPath();
  a.roundRect(mid - sw * 0.5, mid - sh * 0.5, sw, sh, [4, 4, 14, 14]);
  a.clip();
  a.fillStyle = "#002d62";
  a.fillRect(mid - sw * 0.5, mid - sh * 0.5, sw * 0.5, sh * 0.5);
  a.fillRect(mid, mid, sw * 0.5, sh * 0.5);
  a.fillStyle = "#ce1126";
  a.fillRect(mid, mid - sh * 0.5, sw * 0.5, sh * 0.5);
  a.fillRect(mid - sw * 0.5, mid, sw * 0.5, sh * 0.5);
  a.fillStyle = "#f7f6f1";
  a.fillRect(mid - 4, mid - sh * 0.5, 8, sh);
  a.fillRect(mid - sw * 0.5, mid - 4, sw, 8);
  a.fillStyle = "#e0b334";
  a.fillRect(mid - 6, mid - 4, 12, 9);
  a.restore();
  a.strokeStyle = "#d9ad30";
  a.lineWidth = 2.5;
  a.beginPath();
  a.roundRect(mid - sw * 0.5, mid - sh * 0.5, sw, sh, [4, 4, 14, 14]);
  a.stroke();

  a.fillStyle = "#0e4386";
  a.fillRect(mid - 26, mid - cr - 6, 52, 8);
  a.fillStyle = "#b81828";
  a.fillRect(mid - 24, mid + cr - 2, 48, 8);

  const hImg = h.createImageData(S, S);
  const rImg = r.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const fold = 0.5 + 0.22 * Math.sin(u * Math.PI * 6.0 + v * 1.4) + 0.10 * Math.cos(u * Math.PI * 10.0 - v * 2.2);
      const weave = ((x + y) & 1) ? 0.04 : -0.04;
      const hv = Math.max(0, Math.min(255, Math.round((fold + weave) * 255)));
      const rv = Math.max(0, Math.min(255, Math.round((0.72 + weave * 1.2) * 255)));
      const idx = (y * S + x) * 4;
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  h.putImageData(hImg, 0, 0);
  r.putImageData(rImg, 0, 0);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 1.8),
    roughness: rC,
  };
}
