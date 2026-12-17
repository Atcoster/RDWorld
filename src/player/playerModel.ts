import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createGltfLoader } from "../world/gltfLoaderFactory.ts";
import { CHAR_URLS, type PlayerState } from "./playerConstants.ts";

declare global {
  interface Window {
    __charLoaded?: string;
  }
}

export function loadPlayerCharacter(player: PlayerState): void {
  const loader = createGltfLoader();
  let i = 0;
  const tryNext = () => {
    if (i >= CHAR_URLS.length) {
      buildFallbackCharacter(player);
      return;
    }
    const url = CHAR_URLS[i++];
    loader.load(
      url,
      (gltf) => adoptGLBCharacter(player, gltf, url),
      undefined,
      () => tryNext()
    );
  };
  tryNext();
}

export function adoptGLBCharacter(player: PlayerState, gltf: GLTF, url: string): void {
  while (player.mesh.children.length) player.mesh.remove(player.mesh.children[0]);
  player._procRig = null;

  const root = gltf.scene;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });

  // Normalize scale & foot alignment BEFORE adding to `player.mesh` so spawn terrain Y never leaks into box.min.y
  root.position.set(0, 0, 0);
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  if (isFinite(h) && h > 0.05) {
    const s = 1.78 / h;
    root.scale.setScalar(s);
    root.position.y = -box.min.y * s;
    player.height = 1.75;
  }

  player.mesh.add(root);
  player.charRoot = root;

  player._bones = new Map();
  player._boneRest = new Map();
  root.traverse((o) => {
    const bone = o as THREE.Bone;
    if (bone.isBone && bone.name) {
      player._bones!.set(bone.name, bone);
      player._boneRest.set(bone.name, {
        pos: bone.position.clone(),
        quat: bone.quaternion.clone(),
      });
    }
  });

  if (gltf.animations && gltf.animations.length) {
    player.mixer = new THREE.AnimationMixer(root);
    player.actions = {};
    for (const clip of gltf.animations) {
      const name = clip.name.toLowerCase();
      const action = player.mixer.clipAction(clip);
      if (/idle|stand|tpose|pose/.test(name) && !player.actions.idle) player.actions.idle = action;
      else if (/run|sprint|jog/.test(name) && !player.actions.run) player.actions.run = action;
      else if (/walk/.test(name) && !player.actions.walk) player.actions.walk = action;
      else if (!player.actions.walk) player.actions.walk = action;
    }
    const start = player.actions.idle || player.actions.walk;
    if (start) {
      start.play();
      player._currentAction = start;
      player._animState = start === player.actions.idle ? "idle" : "walk";
    }
  }

  if (typeof window !== "undefined") window.__charLoaded = url;
  if (player.seated) player.setSeatedState(true, player.seatedType);
}

export function buildFallbackCharacter(player: PlayerState): void {
  if (player.mesh.children.length) return;
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb67b52, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2f6b72, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x24314a, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xecebe6, roughness: 0.55 });
  const cast = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const torso = new THREE.Group();
  torso.position.y = 0.92;
  g.add(torso);
  const pelvis = cast(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.21), pantsMat));
  pelvis.position.y = 0.02;
  const chest = cast(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.22), shirtMat));
  chest.position.y = 0.30;
  const collar = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.07, 10), accentMat));
  collar.position.y = 0.54;
  torso.add(pelvis, chest, collar);

  const head = new THREE.Group();
  head.position.y = 0.57;
  torso.add(head);
  const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skinMat));
  skull.scale.set(0.94, 1.06, 0.98);
  skull.position.y = 0.13;
  const hair = cast(
    new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat)
  );
  hair.scale.set(0.96, 1.02, 1.0);
  hair.position.set(0, 0.145, -0.01);
  head.add(skull, hair);

  const makeArm = (side: number): THREE.Group => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.24, 0.48, 0);
    const sleeve = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.24, 8), shirtMat));
    sleeve.position.y = -0.11;
    const forearm = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.26, 8), skinMat));
    forearm.position.y = -0.34;
    const hand = cast(new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), skinMat));
    hand.position.y = -0.49;
    piv.add(sleeve, forearm, hand);
    torso.add(piv);
    return piv;
  };
  const makeLeg = (side: number): THREE.Group => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.10, 0.90, 0);
    const thigh = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.42, 8), pantsMat));
    thigh.position.y = -0.21;
    const shin = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.40, 8), pantsMat));
    shin.position.y = -0.60;
    const shoe = cast(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.24), shoeMat));
    shoe.position.set(0, -0.84, 0.045);
    piv.add(thigh, shin, shoe);
    g.add(piv);
    return piv;
  };
  const armL = makeArm(1);
  const armR = makeArm(-1);
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  player.mesh.add(g);
  player.charRoot = g;
  player._procRig = { torso, head, armL, armR, legL, legR };
  if (typeof window !== "undefined") window.__charLoaded = "procedural";
  if (player.seated) player.setSeatedState(true, player.seatedType);
}
