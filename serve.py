"""Local launcher server serving compiled Vite bundle (dist/) plus world/ and assets/."""
import http.server
import os
import sys
import urllib.parse
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.realpath(os.path.join(ROOT, "dist"))
DIST_ASSETS = os.path.realpath(os.path.join(DIST, "assets"))
ALLOWED_DIRS = {
    "assets": os.path.realpath(os.path.join(ROOT, "assets")),
    "world": os.path.realpath(os.path.join(ROOT, "world")),
}

MIME_OVERRIDES = {
    ".bin": "application/octet-stream",
    ".css": "text/css; charset=utf-8",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
    ".html": "text/html; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
}


def _is_within(path: str, base: str) -> bool:
    return path.startswith(base + os.sep)


def _resolve_allowlisted_file(raw_path: str):
    path_part = raw_path.split("?", 1)[0].split("#", 1)[0]
    try:
        decoded = urllib.parse.unquote(path_part)
    except Exception:
        return 400, None
    if "\x00" in decoded or "\\" in decoded or not decoded.startswith("/"):
        return 400, None

    if decoded in ("/", "/index.html"):
        index_file = os.path.realpath(os.path.join(DIST, "index.html"))
        if _is_within(index_file, DIST) and os.path.isfile(index_file):
            return 200, index_file
        return 404, None

    parts = [p for p in decoded.lstrip("/").split("/") if p != ""]
    if not parts or any(p in (".", "..") or p.startswith(".") for p in parts):
        return 403, None

    top = parts[0]
    rel_parts = parts[1:]
    if not rel_parts or top not in ALLOWED_DIRS:
        return 403, None

    if top == "assets":
        dist_cand = os.path.realpath(os.path.join(DIST_ASSETS, *rel_parts))
        if _is_within(dist_cand, DIST_ASSETS) and os.path.isfile(dist_cand):
            return 200, dist_cand

    base_dir = ALLOWED_DIRS[top]
    cand = os.path.realpath(os.path.join(base_dir, *rel_parts))
    if not _is_within(cand, base_dir):
        return 403, None
    if os.path.isdir(cand):
        return 403, None
    if os.path.isfile(cand):
        return 200, cand
    return 404, None


class Handler(http.server.SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(403, "Directory listing disabled")
        return None

    def translate_path(self, path):
        status, target = _resolve_allowlisted_file(path)
        if status == 200 and target:
            return target
        return os.path.join(DIST, "__nonexistent__")

    def send_head(self):
        status, target = _resolve_allowlisted_file(self.path)
        if status != 200 or target is None:
            self.send_error(status)
            return None
        try:
            f = open(target, "rb")
        except OSError:
            self.send_error(404)
            return None
        try:
            fs = os.fstat(f.fileno())
            ext = os.path.splitext(target)[1].lower()
            ctype = MIME_OVERRIDES.get(ext) or self.guess_type(target)
            self.send_response(200)
            self.send_header("Content-type", ctype)
            self.send_header("Content-Length", str(fs.st_size))
            self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
            self.end_headers()
            return f
        except Exception:
            f.close()
            raise

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def main():
    srv = None
    for port in range(8471, 8491):
        try:
            srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if srv is None:
        print("[ERROR] Ningun puerto libre entre 8471 y 8490")
        sys.exit(1)
    url = f"http://127.0.0.1:{srv.server_address[1]}/"
    print(f"RepDomWorld sirviendo en {url}")
    print("Cierra esta ventana (o Ctrl+C) para parar el servidor.")
    try:
        webbrowser.open(url)
    except Exception:
        pass
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
