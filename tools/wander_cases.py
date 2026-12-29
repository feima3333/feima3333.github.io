"""One round starts and finishes on the home page."""
SEAL, GRAM = "[data-skin-toggle]", "[data-gramophone]"
BOX, PICK, PEN = ".ms-crate__box", ".ms-crate__pick", ".ms-pen"
OUT, STEP = ".sleeves button.is-out", ".sleeves__step.is-after"
LIST = ".player.is-shown,.records--card:not([inert])"
MOVING = "document.body.classList.contains('archive-entering')"
OPEN = f"document.body.dataset.skin === 'manuscript' && !{MOVING}"
HOME = f"""document.body.dataset.skin !== 'manuscript' && !{MOVING}
  && !document.querySelector('{SEAL}[aria-busy],{LIST},.sleeves__flyer,{GRAM}[data-changing],{GRAM}[data-state=loading]')"""
DRAWN = "document.querySelector('.ms-shelf.is-drawn')"
READY = "document.querySelector('.bookshelf--layer.is-ready')"
CLOSED = "!document.querySelector('.bookshelf--layer.is-away')"
FLYING = "document.querySelector('[data-gramophone][data-changing]')"
CURRENT = "document.querySelector('[data-gramophone]').records.current()"

# Each release exercises these cases, followed by a seed-dependent journey.
START = dict(ipad="shelf theme shelf-loss", desktop="escape box", phone="disc music",
             side="reading-turn closing-back", wide="ledge-loss repeat", small="records unroll", plus="pages forward")


def trips(w):
    first = START[w.screen].split()
    yield from first
    deck = """shelf scroll pen take unroll roll forward cancel music records pages theme browse
              turn-open turn-box turn-flight turn-pen flight-pen flight-page flight-motion
              flight-back flight-book flight-papers theme-tab zoom narrow keyboard motion shelf-loss ledge-loss""".split()
    deck += [f"{phase}-{end}" for phase in ("opening", "reading", "closing") for end in ("back", "page", "turn")]
    if w.size[0] > 520:
        deck.append("box")
    while True:
        w.random.shuffle(deck)
        yield from (job for job in deck if job not in first)
        first = []


def motion(w, reduce):
    w.mark("reduce" if reduce else "normal")
    w.p.emulate_media(reduced_motion="reduce" if reduce else "no-preference")


def pages(w, interrupt):
    p = w.p
    before = p.evaluate("scrollY")
    w.tap('.nav__links a[href="publications.html"]')
    p.wait_for_url("**/publications.html", wait_until="commit")
    if not interrupt:
        w.check(0)
        w.scroll()
    here = p.evaluate("scrollY")
    w.history()
    w.check(before)
    w.history(True)
    w.check(here)
    w.tap('.nav__links a[href^="index.html"]')
    w.check()


def revisit(w, cut=False):
    w.history()
    if cut:
        w.wait(MOVING)
        w.p.wait_for_timeout(260)
    else:
        w.check(w.p.evaluate("wander.from"), seal=True)
    w.history(True)
    w.wait(OPEN)


def visit(w):
    # Navigate by address to exercise the browser cache, including pageshow.persisted.
    p = w.p
    w.mark("navigate")
    start = p.evaluate("wander.life.length")
    p.goto(w.url + "publications.html", timeout=15000)
    previous = w.expected
    w.expected = "idle"
    w.check(0)
    w.history()
    w.wait(OPEN)
    events = p.evaluate("i => wander.life.slice(i)", start)
    for event in events:
        w.mark(event)
    w.visits += 1
    if "restored" not in events:
        w.mark("cold-return")
    else:
        if not ("hidden" in events and "visible" in events):
            w.problem("visibility", str(events))
        w.restored += 1
        w.expected = "idle" if previous == "idle" else "paused"


def take(w, keys=False):
    w.wait(DRAWN, 25000)
    if keys:
        reach(w, ".bookshelf__shelf button")
        w.key("Enter")
    else:
        w.centre(".ms-shelf")
        w.tap(".ms-shelf")
    w.wait("document.querySelector('.bookshelf--layer.is-open')")
    w.mark("book")


def put_back(w):
    if w.item(".bookshelf--layer.is-open").count():
        w.wait(READY)
        w.tap(".bookshelf__bar button")
    w.wait(CLOSED)


def book(w, job):
    take(w)
    if job == "take":
        w.p.wait_for_timeout(w.random.choice([350, 1700]))
        w.key("Escape")
        return w.wait(CLOSED)
    phase, end = job.split("-")
    if phase == "opening":
        w.p.wait_for_timeout(1050)
    else:
        w.wait(READY)
        if phase == "closing":
            w.tap(".bookshelf__bar button")
            w.p.wait_for_timeout(330)
    if end == "back":
        revisit(w)
        if not w.p.evaluate(CLOSED):
            w.problem("book", "book still out on next visit")
    elif end == "page":
        visit(w)
    else:
        w.resize()
    put_back(w)
    w.centre(".ms-shelf")
    w.inspect(True)


def pen(w, method="tap"):
    button = w.item(PEN)
    button.wait_for(timeout=20000)
    before = button.get_attribute("aria-pressed")
    if method == "keys":
        reach(w, PEN)
        w.key("Space")
    elif method == "fade":
        # A locator would retry until the obstructing picture had faded away.
        r = button.bounding_box()
        press = w.p.touchscreen.tap if w.touch else w.p.mouse.click
        press(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2)
    else:
        w.centre(".ms-music")
        w.tap(PEN)
    if before == button.get_attribute("aria-pressed"):
        w.problem("pen", "no response to " + method)


def reach(w, selector):
    for _ in range(80):
        if w.p.evaluate("s => document.activeElement.matches(s)", selector):
            return
        w.key("Tab")
    raise AssertionError("Tab could not reach " + selector)


def keyboard(w):
    reach(w, SEAL)
    w.key("Enter")
    w.wait(OPEN)
    pen(w, "keys")
    take(w, keys=True)
    w.wait(READY)
    w.key("Escape")
    w.wait(CLOSED)
    if not w.p.evaluate("document.activeElement.matches('.bookshelf__shelf button')"):
        w.problem("focus", "book did not return focus")
    w.key("Escape")
    w.check(w.p.evaluate("wander.from"), seal=True)
    if not w.touch:
        reach(w, GRAM)
        w.key("Enter")
        w.expected = "playing"
        w.item(OUT).wait_for()
        choose(w, "ArrowRight")
        w.key("Space", "Escape")
        w.expected = "paused"
        w.check()


def graphics(w, shelf):
    p = w.p
    if shelf:
        take(w)
        p.wait_for_timeout(750)
    else:
        pen(w)
    selector = ".bookshelf--layer canvas" if shelf else ".ms-ledge__view"
    w.mark("lose")
    extension = w.item(selector).evaluate_handle("e => e.getContext('webgl2').getExtension('WEBGL_lose_context')")
    extension.evaluate("ext => ext.loseContext()")
    w.wait("!document.querySelector('" + selector + "')")
    p.wait_for_timeout(220)
    w.inspect()
    w.mark("restore")
    extension.evaluate("ext => ext.restoreContext()")
    extension.dispose()
    if shelf:
        w.wait(DRAWN, 25000)
    else:
        w.wait("document.querySelector('.ms-ledge.is-live .ms-pen')", 25000)
        p.wait_for_timeout(175)
        pen(w, "fade")
    p.wait_for_timeout(500)
    w.inspect(True)


def scan(w, job):
    p = w.p
    if job == "narrow":
        w.resize((320, 690))
    else:
        w.mark(job)
        p.evaluate("wander.zoom(true)")
    w.item(PEN).wait_for(timeout=20000)
    w.wait(DRAWN, 25000)
    w.inspect()
    for selector in (".ms-music", ".ms-shelf", ".ms-foot"):
        w.centre(selector)
        p.wait_for_timeout(420)
        w.inspect(selector != ".ms-foot")
    # Cover the text and figure between the shelf and the footer as well.
    while p.evaluate("scrollY > 0"):
        before = p.evaluate("scrollY")
        p.evaluate("scrollBy({top:-innerHeight * .85, behavior:'instant'})")
        if p.evaluate("scrollY") >= before:
            raise AssertionError("sheet stopped scrolling")
        w.inspect()
    if job == "zoom":
        p.evaluate("wander.zoom(false)")


def open_box(w):
    w.centre(".ms-music")
    w.item(BOX).wait_for(timeout=18000)
    w.tap(BOX)


def sleeves(w):
    w.tap(GRAM)
    w.item(OUT).wait_for()


def choose(w, how, cancel=False):
    before = w.p.evaluate(CURRENT)
    if how == "swipe":
        w.swipe(OUT, cancel)
    elif how in ("ArrowRight", "ArrowLeft"):
        w.key(how, "Enter")
    else:
        w.tap(STEP)
        if not w.touch:
            w.tap(OUT)
    if not cancel and w.p.evaluate(CURRENT) == before:
        w.problem("choice", "record did not change")


def records(w, how, cut):
    sleeves(w)
    w.p.wait_for_timeout(350)
    choose(w, how, how == "swipe" and cut)
    w.p.wait_for_timeout(160 if cut else 2150)
    if how == "pause" or not cut:
        w.tap(".player.is-shown .player__toggle, .records--card .records__toggle")
        if not cut:
            w.p.wait_for_timeout(300)
            if w.item(GRAM).get_attribute("data-state") != "paused":
                w.problem("pause", "record did not stop")
    if cut and w.random.randrange(2):
        w.resize()
        w.p.wait_for_timeout(120)
    if w.item(LIST).count():
        w.key("Escape")


def flight(w, job, how, cut):
    p = w.p
    if job == "flight-book":
        w.wait(DRAWN, 25000)
    if w.size[0] > 520:
        open_box(w)
        if how == "swipe":
            w.swipe(PICK)
        elif how == "ArrowRight":
            w.key(how)
        else:
            w.tap(".ms-crate__line button:last-child")
        if job == "turn-box":
            p.wait_for_timeout(180)
            w.resize()
            if w.item(".ms-crate.is-open").count():
                w.key("Escape")
            return
        if job == "box":
            p.wait_for_timeout(100 if cut else 600)
        title = w.item(".ms-crate__line b").inner_text()
        w.tap(PICK)
        if not w.item("[data-gramophone-caption]").text_content().startswith(title):
            w.problem("choice", "expected " + title)
        if job == "box":
            return p.wait_for_timeout(210 if cut else 2600)
    else:
        w.centre(".ms-music")
        sleeves(w)
        choose(w, "tap")
    w.wait(FLYING, 1500)
    p.wait_for_timeout(180)
    if job == "flight-back":
        return
    if job == "flight-page":
        visit(w)
    elif job in ("flight-pen", "flight-book"):
        if w.size[0] <= 520:
            w.key("Escape")
        if job == "flight-pen":
            w.tap(PEN)
        else:
            take(w)
            put_back(w)
    elif job == "flight-motion":
        motion(w, True)
    elif job == "turn-flight":
        w.resize()
    w.wait("!" + FLYING)
    if w.item(LIST + ",.ms-crate.is-open").count():
        w.key("Escape")
    if job == "flight-motion":
        motion(w, False)


def repeat(w):
    # Alternate two records so every visit after warm-up has the same media cache.
    motion(w, True)
    for n in range(7):
        w.tap(SEAL)
        w.wait(OPEN)
        sleeves(w)
        choose(w, "ArrowLeft" if n % 2 else "ArrowRight")
        w.key("Escape", "Escape")
        w.check(w.p.evaluate("wander.from"), seal=True)
    motion(w, False)


def escape(w):
    open_box(w)
    w.key("Shift+Tab", "Shift+Tab", "Enter")
    w.wait("document.activeElement.closest('.records--card')")
    w.key("Escape")
    if not w.item(".ms-crate.is-open").count() or w.item(LIST).count():
        w.problem("escape", "focused list did not close before the box")
    w.key("Escape")
    if w.item(".ms-crate.is-open").count():
        w.problem("escape", "box stayed open")
    # The brief grace period after a choice must end when we leave the box.
    w.tap(BOX)
    w.tap(PICK)
    w.key("Escape")
    sleeves(w)
    w.key("Escape")
    if w.item(LIST).count():
        w.problem("escape", "list stayed open")
    w.history()
    w.wait(HOME)
    w.history(True)
    w.wait(OPEN)
    w.key("Escape")
    motion(w, False)


def disc(w):
    # A first choice at the box bypasses the tap that prepares spare players.
    open_box(w)
    w.tap(PICK)
    w.wait("document.querySelector('[data-gramophone]').dataset.state === 'playing'")
    w.resize()
    w.centre(".ms-foot")
    w.tap(".record.is-shown")
    w.item(OUT).wait_for()
    w.p.wait_for_timeout(400)
    choose(w, "swipe")


def read(w, job, how, cut):
    p = w.p
    if job == "disc":
        disc(w)
    elif job == "browse":
        options = ["music", "pen", "take", "scroll"] + (["box"] if w.size[0] > 520 else [])
        for action in w.random.sample(options, 3):
            w.log(action)
            read(w, action, how, False)
        w.scroll(cut)
    elif job in ("turn-open", "motion"):
        w.inspect()
        if job == "motion":
            motion(w, False)
    elif job in ("narrow", "zoom"):
        scan(w, job)
    elif job == "theme-tab":
        with w.ctx.new_page() as tab:
            tab.goto(w.url + "index.html")
            w.tap("[data-theme-toggle]", tab)
            w.mark(job)
            w.wait(f"yyTheme.current() === '{w.theme}'")
            w.inspect()
    elif job.endswith("-loss"):
        graphics(w, job == "shelf-loss")
    elif job in ("pen", "turn-pen"):
        pen(w)
        p.wait_for_timeout(110 if cut or job == "turn-pen" else 650)
        if job == "turn-pen":
            w.resize()
            p.wait_for_timeout(600)
            w.inspect(True)
    elif job == "music":
        w.centre(".ms-music")
        records(w, how, cut)
    elif job == "shelf":
        w.tap('.ms-nav a[href="#ms-publications"]')
        w.wait(DRAWN, 25000)
        p.wait_for_timeout(950)
        w.inspect(True)
    elif job in ("scroll", "roll", "forward", "cancel"):
        for _ in range(w.random.randint(1, 5) if job == "scroll" else 1):
            w.scroll(cut)
    elif "flight" in job or job in ("turn-box", "box"):
        flight(w, job, how if job == "box" else "tap", cut)
    else:
        book(w, job)


def journey(w, job):
    p = w.p
    how = w.random.choice(["swipe", "tap", "pause"] + ([] if w.touch else ["ArrowRight"]))
    cut = job in ("pages", "records", "box", "music", "pen", "scroll", "forward", "browse") and w.random.randrange(2)
    w.log(job + ("-cut" if cut else ""))
    if job == "keyboard":
        return keyboard(w)
    if job == "repeat":
        return repeat(w)
    if job in ("pages", "flight-papers"):
        if job == "flight-papers":
            sleeves(w)
            choose(w, "tap")
            w.wait(FLYING, 1500)
        return pages(w, cut or job == "flight-papers")
    if job == "records":
        records(w, how, cut)
        return w.check()
    if job == "theme":
        w.tap("[data-theme-toggle]")
        w.resize()
        return w.check()

    if job == "disc" or (job == "turn-box" and w.size[0] <= 520):
        w.resize()
    if job == "escape":
        motion(w, True)
    w.tap(SEAL)
    if job == "cancel":
        w.key("Escape")
        if not p.evaluate("location.search.includes('skin=scroll')"):
            return w.check()
    elif job in ("unroll", "turn-open", "motion") or cut:
        w.wait(MOVING)
        p.wait_for_timeout(340)
        if job == "unroll":
            w.history()
            return w.check(p.evaluate("wander.from"), seal=True)
        if job == "turn-open":
            w.resize()
        elif job == "motion":
            motion(w, True)
        else:
            w.key("Escape")
    w.wait(OPEN)
    y = p.evaluate("wander.from")
    if job == "escape":
        escape(w)
        return w.check(y, seal=True)
    read(w, job, how, cut)
    if job == "forward":
        revisit(w, cut)
    if job == "roll":
        w.tap("[data-roll-up]")
        w.wait(MOVING)
        p.wait_for_timeout(280)
        w.resize()
    elif job == "shelf":
        w.key("Escape")
    elif not cut and job in ("scroll", "pen", "music", "forward", "box", "browse", "cancel", "take"):
        w.tap(".ms-foot [data-roll-up]")
    else:
        w.history()
    w.check(y, seal=True)
