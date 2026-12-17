import * as THREE from "three";
import { getSharedAssets } from "./pedCatalog.ts";
import { hash01 } from "./pedConstants.ts";

export function buildKioskMesh(kind: string, seed: number): THREE.Group {
  const A = getSharedAssets();
  const G = A.kioskGeo;
  const M = A.kioskMat;
  const group = new THREE.Group();

  if (kind === "bench") {
    const seat = new THREE.Mesh(G.benchSeat, M.woodWarm);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(G.benchBack, M.woodWarm);
    back.position.set(0, 0.72, -0.20);
    back.rotation.x = -0.14;
    back.castShadow = true;
    const legL = new THREE.Mesh(G.benchLeg, M.ironDark);
    legL.position.set(-0.68, 0.22, 0);
    const legR = new THREE.Mesh(G.benchLeg, M.ironDark);
    legR.position.set(0.68, 0.22, 0);
    const bin = new THREE.Mesh(G.bin, M.ironDark);
    bin.position.set(1.22, 0.31, -0.05);
    group.add(seat, back, legL, legR, bin);
    return group;
  }

  const isFruit = kind === "frutas";
  const bodyMat = isFruit ? (hash01(seed + 7) < 0.5 ? M.cartTeal : M.woodWarm) : M.cartCream;

  const body = new THREE.Mesh(G.cartBody, bodyMat);
  body.position.y = 0.64;
  body.castShadow = true;
  body.receiveShadow = true;
  const counter = new THREE.Mesh(G.cartCounter, isFruit ? M.woodWarm : M.steel);
  counter.position.y = 1.05;
  counter.castShadow = true;
  group.add(body, counter);

  const w1 = new THREE.Mesh(G.wheel, M.rubber);
  w1.position.set(-0.48, 0.24, 0.45);
  const w2 = new THREE.Mesh(G.wheel, M.rubber);
  w2.position.set(-0.48, 0.24, -0.45);
  const leg1 = new THREE.Mesh(G.leg, M.ironDark);
  leg1.position.set(0.62, 0.21, 0.36);
  const leg2 = new THREE.Mesh(G.leg, M.ironDark);
  leg2.position.set(0.62, 0.21, -0.36);
  const handle = new THREE.Mesh(G.handle, M.ironDark);
  handle.position.set(0.88, 0.94, 0);
  group.add(w1, w2, leg1, leg2, handle);

  if (isFruit) {
    const fruitMats = [M.fruitMango, M.fruitLime, M.fruitPapaya, M.fruitCoco];
    for (let c = 0; c < 3; c++) {
      const cx = -0.46 + c * 0.46;
      const crate = new THREE.Mesh(G.crate, M.woodWarm);
      crate.position.set(cx, 1.15, 0.04);
      crate.rotation.x = 0.14;
      group.add(crate);
      const fm = fruitMats[(c + (seed & 3)) % fruitMats.length];
      for (let f = 0; f < 4; f++) {
        const fruit = new THREE.Mesh(G.fruit, fm);
        fruit.position.set(cx + (f % 2 === 0 ? -0.10 : 0.10), 1.24, -0.10 + Math.floor(f / 2) * 0.22);
        group.add(fruit);
      }
    }
  } else {
    const vitrine = new THREE.Mesh(G.glassCase, M.glass);
    vitrine.position.set(-0.22, 1.27, 0);
    group.add(vitrine);
    for (let e = 0; e < 3; e++) {
      const item = new THREE.Mesh(G.fruit, M.empanada);
      item.scale.set(1.4, 0.65, 1.0);
      item.position.set(-0.44 + e * 0.22, 1.15, 0);
      group.add(item);
    }
  }

  const pole = new THREE.Mesh(G.umbPole, M.steel);
  pole.position.set(0.15, 1.25, -0.25);
  const umbColors = [M.umbAmber, M.umbTeal, M.umbCoral];
  const canopy = new THREE.Mesh(G.umbCanopy, umbColors[Math.abs(seed) % umbColors.length]);
  canopy.position.set(0.15, 2.52, -0.25);
  canopy.castShadow = true;
  group.add(pole, canopy);
  return group;
}
