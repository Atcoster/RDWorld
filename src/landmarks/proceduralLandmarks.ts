import * as THREE from "three";
import { getPBRMaterials } from "../textures/index.ts";
import type { LandmarkSpec } from "./catalog.ts";
import { addBox, addCyl, makeMat } from "./helpers.ts";
import {
  buildHistoricLandmarkGeometry,
  type ProceduralPalette,
} from "./proceduralHistoric.ts";

function createProceduralPalette(): ProceduralPalette {
  const pbr = getPBRMaterials();
  return {
    stoneCoral: makeMat(0xd6c39c, 0.86, 0.02),
    stoneWarm: makeMat(0xe4d8be, 0.82, 0.03),
    roseTrav: makeMat(0xe6cfc2, 0.72, 0.04),
    whiteMarble: makeMat(0xedeae2, 0.58, 0.06),
    concrete: makeMat(0xc9c5bc, 0.84, 0.04),
    terracotta: makeMat(0x9e533c, 0.82, 0.02),
    blueGlass: makeMat(0x2a6694, 0.16, 0.65),
    tealGlass: makeMat(0x2d7b74, 0.22, 0.45),
    darkTrim: pbr.metalDark,
  };
}

export function buildProceduralLandmark(lm: LandmarkSpec): THREE.Group {
  const g = new THREE.Group();
  g.name = `fallback_${lm.id}`;
  const pal = createProceduralPalette();

  if (buildHistoricLandmarkGeometry(g, lm, pal)) {
    return g;
  }

  const pbr = getPBRMaterials();
  const { stoneWarm, whiteMarble, concrete, blueGlass, tealGlass, darkTrim } = pal;

  switch (lm.id) {
    case "estadio_quisqueya": {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(64, 58, 16, 28, 1, true),
        concrete
      );
      ring.position.set(0, 8, 0);
      ring.material.side = THREE.DoubleSide;
      ring.castShadow = true;
      g.add(ring);
      addBox(g, 82, 2.4, 22, 0, 19, -46, whiteMarble);
      const field = new THREE.Mesh(new THREE.CircleGeometry(56, 28), makeMat(0x2e6d36, 0.9, 0));
      field.rotation.x = -Math.PI / 2;
      field.position.y = 0.25;
      g.add(field);
      const lightMat = pbr.lamp;
      for (const [tx, tz] of [[-48, -42], [48, -42], [-52, 40], [52, 40]] as const) {
        addCyl(g, 0.6, 1.1, 32, 8, tx, 16, tz, darkTrim);
        addBox(g, 7, 3.2, 1.2, tx, 32, tz, lightMat);
      }
      break;
    }
    case "agora_mall": {
      addBox(g, 74, 18, 52, 0, 9, 0, stoneWarm);
      addBox(g, 64, 12, 54, 0, 8, 0, tealGlass);
      addBox(g, 78, 2.2, 56, 0, 19, 0, whiteMarble);
      addBox(g, 34, 4.5, 22, 0, 21.5, 4, tealGlass);
      break;
    }
    case "bluemall": {
      addBox(g, 56, 16, 48, 0, 8, 0, stoneWarm);
      addBox(g, 58, 1.8, 50, 0, 16.5, 0, whiteMarble);
      addBox(g, 32, 72, 26, -6, 36, -4, blueGlass);
      addBox(g, 33.4, 2.4, 27.4, -6, 72.5, -4, whiteMarble);
      addBox(g, 24, 1.2, 14, 10, 6.2, 26, darkTrim);
      break;
    }
    case "acropolis_center": {
      addBox(g, 54, 15, 44, 0, 7.5, 0, stoneWarm);
      addBox(g, 34, 58, 24, 0, 29, -4, stoneWarm);
      addBox(g, 26, 68, 22, 0, 34, -4, blueGlass);
      addBox(g, 28, 3, 24, 0, 69, -4, whiteMarble);
      break;
    }
    case "terminal_don_diego": {
      addBox(g, 102, 8.5, 22, 0, 4.25, 0, whiteMarble);
      addBox(g, 104, 1.2, 24, 0, 9.4, 0, concrete);
      addBox(g, 96, 6.0, 22.8, 0, 4.2, 0, blueGlass);
      break;
    }
    default: {
      const d = lm.dimensions || { width: 32, depth: 24, height: 18 };
      addBox(g, d.width * 0.85, d.height, d.depth * 0.85, 0, d.height * 0.5, 0, stoneWarm);
      break;
    }
  }
  return g;
}
