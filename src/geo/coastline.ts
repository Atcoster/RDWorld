import { latLonToWorld } from "./projection.ts";
import type { CoastlinePoint, RioOzamaPoint } from "./types.ts";

const RAW_COASTLINE = [
  { lat: 18.4200, lon: -70.0150, name: "Costa Oeste / Haina" },
  { lat: 18.4205, lon: -69.9970, name: "Autopista 30 de Mayo Oeste" },
  { lat: 18.4232, lon: -69.9873, name: "Costa 30 de Mayo" },
  { lat: 18.4258, lon: -69.9800, name: "Costa Manresa" },
  { lat: 18.4260, lon: -69.9722, name: "Costa Mirador Oeste" },
  { lat: 18.4285, lon: -69.9646, name: "Costa Honduras" },
  { lat: 18.4307, lon: -69.9569, name: "Costa Mirador Sur" },
  { lat: 18.4325, lon: -69.9494, name: "Costa Atala" },
  { lat: 18.4353, lon: -69.9418, name: "Costa Feria / 30 de Mayo" },
  { lat: 18.4382, lon: -69.9340, name: "Costa Centro de los Héroes" },
  { lat: 18.4436, lon: -69.9265, name: "Malecón / Feria Ganadera" },
  { lat: 18.4531, lon: -69.9186, name: "Malecón / Hotel Jaragua Oeste" },
  { lat: 18.4564, lon: -69.9113, name: "Malecón / Av. Máximo Gómez" },
  { lat: 18.4596, lon: -69.9036, name: "Playa Güibia" },
  { lat: 18.4625, lon: -69.8961, name: "Malecón / Obelisco Macho Oeste" },
  { lat: 18.4640, lon: -69.8935, name: "Malecón / Obelisco Macho" },
  { lat: 18.4670, lon: -69.8885, name: "Playa Montesinos / Fuerte San Gil" },
  { lat: 18.4678, lon: -69.8842, name: "Punta Torrecilla Oeste / Zona Colonial" },
  { lat: 18.4660, lon: -69.8812, name: "Desembocadura Río Ozama (Oeste)" },
  { lat: 18.4648, lon: -69.8760, name: "Punta Torrecilla / Sans Soucí" },
  { lat: 18.4658, lon: -69.8730, name: "Avenida España / Sans Soucí" },
  { lat: 18.4675, lon: -69.8655, name: "Avenida España / Villa Duarte" },
  { lat: 18.4678, lon: -69.8520, name: "Avenida España / Los Tres Ojos Sur" },
  { lat: 18.4675, lon: -69.8385, name: "Avenida España Este" },
  { lat: 18.4668, lon: -69.8275, name: "Costa Las Américas" },
  { lat: 18.4645, lon: -69.8203, name: "Autopista Las Américas Oeste" },
  { lat: 18.4636, lon: -69.8093, name: "Costa Ensanche Isabelita" },
  { lat: 18.4650, lon: -69.7962, name: "Costa Los Frailes" },
  { lat: 18.4642, lon: -69.7744, name: "Costa Las Américas Este" },
  { lat: 18.4630, lon: -69.7600, name: "Costa Este" },
] as const;

export const COASTLINE_POINTS: readonly CoastlinePoint[] = Object.freeze(
  RAW_COASTLINE.map((pt) => {
    const w = latLonToWorld(pt.lat, pt.lon);
    return Object.freeze({ lat: pt.lat, lon: pt.lon, x: w.x, z: w.z, name: pt.name });
  })
);

const RAW_RIO_OZAMA = [
  { lat: 18.4655, lon: -69.8802, width: 280, name: "Boca del Ozama / Sans Soucí" },
  { lat: 18.4705, lon: -69.8805, width: 220, name: "Puerto de Santo Domingo" },
  { lat: 18.4745, lon: -69.8806, width: 195, name: "Frente a Fortaleza Ozama" },
  { lat: 18.4785, lon: -69.8810, width: 185, name: "Puente Flotante" },
  { lat: 18.4815, lon: -69.8818, width: 175, name: "Puente Ramón Matías Mella" },
  { lat: 18.4860, lon: -69.8798, width: 180, name: "Puentes Duarte y Juan Bosch" },
  { lat: 18.4930, lon: -69.8780, width: 170, name: "Río Ozama / Ensanche Ozama" },
  { lat: 18.5015, lon: -69.8785, width: 165, name: "Río Ozama / Los Mina" },
  { lat: 18.5080, lon: -69.8778, width: 165, name: "Puente Francisco del Rosario Sánchez" },
  { lat: 18.5165, lon: -69.8765, width: 155, name: "Río Ozama Norte" },
] as const;

export const RIO_OZAMA_POINTS: readonly RioOzamaPoint[] = Object.freeze(
  RAW_RIO_OZAMA.map((pt) => {
    const w = latLonToWorld(pt.lat, pt.lon);
    return Object.freeze({ lat: pt.lat, lon: pt.lon, x: w.x, z: w.z, width: pt.width, name: pt.name });
  })
);

/**
 * Sample the Caribbean Sea coastline world-Z coordinate for any world X.
 * Any point with z > getCoastlineZAtX(x) lies over the Caribbean Sea.
 */
export function getCoastlineZAtX(x: number): number {
  const pts = COASTLINE_POINTS;
  if (x <= pts[0].x) return pts[0].z;
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].z;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x || 1);
      return a.z + (b.z - a.z) * t;
    }
  }
  return pts[pts.length - 1].z;
}
