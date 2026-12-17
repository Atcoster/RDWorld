import {
  createRng,
  drawSubtlePatches,
  fillNoiseSpeckle,
  getCtx,
  hashStr,
  heightCanvasToNormalCanvas,
  makeCanvas,
  setGray,
} from "./canvasHelpers.ts";
import type { SurfaceMapSet } from "./types.ts";

export function buildColonialArcadeMaps(): SurfaceMapSet {
  const S = 512;
  const rng = createRng(hashStr("sd_colonial_arcade_v1"));
  const aC = makeCanvas(S, S), a = getCtx(aC);
  const hC = makeCanvas(S, S), h = getCtx(hC);
  const rC = makeCanvas(S, S), r = getCtx(rC);
  const eC = makeCanvas(S, S), e = getCtx(eC);

  a.fillStyle = "#ede6d6";
  a.fillRect(0, 0, S, S);
  setGray(h, 0.62);
  h.fillRect(0, 0, S, S);
  setGray(r, 0.82);
  r.fillRect(0, 0, S, S);
  e.fillStyle = "#000000";
  e.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 64) {
    a.fillStyle = "rgba(48,36,24,0.055)";
    a.fillRect(0, y, S, 2);
    setGray(h, 0.50);
    h.fillRect(0, y, S, 2);
  }
  drawSubtlePatches(a, S, S, 20, rng, "rgba(110,82,48,0.06)", 22, 70);
  fillNoiseSpeckle(a, S, S, 4600, rng, "rgba(35,30,24,0.06)", "rgba(255,254,248,0.06)", 2.4);
  fillNoiseSpeckle(h, S, S, 3600, rng, "rgba(120,120,120,0.30)", "rgba(180,180,180,0.28)", 2.2);

  a.fillStyle = "#f5efe0";
  a.fillRect(0, 0, S, 28);
  setGray(h, 0.90);
  h.fillRect(0, 0, S, 28);
  const topSh = a.createLinearGradient(0, 28, 0, 56);
  topSh.addColorStop(0, "rgba(20,16,10,0.28)");
  topSh.addColorStop(1, "rgba(20,16,10,0)");
  a.fillStyle = topSh;
  a.fillRect(0, 28, S, 28);

  a.fillStyle = "#d2c7b2";
  a.fillRect(0, 478, S, 34);
  setGray(h, 0.82);
  h.fillRect(0, 478, S, 34);

  const archCenters = [132, 380];
  const archW = 160;
  const archR = archW * 0.5;
  const archTop = 74;
  const springY = archTop + archR;
  const doorBot = 492;

  for (let idx = 0; idx < archCenters.length; idx++) {
    const cx = archCenters[idx];
    const ax = cx - archR;

    a.fillStyle = "#f3efe6";
    a.beginPath();
    a.arc(cx, springY, archR + 18, Math.PI, 0);
    a.lineTo(ax + archW + 18, doorBot);
    a.lineTo(ax - 18, doorBot);
    a.closePath();
    a.fill();

    setGray(h, 0.86);
    h.beginPath();
    h.arc(cx, springY, archR + 18, Math.PI, 0);
    h.lineTo(ax + archW + 18, doorBot);
    h.lineTo(ax - 18, doorBot);
    h.closePath();
    h.fill();

    a.fillStyle = "#e6e0d2";
    a.fillRect(cx - 12, archTop - 22, 24, 24);
    setGray(h, 0.95);
    h.fillRect(cx - 12, archTop - 22, 24, 24);

    a.save();
    a.beginPath();
    a.arc(cx, springY, archR, Math.PI, 0);
    a.lineTo(ax + archW, doorBot);
    a.lineTo(ax, doorBot);
    a.closePath();
    a.clip();

    const bg = a.createLinearGradient(0, archTop, 0, doorBot);
    bg.addColorStop(0, "#1d262c");
    bg.addColorStop(0.45, "#2d251e");
    bg.addColorStop(1, "#181410");
    a.fillStyle = bg;
    a.fillRect(ax, archTop, archW, doorBot - archTop);

    a.strokeStyle = "#e8e2d4";
    a.lineWidth = 4;
    for (let ang = 0.25; ang < Math.PI; ang += Math.PI / 5) {
      a.beginPath();
      a.moveTo(cx, springY);
      a.lineTo(cx + Math.cos(ang) * archR, springY - Math.sin(ang) * archR);
      a.stroke();
    }
    a.fillStyle = "#e8e2d4";
    a.fillRect(ax, springY - 4, archW, 8);

    const leafW = archW * 0.44;
    for (const side of [0, 1]) {
      const lx = side === 0 ? ax + 6 : ax + archW - leafW - 6;
      a.fillStyle = "#5c3b28";
      a.fillRect(lx, springY + 6, leafW, doorBot - springY - 10);
      const px = lx + 10, py = springY + 22, pw = leafW - 20, ph = 150;
      a.fillStyle = "#263844";
      a.fillRect(px, py, pw, ph);
      a.fillStyle = "#e8e0cf";
      a.fillRect(px + pw * 0.5 - 1.5, py, 3, ph);
      a.fillRect(px, py + ph * 0.34, pw, 3);
      a.fillRect(px, py + ph * 0.68, pw, 3);
      a.strokeStyle = "#3f2618";
      a.lineWidth = 3;
      a.strokeRect(lx + 10, springY + 188, leafW - 20, 130);
    }

    a.fillStyle = "rgba(255, 210, 135, 0.14)";
    a.fillRect(ax + 12, archTop + 12, archW - 24, 240);
    a.restore();

    setGray(h, 0.18);
    h.beginPath();
    h.arc(cx, springY, archR, Math.PI, 0);
    h.lineTo(ax + archW, doorBot);
    h.lineTo(ax, doorBot);
    h.closePath();
    h.fill();

    setGray(r, 0.26);
    r.beginPath();
    r.arc(cx, springY, archR, Math.PI, 0);
    r.lineTo(ax + archW, springY + 180);
    r.lineTo(ax, springY + 180);
    r.closePath();
    r.fill();

    e.save();
    e.beginPath();
    e.arc(cx, springY, archR - 4, Math.PI, 0);
    e.lineTo(ax + archW - 4, doorBot - 6);
    e.lineTo(ax + 4, doorBot - 6);
    e.closePath();
    e.clip();
    e.fillStyle = "rgb(255, 208, 128)";
    e.fillRect(ax, archTop, archW, springY - archTop);
    for (const side of [0, 1]) {
      const lx = side === 0 ? ax + 6 : ax + archW - leafW - 6;
      e.fillStyle = "rgb(255, 214, 138)";
      e.fillRect(lx + 10, springY + 22, leafW - 20, 150);
    }
    e.fillStyle = "#000000";
    e.fillRect(ax, springY - 5, archW, 12);
    e.restore();
  }

  return {
    albedo: aC,
    normal: heightCanvasToNormalCanvas(hC, 2.7),
    roughness: rC,
    emissive: eC,
  };
}
