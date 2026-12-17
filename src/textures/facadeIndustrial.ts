import {
  drawSubtlePatches,
  drawWarmWindowLit,
  drawWeatheringStreaks,
  fillNoiseSpeckle,
  getCtx,
  heightCanvasToNormalCanvas,
  hexStr,
  makeCanvas,
  setGray,
} from "./canvasHelpers.ts";
import { STYLE_PALETTES } from "./stylePalettes.ts";
import type { FacadeMapSet, RngFn } from "./types.ts";

export function buildIndustrialFacade(variant: number, rng: RngFn): FacadeMapSet {
  const S = 512;
  const P = STYLE_PALETTES.industrial[variant % STYLE_PALETTES.industrial.length];
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const mC = makeCanvas(S, S), m = getCtx(mC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  const isConcrete = variant === 2 || variant === 4;
  a.fillStyle = hexStr(P.wall);
  a.fillRect(0, 0, S, S);
  setGray(h, 0.55);
  h.fillRect(0, 0, S, S);
  setGray(r, isConcrete ? 0.86 : 0.46);
  r.fillRect(0, 0, S, S);
  setGray(m, isConcrete ? 0.06 : 0.62);
  m.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  if (isConcrete) {
    for (let x = 0; x < S; x += 128) {
      a.fillStyle = "rgba(0,0,0,0.22)";
      a.fillRect(x, 0, 4, S);
      setGray(h, 0.25);
      h.fillRect(x, 0, 4, S);
      for (const ty of [96, 256, 416]) {
        for (const tx of [x + 32, x + 96]) {
          a.fillStyle = "rgba(20,20,18,0.34)";
          a.beginPath();
          a.arc(tx, ty, 4, 0, Math.PI * 2);
          a.fill();
          setGray(h, 0.18);
          h.beginPath();
          h.arc(tx, ty, 4, 0, Math.PI * 2);
          h.fill();
        }
      }
    }
  } else {
    const pitch = 16;
    for (let x = 0; x < S; x += pitch) {
      a.fillStyle = hexStr(P.ribLight);
      a.fillRect(x, 0, pitch * 0.42, S);
      a.fillStyle = hexStr(P.ribDark);
      a.fillRect(x + pitch * 0.5, 0, pitch * 0.42, S);
      setGray(h, 0.82);
      h.fillRect(x, 0, pitch * 0.45, S);
      setGray(h, 0.28);
      h.fillRect(x + pitch * 0.5, 0, pitch * 0.45, S);
    }
    for (const sy of [170, 340]) {
      a.fillStyle = "rgba(0,0,0,0.22)";
      a.fillRect(0, sy, S, 3);
      setGray(h, 0.32);
      h.fillRect(0, sy, S, 3);
    }
  }

  a.fillStyle = hexStr(P.concrete);
  a.fillRect(0, S - 92, S, 92);
  setGray(h, 0.68);
  h.fillRect(0, S - 92, S, 92);
  setGray(r, 0.88);
  r.fillRect(0, S - 92, S, 92);
  setGray(m, 0.05);
  m.fillRect(0, S - 92, S, 92);

  const cy = 62, ch = 68;
  a.fillStyle = "#263138";
  a.fillRect(36, cy, 280, ch);
  setGray(h, 0.20);
  h.fillRect(36, cy, 280, ch);
  setGray(r, 0.20);
  r.fillRect(36, cy, 280, ch);
  for (let mx = 36; mx <= 316; mx += 70) {
    a.fillStyle = "#485056";
    a.fillRect(mx - 3, cy, 6, ch);
  }
  drawWarmWindowLit(e, 40, cy + 4, 272, ch - 8, rng, 0.35);

  const vx = 356, vy = 62, vw = 120, vh = 78;
  a.fillStyle = "#3a4046";
  a.fillRect(vx, vy, vw, vh);
  setGray(h, 0.34);
  h.fillRect(vx, vy, vw, vh);
  for (let ly = vy + 8; ly < vy + vh - 6; ly += 10) {
    a.fillStyle = "#5c646c";
    a.fillRect(vx + 6, ly, vw - 12, 4);
    setGray(h, 0.78);
    h.fillRect(vx + 6, ly, vw - 12, 4);
  }

  drawSubtlePatches(a, S, S, 18, rng, "rgba(42,32,22,0.12)", 24, 72);
  drawWeatheringStreaks(a, S, S, 30, rng, "rgba(48,32,18,0.16)", 36, 150);
  fillNoiseSpeckle(a, S, S, 3400, rng, "rgba(25,22,18,0.08)", "rgba(240,240,235,0.05)", 2.6);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 3.0),
    roughness: rC,
    metalness: mC,
    emissive: eC,
  };
}
