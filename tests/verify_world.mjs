/**
 * verify_world.mjs — Automated Playwright-core World, Visual, UI, Performance & Gameplay Gate (M7).
 *
 * Uses `python -m http.server <port>` (NEVER serve.py) with guaranteed teardown.
 */
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright-core");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PYTHON_EXE = process.env.PYTHON_BIN || "python";
const SHOT_DIR = path.join(ROOT, "docs", "AUDIT_SCREENSHOTS");
const REF_DIR = process.env.REF_IMAGES_DIR || path.join(os.tmpdir(), "repdomworld_refs");

const REF_IMAGES = {
  ref1_old_ozama: path.join(REF_DIR, "ref1_old_ozama.jpg"),
  ref2_sat_ozama: path.join(REF_DIR, "ref2_sat_ozama.jpg"),
  ref3_sv_merino: path.join(REF_DIR, "ref3_sv_merino.jpg"),
  ref4_old_merino: path.join(REF_DIR, "ref4_old_merino.jpg"),
};

const BASELINE = {
  view1: { drawCalls: 750, triangles: 2428833 },
  view2: { drawCalls: 1614, triangles: 3755979 },
};

function findFreePort(startPort = 18780) {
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

async function measureFrameStalls(page, durationMs = 2000) {
  return page.evaluate(
    (dur) =>
      new Promise((resolve) => {
        let last = performance.now();
        const start = last;
        let maxDt = 0;
        let stallsOver250 = 0;
        let frames = 0;
        function tick(now) {
          const dt = now - last;
          last = now;
          frames++;
          if (frames > 2) {
            if (dt > maxDt) maxDt = dt;
            if (dt > 250) stallsOver250++;
          }
          if (now - start >= dur) {
            resolve({ frames, maxDtMs: +maxDt.toFixed(1), stallsOver250 });
          } else {
            requestAnimationFrame(tick);
          }
        }
        requestAnimationFrame(tick);
      }),
    durationMs
  );
}

async function checkUiAndNavLabels(page, { checkBlur = true } = {}) {
  return page.evaluate(({ checkBlur }) => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    const navContainer = document.getElementById("nav-labels");
    const navPills = navContainer
      ? Array.from(navContainer.querySelectorAll(".nav-label")).filter(
          (el) => !el.classList.contains("hidden") && el.offsetParent !== null
        )
      : [];

    const navRects = navPills.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent || "").trim(),
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    });

    const navOverlaps = [];
    for (let i = 0; i < navRects.length; i++) {
      for (let j = i + 1; j < navRects.length; j++) {
        const a = navRects[i];
        const b = navRects[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 0.5 && oy > 0.5) {
          navOverlaps.push({ a: a.text, b: b.text, ox: +ox.toFixed(1), oy: +oy.toFixed(1) });
        }
      }
    }

    const hudIds = ["hud-location", "hud-toolbar", "hud-radar", "hud-hints", "studio-drawer"];
    const hudRects = [];
    for (const id of hudIds) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains("hidden")) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      hudRects.push({ id, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }

    const navHudOverlaps = [];
    for (const np of navRects) {
      for (const hr of hudRects) {
        const ox = Math.min(np.right, hr.right) - Math.max(np.left, hr.left);
        const oy = Math.min(np.bottom, hr.bottom) - Math.max(np.top, hr.top);
        if (ox > 0.5 && oy > 0.5) {
          navHudOverlaps.push({ nav: np.text, hud: hr.id, ox: +ox.toFixed(1), oy: +oy.toFixed(1) });
        }
      }
    }

    const hudRoot = document.getElementById("hud");
    const uiNodes = [
      ...(hudRoot ? Array.from(hudRoot.querySelectorAll("button, label, span, p, h1, h2, h3, div")) : []),
      ...navPills,
    ];
    const smallFonts = [];
    const emojiHits = [];

    for (const el of uiNodes) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const directText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent.trim())
        .join(" ")
        .trim();
      if (directText) {
        const fsPx = parseFloat(cs.fontSize);
        if (fsPx < 10.9) {
          smallFonts.push({ tag: el.tagName, id: el.id || el.className, text: directText, fontSize: fsPx });
        }
        if (emojiRe.test(directText)) {
          emojiHits.push({ tag: el.tagName, id: el.id || el.className, text: directText });
        }
      }
    }

    let activeBlurCount = 0;
    const blurEls = [];
    if (checkBlur) {
      const allEls = document.querySelectorAll("*");
      for (const el of allEls) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
        if (bf && bf !== "none" && bf.includes("blur")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            activeBlurCount++;
            blurEls.push(el.id || el.className || el.tagName);
          }
        }
      }
    }

    return {
      navVisibleCount: navRects.length,
      navOverlaps,
      navHudOverlaps,
      smallFonts,
      emojiHits,
      activeBlurCount,
      blurEls,
    };
  }, { checkBlur });
}

function makeComparisonComposite(leftPath, rightPath, outPath, leftLabel, rightLabel) {
  const pyCode = `
import sys
from PIL import Image, ImageDraw, ImageFont

left_p, right_p, out_p, l_lbl, r_lbl = sys.argv[1:6]
im1 = Image.open(left_p).convert("RGB")
im2 = Image.open(right_p).convert("RGB")

target_h = 720
def fit_h(im):
    w = max(1, int(round(im.width * (target_h / im.height))))
    return im.resize((w, target_h), Image.Resampling.LANCZOS)

im1 = fit_h(im1)
im2 = fit_h(im2)

gap = 8
banner_h = 36
canvas = Image.new("RGB", (im1.width + im2.width + gap, target_h + banner_h), (14, 18, 24))
canvas.paste(im1, (0, banner_h))
canvas.paste(im2, (im1.width + gap, banner_h))

draw = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 18)
except Exception:
    font = ImageFont.load_default()

draw.text((14, 8), l_lbl, fill=(226, 182, 89), font=font)
draw.text((im1.width + gap + 14, 8), r_lbl, fill=(60, 174, 163), font=font)
canvas.save(out_p, "PNG")
`;
  execFileSync(PYTHON_EXE, ["-c", pyCode, leftPath, rightPath, outPath, leftLabel, rightLabel], {
    stdio: "inherit",
  });
}

async function run() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const port = await findFreePort(18780);
  const baseUrl = `http://127.0.0.1:${port}`;

  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const serverProc = spawn(
    process.execPath,
    [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    }
  );

  let browser;
  const failures = [];
  let passedChecks = 0;
  function check(cond, msg) {
    if (cond) {
      passedChecks++;
    } else {
      failures.push(msg);
      console.error("CHECK FAIL:", msg);
    }
  }

  const results = {
    port,
    renderer: "",
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
    requestFailures: [],
    checks: {},
    screenshots: [],
    passedChecks: 0,
    failures,
  };

  try {
    await waitForServer(`${baseUrl}/index.html`);

    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
      args: [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--use-angle=d3d11",
      ],
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on("pageerror", (err) => results.pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") results.consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (req) => {
      results.requestFailures.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) results.httpErrors.push(`${res.status()} ${res.url()}`);
    });

    // -----------------------------------------------------------------------
    // 1. Default Boot (Zona Colonial) + Core Subsystem Assertions
    // -----------------------------------------------------------------------
    await page.goto(`${baseUrl}/index.html?time=14.5&weather=clear`, {
      waitUntil: "domcontentloaded",
    });
    await waitForWorldReady(page);
    await settleFrames(page, 2200);

    const coreCheck = await page.evaluate(() => {
      const rdw = window.__rdw;
      const stats = rdw.getStats();
      const gl = rdw.renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      const glRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";

      const merinoSegs = [];
      for (const rec of rdw.world.tiles.values()) {
        for (const s of rec.roadSegs || []) {
          if (/Arzobispo Meriño/i.test(s.name || "")) {
            const mx = (s.ax + s.bx) * 0.5;
            const mz = (s.az + s.bz) * 0.5;
            if (s.roadId === 406786260 || mz >= -1048.0) {
              merinoSegs.push({
                roadId: s.roadId,
                effectiveWidth: s.effectiveWidth,
                isCobble: s.isCobble,
                mz: +mz.toFixed(1),
              });
            }
          }
        }
      }

      const vehicles = rdw.traffic.getVehicles().filter((v) => !v.isParked);
      let minVehicleCenterDist = Infinity;
      let closestPair = null;
      for (let i = 0; i < vehicles.length; i++) {
        for (let j = i + 1; j < vehicles.length; j++) {
          const d = Math.hypot(vehicles[i].x - vehicles[j].x, vehicles[i].z - vehicles[j].z);
          if (d < minVehicleCenterDist) {
            minVehicleCenterDist = d;
            closestPair = [vehicles[i].type, vehicles[j].type, +d.toFixed(2)];
          }
        }
      }

      return {
        glRenderer,
        rdwKeys: Object.keys(rdw),
        stats,
        merinoCount: merinoSegs.length,
        merinoMaxWidth: merinoSegs.reduce((m, s) => Math.max(m, s.effectiveWidth || 0), 0),
        merinoAllCobble: merinoSegs.length > 0 && merinoSegs.every((s) => s.isCobble === true),
        activeVehicleCount: vehicles.length,
        minVehicleCenterDist: vehicles.length >= 2 ? +minVehicleCenterDist.toFixed(2) : null,
        closestPair,
      };
    });
    results.renderer = coreCheck.glRenderer;

    check(coreCheck.stats.maritime && coreCheck.stats.maritime.allInWater === true, "maritime.allInWater must be true");
    check(
      coreCheck.stats.maritime && coreCheck.stats.maritime.mooredCount + coreCheck.stats.maritime.movingCount > 0,
      "maritime mooredCount + movingCount must be > 0"
    );
    check(coreCheck.stats.trafficStats?.busesInColonial === 0, `busesInColonial=${coreCheck.stats.trafficStats?.busesInColonial} must be 0`);
    check(coreCheck.activeVehicleCount > 0, "active moving vehicles must be > 0");
    check(
      coreCheck.minVehicleCenterDist === null || coreCheck.minVehicleCenterDist >= 3.0,
      `Stacked/overlapping active vehicles: minDist=${coreCheck.minVehicleCenterDist} (${JSON.stringify(coreCheck.closestPair)})`
    );
    check(coreCheck.merinoCount > 0, "Calle Arzobispo Meriño segments must be loaded");
    check(coreCheck.merinoMaxWidth <= 6.5, `Calle Arzobispo Meriño width ${coreCheck.merinoMaxWidth} > 6.5m`);
    check(coreCheck.merinoAllCobble === true, "Calle Arzobispo Meriño cobblestone must be active");
    check((coreCheck.stats.pedStats?.total || 0) > 0, "pedStats.total must be > 0");

    const uiDefault = await checkUiAndNavLabels(page);
    check(uiDefault.navOverlaps.length === 0, `Default nav label overlaps: ${JSON.stringify(uiDefault.navOverlaps)}`);
    check(uiDefault.navHudOverlaps.length === 0, `Default nav-HUD overlaps: ${JSON.stringify(uiDefault.navHudOverlaps)}`);
    check(uiDefault.smallFonts.length === 0, `Default small HUD fonts <11px: ${JSON.stringify(uiDefault.smallFonts)}`);
    check(uiDefault.emojiHits.length === 0, `Default UI emojis found: ${JSON.stringify(uiDefault.emojiHits)}`);
    check(uiDefault.activeBlurCount <= 2, `Default active backdrop-filter blurs=${uiDefault.activeBlurCount} > 2`);

    results.checks.defaultSpawn = { coreCheck, uiDefault };

    // -----------------------------------------------------------------------
    // 2. View 1: Río Ozama / Alcázar Waterfront (Satellite alt 480 + Aerial 3D)
    // -----------------------------------------------------------------------
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const wp = rdw.geoSD.latLonToWorld(18.4776, -69.8806);
      rdw.player.teleport(wp.x, wp.z, Math.PI);
      rdw.setSatelliteAltitude(480);
      rdw.setSatelliteView(true, true);
    });
    await settleFrames(page, 2600);

    const view1Stats = await page.evaluate(() => window.__rdw.getStats());
    const view1Stalls = await measureFrameStalls(page, 1600);
    const view1SceneCounts = await page.evaluate(() => {
      const r = window.__rdw;
      const counts = {};
      r.scene.traverse((o) => {
        if (!o.visible) return;
        let top = o;
        while (top.parent && top.parent !== r.scene) top = top.parent;
        const k = top.name || top.type;
        if (o.isInstancedMesh) counts[k] = (counts[k] || 0) + (o.count > 0 ? 1 : 0);
        else if (o.isMesh) counts[k] = (counts[k] || 0) + 1;
      });
      return counts;
    });
    const uiView1 = await checkUiAndNavLabels(page);

    check(uiView1.navOverlaps.length === 0, `View1 nav overlaps: ${JSON.stringify(uiView1.navOverlaps)}`);
    check(uiView1.navHudOverlaps.length === 0, `View1 nav-HUD overlaps: ${JSON.stringify(uiView1.navHudOverlaps)}`);

    const v1MaxDraws = Math.ceil(BASELINE.view1.drawCalls * 1.1);
    const v1MaxTris = Math.ceil(BASELINE.view1.triangles * 1.1);
    check(
      view1Stats.drawCalls <= v1MaxDraws,
      `View1 drawCalls=${view1Stats.drawCalls} exceeds baseline+10% (${v1MaxDraws})`
    );
    check(
      view1Stats.triangles <= v1MaxTris,
      `View1 triangles=${view1Stats.triangles} exceeds baseline+10% (${v1MaxTris})`
    );
    check(view1Stalls.stallsOver250 === 0, `View1 had ${view1Stalls.stallsOver250} >250ms stalls (maxDt=${view1Stalls.maxDtMs}ms)`);

    const v1TopPath = path.join(SHOT_DIR, "ozama_waterfront_topdown.png");
    await page.screenshot({ path: v1TopPath });
    results.screenshots.push("docs/AUDIT_SCREENSHOTS/ozama_waterfront_topdown.png");

    // Aerial 3D waterfront shot looking across Don Diego, Alcázar & Sans Soucí
    await page.evaluate(() => {
      const rdw = window.__rdw;
      rdw.setSatelliteView(false, true);
      rdw.player.teleport(1845, -720, Math.PI * 0.72);
      rdw.player.pitch = 0.52;
      rdw.player._targetPitch = 0.52;
      rdw.player._targetDist = 18;
      rdw.player.dist = 18;
    });
    await settleFrames(page, 1800);
    const v1AerialPath = path.join(SHOT_DIR, "ozama_waterfront_after.png");
    await page.screenshot({ path: v1AerialPath });
    results.screenshots.push("docs/AUDIT_SCREENSHOTS/ozama_waterfront_after.png");

    results.checks.view1 = { stats: view1Stats, stalls: view1Stalls, budget: { v1MaxDraws, v1MaxTris }, sceneCounts: view1SceneCounts };

    // -----------------------------------------------------------------------
    // 3. View 2: Zona Colonial / Calle Arzobispo Meriño & Parque Colón
    // -----------------------------------------------------------------------
    await page.evaluate(() => {
      const rdw = window.__rdw;
      const wp = rdw.geoSD.latLonToWorld(18.47351, -69.88449);
      rdw.player.teleport(wp.x, wp.z, Math.PI);
      rdw.player.pitch = 0.16;
      rdw.player._targetPitch = 0.16;
      rdw.player._targetDist = 6.2;
      rdw.player.dist = 6.2;
    });
    await settleFrames(page, 2600);

    const view2Stats = await page.evaluate(() => window.__rdw.getStats());
    const view2Stalls = await measureFrameStalls(page, 1600);
    const uiView2 = await checkUiAndNavLabels(page);

    check(uiView2.navOverlaps.length === 0, `View2 nav overlaps: ${JSON.stringify(uiView2.navOverlaps)}`);
    check(uiView2.navHudOverlaps.length === 0, `View2 nav-HUD overlaps: ${JSON.stringify(uiView2.navHudOverlaps)}`);
    check(view2Stats.trafficStats?.busesInColonial === 0, `View2 busesInColonial=${view2Stats.trafficStats?.busesInColonial} must be 0`);

    const v2MaxDraws = Math.ceil(BASELINE.view2.drawCalls * 1.1);
    const v2MaxTris = Math.ceil(BASELINE.view2.triangles * 1.1);
    check(
      view2Stats.drawCalls <= v2MaxDraws,
      `View2 drawCalls=${view2Stats.drawCalls} exceeds baseline+10% (${v2MaxDraws})`
    );
    check(
      view2Stats.triangles <= v2MaxTris,
      `View2 triangles=${view2Stats.triangles} exceeds baseline+10% (${v2MaxTris})`
    );
    check(view2Stalls.stallsOver250 === 0, `View2 had ${view2Stalls.stallsOver250} >250ms stalls (maxDt=${view2Stalls.maxDtMs}ms)`);

    const v2MerinoPath = path.join(SHOT_DIR, "zona_colonial_merino_after.png");
    await page.screenshot({ path: v2MerinoPath });
    results.screenshots.push("docs/AUDIT_SCREENSHOTS/zona_colonial_merino_after.png");

    // Rotate East toward Café Conde de Peñalba & Parque Colón
    await page.evaluate(() => {
      const rdw = window.__rdw;
      rdw.player.teleport(1624, -395, Math.PI * 0.48);
      rdw.player.pitch = 0.22;
      rdw.player._targetPitch = 0.22;
    });
    await settleFrames(page, 1600);
    await page.screenshot({ path: path.join(SHOT_DIR, "parque_colon_after.png") });
    results.screenshots.push("docs/AUDIT_SCREENSHOTS/parque_colon_after.png");

    results.checks.view2 = { stats: view2Stats, stalls: view2Stalls, budget: { v2MaxDraws, v2MaxTris } };

    // -----------------------------------------------------------------------
    // 4. P0 / P1 / P2 Representative Neighborhood Views
    // -----------------------------------------------------------------------
    const tourStops = [
      {
        name: "plaza_espana_don_diego",
        file: "plaza_espana_don_diego.png",
        fn: () => {
          window.__rdw.player.teleport(1890, -660, Math.PI * 0.85);
          window.__rdw.player.pitch = 0.24;
          window.__rdw.player._targetPitch = 0.24;
        },
      },
      {
        name: "malecon",
        file: "malecon_after.png",
        fn: () => window.__rdw.fastTravelTo("malecon"),
      },
      {
        name: "palacio_nacional",
        file: "palacio_nacional_after.png",
        fn: () => window.__rdw.fastTravelTo("palacio_nacional"),
      },
      {
        name: "piantini_bluemall",
        file: "piantini_bluemall_after.png",
        fn: () => window.__rdw.fastTravelTo("bluemall"),
      },
      {
        name: "mirador_sur",
        file: "mirador_sur_after.png",
        fn: () => window.__rdw.fastTravelTo("parque_mirador_sur"),
      },
      {
        name: "faro_a_colon",
        file: "faro_a_colon_after.png",
        fn: () => window.__rdw.fastTravelTo("faro_a_colon"),
      },
      {
        name: "herrera_haina",
        file: "herrera_haina_after.png",
        fn: () => {
          window.__rdw.player.teleport(-11684, 4629, Math.PI * 0.75);
          window.__rdw.player.pitch = 0.28;
          window.__rdw.player._targetPitch = 0.28;
        },
      },
    ];

    results.checks.neighborhoods = {};
    for (const stop of tourStops) {
      await page.evaluate(stop.fn);
      await settleFrames(page, 2200);
      const st = await page.evaluate(() => window.__rdw.getStats());
      check(st.tilesLoaded > 0, `${stop.name}: no tiles loaded`);
      check(st.maritime?.allInWater === true, `${stop.name}: maritime.allInWater false`);
      await page.screenshot({ path: path.join(SHOT_DIR, stop.file) });
      results.screenshots.push(`docs/AUDIT_SCREENSHOTS/${stop.file}`);
      results.checks.neighborhoods[stop.name] = {
        neighborhood: st.neighborhood,
        tilesLoaded: st.tilesLoaded,
        drawCalls: st.drawCalls,
        triangles: st.triangles,
        fps: st.fps,
      };
    }

    // -----------------------------------------------------------------------
    // 5. Gameplay & Controls Check: Walk, Drive, Time, Weather, Map Modal
    // -----------------------------------------------------------------------
    await page.evaluate(() => window.__rdw.fastTravelTo("catedral_primada"));
    await settleFrames(page, 1800);

    const startPos = await page.evaluate(() => window.__rdw.getStats().pos);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(700);
    await page.keyboard.up("KeyW");
    const afterWalkPos = await page.evaluate(() => window.__rdw.getStats().pos);
    const walkDist = Math.hypot(afterWalkPos.x - startPos.x, afterWalkPos.z - startPos.z);
    check(walkDist > 0.5, `WASD walk did not move player (dist=${walkDist})`);

    await page.keyboard.press("KeyV");
    await page.waitForTimeout(450);
    const driveStart = await page.evaluate(() => window.__rdw.getStats());
    check(driveStart.driving === true, "KeyV vehicle summon should enter driving mode");

    await page.keyboard.down("KeyW");
    await page.waitForTimeout(900);
    await page.keyboard.up("KeyW");
    const driveEnd = await page.evaluate(() => window.__rdw.getStats());
    const driveDist = Math.hypot(driveEnd.pos.x - driveStart.pos.x, driveEnd.pos.z - driveStart.pos.z);
    check(driveDist > 1.0, `Vehicle driving WASD did not move (dist=${driveDist})`);

    await page.keyboard.press("KeyF");
    await page.waitForTimeout(350);
    const afterExit = await page.evaluate(() => window.__rdw.getStats());
    check(afterExit.driving === false, "KeyF should exit driving mode");

    await page.evaluate(() => {
      window.__rdw.env.setTimeOfDay(14.0);
      window.__rdw.env.setWeather("clear");
    });
    await settleFrames(page, 400);
    const envDay = await page.evaluate(() => window.__rdw.getStats().env);
    check(envDay.isNight === false, "14.0 should be daytime");

    await page.evaluate(() => {
      window.__rdw.env.setTimeOfDay(20.5);
      window.__rdw.env.setWeather("rain");
    });
    await settleFrames(page, 600);
    const envNightRain = await page.evaluate(() => window.__rdw.getStats().env);
    check(envNightRain.isNight === true && envNightRain.weather === "rain", "20.5 + rain check failed");

    await page.keyboard.press("KeyM");
    await page.waitForTimeout(300);
    const mapOpened = await page.evaluate(
      () => !document.getElementById("map-modal").classList.contains("hidden")
    );
    check(mapOpened === true, "KeyM should open #map-modal");
    const uiMapOpen = await checkUiAndNavLabels(page);
    check(uiMapOpen.activeBlurCount <= 2, `Blur budget exceeded with map open: ${uiMapOpen.activeBlurCount}`);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const mapClosed = await page.evaluate(
      () => document.getElementById("map-modal").classList.contains("hidden")
    );
    check(mapClosed === true, "Escape should close #map-modal");

    results.checks.gameplay = {
      walkDist: +walkDist.toFixed(2),
      driveDist: +driveDist.toFixed(2),
      envDay,
      envNightRain,
      mapModalToggle: mapOpened && mapClosed,
    };

    await context.close();

    // -----------------------------------------------------------------------
    // 6. Mobile Viewport (390x844) Touch Targets & Responsive Check
    // -----------------------------------------------------------------------
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mobileCtx.newPage();
    mPage.on("pageerror", (err) => results.pageErrors.push(`mobile: ${err}`));
    mPage.on("console", (msg) => {
      if (msg.type() === "error") results.consoleErrors.push(`mobile: ${msg.text()}`);
    });
    mPage.on("response", (res) => {
      if (res.status() >= 400) results.httpErrors.push(`mobile ${res.status()} ${res.url()}`);
    });

    await mPage.goto(`${baseUrl}/index.html?time=14.5`, { waitUntil: "domcontentloaded" });
    await waitForWorldReady(mPage);
    await settleFrames(mPage, 1400);

    const mobileAudit = await mPage.evaluate(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const hudButtons = Array.from(document.querySelectorAll("#hud button"));
      const undersized = [];
      let checked = 0;
      for (const btn of hudButtons) {
        const cs = getComputedStyle(btn);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const r = btn.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        checked++;
        if (r.width < 43.9 || r.height < 43.9) {
          undersized.push({ id: btn.id || btn.className, w: +r.width.toFixed(1), h: +r.height.toFixed(1) });
        }
      }
      return { overflowX, checkedButtons: checked, undersized };
    });

    check(!mobileAudit.overflowX, "Mobile 390x844 has horizontal overflow");
    check(
      mobileAudit.undersized.length === 0,
      `Mobile touch targets < 44x44px: ${JSON.stringify(mobileAudit.undersized)}`
    );
    results.checks.mobile = mobileAudit;
    await mobileCtx.close();

    // -----------------------------------------------------------------------
    // 7. Side-by-Side Comparison Composites Against 4 Uploaded References
    // -----------------------------------------------------------------------
    const composites = [
      [REF_IMAGES.ref1_old_ozama, v1TopPath, "compare_ref1_ozama_old_vs_new.png", "BEFORE (Old Build — Water Cutout & Ramp)", "AFTER (Fixed Ozama Channel, Seawalls & Maritime Fleet)"],
      [REF_IMAGES.ref2_sat_ozama, v1TopPath, "compare_ref2_satellite_vs_new.png", "REFERENCE (Google Maps Satellite — Río Ozama)", "GAME (RepDomWorld 1:1 — Río Ozama & Puerto Don Diego)"],
      [REF_IMAGES.ref3_sv_merino, v2MerinoPath, "compare_ref3_streetview_vs_new.png", "REFERENCE (Street View — C. Arzobispo Meriño)", "GAME (Narrow Cobblestone, Palacio Consistorial & Parque Colón)"],
      [REF_IMAGES.ref4_old_merino, v2MerinoPath, "compare_ref4_merino_old_vs_new.png", "BEFORE (Old Build — Wide Asphalt & Stacked Buses)", "AFTER (6.0m Cobblestone, Zero Buses, Heritage Lamps & NPCs)"],
    ];
    for (const [refPath, gamePath, outName, leftLbl, rightLbl] of composites) {
      if (fs.existsSync(refPath)) {
        makeComparisonComposite(refPath, gamePath, path.join(SHOT_DIR, outName), leftLbl, rightLbl);
        results.screenshots.push(`docs/AUDIT_SCREENSHOTS/${outName}`);
      }
    }

    // -----------------------------------------------------------------------
    // 8. Final Error Gates
    // -----------------------------------------------------------------------
    check(results.pageErrors.length === 0, `Uncaught page errors: ${JSON.stringify(results.pageErrors)}`);
    check(results.consoleErrors.length === 0, `Console errors: ${JSON.stringify(results.consoleErrors)}`);
    check(results.httpErrors.length === 0, `HTTP >=400 errors: ${JSON.stringify(results.httpErrors)}`);
    check(results.requestFailures.length === 0, `Request failures: ${JSON.stringify(results.requestFailures)}`);

    results.passedChecks = passedChecks;
    console.log(JSON.stringify(results, null, 2));

    if (failures.length > 0) {
      console.error(`\nVERIFY_WORLD FAIL (${failures.length} failed, ${passedChecks} passed)`);
      process.exit(1);
    }
    console.log(`\nVERIFY_WORLD PASS (${passedChecks} passed, 0 failed)`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverProc && !serverProc.killed) {
      serverProc.kill("SIGTERM");
      setTimeout(() => {
        try {
          if (!serverProc.killed) serverProc.kill("SIGKILL");
        } catch (_) {}
      }, 1000).unref();
    }
  }
}

run().catch((err) => {
  console.error("VERIFY_WORLD FAIL:", err);
  process.exit(1);
});
