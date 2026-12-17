import * as THREE from "three";
import { mergeGeometries } from "../../utils/BufferGeometryUtils.js";

export const propGeo: Record<string, any> = {};

function keepG<T extends THREE.BufferGeometry>(g: T): T {
  g.userData = { ...(g.userData || {}), keep: true };
  return g;
}

function keepM<T extends THREE.Material>(m: T): T {
  m.userData = { ...(m.userData || {}), keep: true };
  return m;
}

export function getPropGeo(): Record<string, any> {
  if (propGeo.ready) return propGeo;

  propGeo.trunk = keepG(new THREE.CylinderGeometry(0.14, 0.25, 2.3, 6));
  propGeo.trunk.translate(0, 1.15, 0);
  propGeo.crown = keepG(new THREE.DodecahedronGeometry(1.75, 1));
  propGeo.crown.scale(1.15, 0.88, 1.15);
  propGeo.crown.translate(0, 3.6, 0);

  propGeo.palmTrunk = keepG(new THREE.CylinderGeometry(0.14, 0.24, 6.8, 7));
  propGeo.palmTrunk.translate(0, 3.4, 0);
  propGeo.palmCrownshaft = keepG(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 6));
  propGeo.palmCrownshaft.translate(0, 7.1, 0);
  const frondGeo = new THREE.PlaneGeometry(1.45, 3.4, 1, 4);
  frondGeo.rotateX(Math.PI / 2);
  frondGeo.translate(0, 0, 1.7);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const zf = fPos.getZ(i);
    const t = Math.max(0, Math.min(1, zf / 3.4));
    fPos.setY(i, fPos.getY(i) + Math.sin(t * Math.PI) * 0.18 - t * t * 0.42);
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  propGeo.frond = keepG(frondGeo);

  const sLobeA = new THREE.DodecahedronGeometry(0.62, 1);
  sLobeA.scale(1.15, 0.78, 1.15);
  sLobeA.translate(0, 0.42, 0);
  const sLobeB = new THREE.DodecahedronGeometry(0.46, 1);
  sLobeB.scale(1.1, 0.75, 1.1);
  sLobeB.translate(0.42, 0.32, 0.22);
  const sLobeC = new THREE.DodecahedronGeometry(0.42, 1);
  sLobeC.scale(1.05, 0.72, 1.05);
  sLobeC.translate(-0.38, 0.28, -0.24);
  propGeo.shrub = keepG(mergeGeometries([sLobeA, sLobeB, sLobeC]));

  propGeo.pole = keepG(new THREE.CylinderGeometry(0.06, 0.11, 7.6, 6));
  propGeo.pole.translate(0, 3.8, 0);
  propGeo.lampArm = keepG(new THREE.BoxGeometry(0.08, 0.08, 1.5));
  propGeo.lampArm.translate(0, 7.45, 0.72);
  propGeo.lampHead = keepG(new THREE.BoxGeometry(0.32, 0.12, 0.52));
  propGeo.lampHead.translate(0, 7.38, 1.42);

  propGeo.manhole = keepG(new THREE.CircleGeometry(0.42, 10));
  propGeo.manhole.rotateX(-Math.PI / 2);
  propGeo.drain = keepG(new THREE.PlaneGeometry(0.75, 0.42));
  propGeo.drain.rotateX(-Math.PI / 2);

  propGeo.tinacoBody = keepG(new THREE.CylinderGeometry(0.54, 0.58, 1.32, 10));
  propGeo.tinacoBody.translate(0, 1.06, 0);
  propGeo.tinacoStand = keepG(new THREE.BoxGeometry(0.95, 0.42, 0.95));
  propGeo.tinacoStand.translate(0, 0.21, 0);
  propGeo.acBox = keepG(new THREE.BoxGeometry(0.95, 0.68, 0.42));
  propGeo.acBox.translate(0, 0.34, 0);
  propGeo.bulkhead = keepG(new THREE.BoxGeometry(3.2, 2.5, 3.8));
  propGeo.bulkhead.translate(0, 1.25, 0);
  propGeo.antennaMast = keepG(new THREE.CylinderGeometry(0.03, 0.045, 3.4, 5));
  propGeo.antennaMast.translate(0, 1.7, 0);
  propGeo.antennaCross = keepG(new THREE.BoxGeometry(1.1, 0.04, 0.04));
  propGeo.antennaCross.translate(0, 2.85, 0);

  propGeo.tlMast = keepG(new THREE.CylinderGeometry(0.09, 0.13, 6.0, 6));
  propGeo.tlMast.translate(0, 3.0, 0);
  propGeo.tlArm = keepG(new THREE.BoxGeometry(3.8, 0.12, 0.12));
  propGeo.tlArm.translate(1.85, 5.75, 0);
  propGeo.tlBox = keepG(new THREE.BoxGeometry(0.36, 1.05, 0.32));
  propGeo.tlBox.translate(3.2, 5.45, 0);
  propGeo.tlRed = keepG(new THREE.CircleGeometry(0.11, 8));
  propGeo.tlRed.translate(3.2, 5.75, 0.17);
  propGeo.tlYel = keepG(new THREE.CircleGeometry(0.11, 8));
  propGeo.tlYel.translate(3.2, 5.45, 0.17);
  propGeo.tlGrn = keepG(new THREE.CircleGeometry(0.11, 8));
  propGeo.tlGrn.translate(3.2, 5.15, 0.17);

  propGeo.signPole = keepG(new THREE.CylinderGeometry(0.04, 0.045, 3.1, 6));
  propGeo.signPole.translate(0, 1.55, 0);
  propGeo.signPlaque = keepG(new THREE.BoxGeometry(1.18, 0.32, 0.05));

  propGeo.bump = keepG(new THREE.BoxGeometry(1.0, 0.085, 0.72));
  propGeo.bump.translate(0, 0.042, 0);

  propGeo.colLampBase = keepG(new THREE.CylinderGeometry(0.11, 0.18, 0.75, 8));
  propGeo.colLampBase.translate(0, 0.375, 0);
  propGeo.colLampPost = keepG(new THREE.CylinderGeometry(0.055, 0.085, 2.75, 8));
  propGeo.colLampPost.translate(0, 2.12, 0);
  propGeo.colLampLantern = keepG(new THREE.CylinderGeometry(0.22, 0.15, 0.42, 6));
  propGeo.colLampLantern.translate(0, 3.72, 0);
  propGeo.colLampCap = keepG(new THREE.ConeGeometry(0.26, 0.22, 6));
  propGeo.colLampCap.translate(0, 4.02, 0);

  propGeo.bollardPost = keepG(new THREE.CylinderGeometry(0.095, 0.115, 0.78, 10));
  propGeo.bollardPost.translate(0, 0.39, 0);
  propGeo.bollardKnob = keepG(new THREE.SphereGeometry(0.11, 10, 8));
  propGeo.bollardKnob.translate(0, 0.80, 0);

  propGeo.cafePole = keepG(new THREE.CylinderGeometry(0.03, 0.035, 2.30, 6));
  propGeo.cafePole.translate(0, 1.15, 0);
  propGeo.cafeCanopy = keepG(new THREE.ConeGeometry(1.18, 0.44, 8));
  propGeo.cafeCanopy.translate(0, 2.38, 0);
  propGeo.cafeTableTop = keepG(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10));
  propGeo.cafeTableTop.translate(0, 0.74, 0);
  propGeo.cafeChairL = keepG(new THREE.BoxGeometry(0.40, 0.06, 0.40));
  propGeo.cafeChairL.translate(-0.68, 0.44, 0);
  propGeo.cafeChairR = keepG(new THREE.BoxGeometry(0.40, 0.06, 0.40));
  propGeo.cafeChairR.translate(0.68, 0.44, 0);

  propGeo.benchLegs = keepG(new THREE.BoxGeometry(1.56, 0.40, 0.42));
  propGeo.benchLegs.translate(0, 0.20, 0);
  propGeo.benchSeat = keepG(new THREE.BoxGeometry(1.80, 0.08, 0.48));
  propGeo.benchSeat.translate(0, 0.44, 0);
  propGeo.benchBack = keepG(new THREE.BoxGeometry(1.80, 0.36, 0.07));
  propGeo.benchBack.translate(0, 0.68, -0.20);

  propGeo.crownshaftMat = keepM(new THREE.MeshStandardMaterial({ color: 0x457d39, roughness: 0.74 }));
  propGeo.drainMat = keepM(new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.6, metalness: 0.55 }));
  propGeo.tlRedMat = keepM(new THREE.MeshBasicMaterial({ color: 0x161214 }));
  propGeo.tlYelMat = keepM(new THREE.MeshBasicMaterial({ color: 0x161510 }));
  propGeo.tlGrnMat = keepM(new THREE.MeshBasicMaterial({ color: 0x101612 }));
  propGeo.bumpMat = keepM(new THREE.MeshStandardMaterial({ color: 0xd9a828, roughness: 0.72, metalness: 0.05 }));
  propGeo.bulkheadMat = keepM(new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.88, metalness: 0.02 }));
  propGeo.cafeCanopyMat = keepM(new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide }));
  propGeo.benchWoodMat = keepM(new THREE.MeshStandardMaterial({ color: 0x6f4729, roughness: 0.84, metalness: 0.02 }));

  propGeo.ready = true;
  return propGeo;
}
