"""Local-only app server. School records stay in the browser by default."""
import argparse
import datetime
import hashlib
import hmac
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import secrets
import sys
from threading import Lock, Timer
import time
import webbrowser

DIST = Path(__file__).resolve().parents[1] / "dist"
HOST = "127.0.0.1"
PORT = 4174
TTL = 35
ALLOWED = {"next", "lessons", "exams", "grades", "tasks", "notices", "add", "open"}


def ollama(path, data=None):
    connection = HTTPConnection(HOST, 11434, timeout=60)
    try:
        connection.request("POST" if data else "GET", path,
                           json.dumps(data) if data else None, {"Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError()
        return json.loads(response.read(2_000_000))
    finally:
        connection.close()


class Server(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR allows a second listener on the same live port.
    allow_reuse_address = sys.platform != "win32"
    # Several windows can install the offline asset cache concurrently.
    request_queue_size = 128

    def __init__(self, port=PORT):
        super().__init__((HOST, port), Handler)
        self.authority = f"{HOST}:{self.server_port}"
        self.origin = "http://" + self.authority
        self.lock = Lock()
        self.session = None

    def handle_error(self, request, client_address):
        print("Échec d’une requête locale.")

    def expire(self):
        with self.lock:
            if self.session and time.monotonic() >= self.session["until"]:
                self.session = None


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *_):
        pass

    def respond(self, value, code=200, mime="application/json"):
        body = value if isinstance(value, bytes) else json.dumps(value).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store" if mime == "application/json" else "no-cache")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; "
                         "img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; "
                         "worker-src 'self' blob:; frame-ancestors 'none'; form-action 'self'; "
                         "base-uri 'none'; object-src 'none'")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def valid_host(self):
        return (self.headers.get("Host") == self.server.authority
                and self.headers.get("Origin", self.server.origin) == self.server.origin
                and self.headers.get("Sec-Fetch-Site") not in {"cross-site", "same-site"})

    def do_GET(self):
        if self.headers.get("Host") != self.server.authority:
            return self.respond({}, 403)
        if self.path.startswith("/noor/"):
            if not self.valid_host():
                return self.respond({}, 403)
            return self.bridge({})
        if self.path == "/health":
            return self.respond({"app": "ipsa-companion"})
        target = self.path.split("?", 1)[0].removeprefix("/") or "index.html"
        if not re.fullmatch(r"(?:assets/)?[a-zA-Z0-9_][a-zA-Z0-9_.-]*", target):
            return self.respond({}, 404)
        file = DIST / target
        if not file.resolve().is_relative_to(DIST) or not file.is_file():
            return self.respond({}, 404)
        mime = {".js": "text/javascript", ".webmanifest": "application/manifest+json",
                ".css": "text/css", ".svg": "image/svg+xml"}.get(file.suffix)
        self.respond(file.read_bytes(), mime=mime or mimetypes.guess_type(target)[0] or "application/octet-stream")

    do_HEAD = do_GET

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0 < n <= 2000000:
                return self.respond({}, 413)
            # Consume a bounded request before closing its socket. Unread bytes
            # can cause Windows to reset the connection instead of delivering 403.
            raw = self.rfile.read(n)
            if not self.valid_host():
                return self.respond({}, 403)
            if self.headers.get_content_type() != "application/json":
                return self.respond({}, 413)
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError()
            if self.path.startswith("/noor/"):
                return self.bridge(data)
            if self.headers.get("Origin") != self.server.origin:
                return self.respond({}, 403)
            if self.path in {"/bridge", "/revoke"}:
                return self.bridge(data)
            if self.path == "/intent":
                return self.classify(data)
            self.respond({}, 404)
        except (ValueError, KeyError, TypeError, RecursionError):
            self.respond({}, 400)

    def classify(self, data):
        question = str(data["question"])[:500]
        try:
            models = [m["name"] for m in ollama("/api/tags")["models"]
                      if not m.get("remote_host") and "cloud" not in m["name"].lower()]
            model = data.get("model")
            if not model:
                return self.respond({"models": models})
            if model not in models:
                return self.respond({}, 400)
            prompt = ("Choisis un seul mot pour cette question étudiante parmi "
                      "demain, devoirs, objectif, priorite, baisse, revisions, prochain. "
                      "Réponds uniquement avec ce mot.")
            result = ollama("/api/chat", {"model": model, "stream": False, "think": False,
                            "messages": [{"role": "system", "content": prompt},
                                         {"role": "user", "content": question}],
                            "options": {"temperature": 0, "num_predict": 15, "num_thread": 4}})
            self.respond({"intent": result["message"]["content"].strip().lower()})
        except Exception:
            self.respond({}, 503)

    def bridge(self, data):
        auth = self.headers.get("Authorization", "")
        if not re.fullmatch("Bearer [0-9a-f]{64}", auth):
            return self.respond({}, 401)
        digest = hashlib.sha256(auth.encode()).digest()
        srv = self.server
        srv.expire()
        with srv.lock:
            session = srv.session
            if session and not hmac.compare_digest(session["digest"], digest):
                return self.respond({}, 403)
            if self.path == "/bridge":
                scopes, snapshot = data["scopes"], data["snapshot"]
                if not isinstance(scopes, list) or not isinstance(snapshot, dict) or not set(scopes) <= ALLOWED:
                    return self.respond({}, 400)
                if not session:
                    session = {"digest": digest, "inbox": []}
                session.update(until=time.monotonic()+TTL, scopes=scopes,
                               snapshot={k: v for k, v in snapshot.items() if k in scopes})
                session["inbox"] = [t for t in session["inbox"] if t["id"] not in data.get("ack", [])]
                srv.session = session
                expiry = Timer(TTL+1, srv.expire)
                expiry.daemon = True
                expiry.start()
                return self.respond({"inbox": session["inbox"]})
            if not session:
                return self.respond({}, 401)
            if self.path == "/revoke":
                srv.session = None
                return self.respond({})
            action = self.path.removeprefix("/noor/")
            if action not in session["scopes"]:
                return self.respond({}, 403)
            if self.command == "GET" and action in session["snapshot"]:
                return self.respond(session["snapshot"][action])
            if self.command == "POST" and action == "add":
                title, deadline = data["title"], data["deadline"]
                if not isinstance(title, str) or not 1 <= len(title.strip()) <= 120 or len(session["inbox"]) >= 20:
                    return self.respond({}, 400)
                datetime.datetime.strptime(deadline, "%Y-%m-%dT%H:%M")
                if len(deadline) != 16:
                    raise ValueError()
                task = {"id": secrets.token_hex(16), "title": title.strip(), "deadline": deadline}
                session["inbox"].append(task)
                return self.respond({"queued": task["id"]}, 202)
            if self.command == "POST" and action == "open":
                return self.respond({"opened": webbrowser.open(srv.origin)})
            self.respond({}, 405)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    if not (DIST / "index.html").exists():
        raise SystemExit("Exécutez npm run build.")
    try:
        server = Server()
    except OSError:
        conn = HTTPConnection(HOST, PORT, timeout=2)
        conn.request("GET", "/health")
        if args.open and json.loads(conn.getresponse().read(128)).get("app") == "ipsa-companion":
            webbrowser.open(f"http://{HOST}:{PORT}/")
            raise SystemExit()
        raise SystemExit("Port indisponible.")
    with server:
        print(server.origin, flush=True)
        if args.open:
            webbrowser.open(server.origin + "/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
