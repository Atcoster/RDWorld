import * as THREE from "three";
import { createGltfLoader } from "../world/gltfLoaderFactory.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BakedBuckets, VesselType } from "./types.ts";
import { MARITIME_ASSETS, PROP_ASSETS, VESSEL_SPECS } from "./vesselCatalog.ts";

const _tmpCol = new THREE.Color();

export function bakeGlbToBuckets(root: THREE.Object3D): BakedBuckets {
  root.updateMatrixWorld(true);
  const matteGeos: THREE.BufferGeometry[] = [];
  const glossGeos: THREE.BufferGeometry[] = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const raw = mesh.geometry;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();

    for (const key of Object.keys(g.attributes)) {
      if (key !== "position" && key !== "normal" && key !== "uv") {
        g.deleteAttribute(key);
      }
    }
    g.applyMatrix4(mesh.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;
    const col = mat && mat.color ? mat.color : _tmpCol.setHex(0xcbd5e1);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const isGloss = mat && (mat.metalness > 0.45 || mat.roughness < 0.35);
    if (isGloss) glossGeos.push(g);
    else matteGeos.push(g);
  });

  const mergeBucket = (list: THREE.BufferGeometry[]): THREE.BufferGeometry | null => {
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    return merged;
  };

  return { matte: mergeBucket(matteGeos), gloss: mergeBucket(glossGeos) };
}

export function makeColoredBox(
  w: number, h: number, d: number, yCenter: number, hex: number
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(0, yCenter, 0);
  const count = g.attributes.position.count;
  const c = new THREE.Color(hex);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
}

export function buildProceduralFallback(kind: string): BakedBuckets {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === "dock_pier") {
    parts.push(makeColoredBox(10.6, 0.55, 24.0, 1.55, 0xa8a296));
    parts.push(makeColoredBox(10.6, 0.40, 24.0, 1.25, 0x5c5852));
  } else if (kind === "cleat_bollard") {
    parts.push(makeColoredBox(0.45, 0.50, 0.35, 0.25, 0x3b4046));
  } else if (kind === "port_crane") {
    parts.push(makeColoredBox(6.5, 16.0, 6.5, 8.0, 0xd46b27));
    parts.push(makeColoredBox(3.5, 2.2, 20.0, 17.0, 0xe8a435));
  } else if (kind === "terminal_canopy") {
    parts.push(makeColoredBox(14.0, 0.45, 7.9, 4.9, 0xe8eef5));
    parts.push(makeColoredBox(0.35, 4.8, 0.35, 2.4, 0x64748b));
  } else if (kind === "buoy") {
    parts.push(makeColoredBox(1.8, 3.6, 1.8, 1.8, 0xd93829));
  } else {
    const spec = VESSEL_SPECS[kind as VesselType] || VESSEL_SPECS.fishing_boat;
    const hullColor =
      kind === "cargo_ship" ? 0xb54430 :
      kind === "ferry_don_diego" ? 0xf1f5f9 :
      kind === "tugboat" ? 0xc2410c :
      kind === "yacht_sport" ? 0xf8fafc :
      kind === "sailboat" ? 0xe2e8f0 :
      kind === "speedboat" ? 0x0284c7 : 0x3b82f6;
    parts.push(makeColoredBox(spec.beam * 0.86, Math.max(1.2, spec.beam * 0.38), spec.length * 0.88, spec.beam * 0.2, hullColor));
    parts.push(makeColoredBox(spec.beam * 0.62, Math.max(1.0, spec.beam * 0.34), spec.length * 0.32, spec.beam * 0.56, 0xf8fafc));
  }
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) for (const p of parts) p.dispose();
  return { matte: merged, gloss: null };
}

export function buildWakeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y++) {
    const v = y / 127;
    const fade = Math.pow(1 - v, 1.35) * Math.min(1, v * 5.0);
    const armHalf = 10 + v * 46;
    const cx = 64;

    const armW = 7 + v * 12;
    for (const side of [-1, 1]) {
      const ax = cx + side * armHalf;
      const g = ctx.createRadialGradient(ax, y, 0, ax, y, armW);
      g.addColorStop(0.0, `rgba(245, 252, 255, ${(0.58 * fade).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(220, 245, 255, ${(0.24 * fade).toFixed(3)})`);
      g.addColorStop(1.0, "rgba(220, 245, 255, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(ax - armW, y - 1, armW * 2, 3);
    }

    const washR = 8 + v * 16;
    const gw = ctx.createRadialGradient(cx, y, 0, cx, y, washR);
    gw.addColorStop(0.0, `rgba(240, 250, 255, ${(0.42 * fade).toFixed(3)})`);
    gw.addColorStop(1.0, "rgba(240, 250, 255, 0)");
    ctx.fillStyle = gw;
    ctx.fillRect(cx - washR, y - 1, washR * 2, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export async function loadMaritimeTemplates(
  templates: Map<string, BakedBuckets>,
  geometries: THREE.BufferGeometry[]
): Promise<void> {
  const loader = createGltfLoader();
  const loadOne = async (key: string, url: string): Promise<void> => {
    try {
      const gltf = await loader.loadAsync(url);
      const baked = bakeGlbToBuckets(gltf.scene);
      if (baked.matte || baked.gloss) {
        if (baked.matte) geometries.push(baked.matte);
        if (baked.gloss) geometries.push(baked.gloss);
        templates.set(key, baked);
        return;
      }
    } catch {
      // Clean procedural fallback if GLB is unavailable
    }
    const fb = buildProceduralFallback(key);
    if (fb.matte) geometries.push(fb.matte);
    if (fb.gloss) geometries.push(fb.gloss);
    templates.set(key, fb);
  };

  const jobs: Promise<void>[] = [];
  for (const [k, url] of Object.entries(MARITIME_ASSETS)) jobs.push(loadOne(k, url));
  for (const [k, url] of Object.entries(PROP_ASSETS)) jobs.push(loadOne(k, url));
  await Promise.all(jobs);
}
