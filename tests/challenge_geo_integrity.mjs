// Regression & Integrity Challenge Test — Shard 1 (Geographic, Water/Bridge, Tree/Road & Data Integrity)
// Exercises real ES modules from src/ (GeoData, WorldManager, geo_santo_domingo, geo_waterfront, zona_colonial_data).
// Run with: node tests/challenge_geo_integrity.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WORLD_DIR = path.join(ROOT, "world", "santo_domingo");

// Map bare "three" import to ./vendor/three.module.js so real src/*.js modules run directly in Node.
const loaderCode = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "three") {
    return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, "vendor", "three.module.js")).href)}, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`);

// Minimal headless browser shims for textures.js, GLTFLoader, and GeoData.
const fakeCanvas = () => ({
  width: 64,
  height: 64,
  getContext: () => new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 64) * (h || 64) * 4) }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray((w || 64) * (h || 64) * 4) }),
    measureText: (txt) => ({ width: String(txt || "").length * 8 }),
  }, {
    get(target, prop) { return prop in target ? target[prop] : () => {}; },
    set(target, prop, val) { target[prop] = val; return true; },
  }),
});
globalThis.document = { createElement: () => fakeCanvas() };
globalThis.Request = class Request { constructor(url) { this.url = String(url); } };
globalThis.fetch = async (input) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const rel = String(url).replace(/^\.\//, "");
  const fp = path.join(ROOT, rel);
  if (!fs.existsSync(fp)) return { ok: false, status: 404 };
  const buf = fs.readFileSync(fp);
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(buf.toString("utf8")),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
};

const THREE = await import("three");
const { TILE_SIZE, LANDMARKS, getNeighborhoodAt } = await import(pathToFileURL(path.join(ROOT, "src", "geo_santo_domingo.js")).href);
const {
  OZAMA_WEST_BANK,
  OZAMA_EAST_BANK,
  OZAMA_CHANNEL_POLYGON,
  BRIDGE_EXCLUSIONS,
  CHANNEL_BUOYS,
  MOORED_VESSELS,
  MARITIME_ROUTES,
  isPointInPolygon,
  isPointInOBB,
  isPointInsideBridgeOrPier,
  isPointInNavigableWater,
} = await import(pathToFileURL(path.join(ROOT, "src", "geo_waterfront.js")).href);
const {
  SUPPRESSED_BUILDING_IDS,
  HERO_BUILDING_OVERRIDES,
  isPointInZonaColonial,
  resolveRoadOverride,
} = await import(pathToFileURL(path.join(ROOT, "src", "zona_colonial_data.js")).href);
const { GeoData } = await import(pathToFileURL(path.join(ROOT, "src", "geodata.js")).href);
const { WorldManager } = await import(pathToFileURL(path.join(ROOT, "src", "world.js")).href);

function extractCleanRing(pts, ox, oz) {
  let n = pts.length >> 1;
  if (n < 3) return null;
  if (n > 3 && Math.abs(pts[0] - pts[(n - 1) * 2]) < 1e-3 && Math.abs(pts[1] - pts[(n - 1) * 2 + 1]) < 1e-3) n--;
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2] + ox, z = pts[i * 2 + 1] + oz;
    if (out.length >= 2 && (x - out[out.length - 2]) ** 2 + (z - out[out.length - 1]) ** 2 < 0.01) continue;
    out.push(x, z);
  }
  if (out.length >= 6 && (out[0] - out[out.length - 2]) ** 2 + (out[1] - out[out.length - 1]) ** 2 < 0.01) out.length -= 2;
  const m = out.length >> 1;
  if (m < 3) return null;
  let area2 = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    area2 += out[i * 2] * out[j * 2 + 1] - out[j * 2] * out[i * 2 + 1];
  }
  if (Math.abs(area2) < 1.0) return null;
  let cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < m; i++) {
    const x = out[i * 2], z = out[i * 2 + 1];
    cx += x; cz += z;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return { pts: out, n: m, cx: cx / m, cz: cz / m, x0, x1, z0, z1 };
}

function pointInRing(px, pz, pts, n) {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2], zi = pts[i * 2 + 1];
    const xj = pts[j * 2], zj = pts[j * 2 + 1];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const manifest = JSON.parse(fs.readFileSync(path.join(WORLD_DIR, "manifest.json"), "utf8"));
const geo = new GeoData("./world/santo_domingo/");
await geo.init();
const scene = new THREE.Scene();
const world = new WorldManager(scene, geo);
await world._overlaysPromise;

const failures = [];
function check(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}\n  -> ${err.message}`);
    failures.push(`${name}: ${err.message}`);
  }
}

// 1. Tile Corpus Integrity (2,931 tiles)
check("1. All 2,931 .bin tiles match manifest.existingTiles with zero duplicates/missing", () => {
  const diskKeys = new Set(
    fs.readdirSync(WORLD_DIR)
      .filter((f) => /^tile_-?\d+_-?\d+\.bin$/.test(f))
      .map((f) => f.replace(/^tile_|\.bin$/g, ""))
  );
  assert.equal(manifest.existingTiles.length, 2931);
  assert.equal(new Set(manifest.existingTiles).size, 2931);
  assert.equal(diskKeys.size, 2931);
  for (const k of manifest.existingTiles) assert.ok(diskKeys.has(k), `Missing disk tile ${k}`);
});

// 2. Maritime & Seawall Safety
check("2. All buoys, moored vessels, routes & seawalls satisfy navigable water & bridge exclusions", () => {
  for (const b of CHANNEL_BUOYS) {
    assert.ok(isPointInNavigableWater(b.x, b.z, 2.5), `Buoy ${b.id} outside navigable water`);
  }
  for (const v of MOORED_VESSELS) {
    assert.ok(isPointInNavigableWater(v.x, v.z, v.halfBeam), `Moored ${v.id} outside navigable water`);
  }
  for (const r of MARITIME_ROUTES) {
    for (let i = 0; i < r.waypoints.length; i++) {
      const a = r.waypoints[i], b = r.waypoints[(i + 1) % r.waypoints.length];
      const steps = Math.max(8, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        assert.ok(isPointInNavigableWater(x, z, r.halfBeam), `Route ${r.id} seg ${i} hits land/pier at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
  }
  for (const [bankPts, stopZ] of [[OZAMA_WEST_BANK, 45.0], [OZAMA_EAST_BANK, 240.0]]) {
    for (let i = 0; i < bankPts.length - 1; i++) {
      const [ax, az] = bankPts[i], [bx, bz] = bankPts[i + 1];
      if (az > stopZ && bz > stopZ) continue;
      const dx = bx - ax, dz = bz - az, segLen = Math.hypot(dx, dz);
      if (segLen < 0.8) continue;
      const nSub = Math.max(1, Math.ceil(segLen / 16));
      for (let s = 0; s < nSub; s++) {
        const t0 = s / nSub, t1 = (s + 1) / nSub;
        const sx0 = ax + dx * t0, sz0 = az + dz * t0;
        const sx1 = ax + dx * t1, sz1 = az + dz * t1;
        const mx = (sx0 + sx1) * 0.5, mz = (sz0 + sz1) * 0.5;
        if (
          isPointInsideBridgeOrPier(mx, mz, 1.5, { bridges: true, piers: true, seawallMode: true }) ||
          isPointInsideBridgeOrPier(sx0, sz0, 0.5, { bridges: true, piers: true, seawallMode: true }) ||
          isPointInsideBridgeOrPier(sx1, sz1, 0.5, { bridges: true, piers: true, seawallMode: true })
        ) continue;
        for (const br of BRIDGE_EXCLUSIONS) {
          assert.ok(!isPointInOBB(mx, mz, br.cx, br.cz, br.halfLen, br.halfWid, br.yaw, 0), `Seawall hits bridge ${br.id} at (${mx.toFixed(1)}, ${mz.toFixed(1)})`);
        }
      }
    }
  }
});

// 3. Live WorldManager prop/tree placement vs HERO_BUILDING_OVERRIDES & cross-tile buildings
await (async () => {
  // Load 4x4 block covering Zona Colonial core + immediate neighbors
  for (let tx = 2; tx <= 5; tx++) {
    for (let tz = -3; tz <= 0; tz++) {
      const tile = await geo.loadTile(tx, tz);
      if (!tile) continue;
      const k = world.key(tx, tz);
      const rec = world.buildTile(tile, k);
      world.tiles.set(k, rec);
      world._addTileToGlobalColl(k, rec);
    }
  }
})();

check("3. Live WorldManager trees/props in Zona Colonial must not clip inside roads, HERO_BUILDING_OVERRIDES, or neighbor buildings", () => {
  const zcCore = [[3, -1], [3, -2], [4, -1], [4, -2]];
  const gtBldgs = [];
  const gtRoads = [];
  for (const rec of world.tiles.values()) {
    for (const s of rec.roadSegs) gtRoads.push({ ...s, owner: `${rec.tile.tx}_${rec.tile.tz}` });
    for (const b of rec.tile.bldgs) {
      const ring = extractCleanRing(b.pts, rec.ox, rec.oz);
      if (!ring) continue;
      const bType = geo.str(b.typeIdx);
      if (/roof|canopy|carport|bridge/i.test(bType)) continue;
      if (SUPPRESSED_BUILDING_IDS.has(b.id)) continue;
      gtBldgs.push({
        ...ring,
        id: b.id,
        name: geo.str(b.nameIdx),
        owner: `${rec.tile.tx}_${rec.tile.tz}`,
        isHero: HERO_BUILDING_OVERRIDES.has(b.id),
      });
    }
  }

  function distSqPtSeg(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    if (l2 < 1e-8) return (px - ax) ** 2 + (pz - az) ** 2;
    let t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
    return (px - (ax + vx * t)) ** 2 + (pz - (az + vz * t)) ** 2;
  }

  const propLists = [
    "royalPalms", "coconutPalms", "streetTrees", "tropicalTrees", "colonialOaks",
    "colonialLamps", "poles", "bollards", "trashBins", "hydrants",
    "parkedMotos", "streetBarriers", "utilityBoxes", "busStops", "marketStalls",
    "cafeTerraces", "cafeUmbrellas", "plazaBenches", "signs",
  ];

  const heroHits = [];
  const crossTileHits = [];
  const roadHits = [];
  for (const [tx, tz] of zcCore) {
    const rec = world.tiles.get(world.key(tx, tz));
    assert.ok(rec, `Missing tile ${tx}_${tz}`);
    for (const key of propLists) {
      for (const p of rec.propData[key] || []) {
        for (const s of gtRoads) {
          if (p.x < s.minX || p.x > s.maxX || p.z < s.minZ || p.z > s.maxZ) continue;
          const d2 = distSqPtSeg(p.x, p.z, s.ax, s.az, s.bx, s.bz);
          if (d2 < (s.hw - 0.05) ** 2) {
            roadHits.push(`${tx}_${tz} ${key} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) on ${s.owner} road "${s.name}" (d=${Math.sqrt(d2).toFixed(2)} < hw=${s.hw.toFixed(2)})`);
            break;
          }
        }
        for (const b of gtBldgs) {
          if (p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1) continue;
          if (pointInRing(p.x, p.z, b.pts, b.n)) {
            if (b.isHero) heroHits.push(`${tx}_${tz} ${key} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside hero ${b.name || b.id}`);
            else if (b.owner !== `${tx}_${tz}`) crossTileHits.push(`${tx}_${tz} ${key} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside neighbor ${b.owner} bldg ${b.name || b.id}`);
          }
        }
      }
    }
  }

  const msgs = [];
  if (heroHits.length) msgs.push(`Props inside HERO_BUILDING_OVERRIDES (${heroHits.length}): ${heroHits.join("; ")}`);
  if (crossTileHits.length) msgs.push(`Props inside neighbor-tile buildings (${crossTileHits.length}): ${crossTileHits.slice(0, 5).join("; ")}`);
  if (roadHits.length) msgs.push(`Props on road ribbons (${roadHits.length}): ${roadHits.slice(0, 5).join("; ")}`);
  assert.equal(msgs.length, 0, msgs.join(" | "));
});

// 4. Soldier.glb must be completely unreferenced in runtime JS/HTML
check("4. Soldier.glb is completely unreferenced in src/ and index.html", () => {
  const files = [
    path.join(ROOT, "index.html"),
    ...fs.readdirSync(path.join(ROOT, "src")).filter((f) => f.endsWith(".js")).map((f) => path.join(ROOT, "src", f)),
  ];
  for (const fp of files) {
    const txt = fs.readFileSync(fp, "utf8");
    assert.ok(!/soldier\.glb/i.test(txt), `Found Soldier.glb reference in ${fp}`);
  }
});

// Load Ozama bridge corridor + far-north Ozama tiles for checks 5-8
await (async () => {
  const extraTiles = [
    [4, -4], [5, -4], [4, -5], [5, -5], [6, -5],
    [5, -11], [6, -11], [13, -19], [13, -22],
  ];
  for (const [tx, tz] of extraTiles) {
    const k = world.key(tx, tz);
    if (world.tiles.has(k)) continue;
    const tile = await geo.loadTile(tx, tz);
    if (!tile) continue;
    const rec = world.buildTile(tile, k);
    world.tiles.set(k, rec);
    world._addTileToGlobalColl(k, rec);
  }
})();

// 5. Río Ozama / bridge tree exclusions
check("5. Zero trees placed inside OZAMA_CHANNEL_POLYGON or any of the 5 BRIDGE_EXCLUSIONS", () => {
  const treeKeys = ["royalPalms", "coconutPalms", "streetTrees", "tropicalTrees", "colonialOaks"];
  const hits = [];
  for (const rec of world.tiles.values()) {
    for (const k of treeKeys) {
      for (const t of rec.propData[k] || []) {
        if (isPointInPolygon(t.x, t.z, OZAMA_CHANNEL_POLYGON)) {
          hits.push(`${rec.tile.tx}_${rec.tile.tz} ${k} (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) inside OZAMA_CHANNEL_POLYGON`);
          continue;
        }
        for (const b of BRIDGE_EXCLUSIONS) {
          if (isPointInOBB(t.x, t.z, b.cx, b.cz, b.halfLen, b.halfWid, b.yaw, 2.0)) {
            hits.push(`${rec.tile.tx}_${rec.tile.tz} ${k} (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) on bridge ${b.id}`);
            break;
          }
        }
      }
    }
  }
  assert.equal(hits.length, 0, `Trees inside Ozama/bridges (${hits.length}): ${hits.slice(0, 6).join("; ")}`);
});

// 6. Bridges & east-bank avenues NOT shrunk to 6.4m cobble
check("6. Bridges & east-bank avenues (Puente Flotante, Puente Mella, Av. 25 de Febrero) are NOT shrunk to 6.4m cobble", () => {
  const overlays = JSON.parse(fs.readFileSync(path.join(WORLD_DIR, "verified_overlays.json"), "utf8"));
  // East-bank coordinates must NOT classify as Zona Colonial
  assert.equal(isPointInZonaColonial(2250, -100), false, "East-bank Villa Duarte wrongly inside Zona Colonial");
  assert.equal(isPointInZonaColonial(1677, -387), true, "Parque Colon must be inside Zona Colonial");

  const targets = [
    { nameRe: /puente flotante/i, label: "Puente Flotante" },
    { nameRe: /mella|puente ram[oó]n mat[ií]as mella/i, label: "Puente Mella" },
    { nameRe: /25 de febrero/i, label: "Av. 25 de Febrero" },
  ];
  for (const tgt of targets) {
    let matched = 0;
    for (const rec of world.tiles.values()) {
      for (const s of rec.roadSegs) {
        if (!tgt.nameRe.test(s.name || "")) continue;
        matched++;
        assert.equal(s.isCobble, false, `${tgt.label} ("${s.name}") wrongly marked isCobble=true`);
        assert.ok(s.effectiveWidth > 6.5, `${tgt.label} ("${s.name}") shrunk to ${s.effectiveWidth}m`);
      }
    }
    assert.ok(matched > 0, `No roadSegs found matching ${tgt.label}`);
  }
  // Also verify resolveRoadOverride directly even if isZonaColonial=true on a bridge/avenue name
  const ovFlot = resolveRoadOverride(999999, "Puente Flotante", 2, 12.0, true, overlays.roadOverrides);
  assert.equal(ovFlot.isCobble, false);
  assert.equal(ovFlot.width, 12.0);
  const ovFeb = resolveRoadOverride(999998, "Avenida 25 de Febrero", 2, 14.0, true, overlays.roadOverrides);
  assert.equal(ovFeb.isCobble, false);
  assert.equal(ovFeb.width, 14.0);
});

// 7. Rotated OBB collider symmetry in src/landmarks.js
check("7. LandmarkManager rotated OBB collide() pushes symmetrically across opposite faces and is idempotent", () => {
  const lmMgr = world.landmarks;
  const singleBoxIds = [
    "alcazar_de_colon", "fortaleza_ozama", "palacio_consistorial",
    "cafe_conde_penalba", "terminal_don_diego", "bluemall", "puerta_san_diego",
  ];
  const r = 0.5;
  for (const id of singleBoxIds) {
    const col = lmMgr._collById.get(id);
    assert.ok(col, `Missing collider for ${id}`);
    assert.ok(!col.kind, `Expected OBB collider for ${id}`);
    const part = col.parts ? col.parts[0] : col;
    if (col.parts) assert.equal(col.parts.length, 1);
    const cxLocal = (part.minX + part.maxX) * 0.5;
    const czLocal = (part.minZ + part.maxZ) * 0.5;
    const toWorld = (lx, lz) => [
      col.x + lx * col.cosInv + lz * col.sinInv,
      col.z - lx * col.sinInv + lz * col.cosInv,
    ];
    const toLocal = (wx, wz) => {
      const dx = wx - col.x, dz = wz - col.z;
      return [dx * col.cos - dz * col.sin, dx * col.sin + dz * col.cos];
    };

    // Probe 0.4m inside each of the 4 faces along local axes
    const inset = 0.4;
    const [wxPosX, wzPosX] = toWorld(part.maxX - inset, czLocal);
    const [wxNegX, wzNegX] = toWorld(part.minX + inset, czLocal);
    const [wxPosZ, wzPosZ] = toWorld(cxLocal, part.maxZ - inset);
    const [wxNegZ, wzNegZ] = toWorld(cxLocal, part.minZ + inset);

    const outPosX = lmMgr.collide(wxPosX, wzPosX, r);
    const outNegX = lmMgr.collide(wxNegX, wzNegX, r);
    const outPosZ = lmMgr.collide(wxPosZ, wzPosZ, r);
    const outNegZ = lmMgr.collide(wxNegZ, wzNegZ, r);

    const [lxP, lzP] = toLocal(outPosX[0], outPosX[1]);
    const [lxN, lzN] = toLocal(outNegX[0], outNegX[1]);
    assert.ok(Math.abs(lxP - (part.maxX + r)) < 1e-3, `${id} +X face push mismatch: ${lxP} vs ${part.maxX + r}`);
    assert.ok(Math.abs(lxN - (part.minX - r)) < 1e-3, `${id} -X face push mismatch: ${lxN} vs ${part.minX - r}`);
    assert.ok(Math.abs(lzP - czLocal) < 1e-3 && Math.abs(lzN - czLocal) < 1e-3, `${id} X-face tangential drift`);
    assert.ok(Math.abs((lxP - cxLocal) + (lxN - cxLocal)) < 1e-3, `${id} X-face asymmetry`);

    const [zxP, zzP] = toLocal(outPosZ[0], outPosZ[1]);
    const [zxN, zzN] = toLocal(outNegZ[0], outNegZ[1]);
    assert.ok(Math.abs(zzP - (part.maxZ + r)) < 1e-3, `${id} +Z face push mismatch: ${zzP} vs ${part.maxZ + r}`);
    assert.ok(Math.abs(zzN - (part.minZ - r)) < 1e-3, `${id} -Z face push mismatch: ${zzN} vs ${part.minZ - r}`);
    assert.ok(Math.abs(zxP - cxLocal) < 1e-3 && Math.abs(zxN - cxLocal) < 1e-3, `${id} Z-face tangential drift`);
    assert.ok(Math.abs((zzP - czLocal) + (zzN - czLocal)) < 1e-3, `${id} Z-face asymmetry`);

    // Idempotency check (just outside pushed position must not move again)
    const again = lmMgr.collide(outPosX[0] + (outPosX[0] - col.x) * 1e-4, outPosX[1] + (outPosX[1] - col.z) * 1e-4, r);
    assert.ok(Math.hypot(again[0] - outPosX[0], again[1] - outPosX[1]) < 0.01, `${id} collide() not idempotent`);
  }

  // Multi-part rotated OBB check on catedral_primada (nave + apse)
  const cat = lmMgr._collById.get("catedral_primada");
  const catToWorld = (lx, lz) => [cat.x + lx * cat.cosInv + lz * cat.sinInv, cat.z - lx * cat.sinInv + lz * cat.cosInv];
  const catToLocal = (wx, wz) => {
    const dx = wx - cat.x, dz = wz - cat.z;
    return [dx * cat.cos - dz * cat.sin, dx * colSin(cat) + dz * cat.cos];
  };
  function colSin(c) { return c.sin; }
  const [cwX, cwZ] = catToWorld(25.6, 0);
  const cOut = lmMgr.collide(cwX, cwZ, r);
  const [clx, clz] = catToLocal(cOut[0], cOut[1]);
  assert.ok(Math.abs(clx - 26.5) < 1e-3 && Math.abs(clz) < 1e-3, `catedral_primada apse push mismatch: (${clx}, ${clz})`);
  const [nwX, nwZ] = catToWorld(-23.8, 7.5);
  const nOut = lmMgr.collide(nwX, nwZ, r);
  const [nlx, nlz] = catToLocal(nOut[0], nOut[1]);
  assert.ok(Math.abs(nlx - (-24.7)) < 1e-3 && Math.abs(nlz - 7.5) < 1e-3, `catedral_primada west portal push mismatch: (${nlx}, ${nlz})`);
});

// 8. Far-north Ozama 13_-19 / 13_-22 classified render_water_surface
check("8. Far-north Ozama tiles 13_-19 and 13_-22 are classified render_water_surface and emit water meshes", () => {
  const overlays = JSON.parse(fs.readFileSync(path.join(WORLD_DIR, "verified_overlays.json"), "utf8"));
  for (const tk of ["13_-19", "13_-22"]) {
    const entries = overlays.waterClassifications?.byTile?.[tk];
    assert.ok(Array.isArray(entries) && entries.length > 0, `Missing waterClassifications for ${tk}`);
    assert.ok(
      entries.some((e) => e.action === "render_water_surface" && /ozama_river/.test(e.classification || "")),
      `Expected render_water_surface for ${tk}, got ${JSON.stringify(entries)}`
    );
    const [tx, tz] = tk.split("_").map(Number);
    const rec = world.tiles.get(world.key(tx, tz));
    assert.ok(rec, `Tile ${tk} not loaded`);
    // Verify buildLanduse emitted water mesh vertices at y=0.028
    let foundWaterY028 = false;
    rec.group.traverse((obj) => {
      if (obj.isMesh && obj.geometry?.attributes?.position) {
        const arr = obj.geometry.attributes.position.array;
        if (arr.length >= 3 && Math.abs(arr[1] - 0.028) < 1e-4) foundWaterY028 = true;
      }
    });
    assert.ok(foundWaterY028, `Tile ${tk} did not emit inland water mesh at y=0.028`);
  }
});

if (failures.length) {
  console.error(`\nCHALLENGE FAILED (${failures.length} failure(s)).`);
  process.exit(1);
}
console.log("\nALL SHARD 1 CHECKS PASSED.");
