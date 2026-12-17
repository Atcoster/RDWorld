import * as THREE from "three";
import type { RngFn } from "./types.ts";

export function createRng(seed: number): RngFn {
  let a = seed >>> 0;
  return function rng(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function getCtx(
  canvas: HTMLCanvasElement,
  opts?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", opts);
  if (!ctx) throw new Error("2D canvas context unavailable");
  return ctx;
}

export function makeTexture(
  canvas: HTMLCanvasElement,
  isColor = true,
  repeat = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  tex.userData = { keep: true };
  return tex;
}

export { heightCanvasToNormalCanvas } from "./normalMap.ts";

export function fillNoiseSpeckle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  rng: RngFn,
  darkRgba: string,
  lightRgba: string,
  maxSize = 2.6
): void {
  for (let i = 0; i < count; i++) {
    const s = 0.8 + rng() * maxSize;
    ctx.fillStyle = rng() < 0.5 ? darkRgba : lightRgba;
    ctx.fillRect(rng() * w, rng() * h, s, s);
  }
}

export function drawWeatheringStreaks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  rng: RngFn,
  rgba: string,
  minLen = 28,
  maxLen = 110
): void {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * (h * 0.65);
    const len = minLen + rng() * (maxLen - minLen);
    const wid = 1 + rng() * 3.5;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, rgba);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, wid, len);
  }
  ctx.restore();
}

export function drawSubtlePatches(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  rng: RngFn,
  rgba: string,
  minR = 16,
  maxR = 64
): void {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = minR + rng() * (maxR - minR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function shadeHex(hex: number, factor: number): string {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

export function hexStr(hex: number): string {
  return "#" + hex.toString(16).padStart(6, "0");
}

export function setGray(ctx: CanvasRenderingContext2D, v01: number): void {
  const g = Math.max(0, Math.min(255, Math.round(v01 * 255)));
  ctx.fillStyle = `rgb(${g},${g},${g})`;
}

export function drawHairlineCracks(
  a: CanvasRenderingContext2D, h: CanvasRenderingContext2D, r: CanvasRenderingContext2D | null,
  size: number, count: number, rng: RngFn,
  strokeRgba = "rgba(22,20,18,0.34)", crackRough = "rgb(112,112,112)", stepScale = 1.0
): void {
  a.lineCap = "round"; h.lineCap = "round";
  if (r) r.lineCap = "round";
  for (let c = 0; c < count; c++) {
    let cx = rng() * size, cy = rng() * size;
    const lw = (1.0 + rng() * 0.9) * stepScale;
    a.strokeStyle = strokeRgba; h.strokeStyle = "rgb(56,56,56)";
    a.lineWidth = lw; h.lineWidth = lw + 0.3;
    a.beginPath(); h.beginPath(); a.moveTo(cx, cy); h.moveTo(cx, cy);
    if (r) { r.strokeStyle = crackRough; r.lineWidth = lw + 0.5; r.beginPath(); r.moveTo(cx, cy); }
    const steps = 6 + Math.floor(rng() * 9);
    for (let s = 0; s < steps; s++) {
      cx += (rng() - 0.5) * 42 * stepScale;
      cy += (rng() - 0.35) * 44 * stepScale;
      a.lineTo(cx, cy); h.lineTo(cx, cy); r?.lineTo(cx, cy);
      if (s === 4 && rng() < 0.45) {
        const bx = cx + (rng() - 0.5) * 30 * stepScale, by = cy + (rng() - 0.5) * 30 * stepScale;
        a.lineTo(bx, by); a.moveTo(cx, cy); h.lineTo(bx, by); h.moveTo(cx, cy);
        if (r) { r.lineTo(bx, by); r.moveTo(cx, cy); }
      }
    }
    a.stroke(); h.stroke(); r?.stroke();
  }
}

export function drawWarmWindowLit(
  eCtx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  rng: RngFn,
  litProb = 0.45
): void {
  if (rng() > litProb) return;
  const warmth = rng();
  let col: string;
  if (warmth < 0.55) col = "rgb(255, 208, 128)";
  else if (warmth < 0.82) col = "rgb(255, 228, 168)";
  else col = "rgb(218, 232, 255)";
  const g = eCtx.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, col);
  g.addColorStop(0.65, col);
  g.addColorStop(1, "rgba(180, 130, 70, 0.55)");
  eCtx.fillStyle = g;
  eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
  eCtx.fillStyle = "rgba(0,0,0,0.22)";
  const bands = 2 + Math.floor(rng() * 3);
  for (let b = 0; b < bands; b++) {
    const by = wy + 6 + (b / bands) * (wh * 0.45);
    eCtx.fillRect(wx + 2, by, ww - 4, 3);
  }
}
