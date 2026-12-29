#!/usr/bin/env python3
"""North Star server. Python 3.8 or newer, nothing else to install.

  python3 server.py              only this computer can open it
  python3 server.py --lan        phones and tablets on your own Wi-Fi can open it too
  python3 server.py password     change the password and sign every device out

Your entries are saved in ~/north-star-data, never in this folder.
This program never contacts the internet and never updates itself.
"""
import argparse, datetime, getpass, hashlib, hmac, http.cookies, json, os, re, secrets, socket, sqlite3, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

WEB = Path(__file__).resolve().parent / "web"
# The only files that are ever served. Nothing else on the computer can be asked for.
FILES = {"/": ("index.html", "text/html; charset=utf-8"), "/style.css": ("style.css", "text/css; charset=utf-8"),
         "/app.js": ("app.js", "text/javascript; charset=utf-8"), "/store.js": ("store.js", "text/javascript; charset=utf-8"),
         "/icons.js": ("icons.js", "text/javascript; charset=utf-8"), "/icon.png": ("icon.png", "image/png"),
         "/onest.woff2": ("onest.woff2", "font/woff2")}
SESSION = 90 * 24 * 3600        # a device stays signed in this long after its last visit
MAX_BODY = 2 * 1024 * 1024
ROUNDS = 600_000
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; "
       "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
LOGIN = """<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>North Star</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="apple-touch-icon" href="/icon.png">
<style>:root{color-scheme:light dark}body{font:18px system-ui;max-width:320px;margin:20vh auto;padding:0 20px}
input,button{font:inherit;width:100%;box-sizing:border-box;padding:14px;margin-top:12px;border-radius:12px;border:1px solid #8888}
button{background:#2f5bff;color:#fff;border:0;font-weight:700}</style></head><body>
<h1>North Star</h1><form method="post" action="/login"><label>Password
<input type="password" name="password" autocomplete="current-password" autofocus required></label>
<button>Sign in</button></form><p role="alert">MESSAGE</p></body></html>"""


# ---------- what an entry may look like. web/store.js has the same rules ----------
def text(v):
    return isinstance(v, str) and len(v) <= 20000

def yes_no(v):
    return isinstance(v, bool)

def number(lo, hi):
    return lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi

def whole(lo, hi):
    return lambda v: isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi

def date(v):
    try:
        return isinstance(v, str) and bool(re.fullmatch(r"[12]\d{3}-\d\d-\d\d", v, re.A)) and bool(datetime.date.fromisoformat(v))
    except ValueError:
        return False

def month(v):
    return isinstance(v, str) and date(v + "-01")

def ident(v):
    return isinstance(v, str) and bool(re.fullmatch(r"[A-Za-z0-9_-]{1,64}", v))

def maybe(rule):
    return lambda v: v is None or rule(v)

def lines(v):
    return isinstance(v, list) and len(v) <= 100 and all(map(text, v))

def ticks(v):
    return isinstance(v, dict) and len(v) <= 500 and all(ident(k) and yes_no(x) for k, x in v.items())

# collection: (rule for its ids, fields it must have, fields it may have)
RULES = {
    "steps": (ident, {"t": text, "d": date}, {"g": maybe(ident), "done": yes_no, "doneAt": maybe(date), "on": yes_no}),
    "habits": (ident, {"name": text, "per": whole(1, 7), "from": date, "s": lambda v: v in ("c", "r")},
               {"g": maybe(ident), "c": whole(0, 9), "i": ident, "o": number(-1e6, 1e6), "off": maybe(date)}),
    "days": (date, {}, {"h": ticks, "mood": maybe(whole(1, 5)), "sleep": maybe(number(0, 24)), "note": text}),
    "weeks": (date, {}, {"focus": text}),
    "months": (month, {}, {"well": text, "hard": text, "next": text}),
    "goals": (ident, {"n": text}, {"c": whole(0, 9), "i": ident, "o": number(-1e6, 1e6), "off": yes_no,
                                   "line": text, "done": text, "mini": lines, "know": lines}),
    "later": (ident, {"t": text, "by": whole(1000, 2999)}, {"note": text}),
    "setup": (lambda v: v == "main", {}, {"done": yes_no}),
}

def valid(path, entry):
    kind, _, name = path.partition("/")
    if kind not in RULES:
        return False
    name_ok, must, may = RULES[kind]
    if not name_ok(name):
        return False
    if entry is None:
        return True
    return (isinstance(entry, dict) and all(k in entry for k in must)
            and all((must.get(k) or may.get(k) or (lambda v: False))(v) for k, v in entry.items()))


# ---------- storage ----------
class Store:
    def __init__(self, folder):
        self.folder, self.lock = folder, threading.RLock()
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.close(os.open(folder / "north-star.db", os.O_CREAT | os.O_RDWR, 0o600))
        self.db = sqlite3.connect(folder / "north-star.db", check_same_thread=False)
        self.db.executescript("""
          CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, data TEXT, rev INTEGER NOT NULL);
          CREATE INDEX IF NOT EXISTS docs_rev ON docs(rev);
          CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
          CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, seen INTEGER);""")
        if not self.meta("id"):
            with self.db:
                self.db.execute("INSERT INTO meta VALUES('id',?)", (secrets.token_hex(8),))

    def meta(self, k):
        with self.lock:
            row = self.db.execute("SELECT v FROM meta WHERE k=?", (k,)).fetchone()
        return row[0] if row else None

    def set_password(self, password):
        salt = secrets.token_hex(16)
        with self.lock, self.db:
            self.db.execute("INSERT OR REPLACE INTO meta VALUES('salt',?)", (salt,))
            self.db.execute("INSERT OR REPLACE INTO meta VALUES('hash',?)", (digest(password, salt),))
            self.db.execute("DELETE FROM sessions")

    def write(self, docs):
        """All of them or none. An entry that breaks the rules raises ValueError."""
        for p, d in docs.items():
            if not valid(p, d):
                raise ValueError(p)
        rows = [(p, None if d is None else json.dumps(d, separators=(",", ":"))) for p, d in docs.items()]
        with self.lock, self.db:
            rev = self.rev() + 1
            self.db.executemany("INSERT OR REPLACE INTO docs VALUES(?,?,?)", [(p, d, rev) for p, d in rows])

    def rev(self):
        return self.db.execute("SELECT COALESCE(MAX(rev),0) FROM docs").fetchone()[0]

    def changes(self, since, known):
        with self.lock:
            rev, me = self.rev(), self.meta("id")
            reset = known != me or since == 0 or since > rev
            rows = self.db.execute("SELECT path,data FROM docs WHERE rev>?", (0 if reset else since,)).fetchall()
        return {"id": me, "rev": rev, "reset": reset, "docs": {p: json.loads(d) if d else None for p, d in rows if d or not reset}}

    def new_session(self):
        token, now = secrets.token_urlsafe(32), int(time.time())
        with self.lock, self.db:
            self.db.execute("DELETE FROM sessions WHERE seen<?", (now - SESSION,))
            self.db.execute("INSERT INTO sessions VALUES(?,?)", (sha(token), now))
        return token

    def signed_in(self, token):
        if not token:
            return False
        now = int(time.time())
        with self.lock:
            row = self.db.execute("SELECT seen FROM sessions WHERE h=?", (sha(token),)).fetchone()
            if not row or row[0] < now - SESSION:
                return False
            if row[0] < now - 86400:
                with self.db:
                    self.db.execute("UPDATE sessions SET seen=? WHERE h=?", (now, sha(token)))
        return True

    def sign_out(self, token):
        with self.lock, self.db:
            self.db.execute("DELETE FROM sessions WHERE h=?", (sha(token),))

    def backup(self):
        folder = self.folder / "backups"
        folder.mkdir(mode=0o700, exist_ok=True)
        target = folder / time.strftime("north-star-%Y-%m-%d.db")
        if not target.exists():
            part = target.with_suffix(".tmp")
            if part.exists():
                part.unlink()
            os.close(os.open(part, os.O_CREAT | os.O_RDWR, 0o600))
            out = sqlite3.connect(part)
            with self.lock:
                self.db.backup(out)
            out.close()
            part.rename(target)
        for old in sorted(folder.glob("north-star-*.db"))[:-30]:
            old.unlink()

    def backup_loop(self):
        while True:
            try:
                self.backup()
            except Exception as e:
                print("Backup failed:", e, flush=True)
            time.sleep(3600)


def sha(token):
    return hashlib.sha256(token.encode()).hexdigest()


def digest(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ROUNDS).hex()


def ask_password(store):
    while True:
        a = getpass.getpass("Choose a password (at least 10 characters, nothing shows as you type): ")
        if len(a) < 10:
            print("Too short.")
        elif a != getpass.getpass("Type it again: "):
            print("They didn't match.")
        else:
            store.set_password(a)
            print("Password saved.")
            return


# ---------- web server ----------
class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version, timeout = "NorthStar", "", "HTTP/1.1", 30
    store = None
    guard, fails = threading.Lock(), {}  # one password check at a time; address -> (wrong tries, time of the last)

    def log_message(self, *a):
        pass

    def send(self, code, body=b"", kind="application/json", headers=()):
        if isinstance(body, dict):
            body = json.dumps(body, separators=(",", ":"))
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        for k, v in (("Content-Type", kind), ("Content-Length", str(len(body))), ("Cache-Control", "no-store"),
                     ("Content-Security-Policy", CSP), ("X-Content-Type-Options", "nosniff"), ("X-Frame-Options", "DENY"),
                     ("Referrer-Policy", "no-referrer"), ("Cross-Origin-Resource-Policy", "same-origin"), *headers):
            self.send_header(k, v)
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def login_page(self, code=200, message=""):
        self.send(code, LOGIN.replace("MESSAGE", message), "text/html; charset=utf-8")

    def token(self):
        try:
            c = http.cookies.SimpleCookie(self.headers.get("Cookie", "")).get("northstar")
        except http.cookies.CookieError:
            return ""
        return c.value if c else ""

    def body(self, limit):
        size = self.headers.get("Content-Length", "")
        if not re.fullmatch(r"[0-9]{1,9}", size) or int(size) > limit or self.headers.get("Transfer-Encoding"):
            self.close_connection = True
            return None
        return self.rfile.read(int(size))

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path != "/icon.png" and not self.store.signed_in(self.token()):  # iPhones fetch the icon without signing in
            return self.send(401, {"error": "signed out"}) if path.startswith("/api/") else self.login_page()
        if path == "/api/state":
            q = parse_qs(query)
            since = q.get("since", ["0"])[0]
            return self.send(200, self.store.changes(int(since) if re.fullmatch(r"[0-9]{1,15}", since) else 0, q.get("id", [""])[0]))
        if path in FILES:
            name, kind = FILES[path]
            return self.send(200, (WEB / name).read_bytes(), kind)
        self.send(404, {"error": "not found"})

    do_HEAD = do_GET

    def do_POST(self):
        if self.path == "/login":
            raw = self.body(4096)
            return self.send(413, {"error": "too large"}) if raw is None else self.login(raw)
        # The sign-in is checked before anything big is read. Another website cannot add the X-North-Star header.
        if not self.store.signed_in(self.token()) or self.headers.get("X-North-Star") != "1":
            self.close_connection = True
            return self.send(401 if not self.store.signed_in(self.token()) else 403, {"error": "refused"})
        raw = self.body(MAX_BODY)
        if raw is None:
            return self.send(413, {"error": "too large"})
        if self.path == "/api/logout":
            self.store.sign_out(self.token())
            return self.send(200, {"ok": True})
        if self.path != "/api/write":
            return self.send(404, {"error": "not found"})
        try:
            self.store.write(json.loads(raw)["docs"])
        except (ValueError, KeyError, TypeError, AttributeError, RecursionError):
            return self.send(400, {"error": "bad entry"})
        self.send(200, {"ok": True})

    def login(self, raw):
        who = self.client_address[0]
        given = parse_qs(raw.decode("utf-8", "replace")).get("password", [""])[0]
        with self.guard:
            count, last = self.fails.get(who, (0, 0))
            if count >= 5 and time.time() - last < 60:
                return self.login_page(429, "Too many tries. Wait a minute.")
            if not hmac.compare_digest(digest(given, self.store.meta("salt")), self.store.meta("hash")):
                if len(self.fails) > 1000:
                    self.fails.clear()
                self.fails[who] = (count + 1, time.time())
                return self.login_page(401, "That password isn't right.")
            self.fails.pop(who, None)
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.send(303, b"", "text/plain", [("Location", "/"), ("Set-Cookie",
                  f"northstar={self.store.new_session()}; Max-Age={SESSION}; Path=/; HttpOnly; SameSite=Strict{secure}")])


def wifi_address():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9))  # sends nothing, only shows which address this computer uses
        return s.getsockname()[0]
    except OSError:
        return "THIS-COMPUTER"
    finally:
        s.close()


def main():
    p = argparse.ArgumentParser(description="North Star, a goals and habits tracker you host yourself.")
    p.add_argument("action", nargs="?", choices=["run", "password"], default="run")
    p.add_argument("--lan", action="store_true", help="let other devices on your own Wi-Fi open it")
    p.add_argument("--port", type=int, default=8080)
    p.add_argument("--data", type=Path, default=Path.home() / "north-star-data", help="folder for your entries")
    a = p.parse_args()
    Handler.store = store = Store(a.data)
    if a.action == "password" or not store.meta("hash"):
        ask_password(store)
    if a.action == "password":
        return
    threading.Thread(target=store.backup_loop, daemon=True).start()
    try:
        server = ThreadingHTTPServer(("0.0.0.0" if a.lan else "127.0.0.1", a.port), Handler)
    except OSError:
        sys.exit(f"It's already running, or something else is using port {a.port}. Try --port {a.port + 1}")
    server.daemon_threads = True
    print(f"North Star is running. Open http://{wifi_address() if a.lan else 'localhost'}:{a.port}")
    print("Only on Wi-Fi you trust, and never open a router port to it." if a.lan else "Only this computer can open it. Add --lan for your phone.")
    print("Leave this window open. CTRL then C stops it.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
