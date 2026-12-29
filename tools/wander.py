"""Wander through a local copy of the site. See wander.md for replay instructions."""
import argparse
import base64
import json
import os
import signal
from collections import Counter, defaultdict, deque
from contextlib import contextmanager
from functools import partial
from itertools import pairwise
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import random
import threading
import time

from playwright.sync_api import sync_playwright, Error
from wander_cases import GRAM, HOME, PICK, STEP, trips, journey

HERE = Path(__file__).resolve().parent
SCRIPT = (HERE / "wander.js").read_text(encoding="utf8")
SCREENS = {
    "ipad": (820, 1180), "desktop": (1440, 900), "phone": (390, 844),
    "side": (1180, 820), "wide": (1680, 960), "small": (360, 740), "plus": (430, 932),
}
ARGS = ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-background-networking",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--no-proxy-server"]


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # Chrome can queue a burst of requests before the first accept.


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass  # A page or a record was put away.


@contextmanager
def serve(root):
    with Server(("127.0.0.1", 0), partial(Local, directory=str(root))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()


class Walk:
    def __init__(self, browser, url, screen, seed, verbose=False, coverage=None):
        self.url, self.screen, self.verbose = url, screen, verbose
        self.expected, self.theme = "idle", "light"
        self.touch = screen not in ("desktop", "wide")
        self.size = SCREENS[screen]
        self.random = random.Random(f"{screen}-{seed}")
        self.ctx = browser.new_context(viewport=self.viewport(), has_touch=self.touch, is_mobile=self.touch,
                                       device_scale_factor=2 if self.touch else 1, service_workers="block")
        self.ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        self.coverage, self.events, self.seen = coverage, [], set()
        self.restored = self.visits = 0
        self.ctx.add_init_script(script=SCRIPT + ("\nwander.observe();" if coverage else ""))
        self.p = p = self.ctx.new_page()
        self.cd = self.ctx.new_cdp_session(p)
        self.errors, self.trace = [], []
        self.counts, self.fresh = defaultdict(lambda: deque(maxlen=5)), {}
        self.results = Counter()
        self.n = self.checks = 0
        p.set_default_timeout(5000)
        p.on("pageerror", lambda e: self.errors.append(str(e)))
        p.on("console", self.console)
        p.goto(url + "index.html", timeout=15000)

    def console(self, message):
        if message.type == "error":
            self.errors.append(message.text + " " + message.location["url"])
        elif self.coverage and message.text.startswith("wander: "):
            # Chrome replays console entries when a page returns from the back cache.
            _, token, *action = message.text.split()
            if token not in self.seen:
                self.seen.add(token)
                self.events.append([self.n, *action])

    def mark(self, action):
        self.log(action)
        if self.coverage:
            phases = [] if action in ("hidden", "visible", "restored") else self.p.evaluate("wander.moving()")
            if action == "book":
                phases = [phase for phase in phases if phase not in ("opening-book", "reading")]
            self.events.append([self.n, action, *phases])

    def viewport(self):
        return dict(zip(("width", "height"), self.size))

    def log(self, step):
        self.trace.append(step)
        if self.verbose:
            print(self.screen, self.n, step, flush=True)

    def problem(self, kind, detail):
        if self.verbose or not self.results[kind]:
            print(f"{self.screen} #{self.n} {kind} {detail} ({' '.join(self.trace)})", flush=True)
        self.results[kind] += 1

    def item(self, selector):
        return self.p.locator(selector).first

    def tap(self, selector, tab=None):
        self.log(selector)
        item = tab.locator(selector) if tab else self.item(selector)
        starts = selector in (GRAM, PICK, STEP)
        check_tap = self.touch and starts and (selector != GRAM or self.expected != "playing")
        before = check_tap and self.p.evaluate("wander.tapped")
        (item.tap if self.touch else item.click)()
        if check_tap and self.p.evaluate("wander.tapped") == before:
            self.problem("audio", "play did not begin in the tap")
        if starts:
            self.expected = "playing"
        elif ".records__toggle" in selector:
            self.expected = "paused"
        elif selector == "[data-theme-toggle]":
            self.theme = "dark" if self.theme == "light" else "light"

    def wait(self, expression, timeout=12000):
        self.p.wait_for_function(expression, timeout=timeout).dispose()

    def baseline(self, page, y, theme):
        key = (page, self.size, y, theme)
        if key not in self.fresh:
            with self.ctx.new_page() as tab:
                tab.set_viewport_size(self.viewport())
                tab.goto(self.url + page, timeout=15000)
                tab.locator(GRAM).first.wait_for()
                tab.evaluate("document.fonts.ready")
                tab.evaluate("y => scrollTo({top:y, behavior:'instant'})", y)
                self.fresh[key] = tab.evaluate("wander.settle(true)")
        return self.fresh[key]

    def growth(self, page):
        self.cd.send("HeapProfiler.collectGarbage")
        counts = self.p.evaluate("wander.counts()")
        counters = self.cd.send("Memory.getDOMCounters")
        counts.update(retained=counters["nodes"], listeners=counters["jsEventListeners"])
        documents = counters["documents"]
        if self.verbose:
            print(page, counts, "documents", documents, flush=True)
        stage, tracks = counts.pop("stage"), counts.pop("tracks")
        for name, value in counts.items():
            # Compare retained nodes after the same journey and number of distinct tracks.
            # CDP includes entire other documents kept by the browser for Forward.
            key = (page, name, stage, (self.job, tracks) if name == "retained" else None,
                   documents if name in ("retained", "listeners") else None)
            last = self.counts[key]
            last.append(value)
            if len(last) == 5 and all(b > a for a, b in pairwise(last)):
                self.problem("growth-" + name, list(last))

    def check(self, expected=None, seal=False):
        p = self.p
        self.wait(HOME)
        p.wait_for_timeout(350)
        page = "publications.html" if "publications.html" in p.url else "index.html"
        a = p.evaluate("wander.settle(true)")
        b = self.baseline(page, a["y"], a["theme"])
        self.checks += 1
        if self.verbose:
            print("view", {k: v for k, v in a.items() if k != "grid"}, "fresh", b["height"], b["y"])
        known = a["height"] > b["height"] and a["layer"] == a["height"]
        if a["height"] != b["height"]:
            self.problem("shelf" if known else "height", f"{page} {self.size} {b['height']} -> {a['height']}")
        wanted = dict(title=b["title"], body=b["body"], seal=b["seal"], label="Light" if self.theme == "dark" else "Dark",
                      theme=self.theme, state=self.expected, x=0, over=0, blocked=[], leftover=False, focus="", locked=False)
        if b["theme"] != self.theme:
            self.problem("theme", "fresh page opened in " + b["theme"])
        if seal:
            wanted["active"] = "button.skin-seal"
        for field, value in wanted.items():
            if a.get(field) != value:
                self.problem(field, f"{a.get(field)!r}, expected {value!r}")
        if expected is not None:
            goal = min(expected, max(0, a["height"] - self.size[1]))
            if abs(goal - a["y"]) > 1:
                self.problem("scroll", (goal, a["y"]))
        if a["height"] == b["height"] and a["y"] != b["y"]:
            self.problem("scroll", (a["y"], b["y"]))
        if a["y"] == b["y"] and a["grid"] != b["grid"]:
            diff = [(i, x, y) for i, (x, y) in enumerate(zip(a["grid"], b["grid"])) if x != y]
            self.problem("hits", diff[:4])
        for error in p.evaluate("wander.music()") + self.errors:
            self.problem("error", error)
        self.errors.clear()
        self.growth(page)

    def inspect(self, pixels=False):
        p = self.p
        p.evaluate("wander.settle()")
        image = base64.b64encode(p.screenshot(scale="css")).decode() if pixels else None
        for error in p.evaluate("png => wander.sheet(png)", image):
            self.problem("sheet", error)

    def key(self, *names):
        for name in names:
            self.log(name)
            card = name == "Escape" and self.p.evaluate("!!document.activeElement.closest('.records--card')")
            self.p.keyboard.press(name)
            if card and not self.p.evaluate("document.activeElement.matches('[data-gramophone]')"):
                self.problem("focus", "closing the list did not return focus to the gramophone")

    def history(self, forward=False):
        self.mark("Forward" if forward else "Back")
        # A restored page has already loaded. It need not send another load event.
        go = self.p.go_forward if forward else self.p.go_back
        go(wait_until="commit", timeout=12000)

    def resize(self, size=None):
        self.mark("rotate" if self.touch and (not size or size == self.size[::-1]) else "resize")
        w, h = self.size
        self.size = size or ((h, w) if self.touch else (1060, 760))
        self.p.set_viewport_size(self.viewport())

    def drag(self, x, y, dx, dy, cancel=False, hold=False):
        # Use the browser input pipeline, including capture, scrolling and pointer cancellation.
        p = self.p
        self.mark("scroll" if dy else "swipe")
        if not self.touch:
            p.mouse.move(x, y)
            if dy:
                p.mouse.wheel(0, -dy)
                return
            p.mouse.down()
            p.mouse.move(x + dx, y, steps=7)
            if cancel:
                self.key("Escape")
            p.mouse.up()
            return

        def finger(event, points):
            self.cd.send("Input.dispatchTouchEvent", {"type": "touch" + event, "touchPoints": points})

        for i in range(8):
            finger("Move" if i else "Start", [dict(x=x + dx * i / 7, y=y + dy * i / 7, radiusX=9, radiusY=9)])
        # A fling can consume the next tap even on a plain button. Come to rest before lifting.
        if dy or hold:
            p.wait_for_timeout(150)
        finger("Cancel" if cancel else "End", [])

    def swipe(self, selector, cancel=False):
        r = self.item(selector).bounding_box()
        self.drag(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2, -96, 0, cancel,
                  hold=selector == PICK)

    def scroll(self, interrupt=False):
        h = self.size[1]
        amount = self.random.randint(h // 4, h * 2 // 3)
        self.drag(15, h * .8, 0, -amount, interrupt)
        if not interrupt:
            self.p.wait_for_timeout(280)

    def centre(self, selector):
        self.item(selector).evaluate("e => e.scrollIntoView({block:'center',behavior:'instant'})")
        self.p.wait_for_timeout(230)

    def run(self, rounds):
        for n, job in zip(range(1, rounds + 1), trips(self)):
            self.n, self.job, self.trace = n, job, []
            journey(self, job)
            if self.size != SCREENS[self.screen]:
                self.resize(SCREENS[self.screen])
                self.check()
            if (self.screen, n) == ("ipad", 2) or n % 24 == 0:
                self.p.wait_for_timeout(21000)
                self.mark("wait21s")
                self.check()
                if not self.touch and self.item(".ms-ledge.is-live").count():
                    self.problem("ledge", "still marked live after 21 seconds")
                for drawing in self.p.evaluate("wander.quiet()"):
                    self.problem("drawing", "still drawing " + drawing)
            if n == rounds and self.visits and not self.restored:
                self.problem("incomplete", "no back-cache restoration")
            if n % 10 == 0 or n == rounds:
                shelf = self.results["shelf"]
                other = sum(self.results.values()) - shelf
                print(f"{self.screen} {n} rounds {self.checks} checks {shelf} shelf {other} other", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=HERE.parent)
    parser.add_argument("--seed", type=int, default=113)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--short", action="store_true", help="three rounds per screen (default)")
    mode.add_argument("--rounds", type=int, default=3, help="rounds per screen")
    parser.add_argument("--screen", nargs="+", choices=SCREENS, default=list(SCREENS))
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--coverage", type=Path, help="write actions, adjacent pairs and interruptions to JSON")
    args = parser.parse_args()
    if args.rounds < 1 or not (args.root / "index.html").is_file():
        parser.error("supply a site directory and at least one round")
    start = time.monotonic()
    print(f"seed {args.seed}", flush=True)
    results = Counter()
    runs = {}
    with serve(args.root.resolve()) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=ARGS,
                                     ignore_default_args=["--disable-back-forward-cache"])
        for screen in args.screen:
            w = Walk(browser, url, screen, args.seed, args.verbose, args.coverage)
            try:
                w.run(args.rounds)
            except (Error, AssertionError) as e:
                w.problem("incomplete", str(e)[:480])
                for error in w.errors:
                    w.problem("error", error)
            finally:
                w.ctx.close()
            results.update(w.results)
            if args.coverage:
                runs[screen] = w.events
                save_coverage(args.coverage, args.seed, runs)
        browser.close()
    print(f"{time.monotonic() - start:.0f}s")
    return int(any(results.values()))


def save_coverage(path, seed, runs):
    actions, pairs, during = Counter(), Counter(), Counter()
    for events in runs.values():
        actions.update(action for _, action, *_ in events)
        pairs.update(a[1] + " > " + b[1] for a, b in pairwise(events))
        during.update(phase + " > " + action for _, action, *phases in events for phase in phases)
    data = dict(seed=seed, actions=actions, pairs=pairs, during=during, runs=runs)
    path.write_text(json.dumps(data, indent=2), encoding="utf8")


if __name__ == "__main__":
    # Never re-enter Playwright's synchronous dispatcher from an interrupted call.
    # Closing the process also closes the listener and the driver's pipe. On EOF
    # Playwright shuts down the browsers it launched.
    signal.signal(signal.SIGINT, lambda *_: os._exit(130))
    raise SystemExit(main())
