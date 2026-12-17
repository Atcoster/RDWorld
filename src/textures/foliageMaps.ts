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

export function buildLeafClusterCanvas(): HTMLCanvasElement {
  const S = 256;
  const rng = createRng(hashStr("sd_botanical_leaf_cluster_v2"));
  const c = makeCanvas(S, S);
  const ctx = getCtx(c);
  ctx.clearRect(0, 0, S, S);

  function drawLeaf(
    cx: number,
    cy: number,
    angle: number,
    len: number,
    wid: number,
    bright: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const lR = Math.round(188 + bright * 54);
    const lG = Math.round(214 + bright * 38);
    const lB = Math.round(176 + bright * 44);
    const dR = Math.round(lR * 0.72);
    const dG = Math.round(lG * 0.76);
    const dB = Math.round(lB * 0.70);

    const g = ctx.createLinearGradient(-len * 0.45, 0, len * 0.58, 0);
    g.addColorStop(0, `rgb(${dR},${dG},${dB})`);
    g.addColorStop(0.55, `rgb(${lR},${lG},${lB})`);
    g.addColorStop(1, `rgb(${Math.min(255, lR + 12)},${Math.min(255, lG + 10)},${Math.min(255, lB + 10)})`);

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len * 0.46, 0);
    ctx.bezierCurveTo(-len * 0.16, -wid * 1.12, len * 0.22, -wid * 0.92, len * 0.56, 0);
    ctx.bezierCurveTo(len * 0.22, wid * 0.92, -len * 0.16, wid * 1.12, -len * 0.46, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(${Math.round(dR * 0.76)},${Math.round(dG * 0.80)},${Math.round(dB * 0.72)},0.58)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-len * 0.40, 0);
    ctx.lineTo(len * 0.48, 0);
    ctx.stroke();

    ctx.restore();
  }

  ctx.strokeStyle = "rgb(142, 162, 128)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 68, 128 + Math.sin(a) * 68);
    ctx.stroke();
  }

  const outerCount = 30;
  for (let i = 0; i < outerCount; i++) {
    const t = i / outerCount;
    const ang = t * Math.PI * 2 + (rng() - 0.5) * 0.26;
    const dist = 42 + rng() * 38;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    drawLeaf(lx, ly, ang + (rng() - 0.5) * 0.55, 36 + rng() * 24, 11 + rng() * 6, rng() * 0.75);
  }

  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const dist = rng() * 38;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    drawLeaf(lx, ly, ang + (rng() - 0.5) * 0.9, 34 + rng() * 22, 11 + rng() * 6, 0.25 + rng() * 0.75);
  }

  return c;
}

export function buildPalmFrondCanvas(): HTMLCanvasElement {
  const S = 256;
  const rng = createRng(hashStr("sd_palm_frond_alpha_v2"));
  const c = makeCanvas(S, S), ctx = getCtx(c);
  ctx.clearRect(0, 0, S, S);

  const gradStem = ctx.createLinearGradient(0, S, 0, 8);
  gradStem.addColorStop(0, "#758c38");
  gradStem.addColorStop(1, "#4c7a26");
  ctx.strokeStyle = gradStem;
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S - 4);
  ctx.quadraticCurveTo(S * 0.51, S * 0.5, S * 0.5, 10);
  ctx.stroke();

  const pairs = 26;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const yBase = S - 16 - t * (S - 32);
    const span = (1 - Math.pow(Math.abs(t - 0.42) * 1.45, 1.35)) * (S * 0.44);
    const len = Math.max(22, span);
    for (const side of [-1, 1]) {
      const tipX = S * 0.5 + side * (len * (0.92 + rng() * 0.14));
      const tipY = yBase - len * (0.28 + rng() * 0.16);
      const ctrlX = S * 0.5 + side * len * 0.55;
      const ctrlY = yBase - len * 0.28;
      const lGrad = ctx.createLinearGradient(S * 0.5, yBase, tipX, tipY);
      lGrad.addColorStop(0, i % 3 === 0 ? "#4e8028" : "#5a8e2f");
      lGrad.addColorStop(0.7, "#6da638");
      lGrad.addColorStop(1, rng() < 0.25 ? "#9aa842" : "#77b23c");
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.moveTo(S * 0.5, yBase - 2.6);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 3.2, tipX, tipY);
      ctx.quadraticCurveTo(ctrlX, ctrlY + 2.2, S * 0.5, yBase + 2.6);
      ctx.closePath();
      ctx.fill();
    }
  }
  return c;
}

export function buildBarkMaps(): SurfaceMapSet {
  const S = 256;
  const rng = createRng(hashStr("sd_tropical_bark_v1"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);

  a.fillStyle = "#b4aea6";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.52);
  h.fillRect(0, 0, S, S);

  for (let i = 0; i < 160; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 36 + rng() * 110;
    const w = 1.5 + rng() * 4.0;
    const dark = rng() < 0.55;
    a.fillStyle = dark ? "rgba(68,62,54,0.28)" : "rgba(235,230,220,0.20)";
    a.fillRect(x, y, w, len);
    if (y + len > S) a.fillRect(x, y - S, w, len);

    setGray(h, dark ? 0.24 : 0.80);
    h.globalAlpha = 0.45;
    h.fillRect(x, y, w, len);
    if (y + len > S) h.fillRect(x, y - S, w, len);
    h.globalAlpha = 1.0;
  }

  for (let y = 12; y < S; y += 32) {
    a.fillStyle = "rgba(55,50,44,0.14)";
    a.fillRect(0, y + (rng() - 0.5) * 4, S, 2);
    setGray(h, 0.34);
    h.fillRect(0, y, S, 2);
  }

  fillNoiseSpeckle(a, S, S, 4200, rng, "rgba(45,40,35,0.12)", "rgba(245,240,232,0.10)", 2.2);
  fillNoiseSpeckle(h, S, S, 3600, rng, "rgba(90,90,90,0.34)", "rgba(195,195,195,0.32)", 2.0);

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.4),
  };
}
