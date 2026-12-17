import type {
  HeroBuildingOverride,
  HeroLandmarkSpec,
  ParqueColonSpec,
  WaterfrontPromenadeSpec,
} from "./types.ts";

/**
 * OSM building IDs whose raw tile polygon represents a wall/ramp extrusion artifact
 * rather than a real roofed building.
 */
export const SUPPRESSED_BUILDING_IDS: Set<number> = new Set([316385775]);

export const WATERFRONT_PROMENADE_SPEC: Readonly<WaterfrontPromenadeSpec> = Object.freeze({
  replacedBuildingId: 316385775,
  tileKey: "4_-2",
  spine: Object.freeze([
    [1846.0, -534.0],
    [1845.5, -554.0],
    [1842.0, -578.0],
    [1814.5, -616.0],
    [1802.0, -642.0],
    [1793.5, -672.0],
    [1796.5, -700.0],
    [1804.5, -724.0],
    [1834.0, -764.0],
  ] as const),
  lowerTier: Object.freeze({ width: 5.4, minY: 0.0, maxY: 0.42 }),
  upperCurb: Object.freeze({ width: 1.4, minY: 0.42, maxY: 1.05 }),
});

export const HERO_LANDMARK_SPECS: readonly Readonly<HeroLandmarkSpec>[] = Object.freeze([
  Object.freeze({
    id: "palacio_consistorial",
    osmId: 316385780,
    name: "Palacio Consistorial",
    category: "historic",
    neighborhoodId: "zona_colonial",
    x: 1600.67,
    z: -371.50,
    rotationY: Math.PI + 0.31,
    scale: Object.freeze([0.90, 1.0, 0.88] as const),
    dimensions: Object.freeze({ width: 38.5, depth: 33.5, height: 22.0 }),
    exclusionRadius: 0,
    modelPath: "./assets/landmarks/palacio_consistorial.glb",
    spawnOffset: Object.freeze({ x: 24, z: -22 }),
    spawnFacing: Math.PI * 0.65,
    description: "Edificio neoclásico del siglo XVI–XX con torre del reloj y arcadas frente al Parque Colón.",
    provenance: "verified_osm",
  }),
  Object.freeze({
    id: "cafe_conde_penalba",
    osmId: 406993692,
    name: "Hotel Conde / Café Conde de Peñalba",
    category: "historic",
    neighborhoodId: "zona_colonial",
    x: 1632.00,
    z: -413.22,
    rotationY: 0.32,
    scale: Object.freeze([0.88, 1.0, 0.88] as const),
    dimensions: Object.freeze({ width: 17.0, depth: 14.0, height: 9.5 }),
    exclusionRadius: 0,
    modelPath: "./assets/landmarks/cafe_conde_penalba.glb",
    spawnOffset: Object.freeze({ x: -12, z: 12 }),
    spawnFacing: -Math.PI * 0.25,
    description: "Esquina histórica curva de El Conde y Arzobispo Meriño frente al Parque Colón.",
    provenance: "verified_osm",
  }),
  Object.freeze({
    id: "terminal_don_diego",
    osmId: 229191843,
    name: "Puerto Don Diego",
    category: "historic",
    neighborhoodId: "zona_colonial",
    x: 1896.95,
    z: -587.34,
    rotationY: -1.463,
    scale: Object.freeze([1.0, 1.0, 1.0] as const),
    dimensions: Object.freeze({ width: 105.0, depth: 32.0, height: 12.0 }),
    exclusionRadius: 0,
    modelPath: "./assets/landmarks/terminal_don_diego.glb",
    spawnOffset: Object.freeze({ x: -24, z: 0 }),
    spawnFacing: -Math.PI * 0.5,
    description: "Terminal marítima de cruceros y ferris sobre la margen occidental del río Ozama.",
    provenance: "verified_osm",
  }),
  Object.freeze({
    id: "puerta_san_diego",
    osmId: 316385801,
    name: "Fuerte de San Diego",
    category: "historic",
    neighborhoodId: "zona_colonial",
    x: 1867.93,
    z: -788.32,
    rotationY: Math.PI / 2,
    scale: Object.freeze([0.95, 1.0, 0.95] as const),
    dimensions: Object.freeze({ width: 20.0, depth: 6.5, height: 8.8 }),
    exclusionRadius: 0,
    modelPath: "./assets/landmarks/puerta_san_diego.glb",
    spawnOffset: Object.freeze({ x: 12, z: 0 }),
    spawnFacing: Math.PI * 0.5,
    description: "Puerta colonial de San Diego (Puerta de la Mar) y batería amurallada frente al Alcázar.",
    provenance: "verified_osm",
  }),
]);

export const HERO_BUILDING_OVERRIDES: Map<number, Readonly<HeroBuildingOverride>> = new Map(
  HERO_LANDMARK_SPECS.map((spec) => [
    spec.osmId,
    Object.freeze({
      landmarkId: spec.id,
      name: spec.name,
      modelPath: spec.modelPath,
      x: spec.x,
      z: spec.z,
      rotationY: spec.rotationY,
      scale: spec.scale,
      dimensions: spec.dimensions,
      suppressBoxMesh: true,
    }),
  ])
);

export const PARQUE_COLON_SPEC: Readonly<ParqueColonSpec> = Object.freeze({
  center: Object.freeze({ x: 1677.2, z: -387.4 }),
  perimeterPolygon: Object.freeze([
    [1636.5, -396.2],
    [1713.5, -407.0],
    [1718.0, -361.5],
    [1638.5, -346.5],
  ] as const),
  gateGapFraction: Object.freeze([0.40, 0.60] as const),
  railingModuleLength: 2.0,
  laurelTrees: Object.freeze([
    { x: 1647.5, z: -387.0, scale: 1.05, yaw: 0.4 },
    { x: 1649.0, z: -362.0, scale: 1.12, yaw: 1.9 },
    { x: 1665.0, z: -356.0, scale: 1.00, yaw: 3.1 },
    { x: 1692.0, z: -361.0, scale: 1.10, yaw: 4.5 },
    { x: 1706.5, z: -368.0, scale: 1.04, yaw: 2.3 },
    { x: 1705.0, z: -395.0, scale: 1.14, yaw: 5.2 },
    { x: 1689.0, z: -398.5, scale: 1.02, yaw: 0.9 },
    { x: 1664.0, z: -392.0, scale: 1.08, yaw: 2.7 },
    { x: 1656.5, z: -375.5, scale: 0.96, yaw: 1.2 },
    { x: 1697.5, z: -381.0, scale: 0.98, yaw: 4.0 },
  ]),
  pedestal: Object.freeze({
    baseSize: 5.2,
    midSize: 4.0,
    topSize: 2.7,
    shaftHeight: 2.95,
  }),
});
