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

export function buildShopfrontMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_colmado_shopfront_v1"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = "#e6dfd2";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.56);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.80);
  r.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  fillNoiseSpeckle(a, S, S, 3600, rng, "rgba(35,30,22,0.06)", "rgba(255,255,250,0.05)", 2.2);

  a.fillStyle = "#175e42";
  a.fillRect(0, 0, S, 60);
  a.fillStyle = "#e8b931";
  a.fillRect(16, 12, S - 32, 36);
  a.fillStyle = "#b82520";
  for (let lx = 44; lx < S - 64; lx += 38) {
    a.fillRect(lx, 22, 24, 16);
  }
  setGray(h, 0.84);
  h.fillRect(0, 0, S, 60);
  e.fillStyle = "rgba(255, 226, 154, 0.72)";
  e.fillRect(20, 14, S - 40, 32);

  const awY = 60;
  const awH = 82;
  const stripeW = 32;
  for (let x = 0; x < S; x += stripeW) {
    const isRed = ((x / stripeW) | 0) % 2 === 0;
    const gAw = a.createLinearGradient(0, awY, 0, awY + awH);
    gAw.addColorStop(0, isRed ? "#c92a24" : "#f5efe2");
    gAw.addColorStop(0.85, isRed ? "#9e1d18" : "#dfd7c6");
    gAw.addColorStop(1, isRed ? "#731410" : "#b8b0a0");
    a.fillStyle = gAw;
    a.fillRect(x, awY, stripeW, awH);

    a.beginPath();
    a.arc(x + stripeW * 0.5, awY + awH, stripeW * 0.48, 0, Math.PI);
    a.fill();

    setGray(h, 0.92);
    h.fillRect(x, awY, stripeW - 2, awH);
    setGray(h, 0.80);
    h.fillRect(x + stripeW - 2, awY, 2, awH);
  }
  setGray(r, 0.62);
  r.fillRect(0, awY, S, awH);

  const awSh = a.createLinearGradient(0, awY + awH, 0, awY + awH + 46);
  awSh.addColorStop(0, "rgba(12,14,18,0.46)");
  awSh.addColorStop(1, "rgba(12,14,18,0)");
  a.fillStyle = awSh;
  a.fillRect(0, awY + awH, S, 46);

  const dx = 24, dy = 164, dw = 216, dh = 332;
  a.fillStyle = "#4b525a";
  a.fillRect(dx - 4, dy - 18, dw + 8, 22);
  setGray(h, 0.88);
  h.fillRect(dx - 4, dy - 18, dw + 8, 22);

  const dGrad = a.createLinearGradient(0, dy, 0, dy + dh);
  dGrad.addColorStop(0, "#2b2824");
  dGrad.addColorStop(1, "#171614");
  a.fillStyle = dGrad;
  a.fillRect(dx, dy, dw, dh);
  setGray(h, 0.14);
  h.fillRect(dx, dy, dw, dh);

  a.fillStyle = "#3a5a68";
  a.fillRect(dx + 18, dy + 42, 68, 176);
  a.fillStyle = "#c98b42";
  a.fillRect(dx + 98, dy + 170, 102, 162);
  for (let sy = dy + 56; sy < dy + 160; sy += 28) {
    a.fillStyle = "rgba(255, 215, 130, 0.25)";
    a.fillRect(dx + 98, sy, 102, 8);
  }
  e.fillStyle = "rgba(255, 222, 152, 0.88)";
  e.fillRect(dx + 6, dy + 8, dw - 12, dh - 16);
  e.fillStyle = "rgba(205, 238, 255, 0.92)";
  e.fillRect(dx + 22, dy + 46, 60, 166);

  const wx = 272, wy = 172, ww = 212, wh = 210;
  a.fillStyle = "#ffffff";
  a.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
  const wGrad = a.createLinearGradient(0, wy, 0, wy + wh);
  wGrad.addColorStop(0, "#243b4a");
  wGrad.addColorStop(1, "#16242e");
  a.fillStyle = wGrad;
  a.fillRect(wx, wy, ww, wh);
  setGray(h, 0.20);
  h.fillRect(wx, wy, ww, wh);
  setGray(r, 0.16);
  r.fillRect(wx, wy, ww, wh);

  a.fillStyle = "rgba(215,242,255,0.18)";
  a.beginPath();
  a.moveTo(wx + 12, wy + wh);
  a.lineTo(wx + 96, wy);
  a.lineTo(wx + 138, wy);
  a.lineTo(wx + 54, wy + wh);
  a.closePath();
  a.fill();

  a.fillStyle = "#e6e2d8";
  a.fillRect(wx, wy + 52, ww, 4);
  a.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
  a.fillStyle = "#2b3035";
  for (let gx = wx + 26; gx < wx + ww - 12; gx += 32) {
    a.fillRect(gx, wy, 3.5, wh);
  }
  e.fillStyle = "rgba(255, 214, 138, 0.80)";
  e.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);

  a.fillStyle = "#1d4e89";
  a.fillRect(256, 396, S - 256, 86);
  setGray(r, 0.50);
  r.fillRect(256, 396, S - 256, 86);

  a.fillStyle = "#8a857c";
  a.fillRect(0, 482, S, 30);
  setGray(h, 0.72);
  h.fillRect(0, 482, S, 30);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.5),
    roughness: rC,
    emissive: eC,
  };
}
