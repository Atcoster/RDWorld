import fs from "fs";
import path from "path";

const OUT_DIR = path.resolve("assets/textures/cc0");
fs.mkdirSync(OUT_DIR, { recursive: true });

const TARGETS = [
  { asset: "asphalt_03", maps: [["Rough", "asphalt_03_rough_1k.jpg"]] },
  {
    asset: "concrete_pavers_02",
    fallbackAsset: "concrete_floor_02",
    maps: [
      ["Diffuse", "sidewalk_cc0_diff_1k.jpg"],
      ["nor_gl", "sidewalk_cc0_nor_gl_1k.jpg"],
      ["Rough", "sidewalk_cc0_rough_1k.jpg"],
    ],
  },
  {
    asset: "cobblestone_floor_08",
    fallbackAsset: "cobblestone_05",
    maps: [
      ["Diffuse", "cobble_cc0_diff_1k.jpg"],
      ["nor_gl", "cobble_cc0_nor_gl_1k.jpg"],
      ["Rough", "cobble_cc0_rough_1k.jpg"],
    ],
  },
];

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": "RepDomWorld/2.0" }, signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function downloadFile(url, destPath) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": "RepDomWorld/2.0" }, signal: ctrl.signal });
    if (!r.ok) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 20 * 1024) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

for (const t of TARGETS) {
  let assetId = t.asset;
  let files = await fetchJson(`https://api.polyhaven.com/files/${assetId}`);
  if (!files && t.fallbackAsset) {
    assetId = t.fallbackAsset;
    files = await fetchJson(`https://api.polyhaven.com/files/${assetId}`);
  }
  if (!files) {
    console.warn(`[Phase 4] Could not fetch Poly Haven metadata for ${t.asset}; skipping cleanly.`);
    continue;
  }
  for (const [mapKey, outName] of t.maps) {
    const dest = path.join(OUT_DIR, outName);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 20 * 1024) {
      console.log(`[Phase 4] Already present: ${outName} (${assetId}, CC0)`);
      continue;
    }
    const url = files?.[mapKey]?.["1k"]?.jpg?.url;
    if (!url) {
      console.warn(`[Phase 4] Missing 1k jpg URL for ${assetId}.${mapKey}`);
      continue;
    }
    const ok = await downloadFile(url, dest);
    console.log(
      ok
        ? `[Phase 4] Downloaded ${outName} from Poly Haven '${assetId}' (CC0 1.0)`
        : `[Phase 4] Download failed for ${outName}`
    );
  }
}
