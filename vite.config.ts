import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const MIME_TYPES: Record<string, string> = {
  ".bin": "application/octet-stream",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

function attachStaticDirs(middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void }, rootDir: string) {
  middlewares.use((req, res, next) => {
    const cleanUrl = (req.url || "").split("?")[0].split("#")[0];
    const match = /^\/(world|assets|docs|vendor)\/(.+)$/.exec(cleanUrl);
    if (!match) {
      return next();
    }
    let relPath: string;
    try {
      relPath = decodeURIComponent(cleanUrl.slice(1));
    } catch {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }
    if (relPath.includes("\0") || relPath.includes("\\")) {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }
    if (relPath.split("/").some((seg) => seg.startsWith("."))) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    const allowedRoot = path.resolve(rootDir, match[1]);
    const fullPath = path.resolve(rootDir, relPath);
    if (!fullPath.startsWith(allowedRoot + path.sep)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (!fs.existsSync(fullPath)) {
      return next();
    }
    let realAllowedRoot: string;
    let realFullPath: string;
    try {
      realAllowedRoot = fs.realpathSync(allowedRoot);
      realFullPath = fs.realpathSync(fullPath);
    } catch {
      return next();
    }
    if (!realFullPath.startsWith(realAllowedRoot + path.sep)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (fs.statSync(realFullPath).isDirectory()) {
      return next();
    }
    const ext = path.extname(realFullPath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Content-Type-Options", "nosniff");
    fs.createReadStream(realFullPath).pipe(res);
  });
}

function serveWorldAndAssetsPlugin(): Plugin {
  const rootDir = import.meta.dirname;
  return {
    name: "repdomworld-static-assets",
    configureServer(server) {
      attachStaticDirs(server.middlewares, rootDir);
    },
    configurePreviewServer(server) {
      attachStaticDirs(server.middlewares, rootDir);
    },
  };
}

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [serveWorldAndAssetsPlugin()],
  resolve: {
    alias: {
      "three/addons/loaders/GLTFLoader.js": "three/examples/jsm/loaders/GLTFLoader.js",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
        },
      },
    },
  },
  worker: {
    format: "es",
  },
});
