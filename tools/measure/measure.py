#!/usr/bin/env python3
"""Measures one device and compares a new version of the site with the old one. One command, one page of results.

  tools/measure/measure.py mac                       the checked-out commit against origin/main, in a hidden Chrome
  tools/measure/measure.py iphone --wait 9h          the same on a real iPhone on the cable; waits until it is plugged in and unlocked
  tools/measure/measure.py simulator                 layout, turning the screen, and whether every step works; no speed
  tools/measure/measure.py mac abc123 --old def456   two commits of your choice
  tools/measure/measure.py mac --check               checks the tool itself: a version against itself, then against a slowed one

The two versions take turns, three runs each. The limits are in limits.json. Results go to results/ (not in git).
Only what is committed is measured. origin/main is fetched first, so that it is the version that is online.
Red is worse. Yellow is a little slower, or slower in most runs only: look at it yourself; it does not count as a failure.
On an iPhone some things vary by chance, so it sees less there: the results page says how much slower goes unnoticed.
A page that did not answer is tried again, up to four times. If it then works, the result can still be good; the page says how often.
Ends with 0 when nothing got worse, 1 when something did, 2 when it cannot tell: runs missing, too few, or one version twice.

What it needs: a Mac with Python 3 and git.
  mac         Google Chrome (another place: CHROME=/path/to/App.app). The screen has to be on.
  iphone      Xcode. On the iPhone: Settings > Apps > Safari > Advanced > Remote Automation, on. On the Mac, once: safaridriver --enable.
              The cable, the phone unlocked, both on the same Wi-Fi. Safari on the phone is taken over while it runs.
  simulator   Xcode with an iPhone Simulator. It takes the newest plain iPhone, also when that one is open: close it first."""
import argparse, base64, datetime, glob, html, json, os, pathlib, re, secrets, shutil, signal, socket, statistics, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import serve
LIMITS = json.load(open(f"{HERE}/limits.json"))
sh = lambda *a, **k: subprocess.run(a, capture_output=True, text=True, **k)
say = lambda *a: print(datetime.datetime.now().strftime("%H:%M:%S"), *a, flush=True)

# ── What is added to the pages while measuring ──
WAITS = r"\bawait (rest|turn|between|nextFrame|finished|end|soon|apart|pause|idle)\b(?=[(.])"
def steps(text):
    """Every wait while the shelf is made is written down under the text of its line, so that lines may move between versions."""
    out = []
    for line in text.split("\n"):
        key = json.dumps(re.sub(r"\s*//.*", "", line.strip())[:90])
        out.append(line if line.strip().startswith("//") else re.sub(WAITS, lambda m: f"await (window.__steps?.push([{key}, performance.now()]), {m[1]})", line))
    return "\n".join(out)
def colouring(text):
    return re.sub(r"(wash\.value = sweep\([^;]*\);)", r"\1 window.__wash?.push([performance.now(), wash.value]);", text, count=1)
PATCHES = {"index.html": lambda t: t.replace("<head>", "<head><script>" + pathlib.Path(HERE, "visit.js").read_text() + "</script>", 1),
           "assets/bookshelf/bookshelf.js": steps, "assets/ledge/wash.js": colouring}
STEPS = [("(before)", "还没开始做书架", "Before the shelf is begun"), ("(colouring)", "等桌子上完色", "Waiting for the ledge to take its colour"), ("y % 8", "画皮革和纸张的纹理", "Painting the leather and the paper"), ("initTexture", "把贴图交给显卡", "Handing pictures to the graphics card"), ("await turn()", "逐样试画一遍", "Drawing each thing once, unseen"), ("turn = async", "逐样试画一遍", "Drawing each thing once, unseen"),
         ("rest.over(done)", "等显卡编译", "Waiting for the graphics card to compile"), ("rest.over(finished())", "等显卡画完", "Waiting for the graphics card to finish"), ("getUniforms", "读取着色器", "Reading the shaders"),
         ("between()", "最后合成画面", "Putting the picture together"), ("_boxMesh", "准备环境光", "Making the light of the room"), ("new Book", "做每一本书", "Making each book"), ("fonts.load", "等字体", "Waiting for the fonts"), ("await rest();", "其他零碎步骤", "Other small steps")]

# ── The devices: each opens an address, turns, and takes a picture ──
class Mac:
    speed, net = True, "100,15"
    def __init__(self):
        self.app = os.environ.get("CHROME", "/Applications/Google Chrome.app"); self.exe = next((f for f in glob.glob(self.app + "/Contents/MacOS/*") if os.access(f, os.X_OK)), None); self.proc = None
        if not self.exe: sys.exit(f"Google Chrome is not at {self.app}. Install it, or say where it is with CHROME=/path/to/App.app")
        self.name = "Mac, " + sh(self.exe, "--version").stdout.strip() + ", hidden, 1440 x 900"
    def ready(self): return "Graphics" in sh("pmset", "-g", "systemstate").stdout # Asleep, with the screen off, its numbers mean nothing.
    good = ready
    def open(self, url, keep=False):
        if keep and self.proc: self.proc.terminate(); self.proc.wait(); time.sleep(.5) # The second visit needs the cache of the first.
        else: self.close(); self.home = tempfile.mkdtemp(prefix="measure-")
        self.proc = subprocess.Popen([self.exe, "--headless=new", "--mute-audio", "--force-device-scale-factor=2", "--window-size=1440,987", "--use-mock-keychain", "--no-first-run", "--no-default-browser-check", f"--user-data-dir={self.home}", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    def close(self):
        if self.proc: self.proc.terminate(); self.proc.wait(); self.proc = None; time.sleep(.5); shutil.rmtree(self.home, ignore_errors=True)
    def turn(self, way): return False
    def picture(self, path): return False
    end = close
class Phone:
    speed, net = True, "0,0"
    name = "iPhone, Safari"
    def __init__(self):
        if not shutil.which("safaridriver"): sys.exit("safaridriver is missing. It comes with Safari on a Mac.")
        with socket.socket() as free: free.bind(("127.0.0.1", 0)); self.port = free.getsockname()[1]
        self.driver = subprocess.Popen(["safaridriver", "-p", str(self.port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); self.sid = None; self.said = ""; time.sleep(1.5)
    def call(self, method, path, body=None):
        r = urllib.request.Request(f"http://localhost:{self.port}{path}", method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        try: return json.loads(urllib.request.urlopen(r, timeout=60).read().decode(), strict=False)["value"]
        except urllib.error.HTTPError as e: raise RuntimeError(json.loads(e.read().decode(), strict=False)["value"]["message"])
        except OSError as e: raise RuntimeError(str(e))
    def ready(self):
        if self.sid: return True
        if "iPhone@" not in sh("ioreg", "-p", "IOUSB", "-w0").stdout: # Never over the air: it may be in someone's hand.
            if self.said != "cable": self.said = "cable"; say("waiting for the iPhone on the cable")
            return False
        try: v = self.call("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari", "platformName": "iOS", "safari:deviceType": "iPhone", "safari:useSimulator": False}}})
        except RuntimeError as e:
            short = re.sub(r"\S*[0-9A-F]{8}-[0-9A-F]{16}\S*|- [^\n]*\(", "", str(e)).strip()[-160:]
            if short != self.said: self.said = short; say("waiting for the iPhone:", short)
            return False
        self.sid = v["sessionId"]; c = v["capabilities"]; self.udid = c.get("safari:deviceUDID"); self.name = f"iPhone, iOS {c.get('safari:platformVersion') or c.get('platformVersion')}, Safari"; say("connected:", self.name); return True
    def good(self): return True
    def open(self, url): self.call("POST", f"/session/{self.sid}/url", {"url": url})
    def turn(self, way): return bool(self.udid) and sh("xcrun", "devicectl", "device", "orientation", "set", "--device", self.udid, "landscapeLeft" if way == "side" else "portrait").returncode == 0
    looking = False # A picture holds up the page, so they are taken in a visit of their own, after all the measuring.
    def picture(self, path):
        if not self.looking: return False
        try: open(path, "wb").write(base64.b64decode(self.call("GET", f"/session/{self.sid}/screenshot"))); return True
        except RuntimeError: return False
    def close(self):
        if self.sid:
            try: self.call("DELETE", f"/session/{self.sid}")
            except RuntimeError: pass
            self.sid = None
    def end(self): self.close(); self.driver.terminate()
class Simulator:
    speed, net = False, "0,0"
    def __init__(self):
        listed = sh("xcrun", "simctl", "list", "devices", "available", "-j")
        if listed.returncode: sys.exit("The iPhone Simulator is not there. Install Xcode and open it once.")
        all_ = [(os_, d) for os_, ds in json.loads(listed.stdout)["devices"].items() if "iOS" in os_ for d in ds if re.fullmatch(r"iPhone \d+", d["name"])]
        if not all_: sys.exit("Xcode has no iPhone Simulator yet. Add one in Xcode > Settings > Components.")
        os_, d = max(all_, key=lambda x: ([int(n) for n in re.findall(r"\d+", x[0])], x[1]["name"])); self.id = d["udid"]; self.mine = d["state"] != "Booted"
        self.name = f"{d['name']} Simulator, iOS {'.'.join(re.findall(r'[0-9]+', os_))}, Safari"; self.tool = tempfile.mktemp(prefix="turn-")
        made = sh("xcrun", "--sdk", "macosx", "clang", "-fobjc-arc", "-framework", "Foundation", f"{HERE}/turn.m", "-o", self.tool)
        if made.returncode: say("cannot turn the screen:", made.stderr[-200:])
        say("starting", self.name); sh("xcrun", "simctl", "bootstatus", self.id, "-b"); time.sleep(5)
    def ready(self): return True
    good = ready
    def open(self, url): sh("xcrun", "simctl", "openurl", self.id, url)
    def turn(self, way): return os.path.exists(self.tool) and sh(self.tool, self.id, "3" if way == "side" else "1").returncode == 0
    def picture(self, path): return sh("xcrun", "simctl", "io", self.id, "screenshot", path).returncode == 0
    def close(self): pass
    def end(self):
        self.turn("upright")
        if os.path.exists(self.tool): os.remove(self.tool)
        if self.mine: sh("xcrun", "simctl", "shutdown", self.id)

# ── The visits ──
PICTURES = ("homepage", "book", "ledge", "records", "side", "upright")
VISITS = {"still": ("第一次来", "First visit"), "again": ("第二次来", "Second visit"), "use": ("走一遍全程", "Every step")}
class Session:
    def __init__(self, device, refs, runs, deadline, folder, slow=0):
        self.device, self.refs, self.runs, self.deadline, self.folder, self.slow = device, refs, runs, deadline, folder, slow; self.box = {}; self.got = threading.Event(); self.waiting = None; self.next = None; self.shots = {}
        # Only an iPhone needs the network. The key keeps others on it from reading along, turning the screen or sending results.
        self.key = secrets.token_hex(16); self.host = "127.0.0.1"
        if isinstance(device, Phone):
            self.host = next((ip for ip in (sh("ipconfig", "getifaddr", n).stdout.strip() for n in ("en0", "en1")) if ip), None)
            if not self.host: sys.exit("This Mac is not on a network. The iPhone and the Mac have to be on the same Wi-Fi.")
        self.sites = {n: serve.start(r, PATCHES, on_post=self.heard, net=device.net, host=self.host, key=self.key) for n, r in refs.items()}
        self.results = []
    def heard(self, m):
        if not isinstance(m, dict) or m.get("id") != self.waiting: return {} # A page that was given up.
        if "picture" in m:
            if m["picture"] not in PICTURES: return {}
            path = f"{self.folder}/{self.now[0]}-{m['picture']}.png"
            if self.device.picture(path): self.shots.setdefault(m["picture"], {})[self.now[0]] = path
            return {"done": True}
        if "turn" in m: return {"done": m["turn"] in ("side", "upright") and self.device.turn(m["turn"])}
        if not isinstance(m.get("result"), dict): return {}
        self.box = m["result"]; self.got.set(); return {}
    def once(self, name, what, prefix, run, attempt):
        self.waiting = f"{name}-{what}-{run}-{attempt}"; self.now = (name, what); self.got.clear()
        url = f"http://{self.host}:{self.sites[name].server_port}/r-{self.key}-{prefix}/?visit={what}&id={self.waiting}&phone={0 if isinstance(self.device, Mac) else 1}&slow={self.slow if name == 'new' else 0}"
        try:
            self.device.open(url, keep=True) if what == "again" and isinstance(self.device, Mac) else self.device.open(url)
            return self.got.wait(130)
        except RuntimeError as e: say("lost it:", str(e)[-120:]); return False
    def visit(self, name, what, prefix, run):
        for attempt in range(4):
            while not self.device.ready():
                if time.time() > self.deadline: raise SystemExit("The device was not ready in time.")
                time.sleep(5)
            missing = len(self.sites[name].missing)
            # A browser that was opened anew has an empty cache: before a second visit it needs the first one again.
            ok = (what != "again" or not attempt or self.once(name, "still", prefix, run, f"{attempt}-first")) and self.once(name, what, prefix, run, attempt)
            if ok and self.device.good():
                if isinstance(self.device, Simulator) and any(m[0] == "not turned" for m in self.box["marks"]): self.box["problems"].append("the screen did not turn")
                self.results.append({"version": name, "run": run, "redone": attempt, "missing": self.sites[name].missing[missing:], **self.box}); say(f"{name} {what} {run + 1}/{self.runs}", self.box["failed"] or "done"); return True
            say(f"{name} {what}: no answer, once more" if not ok else "the Mac was asleep, once more"); self.device.close()
        self.results.append({"version": name, "run": run, "redone": 4, "what": what, "failed": "the page never answered", "problems": [], "said": [], "marks": [], "frames": [], "seen": [], "steps": [], "wash": [], "missing": []}); return False
    def all(self):
        if isinstance(self.device, Mac): # The first visits after a pause are slower whatever the version, so they do not count.
            for what in ("still", "use"): self.visit("old", what, f"warm-{what}", 0); self.device.close()
            self.results.clear(); say("warm; now it counts")
        for run in range(self.runs):
            for name in (["old", "new"] if run % 2 == 0 else ["new", "old"]):
                stamp = str(int(time.time() * 1000))
                if self.visit(name, "still", stamp, run): self.visit(name, "again", stamp, run)
                self.device.close() if isinstance(self.device, Mac) else None
                self.visit(name, "use", f"{stamp}u", run); self.device.close() if isinstance(self.device, Mac) else None
            if isinstance(self.device, Phone) and run + 1 < self.runs: say("a short rest, so that the phone stays cool"); time.sleep(30)
        if isinstance(self.device, Phone):
            self.device.looking = True; counted = len(self.results); say("measured; now the pictures")
            for name in ("old", "new"): self.visit(name, "use", str(int(time.time() * 1000)), 0)
            del self.results[counted:]
        return self.results
# ── What the numbers say ──
def numbers(v):
    M = v["marks"]; F = v["frames"]; at = lambda n: next((m[1] for m in M if m[0] == n), None); out = {}
    def longest(a, b): n = [q - p for p, q in zip(F, F[1:]) if a and b and q > a and p < b]; return round(max(n)) if n else None # No frames is not a short frame.
    def usual(a, b): n = [f for f in F if a and b and a <= f <= b]; return round((n[-1] - n[0]) / (len(n) - 1), 1) if len(n) > 5 else None
    seal, landed = at("seal"), at("landed")
    if not seal or not landed: return out, {}
    go = at("moves"); S = v["seen"]
    first = lambda k: next((s[0] for s in S if s[k]), None)
    shelf, steam = first(2), first(3); W = v["wash"] if len(v["wash"]) > 5 else []
    stop = at("turn") or at("end") or 1e12; ledge = first(1)
    out["flat"] = sum(1 for s in S if landed <= s[0] < stop and s[5] == "rest" and s[4] and not s[1] and not (ledge and s[0] > ledge)); out["gone"] = sum(1 for s in S if ledge and ledge + 450 < s[0] < stop and s[5] != "home" and not s[1])
    press, since = go and round(go - seal), lambda t: t and round(t - landed)
    if v["what"] == "again": out.update(againPress=press, againShelf=since(shelf)); return out, {}
    if v["what"] == "use":
        out.update(book=at("book open") and round(at("book open") - at("book")), bookFrame=longest(at("book"), at("book open")), backFrame=longest(at("back"), at("book back")), penFrame=longest(at("pens"), at("pens done")), recordsFrame=longest(at("records"), at("records out")), recordFrame=longest(at("record"), at("record on")),
            bookUsual=usual(at("book"), at("book open")), backUsual=usual(at("back"), at("book back")), penUsual=usual(at("pens"), at("pens done")), recordsUsual=usual(at("records"), at("records out")), recordUsual=usual(at("record"), at("record on"))); return out, {}
    out.update(press=press, roll=longest(go, landed), rollUsual=usual(go, landed), shelf=since(shelf), steam=since(steam), rate=shelf and round(sum(landed < f < shelf for f in F) / (shelf - landed) * 1000))
    a, b = (W[0][0], W[-1][0]) if W else (None, None); parts = {}
    if W: out.update(colour=round(b - a), colourFrame=longest(a, b), colourUsual=usual(a, b), afterFrame=longest(b, b + 1000))
    held = lambda p, q: max(0, min(q, b) - max(p, a)) if W else 0
    T = [t for t in v["steps"] if shelf and t[1] < shelf]
    # On a phone the shelf waits while the ledge takes its colour; a computer does both at once.
    waits = "iPhone" in v["agent"]
    if T and T[0][1] > landed: T.insert(0, ["(before)", landed])
    for (key, p), q in zip(T, [t[1] for t in T[1:]] + [shelf]):
        p = max(p, landed)
        if q <= p: continue
        w = held(p, q) if waits else 0
        for k, ms in ((key, q - p - w), ("(colouring)", w)):
            if ms: parts[k] = parts.get(k, 0) + ms
    return out, parts
def middle(x): x = [y for y in x if y is not None]; return statistics.median(x) if x else None
def judge(old, new, limit, runs, phone=False):
    """red: the middle value is over the limit, and so are eight of nine pairs of an old and a new run. yellow: six or seven of
    nine, or every new run is slower than every old one by more than half the limit. short: too little was measured to say."""
    a, b = [x for x in old if x is not None], [x for x in new if x is not None]; ms = limit.get("iphone", limit["ms"]) if phone else limit["ms"]
    if len(a) >= runs and not b: return "red"
    worse = lambda p, q: abs(q - p) if limit.get("both") else q - p # The colouring has its own length: shorter is wrong too.
    over = lambda p, q, part=1: worse(p, q) > ms * part and worse(p, q) > limit["part"] * p * part
    found = "ok"
    if a and b:
        pairs, all_ = sum(over(p, q) for p in a for q in b), len(a) * len(b); apart = min(b) > max(a) or bool(limit.get("both")) and max(b) < min(a)
        if over(middle(a), middle(b)) and pairs * 9 >= all_ * 8: return "red"
        if over(middle(a), middle(b)) and pairs * 9 >= all_ * 6 or apart and over(middle(a), middle(b), .5): found = "yellow"
    return found if min(len(a), len(b)) >= runs else "short"
def compare(results, kind, runs, slowed=0, same=False):
    speed, phone = kind != "simulator", kind == "iphone"
    N = {n: [(v, *numbers(v)) for v in results if v["version"] == n] for n in ("old", "new")}; rows, parts, wrong, gaps = [], [], [], []
    clean = lambda t: re.sub(r"https?://[^/\s]+/(r-[^/\s]+/)?", "", t) # The same fault has another address in every visit.
    def faults(n):
        out, undone = {}, set()
        for v, num, _ in N[n]:
            mine = ([v["failed"]] if v["failed"] else []) + v["problems"]; undone.update(mine)
            mine = mine + [clean(t) for k, t in v["said"] if k == "error"] + [f"missing file: {m}" for m in v["missing"]]
            for k, text in (("flat", "the flat picture was in view"), ("gone", "something 3D went away")):
                if speed and num.get(k): mine.append(f"{text} ({VISITS[v['what']][1]})")
            for f in set(mine): out[f] = out.get(f, 0) + 1
        return out, undone
    (before, undone), (after, undone_) = faults("old"), faults("new")
    for f, count in after.items(): wrong.append({"what": f, "runs": count, "before": before.get(f, 0), "red": count > before.get(f, 0)})
    for f, count in before.items():
        if f not in after: wrong.append({"what": f, "runs": 0, "before": count, "red": False})
    # A step that failed was not measured, in whichever version.
    for n in N:
        for what in VISITS:
            done = sum(v["what"] == what and not v["failed"] for v, *_ in N[n])
            if done < runs: gaps.append({"version": n, "visit": what, "done": done})
    if undone | undone_: gaps.append({"steps": sorted(undone | undone_)})
    if speed and runs < LIMITS["runs"]: gaps.append({"few": runs})
    if speed:
        for key, limit in LIMITS["limits"].items():
            old, new = ([num.get(key) for v, num, _ in N[n] if v["what"] == limit["visit"]] for n in ("old", "new"))
            rows.append({"key": key, "old": old, "new": new, "verdict": judge(old, new, limit, runs, phone)})
            if rows[-1]["verdict"] == "short": gaps.append({"key": key})
        # The lines of the shelf, under a plain name. A line that only one version has was moved or renamed: it goes with the rest.
        lines = {n: {k for v, _, p in N[n] for k in p} for n in N}; rest = STEPS[-1][1:]
        def named(line): return next((x[1:] for x in STEPS if x[0] in line), None) or ((line, line) if all(line in lines[n] for n in N) else rest)
        each = {n: [] for n in N}
        for n in N:
            for v, _, p in N[n]:
                if v["what"] != "still" or v["failed"]: continue
                mine = {}
                for line, ms in p.items(): mine[named(line)] = mine.get(named(line), 0) + ms
                each[n].append(mine)
                if not mine and not any("shelfSteps" in g for g in gaps): gaps.append({"shelfSteps": n})
        for k in {k for n in N for mine in each[n] for k in mine}:
            old, new = ([round(mine.get(k, 0)) for mine in each[n]] for n in ("old", "new"))
            if max(middle(old) or 0, middle(new) or 0) >= 60: parts.append({"name": k, "old": old, "new": new, "verdict": judge(old, new, LIMITS["steps"], runs, phone)})
        parts.sort(key=lambda p: -max(middle(p["old"]) or 0, middle(p["new"]) or 0))
    red = sum(x["verdict"] == "red" for x in rows + parts) + sum(w["red"] for w in wrong)
    skipped = [any(m[0] == "not turned" for m in v["marks"]) for n in N for v, *_ in N[n] if v["what"] == "use"]
    state = "red" if red else "unsure" if gaps else "ok"
    if same: state = {"red": "slowed" if slowed else "false alarm", "unsure": "unsure", "ok": "missed" if slowed else "self"}[state]
    return {"state": state, "red": red, "yellow": sum(x["verdict"] == "yellow" for x in rows + parts), "gaps": gaps, "rows": rows, "steps": parts, "wrong": wrong, "not_done": ["turn"] if phone and any(skipped) else []}
from page import page

def run(kind, refs, runs, wait, slow=0, lang="zh", label="", dirty=False):
    stamp = datetime.datetime.now().strftime("%Y-%m-%d-%H%M%S") + f"-{kind}{label}"; folder = f"{HERE}/results/{stamp}"; os.makedirs(folder)
    device = {"mac": Mac, "iphone": Phone, "simulator": Simulator}[kind](); awake = subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())]); begun = time.time()
    try: s = Session(device, refs, runs, time.time() + wait, folder, slow); results = s.all()
    finally: device.end(); awake.terminate()
    commits = {n: serve.git("log", "-1", "--format=%h %s", site.commit).stdout.decode().strip() for n, site in s.sites.items()}
    found = compare(results, kind, runs, slow, s.sites["old"].commit == s.sites["new"].commit)
    found.update(redone=sum(v["redone"] > 0 for v in results), device=device.name, kind=kind, runs=runs, old=commits["old"], new=commits["new"], when=stamp[:15], minutes=round((time.time() - begun) / 60), slowed=slow, dirty=dirty, how=LIMITS["how"])
    json.dump({**found, "visits": [{**{k: v[k] for k in ("version", "run", "redone", "what", "failed", "problems", "missing")}, "numbers": numbers(v)[0]} for v in results]}, open(f"{folder}/result.json", "w"), ensure_ascii=False, indent=1); json.dump(results, open(f"{folder}/raw.json", "w"))
    open(f"{folder}/index.html", "w").write(page(found, s.shots, LIMITS, VISITS, lang)); say(f"{found['state']}, red: {found['red']}, yellow: {found['yellow']} | {folder}/index.html")
    return found
def commit(ref):
    """The newest state of a branch on GitHub, not what this computer last heard of it."""
    if ref.startswith("origin/") and serve.git("fetch", "-q", "origin", ref[7:]).returncode: sys.exit(f"Could not fetch {ref} from GitHub, so it may not be the version that is online. Try again, or name a commit with --old.")
    found = serve.git("rev-parse", "--verify", "-q", ref + "^{commit}").stdout.decode().strip()
    return found or sys.exit(f"There is no commit {ref} here.")
def whole(text):
    if int(text) < 1: raise argparse.ArgumentTypeError("at least 1")
    return int(text)
def span(text):
    if not re.fullmatch(r"\d+(\.\d+)?[mh]", text): raise argparse.ArgumentTypeError("20m or 9h")
    return float(text[:-1]) * {"m": 60, "h": 3600}[text[-1]]
def main(args=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument("device", choices=["iphone", "mac", "simulator"]); p.add_argument("new", nargs="?", default="HEAD"); p.add_argument("--old", default="origin/main"); p.add_argument("--runs", type=whole); p.add_argument("--wait", type=span, default="10m", help="how long to wait for the device: 20m, 9h"); p.add_argument("--slow", type=whole, default=0, help="make the new version this many ms slower in every frame"); p.add_argument("--check", action="store_true"); p.add_argument("--lang", default="zh", choices=["zh", "en"])
    a = p.parse_args(args)
    if a.check and a.device == "simulator": p.error("the simulator says nothing about speed, so there is nothing to check")
    if sys.platform != "darwin": sys.exit("This needs a Mac.")
    signal.signal(signal.SIGTERM, lambda *_: sys.exit("stopped")) # So that the browser it started is closed too.
    runs = a.runs or (LIMITS["runs"] if a.device != "simulator" else 1); old = commit(a.old)
    if a.check:
        same = run(a.device, {"old": old, "new": old}, runs, a.wait, lang=a.lang, label="-same"); slowed = run(a.device, {"old": old, "new": old}, runs, a.wait, slow=a.slow or 20, lang=a.lang, label="-slowed")
        ok = same["state"] == "self" and slowed["state"] == "slowed"; print("The tool", "works: nothing red for the same version, red for the slowed one." if ok else f"did NOT pass: same version: {same['state']}, {same['red']} red; slowed version: {slowed['state']}, {slowed['red']} red."); return 0 if ok else 1
    dirty = a.new == "HEAD" and bool(serve.git("status", "--porcelain").stdout.strip())
    if dirty: say("There are changes that are not committed. They are not measured.")
    return {"ok": 0, "red": 1, "false alarm": 1}.get(run(a.device, {"old": old, "new": commit(a.new)}, runs, a.wait, a.slow, a.lang, dirty=dirty)["state"], 2)
if __name__ == "__main__": sys.exit(main())
