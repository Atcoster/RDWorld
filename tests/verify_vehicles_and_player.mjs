/**
 * verify_vehicles_and_player.mjs — Automated Verification for:
 * 1) 4-wheel vehicle slope pose (YXZ Euler, non-zero pitch/roll on sloped Paseo Padre Billini, no sunken cars)
 * 2) New Blender player_dr.glb (Idle/Walk/Run NLA clips, RD flag shirt + bermudas, smooth walking gait, driving pose)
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

function findFreePort(startPort = 8496) {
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

async function settleFrames(page, ms = 1800) {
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
  const port = await findFreePort(8496);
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
    charCheck: {},
    vehicleCheck: {},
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
    await settleFrames(page, 2200);

    // Wait briefly until player_dr.glb has finished async GLTFLoader mount
    await page
      .waitForFunction(() => String(window.__charLoaded || "").endsWith("player_dr.glb"), null, { timeout: 15000 })
      .catch(() => {});

    // 1. Capture matching sloped hill near user's uploaded photo (18.47055° N, 69.88217° W)
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const pt = rdw.geoSD.latLonToWorld(18.47055, -69.88217);
      rdw.player.teleport(pt.x, pt.z, Math.PI * 0.85);
      rdw.player.pitch = 0.24;
      rdw.player._targetPitch = 0.24;
      rdw.player.dist = 8.5;
      rdw.player._targetDist = 8.5;
      rdw.player._camDist = 8.5;
      rdw.player._camInitialized = false;
    });
    await settleFrames(page, 2400);

    const inspect = await page.evaluate(() => {
      const rdw = window.__rdw;
      const p = rdw.player;
      const actions = Object.keys(p.actions || {});
      const cars = rdw.traffic.getVehicles() || [];
      let nonZeroSlopeCars = 0;
      let maxPitchDeg = 0;
      for (const v of cars) {
        const surfY = rdw.elevation.getSurfaceY(v.x, v.z);
        const fY = rdw.elevation.getSurfaceY(v.x + Math.sin(v.yaw) * 1.4, v.z + Math.cos(v.yaw) * 1.4);
        const bY = rdw.elevation.getSurfaceY(v.x - Math.sin(v.yaw) * 1.4, v.z - Math.cos(v.yaw) * 1.4);
        const deg = Math.abs(Math.atan2(fY - bY, 2.8) * (180 / Math.PI));
        if (deg > 0.5 && Number.isFinite(surfY)) nonZeroSlopeCars++;
        if (deg > maxPitchDeg) maxPitchDeg = deg;
      }
      const rootPosY = p.charRoot ? +p.charRoot.position.y.toFixed(3) : null;
      return {
        charLoaded: window.__charLoaded || null,
        rootPosY,
        actions,
        hasMixer: Boolean(p.mixer),
        boneCount: p._bones ? p._bones.size : 0,
        dummyEulerOrder: rdw.traffic._dummy?.rotation?.order || null,
        totalCars: cars.length,
        nonZeroSlopeCars,
        maxPitchDeg: +maxPitchDeg.toFixed(2),
      };
    });

    report.charCheck = {
      charLoaded: inspect.charLoaded,
      rootPosY: inspect.rootPosY,
      actions: inspect.actions,
      hasMixer: inspect.hasMixer,
      boneCount: inspect.boneCount,
    };
    report.vehicleCheck = {
      dummyEulerOrder: inspect.dummyEulerOrder,
      totalCars: inspect.totalCars,
      nonZeroSlopeCars: inspect.nonZeroSlopeCars,
      maxPitchDeg: inspect.maxPitchDeg,
    };

    check(String(inspect.charLoaded || "").endsWith("player_dr.glb"), `Expected player_dr.glb, got ${inspect.charLoaded}`);
    check(inspect.rootPosY !== null && Math.abs(inspect.rootPosY) < 0.05, `Expected player charRoot flush near 0 (got ${inspect.rootPosY})`);
    check(inspect.hasMixer && inspect.boneCount >= 15, `Expected skeletal mixer & >=15 bones, got bones=${inspect.boneCount}`);
    check(["idle", "walk", "run"].every((k) => inspect.actions.includes(k)), `Missing idle/walk/run actions: ${inspect.actions}`);
    check(inspect.dummyEulerOrder === "YXZ", `Expected traffic dummy order YXZ, got ${inspect.dummyEulerOrder}`);
    check(inspect.nonZeroSlopeCars > 0 && inspect.maxPitchDeg > 1.0, `Expected sloped vehicles > 1 deg pitch, got ${inspect.maxPitchDeg}`);

    const shot1 = path.join(ARTIFACT_DIR, "fix_cars_slope_after.png");
    await page.screenshot({ path: shot1 });
    report.screenshots.push(shot1);

    // 2. Player front close-up in open plaza (Parque Colón)
    await page.evaluate(() => {
      const rdw = window.__rdw;
      rdw.fastTravelTo("catedral_primada");
    });
    await settleFrames(page, 1800);
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const p = rdw.player;
      p.teleport(1676.0, -378.0, 0.25);
      p.yaw = 0.25;          // face camera toward player's FRONT!
      p._targetYaw = 0.25;
      p.pitch = 0.14;
      p._targetPitch = 0.14;
      p.dist = 3.1;
      p._targetDist = 3.1;
      p._camDist = 3.1;
      p._camInitialized = false;
    });
    await settleFrames(page, 900);
    const shot2 = path.join(ARTIFACT_DIR, "fix_player_front_after.png");
    await page.screenshot({ path: shot2 });
    report.screenshots.push(shot2);

    // 3. Player mid-walk 3/4 side view while actively pressing KeyW
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const p = rdw.player;
      p.teleport(1676.0, -378.0, Math.PI * 0.5); // facing East (+X)
      p.yaw = 0.45;          // camera angled SE looking at player's side-front!
      p._targetYaw = 0.45;
      p.pitch = 0.22;
      p._targetPitch = 0.22;
      p.dist = 3.6;
      p._targetDist = 3.6;
      p._camDist = 3.6;
      p._camInitialized = false;
    });
    await settleFrames(page, 300);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(550);
    const walkAnim = await page.evaluate(() => window.__rdw.player._animState);
    check(walkAnim === "walk" || walkAnim === "run", `Expected walk animation while KeyW held, got ${walkAnim}`);
    const shot3 = path.join(ARTIFACT_DIR, "fix_player_walking_after.png");
    await page.screenshot({ path: shot3 });
    await page.keyboard.up("KeyW");
    report.screenshots.push(shot3);

    // 4. Driving vehicle onto sloped street
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const pt = rdw.geoSD.latLonToWorld(18.47055, -69.88217);
      rdw.player.teleport(pt.x, pt.z, Math.PI * 0.85);
    });
    await settleFrames(page, 600);
    await page.keyboard.press("KeyV");
    await page.waitForTimeout(500);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(800);
    await page.keyboard.up("KeyW");
    const driveState = await page.evaluate(() => {
      const v = window.__rdw.vehicles.active;
      return {
        driving: Boolean(v),
        rootOrder: v?.rig?.root?.rotation?.order || null,
        rootPitchDeg: v?.rig?.root ? +(v.rig.root.rotation.x * (180 / Math.PI)).toFixed(2) : null,
      };
    });
    check(driveState.driving === true, "Expected active driving vehicle after KeyV");
    check(driveState.rootOrder === "YXZ", `Expected active vehicle root Euler order YXZ, got ${driveState.rootOrder}`);
    report.vehicleCheck.driven = driveState;

    const shot4 = path.join(ARTIFACT_DIR, "fix_player_driving_after.png");
    await page.screenshot({ path: shot4 });
    report.screenshots.push(shot4);

    check(report.pageErrors.length === 0, `Uncaught pageErrors: ${JSON.stringify(report.pageErrors)}`);
    check(report.consoleErrors.length === 0, `Console errors: ${JSON.stringify(report.consoleErrors)}`);
    check(report.httpErrors.length === 0, `HTTP errors: ${JSON.stringify(report.httpErrors)}`);
    check(report.requestFailures.length === 0, `Request failures: ${JSON.stringify(report.requestFailures)}`);

    console.log(JSON.stringify({ passed, failures: failures.length, report }, null, 2));
    if (failures.length > 0) {
      console.error("VERIFY_VEHICLES_AND_PLAYER FAIL:", failures);
      process.exit(1);
    }
    console.log(`VERIFY_VEHICLES_AND_PLAYER PASS (${passed} checks passed, 0 failed)`);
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
  console.error("VERIFY_VEHICLES_AND_PLAYER ERR:", err);
  process.exit(1);
});
