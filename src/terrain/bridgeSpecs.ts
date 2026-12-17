import type { BridgeDeckSpec, EnrichedBridgeSpec, OverpassSpec } from "./types.ts";

export const BRIDGE_DECK_SPECS: readonly BridgeDeckSpec[] = Object.freeze([
  Object.freeze({
    id: "puente_flotante",
    name: "Puente Flotante",
    style: "floating_pontoon",
    ax: 1817.5, az: -1017.2, bx: 1988.7, bz: -1091.9,
    halfWid: 10.5, roadHalfWid: 7.0, walkWidth: 1.75,
    deckY: 1.45, rampMeters: 20.0, archSpan: false,
  }),
  Object.freeze({
    id: "puente_mella",
    name: "Puente Ramón Matías Mella",
    style: "arch_girder",
    ax: 1628.35, az: -1234.15, bx: 2000.55, bz: -1292.95,
    halfWid: 15.5, roadHalfWid: 12.6, walkWidth: 1.6,
    deckY: 15.5, rampMeters: 110.0, archSpan: true,
  }),
  Object.freeze({
    id: "puente_juan_bosch",
    name: "Puente Juan Bosch",
    style: "cable_stayed",
    ax: 1587.8, az: -1853.2, bx: 2268.75, bz: -1788.0,
    halfWid: 15.5, roadHalfWid: 11.4, walkWidth: 1.5,
    deckY: 22.0, rampMeters: 185.0, archSpan: true,
  }),
  Object.freeze({
    id: "puente_duarte",
    name: "Puente Duarte",
    style: "suspension",
    ax: 1493.8, az: -1824.0, bx: 2261.9, bz: -1760.7,
    halfWid: 15.0, roadHalfWid: 9.2, walkWidth: 1.5,
    deckY: 22.0, rampMeters: 200.0, archSpan: true,
  }),
  Object.freeze({
    id: "puente_sanchez",
    name: "Puente Francisco del Rosario Sánchez",
    style: "truss_girder",
    ax: 1810.4, az: -3849.4, bx: 2507.75, bz: -4356.3,
    halfWid: 15.0, roadHalfWid: 10.8, walkWidth: 1.5,
    deckY: 23.0, rampMeters: 210.0, archSpan: true,
  }),
]);

export const ENRICHED_BRIDGES: readonly EnrichedBridgeSpec[] = BRIDGE_DECK_SPECS.map((b) => {
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  return Object.freeze({
    ...b,
    cx: (b.ax + b.bx) * 0.5,
    cz: (b.az + b.bz) * 0.5,
    len,
    halfLen: len * 0.5,
    ux, uz,
    rx: -uz, rz: ux,
    yaw: Math.atan2(dx, dz),
    minX: Math.min(b.ax, b.bx) - b.halfWid - 6,
    maxX: Math.max(b.ax, b.bx) + b.halfWid + 6,
    minZ: Math.min(b.az, b.bz) - b.halfWid - 6,
    maxZ: Math.max(b.az, b.bz) + b.halfWid + 6,
  });
});

let enrichedOverpasses: readonly OverpassSpec[] = [];

export function getEnrichedBridgeSpecs(): readonly EnrichedBridgeSpec[] {
  return ENRICHED_BRIDGES;
}

export function getEnrichedOverpasses(): readonly OverpassSpec[] {
  return enrichedOverpasses;
}

export function registerUrbanOverpasses(list: any[] = []): void {
  if (!Array.isArray(list)) return;
  const out: OverpassSpec[] = [];
  for (const o of list) {
    const rawPts: Array<[number, number]> =
      Array.isArray(o?.pts) && o.pts.length >= 2
        ? o.pts.filter((p: any) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p: any) => [Number(p[0]), Number(p[1])])
        : Number.isFinite(o?.ax) && Number.isFinite(o?.az) && Number.isFinite(o?.bx) && Number.isFinite(o?.bz)
          ? [[Number(o.ax), Number(o.az)], [Number(o.bx), Number(o.bz)]]
          : [];
    if (rawPts.length < 2) continue;
    const halfWid = Number(o.halfWid) || 7.0;
    const segs: OverpassSpec["segs"][number][] = [];
    let cum = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < rawPts.length; i++) {
      const [px, pz] = rawPts[i];
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
      if (i + 1 < rawPts.length) {
        const [qx, qz] = rawPts[i + 1];
        const dx = qx - px, dz = qz - pz, sLen = Math.hypot(dx, dz);
        if (sLen < 0.5) continue;
        const ux = dx / sLen, uz = dz / sLen;
        segs.push(Object.freeze({ ax: px, az: pz, bx: qx, bz: qz, ux, uz, rx: -uz, rz: ux, len: sLen, cumStart: cum }));
        cum += sLen;
      }
    }
    if (!segs.length || cum < 10) continue;
    const first = rawPts[0], last = rawPts[rawPts.length - 1];
    const cdx = last[0] - first[0], cdz = last[1] - first[1], cLen = Math.hypot(cdx, cdz) || 1;
    out.push(Object.freeze({
      id: o.id || "overpass",
      name: o.name || "Elevado",
      ax: first[0], az: first[1], bx: last[0], bz: last[1],
      pts: rawPts,
      segs,
      len: cum,
      ux: cdx / cLen, uz: cdz / cLen, rx: -cdz / cLen, rz: cdx / cLen,
      halfWid,
      deckHeightAboveGround: Number(o.deckHeightAboveGround) || 5.5,
      rampMeters: Number(o.rampMeters) || 45.0,
      minX: minX - halfWid - 6, maxX: maxX + halfWid + 6,
      minZ: minZ - halfWid - 6, maxZ: maxZ + halfWid + 6,
    }));
  }
  enrichedOverpasses = out;
}
