import * as THREE from "three";
import { createGltfLoader } from "./gltfLoaderFactory.ts";
import { mergeGeometries } from "../../utils/BufferGeometryUtils.js";
import { getPBRMaterials } from "../textures/index.ts";

export { propGeo, getPropGeo } from "./propFallbackGeo.ts";

export interface PropAssetPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
}

export const PROP_GLB_URLS: Record<string, string> = {
  palm_royal: "./assets/props/palm_royal.glb",
  palm_coconut: "./assets/props/palm_coconut.glb",
  street_tree: "./assets/props/street_tree.glb",
  tree_tropical: "./assets/props/tree_tropical.glb",
  colonial_tree_oak: "./assets/props/colonial_tree_oak.glb",
  traffic_light: "./assets/props/traffic_light.glb",
  tinaco: "./assets/props/tinaco.glb",
  colonial_lamp: "./assets/props/colonial_lamp.glb",
  bollard: "./assets/props/bollard.glb",
  cafe_terrace: "./assets/props/cafe_terrace.glb",
  trash_bin: "./assets/props/trash_bin.glb",
  hydrant: "./assets/props/hydrant.glb",
  parked_moto: "./assets/props/parked_moto.glb",
  street_barrier: "./assets/props/street_barrier.glb",
  manhole_cover: "./assets/props/manhole_cover.glb",
  cafe_umbrella_set: "./assets/props/cafe_umbrella_set.glb",
  historic_railing: "./assets/props/historic_railing.glb",
  bus_stop_shelter: "./assets/props/bus_stop_shelter.glb",
  utility_box: "./assets/props/utility_box.glb",
  rooftop_ac_dish: "./assets/props/rooftop_ac_dish.glb",
  market_stall: "./assets/props/market_stall.glb",
};

const TREE_PROP_KEYS = new Set(["palm_royal", "palm_coconut", "street_tree", "tree_tropical", "colonial_tree_oak"]);
const MERGE_OPAQUE_PROP_KEYS = new Set([
  "tinaco", "bollard", "cafe_terrace", "trash_bin", "hydrant", "parked_moto",
  "street_barrier", "manhole_cover", "cafe_umbrella_set", "historic_railing",
  "bus_stop_shelter", "utility_box", "rooftop_ac_dish", "market_stall",
]);

function bakeColoredSubmesh(geom: THREE.BufferGeometry, mat: any, matMatrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  g.applyMatrix4(matMatrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (g.attributes.uv) g.deleteAttribute("uv");
  const count = g.attributes.position ? g.attributes.position.count : 0;
  const col = mat && mat.color ? mat.color : new THREE.Color(0xcccccc);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    cols[i3] = col.r; cols[i3 + 1] = col.g; cols[i3 + 2] = col.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== "position" && attr !== "normal" && attr !== "color") g.deleteAttribute(attr);
  }
  return g;
}

function patchPropMaterial(m: any, key: string, isTree: boolean, hasUV: boolean, pbr: any): void {
  if (isTree && pbr) {
    const mName = m.name || "";
    if (/Canopy|Foliage|Bloom/i.test(mName)) {
      if (hasUV && pbr.leafClusterMap) { m.map = pbr.leafClusterMap; pbr.leafClusterMap.userData = { ...(pbr.leafClusterMap.userData || {}), keep: true }; }
      m.transparent = false; m.alphaTest = 0.45; m.depthWrite = true; m.side = THREE.DoubleSide; m.needsUpdate = true;
    } else if (/Frond/i.test(mName)) {
      if (hasUV && pbr.palmFrondMap) { m.map = pbr.palmFrondMap; pbr.palmFrondMap.userData = { ...(pbr.palmFrondMap.userData || {}), keep: true }; }
      m.transparent = false; m.alphaTest = 0.42; m.depthWrite = true; m.side = THREE.DoubleSide; m.needsUpdate = true;
    } else if (/Bark|Trunk/i.test(mName)) {
      if (hasUV && pbr.barkMap) { m.map = pbr.barkMap; pbr.barkMap.userData = { ...(pbr.barkMap.userData || {}), keep: true }; }
      if (hasUV && pbr.barkNormalMap) { m.normalMap = pbr.barkNormalMap; pbr.barkNormalMap.userData = { ...(pbr.barkNormalMap.userData || {}), keep: true }; }
      m.needsUpdate = true;
    }
  } else if (key === "colonial_lamp" && /ColonialIron|ColonialBronze/i.test(m.name || "")) {
    m.color.setHex(0x2c2e2b); m.roughness = 0.52; m.metalness = 0.55; m.needsUpdate = true;
  }
  m.userData = { ...(m.userData || {}), keep: true };
  if (m.map) m.map.userData = { ...(m.map.userData || {}), keep: true };
}

export class PropAssetLibrary {
  assets = new Map<string, PropAssetPart[]>();
  loading = false;
  loaded = false;
  private _listeners: Array<() => void> = [];
  private _mergedPropMats = new Map<string, THREE.MeshStandardMaterial>();

  private _getMergedPropMaterial(doubleSided: boolean): THREE.MeshStandardMaterial {
    const k = doubleSided ? "ds" : "ss";
    let m = this._mergedPropMats.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.64, metalness: 0.22,
        side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      m.userData = { keep: true };
      this._mergedPropMats.set(k, m);
    }
    return m;
  }

  ensureLoaded(onReady?: () => void): void {
    if (this.loaded) { if (onReady) onReady(); return; }
    if (onReady) this._listeners.push(onReady);
    if (this.loading) return;
    this.loading = true;
    const loader = createGltfLoader();
    const entries = Object.entries(PROP_GLB_URLS);
    let remaining = entries.length;
    const finishOne = () => {
      if (--remaining <= 0) {
        this.loaded = true;
        for (const cb of this._listeners.splice(0)) cb();
      }
    };
    for (const [key, url] of entries) {
      loader.load(url, (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const yShift = Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.02 ? -box.min.y : 0;
        const shiftMat = new THREE.Matrix4().makeTranslation(0, yShift, 0);
        const parts: PropAssetPart[] = [];
        const isTree = TREE_PROP_KEYS.has(key);
        const shouldMergeOpaque = MERGE_OPAQUE_PROP_KEYS.has(key);
        const pbr = isTree || key === "colonial_lamp" ? getPBRMaterials() : null;
        const opaqueGeosToMerge: THREE.BufferGeometry[] = [];
        let anyDoubleSided = false;
        root.traverse((obj: any) => {
          if (!obj.isMesh || !obj.geometry) return;
          const g = obj.geometry as THREE.BufferGeometry;
          g.userData = { ...(g.userData || {}), keep: true };
          const hasUV = Boolean(g.attributes && g.attributes.uv);
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) if (m) patchPropMaterial(m, key, isTree, hasUV, pbr);
          const localMatrix = new THREE.Matrix4().multiplyMatrices(shiftMat, obj.matrixWorld);
          const singleMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (shouldMergeOpaque && singleMat && !singleMat.transparent && !(singleMat.emissiveIntensity > 0) && !singleMat.map) {
            if (singleMat.side === THREE.DoubleSide) anyDoubleSided = true;
            opaqueGeosToMerge.push(bakeColoredSubmesh(g, singleMat, localMatrix));
          } else {
            parts.push({ geometry: g, material: obj.material, localMatrix });
          }
        });
        if (opaqueGeosToMerge.length > 0) {
          const merged = mergeGeometries(opaqueGeosToMerge, false);
          for (const mg of opaqueGeosToMerge) mg.dispose();
          if (merged) {
            merged.userData = { keep: true };
            parts.unshift({ geometry: merged, material: this._getMergedPropMaterial(anyDoubleSided), localMatrix: new THREE.Matrix4() });
          }
        }
        if (parts.length) this.assets.set(key, parts);
        finishOne();
      }, undefined, () => finishOne());
    }
  }

  get(key: string): PropAssetPart[] | null {
    return this.assets.get(key) || null;
  }
}

export const propLib = new PropAssetLibrary();
