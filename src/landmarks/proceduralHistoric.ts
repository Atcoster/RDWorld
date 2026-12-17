import * as THREE from "three";
import type { LandmarkSpec } from "./catalog.ts";
import { addBox, addCyl } from "./helpers.ts";

export interface ProceduralPalette {
  stoneCoral: THREE.MeshStandardMaterial;
  stoneWarm: THREE.MeshStandardMaterial;
  roseTrav: THREE.MeshStandardMaterial;
  whiteMarble: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  blueGlass: THREE.MeshStandardMaterial;
  tealGlass: THREE.MeshStandardMaterial;
  darkTrim: THREE.Material;
}

export function buildHistoricLandmarkGeometry(
  g: THREE.Group,
  lm: LandmarkSpec,
  pal: ProceduralPalette
): boolean {
  const { stoneCoral, stoneWarm, roseTrav, whiteMarble, concrete, terracotta, blueGlass, darkTrim } = pal;

  switch (lm.id) {
    case "catedral_primada": {
      addBox(g, 50, 12.5, 21, 0, 6.25, 0, stoneCoral);
      addBox(g, 52, 2.2, 22.5, 0, 13.4, 0, terracotta);
      addBox(g, 8, 15.5, 22.5, -22, 7.75, 0, stoneWarm);
      addBox(g, 8, 17, 7, -21, 8.5, 8.5, stoneCoral);
      addBox(g, 6.2, 3.2, 6.2, -21, 18.2, 8.5, stoneWarm);
      for (let x = -16; x <= 18; x += 8.5) {
        addBox(g, 1.8, 10, 2.4, x, 5, 11.2, stoneWarm);
        addBox(g, 1.8, 10, 2.4, x, 5, -11.2, stoneWarm);
      }
      addCyl(g, 2.4, 2.4, 0.6, 16, -26.1, 10.2, 0, darkTrim).rotation.z = Math.PI / 2;
      return true;
    }
    case "alcazar_de_colon": {
      addBox(g, 40, 11.5, 16, 0, 5.75, 0, stoneCoral);
      addBox(g, 41.5, 1.2, 17.5, 0, 12.1, 0, stoneWarm);
      for (let x = -17; x <= 17; x += 4.25) {
        addBox(g, 1.1, 11.5, 2.2, x, 5.75, 9.1, stoneWarm);
        addBox(g, 1.1, 11.5, 2.2, x, 5.75, -9.1, stoneWarm);
      }
      addBox(g, 40, 1.4, 2.6, 0, 6.0, 9.1, stoneWarm);
      addBox(g, 40, 1.4, 2.6, 0, 11.2, 9.1, stoneWarm);
      addBox(g, 40, 1.4, 2.6, 0, 6.0, -9.1, stoneWarm);
      addBox(g, 40, 1.4, 2.6, 0, 11.2, -9.1, stoneWarm);
      return true;
    }
    case "fortaleza_ozama": {
      addBox(g, 14, 18, 14, 0, 9, 0, stoneCoral);
      addBox(g, 15.2, 1.6, 15.2, 0, 18.6, 0, stoneWarm);
      for (let i = -6; i <= 6; i += 3) {
        addBox(g, 1.4, 1.4, 1.4, i, 20.0, 6.9, stoneCoral);
        addBox(g, 1.4, 1.4, 1.4, i, 20.0, -6.9, stoneCoral);
        addBox(g, 1.4, 1.4, 1.4, 6.9, 20.0, i, stoneCoral);
        addBox(g, 1.4, 1.4, 1.4, -6.9, 20.0, i, stoneCoral);
      }
      addBox(g, 36, 7.5, 3, 0, 3.75, 14, stoneWarm);
      addBox(g, 36, 7.5, 3, 0, 3.75, -14, stoneWarm);
      addBox(g, 3, 7.5, 28, 16.5, 3.75, 0, stoneWarm);
      addBox(g, 3, 7.5, 28, -16.5, 3.75, 0, stoneWarm);
      return true;
    }
    case "malecon": {
      addBox(g, 14, 1.2, 14, 0, 0.6, 0, stoneWarm);
      addBox(g, 9.5, 2.2, 9.5, 0, 2.3, 0, whiteMarble);
      addCyl(g, 1.4, 3.6, 32, 4, 0, 19.4, 0, whiteMarble).rotation.y = Math.PI / 4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.8, 4), whiteMarble);
      tip.position.set(0, 37.8, 0);
      tip.rotation.y = Math.PI / 4;
      tip.castShadow = true;
      g.add(tip);
      return true;
    }
    case "faro_a_colon": {
      addBox(g, 206, 9, 40, 0, 4.5, 0, concrete);
      addBox(g, 180, 9, 30, 0, 13.5, 0, concrete);
      addBox(g, 152, 8, 22, 0, 22, 0, stoneWarm);
      addBox(g, 124, 7, 15, 0, 29.5, 0, concrete);
      addBox(g, 38, 18, 66, -30, 9, 0, concrete);
      addBox(g, 28, 12, 54, -30, 22, 0, stoneWarm);
      return true;
    }
    case "palacio_nacional": {
      addBox(g, 88, 15, 42, 0, 7.5, 0, roseTrav);
      addBox(g, 90, 1.8, 44, 0, 15.8, 0, whiteMarble);
      addBox(g, 30, 2.4, 12, 0, 1.2, 24, whiteMarble);
      addBox(g, 26, 2.5, 7, 0, 14.5, 23, whiteMarble);
      for (let x = -10; x <= 10; x += 4) {
        addCyl(g, 0.65, 0.78, 12, 10, x, 8.2, 25, whiteMarble);
      }
      addCyl(g, 10.5, 11, 7.5, 20, 0, 20.2, 0, roseTrav);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(10.4, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        whiteMarble
      );
      dome.position.set(0, 23.8, 0);
      dome.castShadow = true;
      g.add(dome);
      addCyl(g, 2.0, 2.4, 4.5, 12, 0, 35.5, 0, whiteMarble);
      return true;
    }
    case "teatro_nacional": {
      addBox(g, 62, 2.2, 48, 0, 1.1, 0, whiteMarble);
      addBox(g, 52, 14, 34, 0, 9.2, -3, whiteMarble);
      addBox(g, 28, 22, 20, 0, 12, -11, stoneWarm);
      addBox(g, 60, 2.2, 44, 0, 16.5, 2, whiteMarble);
      for (let x = -24; x <= 24; x += 6) {
        addBox(g, 1.4, 14, 1.4, x, 9.2, 21, whiteMarble);
      }
      addBox(g, 48, 11, 1.2, 0, 8, 15, blueGlass);
      return true;
    }
    case "palacio_consistorial": {
      addBox(g, 40, 12.6, 36, 0, 6.3, 0, whiteMarble);
      addBox(g, 41.5, 1.2, 37.5, 0, 13.0, 0, stoneWarm);
      addBox(g, 5.6, 4.5, 5.6, 0, 15.6, 11.5, whiteMarble);
      addCyl(g, 2.2, 2.2, 2.8, 8, 0, 19.2, 11.5, stoneWarm);
      return true;
    }
    case "cafe_conde_penalba": {
      addBox(g, 16.5, 9.2, 13.5, 0, 4.6, 0, stoneWarm);
      addBox(g, 17.5, 0.8, 2.2, 0, 2.9, 7.6, terracotta);
      return true;
    }
    case "puerta_san_diego": {
      addBox(g, 19.5, 5.2, 3.2, 0, 2.6, 0, stoneCoral);
      addBox(g, 8.2, 7.6, 3.8, 0, 3.8, 0, stoneWarm);
      return true;
    }
    default:
      return false;
  }
}
