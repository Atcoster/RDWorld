import * as GeoSD from "../geo/index.ts";

export interface FlightStop {
  id: string;
  timeSec: number;
  titleEs: string;
  titleEn: string;
  subtitleEs: string;
  subtitleEn: string;
  x: number;
  z: number;
  alt: number;
  yaw: number;
  pitch: number;
  landmarkId?: string;
}

export const FLIGHT_DURATION_SEC = 84;

function lmPos(id: string, fallbackX: number, fallbackZ: number): { x: number; z: number } {
  const lm = GeoSD.getLandmarkById(id);
  if (lm?.world && Number.isFinite(lm.world.x) && Number.isFinite(lm.world.z)) {
    return { x: lm.world.x, z: lm.world.z };
  }
  return { x: fallbackX, z: fallbackZ };
}

let _cachedStops: readonly FlightStop[] | null = null;

export function getFlightStops(): readonly FlightStop[] {
  if (_cachedStops) return _cachedStops;
  const zc = lmPos("zona_colonial", 1510, -315);
  const cat = lmPos("catedral_primada", 1679, -328);
  const alc = lmPos("alcazar_de_colon", 1810, -825);
  const fort = lmPos("fortaleza_ozama", 1921, -346);
  const mal = lmPos("malecon", 640, 597);
  const pal = lmPos("palacio_nacional", 228, -506);
  const tea = lmPos("teatro_nacional", -1159, -91);
  const faro = lmPos("faro_a_colon", 3361, -949);
  const blue = lmPos("bluemall", -4306, -292);

  _cachedStops = [
    {
      id: "overview_start",
      timeSec: 0,
      titleEs: "Santo Domingo",
      titleEn: "Santo Domingo",
      subtitleEs: "Vista panorámica de la Ciudad Primada",
      subtitleEn: "Aerial overview of the First City of the Americas",
      x: zc.x + 80,
      z: zc.z - 40,
      alt: 360,
      yaw: 0.35,
      pitch: 0.72,
      landmarkId: "zona_colonial",
    },
    {
      id: "catedral",
      timeSec: 9,
      titleEs: "Catedral Primada y Parque Colón",
      titleEn: "Primate Cathedral & Columbus Park",
      subtitleEs: "Corazón histórico de 1512 sobre Calle El Conde",
      subtitleEn: "Historic 1512 heart along Calle El Conde",
      x: cat.x,
      z: cat.z - 22,
      alt: 120,
      yaw: -0.45,
      pitch: 0.56,
      landmarkId: "catedral_primada",
    },
    {
      id: "alcazar",
      timeSec: 18,
      titleEs: "Alcázar de Colón",
      titleEn: "Alcázar de Colón",
      subtitleEs: "Palacio virreinal frente a la Plaza de España",
      subtitleEn: "Viceroyal palace overlooking Plaza de España",
      x: alc.x,
      z: alc.z,
      alt: 115,
      yaw: 0.92,
      pitch: 0.54,
      landmarkId: "alcazar_de_colon",
    },
    {
      id: "fortaleza",
      timeSec: 27,
      titleEs: "Fortaleza Ozama y Puerto",
      titleEn: "Ozama Fortress & Riverfront",
      subtitleEs: "Torre del Homenaje y desembocadura del río Ozama",
      subtitleEn: "Torre del Homenaje above the Ozama River mouth",
      x: fort.x + 40,
      z: fort.z + 20,
      alt: 145,
      yaw: 1.38,
      pitch: 0.58,
      landmarkId: "fortaleza_ozama",
    },
    {
      id: "malecon",
      timeSec: 37,
      titleEs: "Malecón y Obelisco Macho",
      titleEn: "Malecón & Obelisco Macho",
      subtitleEs: "Avenida George Washington frente al mar Caribe",
      subtitleEn: "George Washington Avenue beside the Caribbean Sea",
      x: mal.x,
      z: mal.z,
      alt: 155,
      yaw: 0.55,
      pitch: 0.50,
      landmarkId: "malecon",
    },
    {
      id: "palacio",
      timeSec: 47,
      titleEs: "Palacio Nacional",
      titleEn: "National Palace",
      subtitleEs: "Arquitectura neoclásica de 1947 en Gazcue",
      subtitleEn: "1947 neoclassical landmark in Gazcue",
      x: pal.x,
      z: pal.z,
      alt: 165,
      yaw: -0.35,
      pitch: 0.56,
      landmarkId: "palacio_nacional",
    },
    {
      id: "teatro",
      timeSec: 57,
      titleEs: "Plaza de la Cultura y Teatro Nacional",
      titleEn: "Plaza of Culture & National Theatre",
      subtitleEs: "Centro cultural rodeado de jardines y museos",
      subtitleEn: "Cultural campus framed by gardens and museums",
      x: tea.x + 70,
      z: tea.z - 25,
      alt: 210,
      yaw: -0.82,
      pitch: 0.62,
      landmarkId: "teatro_nacional",
    },
    {
      id: "faro",
      timeSec: 66,
      titleEs: "Faro a Colón",
      titleEn: "Columbus Lighthouse",
      subtitleEs: "Monumento cruciforme en Santo Domingo Este",
      subtitleEn: "Cruciform monument in Santo Domingo Este",
      x: faro.x,
      z: faro.z,
      alt: 230,
      yaw: 0.48,
      pitch: 0.60,
      landmarkId: "faro_a_colon",
    },
    {
      id: "piantini",
      timeSec: 75,
      titleEs: "Piantini y BlueMall",
      titleEn: "Piantini & BlueMall",
      subtitleEs: "Torres contemporáneas sobre Winston Churchill",
      subtitleEn: "Modern financial skyline along Winston Churchill",
      x: blue.x,
      z: blue.z,
      alt: 220,
      yaw: -0.62,
      pitch: 0.58,
      landmarkId: "bluemall",
    },
    {
      id: "overview_end",
      timeSec: FLIGHT_DURATION_SEC,
      titleEs: "Zona Colonial",
      titleEn: "Colonial Zone",
      subtitleEs: "Regreso sobre el casco histórico",
      subtitleEn: "Returning over the historic waterfront",
      x: zc.x + 120,
      z: zc.z - 20,
      alt: 330,
      yaw: 0.28,
      pitch: 0.68,
      landmarkId: "zona_colonial",
    },
  ];
  return _cachedStops;
}
