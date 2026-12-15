"""Local-only app server. School records stay in the browser by default."""
import argparse
import os
import ctypes
import getpass
import tempfile
from http.client import HTTPSConnection, HTTPException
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


def profile_file(name):
    if sys.platform != "win32":
        raise FileNotFoundError()
    return Path(os.environ["LOCALAPPDATA"]) / "IPSA Companion" / name


def dpapi(payload, *, encrypt=False):
    """Use the Windows user's DPAPI key, never machine scope."""
    if sys.platform != "win32" or not 1 <= len(payload) <= 16384:
        raise ValueError()

    class Blob(ctypes.Structure):
        _fields_ = [("length", ctypes.c_uint32), ("data", ctypes.c_void_p)]

    buf = ctypes.create_string_buffer(payload)
    source = Blob(len(payload), ctypes.addressof(buf))
    dest = Blob()
    api = ctypes.windll.crypt32
    operation = api.CryptProtectData if encrypt else api.CryptUnprotectData
    try:
        if not operation(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(dest)):
            raise ValueError("Protection Windows indisponible.")
        return ctypes.string_at(dest.data, dest.length)
    finally:
        ctypes.memset(ctypes.addressof(buf), 0, ctypes.sizeof(buf))
        if dest.data:
            ctypes.memset(dest.data, 0, dest.length)
            ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dest.data))


def calendar_secret():
    token = dpapi(profile_file("edusign.dpapi").read_bytes()).decode("ascii")
    if not re.fullmatch("[a-fA-F0-9]{64}", token):
        raise ValueError()
    return token


def moodle_path(url):
    prefix = "https://moodle.ipsa.fr"
    if not re.fullmatch(r"https://moodle\.ipsa\.fr/calendar/export_execute\.php\?userid=\d+&authtoken=[a-zA-Z0-9_-]{16,160}&preset_what=all&preset_time=recentupcoming",url):
        raise ValueError()
    return url[len(prefix):]


def moodle_feed(url=None):
    if url is None:
        url = dpapi(profile_file("moodle.dpapi").read_bytes()).decode("ascii")
    path = moodle_path(url)
    connection = HTTPSConnection("moodle.ipsa.fr", timeout=15)
    try:
        connection.request("GET",path,headers={"Accept":"text/calendar","Accept-Encoding":"identity"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError()
        raw = response.read(5242881)
        if len(raw)>5242880:
            raise ValueError()
        text = raw.decode("utf-8-sig").strip()
        if not text.startswith("BEGIN:VCALENDAR") or not text.endswith("END:VCALENDAR") or "authtoken=" in text:
            raise ValueError()
        return text
    finally:
        connection.close()


def setup_moodle():
    import tkinter as tk
    from tkinter import ttk
    root = tk.Tk()
    root.title("IPSA Companion - Connexion Moodle")
    root.geometry("535x220")
    frame = ttk.Frame(root,padding=18)
    frame.pack(fill="both",expand=True)
    ttk.Label(frame,text="Lien privé Moodle IPSA · Tous les événements · Les 60 prochains jours").pack(anchor="w")
    value = ttk.Entry(frame,show="*")
    value.pack(fill="x",pady=12)
    status = tk.StringVar(value="Le lien sera chiffré par Windows pour ce profil.")
    def save():
        try:
            url = value.get().strip()
            feed = moodle_feed(url)
            target = profile_file("moodle.dpapi")
            target.parent.mkdir(parents=True,exist_ok=True)
            blob = dpapi(url.encode("ascii"),encrypt=True)
            with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as out:
                out.write(blob)
            os.replace(out.name,target)
            value.delete(0,tk.END)
            status.set(f"Calendrier lié · {feed.count('BEGIN:VEVENT')} événements.")
            button.configure(text="Fermer",command=root.destroy)
        except (ValueError,OSError,HTTPException):
            status.set("Lien incorrect ou accès refusé. Vérifie le calendrier Moodle.")
    button=ttk.Button(frame,text="Vérifier et enregistrer",command=save)
    button.pack(pady=5)
    ttk.Label(frame,textvariable=status).pack(pady=6)
    value.focus_set()
    root.mainloop()


def edusign_feed():
    token = calendar_secret()
    connection = HTTPSConnection("api.edusign.fr", timeout=15)
    try:
        connection.request("GET", "/student/account/ical?calendarToken=" + token,
                           headers={"Accept": "text/calendar", "Accept-Encoding": "identity"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError()
        limit = 5 * 1024 * 1024
        raw = response.read(limit + 1)
        if len(raw) > limit:
            raise ValueError()
        text = raw.decode("utf-8-sig").strip()
        if (not text.startswith("BEGIN:VCALENDAR") or not text.endswith("END:VCALENDAR")
                or "BEGIN:VEVENT" not in text or token in text):
            raise ValueError()
        return text
    finally:
        connection.close()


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


def tutor_providers(credentials):
    account, token, key = (credentials[k] for k in ("account", "token", "groq"))
    if not all(isinstance(s, str) and re.fullmatch(r"[!-~]{0,2048}", s) for s in (account, token, key)):
        raise ValueError()
    providers = []
    if token:
        if not re.fullmatch("[a-fA-F0-9]{32}", account):
            raise ValueError()
        providers.append(("Cloudflare", "api.cloudflare.com",
                          f"/client/v4/accounts/{account}/ai/v1/chat/completions",
                          "@cf/openai/gpt-oss-120b", token))
    if key:
        providers.append(("Groq", "api.groq.com", "/openai/v1/chat/completions",
                          "openai/gpt-oss-120b", key))
    return providers


def save_credentials(credentials):
    if not tutor_providers(credentials):
        raise ValueError()
    target = profile_file("tutor.dpapi")
    target.parent.mkdir(parents=True, exist_ok=True)
    encrypted = dpapi(json.dumps(credentials).encode(), encrypt=True)
    if json.loads(dpapi(encrypted)) != credentials:
        raise ValueError()
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as out:
        temp = Path(out.name)
        out.write(encrypted)
    try:
        os.replace(temp, target)
    finally:
        temp.unlink(missing_ok=True)


def read_credentials():
    try:
        encrypted = profile_file("tutor.dpapi").read_bytes()
    except FileNotFoundError:
        return {"account": "", "token": "", "groq": ""}
    credentials = json.loads(dpapi(encrypted))
    tutor_providers(credentials)
    return credentials


def configure_tutor(edit=False):
    try:
        saved = read_credentials()
    except (ValueError, KeyError, TypeError, OSError):
        print("Clés illisibles sur ce profil. Utilise Configurer_IA.cmd pour les remplacer.")
        if not edit:
            return []
        saved = {"account": "", "token": "", "groq": ""}
    providers = tutor_providers(saved)
    if providers and not edit:
        print("Clés chargées depuis Windows · " + ", ".join(p[0] for p in providers))
        return providers
    print("Cloudflare Workers Free et Groq Free uniquement. Un compte payant peut être facturé.")
    print("Les clés seront chiffrées dans ce profil Windows. Entrée conserve une valeur existante.")
    if input("Comptes gratuits vérifiés ? Tape OUI ou Entrée pour quitter : ").strip().upper() != "OUI":
        return []
    if not sys.stdin.isatty():
        print("Saisie masquée indisponible. Relance depuis la console Windows.")
        return []
    account = input("Cloudflare Account ID (Entrée pour conserver ou ignorer) : ").strip() or saved["account"]
    while account and not re.fullmatch("[a-fA-F0-9]{32}", account):
        account = input("Identifiant invalide. Saisis les 32 caractères ou Entrée : ").strip() or saved["account"]
    token = ""
    if account:
        token = getpass.getpass("Jeton Workers AI (masqué) : ").strip()
        if not token and account == saved["account"]:
            token = saved["token"]
        if not token and saved["token"]:
            print("Changement de compte annulé. Jeton manquant.")
            return providers
    key = getpass.getpass("Clé Groq de secours (masquée, Entrée facultative) : ").strip() or saved["groq"]
    values = {"account": account, "token": token, "groq": key}
    try:
        selected = tutor_providers(values)
        if selected:
            save_credentials(values)
            print("Clés chiffrées enregistrées. Elles seront chargées par Lancer.cmd.")
        else:
            print("Aucune clé saisie.")
        return selected
    except (ValueError, OSError):
        print("Enregistrement impossible. Les clés précédentes restent inchangées.")
        return providers


def tutor(question, providers):
    failures = []
    for name, host, path, model, key in providers:
        connection = HTTPSConnection(host, timeout=24)
        try:
            body = {"model": model, "stream": False, "messages": [
                {"role": "system", "content": "Explique en français les étapes, unités et hypothèses. Signale les incertitudes."},
                {"role": "user", "content": question}]}
            connection.request("POST", path, json.dumps(body),
                               {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
            response = connection.getresponse()
            if response.status == 200:
                data = json.loads(response.read(1000000))
                text = data.get("result", data)["choices"][0]["message"]["content"]
                if isinstance(text, str) and text.strip():
                    return "\n".join(failures + [name + " · " + text.strip()])
                reason = "Réponse vide."
            elif response.status in (402, 429):
                reason = "Quota atteint."
            elif response.status in (401, 403):
                reason = "Accès refusé. Vérifie les identifiants."
            elif response.status >= 500 or response.status == 408:
                reason = "Service indisponible."
            else:
                return name + " · Question refusée."
        except (OSError, HTTPException, ValueError, KeyError, TypeError, IndexError, AttributeError):
            reason = "Connexion ou réponse indisponible."
        finally:
            connection.close()
        failures.append(name + " · " + reason)
    return "\n".join(failures) or "IA inactive. Ferme le serveur et ouvre Lancer.cmd."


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
        self.providers = []
        self.tutor_lock = Lock()
        self.calendar_lock = Lock()
        self.calendar_cache = None
        self.calendar_until = 0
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
            if self.path == "/moodle":
                if self.headers.get("Sec-Fetch-Site") != "same-origin" or data:
                    return self.respond({}, 403)
                with self.server.calendar_lock:
                    if time.monotonic() >= getattr(self.server,"moodle_until",0):
                        try:
                            result = {"ics":moodle_feed()}
                        except FileNotFoundError:
                            result = {"error":"missing"}
                        except (OSError,ValueError,HTTPException,KeyError):
                            result = {"error":"unavailable"}
                        self.server.moodle_cache=result
                        self.server.moodle_until=time.monotonic()+(30 if "ics" in result else 5)
                    result=self.server.moodle_cache
                return self.respond(result)
            if self.path == "/edusign":
                if self.headers.get("Sec-Fetch-Site") != "same-origin" or data:
                    return self.respond({}, 403)
                with self.server.calendar_lock:
                    if time.monotonic() >= self.server.calendar_until:
                        try:
                            result = {"ics": edusign_feed()}
                        except FileNotFoundError:
                            result = {"error": "missing"}
                        except (OSError, ValueError, HTTPException, KeyError):
                            result = {"error": "unavailable"}
                        self.server.calendar_cache = result
                        self.server.calendar_until = time.monotonic() + (30 if "ics" in result else 5)
                    result = self.server.calendar_cache
                return self.respond(result)
            if self.path == "/tutor":
                question = data.get("question")
                if not isinstance(question, str) or not 1 <= len(question.strip()) <= 3000:
                    return self.respond({}, 400)
                if not self.server.tutor_lock.acquire(False):
                    return self.respond({"text": "Une demande est déjà en cours."})
                try:
                    return self.respond({"text": tutor(question.strip(), self.server.providers)})
                finally:
                    self.server.tutor_lock.release()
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
    parser.add_argument("--cloud", action="store_true")
    parser.add_argument("--configure-ia", action="store_true")
    parser.add_argument("--moodle", action="store_true")
    args = parser.parse_args()
    if args.moodle:
        setup_moodle()
        raise SystemExit()
    if args.configure_ia:
        configure_tutor(edit=True)
        raise SystemExit()
    if not (DIST / "index.html").exists():
        raise SystemExit("Exécutez npm run build.")
    try:
        server = Server()
    except OSError:
        if args.cloud:
            raise SystemExit("Ferme la fenêtre du serveur déjà ouvert (Ctrl+C), puis relance Lancer.cmd.")
        conn = HTTPConnection(HOST, PORT, timeout=2)
        conn.request("GET", "/health")
        if args.open and json.loads(conn.getresponse().read(128)).get("app") == "ipsa-companion":
            webbrowser.open(f"http://{HOST}:{PORT}/")
            raise SystemExit()
        raise SystemExit("Port indisponible.")
    with server:
        if args.cloud:
            server.providers = configure_tutor()
        print(server.origin, flush=True)
        if args.open:
            webbrowser.open(server.origin + ("/#assistant" if args.cloud else "/"))
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
