import * as THREE from "three";

export interface CockpitRigParts {
  cabFrame: THREE.Group;
  driverRig: THREE.Group;
  wheelPivot: THREE.Group;
  wiperL: THREE.Group;
  wiperR: THREE.Group;
  hoodMat: THREE.MeshPhysicalMaterial;
  wingMirrorMat: THREE.MeshPhysicalMaterial;
}

function addBox(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  mat: THREE.Material,
  rx = 0, ry = 0, rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function buildExteriorHoodAndWipers(
  cabFrame: THREE.Group,
  mirrorTex: THREE.Texture,
  hoodMat: THREE.MeshPhysicalMaterial,
  trimMat: THREE.Material,
  wingMirrorMat: THREE.MeshPhysicalMaterial
): { wiperL: THREE.Group; wiperR: THREE.Group } {
  addBox(cabFrame, 1.48, 0.04, 0.96, 0, -0.275, 1.48, hoodMat, 0.055, 0, 0);
  addBox(cabFrame, 0.56, 0.032, 0.92, 0, -0.252, 1.48, hoodMat, 0.055, 0, 0);
  addBox(cabFrame, 0.09, 0.04, 0.92, 0.68, -0.258, 1.48, hoodMat, 0.055, 0, 0);
  addBox(cabFrame, 0.09, 0.04, 0.92, -0.68, -0.258, 1.48, hoodMat, 0.055, 0, 0);

  const wiperL = new THREE.Group();
  wiperL.position.set(0.36, -0.192, 0.90);
  addBox(wiperL, 0.48, 0.018, 0.020, -0.22, 0.015, 0, trimMat, 0, 0, 0.09);
  const wiperR = new THREE.Group();
  wiperR.position.set(-0.12, -0.192, 0.90);
  addBox(wiperR, 0.46, 0.018, 0.020, -0.21, 0.015, 0, trimMat, 0, 0, 0.09);
  cabFrame.add(wiperL, wiperR);

  // Driver (+X) & passenger (-X) door sills + mirror arm + exterior wing mirror
  addBox(cabFrame, 0.09, 0.28, 0.88, 0.78, -0.31, 0.52, trimMat);
  addBox(cabFrame, 0.09, 0.28, 0.88, -0.72, -0.31, 0.52, trimMat);
  addBox(cabFrame, 0.14, 0.026, 0.036, 0.79, -0.145, 0.81, trimMat, 0, 0, 0.12);
  addBox(cabFrame, 0.14, 0.085, 0.09, 0.88, -0.13, 0.82, wingMirrorMat, 0, -0.20, 0);
  const sideGeo = new THREE.PlaneGeometry(0.118, 0.064);
  const sUv = sideGeo.attributes.uv;
  for (let i = 0; i < sUv.count; i++) sUv.setX(i, 1 - sUv.getX(i));
  const sideGlass = new THREE.Mesh(sideGeo, new THREE.MeshBasicMaterial({ map: mirrorTex }));
  sideGlass.position.set(0.88, -0.13, 0.772);
  sideGlass.rotation.y = Math.PI - 0.20;
  cabFrame.add(sideGlass);
  return { wiperL, wiperR };
}

function buildCabinShellAndMirror(
  cabFrame: THREE.Group,
  mirrorTex: THREE.Texture,
  infoTex: THREE.Texture,
  dashMat: THREE.Material,
  trimMat: THREE.Material,
  metalMat: THREE.Material,
  pillarMat: THREE.Material
): void {
  addBox(cabFrame, 1.56, 0.11, 0.34, 0, -0.26, 0.84, dashMat);
  addBox(cabFrame, 1.54, 0.24, 0.26, 0, -0.40, 0.78, trimMat);
  addBox(cabFrame, 1.66, 0.16, 0.72, 0, -0.48, 0.54, trimMat);
  addBox(cabFrame, 1.50, 0.016, 0.025, 0, -0.228, 0.67, metalMat);
  for (const vx of [-0.52, -0.14, 0.14, 0.52]) {
    addBox(cabFrame, 0.10, 0.036, 0.02, vx, -0.265, 0.67, trimMat);
  }

  // Center console, angled infotainment screen & gear shifter
  addBox(cabFrame, 0.28, 0.26, 0.52, 0.02, -0.39, 0.58, trimMat);
  addBox(cabFrame, 0.22, 0.142, 0.024, 0.02, -0.135, 0.71, trimMat, -0.10, -0.16, 0);
  const infoScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.198, 0.120), new THREE.MeshBasicMaterial({ map: infoTex }));
  infoScreen.position.set(0.024, -0.135, 0.696);
  infoScreen.rotation.set(0.10, Math.PI - 0.16, 0);
  cabFrame.add(infoScreen);

  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.11, 10), metalMat);
  stalk.position.set(0.02, -0.24, 0.56);
  stalk.rotation.x = 0.15;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), dashMat);
  knob.position.set(0.02, -0.19, 0.57);
  cabFrame.add(stalk, knob);

  // Left (+X) and right (-X) sculpted A-pillars visible inside 16:10 cockpit FOV
  addBox(cabFrame, 0.055, 0.64, 0.065, 0.71, 0.035, 0.76, pillarMat, -0.48, 0, 0.08);
  addBox(cabFrame, 0.055, 0.64, 0.065, -0.58, 0.035, 0.76, pillarMat, -0.48, 0, -0.08);

  // Roof headliner and dual sun visors
  addBox(cabFrame, 1.42, 0.055, 0.24, 0.06, 0.32, 0.56, pillarMat);
  addBox(cabFrame, 0.40, 0.085, 0.02, 0.38, 0.275, 0.64, pillarMat, 0.24, 0, 0);
  addBox(cabFrame, 0.40, 0.085, 0.02, -0.28, 0.275, 0.64, pillarMat, 0.24, 0, 0);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9eefc, transparent: true, opacity: 0.035, roughness: 0.05, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.66), glassMat);
  windshield.position.set(0.06, 0.03, 0.78);
  windshield.rotation.x = Math.PI - 0.48;
  cabFrame.add(windshield);

  // Top-center rear-view mirror placed cleanly in empty upper-center windshield gap
  addBox(cabFrame, 0.020, 0.075, 0.020, 0.14, 0.28, 0.72, trimMat, 0.28, 0, 0);
  const mirrorHousing = addBox(cabFrame, 0.21, 0.062, 0.022, 0.14, 0.225, 0.75, trimMat, 0, -0.08, 0);
  const mirrorGeo = new THREE.PlaneGeometry(0.194, 0.050);
  const uv = mirrorGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const mirrorMesh = new THREE.Mesh(mirrorGeo, new THREE.MeshBasicMaterial({ map: mirrorTex }));
  mirrorMesh.position.set(0, 0, -0.013);
  mirrorMesh.rotation.y = Math.PI;
  mirrorHousing.add(mirrorMesh);
}

function buildDriverWheelAndCluster(
  driverRig: THREE.Group,
  wheelPivot: THREE.Group,
  clusterTex: THREE.Texture,
  dashMat: THREE.Material,
  trimMat: THREE.Material,
  metalMat: THREE.Material
): void {
  addBox(driverRig, 0.34, 0.135, 0.13, 0, -0.112, 0.77, dashMat);
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.098), new THREE.MeshBasicMaterial({ map: clusterTex }));
  cluster.position.set(0, -0.112, 0.702);
  cluster.rotation.set(0.08, Math.PI, 0);
  driverRig.add(cluster);

  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.22, 14), trimMat);
  col.position.set(0, -0.262, 0.60);
  col.rotation.x = Math.PI / 2 - 0.24;
  driverRig.add(col);

  wheelPivot.position.set(0, -0.252, 0.49);
  wheelPivot.rotation.x = -0.24;
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x1e232a, roughness: 0.56, metalness: 0.14 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.42, metalness: 0.22 });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.015, 12, 32), leatherMat);
  const topBand = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.016, 10, 12, 0.22), accentMat);
  topBand.rotation.z = Math.PI * 0.5 - 0.11;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.044, 0.034, 18), leatherMat);
  hub.rotation.x = Math.PI / 2;
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.038, 16), metalMat);
  badge.rotation.x = Math.PI / 2;

  wheelPivot.add(rim, topBand, hub, badge);
  addBox(wheelPivot, 0.096, 0.020, 0.013, 0.066, -0.008, 0, metalMat, 0, 0, -0.08);
  addBox(wheelPivot, 0.096, 0.020, 0.013, -0.066, -0.008, 0, metalMat, 0, 0, 0.08);
  addBox(wheelPivot, 0.026, 0.098, 0.013, 0, -0.068, 0, metalMat);
  addBox(wheelPivot, 0.024, 0.052, 0.008, 0.078, 0.020, 0.022, metalMat);
  addBox(wheelPivot, 0.024, 0.052, 0.008, -0.078, 0.020, 0.022, metalMat);
  driverRig.add(wheelPivot);
}

export function buildCockpitRig(
  mirrorTex: THREE.Texture,
  clusterTex: THREE.Texture,
  infoTex: THREE.Texture
): CockpitRigParts {
  const cabFrame = new THREE.Group();
  const driverRig = new THREE.Group();
  const wheelPivot = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.86, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.72, metalness: 0.20 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8a95a3, roughness: 0.34, metalness: 0.78 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x262c35, roughness: 0.80, metalness: 0.10 });
  const hoodMat = new THREE.MeshPhysicalMaterial({ color: 0x2b3e52, roughness: 0.24, metalness: 0.36, clearcoat: 0.86, clearcoatRoughness: 0.14 });
  const wingMirrorMat = new THREE.MeshPhysicalMaterial({ color: 0x2b3e52, roughness: 0.24, metalness: 0.36, clearcoat: 0.86 });

  const { wiperL, wiperR } = buildExteriorHoodAndWipers(cabFrame, mirrorTex, hoodMat, trimMat, wingMirrorMat);
  buildCabinShellAndMirror(cabFrame, mirrorTex, infoTex, dashMat, trimMat, metalMat, pillarMat);
  buildDriverWheelAndCluster(driverRig, wheelPivot, clusterTex, dashMat, trimMat, metalMat);

  const cabLight = new THREE.PointLight(0xffeed8, 0.85, 2.2, 1.3);
  cabLight.position.set(0.15, 0.25, 0.42);
  cabFrame.add(cabLight);

  return { cabFrame, driverRig, wheelPivot, wiperL, wiperR, hoodMat, wingMirrorMat };
}
