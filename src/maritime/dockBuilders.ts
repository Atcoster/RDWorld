import * as THREE from "three";
import { getLandSurfaceY } from "../terrain/index.ts";
import type { MaritimeBuildContext, WaterfrontStructureSpec } from "./types.ts";

const _dummy = new THREE.Object3D();

export function buildInstancedFromTemplate(
  ctx: MaritimeBuildContext,
  key: string,
  matrices: THREE.Matrix4[],
  name: string
): THREE.InstancedMesh[] {
  const tpl = ctx.templates.get(key);
  if (!tpl || !matrices.length) return [];
  const created: THREE.InstancedMesh[] = [];
  const buckets: Array<["matte" | "gloss", THREE.MeshStandardMaterial]> = [
    ["matte", ctx.matteMat],
    ["gloss", ctx.glossMat],
  ];
  for (const [bucket, mat] of buckets) {
    const geo = tpl[bucket];
    if (!geo) continue;
    const im = new THREE.InstancedMesh(geo, mat, matrices.length);
    im.name = `${name}_${bucket}`;
    im.castShadow = bucket === "matte";
    im.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    ctx.group.add(im);
    created.push(im);
  }
  return created;
}

export function buildPortAccessRampsAndSteps(
  ctx: MaritimeBuildContext,
  structures: ReadonlyArray<WaterfrontStructureSpec>,
  deckTopY = 1.55
): void {
  if (!Array.isArray(structures) || !structures.length) return;
  const pos: number[] = [];
  const col: number[] = [];

  const pushBox = (
    cx: number, y0: number, y1: number, cz: number,
    w: number, d: number, ux: number, uz: number, rx: number, rz: number,
    cr: number, cg: number, cb: number
  ) => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const p0x = cx - ux * hw - rx * hd, p0z = cz - uz * hw - rz * hd;
    const p1x = cx + ux * hw - rx * hd, p1z = cz + uz * hw - rz * hd;
    const p2x = cx + ux * hw + rx * hd, p2z = cz + uz * hw + rz * hd;
    const p3x = cx - ux * hw + rx * hd, p3z = cz - uz * hw + rz * hd;
    const q = (
      ax: number, ay: number, az: number, bx: number, by: number, bz: number,
      cpx: number, cpy: number, cpz: number, dx: number, dy: number, dz: number, shade: number
    ) => {
      pos.push(ax, ay, az, bx, by, bz, cpx, cpy, cpz, ax, ay, az, cpx, cpy, cpz, dx, dy, dz);
      for (let k = 0; k < 6; k++) col.push(cr * shade, cg * shade, cb * shade);
    };
    q(p0x, y1, p0z, p3x, y1, p3z, p2x, y1, p2z, p1x, y1, p1z, 1.02);
    q(p3x, y0, p3z, p2x, y0, p2z, p2x, y1, p2z, p3x, y1, p3z, 0.88);
    q(p1x, y0, p1z, p0x, y0, p0z, p0x, y1, p0z, p1x, y1, p1z, 0.85);
    q(p0x, y0, p0z, p3x, y0, p3z, p3x, y1, p3z, p0x, y1, p0z, 0.90);
    q(p2x, y0, p2z, p1x, y0, p1z, p1x, y1, p1z, p2x, y1, p2z, 0.90);
  };

  const pushSlopedPrism = (
    ax: number, az: number, ay0: number, ay1: number,
    bx: number, bz: number, by0: number, by1: number,
    perpX: number, perpZ: number, halfW: number, cr: number, cg: number, cb: number
  ) => {
    const aL = [ax - perpX * halfW, az - perpZ * halfW];
    const aR = [ax + perpX * halfW, az + perpZ * halfW];
    const bL = [bx - perpX * halfW, bz - perpZ * halfW];
    const bR = [bx + perpX * halfW, bz + perpZ * halfW];
    const q = (p0: number[], p1: number[], p2: number[], p3: number[], shade: number) => {
      pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
      for (let k = 0; k < 6; k++) col.push(cr * shade, cg * shade, cb * shade);
    };
    q([aL[0], ay1, aL[1]], [aR[0], ay1, aR[1]], [bR[0], by1, bR[1]], [bL[0], by1, bL[1]], 1.0);
    q([aL[0], ay0, aL[1]], [bL[0], by0, bL[1]], [bL[0], by1, bL[1]], [aL[0], ay1, aL[1]], 0.88);
    q([bR[0], by0, bR[1]], [aR[0], ay0, aR[1]], [aR[0], ay1, aR[1]], [bR[0], by1, bR[1]], 0.88);
    q([bL[0], by0, bL[1]], [bR[0], by0, bR[1]], [bR[0], by1, bR[1]], [bL[0], by1, bL[1]], 0.84);
    q([aR[0], ay0, aR[1]], [aL[0], ay0, aL[1]], [aL[0], ay1, aL[1]], [aR[0], ay1, aR[1]], 0.84);
  };

  for (let i = 0; i < structures.length; i++) {
    const s = structures[i];
    if (!s.seawallCutout) continue;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
    const seawardSign = s.x < 2030 ? 1 : -1;
    const lx = -seawardSign * rx, lz = -seawardSign * rz;

    const px = s.x + lx * (s.width * 0.48), pz = s.z + lz * (s.width * 0.48);
    const uxP = px + lx * 8.5, uzP = pz + lz * 8.5;
    const topY = Math.max(deckTopY + 0.65, getLandSurfaceY(uxP, uzP));

    pushSlopedPrism(px, pz, -1.0, deckTopY + 0.02, uxP, uzP, -1.0, topY + 0.02, fx, fz, 2.4, 0.72, 0.70, 0.66);
    for (const side of [-1, 1]) {
      const off = side * 2.52;
      pushSlopedPrism(
        px + fx * off, pz + fz * off, deckTopY, deckTopY + 0.36,
        uxP + fx * off, uzP + fz * off, topY, topY + 0.36,
        fx, fz, 0.16, 0.82, 0.80, 0.75
      );
    }

    const stepOff = 5.2;
    const sax = px + fx * stepOff, saz = pz + fz * stepOff;
    const sbx = uxP + fx * stepOff, sbz = uzP + fz * stepOff;
    const rise = Math.max(0.45, topY - deckTopY);
    const numSteps = Math.min(28, Math.max(5, Math.round(rise / 0.16)));
    const tread = 8.5 / numSteps;
    for (let k = 0; k < numSteps; k++) {
      const t = (k + 0.5) / numSteps;
      pushBox(
        sax + (sbx - sax) * t, -1.0, deckTopY + rise * t, saz + (sbz - saz) * t,
        tread * 1.06, 2.4, lx, lz, fx, fz, 0.78, 0.74, 0.66
      );
    }
  }

  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.04,
  });
  geo.userData = { keep: true };
  mat.userData = { keep: true };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "PortAccessRampsAndSteps";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { keep: true };
  ctx.geometries.push(geo);
  ctx.materials.push(mat);
  ctx.group.add(mesh);
}

export function buildWaterfrontStructures(ctx: MaritimeBuildContext): void {
  const structures = ctx.gw.WATERFRONT_STRUCTURES || [];
  const pierMatrices: THREE.Matrix4[] = [];
  const bollardMatrices: THREE.Matrix4[] = [];
  const craneMatrices: THREE.Matrix4[] = [];
  const canopyMatrices: THREE.Matrix4[] = [];

  const PIER_Y = -0.25;
  const DECK_TOP_Y = 1.55;

  for (const s of structures) {
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);

    const nPiers = Math.max(1, s.pierTiles || 1);
    const tileLen = s.length / nPiers;
    const scaleZ = tileLen / 24.0;
    const scaleX = s.width / 10.6;

    for (let i = 0; i < nPiers; i++) {
      const offsetAlong = (i - (nPiers - 1) * 0.5) * tileLen;
      _dummy.position.set(s.x + fx * offsetAlong, PIER_Y, s.z + fz * offsetAlong);
      _dummy.rotation.set(0, s.yaw, 0);
      _dummy.scale.set(scaleX, 1.0, scaleZ);
      _dummy.updateMatrix();
      pierMatrices.push(_dummy.matrix.clone());
    }

    const nBollards = s.bollards || 0;
    const seawardSign = s.x < 2030 ? 1 : -1;
    const edgeOffset = seawardSign * Math.max(0.6, s.width * 0.40);
    for (let b = 0; b < nBollards; b++) {
      const t = nBollards === 1 ? 0 : (b / (nBollards - 1) - 0.5) * (s.length * 0.82);
      _dummy.position.set(s.x + fx * t + rx * edgeOffset, DECK_TOP_Y, s.z + fz * t + rz * edgeOffset);
      _dummy.rotation.set(0, s.yaw + Math.PI * 0.5, 0);
      _dummy.scale.set(1.3, 1.3, 1.3);
      _dummy.updateMatrix();
      bollardMatrices.push(_dummy.matrix.clone());
    }

    const nCranes = s.cranes || 0;
    for (let c = 0; c < nCranes; c++) {
      const t = nCranes === 1 ? 0 : (c / (nCranes - 1) - 0.5) * (s.length * 0.56);
      _dummy.position.set(s.x + fx * t, DECK_TOP_Y, s.z + fz * t);
      _dummy.rotation.set(0, s.yaw + (seawardSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      craneMatrices.push(_dummy.matrix.clone());
    }

    const nCanopies = s.canopies || 0;
    for (let k = 0; k < nCanopies; k++) {
      const t = nCanopies === 1 ? 0 : (k / (nCanopies - 1) - 0.5) * (s.length * 0.5);
      _dummy.position.set(s.x + fx * t, DECK_TOP_Y, s.z + fz * t);
      _dummy.rotation.set(0, s.yaw + Math.PI * 0.5, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      canopyMatrices.push(_dummy.matrix.clone());
    }
  }

  buildInstancedFromTemplate(ctx, "dock_pier", pierMatrices, "WaterfrontPiers");
  buildInstancedFromTemplate(ctx, "cleat_bollard", bollardMatrices, "WaterfrontBollards");
  buildInstancedFromTemplate(ctx, "port_crane", craneMatrices, "WaterfrontCranes");
  buildInstancedFromTemplate(ctx, "terminal_canopy", canopyMatrices, "WaterfrontCanopies");
  buildPortAccessRampsAndSteps(ctx, structures, DECK_TOP_Y);
}
