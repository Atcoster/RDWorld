/**
 * verify_egm_remediation.mjs — Automated Verification & Side-by-Side Capture
 * for the EGM2008 DEM, Plazas/Streets, 3D Steps, Retaining Walls, Urban Overpasses,
 * Terraced Ports, and Tropical Vegetation remediation.
 */
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright-core");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PYTHON_EXE = process.env.PYTHON_BIN || "python";
const ARTIFACT_DIR = process.env.ARTIFACT_DIR || path.join(os.tmpdir(), "repdomworld_artifacts");

function findFreePort(startPort = 8493) {
  return new Promise((resolve, reject) => {
    const tryPort = (p) => {
      const srv = net.createServer();
      srv.unref();
      srv.on("error", () => {
        if (p < startPort + 40) tryPort(p + 1);
        else reject(new Error("No free port available"));
      });
      srv.listen(p, "127.0.0.1", () => srv.close(() => resolve(p)));
    };
    tryPort(startPort);
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`HTTP server did not become ready at ${url}`);
}

async function waitForWorldReady(page, timeoutMs = 45000) {
  await page.waitForFunction(
    () => {
      const rdw = window.__rdw;
      if (!rdw || typeof rdw.getStats !== "function") return false;
      const loading = document.getElementById("loading");
      const hidden = loading && loading.classList.contains("hidden");
      const st = rdw.getStats();
      return Boolean(hidden && st && st.tilesLoaded >= 4);
    },
    null,
    { timeout: timeoutMs }
  );
}

async function settleFrames(page, ms = 2000) {
  await page
    .waitForFunction(() => (window.__rdw?.world?.pending ?? 0) === 0, null, { timeout: 15000 })
    .catch(() => {});
  await page.evaluate(
    (waitMs) =>
      new Promise((resolve) => {
        const start = performance.now();
        function step() {
          if (window.__rdw?.world) window.__rdw.world.pump();
          if (performance.now() - start >= waitMs) resolve();
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      }),
    ms
  );
}

async function main() {
  const port = await findFreePort(8493);
  const baseUrl = `http://127.0.0.1:${port}`;
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const serverProc = spawn(process.execPath, [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let browser;
  const failures = [];
  let passed = 0;
  function check(cond, msg) {
    if (cond) passed++;
    else {
      failures.push(msg);
      console.error("CHECK FAIL:", msg);
    }
  }

  const report = {
    port,
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    requestFailures: [],
    elevations: {},
    sceneChecks: {},
    screenshots: [],
  };

  try {
    await waitForServer(`${baseUrl}/index.html`);
    browser = await chromium.launch({
      headless: true,
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=d3d11"],
    });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    page.on("pageerror", (err) => report.pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") report.consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (req) => {
      report.requestFailures.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) report.httpErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.goto(`${baseUrl}/index.html?time=14.5&weather=clear`, { waitUntil: "domcontentloaded" });
    await waitForWorldReady(page);
    await settleFrames(page, 2400);

    // 1. Verify EGM2008 heights & scene features
    const inspect = await page.evaluate(() => {
      const rdw = window.__rdw;
      const el = rdw.elevation;
      const p2 = rdw.geoSD.latLonToWorld(18.46868, -69.88389);
      const dd = rdw.geoSD.latLonToWorld(18.4728, -69.8824);
      const ozamaRiverPt = { x: 2025, z: -480 }; // Open Ozama channel east of Don Diego
      const puenteDuartePt = { x: 1995, z: -1315 }; // Under/on Puente Duarte/Bosch corridor

      let terrainMeshes = 0;
      let unindexedTerrain = 0;
      let stepsWallsVerts = 0;
      let portRampVerts = 0;
      let overpassVerts = 0;
      let shrubInstances = 0;

      rdw.scene.traverse((obj) => {
        if (obj.name === "tile_terrain" && obj.isMesh) {
          terrainMeshes++;
          if (!obj.geometry || !obj.geometry.index) unindexedTerrain++;
        } else if (obj.name === "tile_steps_and_walls" && obj.isMesh) {
          stepsWallsVerts += obj.geometry?.attributes?.position?.count || 0;
        } else if (obj.name === "PortAccessRampsAndSteps" && obj.isMesh) {
          portRampVerts += obj.geometry?.attributes?.position?.count || 0;
        } else if (obj.name === "UrbanOverpassesGroup") {
          obj.traverse((ch) => {
            if (ch.isMesh) overpassVerts += ch.geometry?.attributes?.position?.count || 0;
          });
        } else if (obj.name === "TropicalShrubs" && obj.isInstancedMesh) {
          shrubInstances += obj.count || 0;
        }
      });

      const donDiegoLm = rdw.world.landmarks?.entries?.get("terminal_don_diego")?.lm || null;
      const fortalezaLm = rdw.world.landmarks?.entries?.get("fortaleza_ozama")?.lm || null;

      return {
        fortalezaShoreY: +el.getTerrainY(p2.x, p2.z).toFixed(2),
        donDiegoCoordY: +el.getTerrainY(dd.x, dd.z).toFixed(2),
        donDiegoLmY: donDiegoLm ? +el.getTerrainY(donDiegoLm.x, donDiegoLm.z).toFixed(2) : null,
        fortalezaLmY: fortalezaLm ? +el.getTerrainY(fortalezaLm.x, fortalezaLm.z).toFixed(2) : null,
        ozamaRiverY: +el.getTerrainY(ozamaRiverPt.x, ozamaRiverPt.z).toFixed(2),
        duarteRiverOrDeckY: +el.getSurfaceY(puenteDuartePt.x, puenteDuartePt.z).toFixed(2),
        terrainMeshes,
        unindexedTerrain,
        stepsWallsVerts,
        portRampVerts,
        overpassVerts,
        shrubInstances,
        manifestElevVer: rdw.manifest?.elevation?.version ?? null,
        manifestBuildings: rdw.manifest?.counts?.buildings ?? null,
      };
    });

    report.elevations = {
      fortalezaShoreY: inspect.fortalezaShoreY,
      donDiegoCoordY: inspect.donDiegoCoordY,
      donDiegoLmY: inspect.donDiegoLmY,
      fortalezaLmY: inspect.fortalezaLmY,
      ozamaRiverY: inspect.ozamaRiverY,
      duarteRiverOrDeckY: inspect.duarteRiverOrDeckY,
      manifestElevVer: inspect.manifestElevVer,
      manifestBuildings: inspect.manifestBuildings,
    };
    report.sceneChecks = {
      terrainMeshes: inspect.terrainMeshes,
      unindexedTerrain: inspect.unindexedTerrain,
      stepsWallsVerts: inspect.stepsWallsVerts,
      portRampVerts: inspect.portRampVerts,
      overpassVerts: inspect.overpassVerts,
      shrubInstances: inspect.shrubInstances,
    };

    check(inspect.manifestElevVer === 2, `manifest elevation version expected 2, got ${inspect.manifestElevVer}`);
    check(inspect.fortalezaShoreY >= 2.8, `Fortaleza waterfront terrace elevation >= 2.8m expected, got ${inspect.fortalezaShoreY}`);
    check((inspect.fortalezaLmY || 0) >= 12.0, `Fortaleza ridge elevation >= 12.0m expected, got ${inspect.fortalezaLmY}`);
    check(inspect.donDiegoCoordY >= 2.2, `Don Diego elevation >= 2.2m expected, got ${inspect.donDiegoCoordY}`);
    check(inspect.ozamaRiverY <= -2.5, `Ozama riverbed <= -2.5m expected, got ${inspect.ozamaRiverY}`);
    check(inspect.terrainMeshes > 0 && inspect.unindexedTerrain === 0, `Unindexed tile_terrain found: ${inspect.unindexedTerrain}/${inspect.terrainMeshes}`);
    check(inspect.stepsWallsVerts > 0, `Expected tile_steps_and_walls verts > 0, got ${inspect.stepsWallsVerts}`);
    check(inspect.portRampVerts > 0, `Expected PortAccessRampsAndSteps verts > 0, got ${inspect.portRampVerts}`);
    check(inspect.overpassVerts > 0, `Expected UrbanOverpassesGroup verts > 0, got ${inspect.overpassVerts}`);
    check(inspect.shrubInstances > 0, `Expected TropicalShrubs instances > 0, got ${inspect.shrubInstances}`);

    // 2. Capture 4 comparison views
    const shots = [
      {
        file: "egm_capture1_parque_san_jose_after.png",
        setup: () => {
          const rdw = window.__rdw;
          const pt = rdw.geoSD.latLonToWorld(18.46942, -69.88495);
          rdw.player.teleport(pt.x, pt.z, Math.PI * 0.88);
          rdw.player.pitch = 0.48;
          rdw.player._targetPitch = 0.48;
          rdw.player.dist = 11.2;
          rdw.player._targetDist = 11.2;
          rdw.player._camDist = 11.2;
          rdw.player._camInitialized = false;
        },
      },
      {
        file: "egm_capture2_fortaleza_waterfront_after.png",
        setup: () => {
          const rdw = window.__rdw;
          const pt = rdw.geoSD.latLonToWorld(18.46868, -69.88389);
          rdw.player.teleport(pt.x, pt.z, Math.PI * 0.92);
          rdw.player.pitch = 0.24;
          rdw.player._targetPitch = 0.24;
          rdw.player.dist = 9.5;
          rdw.player._targetDist = 9.5;
          rdw.player._camDist = 9.5;
          rdw.player._camInitialized = false;
        },
      },
      {
        file: "egm_port_don_diego_levels_after.png",
        setup: () => {
          const rdw = window.__rdw;
          rdw.player.teleport(1945, -408, 0.92);
          rdw.player.pitch = 0.34;
          rdw.player._targetPitch = 0.34;
          rdw.player.dist = 13.5;
          rdw.player._targetDist = 13.5;
          rdw.player._camDist = 13.5;
          rdw.player._camInitialized = false;
        },
      },
      {
        file: "egm_escalinatas_steps_after.png",
        setup: () => {
          const rdw = window.__rdw;
          rdw.player.teleport(1856, -562, -Math.PI * 0.50);
          rdw.player.pitch = 0.26;
          rdw.player._targetPitch = 0.26;
          rdw.player.dist = 10.5;
          rdw.player._targetDist = 10.5;
          rdw.player._camDist = 10.5;
          rdw.player._camInitialized = false;
        },
      },
    ];

    for (const s of shots) {
      await page.evaluate(s.setup);
      await settleFrames(page, 2200);
      const outPath = path.join(ARTIFACT_DIR, s.file);
      await page.screenshot({ path: outPath });
      report.screenshots.push(outPath);
    }

    check(report.pageErrors.length === 0, `Uncaught pageErrors: ${JSON.stringify(report.pageErrors)}`);
    check(report.consoleErrors.length === 0, `Console errors: ${JSON.stringify(report.consoleErrors)}`);
    check(report.httpErrors.length === 0, `HTTP errors: ${JSON.stringify(report.httpErrors)}`);
    check(report.requestFailures.length === 0, `Request failures: ${JSON.stringify(report.requestFailures)}`);

    console.log(JSON.stringify({ passed, failures: failures.length, report }, null, 2));
    if (failures.length > 0) {
      console.error("EGM_REMEDIATION_VERIFY FAIL:", failures);
      process.exit(1);
    }
    console.log(`EGM_REMEDIATION_VERIFY PASS (${passed} checks passed, 0 failed)`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (serverProc && !serverProc.killed) {
      serverProc.kill("SIGTERM");
      setTimeout(() => {
        try {
          if (!serverProc.killed) serverProc.kill("SIGKILL");
        } catch (_) {}
      }, 800).unref();
    }
  }
}

main().catch((err) => {
  console.error("EGM_REMEDIATION_VERIFY ERR:", err);
  process.exit(1);
});
