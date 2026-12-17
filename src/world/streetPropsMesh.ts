import * as THREE from "three";
import { getPBRMaterials, sharedMaterials } from "../textures/index.ts";
import { getPropGeo } from "./propFallbackGeo.ts";
import { buildGLBInstancedGroup, finalizeInstancedMesh, registerPropMeshes } from "./propInstancing.ts";
import { buildManholesAndDrains, buildRooftopPropsMeshes } from "./rooftopPropsMesh.ts";
import { buildColonialLampsMesh, buildPolesAndCablesMesh, buildTrafficLightsMesh } from "./streetLampMesh.ts";
import { buildNightLightPoolsMesh } from "./streetLampNight.ts";
import type { ParsedTile } from "./tileBinaryParser.ts";
import { buildProceduralShadeTrees, buildTropicalShrubs } from "./vegetation.ts";
import { buildProceduralPalms } from "./vegetationPalms.ts";
import type { PropData, PropItem } from "./worldTypes.ts";

function buildVegetationMeshes(
  propData: PropData, tile: ParsedTile, useGLB: boolean,
  G: Record<string, any>, shared: Record<string, any>,
  alwaysVisible: THREE.Group, detailVisible: THREE.Group, propMeshes: Map<string, THREE.InstancedMesh[]>
): void {
  const trees: Array<[string, string, PropItem[], () => THREE.Object3D]> = [
    ["royalPalms", "palm_royal", propData.royalPalms, () => buildProceduralPalms(propData.royalPalms, G, shared, 1.0)],
    ["coconutPalms", "palm_coconut", propData.coconutPalms, () => buildProceduralPalms(propData.coconutPalms, G, shared, 0.85)],
    ["streetTrees", "street_tree", propData.streetTrees, () => buildProceduralShadeTrees(propData.streetTrees, G, shared, tile.tx, 1.0, 0.26)],
    ["tropicalTrees", "tree_tropical", propData.tropicalTrees, () => buildProceduralShadeTrees(propData.tropicalTrees, G, shared, tile.tx + 97, 1.25, 0.29)],
    ["colonialOaks", "colonial_tree_oak", propData.colonialOaks, () => buildProceduralShadeTrees(propData.colonialOaks, G, shared, tile.tx + 211, 1.15, 0.28)],
  ];
  for (const [propKey, glbKey, items, fallback] of trees) {
    if (!items || !items.length) continue;
    const node = (useGLB ? buildGLBInstancedGroup(glbKey, items, true) : null) || fallback();
    alwaysVisible.add(node);
    registerPropMeshes(propMeshes, propKey, node);
  }
  if (propData.shrubs && propData.shrubs.length) {
    const shNode = buildTropicalShrubs(propData.shrubs, G, tile.tx);
    detailVisible.add(shNode);
    registerPropMeshes(propMeshes, "shrubs", shNode);
  }
}

function buildBollardsAndCafes(
  propData: PropData, useGLB: boolean, G: Record<string, any>, pbr: Record<string, any>,
  detailVisible: THREE.Group, propMeshes: Map<string, THREE.InstancedMesh[]>, dummy: THREE.Object3D
): void {
  if (propData.bollards && propData.bollards.length) {
    const glbMesh = useGLB ? buildGLBInstancedGroup("bollard", propData.bollards, false) : null;
    if (glbMesh) {
      detailVisible.add(glbMesh);
      registerPropMeshes(propMeshes, "bollards", glbMesh);
    } else {
      const n = propData.bollards.length;
      const post = new THREE.InstancedMesh(G.bollardPost, pbr.metalDark, n);
      const knob = new THREE.InstancedMesh(G.bollardKnob, pbr.metalDark, n);
      post.castShadow = false;
      for (let i = 0; i < n; i++) {
        const it = propData.bollards[i];
        dummy.position.set(it.x, it.y || 0, it.z);
        dummy.rotation.set(0, it.yaw || 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        post.setMatrixAt(i, dummy.matrix);
        knob.setMatrixAt(i, dummy.matrix);
      }
      finalizeInstancedMesh(post);
      finalizeInstancedMesh(knob);
      registerPropMeshes(propMeshes, "bollards", post);
      registerPropMeshes(propMeshes, "bollards", knob);
      detailVisible.add(post, knob);
    }
  }
  if (propData.cafeUmbrellas && propData.cafeUmbrellas.length && useGLB) {
    const glbMesh = buildGLBInstancedGroup("cafe_umbrella_set", propData.cafeUmbrellas, true);
    if (glbMesh) { detailVisible.add(glbMesh); registerPropMeshes(propMeshes, "cafeUmbrellas", glbMesh); }
  }
  if (propData.cafeTerraces && propData.cafeTerraces.length) {
    const glbMesh = useGLB ? buildGLBInstancedGroup("cafe_terrace", propData.cafeTerraces, true) : null;
    if (glbMesh) {
      detailVisible.add(glbMesh);
      registerPropMeshes(propMeshes, "cafeTerraces", glbMesh);
    } else {
      const n = propData.cafeTerraces.length;
      const parts = [
        new THREE.InstancedMesh(G.cafePole, pbr.metalDark, n),
        new THREE.InstancedMesh(G.cafeCanopy, G.cafeCanopyMat, n),
        new THREE.InstancedMesh(G.cafeTableTop, G.benchWoodMat, n),
        new THREE.InstancedMesh(G.cafeChairL, G.benchWoodMat, n),
        new THREE.InstancedMesh(G.cafeChairR, G.benchWoodMat, n),
      ];
      parts[1].castShadow = parts[2].castShadow = true;
      for (let i = 0; i < n; i++) {
        const it = propData.cafeTerraces[i];
        dummy.position.set(it.x, it.y || 0, it.z);
        dummy.rotation.set(0, it.yaw || 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        for (const m of parts) m.setMatrixAt(i, dummy.matrix);
      }
      for (const m of parts) { finalizeInstancedMesh(m); registerPropMeshes(propMeshes, "cafeTerraces", m); }
      detailVisible.add(...parts);
    }
  }
}

export function buildPropsMeshes(
  propData: PropData,
  tile: ParsedTile,
  useGLB: boolean,
  includeLamps = true
): {
  alwaysVisible: THREE.Group;
  detailVisible: THREE.Group;
  microVisible: THREE.Group;
  lampsAndCables: THREE.Group | null;
  propMeshes: Map<string, THREE.InstancedMesh[]>;
} {
  const G = getPropGeo();
  const pbr = getPBRMaterials();
  const shared = sharedMaterials();
  const alwaysVisible = new THREE.Group();
  const detailVisible = new THREE.Group();
  const microVisible = new THREE.Group();
  const propMeshes = new Map<string, THREE.InstancedMesh[]>();
  const dummy = new THREE.Object3D();

  buildVegetationMeshes(propData, tile, useGLB, G, shared, alwaysVisible, detailVisible, propMeshes);
  buildTrafficLightsMesh(propData.trafficLights, useGLB, G, pbr, alwaysVisible, dummy);
  buildColonialLampsMesh(propData.colonialLamps, useGLB, G, pbr, detailVisible, propMeshes, dummy);
  buildBollardsAndCafes(propData, useGLB, G, pbr, detailVisible, propMeshes, dummy);

  if (propData.plazaBenches && propData.plazaBenches.length) {
    const n = propData.plazaBenches.length;
    const legs = new THREE.InstancedMesh(G.benchLegs, pbr.metalDark, n);
    const seat = new THREE.InstancedMesh(G.benchSeat, G.benchWoodMat, n);
    const back = new THREE.InstancedMesh(G.benchBack, G.benchWoodMat, n);
    seat.castShadow = back.castShadow = true;
    for (let i = 0; i < n; i++) {
      const it = propData.plazaBenches[i];
      dummy.position.set(it.x, it.y || 0, it.z);
      dummy.rotation.set(0, it.yaw || 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      legs.setMatrixAt(i, dummy.matrix); seat.setMatrixAt(i, dummy.matrix); back.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [legs, seat, back]) { finalizeInstancedMesh(m); registerPropMeshes(propMeshes, "plazaBenches", m); }
    detailVisible.add(legs, seat, back);
  }

  if (useGLB) {
    if (propData.historicRailings && propData.historicRailings.length) {
      const glbMesh = buildGLBInstancedGroup("historic_railing", propData.historicRailings, false);
      if (glbMesh) detailVisible.add(glbMesh);
    }
    const microProps: Array<[string, string, PropItem[], boolean]> = [
      ["trashBins", "trash_bin", propData.trashBins, false],
      ["hydrants", "hydrant", propData.hydrants, false],
      ["parkedMotos", "parked_moto", propData.parkedMotos, true],
      ["streetBarriers", "street_barrier", propData.streetBarriers, false],
      ["utilityBoxes", "utility_box", propData.utilityBoxes, false],
      ["busStops", "bus_stop_shelter", propData.busStops, true],
      ["marketStalls", "market_stall", propData.marketStalls, true],
    ];
    for (const [propKey, assetKey, items, castSh] of microProps) {
      if (!items || !items.length) continue;
      const glbMesh = buildGLBInstancedGroup(assetKey, items, castSh);
      if (glbMesh) { microVisible.add(glbMesh); registerPropMeshes(propMeshes, propKey, glbMesh); }
    }
  }

  buildRooftopPropsMeshes(propData.roofProps, useGLB, G, pbr, detailVisible, microVisible, dummy);
  buildManholesAndDrains(propData, useGLB, G, shared, microVisible, propMeshes, dummy);
  let lampsAndCables = includeLamps ? buildPolesAndCablesMesh(propData.poles, G, pbr, shared, propMeshes, dummy) : null;
  if (includeLamps) {
    const nightPools = buildNightLightPoolsMesh(propData.poles, propData.colonialLamps, dummy);
    if (nightPools) {
      if (!lampsAndCables) lampsAndCables = new THREE.Group();
      lampsAndCables.add(nightPools);
    }
  }

  return { alwaysVisible, detailVisible, microVisible, lampsAndCables, propMeshes };
}
