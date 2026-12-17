import * as THREE from "three";
import { COASTLINE_POINTS, RIO_OZAMA_POINTS } from "../geo/index.ts";

interface BirdAgent {
  anchorX: number; anchorZ: number; radiusX: number; radiusZ: number;
  baseAlt: number; ang: number; angSpeed: number; scale: number;
  flapPhase: number; flapRate: number; flapTimer: number;
  isFlapping: boolean; flapBlend: number; bobOffset: number;
}

function buildSeabirdGeometry(isPelican: boolean): THREE.BufferGeometry {
  const bLen = isPelican ? 0.56 : 0.42;
  const beakLen = isPelican ? 0.34 : 0.18;
  const span = 1.0;
  const chord = isPelican ? 0.24 : 0.18;
  const sweep = isPelican ? 0.18 : 0.26;
  const verts = new Float32Array([
    // Fuselage top left & right
    0, 0.06, -bLen * 0.5, -0.07, 0.01, 0.05, 0, 0.03, bLen * 0.55,
    0, 0.06, -bLen * 0.5, 0, 0.03, bLen * 0.55, 0.07, 0.01, 0.05,
    // Beak wedge
    -0.035, 0.02, -bLen * 0.45, 0, 0.015, -bLen * 0.5 - beakLen, 0.035, 0.02, -bLen * 0.45,
    // Tail fan
    0, 0.025, bLen * 0.38, -0.14, 0.02, bLen * 0.72, 0.14, 0.02, bLen * 0.72,
    // Left wing inner & outer
    -0.06, 0.03, -chord * 0.5, -0.52, 0.03, -chord * 0.28, -0.52, 0.02, chord * 0.36,
    -0.06, 0.03, -chord * 0.5, -0.52, 0.02, chord * 0.36, -0.06, 0.02, chord * 0.45,
    -0.52, 0.03, -chord * 0.28, -span, 0.02, sweep, -0.52, 0.02, chord * 0.36,
    // Right wing inner & outer
    0.06, 0.03, -chord * 0.5, 0.52, 0.02, chord * 0.36, 0.52, 0.03, -chord * 0.28,
    0.06, 0.03, -chord * 0.5, 0.06, 0.02, chord * 0.45, 0.52, 0.02, chord * 0.36,
    0.52, 0.03, -chord * 0.28, 0.52, 0.02, chord * 0.36, span, 0.02, sweep,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function createSeabirdMaterial(colorHex: number, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => `repdom-seabird-${key}-v1`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aBirdAnim;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float bAbsX = abs(transformed.x);
        if (bAbsX > 0.07) {
          float bSign = sign(transformed.x);
          float bSpan = bAbsX - 0.07;
          float bTip = clamp(bSpan / 0.93, 0.0, 1.0);
          float bAng = sin(aBirdAnim.x - bTip * 0.48) * 0.62 * aBirdAnim.y + 0.07 * (1.0 - aBirdAnim.y);
          float bC = cos(bAng);
          float bS = sin(bAng);
          float bRelY = transformed.y - 0.02;
          transformed.x = bSign * (0.07 + bSpan * bC);
          transformed.y = 0.02 + bSpan * bS + bRelY * bC;
        }`
      );
  };
  return mat;
}

function buildFlockAnchors(): Array<{ x: number; z: number }> {
  const anchors: Array<{ x: number; z: number }> = [];
  for (const idx of [13, 15, 17, 19, 21, 24]) {
    const pt = COASTLINE_POINTS[idx];
    if (pt) anchors.push({ x: pt.x, z: pt.z + 25 });
  }
  for (const idx of [0, 2, 4, 6]) {
    const pt = RIO_OZAMA_POINTS[idx];
    if (pt) anchors.push({ x: pt.x, z: pt.z });
  }
  return anchors;
}

export class AmbientWildlifeManager {
  private _group = new THREE.Group();
  private _pelicanMesh: THREE.InstancedMesh;
  private _gullMesh: THREE.InstancedMesh;
  private _pelicans: BirdAgent[] = [];
  private _gulls: BirdAgent[] = [];
  private _pelicanAnimAttr: THREE.InstancedBufferAttribute;
  private _gullAnimAttr: THREE.InstancedBufferAttribute;
  private _dummy = new THREE.Object3D();
  private _reducedMotion = false;

  constructor(scene: THREE.Scene) {
    this._group.name = "AmbientSeabirds";
    this._reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const anchors = buildFlockAnchors();
    const pelCount = 16;
    const gullCount = 18;
    this._pelicanAnimAttr = new THREE.InstancedBufferAttribute(new Float32Array(pelCount * 3), 3);
    this._gullAnimAttr = new THREE.InstancedBufferAttribute(new Float32Array(gullCount * 3), 3);

    const pelGeo = buildSeabirdGeometry(true);
    pelGeo.setAttribute("aBirdAnim", this._pelicanAnimAttr);
    const gullGeo = buildSeabirdGeometry(false);
    gullGeo.setAttribute("aBirdAnim", this._gullAnimAttr);

    this._pelicanMesh = new THREE.InstancedMesh(pelGeo, createSeabirdMaterial(0x7c6e5f, "pelican"), pelCount);
    this._gullMesh = new THREE.InstancedMesh(gullGeo, createSeabirdMaterial(0xf1f3f5, "gull"), gullCount);
    this._pelicanMesh.frustumCulled = false;
    this._gullMesh.frustumCulled = false;

    for (let i = 0; i < pelCount; i++) {
      this._pelicans.push(this._makeBird(anchors[i % anchors.length], i, true));
    }
    for (let i = 0; i < gullCount; i++) {
      this._gulls.push(this._makeBird(anchors[(i * 3) % anchors.length], i + 100, false));
    }
    this._group.add(this._pelicanMesh, this._gullMesh);
    scene.add(this._group);
    this.update(0.016, 0, 0, null);
  }

  private _makeBird(anchor: { x: number; z: number }, seed: number, isPelican: boolean): BirdAgent {
    const frac = ((seed * 73) % 100) / 100;
    const dir = seed % 2 === 0 ? 1 : -1;
    return {
      anchorX: anchor.x + (frac - 0.5) * 45,
      anchorZ: anchor.z + (((seed * 37) % 100) / 100 - 0.5) * 35,
      radiusX: (isPelican ? 32 : 42) + frac * 48,
      radiusZ: (isPelican ? 26 : 34) + (((seed * 53) % 100) / 100) * 40,
      baseAlt: (isPelican ? 14 : 24) + frac * (isPelican ? 14 : 26),
      ang: frac * Math.PI * 2,
      angSpeed: dir * ((isPelican ? 0.16 : 0.22) + frac * 0.09),
      scale: isPelican ? 1.15 + frac * 0.28 : 0.72 + frac * 0.22,
      flapPhase: frac * Math.PI * 2,
      flapRate: isPelican ? 13.5 : 18.0,
      flapTimer: 1.5 + frac * 5.0,
      isFlapping: seed % 3 === 0,
      flapBlend: seed % 3 === 0 ? 1 : 0.1,
      bobOffset: frac * Math.PI * 2,
    };
  }

  private _stepFlock(
    birds: BirdAgent[],
    mesh: THREE.InstancedMesh,
    animAttr: THREE.InstancedBufferAttribute,
    dt: number,
    altScale: number
  ): void {
    const arr = animAttr.array as Float32Array;
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      b.ang += b.angSpeed * dt;
      b.flapTimer -= dt;
      if (b.flapTimer <= 0) {
        b.isFlapping = !b.isFlapping;
        b.flapTimer = b.isFlapping ? 2.2 + (i % 4) * 0.65 : 4.5 + (i % 5) * 1.1;
      }
      const targetFlap = this._reducedMotion ? 0.08 : b.isFlapping ? 1.0 : 0.1;
      b.flapBlend += (targetFlap - b.flapBlend) * Math.min(1, dt * 4.5);
      b.flapPhase += dt * b.flapRate * (0.25 + 0.75 * b.flapBlend);

      const x = b.anchorX + Math.cos(b.ang) * b.radiusX;
      const z = b.anchorZ + Math.sin(b.ang) * b.radiusZ;
      const climb = Math.sin(b.ang * 2 + b.bobOffset);
      const y = b.baseAlt * altScale + climb * 2.8;

      const vx = -Math.sin(b.ang) * b.radiusX * b.angSpeed;
      const vz = Math.cos(b.ang) * b.radiusZ * b.angSpeed;
      const yaw = Math.atan2(-vx, -vz);
      const bank = Math.sign(b.angSpeed) * 0.24;

      this._dummy.position.set(x, y, z);
      this._dummy.rotation.order = "YXZ";
      this._dummy.rotation.set(climb * 0.08, yaw, bank);
      this._dummy.scale.setScalar(b.scale);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);

      arr[i * 3] = b.flapPhase;
      arr[i * 3 + 1] = b.flapBlend;
      arr[i * 3 + 2] = b.scale;
    }
    mesh.instanceMatrix.needsUpdate = true;
    animAttr.needsUpdate = true;
  }

  update(dt: number, _px: number, _pz: number, envState: { weather?: string } | null): void {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));
    const storm = envState?.weather === "storm";
    const altScale = storm ? 0.72 : 1.0;
    this._stepFlock(this._pelicans, this._pelicanMesh, this._pelicanAnimAttr, safeDt, altScale);
    this._stepFlock(this._gulls, this._gullMesh, this._gullAnimAttr, safeDt, altScale);
  }

  getDebugStats(): { pelicans: number; gulls: number; totalBirds: number; drawCalls: number } {
    return {
      pelicans: this._pelicans.length,
      gulls: this._gulls.length,
      totalBirds: this._pelicans.length + this._gulls.length,
      drawCalls: 2,
    };
  }
}
