// The reading stage around the 3D scroll: builds its pages from the homepage's own
// text, keeps that text on the vellum, and handles paging. skin-switch.js decides
// when it opens and falls back to the canvas version if anything here fails.
import { createScroll, END } from "./scroll3d.js?v=37";
import { createHorn } from "./horn.js?v=37";

const FACES = [
  ["600 24px Cinzel", "A"],
  ['500 24px "EB Garamond"', "A"],
  ['italic 425 24px "EB Garamond"', "A"],
  ['425 18px "Yu Text"', "A"],
  ['24px "Noto Serif"', "⁂"],
];
const NUMERALS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

function make(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (typeof content === "string") node.textContent = content;
  else if (content) node.append(...content);
  return node;
}

// Copies keep links and markup but never repeat an id.
function copy(node) {
  const twin = node.cloneNode(true);
  [twin, ...twin.querySelectorAll("*")].forEach((n) => {
    n.removeAttribute("id");
    n.removeAttribute("class");
    n.removeAttribute("tabindex");
  });
  return [...twin.childNodes];
}

function buildPages(source) {
  const one = (selector, root = source) => root.querySelector(selector);
  const put = (tag, className, node) => (node ? [make(tag, className, copy(node))] : []);
  const links = (node) =>
    node ? [make("p", "links", [...node.querySelectorAll("a")].map((a) => {
      const twin = a.cloneNode(true);
      twin.removeAttribute("class");
      return twin;
    }))] : [];
  const pages = [];

  // The name keeps its classes: they pick the lettering and hide the plain text.
  const name = one(".profile__name");
  const portrait = make("img");
  portrait.src = "assets/img/archive/portrait.webp";
  portrait.alt = "Ink drawing of Yimiao Yu";
  portrait.width = 760;
  portrait.height = 1030;
  pages.push(make("section", "cover", [
    make("figure", "", [portrait]),
    ...(name ? [make("h2", "name", [...name.cloneNode(true).childNodes])] : []),
  ]));

  const ornament = make("p", "orn", "⁂");
  ornament.setAttribute("aria-hidden", "true");
  pages.push(make("section", "one", [
    ornament,
    ...put("p", "rub", one(".profile__eyebrow")),
    ...put("h3", "q", one(".profile__question")),
    ...put("p", "lead", one(".profile__bio > .prose")),
    ...links(one(".profile__contact")),
  ]));

  source.querySelectorAll(".paper").forEach((paper) => {
    const text = make("div", "", [
      ...put("p", "rub", one(".paper__meta", paper)),
      ...put("h3", "title", one(".paper__title", paper)),
      ...put("p", "by", one(".paper__authors", paper)),
      ...put("p", "sum", one(".paper__summary", paper)),
      ...links(one(".paper__links", paper)),
    ]);
    const art = one("template[data-archive-figure]", paper);
    pages.push(make("section", art ? "two" : "two plain", art ? [text, art.content.cloneNode(true)] : [text]));
  });

  const columns = [];
  const bio = one(".background__bio");
  if (bio) columns.push(make("div", "", [
    ...put("h3", "rub", one(".duo__title", bio)),
    ...[...bio.querySelectorAll("p")].flatMap((p) => put("p", "", p)),
  ]));
  source.querySelectorAll(".duo > section").forEach((part) => {
    const items = [...part.querySelectorAll("li")].map((li) => {
      const years = one(".edu__years", li);
      if (!years) return make("li", "", copy(li));
      const muted = one(".muted", li);
      const title = [...li.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
      return make("li", "ed", [make("span", "yr", years.textContent), make("br"), title, make("small", "", muted ? muted.textContent : "")]);
    });
    columns.push(make("div", "", [...put("h3", "rub", one(".duo__title", part)), make("ul", "", items)]));
  });
  if (columns.length) pages.push(make("section", "three", columns));
  return pages;
}

export async function createArchive3D({ source, before, onLost, onError }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = make("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const track = make("div", "a3-track", buildPages(source));
  const pages = [...track.children];
  const horn = createHorn();
  track.querySelector(".one").append(horn.button);
  const view = make("div", "a3-view", [track]);
  const pin = make("div", "a3-pin", [view]);
  const sizer = make("div", "a3-sizer", [pin]);
  const runner = make("div", "a3-runner", [sizer]);
  runner.setAttribute("role", "region");
  runner.setAttribute("aria-label", "Yimiao Yu, research and biography");
  runner.tabIndex = -1;
  const pager = make("div", "a3-pager");
  pager.setAttribute("role", "group");
  pager.setAttribute("aria-label", "Pages");
  const button = (text, name, act) => {
    const b = make("button", "", text);
    b.type = "button";
    b.setAttribute("aria-label", name);
    b.addEventListener("click", act);
    pager.append(b);
    return b;
  };
  const previous = button("‹", "Previous page", () => go(target() - 1));
  const marks = pages.map((_, i) => button(NUMERALS[i] || String(i + 1), `Page ${i + 1} of ${pages.length}`, () => go(i)));
  const next = button("›", "Next page", () => go(target() + 1));
  const stage = make("div", "", [canvas, runner, pager]);
  stage.id = "archive-3d";
  stage.inert = true;
  before.after(stage);

  // idle → play → open. Only "open" owns a frame loop; the opening is driven from outside.
  let state = "idle", box = null, scroll = null, dead = false;
  let extra = 0, off = 0, raf = 0, glide = null, clock = 0, last = 0, slow = 0, pace = 0, paceBefore = 0, steady = false, spare = 0;
  const axis = () => (box.vertical ? "scrollTop" : "scrollLeft");

  function onFrame(i) {
    if (!box) return;
    const len = box.width, shift = i.shift / i.zoom;
    const a = len / 2 - i.start / i.zoom - shift, b = len / 2 - i.end / i.zoom + shift;
    const mask = `linear-gradient(${box.vertical ? 180 : 90}deg,transparent ${a}px,#000 ${a + 16}px,#000 calc(100% - ${b + 16}px),transparent calc(100% - ${b}px))`;
    view.style.webkitMaskImage = mask;
    view.style.maskImage = mask;
    view.style.transform = `translate(-50%,-50%) translate(${box.vertical ? 0 : i.shift}px,${box.vertical ? i.shift : 0}px) scale(${i.zoom})`;
    track.style.transform = box.vertical ? `translateY(${-off}px)` : `translateX(${-off}px)`;
  }

  function lost(event) {
    event.preventDefault();
    if (dead) return;
    const wasOpen = state !== "idle";
    destroy();
    onLost(wasOpen);
  }

  function destroy() {
    if (dead) return;
    dead = true;
    close();
    clearTimeout(spare);
    watcher.disconnect();
    document.removeEventListener("keydown", onKey);
    canvas.removeEventListener("webglcontextlost", lost);
    if (scroll) scroll.dispose();
    stage.remove();
  }

  // True when every page fits between the rods at the current type size.
  function fits() {
    return pages.every((page) => {
      const kids = [...page.children].filter((k) => k !== horn.button); // It hangs in the margin.
      const top = Math.min(...kids.map((k) => k.offsetTop)), bottom = Math.max(...kids.map((k) => k.offsetTop + k.offsetHeight));
      return bottom - top <= page.clientHeight - box.cross * 0.21 && page.scrollWidth <= page.clientWidth + 1;
    });
  }

  function place(upright) {
    const w = stage.clientWidth, h = stage.clientHeight, style = view.style;
    box = scroll.resize(w, h, devicePixelRatio || 1, upright);
    stage.classList.toggle("vert", box.vertical);
    style.width = (box.vertical ? box.cross : box.width) + "px";
    style.height = (box.vertical ? box.width : box.cross) + "px";
    const probe = scroll.measure(0), lip = box.width / 2 - Math.min(probe.start, probe.end);
    style.setProperty("--w", box.width + "px");
    style.setProperty("--c", box.cross + "px");
    style.setProperty("--ends", lip + 26 + "px");
    if (box.vertical) {
      pages.forEach((page) => page.removeAttribute("style"));
      style.setProperty("--f", Math.max(15.5, Math.min(19, box.cross * 0.052)) + "px");
      style.setProperty("--pad", box.cross * 0.1 + "px");
      extra = Math.max(0, track.scrollHeight - box.width);
      scroll.setExtra(extra);
      return true;
    }
    extra = (pages.length - 1) * box.width;
    scroll.setExtra(extra);
    // The rolls trade thickness as you read, so each page centres between its own two edges.
    pages.forEach((page, i) => {
      const p = scroll.measure(i * box.width), gutter = box.width * 0.045;
      page.style.setProperty("--l", box.width / 2 - p.start + gutter + "px");
      page.style.setProperty("--r", box.width / 2 - p.end + gutter + "px");
    });
    let size = Math.max(14, Math.min(box.cross * 0.0262, box.width * 0.0165, 34));
    style.setProperty("--f", size + "px");
    while (!fits()) {
      size *= 0.95;
      if (size < 13) return false;
      style.setProperty("--f", size + "px");
    }
    return true;
  }

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const page = extra ? off / extra : 0;
    glide = null;
    // Text too large for one screen per page reads as a single long sheet instead.
    if (!place(false)) place(true);
    sizer.style.width = box.vertical ? "100%" : w + extra + "px";
    sizer.style.height = (box.vertical ? h + extra : h) + "px";
    pin.style.width = w + "px";
    pin.style.height = h + "px";
    // Sideways pages always come to rest on a whole page.
    off = (box.vertical ? page : Math.round(page * (pages.length - 1)) / Math.max(1, pages.length - 1)) * extra;
    if (box.vertical && pager.contains(document.activeElement)) runner.focus({ preventScroll: true });
    runner[box.vertical ? "scrollLeft" : "scrollTop"] = 0;
    runner[axis()] = off;
    scroll.setOffset(off);
    paint();
    mark();
  }

  const paint = () => scroll.draw(state === "open" ? END : clock);
  const ask = () => { if (!raf && state === "open") raf = requestAnimationFrame(loop); };

  function loop(now) {
    raf = 0;
    if (state !== "open") return;
    let more = false;
    if (glide) {
      const k = Math.min(1, Math.max(0, (now - glide.t0) / 950)), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      runner[axis()] = glide.from + (glide.to - glide.from) * e;
      if (k >= 1) glide = null;
      more = true;
    }
    const at = runner[axis()];
    if (Math.abs(at - off) > 0.05) {
      off = at;
      scroll.setOffset(off);
      mark();
      more = true;
    }
    try { paint(); } catch (error) { destroy(); onError(error); return; }
    if (more) raf = requestAnimationFrame(loop);
  }

  const target = () => Math.round((glide ? glide.to : runner.scrollLeft) / box.width);

  function mark() {
    const at = box.vertical ? 0 : Math.round(off / box.width);
    marks.forEach((b, i) => (i === at ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    previous.setAttribute("aria-disabled", String(at === 0));
    next.setAttribute("aria-disabled", String(at === pages.length - 1));
  }

  function go(index) {
    if (state !== "open" || box.vertical) return;
    const to = Math.max(0, Math.min(pages.length - 1, index)) * box.width, from = runner.scrollLeft;
    if (Math.abs(to - from) < 1) { glide = null; return; }
    if (glide && glide.to === to) return; // A held key must not restart the turn.
    if (still.matches) runner.scrollLeft = to;
    else glide = { from, to, t0: performance.now() };
    ask();
  }

  // ── input ──
  // One wheel gesture turns one page, whether it comes as notches or a trackpad glide.
  let wheelAt = 0, wheelSum = 0, wheelDone = false;
  stage.addEventListener("wheel", (e) => {
    if (state !== "open" || e.ctrlKey) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1;
    if (box.vertical) {
      if (!runner.contains(e.target)) runner.scrollTop += e.deltaY * unit;
      return;
    }
    e.preventDefault();
    if (e.timeStamp - wheelAt > 90) { wheelSum = 0; wheelDone = false; }
    wheelAt = e.timeStamp;
    if (glide) wheelDone = true;
    if (wheelDone) return;
    wheelSum += (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;
    if (Math.abs(wheelSum) < 24) return;
    wheelDone = true;
    go(target() + Math.sign(wheelSum));
  }, { passive: false });

  let restTimer = 0, touching = false, swipePage = 0, swipeLeft = 0;
  function rest() {
    clearTimeout(restTimer);
    if (state !== "open" || box.vertical || glide || touching) return;
    restTimer = setTimeout(() => {
      if (state === "open" && !box.vertical && !glide && !touching) go(Math.round(runner.scrollLeft / box.width));
    }, "onscrollend" in window ? 60 : 180);
  }
  runner.addEventListener("scroll", () => {
    ask();
    if (!("onscrollend" in window)) rest();
  }, { passive: true });
  runner.addEventListener("scrollend", rest);
  runner.addEventListener("touchstart", () => {
    if (state !== "open") return;
    if (!touching) { swipePage = box.vertical ? 0 : target(); swipeLeft = runner.scrollLeft; }
    touching = true;
    glide = null;
  }, { passive: true });
  // A swipe turns exactly one page, however short its momentum is.
  for (const type of ["touchend", "touchcancel"])
    runner.addEventListener(type, (e) => {
      touching = e.touches.length > 0;
      if (touching || state !== "open" || box.vertical) return;
      const moved = runner.scrollLeft - swipeLeft;
      go(swipePage + (Math.abs(moved) > 40 ? Math.sign(moved) : 0));
    }, { passive: true });

  track.addEventListener("focusin", (e) => {
    if (state !== "open") return;
    if (!box.vertical) return go(pages.findIndex((page) => page.contains(e.target)));
    // Only for the keyboard: moving the sheet under a pressed mouse button would lose the click.
    if (!e.target.matches(":focus-visible")) return;
    const r = e.target.getBoundingClientRect(), v = view.getBoundingClientRect();
    if (r.top < v.top + 70 || r.bottom > v.bottom - 70) {
      // Measured from the painted offset, since the browser may already have scrolled.
      runner.scrollTop = off + (r.top + r.bottom) / 2 - (v.top + v.bottom) / 2;
      ask();
    }
  });

  function onKey(e) {
    if (state !== "open") return;
    if (e.key === "Tab") runner.classList.remove("is-quiet");
    if (box.vertical || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      return go(e.key === "Home" ? 0 : pages.length - 1);
    }
    const step = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": e.shiftKey ? -1 : 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!step || (e.key === " " && e.target.closest && e.target.closest("button,a"))) return;
    e.preventDefault();
    go(target() + step);
  }
  document.addEventListener("keydown", onKey);

  // A candle follows the pointer.
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    scroll.setLight((e.clientX / stage.clientWidth) * 2 - 1, 1 - (e.clientY / stage.clientHeight) * 2);
    ask();
  });

  const watcher = new ResizeObserver(() => {
    if (state === "idle" || dead) return;
    try { fit(); } catch (error) { destroy(); onError(error); }
  });

  // ── life cycle ──
  // A full-size drawing buffer is large, so hold it only around an opening.
  function release() {
    clearTimeout(spare);
    if (scroll && state === "idle") scroll.release();
  }

  function open() {
    clearTimeout(spare);
    clearTimeout(restTimer);
    clock = last = slow = off = pace = paceBefore = 0;
    steady = false;
    glide = null;
    runner.scrollTo(0, 0);
    state = "play";
    stage.inert = false;
    view.inert = true; // Links cannot be reached before they can be seen.
    stage.classList.remove("is-lit", "live", "rest");
    stage.classList.add("is-open");
    scroll.setQuality(1);
    fit();
  }

  function draw(t, now) {
    clock = Math.min(END, t);
    if (t > 0) stage.classList.add("is-lit"); // Fade in only once frames arrive evenly.
    // Drop resolution, never frames. Full resolution returns once the sheet is still.
    const dt = last ? now - last : 0;
    last = now;
    pace = pace ? pace * 0.7 + dt * 0.3 : dt;
    slow = dt > 24 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 5 && !steady) {
      if (paceBefore && pace > paceBefore * 0.85) {
        // The last drop bought nothing, so the display itself runs slowly.
        steady = true;
        scroll.setQuality(1);
      } else if (scroll.quality > 0.55) {
        paceBefore = pace;
        scroll.setQuality(scroll.quality * 0.75);
      }
      slow = -8;
    }
    if (clock >= 1.15) stage.classList.add("live");
    paint();
  }

  function settle() {
    clock = END;
    state = "open";
    scroll.setQuality(1);
    stage.classList.add("is-lit", "live", "rest");
    view.inert = false;
    runner.tabIndex = 0;
    runner.classList.add("is-quiet"); // No focus ring until Tab is used.
    paint();
    mark();
    runner.focus({ preventScroll: true });
    horn.ready();
  }

  function close() {
    horn.stop();
    cancelAnimationFrame(raf);
    clearTimeout(restTimer);
    raf = 0;
    glide = null;
    touching = false;
    state = "idle";
    stage.classList.remove("is-open", "is-lit", "live", "rest");
    stage.inert = true;
    runner.tabIndex = -1;
    if (!dead) release();
  }

  try {
    canvas.addEventListener("webglcontextlost", lost);
    scroll = createScroll({ canvas, onFrame });
    const faces = Promise.allSettled(FACES.map(([font, text]) => document.fonts.load(font, text)));
    await Promise.race([faces, new Promise((done) => setTimeout(done, 3000))]);
    // A face that arrives later changes the line breaks.
    faces.then(() => { if (state === "open" && !dead) fit(); });
    fit();
    await scroll.warm();
    if (dead) throw new Error("WebGL context lost");
    if (state === "idle") spare = setTimeout(release, 20000);
  } catch (error) {
    destroy();
    throw error;
  }
  watcher.observe(stage);

  return { end: END, open, draw, settle, close, destroy, get dead() { return dead; } };
}
