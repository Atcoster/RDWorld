import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright-core");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ART_DIR = process.env.ARTIFACT_DIR || path.join(os.tmpdir(), "repdomworld_artifacts");

function findFreePort(startPort = 18820) {
  return new Promise((resolve, reject) => {
    const tryPort = (p) => {
      const srv = net.createServer();
      srv.unref();
      srv.on("error", () => (p < startPort + 40 ? tryPort(p + 1) : reject(new Error("No free port"))));
      srv.listen(p, "127.0.0.1", () => srv.close(() => resolve(p)));
    };
    tryPort(startPort);
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server timeout at ${url}`);
}

async function main() {
  const port = await findFreePort();
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const server = spawn(process.execPath, [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: ROOT,
    stdio: ["ignore", "inherit", "inherit"],
  });

  const browser = await chromium.launch({
    headless: true,
    args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=d3d11"],
  });
  try {
    console.log("Waiting for vite preview on port", port);
    await waitForServer(`http://127.0.0.1:${port}/`);
    console.log("Server ready, opening page...");
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (e) => { console.error("PAGEERROR:", e.message); errors.push(e.message); });
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") console.log("BROWSER", msg.type(), msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/?time=14:30&weather=clear`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(() => {
      const l = document.getElementById("loading");
      return l && l.classList.contains("hidden") && window.__rdw?.getStats?.().tilesLoaded >= 4;
    }, null, { timeout: 30000 });
    console.log("World loaded!");

    const warpAndShot = async (name, px, pz, yaw, camPitch = 0.14, camDist = 7.5) => {
      await page.evaluate(({ px, pz, yaw, camPitch, camDist }) => {
        const r = window.__rdw;
        r.player.teleport(px, pz, yaw);
        r.player.pitch = camPitch;
        r.player._targetPitch = camPitch;
        r.player.dist = camDist;
        r.player._targetDist = camDist;
        r.player._camDist = camDist;
        r.player._camInitialized = false;
        if (r.world) {
          r.world.update(px, pz);
          for (let k = 0; k < 20; k++) r.world.pump();
        }
      }, { px, pz, yaw, camPitch, camDist });
      await page.waitForFunction(() => (window.__rdw?.world?.pending ?? 0) === 0, null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(1800);
      await page.screenshot({ path: path.join(ART_DIR, name) });
    };

    // Shot 1 exact coordinate: (1874.6, -652.2) looking west across Don Diego & Av Caamano toward cliff
    await warpAndShot("graded_shot1_don_diego.png", 1874.6, -652.2, Math.PI * 0.5, 0.14);
    // Shot 2 exact coordinate: (1840.0, -637.8) looking north along Av Caamano & cliff wall
    await warpAndShot("graded_shot2_caamano_level.png", 1840.0, -637.8, 0.08, 0.18);
    // Overhead view over Don Diego + Av Caamano + Fortaleza
    await warpAndShot("graded_shot3_overview.png", 1865.0, -610.0, Math.PI * 0.5, 0.65, 16.0);
    // Street View @18.474724,-69.8819757 facing NNE (lookDir = -sin(yaw), -cos(yaw) => yaw = -0.35 faces NNE toward Don Diego)
    await warpAndShot("sv_match_don_diego_east.png", 1889.8, -514.0, -0.35, 0.06, 6.2);
    // Street View @18.474724,-69.8819757 facing WSW (yaw = +2.05 faces WSW across median, palms & stone wall)
    await warpAndShot("sv_match_caamano_west.png", 1889.8, -522.2, 2.05, 0.08, 6.2);
    // User upload coordinate 18.47518° N, 69.88213° W facing South along Av. Caamano & Don Diego
    await warpAndShot("sv_match_user_1847518.png", 1873.6, -572.6, Math.PI - 0.18, 0.14, 9.0);
    // Exact user rim coordinate 18.47431° N, 69.88225° W looking down toward Calle El Conde rim & upper trees
    await warpAndShot("fix_el_conde_rim_after.png", 1861.0, -476.4, Math.PI * 0.72, 0.56, 20.0);
    // User latest screenshot coordinate 18.47504° N, 69.88231° W (world 1854.7, -557.1) oblique view matching media_1797465631969_514ce5d9
    await warpAndShot("fix_caamano_557_after.png", 1854.7, -557.1, 0.70, 0.62, 16.0);
    // Ground-level view looking straight west up Escalinata 990002 between B[11] & B[51]
    await warpAndShot("fix_staircase_990002_after.png", 1860.0, -553.0, Math.PI * 0.5, 0.14, 7.5);

    const diag = await page.evaluate(() => {
      const r = window.__rdw;
      const yApron = r.elevation.getSurfaceY(1874.6, -652.2);
      const yRoadL = r.elevation.getSurfaceY(1831.0, -637.8);
      const yRoadC = r.elevation.getSurfaceY(1840.0, -637.8);
      const yRoadR = r.elevation.getSurfaceY(1849.0, -637.8);
      const yUpper = r.elevation.getSurfaceY(1790.0, -637.8);
      let sunken = 0;
      let totalCars = 0;
      const cars = typeof r.traffic?.getVehicles === "function" ? r.traffic.getVehicles() : [];
      for (const v of cars) {
        totalCars++;
        const sy = r.elevation.getSurfaceY(v.x, v.z);
        if (Number.isFinite(v.y) && v.y < sy - 0.12) sunken++;
      }
      return { yApron, yRoadL, yRoadC, yRoadR, crossDiff: Math.abs(yRoadL - yRoadR), yUpper, totalCars, sunken };
    });

    console.log("DIAG:", JSON.stringify(diag));
    console.log("PAGE_ERRORS:", errors.length, errors);
    if (errors.length > 0 || diag.crossDiff > 0.25 || diag.sunken > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close().catch(() => {});
    server.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
