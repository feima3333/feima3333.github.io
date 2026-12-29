"""Wander through a local copy of the site. See wander.md for replay instructions."""
import argparse
import base64
import json
import os
import signal
from collections import Counter, defaultdict
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import random
import re
import threading
import time

from playwright.sync_api import sync_playwright, Error
import wander_cases
from wander_cases import SEAL, GRAM, OPEN, HOME

HERE = Path(__file__).resolve().parent
SCREENS = {
    "ipad": (820, 1180), "desktop": (1440, 900), "phone": (390, 844),
    "side": (1180, 820), "wide": (1680, 960), "small": (360, 740), "plus": (430, 932),
}
# Cover the hard-to-reach cases even in a short run. Each screen then shuffles its own deck.
FIRST = dict(ipad="shelf", desktop="escape", phone="disc", side="turn",
             wide="ledge-loss", small="records", plus="pages")
SECOND = dict(ipad="theme", desktop="box", phone="music", side="return",
              wide="repeat", small="unroll", plus="forward")
ARGS = ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-background-networking",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--no-proxy-server"]


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # Chrome can queue a burst of requests before the first accept.


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        # A player can ask for just part of a record.
        path = Path(self.translate_path(self.path))
        part = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        try:
            if not part or not path.is_file():
                return super().do_GET()
            size = path.stat().st_size
            start, end = int(part[1]), min(int(part[2] or size - 1), size - 1)
            if start > end:
                return self.send_error(416)
            self.send_response(206)
            self.send_header("Content-Type", self.guess_type(str(path)))
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(end - start + 1))
            self.end_headers()
            with path.open("rb") as f:
                f.seek(start)
                self.wfile.write(f.read(end - start + 1))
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
        script = (HERE / "wander.js").read_text(encoding="utf8")
        self.ctx.add_init_script(script=script + ("\nwander.observe();" if coverage else ""))
        self.p = p = self.ctx.new_page()
        self.cd = self.ctx.new_cdp_session(p)
        self.errors, self.trace = [], []
        self.counts, self.fresh = defaultdict(list), {}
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
        if self.verbose or kind != "shelf" or (not self.results[kind] and self.screen == "ipad"):
            print(f"{self.screen} #{self.n} {kind} {detail} ({' '.join(self.trace)})", flush=True)
        self.results[kind] += 1

    def tap(self, selector):
        self.log(selector)
        item = self.p.locator(selector).first
        starts = selector in (GRAM, ".ms-crate__pick", ".sleeves__step.is-after")
        check_tap = self.touch and starts and (selector != GRAM or self.expected != "playing")
        if check_tap:
            before = self.p.evaluate("wander.tapped")
        if self.touch:
            item.tap()
        else:
            item.click()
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
            tab = self.ctx.new_page()
            try:
                tab.set_viewport_size(self.viewport())
                tab.goto(self.url + page, timeout=15000)
                tab.locator(GRAM).first.wait_for()
                tab.evaluate("document.fonts.ready")
                tab.evaluate("y => scrollTo({top:y, behavior:'instant'})", y)
                self.fresh[key] = tab.evaluate("wander.settle(true)")
            finally:
                tab.close()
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
            # Chrome retains nodes for records it has seen, even after collection.
            # CDP includes entire other documents kept by the browser for Forward.
            key = (page, name, stage, tracks if name == "retained" else None,
                   documents if name in ("retained", "listeners") else None)
            history = self.counts[key]
            history.append(value)
            last = history[-5:]
            if len(last) == 5 and all(b > a for a, b in zip(last, last[1:])):
                self.problem("growth-" + name, last)

    def check(self, expected=None, seal=False):
        p = self.p
        self.wait(HOME)
        self.wait("""() => !document.querySelector('.records--card:not([inert]),.player.is-shown,.sleeves__flyer')
          && !document.querySelector('[data-gramophone][data-changing],[data-gramophone][data-state=loading]')""")
        p.wait_for_timeout(450)
        page = "publications.html" if "publications.html" in p.url else "index.html"
        a = p.evaluate("wander.settle(true)")
        b = self.baseline(page, a["y"], a["theme"])
        self.checks += 1
        if self.verbose:
            print("view", {k: v for k, v in a.items() if k != "grid"}, "fresh", b["height"], b["y"])
        known = a["height"] > b["height"] and a["layer"] == a["height"]
        if a["height"] != b["height"]:
            self.problem("shelf" if known else "height", f"{page} {self.size} {b['height']} -> {a['height']}")
        if a["blocked"]:
            self.problem("hits", a["blocked"])
        if a["body"] != b["body"]:
            self.problem("body", a["body"])
        if a.get("label") != ("Light" if self.theme == "dark" else "Dark") or a.get("seal") != b.get("seal"):
            self.problem("labels", [a.get("label"), a.get("seal")])
        if a["leftover"]:
            self.problem("controls", "controls still open or in the manuscript")
        if a["state"] != self.expected:
            self.problem("state", f"expected {self.expected}, got {a['state']}")
        if a["over"] > 0 or a["x"]:
            self.problem("width", a["over"])
        if a["title"] != b["title"] or a["theme"] != b["theme"] or a["theme"] != self.theme:
            self.problem("page", [a["title"], a["theme"], b["title"], b["theme"], self.theme])
        if a["focus"] or a["locked"] or (seal and a["active"] != "button.skin-seal"):
            self.problem("focus/lock", a["focus"] or a["active"])
        if expected is not None:
            goal = min(expected, max(0, a["height"] - self.size[1]))
            if abs(goal - a["y"]) > 1:
                self.problem("scroll", (goal, a["y"]))
        if a["y"] == b["y"] and a["grid"] != b["grid"]:
            diff = [(i, x, y) for i, (x, y) in enumerate(zip(a["grid"], b["grid"])) if x != y]
            self.problem("hits", diff[:4])
        for error in p.evaluate("wander.music()") + self.errors:
            self.problem("error", error)
        self.errors.clear()
        self.growth(page)

    def inspect(self, pixels=False):
        p = self.p
        self.wait(OPEN)
        p.evaluate("wander.settle()")
        image = base64.b64encode(p.screenshot(scale="css")).decode() if pixels else None
        result = p.evaluate("png => wander.sheet(png)", image)
        if self.verbose:
            print("sheet", self.size, result, flush=True)
        for error in result["errors"]:
            self.problem("sheet", error)

    def key(self, name):
        self.log(name)
        card = name == "Escape" and self.p.evaluate("!!document.activeElement.closest('.records--card')")
        self.p.keyboard.press(name)
        if card and not self.p.evaluate("document.activeElement.matches('[data-gramophone]')"):
            self.problem("focus", "closing the list did not return focus to the gramophone")

    def history(self, forward=False):
        self.log("Forward" if forward else "Back")
        self.mark(self.trace[-1])
        # A restored page has already loaded. It need not send another load event.
        go = self.p.go_forward if forward else self.p.go_back
        go(wait_until="commit", timeout=12000)

    def resize(self, size=None):
        self.mark("rotate" if self.touch and not size else "resize")
        w, h = self.size
        self.size = size or ((h, w) if self.touch else ((1060, 760) if w > 1100 else SCREENS[self.screen]))
        self.log(f"{self.size[0]}x{self.size[1]}")
        self.p.set_viewport_size(self.viewport())

    def drag(self, x, y, dx, dy, cancel=False, hold=False):
        # Use the browser input pipeline, including capture, scrolling and pointer cancellation.
        p = self.p
        self.log(f"drag({dx},{dy})" + ("-cancel" if cancel else ""))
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
        r = self.p.locator(selector).first.bounding_box()
        self.drag(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2, -96, 0, cancel,
                  hold=selector == ".ms-crate__pick")

    def scroll(self, interrupt=False):
        h = self.size[1]
        amount = self.random.randint(h // 4, h * 2 // 3)
        self.drag(15, h * .8, 0, -amount, interrupt)
        if not interrupt:
            self.p.wait_for_timeout(280)

    def centre(self, selector):
        self.log("centre" + selector)
        self.p.locator(selector).first.evaluate("e => e.scrollIntoView({block:'center',behavior:'instant'})")
        self.p.wait_for_timeout(230)

    def disc(self):
        # Starting at the box bypasses the gramophone tap that normally prepares spare players.
        p = self.p
        self.resize()
        self.tap(SEAL)
        self.wait(OPEN)
        self.centre(".ms-music")
        p.locator(".ms-crate__box").first.wait_for(timeout=18000)
        self.tap(".ms-crate__box")
        self.tap(".ms-crate__pick")
        self.wait("document.querySelector('[data-gramophone]').dataset.state === 'playing'")
        self.resize()
        self.centre(".ms-foot")
        self.tap(".record.is-shown")
        p.locator(".sleeves button.is-out").first.wait_for()
        p.wait_for_timeout(400)
        self.swipe(".sleeves button.is-out")
        self.wait("document.querySelector('[data-gramophone]').records.current() !== 0")
        self.history()
        self.check(p.evaluate("wander.from"), seal=True)

    def escape(self):
        # The box briefly ignores Escape after a choice. That grace period must not
        # follow us into a new list or the next visit to the manuscript.
        p = self.p
        p.emulate_media(reduced_motion="reduce")
        self.tap(SEAL)
        self.wait(OPEN)
        self.centre(".ms-music")
        p.locator(".ms-crate__box").first.wait_for(timeout=18000)
        self.tap(".ms-crate__box")
        for key in ("Shift+Tab", "Shift+Tab", "Enter"):
            self.key(key)
        self.wait("document.activeElement.closest('.records--card')")
        self.key("Escape")
        if not p.evaluate("document.querySelector('.ms-crate.is-open') && !document.querySelector('.records--card')"):
            self.problem("escape", "focused list did not close before the box")
        self.key("Escape")
        if p.locator(".ms-crate.is-open").count():
            self.problem("escape", "box stayed open")
        self.tap(".ms-crate__box")
        self.tap(".ms-crate__pick")
        self.key("Escape")
        self.tap(GRAM)
        p.locator(".sleeves button.is-out").first.wait_for()
        self.key("Escape")
        if p.locator(".records--card:not([inert])").count():
            self.problem("escape", "list stayed open")
        self.history()
        self.wait(HOME)
        self.history(True)
        self.wait(OPEN)
        self.key("Escape")
        p.wait_for_timeout(250)
        if p.evaluate(OPEN):
            self.problem("escape", "next visit stayed open")
            self.history()
        p.emulate_media(reduced_motion="no-preference")
        self.check(p.evaluate("wander.from"), seal=True)

    def repeat(self):
        # Compare warmed visits after the same open, change and close sequence.
        wander_cases.motion(self, True)
        for _ in range(7):
            self.tap(SEAL)
            self.wait(OPEN)
            self.tap(GRAM)
            self.p.locator(".sleeves button.is-out").first.wait_for()
            self.key("ArrowRight")
            self.key("Enter")
            self.key("Escape")
            self.key("Escape")
            self.check(self.p.evaluate("wander.from"), seal=True)
        wander_cases.motion(self, False)

    def records(self, how, interrupt=False):
        p = self.p
        self.tap(GRAM)
        p.locator(".sleeves button.is-out").first.wait_for()
        p.wait_for_timeout(350)
        before = p.evaluate("document.querySelector('[data-gramophone]').records.current()")
        if how == "swipe":
            self.swipe(".sleeves button.is-out", interrupt)
        elif how == "keys":
            self.key("ArrowRight")
            self.key("Enter")
        else:
            self.tap(".sleeves__step.is-after")
            if not self.touch:
                self.tap(".sleeves button.is-out")
        if not (how == "swipe" and interrupt):
            if p.evaluate("document.querySelector('[data-gramophone]').records.current()") == before:
                self.problem("choice", "record did not change")
        p.wait_for_timeout(160 if interrupt else 2150)
        if how == "pause" or not interrupt:
            self.tap(".player.is-shown .player__toggle, .records--card .records__toggle")
            if not interrupt:
                p.wait_for_timeout(300)
                if p.locator(GRAM).get_attribute("data-state") != "paused":
                    self.problem("pause", "record did not stop")
        if interrupt and self.random.randrange(2):
            self.resize()
            p.wait_for_timeout(120)
        if p.locator(".player.is-shown,.records--card:not([inert])").count():
            self.key("Escape")
        p.wait_for_timeout(350)

    def box(self, how, interrupt):
        p = self.p
        self.centre(".ms-music")
        p.locator(".ms-crate__box").first.wait_for(timeout=18000)
        self.tap(".ms-crate__box")
        if how == "swipe":
            self.swipe(".ms-crate__pick")
        elif how == "keys":
            self.key("ArrowRight")
        else:
            self.tap(".ms-crate__line button:last-child")
        p.wait_for_timeout(100 if interrupt else 600)
        title = p.locator(".ms-crate__line b").inner_text()
        self.tap(".ms-crate__pick")
        if not p.locator("[data-gramophone-caption]").text_content().startswith(title):
            self.problem("choice", "expected " + title)
        p.wait_for_timeout(210 if interrupt else 2600)

    def book(self, how, interrupt=False):
        p = self.p
        wander_cases.take(self)
        if how == "take":
            # The leaves turn by themselves over the second half of the 2.6 s opening.
            p.wait_for_timeout(1700 if interrupt else 350)
            self.key("Escape")
        else:
            if how == "turn" and interrupt:
                p.wait_for_timeout(1650)
                self.resize()
            self.wait("document.querySelector('.bookshelf--layer.is-ready')")
            if how == "turn" and not interrupt:
                self.resize()
                p.wait_for_timeout(380)
            self.tap(".bookshelf__bar button")
        if how == "return":
            p.wait_for_timeout(180)
            self.history()
        else:
            self.wait("!document.querySelector('.bookshelf--layer.is-away')")

    def manuscript(self, job, how, interrupt):
        p = self.p
        self.tap(SEAL)
        if job == "cancel":
            self.key("Escape")
            if not p.evaluate("location.search.includes('skin=scroll')"):
                self.check()
                return
        if job == "unroll":
            self.wait("document.body.classList.contains('archive-entering')")
            p.wait_for_timeout(360)
            self.history()
            self.check(p.evaluate("wander.from"), seal=True)
            return
        if interrupt and job not in ("cancel", "roll"):
            self.wait("document.body.classList.contains('archive-entering')")
            p.wait_for_timeout(240)
            self.key("Escape")
        self.wait(OPEN)
        y = p.evaluate("wander.from")
        if job == "shelf":
            self.tap('.ms-nav a[href="#ms-publications"]')
            self.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
            p.wait_for_timeout(950)
            self.inspect(True)
        elif job == "pen":
            self.centre(".ms-music")
            p.locator(".ms-pen").first.wait_for(timeout=18000)
            pen = p.locator(".ms-pen")
            before = pen.get_attribute("aria-pressed")
            self.tap(".ms-pen")
            p.wait_for_timeout(80 if interrupt else 650)
            if before == pen.get_attribute("aria-pressed"):
                self.problem("pen", "pen did not answer")
        elif job == "box":
            self.box(how, interrupt)
        elif job in ("take", "return", "turn", "book"):
            self.book(job, interrupt)
        elif job == "music":
            self.centre(".ms-music")
            self.records(how, interrupt)
        elif job == "browse":
            self.browse(how, interrupt)
        else:
            self.scroll(interrupt)
        if job != "return":
            if job == "forward":
                self.history()
                if interrupt:
                    self.wait("document.body.classList.contains('archive-entering')")
                    p.wait_for_timeout(260)
                else:
                    self.check(y, seal=True)
                self.history(True)
                self.wait(OPEN)
            if job == "roll":
                self.tap("[data-roll-up]")
                self.wait("document.body.classList.contains('archive-entering')")
                p.wait_for_timeout(280)
                self.resize()
            elif job == "shelf":
                self.key("Escape")
            elif interrupt:
                self.history()
            else:
                self.tap(".ms-foot [data-roll-up]")
        self.check(y, seal=True)

    def browse(self, how, interrupt):
        # Mix several actions on one sheet. Stop at a different part of the text each time.
        actions = ["music", "pen", "book", "scroll"]
        if self.size[0] > 520:
            actions.append("box")
        for action in self.random.sample(actions, 3):
            self.log(action)
            if action == "book":
                self.book("take" if interrupt else "book")
            elif action == "music":
                self.centre(".ms-music")
                self.records(how)
            elif action == "pen":
                self.p.locator(".ms-pen").first.wait_for(timeout=18000)
                self.centre(".ms-pen")
                self.tap(".ms-pen")
            elif action == "box":
                self.box(how, False)
            else:
                for _ in range(self.random.randint(1, 5)):
                    self.scroll()
        self.scroll(interrupt)

    def pages(self, interrupt):
        p = self.p
        before = p.evaluate("scrollY")
        self.tap('.nav__links a[href="publications.html"]')
        p.wait_for_url("**/publications.html", wait_until="commit")
        if not interrupt:
            self.check(0)
            self.scroll()
        here = p.evaluate("scrollY")
        self.history()
        self.check(before)
        self.history(True)
        self.check(here)
        self.tap('.nav__links a[href^="index.html"]')
        self.check()

    def trips(self):
        yield FIRST[self.screen]
        yield SECOND[self.screen]
        if self.screen == "ipad":
            yield "shelf-loss"
        while True:
            deck = "shelf scroll pen turn take return book unroll roll forward cancel music records records pages theme browse browse".split()
            deck += ["box"] * 2 if self.size[0] > 520 else ["music"]
            self.random.shuffle(deck)
            yield deck.pop(0)
            deck += wander_cases.EXTRA
            self.random.shuffle(deck)
            yield from deck

    def run(self, rounds):
        trips = self.trips()
        cases = {"disc": self.disc, "escape": self.escape, "repeat": self.repeat}
        for n in range(1, rounds + 1):
            job = next(trips)
            self.n, self.trace = n, []
            how = self.random.choice(["swipe", "tap", "pause"] + ([] if self.touch else ["keys"]))
            interrupt = bool(self.random.randrange(2))
            method = "-" + how if job in ("box", "records", "music", "browse") else ""
            self.log(job if job in cases or job in wander_cases.EXTRA else job + method + ("-cut" if interrupt else ""))
            if job in cases:
                cases[job]()
            elif job in wander_cases.EXTRA:
                wander_cases.run(self, job)
            elif job == "pages":
                self.pages(interrupt)
            elif job == "records":
                self.records(how, interrupt)
                self.check()
            elif job == "theme":
                self.tap("[data-theme-toggle]")
                self.resize()
                if interrupt:
                    self.tap("[data-theme-toggle]")
                self.check()
            else:
                self.manuscript(job, how, interrupt)
            if self.size != SCREENS[self.screen]:
                self.resize(SCREENS[self.screen] if job == "narrow" else None)
                self.check()
            if (self.screen, n) == ("ipad", 2) or n % 24 == 0:
                self.log("wait21s")
                self.p.wait_for_timeout(21000)
                self.mark("wait21s")
                self.check()
                if not self.touch and self.p.locator(".ms-ledge.is-live").count():
                    self.problem("ledge", "still marked live after 21 seconds")
                for drawing in self.p.evaluate("wander.quiet()"):
                    self.problem("drawing", "still drawing " + drawing)
            if n % 10 == 0 or n == rounds:
                if n == rounds and self.visits and not self.restored:
                    self.problem("incomplete", "no back-cache restoration")
                self.report()

    def report(self):
        shelf = self.results["shelf"]
        print(f"{self.screen} {self.n} rounds {self.checks} checks {shelf} shelf {sum(self.results.values()) - shelf} other", flush=True)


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
    print(f"{time.monotonic()-start:.0f}s")
    return int(any(results.values()))


def save_coverage(path, seed, runs):
    actions, pairs, during = Counter(), Counter(), Counter()
    for events in runs.values():
        previous = None
        for _, action, *phases in events:
            actions[action] += 1
            if previous:
                pairs[previous + " > " + action] += 1
            for phase in phases:
                during[phase + " > " + action] += 1
            previous = action
    data = dict(seed=seed, actions=actions, pairs=pairs, during=during, runs=runs)
    path.write_text(json.dumps(data, indent=2), encoding="utf8")


if __name__ == "__main__":
    # Never re-enter Playwright's synchronous dispatcher from an interrupted call.
    # Closing the process also closes the listener and the driver's pipe. On EOF
    # Playwright shuts down the browsers it launched.
    signal.signal(signal.SIGINT, lambda *_: os._exit(130))
    raise SystemExit(main())
