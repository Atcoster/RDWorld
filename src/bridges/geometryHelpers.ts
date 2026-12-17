import * as THREE from "three";

export interface GeometryBuffer {
  pos: number[];
  col: number[];
}

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export function pushTri(
  buf: GeometryBuffer,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  g: number,
  bl: number
): void {
  buf.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  buf.col.push(r, g, bl, r, g, bl, r, g, bl);
}

export function pushQuad(
  buf: GeometryBuffer,
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  expectDir: Vec3,
  r: number,
  g: number,
  b: number
): void {
  const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
  const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  const dot = nx * expectDir[0] + ny * expectDir[1] + nz * expectDir[2];
  if (dot >= 0) {
    pushTri(buf, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], r, g, b);
    pushTri(buf, p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], r, g, b);
  } else {
    pushTri(buf, p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p1[0], p1[1], p1[2], r, g, b);
    pushTri(buf, p0[0], p0[1], p0[2], p3[0], p3[1], p3[2], p2[0], p2[1], p2[2], r, g, b);
  }
}

export function pushOrientedBox(
  buf: GeometryBuffer,
  cx: number,
  y0: number,
  cz: number,
  ux: number,
  uz: number,
  rx: number,
  rz: number,
  len: number,
  wid: number,
  y1: number,
  r: number,
  g: number,
  b: number
): void {
  const hl = len * 0.5;
  const hw = wid * 0.5;
  const corners: Vec2[] = [
    [-hl, -hw],
    [hl, -hw],
    [hl, hw],
    [-hl, hw],
  ].map(([al, ac]): Vec2 => [cx + ux * al + rx * ac, cz + uz * al + rz * ac]);

  const b0: Vec3 = [corners[0][0], y0, corners[0][1]];
  const b1: Vec3 = [corners[1][0], y0, corners[1][1]];
  const b2: Vec3 = [corners[2][0], y0, corners[2][1]];
  const b3: Vec3 = [corners[3][0], y0, corners[3][1]];
  const t0: Vec3 = [corners[0][0], y1, corners[0][1]];
  const t1: Vec3 = [corners[1][0], y1, corners[1][1]];
  const t2: Vec3 = [corners[2][0], y1, corners[2][1]];
  const t3: Vec3 = [corners[3][0], y1, corners[3][1]];

  pushQuad(buf, t0, t1, t2, t3, [0, 1, 0], r, g, b);
  pushQuad(buf, b0, b3, t3, t0, [-ux, 0, -uz], r * 0.9, g * 0.9, b * 0.9);
  pushQuad(buf, b1, b0, t0, t1, [-rx, 0, -rz], r * 0.92, g * 0.92, b * 0.92);
  pushQuad(buf, b2, b1, t1, t2, [ux, 0, uz], r * 0.9, g * 0.9, b * 0.9);
  pushQuad(buf, b3, b2, t2, t3, [rx, 0, rz], r * 0.92, g * 0.92, b * 0.92);
}

export function pushPrismSegment(
  buf: GeometryBuffer,
  p0: Vec2,
  p1: Vec2,
  _ux: number,
  _uz: number,
  rx: number,
  rz: number,
  lat0: number,
  lat1: number,
  yBot0: number,
  yTop0: number,
  yBot1: number,
  yTop1: number,
  r: number,
  g: number,
  b: number
): void {
  const aL_b: Vec3 = [p0[0] + rx * lat0, yBot0, p0[1] + rz * lat0];
  const aR_b: Vec3 = [p0[0] + rx * lat1, yBot0, p0[1] + rz * lat1];
  const bL_b: Vec3 = [p1[0] + rx * lat0, yBot1, p1[1] + rz * lat0];
  const bR_b: Vec3 = [p1[0] + rx * lat1, yBot1, p1[1] + rz * lat1];

  const aL_t: Vec3 = [p0[0] + rx * lat0, yTop0, p0[1] + rz * lat0];
  const aR_t: Vec3 = [p0[0] + rx * lat1, yTop0, p0[1] + rz * lat1];
  const bL_t: Vec3 = [p1[0] + rx * lat0, yTop1, p1[1] + rz * lat0];
  const bR_t: Vec3 = [p1[0] + rx * lat1, yTop1, p1[1] + rz * lat1];

  pushQuad(buf, aL_t, bL_t, bR_t, aR_t, [0, 1, 0], r, g, b);
  pushQuad(buf, aR_b, aL_b, bL_b, bR_b, [0, -1, 0], r * 0.75, g * 0.75, b * 0.75);
  pushQuad(buf, aL_b, bL_b, bL_t, aL_t, [-rx, 0, -rz], r * 0.90, g * 0.90, b * 0.90);
  pushQuad(buf, aR_b, aR_t, bR_t, bR_b, [rx, 0, rz], r * 0.90, g * 0.90, b * 0.90);
}

export function makeMeshFromBuf(
  buf: GeometryBuffer,
  roughness = 0.72,
  metalness = 0.25,
  name = "BridgeMesh"
): THREE.Mesh | null {
  if (!buf.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness,
    metalness,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { keep: true };
  mat.userData = { keep: true };
  geo.userData = { keep: true };
  return mesh;
}

export function appendBridgeLaneDashes(
  buf: GeometryBuffer,
  p0: Vec2,
  p1: Vec2,
  rx: number,
  rz: number,
  y0: number,
  y1: number,
  roadHW: number
): void {
  const offsets = roadHW >= 6.0 ? [-roadHW * 0.48, 0, roadHW * 0.48] : [0];
  const mw = 0.10;
  for (const [t0, t1] of [[0.08, 0.42], [0.58, 0.92]] as const) {
    const ax = p0[0] + (p1[0] - p0[0]) * t0;
    const az = p0[1] + (p1[1] - p0[1]) * t0;
    const bx = p0[0] + (p1[0] - p0[0]) * t1;
    const bz = p0[1] + (p1[1] - p0[1]) * t1;
    const ay = y0 + (y1 - y0) * t0 + 0.045;
    const by = y0 + (y1 - y0) * t1 + 0.045;
    for (const lat of offsets) {
      const lx0 = lat - mw;
      const lx1 = lat + mw;
      pushQuad(
        buf,
        [ax + rx * lx0, ay, az + rz * lx0],
        [bx + rx * lx0, by, bz + rz * lx0],
        [bx + rx * lx1, by, bz + rz * lx1],
        [ax + rx * lx1, ay, az + rz * lx1],
        [0, 1, 0],
        0.94, 0.93, 0.90
      );
    }
  }
}
