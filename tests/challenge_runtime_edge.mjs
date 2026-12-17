/**
 * challenge_runtime_edge.mjs — Orthogonal Gate 2 Empirical Challenger (Shard 2)
 * Probes:
 *   1. High-Density Traffic (200%) & Zona Colonial Boundary Stress
 *   2. Pedestrian Diversity, Road-Stuck Check & Player / ?drive=1 Controls
 *   3. HUD, #nav-labels & ui-design Accessibility (Desktop 1280x720 & Mobile 390x844)
 *   4. Distant Neighborhood Fast-Travel Draw-Call & GPU Memory Leak Probe
 *
 * Uses `python -m http.server <port>` (never serve.py) with guaranteed teardown.
 */
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright-core");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PYTHON_EXE = process.env.PYTHON_BIN || "python";

function findFreePort(startPort = 18792) {
  return new Promise((resolve, reject) => {
    const tryPort = (p) => {
      const srv = net.createServer();
      srv.unref();
      srv.on("error", () => {
        if (p < startPort + 40) tryPort(p + 1);
        else reject(new Error("No free port available"));
      });
      srv.listen(p, "127.0.0.1", () => {
        srv.close(() => resolve(p));
      });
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
    } catch (_) {
      // retry
    }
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

async function settleWorld(page, ms = 1800) {
  await page
    .waitForFunction(() => (window.__rdw?.world?.pending ?? 0) === 0, null, { timeout: 20000 })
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

function attachListeners(page, bag) {
  page.on("pageerror", (err) => bag.pageErrors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") bag.consoleErrors.push(msg.text());
  });
  page.on("requestfailed", (req) => {
    bag.requestFailures.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) bag.httpErrors.push(`${res.status()} ${res.url()}`);
  });
}

async function run() {
  const port = await findFreePort(18792);
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn(
    PYTHON_EXE,
    ["-m", "http.server", String(port), "--bind", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }
  );

  let browser;
  const failures = [];
  const findings = {};

  function record(name, pass, detail) {
    findings[name] = { pass, detail };
    if (pass) {
      console.log(`PASS: ${name} -> ${JSON.stringify(detail)}`);
    } else {
      failures.push(`${name}: ${JSON.stringify(detail)}`);
      console.error(`FAIL: ${name} -> ${JSON.stringify(detail)}`);
    }
  }

  const netBag = {
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    requestFailures: [],
  };

  try {
    await waitForServer(`${baseUrl}/index.html`);
    browser = await chromium.launch({
      headless: true,
      args: [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--use-angle=d3d11",
      ],
    });

    // =========================================================================
    // CONTEXT A: Desktop (1280x720) — Traffic, NPCs, Controls, HUD & Leaks
    // =========================================================================
    const ctxDesktop = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctxDesktop.newPage();
    attachListeners(page, netBag);

    // Instrument CanvasRenderingContext2D.font setter BEFORE page scripts run to catch < 11px canvas text
    await page.addInitScript(() => {
      window.__canvasFontSamples = [];
      const proto = CanvasRenderingContext2D.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "font");
      if (desc && desc.set && desc.get) {
        Object.defineProperty(proto, "font", {
          configurable: true,
          get() {
            return desc.get.call(this);
          },
          set(val) {
            const s = String(val || "");
            const m = s.match(/(\d+(?:\.\d+)?)px/i);
            if (m) {
              const px = parseFloat(m[1]);
              if (px < 11 && window.__canvasFontSamples.length < 200) {
                window.__canvasFontSamples.push({ font: s, px, id: this.canvas ? this.canvas.id : "" });
              }
            }
            return desc.set.call(this, val);
          },
        });
      }
    });

    await page.goto(`${baseUrl}/index.html?landmark=catedral_primada&time=17.5&weather=clear`, {
      waitUntil: "domcontentloaded",
    });
    await waitForWorldReady(page);
    await settleWorld(page, 2200);

    // -------------------------------------------------------------------------
    // PROBE 1: High-Density Traffic (200%) & Zona Colonial Boundary Stress
    // -------------------------------------------------------------------------
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    await page.locator("#studio-traffic-slider").evaluate((el) => {
      el.value = "2";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator("#studio-peds-slider").evaluate((el) => {
      el.value = "1.5";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const sliderDensity = await page.evaluate(() => ({
      trafficDensity: window.__rdw.traffic._densityFactor,
      trafficLabel: document.getElementById("studio-traffic-val")?.textContent,
      pedsDensity: window.__rdw.pedestrians.densityFactor,
    }));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    const trafficStops = ["catedral_primada", "alcazar_de_colon", "parque_colon", "bluemall"];
    const trafficReport = {
      sliderDensity,
      stops: [],
      heavyInZonaColonial: [],
      heavyOnMerino: [],
      activeActiveUnder3m: [],
      activeActiveObbHits: [],
      activeParkedUnder3m: [],
      activeParkedObbHits: [],
    };

    for (const stopId of trafficStops) {
      await page.evaluate((id) => window.__rdw.fastTravelTo(id), stopId);
      await settleWorld(page, 2500);

      // Sample 10 snapshots spaced 300ms apart (3.0s of live simulation at 200% density)
      for (let sampleIdx = 0; sampleIdx < 10; sampleIdx++) {
        await page.waitForTimeout(300);
        const snap = await page.evaluate(() => {
          const rdw = window.__rdw;
          const cars = rdw.traffic.cars || [];
          const parked = rdw.traffic.parked || [];
          const dbg = rdw.traffic.getDebugStats();

          const heavyBad = [];
          const merinoBad = [];
          for (const c of cars) {
            if (c.type !== "bus" && c.type !== "truck") continue;
            const nb = rdw.geoSD.getNeighborhoodAt(c.wx, c.wz);
            if (nb && nb.id === "zona_colonial") {
              heavyBad.push({ type: c.type, x: +c.wx.toFixed(1), z: +c.wz.toFixed(1), edge: c.edge?.name || "" });
            }
            if (c.edge && /arzobispo meri[ñn]o/i.test(c.edge.name || "")) {
              merinoBad.push({ type: c.type, x: +c.wx.toFixed(1), z: +c.wz.toFixed(1), edge: c.edge.name });
            }
          }

          const obbOverlap = (ax, az, ayaw, aHalfW, aHalfL, bx, bz, byaw, bHalfW, bHalfL) => {
            const dx = bx - ax;
            const dz = bz - az;
            const afx = Math.sin(ayaw), afz = Math.cos(ayaw);
            const arx = -afz, arz = afx;
            const bfx = Math.sin(byaw), bfz = Math.cos(byaw);
            const brx = -bfz, brz = bfx;
            const axes = [[afx, afz], [arx, arz], [bfx, bfz], [brx, brz]];
            for (const [ux, uz] of axes) {
              const projDist = Math.abs(dx * ux + dz * uz);
              const rA = aHalfL * Math.abs(afx * ux + afz * uz) + aHalfW * Math.abs(arx * ux + arz * uz);
              const rB = bHalfL * Math.abs(bfx * ux + bfz * uz) + bHalfW * Math.abs(brx * ux + brz * uz);
              if (projDist >= rA + rB - 0.05) return false;
            }
            return true;
          };

          const aaClose = [];
          const aaObbHits = [];
          for (let i = 0; i < cars.length; i++) {
            for (let j = i + 1; j < cars.length; j++) {
              const a = cars[i], b = cars[j];
              const d = Math.hypot(a.wx - b.wx, a.wz - b.wz);
              if (d < 3.0) {
                const hit = obbOverlap(
                  a.wx, a.wz, a.yaw, a.spec.halfWidth, a.spec.length * 0.5,
                  b.wx, b.wz, b.yaw, b.spec.halfWidth, b.spec.length * 0.5
                );
                const item = {
                  d: +d.toFixed(2),
                  obbHit: hit,
                  aType: a.type,
                  bType: b.type,
                  aTrans: Boolean(a.transition),
                  bTrans: Boolean(b.transition),
                  sameEdge: Boolean(a.edge && b.edge && a.edge.id === b.edge.id),
                  twinEdges: Boolean(a.edge && b.edge && (a.edge.twin === b.edge || b.edge.twin === a.edge)),
                  aEdge: a.edge?.name || a.edge?.id,
                  bEdge: b.edge?.name || b.edge?.id,
                  ax: +a.wx.toFixed(1), az: +a.wz.toFixed(1),
                };
                aaClose.push(item);
                if (hit) aaObbHits.push(item);
              }
            }
          }

          const apClose = [];
          const apObbHits = [];
          for (let i = 0; i < cars.length; i++) {
            for (let j = 0; j < parked.length; j++) {
              const a = cars[i], p = parked[j];
              const d = Math.hypot(a.wx - p.wx, a.wz - p.wz);
              if (d < 3.0) {
                const hit = obbOverlap(
                  a.wx, a.wz, a.yaw, a.spec.halfWidth, a.spec.length * 0.5,
                  p.wx, p.wz, p.yaw, p.spec.halfWidth, p.spec.length * 0.5
                );
                const item = {
                  d: +d.toFixed(2),
                  obbHit: hit,
                  aType: a.type,
                  pType: p.type,
                  aTrans: Boolean(a.transition),
                  edge: a.edge?.name || a.edge?.id,
                  ax: +a.wx.toFixed(1), az: +a.wz.toFixed(1),
                };
                apClose.push(item);
                if (hit) apObbHits.push(item);
              }
            }
          }

          return {
            moving: cars.length,
            parked: parked.length,
            busesInColonial: dbg.busesInColonial,
            heavyBad,
            merinoBad,
            aaClose,
            aaObbHits,
            apClose,
            apObbHits,
          };
        });

        for (const h of snap.heavyBad) trafficReport.heavyInZonaColonial.push({ stopId, ...h });
        for (const m of snap.merinoBad) trafficReport.heavyOnMerino.push({ stopId, ...m });
        for (const p of snap.aaClose) trafficReport.activeActiveUnder3m.push({ stopId, sampleIdx, ...p });
        for (const p of snap.aaObbHits) trafficReport.activeActiveObbHits.push({ stopId, sampleIdx, ...p });
        for (const p of snap.apClose) trafficReport.activeParkedUnder3m.push({ stopId, sampleIdx, ...p });
        for (const p of snap.apObbHits) trafficReport.activeParkedObbHits.push({ stopId, sampleIdx, ...p });
        if (sampleIdx === 9) {
          trafficReport.stops.push({ stopId, moving: snap.moving, parked: snap.parked });
        }
      }
    }

    record(
      "1a. Traffic 200% density & zero buses/trucks in Zona Colonial or Calle Arzobispo Merino",
      trafficReport.sliderDensity.trafficDensity === 2 &&
        trafficReport.heavyInZonaColonial.length === 0 &&
        trafficReport.heavyOnMerino.length === 0,
      {
        sliderDensity: trafficReport.sliderDensity,
        stops: trafficReport.stops,
        heavyInZonaColonial: trafficReport.heavyInZonaColonial.slice(0, 5),
        heavyOnMerino: trafficReport.heavyOnMerino.slice(0, 5),
      }
    );

    record(
      "1b. Zero active-active or active-parked vehicle overlaps (< 3.0m / OBB collision) at 200% density",
      trafficReport.activeActiveObbHits.length === 0 &&
        trafficReport.activeParkedObbHits.length === 0 &&
        trafficReport.activeActiveUnder3m.length === 0,
      {
        activeActiveUnder3mCount: trafficReport.activeActiveUnder3m.length,
        activeActiveObbHitCount: trafficReport.activeActiveObbHits.length,
        activeActiveObbSamples: trafficReport.activeActiveObbHits.slice(0, 8),
        activeParkedUnder3mCount: trafficReport.activeParkedUnder3m.length,
        activeParkedObbHitCount: trafficReport.activeParkedObbHits.length,
        activeParkedObbSamples: trafficReport.activeParkedObbHits.slice(0, 8),
      }
    );

    // -------------------------------------------------------------------------
    // PROBE 2: Pedestrian & Player Edge Stress
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__rdw.fastTravelTo("parque_colon"));
    await settleWorld(page, 3000);

    const pedAudit = await page.evaluate(() => {
      const rdw = window.__rdw;
      const pm = rdw.pedestrians;
      const tplUrls = (pm._glbTemplates || []).map((t) => t.url);
      const peds = pm.peds || [];
      const active = peds.filter((p) => p.active);

      const findActualRoadSeg = (x, z, margin = 0.25) => {
        const ts = rdw.world.ts || 400;
        const pad = margin + 24;
        for (const rec of rdw.world.tiles.values()) {
          if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
          for (const s of rec.roadSegs || []) {
            if (s.cls === 6 || s.cls > 5) continue;
            if (x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin) continue;
            const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
            if (l2 < 1e-6) continue;
            const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
            const d2 = (x - (s.ax + dx * t)) ** 2 + (z - (s.az + dz * t)) ** 2;
            if (d2 < (s.hw + margin) ** 2) {
              return { name: s.name || "", cls: s.cls, hw: +s.hw.toFixed(2), dist: +Math.sqrt(d2).toFixed(2) };
            }
          }
        }
        return null;
      };

      const states = {};
      const roles = {};
      const stuckInRoad = [];

      for (const p of active) {
        states[p.state] = (states[p.state] || 0) + 1;
        roles[p.role] = (roles[p.role] || 0) + 1;
        const allowRoad =
          p.state === "crossing" ||
          p.state === "flee" ||
          p.state === "stumble" ||
          p.state === "dodge";
        if (!allowRoad) {
          const hit = findActualRoadSeg(p.x, p.z, 0.25);
          if (hit) {
            stuckInRoad.push({
              id: p.id,
              role: p.role,
              state: p.state,
              x: +p.x.toFixed(2),
              z: +p.z.toFixed(2),
              ...hit,
            });
          }
        }
      }
      return {
        tplCount: tplUrls.length,
        tplUrls,
        busStopsCount: pm.busStops ? pm.busStops.length : 0,
        storefrontsCount: pm.storefronts ? pm.storefronts.length : 0,
        activeCount: active.length,
        dbg: pm.getDebugStats(),
        states,
        roles,
        stuckInRoadCount: stuckInRoad.length,
        stuckInRoad: stuckInRoad.slice(0, 10),
      };
    });

    // Also visit bluemall to sample bus_wait / shop_pause / conversation if not all seen at Parque Colon
    await page.evaluate(() => window.__rdw.fastTravelTo("bluemall"));
    await settleWorld(page, 2500);
    const pedAuditP1 = await page.evaluate(() => {
      const rdw = window.__rdw;
      const pm = rdw.pedestrians;
      const active = (pm.peds || []).filter((p) => p.active);
      const findActualRoadSeg = (x, z, margin = 0.25) => {
        const ts = rdw.world.ts || 400;
        const pad = margin + 24;
        for (const rec of rdw.world.tiles.values()) {
          if (x < rec.ox - pad || x > rec.ox + ts + pad || z < rec.oz - pad || z > rec.oz + ts + pad) continue;
          for (const s of rec.roadSegs || []) {
            if (s.cls === 6 || s.cls > 5) continue;
            if (x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin) continue;
            const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
            if (l2 < 1e-6) continue;
            const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
            const d2 = (x - (s.ax + dx * t)) ** 2 + (z - (s.az + dz * t)) ** 2;
            if (d2 < (s.hw + margin) ** 2) {
              return { name: s.name || "", cls: s.cls, hw: +s.hw.toFixed(2), dist: +Math.sqrt(d2).toFixed(2) };
            }
          }
        }
        return null;
      };
      const states = {};
      const stuckInRoad = [];
      for (const p of active) {
        states[p.state] = (states[p.state] || 0) + 1;
        const allowRoad =
          p.state === "crossing" || p.state === "flee" || p.state === "stumble" || p.state === "dodge";
        if (!allowRoad) {
          const hit = findActualRoadSeg(p.x, p.z, 0.25);
          if (hit) {
            stuckInRoad.push({
              id: p.id,
              role: p.role,
              state: p.state,
              x: +p.x.toFixed(2),
              z: +p.z.toFixed(2),
              ...hit,
            });
          }
        }
      }
      return {
        busStopsCount: pm.busStops ? pm.busStops.length : 0,
        storefrontsCount: pm.storefronts ? pm.storefronts.length : 0,
        activeCount: active.length,
        dbg: pm.getDebugStats(),
        states,
        stuckInRoad,
      };
    });

    const expectedGlbs = [
      "ped_casual_3.glb",
      "ped_casual_4.glb",
      "ped_vendor.glb",
      "ped_student.glb",
      "ped_worker.glb",
    ];
    const missingPedGlbs = expectedGlbs.filter((f) => !pedAudit.tplUrls.some((u) => u.includes(f)));
    const combinedStates = { ...pedAudit.states };
    for (const [k, v] of Object.entries(pedAuditP1.states)) {
      combinedStates[k] = (combinedStates[k] || 0) + v;
    }

    record(
      "2a. Diverse NPC GLBs loaded & states active without non-crossing NPCs inside roads",
      missingPedGlbs.length === 0 &&
        pedAudit.dbg.seatedCount > 0 &&
        (combinedStates.conversation || 0) > 0 &&
        (combinedStates.bus_wait || 0) + (combinedStates.shop_pause || 0) > 0 &&
        pedAudit.stuckInRoadCount === 0 &&
        pedAuditP1.stuckInRoad.length === 0,
      {
        missingPedGlbs,
        parqueColon: {
          tplCount: pedAudit.tplCount,
          busStopsCount: pedAudit.busStopsCount,
          storefrontsCount: pedAudit.storefrontsCount,
          dbg: pedAudit.dbg,
          states: pedAudit.states,
          stuckInRoad: pedAudit.stuckInRoad,
        },
        bluemall: {
          busStopsCount: pedAuditP1.busStopsCount,
          storefrontsCount: pedAuditP1.storefrontsCount,
          dbg: pedAuditP1.dbg,
          states: pedAuditP1.states,
          stuckInRoad: pedAuditP1.stuckInRoad,
        },
      }
    );

    // Player controls: WASD, Shift, Space, click-to-move, V/F/E
    await page.evaluate(() => window.__rdw.fastTravelTo("parque_colon"));
    await settleWorld(page, 1200);
    const pBeforeWalk = await page.evaluate(() => ({ ...window.__rdw.player.pos }));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(700);
    await page.keyboard.press("Space");
    await page.waitForTimeout(250);
    const midJumpY = await page.evaluate(() => ({
      y: +window.__rdw.player.pos.y.toFixed(3),
      onGround: window.__rdw.player.onGround,
    }));
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    await page.waitForTimeout(450);
    const pAfterWalk = await page.evaluate(() => ({ ...window.__rdw.player.pos }));
    const walkDist = Math.hypot(pAfterWalk.x - pBeforeWalk.x, pAfterWalk.z - pBeforeWalk.z);

    // Click-to-move via real mouse click on canvas ground well ahead of player
    await page.mouse.click(900, 420);
    await page.waitForTimeout(150);
    const moveTarget = await page.evaluate(() => window.__rdw.player.getMoveTarget());

    // Summon (V), enter/exit via F and E
    await page.keyboard.press("KeyF");
    await page.waitForTimeout(200);
    let drivingAfterF = await page.evaluate(() => window.__rdw.vehicles.isDriving());
    if (!drivingAfterF) {
      await page.keyboard.press("KeyV");
      await page.waitForTimeout(300);
      drivingAfterF = await page.evaluate(() => window.__rdw.vehicles.isDriving());
    }
    await page.keyboard.press("KeyE"); // exit via E
    await page.waitForTimeout(250);
    const drivingAfterE = await page.evaluate(() => window.__rdw.vehicles.isDriving());
    await page.keyboard.press("KeyF"); // re-enter via F
    await page.waitForTimeout(250);
    const drivingReenterF = await page.evaluate(() => window.__rdw.vehicles.isDriving());
    if (drivingReenterF) {
      await page.keyboard.press("KeyF");
      await page.waitForTimeout(200);
    }

    record(
      "2b. Player WASD, Shift, Space, click-to-move, F/E vehicle toggle preserved",
      walkDist > 1.5 &&
        (midJumpY.y > 0.05 || midJumpY.onGround === false) &&
        moveTarget !== null &&
        drivingAfterF === true &&
        drivingAfterE === false &&
        drivingReenterF === true,
      { walkDist: +walkDist.toFixed(2), midJumpY, moveTarget, drivingAfterF, drivingAfterE, drivingReenterF }
    );

    // -------------------------------------------------------------------------
    // PROBE 3A: Desktop (1280x720) HUD, Nav Labels, Focus, Backdrop & Fonts
    // -------------------------------------------------------------------------
    await page.evaluate(() => window.__rdw.fastTravelTo("catedral_primada"));
    await settleWorld(page, 1800);

    // Check idle HUD + nav-labels
    const desktopIdleUi = await page.evaluate(() => {
      const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
      const pills = Array.from(document.querySelectorAll("#nav-labels .nav-label")).filter(
        (el) => !el.classList.contains("hidden") && el.offsetParent !== null
      );
      const rects = pills.map((el) => ({ text: el.textContent.trim(), r: el.getBoundingClientRect() }));
      const overlaps = [];
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i].r, b = rects[j].r;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 0.5 && oy > 0.5) overlaps.push({ a: rects[i].text, b: rects[j].text, ox, oy });
        }
      }
      let activeBlur = 0;
      const blurEls = [];
      for (const el of document.querySelectorAll("*")) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
        if (bf !== "none" && bf.includes("blur")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            activeBlur++;
            blurEls.push(el.id || el.className);
          }
        }
      }
      const smallDomFonts = [];
      const emojiHits = [];
      for (const el of document.querySelectorAll("#hud *, #nav-labels *")) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const txt = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent.trim())
          .join(" ")
          .trim();
        if (txt) {
          const fs = parseFloat(cs.fontSize);
          if (fs < 11) smallDomFonts.push({ id: el.id || el.className, txt, fs });
          if (emojiRe.test(txt)) emojiHits.push({ id: el.id || el.className, txt });
        }
      }
      return { visibleNav: rects.length, overlaps, activeBlur, blurEls, smallDomFonts, emojiHits };
    });

    // Test #map-modal: focus btn-map -> M -> empty state -> reset -> Esc focus restore
    await page.locator("#btn-map").focus();
    await page.keyboard.press("KeyM");
    await page.waitForTimeout(250);
    const mapOpened = await page.evaluate(() => ({
      open: window.__rdw.hud.mapOpen,
      activeId: document.activeElement?.id,
    }));
    await page.fill("#map-search", "zzzznonexistent");
    await page.waitForTimeout(150);
    const emptyStateInfo = await page.evaluate(() => ({
      countText: document.getElementById("map-results-count")?.textContent,
      hasEmptyState: Boolean(document.querySelector("#map-list .empty-state")),
      cards: document.querySelectorAll("#map-list .dest-card").length,
    }));
    await page.click("#map-list .empty-state .secondary-btn");
    await page.waitForTimeout(150);
    // Zoom in city map >= 3.2x so landmark labels render (exercises canvas font sizes too)
    for (let z = 0; z < 4; z++) {
      await page.click("#btn-map-zoom-in");
      await page.waitForTimeout(50);
    }
    const resetStateInfo = await page.evaluate(() => ({
      searchVal: document.getElementById("map-search")?.value,
      countText: document.getElementById("map-results-count")?.textContent,
      cards: document.querySelectorAll("#map-list .dest-card").length,
    }));
    // Measure backdrop-filter while #map-modal is open
    const mapBlurCount = await page.evaluate(() => {
      let c = 0;
      for (const el of document.querySelectorAll("*")) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
        if (bf !== "none" && bf.includes("blur") && el.getBoundingClientRect().width > 0) c++;
      }
      return c;
    });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    const mapClosedFocus = await page.evaluate(() => ({
      open: window.__rdw.hud.mapOpen,
      activeId: document.activeElement?.id,
    }));

    // Test #studio-drawer: focus btn-studio -> Tab -> sliders, weather, time -> Esc focus restore
    await page.locator("#btn-studio").focus();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    const studioOpened = await page.evaluate(() => ({
      open: window.__rdw.hud.studioOpen,
      activeId: document.activeElement?.id,
    }));
    await page.click('button[data-weather="rain"]');
    await page.click('button[data-time="21.5"]');
    await page.locator("#studio-time-slider").evaluate((el) => {
      el.value = "10.5";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(200);
    const studioUpdated = await page.evaluate(() => ({
      weather: window.__rdw.env.getState().weather,
      timeHours: +window.__rdw.env.getState().timeHours.toFixed(2),
      timeReadout: document.getElementById("studio-time-readout")?.textContent,
    }));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    const studioClosedFocus = await page.evaluate(() => ({
      open: window.__rdw.hud.studioOpen,
      activeId: document.activeElement?.id,
    }));

    const canvasSmallFonts = await page.evaluate(() => window.__canvasFontSamples || []);

    record(
      "3a. Desktop HUD, #map-modal & #studio-drawer flows, focus restore, <=2 blur, >=11px fonts, zero nav overlaps",
      desktopIdleUi.overlaps.length === 0 &&
        desktopIdleUi.activeBlur <= 2 &&
        mapBlurCount <= 2 &&
        desktopIdleUi.smallDomFonts.length === 0 &&
        canvasSmallFonts.length === 0 &&
        desktopIdleUi.emojiHits.length === 0 &&
        mapOpened.open === true &&
        emptyStateInfo.hasEmptyState === true &&
        emptyStateInfo.cards === 0 &&
        resetStateInfo.searchVal === "" &&
        resetStateInfo.cards > 0 &&
        mapClosedFocus.open === false &&
        mapClosedFocus.activeId === "btn-map" &&
        studioOpened.open === true &&
        studioUpdated.weather === "rain" &&
        Math.abs(studioUpdated.timeHours - 10.5) < 0.1 &&
        studioClosedFocus.open === false &&
        studioClosedFocus.activeId === "btn-studio",
      {
        desktopIdleUi,
        canvasSmallFonts: canvasSmallFonts.slice(0, 10),
        mapOpened,
        emptyStateInfo,
        resetStateInfo,
        mapBlurCount,
        mapClosedFocus,
        studioOpened,
        studioUpdated,
        studioClosedFocus,
      }
    );

    // -------------------------------------------------------------------------
    // PROBE 4: Draw-Call & GPU Memory Leak Probe Across 4 Distant Neighborhoods
    // -------------------------------------------------------------------------
    const leakStops = ["catedral_primada", "bluemall", "faro_a_colon", "parque_mirador_sur", "catedral_primada"];
    const leakSamples = [];
    for (const id of leakStops) {
      await page.evaluate((dest) => window.__rdw.fastTravelTo(dest), id);
      await settleWorld(page, 2200);
      const st = await page.evaluate(() => {
        const r = window.__rdw.renderer;
        const s = window.__rdw.getStats();
        return {
          tilesLoaded: s.tilesLoaded,
          drawCalls: s.drawCalls,
          triangles: s.triangles,
          geometries: r.info.memory.geometries,
          textures: r.info.memory.textures,
        };
      });
      leakSamples.push({ stop: id, ...st });
    }
    const firstStop = leakSamples[0];
    const returnStop = leakSamples[leakSamples.length - 1];
    const maxTiles = Math.max(...leakSamples.map((s) => s.tilesLoaded));
    const maxDrawCalls = Math.max(...leakSamples.map((s) => s.drawCalls));
    const geoGrowth = returnStop.geometries - firstStop.geometries;
    const texGrowth = returnStop.textures - firstStop.textures;

    record(
      "4. Draw-call & GPU memory bounded across 4 distant neighborhoods + return",
      maxTiles <= 55 && maxDrawCalls < 2200 && geoGrowth < 250 && texGrowth < 80,
      { leakSamples, geoGrowth, texGrowth }
    );

    await ctxDesktop.close();

    // =========================================================================
    // CONTEXT B: ?drive=1 Direct Boot Physics Check
    // =========================================================================
    const ctxDrive = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const drivePage = await ctxDrive.newPage();
    attachListeners(drivePage, netBag);
    await drivePage.goto(`${baseUrl}/index.html?landmark=malecon&drive=1&time=14.0`, {
      waitUntil: "domcontentloaded",
    });
    await waitForWorldReady(drivePage);
    await settleWorld(drivePage, 2000);

    const driveStart = await drivePage.evaluate(() => ({
      driving: window.__rdw.vehicles.isDriving(),
      av: window.__rdw.vehicles.getActiveVehicle(),
      pos: { ...window.__rdw.player.pos },
    }));
    await drivePage.keyboard.down("ShiftLeft");
    await drivePage.keyboard.down("KeyW");
    await drivePage.waitForTimeout(1200);
    await drivePage.keyboard.down("KeyA");
    await drivePage.keyboard.down("Space");
    await drivePage.waitForTimeout(500);
    await drivePage.keyboard.up("Space");
    await drivePage.keyboard.up("KeyA");
    await drivePage.keyboard.up("KeyW");
    await drivePage.keyboard.up("ShiftLeft");
    const driveEnd = await drivePage.evaluate(() => ({
      av: window.__rdw.vehicles.getActiveVehicle(),
      pos: { ...window.__rdw.player.pos },
      speedo: document.getElementById("speedo-val")?.textContent,
    }));
    const driveDist = Math.hypot(driveEnd.pos.x - driveStart.pos.x, driveEnd.pos.z - driveStart.pos.z);

    record(
      "2c. ?drive=1 spawns drivable vehicle and W/A/Shift/Space physics work",
      driveStart.driving === true && driveDist > 4.0 && Number(driveEnd.speedo) >= 0,
      {
        driving: driveStart.driving,
        type: driveStart.av?.type,
        driveDist: +driveDist.toFixed(2),
        endSpeedKmh: driveEnd.av?.speedKmh,
        speedo: driveEnd.speedo,
      }
    );
    await ctxDrive.close();

    // =========================================================================
    // CONTEXT C: Mobile (390x844) Touch-Target, Nav-Label & Overflow Audit
    // =========================================================================
    const ctxMobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const mobPage = await ctxMobile.newPage();
    attachListeners(mobPage, netBag);
    await mobPage.goto(`${baseUrl}/index.html?landmark=catedral_primada&time=14.0`, {
      waitUntil: "domcontentloaded",
    });
    await waitForWorldReady(mobPage);
    await settleWorld(mobPage, 1800);

    // Set a GPS waypoint so .minimap-wp-chip is visible on mobile
    await mobPage.evaluate(() => window.__rdw.setWaypoint(1676, -384, "Parque Colón"));
    await mobPage.waitForTimeout(200);

    const measureTouchTargets = async (scopeName) =>
      mobPage.evaluate((scope) => {
        const els = Array.from(
          document.querySelectorAll(
            "#hud button, #hud input, #map-modal button, #map-modal input, #studio-drawer button, #studio-drawer input"
          )
        );
        const under44 = [];
        for (const el of els) {
          if (el.closest(".hidden") || el.classList.contains("hidden")) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          if (r.width < 43.5 || r.height < 43.5) {
            under44.push({
              scope,
              id: el.id || el.className,
              tag: el.tagName,
              w: +r.width.toFixed(1),
              h: +r.height.toFixed(1),
            });
          }
        }
        const navPills = Array.from(document.querySelectorAll("#nav-labels .nav-label")).filter(
          (el) => !el.classList.contains("hidden") && el.offsetParent !== null
        );
        const navOverlaps = [];
        for (let i = 0; i < navPills.length; i++) {
          for (let j = i + 1; j < navPills.length; j++) {
            const a = navPills[i].getBoundingClientRect();
            const b = navPills[j].getBoundingClientRect();
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 0.5 && oy > 0.5) navOverlaps.push({ a: navPills[i].textContent, b: navPills[j].textContent });
          }
        }
        return {
          under44,
          navOverlaps,
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
        };
      }, scopeName);

    const mobHud = await measureTouchTargets("hud");
    await mobPage.click("#btn-studio");
    await mobPage.waitForTimeout(200);
    const mobStudio = await measureTouchTargets("studio-drawer");
    await mobPage.click("#btn-close-studio");
    await mobPage.waitForTimeout(150);
    await mobPage.click("#btn-map");
    await mobPage.waitForTimeout(200);
    const mobMap = await measureTouchTargets("map-modal");
    await mobPage.click("#btn-close-map");

    const allUnder44 = [...mobHud.under44, ...mobStudio.under44, ...mobMap.under44];
    record(
      "3b. Mobile (390x844) >=44x44px touch targets, zero nav overlaps, zero horizontal overflow",
      allUnder44.length === 0 &&
        mobHud.navOverlaps.length === 0 &&
        mobHud.scrollW <= mobHud.innerW &&
        mobMap.scrollW <= mobMap.innerW,
      {
        under44Count: allUnder44.length,
        under44: allUnder44,
        navOverlaps: mobHud.navOverlaps,
        scrollW: mobHud.scrollW,
        innerW: mobHud.innerW,
      }
    );

    await ctxMobile.close();

    // -------------------------------------------------------------------------
    // Zero console/page/HTTP errors across ALL probes
    // -------------------------------------------------------------------------
    record(
      "0. Zero console/page/HTTP/network errors across all runtime probes",
      netBag.consoleErrors.length === 0 &&
        netBag.pageErrors.length === 0 &&
        netBag.httpErrors.length === 0 &&
        netBag.requestFailures.length === 0,
      netBag
    );

    if (failures.length > 0) {
      console.error(`\nCHALLENGE FAILED (${failures.length} failure(s)).`);
      process.exitCode = 1;
    } else {
      console.log("\nALL SHARD 2 RUNTIME EDGE CHECKS PASSED.");
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    try {
      serverProc.kill("SIGTERM");
    } catch (_) {}
  }
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
