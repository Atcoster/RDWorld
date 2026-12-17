import * as THREE from "three";
import { createGltfLoader } from "../world/gltfLoaderFactory.ts";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  MAX_GLB_PEDS,
  PED_GLB_URLS,
  hash01,
  type PedManagerState,
  type PedVisual,
} from "./pedConstants.ts";

export function cloneSkinnedScene(source: THREE.Group): THREE.Group {
  const clone = skeletonClone(source) as THREE.Group;
  clone.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.frustumCulled = false;
    }
  });
  return clone;
}

export function disposePedVisual(vis: PedVisual | null | undefined): void {
  if (!vis) return;
  if (vis.root && vis.root.parent) {
    vis.root.parent.remove(vis.root);
  }
  if (vis.isGLB) {
    if (vis.mixer) {
      vis.mixer.stopAllAction();
      if (vis.root) vis.mixer.uncacheRoot(vis.root);
    }
    return;
  }
  if (vis.root) {
    vis.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry && !(mesh.geometry.userData && mesh.geometry.userData.keep)) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) {
            if (m && !(m.userData && m.userData.keep)) m.dispose();
          }
        } else if (!(mesh.material.userData && mesh.material.userData.keep)) {
          mesh.material.dispose();
        }
      }
    });
  }
}

export function buildGLBPed(
  mgr: PedManagerState,
  seed: number,
  roleHint: string | null = null
): PedVisual | null {
  if (!mgr._glbTemplates.length) return null;
  let pool = mgr._glbTemplates;
  if (roleHint) {
    const matched = mgr._glbTemplates.filter((t) => t.roleTag === roleHint);
    if (matched.length) pool = matched;
  }
  const idx = mgr._glbCycleIdx++ % pool.length;
  const tpl = pool[idx];
  const cloned = cloneSkinnedScene(tpl.scene);
  const scaleJitter = 0.94 + hash01(seed + 41) * 0.11;
  const s = tpl.normScale * scaleJitter;
  cloned.scale.setScalar(s);
  cloned.position.y = tpl.yOffset * scaleJitter;

  const root = new THREE.Group();
  root.add(cloned);

  let meshCount = 0;
  cloned.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshCount++;
  });

  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  if (tpl.animations.length) {
    mixer = new THREE.AnimationMixer(cloned);
    for (const clip of tpl.animations) {
      const name = clip.name.toLowerCase();
      const act = mixer.clipAction(clip);
      if (/idle|stand|pose/.test(name) && !actions.idle) actions.idle = act;
      else if (/walk/.test(name) && !actions.walk) actions.walk = act;
      else if (!actions.walk) actions.walk = act;
    }
    const start = actions.walk || actions.idle;
    if (start) {
      start.play();
      start.time = hash01(seed + 59) * (start.getClip().duration || 1);
    }
  }

  return {
    root,
    rig: null,
    isGLB: true,
    mixer,
    actions,
    currentAction: actions.walk || actions.idle || null,
    meshCount: Math.max(1, meshCount),
  };
}

export function upgradeSomePedsToGLB(mgr: PedManagerState): void {
  if (!mgr._glbTemplates.length || mgr._glbUsedCount >= MAX_GLB_PEDS) return;
  for (const ped of mgr.peds) {
    if (mgr._glbUsedCount >= MAX_GLB_PEDS) break;
    if (ped.isVendorRig || ped.isEjectedRig || ped.isSpecialRig || ped.visual.isGLB) continue;
    const glbVis = buildGLBPed(mgr, ped.id);
    if (!glbVis) break;
    glbVis.root.visible = ped.active;
    glbVis.root.position.set(ped.x, ped.y, ped.z);
    glbVis.root.rotation.y = ped.yaw;
    disposePedVisual(ped.visual);
    mgr.root.add(glbVis.root);
    ped.visual = glbVis;
    mgr._glbUsedCount++;
  }
}

export function loadGLBTemplates(mgr: PedManagerState): void {
  const loader = createGltfLoader();
  for (const url of PED_GLB_URLS) {
    loader.load(
      url,
      (gltf) => {
        const scene = gltf.scene;
        scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            o.frustumCulled = false;
          }
        });
        const box = new THREE.Box3();
        const tmp = new THREE.Box3();
        scene.updateMatrixWorld(true);
        scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh && mesh.geometry) {
            mesh.geometry.computeBoundingBox();
            if (mesh.geometry.boundingBox) {
              tmp.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
              box.union(tmp);
            }
          }
        });
        const h = box.max.y - box.min.y;
        const normScale = isFinite(h) && h > 0.1 ? 1.75 / h : 1.0;
        const yOffset = isFinite(box.min.y) ? -box.min.y * normScale : 0;
        const roleTag = /vendor/i.test(url)
          ? "vendor"
          : /student/i.test(url)
            ? "student"
            : /worker/i.test(url)
              ? "worker"
              : "casual";
        mgr._glbTemplates.push({
          url,
          order: PED_GLB_URLS.indexOf(url),
          roleTag,
          scene,
          animations: gltf.animations || [],
          normScale,
          yOffset,
        });
        mgr._glbTemplates.sort((a, b) => a.order - b.order);
        upgradeSomePedsToGLB(mgr);
      },
      undefined,
      () => {}
    );
  }
}
