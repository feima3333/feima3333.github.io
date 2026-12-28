#!/usr/bin/env python3
"""Measures one device and compares a new version of the site with the old one. One command, one page of results.

  tools/measure/measure.py mac                       the checked-out commit against origin/main, in a hidden Chrome
  tools/measure/measure.py iphone --wait 9h          the same on a real iPhone on the cable; waits until it is plugged in and unlocked
  tools/measure/measure.py simulator                 layout, turning the screen, and whether every step works; no speed
  tools/measure/measure.py mac abc123 --old def456   two commits of your choice
  tools/measure/measure.py mac --check               checks the tool itself: a version against itself, then against a slowed one

The two versions take turns, three runs each. The limits are in limits.json. Results go to results/ (not in git)."""
import argparse, base64, datetime, glob, html, json, os, re, shutil, signal, statistics, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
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
PATCHES = {"index.html": lambda t: t.replace("<head>", "<head><script>" + open(f"{HERE}/visit.js").read() + "</script>", 1),
           "assets/bookshelf/bookshelf.js": steps, "assets/ledge/wash.js": colouring}
STEPS = [("(before)", "还没开始做书架", "Before the shelf is begun"), ("(colouring)", "等桌子上完色", "Waiting for the ledge to take its colour"), ("y % 8", "画皮革和纸张的纹理", "Painting the leather and the paper"), ("initTexture", "把贴图交给显卡", "Handing pictures to the graphics card"), ("await turn()", "逐样试画一遍", "Drawing each thing once, unseen"), ("turn = async", "逐样试画一遍", "Drawing each thing once, unseen"),
         ("rest.over(done)", "等显卡编译", "Waiting for the graphics card to compile"), ("rest.over(finished())", "等显卡画完", "Waiting for the graphics card to finish"), ("getUniforms", "读取着色器", "Reading the shaders"),
         ("between()", "最后合成画面", "Putting the picture together"), ("_boxMesh", "准备环境光", "Making the light of the room"), ("new Book", "做每一本书", "Making each book"), ("fonts.load", "等字体", "Waiting for the fonts"), ("await rest();", "其他零碎步骤", "Other small steps")]

# ── The devices: each opens an address, turns, and takes a picture ──
class Mac:
    speed, net = True, "100,15"
    def __init__(self):
        self.app = os.environ.get("CHROME", "/Applications/Google Chrome.app"); self.exe = next(f for f in glob.glob(self.app + "/Contents/MacOS/*") if os.access(f, os.X_OK)); self.proc = None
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
    speed, net, port = True, "0,0", 4791
    name = "iPhone, Safari"
    def __init__(self): self.driver = subprocess.Popen(["safaridriver", "-p", str(self.port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); self.sid = None; self.said = ""; time.sleep(1.5)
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
        all_ = [(os_, d) for os_, ds in json.loads(sh("xcrun", "simctl", "list", "devices", "available", "-j").stdout)["devices"].items() if "iOS" in os_ for d in ds if re.fullmatch(r"iPhone \d+", d["name"])]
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
class Session:
    def __init__(self, device, refs, runs, deadline, folder, slow=0):
        self.device, self.refs, self.runs, self.deadline, self.folder, self.slow = device, refs, runs, deadline, folder, slow; self.box = {}; self.got = threading.Event(); self.waiting = None; self.next = None; self.shots = {}
        self.sites = {n: serve.start(r, PATCHES, on_post=self.heard, net=device.net) for n, r in refs.items()}
        self.host = sh("ipconfig", "getifaddr", "en0").stdout.strip() or sh("ipconfig", "getifaddr", "en1").stdout.strip() if isinstance(device, Phone) else "localhost"
        self.results = []
    def heard(self, m):
        if m.get("id") != self.waiting: return {} # A page that was given up.
        if "picture" in m:
            path = f"{self.folder}/{self.now[0]}-{m['picture']}.png"
            if self.device.picture(path): self.shots.setdefault(m["picture"], {})[self.now[0]] = path
            return {"done": True}
        if "turn" in m: return {"done": self.device.turn(m["turn"])}
        self.box = m["result"]; self.got.set(); return {}
    def once(self, name, what, prefix, run, attempt):
        self.waiting = f"{name}-{what}-{run}-{attempt}"; self.now = (name, what); self.got.clear()
        url = f"http://{self.host}:{self.sites[name].server_port}/{prefix}/?visit={what}&id={self.waiting}&phone={0 if isinstance(self.device, Mac) else 1}&slow={self.slow if name == 'new' else 0}"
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
                self.results.append({"version": name, "run": run, "redone": attempt, "missing": self.sites[name].missing[missing:], **self.box}); say(f"{name} {what} {run + 1}/{self.runs}", self.box["failed"] or "done"); return True
            say(f"{name} {what}: no answer, once more" if not ok else "the Mac was asleep, once more"); self.device.close()
        self.results.append({"version": name, "run": run, "redone": 4, "what": what, "failed": "the page never answered", "problems": [], "said": [], "marks": [], "frames": [], "seen": [], "steps": [], "wash": [], "missing": []}); return False
    def all(self):
        if isinstance(self.device, Mac): # The first visits after a pause are slower whatever the version, so they do not count.
            for what in ("still", "use"): self.visit("old", what, f"r-warm-{what}", 0); self.device.close()
            self.results.clear(); say("warm; now it counts")
        for run in range(self.runs):
            for name in (["old", "new"] if run % 2 == 0 else ["new", "old"]):
                stamp = f"r-{int(time.time() * 1000)}"
                if self.visit(name, "still", stamp, run): self.visit(name, "again", stamp, run)
                self.device.close() if isinstance(self.device, Mac) else None
                self.visit(name, "use", f"{stamp}u", run); self.device.close() if isinstance(self.device, Mac) else None
            if isinstance(self.device, Phone) and run + 1 < self.runs: say("a short rest, so that the phone stays cool"); time.sleep(30)
        if isinstance(self.device, Phone):
            self.device.looking = True; counted = len(self.results); say("measured; now the pictures")
            for name in ("old", "new"): self.visit(name, "use", f"r-{int(time.time() * 1000)}", 0)
            del self.results[counted:]
        return self.results
# ── What the numbers say ──
def numbers(v):
    M = v["marks"]; F = v["frames"]; at = lambda n: next((m[1] for m in M if m[0] == n), None); out = {}
    longest = lambda a, b: round(max((q - p for p, q in zip(F, F[1:]) if q > a and p < b), default=0)) if a and b else None
    def usual(a, b): n = [f for f in F if a and b and a <= f <= b]; return round((n[-1] - n[0]) / (len(n) - 1), 1) if len(n) > 5 else None
    seal, landed = at("seal"), at("landed")
    if not seal or not landed: return out, {}
    go = next((m[1] for m in M if m[0] == "phase" and m[2] == "unroll" and m[1] >= seal), None); S = v["seen"]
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
def judge(old, new, limit):
    a, b = middle(old), middle(new)
    if a is None and b is None: return None
    if b is None: return "red"
    if a is None: return None
    return "red" if b - a > limit["ms"] and b - a > limit["part"] * a and b > max(x for x in old if x is not None) else "ok"
def compare(results, speed):
    N = {n: [(v, *numbers(v)) for v in results if v["version"] == n] for n in ("old", "new")}; rows, parts, wrong = [], [], []
    def faults(n):
        out = {}
        for v, num, _ in N[n]:
            for f in ([v["failed"]] if v["failed"] else []) + v["problems"] + [t for k, t in v["said"] if k == "error"] + [f"missing file: {m}" for m in v["missing"]]: out[f] = out.get(f, 0) + 1
        for k, text in (("flat", "the flat picture was in view"), ("gone", "something 3D went away")):
            if speed and (middle([num.get(k) for _, num, _ in N[n]]) or 0) > 0: out[text] = sum(1 for _, num, _ in N[n] if num.get(k))
        return out
    before = faults("old")
    for f, count in faults("new").items(): wrong.append({"what": f, "runs": count, "before": before.get(f, 0), "red": not before.get(f)})
    if speed:
        for key, limit in LIMITS["limits"].items():
            old, new = ([num.get(key) for v, num, _ in N[n] if v["what"] == limit["visit"]] for n in ("old", "new"))
            rows.append({"key": key, "old": old, "new": new, "verdict": judge(old, new, limit)})
        total = {n: {} for n in N}
        for n in N:
            for v, _, p in N[n]:
                if v["what"] == "still":
                    mine = {}
                    for line, ms in p.items(): name = next((s for s in STEPS if s[0] in line), ("", line, line)); mine[name[1:]] = mine.get(name[1:], 0) + ms
                    for k, ms in mine.items(): total[n].setdefault(k, []).append(round(ms))
        for k in {**total["old"], **total["new"]}:
            old, new = total["old"].get(k, [0]), total["new"].get(k, [0])
            if max(middle(old), middle(new)) >= 60: parts.append({"name": k, "old": old, "new": new, "verdict": judge(old, new, LIMITS["steps"])})
        parts.sort(key=lambda p: -max(middle(p["old"]), middle(p["new"])))
    turned = [any(m[0] == "turned back" for m in v["marks"]) for v, *_ in N["new"] if v["what"] == "use"]
    return {"rows": rows, "steps": parts, "wrong": wrong, "turned": bool(turned) and all(turned), "red": sum(r["verdict"] == "red" for r in rows) + sum(w["red"] for w in wrong)}
from page import page

def run(kind, refs, runs, wait, slow=0, lang="zh", label=""):
    stamp = datetime.datetime.now().strftime("%Y-%m-%d-%H%M") + f"-{kind}{label}"; folder = f"{HERE}/results/{stamp}"; os.makedirs(folder, exist_ok=True)
    device = {"mac": Mac, "iphone": Phone, "simulator": Simulator}[kind](); awake = subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())]); begun = time.time(); s = None
    try: s = Session(device, refs, runs, time.time() + wait, folder, slow); results = s.all()
    finally: device.end(); awake.terminate()
    commits = {n: serve.git("log", "-1", "--format=%h %s", site.commit).stdout.decode().strip() for n, site in s.sites.items()}
    found = compare(results, device.speed); found.update(redone=sum(v["redone"] > 0 for v in results), device=device.name, kind=kind, runs=runs, old=commits["old"], new=commits["new"], when=stamp[:15], minutes=round((time.time() - begun) / 60), slowed=slow, how=LIMITS["how"])
    json.dump({**found, "visits": [{**{k: v[k] for k in ("version", "run", "redone", "what", "failed", "problems", "missing")}, "numbers": numbers(v)[0]} for v in results]}, open(f"{folder}/result.json", "w"), ensure_ascii=False, indent=1); json.dump(results, open(f"{folder}/raw.json", "w"))
    open(f"{folder}/index.html", "w").write(page(found, s.shots, LIMITS, lang)); say("red:", found["red"], "|", f"{folder}/index.html")
    return found
if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument("device", choices=["iphone", "mac", "simulator"]); p.add_argument("new", nargs="?", default="HEAD"); p.add_argument("--old", default="origin/main"); p.add_argument("--runs", type=int); p.add_argument("--wait", default="10m", help="how long to wait for the device: 20m, 9h"); p.add_argument("--slow", type=int, default=0, help="make the new version this many ms slower in every frame"); p.add_argument("--check", action="store_true"); p.add_argument("--lang", default="zh", choices=["zh", "en"])
    signal.signal(signal.SIGTERM, lambda *_: sys.exit("stopped")) # So that the browser it started is closed too.
    a = p.parse_args(); wait = float(a.wait[:-1]) * {"m": 60, "h": 3600}[a.wait[-1]]; runs = a.runs or (LIMITS["runs"] if a.device != "simulator" else 1)
    if a.check:
        same = run(a.device, {"old": a.old, "new": a.old}, runs, wait, lang=a.lang, label="-same"); slowed = run(a.device, {"old": a.old, "new": a.old}, runs, wait, slow=a.slow or 20, lang=a.lang, label="-slowed")
        ok = same["red"] == 0 and slowed["red"] > 0; print("The tool", "works: nothing red for the same version, red for the slowed one." if ok else f"does NOT work: same version {same['red']} red, slowed version {slowed['red']} red."); sys.exit(not ok)
    sys.exit(1 if run(a.device, {"old": a.old, "new": a.new}, runs, wait, a.slow, a.lang)["red"] else 0)
