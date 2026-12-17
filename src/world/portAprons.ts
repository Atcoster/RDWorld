import * as THREE from "three";
import earcut from "earcut";
import { getPBRMaterials } from "../textures/index.ts";

interface ApronPoly {
  id: string;
  name?: string;
  kind?: string;
  y: number;
  pts: number[][];
}

function pushApronQuad(
  pos: number[], uv: number[], col: number[],
  ax: number, ay: number, az: number, bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number, dx: number, dy: number, dz: number,
  r: number, g: number, b: number, uvScale = 6
): void {
  pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
  uv.push(
    ax / uvScale, az / uvScale, bx / uvScale, bz / uvScale, cx / uvScale, cz / uvScale,
    ax / uvScale, az / uvScale, cx / uvScale, cz / uvScale, dx / uvScale, dz / uvScale
  );
  for (let i = 0; i < 6; i++) col.push(r, g, b);
}

export function buildPortAprons(tile: { tx: number; tz: number }, egmFeatures: any): THREE.Group | null {
  const key = `${tile.tx}_${tile.tz}`;
  const aprons: ApronPoly[] = egmFeatures?.portApronsByTile?.[key] || [];
  if (!aprons.length) return null;

  const pbr = getPBRMaterials();
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const stripePos: number[] = [];

  for (let ai = 0; ai < aprons.length; ai++) {
    const ap = aprons[ai];
    const pts = ap.pts;
    if (!Array.isArray(pts) || pts.length < 3) continue;

    const flat: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      flat.push(pts[i][0], pts[i][1]);
    }

    const indices = earcut(flat, undefined, 2);
    const topY = ap.y + 0.04;
    const skirtBotY = ap.y - 0.85;
    // Slight warm coastal concrete tint
    const cr = 0.84, cg = 0.83, cb = 0.79;

    for (let i = 0; i + 2 < indices.length; i += 3) {
      const ia = indices[i], ib = indices[i + 1], ic = indices[i + 2];
      const ax = flat[ia * 2], az = flat[ia * 2 + 1];
      const bx = flat[ib * 2], bz = flat[ib * 2 + 1];
      const cx = flat[ic * 2], cz = flat[ic * 2 + 1];
      // Ensure upward-facing winding (+Y normal -> cross(B-A, C-A).y > 0 => (bx-ax)*(cz-az) - (bz-az)*(cx-ax) < 0)
      const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (crossY >= 0) {
        pos.push(ax, topY, az, bx, topY, bz, cx, topY, cz);
        uv.push(ax / 8, az / 8, bx / 8, bz / 8, cx / 8, cz / 8);
      } else {
        pos.push(ax, topY, az, cx, topY, cz, bx, topY, bz);
        uv.push(ax / 8, az / 8, cx / 8, cz / 8, bx / 8, bz / 8);
      }
      for (let v = 0; v < 3; v++) col.push(cr, cg, cb);
    }

    // Perimeter concrete slab edge skirt so slab blends seamlessly into seawater/curb
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[(i + 1) % pts.length];
      pushApronQuad(
        pos, uv, col,
        ax, skirtBotY, az, bx, skirtBotY, bz, bx, topY, bz, ax, topY, az,
        0.68, 0.67, 0.63, 4
      );
    }

    const polyCx = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
    const polyCz = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;

    // Crisp inward roadside curb along western (Av. Caamano) edges of Don Diego apron
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[(i + 1) % pts.length];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (ap.id !== "apron_don_diego" || ax >= 1900 || bx >= 1900 || len <= 10) continue;
      let nx = -dz / len, nz = dx / len;
      const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
      if (nx * (polyCx - midX) + nz * (polyCz - midZ) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const yC = topY + 0.035;
      const iax = ax + nx * 0.06, iaz = az + nz * 0.06;
      const ibx = bx + nx * 0.06, ibz = bz + nz * 0.06;
      const icx = bx + nx * 0.42, icz = bz + nz * 0.42;
      const idx = ax + nx * 0.42, idz = az + nz * 0.42;
      const crossY = (ibz - iaz) * (icx - iax) - (ibx - iax) * (icz - iaz);
      if (crossY >= 0) {
        stripePos.push(iax, yC, iaz, ibx, yC, ibz, icx, yC, icz, iax, yC, iaz, icx, yC, icz, idx, yC, idz);
      } else {
        stripePos.push(iax, yC, iaz, icx, yC, icz, ibx, yC, ibz, iax, yC, iaz, idx, yC, idz, icx, yC, icz);
      }
    }
  }

  if (!pos.length) return null;
  const grp = new THREE.Group();
  grp.name = "tile_port_aprons";

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mat = pbr.urbanPad || pbr.sidewalk;
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  grp.add(mesh);

  if (stripePos.length) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(stripePos, 3));
    sg.computeVertexNormals();
    const sm = new THREE.MeshStandardMaterial({ color: 0xe9e6da, roughness: 0.85, metalness: 0.0 });
    grp.add(new THREE.Mesh(sg, sm));
  }

  return grp;
}
