import * as THREE from "three";
import { getCtx, makeCanvas } from "./canvasHelpers.ts";
import type { StorefrontSignEntry } from "./types.ts";

interface SignPalette {
  bg: string;
  border: string;
  text: string;
  accent: string;
}

const SIGN_PALETTES: Record<string, SignPalette> = {
  cafe:       { bg: "#5d261b", border: "#e4c288", text: "#fff7e8", accent: "#c98b32" },
  restaurant: { bg: "#7a241b", border: "#f2d6a8", text: "#fff9ef", accent: "#d4983a" },
  hotel:      { bg: "#1b334e", border: "#d8be80", text: "#f7f3e8", accent: "#c9a75a" },
  pharmacy:   { bg: "#135a43", border: "#e8f2ec", text: "#ffffff", accent: "#39a87a" },
  bank:       { bg: "#143764", border: "#dbe4f0", text: "#ffffff", accent: "#3b76bd" },
  shop:       { bg: "#2c3d46", border: "#e6d8be", text: "#f8f4ec", accent: "#b88a4a" },
  colonial:   { bg: "#3a2e25", border: "#dfc89a", text: "#f8efe0", accent: "#b88d48" },
};

/**
 * Generates a <= 512x512 storefront signage & street-number plaque atlas for a tile.
 * Packs up to 16 crisp 256x64 signboard slots (2 cols x 8 rows) into ONE CanvasTexture
 * so all verified OSM storefront banners in a tile render in a single draw call.
 */
export function makeStorefrontSignAtlas(entries: StorefrontSignEntry[]): THREE.CanvasTexture {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = getCtx(c);

  const cols = 2;
  const rows = 8;
  const slotW = S / cols;
  const slotH = S / rows;

  ctx.fillStyle = "#26282a";
  ctx.fillRect(0, 0, S, S);

  const count = Math.min(cols * rows, entries.length);
  for (let i = 0; i < count; i++) {
    const entry = entries[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const sx = col * slotW;
    const sy = row * slotH;

    const pal = (entry.palette && SIGN_PALETTES[entry.palette]) || SIGN_PALETTES.shop;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(sx + 2, sy + 2, slotW - 4, slotH - 4);

    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx + 6, sy + 6, slotW - 12, slotH - 12);

    ctx.fillStyle = pal.accent;
    ctx.fillRect(sx + 10, sy + 10, 8, slotH - 20);

    const text = String(entry.label || "").trim().slice(0, 26);
    const sub = String(entry.sublabel || "").trim().slice(0, 24);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (sub) {
      const fSize = text.length > 18 ? 14 : text.length > 13 ? 16 : 18;
      ctx.font = `700 ${fSize}px Georgia, "Times New Roman", serif`;
      ctx.fillText(text, sx + slotW * 0.5 + 4, sy + 24, slotW - 32);
      ctx.fillStyle = pal.border;
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.fillText(sub, sx + slotW * 0.5 + 4, sy + 45, slotW - 32);
    } else {
      const fSize = text.length > 18 ? 15 : text.length > 13 ? 17 : 19;
      ctx.font = `700 ${fSize}px Georgia, "Times New Roman", serif`;
      ctx.fillText(text, sx + slotW * 0.5 + 4, sy + slotH * 0.5, slotW - 30);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
