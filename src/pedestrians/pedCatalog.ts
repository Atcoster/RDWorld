import * as THREE from "three";

export interface PedSharedAssets {
  pedMat: THREE.MeshStandardMaterial;
  skinColors: number[];
  topColors: number[];
  businessTopColors: number[];
  businessBottomColors: number[];
  studentTopColors: number[];
  studentBottomColors: number[];
  workerTopColors: number[];
  bottomColors: number[];
  hairColors: number[];
  shoeColors: number[];
  packColors: number[];
  hatColors: number[];
  hardHatColors: number[];
  apronColor: number;
  shadowMat: THREE.MeshBasicMaterial;
  geo: Record<string, THREE.BufferGeometry>;
  kioskGeo: Record<string, THREE.BufferGeometry>;
  kioskMat: Record<string, THREE.MeshStandardMaterial>;
}

let _assets: PedSharedAssets | null = null;

function keepMat(color: number, roughness = 0.8, metalness = 0.04): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  m.userData.keep = true;
  return m;
}

export function getSharedAssets(): PedSharedAssets {
  if (_assets) return _assets;

  const pedMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });
  pedMat.userData.keep = true;

  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  shadowMat.userData.keep = true;

  const geo: Record<string, THREE.BufferGeometry> = {
    pelvis: new THREE.BoxGeometry(0.30, 0.15, 0.19),
    torsoM: new THREE.BoxGeometry(0.36, 0.43, 0.21),
    torsoF: new THREE.BoxGeometry(0.31, 0.40, 0.18),
    skirt: new THREE.CylinderGeometry(0.155, 0.21, 0.40, 8),
    collar: new THREE.CylinderGeometry(0.075, 0.095, 0.06, 8),
    head: new THREE.SphereGeometry(0.122, 10, 8),
    hairShort: new THREE.SphereGeometry(0.128, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairCurly: new THREE.DodecahedronGeometry(0.145, 0),
    hairAfro: new THREE.DodecahedronGeometry(0.168, 1),
    hairBun: new THREE.SphereGeometry(0.065, 8, 6),
    hairBraid: new THREE.CylinderGeometry(0.036, 0.028, 0.22, 6),
    hardHatCrown: new THREE.SphereGeometry(0.142, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hardHatBrim: new THREE.CylinderGeometry(0.162, 0.168, 0.022, 12),
    tie: new THREE.BoxGeometry(0.055, 0.26, 0.02),
    briefcase: new THREE.BoxGeometry(0.08, 0.24, 0.32),
    sleeve: new THREE.CylinderGeometry(0.052, 0.045, 0.22, 6),
    forearm: new THREE.CylinderGeometry(0.042, 0.035, 0.25, 6),
    hand: new THREE.SphereGeometry(0.038, 6, 5),
    thigh: new THREE.CylinderGeometry(0.068, 0.056, 0.41, 6),
    shin: new THREE.CylinderGeometry(0.054, 0.045, 0.39, 6),
    shoe: new THREE.BoxGeometry(0.095, 0.085, 0.22),
    backpack: new THREE.BoxGeometry(0.26, 0.34, 0.12),
    capCrown: new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    capBrim: new THREE.BoxGeometry(0.16, 0.02, 0.11),
    sunHatBrim: new THREE.CylinderGeometry(0.24, 0.26, 0.025, 12),
    sunHatCrown: new THREE.CylinderGeometry(0.12, 0.135, 0.09, 10),
    tote: new THREE.BoxGeometry(0.10, 0.24, 0.22),
    apron: new THREE.BoxGeometry(0.30, 0.36, 0.03),
    vest: new THREE.BoxGeometry(0.38, 0.36, 0.23),
    stripe: new THREE.BoxGeometry(0.392, 0.055, 0.242),
    belt: new THREE.BoxGeometry(0.33, 0.06, 0.21),
    badge: new THREE.BoxGeometry(0.055, 0.065, 0.02),
    cameraBody: new THREE.BoxGeometry(0.115, 0.075, 0.058),
    cameraLens: new THREE.CylinderGeometry(0.025, 0.028, 0.05, 8),
    helmet: new THREE.SphereGeometry(0.140, 10, 8),
    shadow: new THREE.CircleGeometry(0.42, 10),
  };
  geo.shadow.rotateX(-Math.PI / 2);
  geo.cameraLens.rotateX(Math.PI / 2);

  const kioskGeo: Record<string, THREE.BufferGeometry> = {
    cartBody: new THREE.BoxGeometry(1.55, 0.78, 0.88),
    cartCounter: new THREE.BoxGeometry(1.68, 0.07, 0.98),
    wheel: new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
    leg: new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6),
    handle: new THREE.CylinderGeometry(0.022, 0.022, 0.84, 6),
    crate: new THREE.BoxGeometry(0.42, 0.14, 0.56),
    fruit: new THREE.SphereGeometry(0.075, 7, 6),
    glassCase: new THREE.BoxGeometry(0.86, 0.36, 0.44),
    umbPole: new THREE.CylinderGeometry(0.032, 0.038, 2.35, 8),
    umbCanopy: new THREE.ConeGeometry(1.42, 0.44, 8),
    benchSeat: new THREE.BoxGeometry(1.75, 0.07, 0.46),
    benchBack: new THREE.BoxGeometry(1.75, 0.40, 0.06),
    benchLeg: new THREE.BoxGeometry(0.08, 0.44, 0.44),
    bin: new THREE.CylinderGeometry(0.19, 0.16, 0.62, 10),
  };
  kioskGeo.wheel.rotateX(Math.PI / 2);
  kioskGeo.handle.rotateX(Math.PI / 2);

  const kioskMat: Record<string, THREE.MeshStandardMaterial> = {
    woodWarm: keepMat(0x8e603b, 0.82),
    cartTeal: keepMat(0x2e7d78, 0.65),
    cartCream: keepMat(0xede4d0, 0.72),
    steel: keepMat(0xb5bcc4, 0.35, 0.65),
    ironDark: keepMat(0x24282e, 0.55, 0.45),
    rubber: keepMat(0x18191c, 0.88),
    glass: new THREE.MeshStandardMaterial({
      color: 0xd9eef5,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
    }),
    umbAmber: keepMat(0xd98a2b, 0.78),
    umbTeal: keepMat(0x2a7c82, 0.78),
    umbCoral: keepMat(0xc44c3d, 0.78),
    fruitMango: keepMat(0xe89b25, 0.55),
    fruitLime: keepMat(0x528f34, 0.62),
    fruitPapaya: keepMat(0xd9632c, 0.58),
    fruitCoco: keepMat(0x6b472a, 0.82),
    empanada: keepMat(0xd49a44, 0.68),
  };
  kioskMat.glass.userData.keep = true;

  _assets = {
    pedMat,
    skinColors: [0xe2b793, 0xd8a984, 0xc7926b, 0xb57c54, 0x9b6540, 0x7e4e2d, 0x5d3720, 0x462816],
    topColors: [
      0xf0ebe0, 0xe6ddc8, 0x3b7ea1, 0x2f7a73, 0x1f3d5c, 0xc85a44, 0xd68c3a,
      0xb03a48, 0x4d6b47, 0x323842, 0x7a6a8a, 0xd9c5a0, 0x2a5689, 0xd86b4a,
    ],
    businessTopColors: [0xf4f5f7, 0xdce6f2, 0xe8edf2, 0x243447, 0x353b44],
    businessBottomColors: [0x1c222b, 0x262e3a, 0x323740, 0x2c2520],
    studentTopColors: [0x8ab8dc, 0xf2f4f7, 0xd8c89e, 0x2b5e8e],
    studentBottomColors: [0x1f3252, 0x273b5e, 0x8f7e5c],
    workerTopColors: [0xd67428, 0xc8b634, 0x486478, 0x5a626b],
    bottomColors: [0x283a58, 0x4b6485, 0xa99776, 0x2b2d33, 0x202b3d, 0x485241, 0x47382e, 0x1d232b],
    hairColors: [0x14100e, 0x1e1612, 0x2c1e15, 0x3d291c, 0x1d1a18, 0x7a7672],
    shoeColors: [0x1e1f24, 0xebe8e0, 0x593d2b, 0x363a42, 0x7a5136],
    packColors: [0x263849, 0x6b2f2f, 0x354a36, 0x3a3a40, 0x1d4d7a],
    hatColors: [0xd6c08a, 0x1e3554, 0x8c2a2a, 0x2b2d30, 0xe6dec8],
    hardHatColors: [0xf0b822, 0xf2f4f6, 0xe86c1e],
    apronColor: 0xebe5d5,
    shadowMat,
    geo,
    kioskGeo,
    kioskMat,
  };
  return _assets;
}
