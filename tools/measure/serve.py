"""Serves one commit of this repository on the local network, straight from git, the way GitHub Pages does (gzip, 10 min cache).
Every address starts with /r-<key>-<anything>/. Without the key nothing is answered, and each new <anything> is a first visit
with nothing in the cache."""
import time, sys, subprocess, gzip, mimetypes, re, os, threading, json, hmac
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
REPO = os.environ.get("SITE_REPO") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
mimetypes.add_type("text/javascript", ".js"); mimetypes.add_type("font/woff2", ".woff2"); mimetypes.add_type("image/webp", ".webp")
def git(*a): return subprocess.run(["git", "-C", REPO, *a], capture_output=True)
def start(ref, patch={}, port=0, on_post=None, net="0,0", host="127.0.0.1", key=""):
    commit = git("rev-parse", "--verify", ref + "^{commit}").stdout.decode().strip()
    if not commit: raise SystemExit(f"no such commit: {ref}")
    cache, missing = {}, []
    # net="20,60": all files together get 20 Mbit/s, and each answer waits 60 ms first.
    rate, wait = [float(x) for x in net.split(",")]; lane, free = threading.Lock(), [0.0]
    def send(out, data):
        for i in range(0, len(data), 16384):
            part = data[i:i + 16384]
            with lane: free[0] = due = max(free[0], time.time()) + len(part) * 8 / rate / 1e6
            time.sleep(max(0, due - time.time())); out.write(part)
    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, *a): pass
        def refuse(self, code=403): self.close_connection = True; self.send_response(code); self.send_header("Content-Length", "0"); self.end_headers()
        def do_POST(self):
            if not hmac.compare_digest(self.path.encode(), f"/say/{key}".encode()): return self.refuse()
            try:
                size = int(self.headers.get("Content-Length", 0))
                if not 0 < size <= 60_000_000: return self.refuse(413)
                body = json.dumps(on_post(json.loads(self.rfile.read(size))) if on_post else {}).encode()
            except ValueError: return self.refuse(400)
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        def do_GET(self):
            mine = lambda text: hmac.compare_digest(text[:len(key) + 4].encode(), f"/r-{key}-".encode())
            # An address from the root of the site (/favicon.ico) has no key of its own, but the page it stands on has.
            if not mine(self.path) and not mine(re.sub(r"^https?://[^/]+", "", self.headers.get("Referer", ""))): return self.refuse()
            if wait: time.sleep(wait / 1000)
            path = re.sub(r"^/r-[^/]+", "", self.path.split("?")[0].split("#")[0]).lstrip("/") or "index.html"
            if path not in cache:
                r = git("cat-file", "blob", f"{commit}:{path}")
                kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
                body = r.stdout if r.returncode == 0 else None
                if path in patch: body = patch[path](body.decode()).encode()
                small = gzip.compress(body, 6) if body is not None and re.match(r"text/|image/svg|application/json", kind) else None
                cache[path] = (body, small, kind)
            body, small, kind = cache[path]
            if body is None:
                missing.append(path); self.send_response(404); self.send_header("Content-Length", "0"); self.end_headers(); return
            zipped = small is not None and "gzip" in self.headers.get("Accept-Encoding", "")
            data = small if zipped else body
            self.send_response(200)
            self.send_header("Content-Type", kind + ("; charset=utf-8" if kind.startswith("text/") else ""))
            if zipped: self.send_header("Content-Encoding", "gzip")
            self.send_header("Cache-Control", "max-age=600"); self.send_header("Content-Length", str(len(data))); self.end_headers()
            send(self.wfile, data) if rate else self.wfile.write(data)
    class Quiet(ThreadingHTTPServer):
        def handle_error(self, *a): # Safari drops its connections when a session ends.
            if not isinstance(sys.exc_info()[1], ConnectionError): super().handle_error(*a)
    s = Quiet((host, port), H); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    s.commit, s.missing = commit, missing
    return s
