"""Less common journeys. Each begins and ends on the home page."""

SEAL = "[data-skin-toggle]"
GRAM = "[data-gramophone]"
OPEN = "document.body.dataset.skin === 'manuscript' && !document.body.classList.contains('archive-entering')"
HOME = "document.body.dataset.skin !== 'manuscript' && !document.body.classList.contains('archive-entering') && !document.querySelector('[data-skin-toggle][aria-busy]')"
MOVING = "document.body.classList.contains('archive-entering')"
READY = "document.querySelector('.bookshelf--layer.is-ready')"
CLOSED = "!document.querySelector('.bookshelf--layer.is-away')"

EXTRA = """
opening-back reading-back closing-back opening-page reading-page closing-page
turn-book turn-open turn-box turn-flight turn-pen turn-close
flight-pen flight-page flight-motion flight-back flight-book flight-papers
theme-tab zoom narrow keyboard motion shelf-loss ledge-loss
""".split()


def take(w):
    w.centre(".ms-shelf")
    w.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
    w.tap(".ms-shelf")
    w.wait("document.querySelector('.bookshelf--layer.is-open')")
    w.mark("book")


def visit(w):
    # A browser navigation, not the site's in-place page swap. Check the actual
    # persisted event, since the browser can evict any page at its discretion.
    p = w.p
    w.log("visit Publications")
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
        w.log(event)
        w.mark(event)
    w.visits += 1
    if "restored" not in events:
        w.mark("cold-return")
        w.log("cold-return")
        w.expected = "idle"
    else:
        if not ("hidden" in events and "visible" in events):
            w.problem("visibility", str(events))
        w.restored += 1
        w.expected = "idle" if previous == "idle" else "paused"


def book(w, job):
    take(w)
    p = w.p
    if job.startswith("opening") or job == "turn-book":
        p.wait_for_timeout(1050)
    else:
        w.wait(READY)
        if job.startswith("closing") or job == "turn-close":
            w.tap(".bookshelf__bar button")
            p.wait_for_timeout(330)
    if job.endswith("-back"):
        w.history()
        w.check(p.evaluate("wander.from"), seal=True)
        w.history(True)
        w.wait(OPEN)
        if not p.evaluate(CLOSED):
            w.problem("book", "book still out on next visit")
    elif job.endswith("-page"):
        visit(w)
    else:
        w.resize()
    if p.locator(".bookshelf--layer.is-open").count():
        w.wait(READY)
        w.tap(".bookshelf__bar button")
    w.wait(CLOSED)
    w.centre(".ms-shelf")
    w.inspect(True)


def motion(w, reduce):
    w.log("reduce" if reduce else "normal")
    w.mark(w.trace[-1])
    w.p.emulate_media(reduced_motion="reduce" if reduce else "no-preference")


def flight(w, job):
    p = w.p
    if job == "flight-book":
        w.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
    w.centre(".ms-music")
    if w.size[0] > 520:
        p.locator(".ms-crate__box").first.wait_for(timeout=18000)
        w.tap(".ms-crate__box")
        w.tap(".ms-crate__line button:last-child")
        if job == "turn-box":
            p.wait_for_timeout(180)
            w.resize()
            if p.locator(".ms-crate.is-open").count():
                w.key("Escape")
            return
        w.tap(".ms-crate__pick")
    else:
        w.tap(GRAM)
        p.locator(".sleeves button.is-out").first.wait_for()
        w.tap(".sleeves__step.is-after")
    w.wait("document.querySelector('[data-gramophone][data-changing]')", 1500)
    p.wait_for_timeout(180)
    if job == "flight-page":
        visit(w)
    elif job == "flight-pen":
        if w.size[0] <= 520:
            w.key("Escape")
        w.tap(".ms-pen")
    elif job == "flight-motion":
        motion(w, True)
    elif job == "flight-book":
        if w.size[0] <= 520:
            w.key("Escape")
        take(w)
        w.wait(READY)
        w.tap(".bookshelf__bar button")
        w.wait(CLOSED)
    elif job == "turn-flight":
        w.resize()
    elif job == "flight-back":
        return
    w.wait("!document.querySelector('[data-gramophone][data-changing]')")
    if p.locator(".player.is-shown,.records--card:not([inert]),.ms-crate.is-open").count():
        w.key("Escape")
    if job == "flight-motion":
        motion(w, False)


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
    w.p.locator(".ms-pen").first.wait_for(timeout=20000)
    reach(w, ".ms-pen")
    pen = w.p.locator(".ms-pen")
    before = pen.get_attribute("aria-pressed")
    w.key("Space")
    if pen.get_attribute("aria-pressed") == before:
        w.problem("pen", "Space did not move the pen")
    w.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
    reach(w, ".bookshelf__shelf button")
    w.key("Enter")
    w.wait(READY)
    w.mark("book")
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
        w.p.locator(".sleeves button.is-out").first.wait_for()
        w.key("ArrowRight")
        w.key("Enter")
        w.key("Space")
        w.expected = "paused"
        w.key("Escape")
        w.check()


def graphics(w, shelf):
    p = w.p
    if shelf:
        take(w)
        p.wait_for_timeout(750)
    else:
        w.centre(".ms-music")
        p.locator(".ms-pen").first.wait_for(timeout=20000)
        w.tap(".ms-pen")
    selector = ".bookshelf--layer canvas" if shelf else ".ms-ledge__view"
    w.mark("lose")
    canvas = p.locator(selector).element_handle()
    extension = canvas.evaluate_handle("e => e.getContext('webgl2').getExtension('WEBGL_lose_context')")
    extension.evaluate("ext => ext.loseContext()")
    w.wait("!document.querySelector('" + selector + "')")
    p.wait_for_timeout(220)
    w.inspect()
    w.mark("restore")
    extension.evaluate("ext => ext.restoreContext()")
    extension.dispose()
    canvas.dispose()
    if shelf:
        w.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
    else:
        # Locator clicks retry under an obstruction. Try the actual centre once
        # while the picture of the stone is still fading away over the pen.
        w.wait("document.querySelector('.ms-ledge.is-live .ms-pen')", 25000)
        p.wait_for_timeout(175)
        pen = p.locator(".ms-pen")
        x, y, before, hit = pen.evaluate("""e => {
            const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
            return [x, y, e.ariaPressed, document.elementFromPoint(x,y)?.className];
        }""")
        w.log("press pen during fade")
        if w.touch:
            p.touchscreen.tap(x, y)
        else:
            p.mouse.click(x, y)
        if pen.get_attribute("aria-pressed") == before:
            w.problem("pen", "first press reached " + str(hit))
    p.wait_for_timeout(500)
    w.inspect(True)


def scan(w, job):
    p = w.p
    if job == "narrow":
        w.size = (320, 690)
        w.mark(job)
        p.set_viewport_size(w.viewport())
    else:
        w.mark(job)
        p.evaluate("wander.zoom(true)")
    p.locator(".ms-pen").first.wait_for(timeout=20000)
    w.wait("document.querySelector('.ms-shelf.is-drawn')", 25000)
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


def run(w, job):
    p = w.p
    if job == "keyboard":
        return keyboard(w)
    if job == "flight-papers":
        w.tap(GRAM)
        p.locator(".sleeves button.is-out").first.wait_for()
        w.tap(".sleeves__step.is-after")
        if not w.touch:
            w.tap(".sleeves button.is-out")
        w.wait("document.querySelector('[data-gramophone][data-changing]')", 1500)
        w.pages(True)
        return
    if job == "turn-box" and w.size[0] <= 520:
        w.resize()
    w.tap(SEAL)
    if job in ("turn-open", "motion"):
        w.wait(MOVING)
        p.wait_for_timeout(370)
        if job == "motion":
            motion(w, True)
        else:
            w.resize()
    w.wait(OPEN)
    y = p.evaluate("wander.from")
    if job in ("turn-open", "motion"):
        w.inspect()
        if job == "motion":
            motion(w, False)
    elif job in ("narrow", "zoom"):
        scan(w, job)
    elif job == "theme-tab":
        tab = w.ctx.new_page()
        try:
            tab.goto(w.url + "index.html")
            toggle = tab.locator("[data-theme-toggle]")
            toggle.tap() if w.touch else toggle.click()
            w.theme = "dark" if w.theme == "light" else "light"
            w.mark(job)
            w.wait(f"yyTheme.current() === '{w.theme}'")
            w.inspect()
        finally:
            tab.close()
    elif job.endswith("-loss"):
        graphics(w, job == "shelf-loss")
    elif job == "turn-pen":
        w.centre(".ms-music")
        p.locator(".ms-pen").first.wait_for(timeout=20000)
        w.tap(".ms-pen")
        p.wait_for_timeout(110)
        w.resize()
        p.wait_for_timeout(600)
        w.inspect(True)
    elif "flight" in job or job == "turn-box":
        flight(w, job)
    else:
        book(w, job)
    w.history()
    w.check(y, seal=True)
