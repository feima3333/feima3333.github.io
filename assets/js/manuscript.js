// The manuscript: the homepage set again on vellum, with pencil and script.
// Its text is read from the homepage, so an edit to index.html also changes it.
// A roll travels down the screen and leaves the new page behind; closing rolls it up again.
import { coffee } from "./coffee.js?v=109";
import { bring, PHONE, retryScripts, soon, still as pictured } from "../ledge/files.js?v=109";

const ART = "assets/img/manuscript/";
const DROP = 520, HOLD = 330, FALL = 1500, RISE = 950; // Milliseconds.

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = (x) => x * x * (3 - 2 * x);

// ── The page ──
function write(home) {
  const html = (selector, from = home) => $(selector, from)?.innerHTML.trim() || "";
  const links = (selector, from = home) => $$(selector + " a", from).map((a) => a.outerHTML).join("");
  const mark = $("[data-skin-toggle] .skin-seal__mark").outerHTML;

  const paper = (item) => `
    <article class="ms-paper">
      <div>
        <p class="ms-meta">${html(".paper__meta", item)}</p>
        <h3 class="ms-title">${html(".paper__title", item)}</h3>
        <p class="ms-authors">${html(".paper__authors", item)}</p>
        <p>${html(".paper__summary", item)}</p>
        <p class="ms-links">${links(".paper__links", item)}</p>
      </div>
    </article>`;
  const column = (section) => `
    <div>
      <h2 class="ms-label">${html(".duo__title", section)}</h2>
      <ul>${$$("li", section).map((li) => `<li>${li.innerHTML}</li>`).join("")}</ul>
    </div>`;

  const paperLink = $(".paper__links a", home);
  const shelf = (alt) => `<picture><source media="(max-width: 640px)" srcset="assets/bookshelf/shelf-narrow.webp?v=109"><img src="assets/bookshelf/shelf.webp?v=109" loading="lazy" draggable="false" alt="${alt}"></picture>`;
  const sheet = document.createElement("div");
  sheet.id = "manuscript";
  sheet.tabIndex = -1;
  sheet.setAttribute("role", "region");
  sheet.setAttribute("aria-label", "Manuscript view");
  sheet.hidden = true;
  sheet.innerHTML = `<div class="ms-page">
    <nav class="ms-nav ms-wrap" aria-label="Primary">
      <a class="ms-brand" href="#manuscript">${html(".nav__brand", document)}</a>
      <div>
        <a href="#manuscript">About</a>
        <a href="#ms-publications">Publications</a>
        ${$$(".profile__contact a", home).filter((a) => a.textContent === "CV").map((a) => a.outerHTML).join("")}
        <button type="button" data-roll-up>Roll up</button>
      </div>
    </nav>
    <div class="ms-garland" role="img" aria-label="Roman marble relief of garlands"></div>
    <div class="ms-wrap">
      <section class="ms-hero">
        <header>
          <img class="ms-face" src="${ART}portrait-inked.webp" width="760" height="866" alt="Drawing of Yimiao Yu">
          <h1 class="ms-sign"><span class="sr-only">${html(".profile__plain")}</span>${$(".mark--script", home).outerHTML}</h1>
          <p class="ms-place">${html(".profile__affiliation")}</p>
          <p class="ms-links">${links(".profile__contact")}</p>
        </header>
        <div>
          <p class="ms-label">${html(".profile__eyebrow")}</p>
          <h2 class="ms-question">${html(".profile__question")}</h2>
          <p class="ms-lead">${html(".profile__bio > .prose")}</p>
        </div>
      </section>
      <div class="ms-ledge">
        <i class="ms-ledge__front"></i>
        <img class="ms-ledge__crate" src="assets/ledge/still-crate.webp?v=109" loading="${PHONE.matches ? "lazy" : "eager"}" draggable="false" alt="">
        <img class="ms-ledge__pen" src="${pictured("pen")}" draggable="false" alt="">
        <img class="ms-ledge__gramophone" src="${pictured("gramophone")}" draggable="false" alt="">
        <div class="ms-music"><i class="ms-ledge__disc"></i></div>
      </div>
      <section id="ms-publications" tabindex="-1">
        <h2 class="ms-head">Publications</h2>
        <div class="ms-shelf bookshelf">
          <a class="bookshelf__still" href="${paperLink.href}" target="_blank" rel="noopener">
            ${shelf("A book on a shelf. Read the paper")}${shelf("")}
            <span class="bookshelf__note" hidden>Read the paper on arXiv</span>
          </a>
        </div>
        ${$$(".paper", home).map(paper).join("")}
      </section>
      <section class="ms-about">
        <div><h2 class="ms-label">${html(".background__bio .duo__title")}</h2><p>${html(".background__bio p")}</p></div>
        ${$$(".duo > section", home).map(column).join("")}
      </section>
      <footer class="ms-foot">
        <div class="footer__pair">
          <button type="button" class="skin-seal" data-roll-up aria-label="Roll up the manuscript">${mark}<span class="skin-seal__label">Roll up</span></button>
        </div>
        <p class="ms-motto">${html(".footer__motto", document)}</p>
        <div class="ms-end">
          <span>${html(".footer__name", document)}</span>
          <span>${html(".footer__copy", document)}</span>
          <span>${links(".footer__links", document)}</span>
        </div>
      </footer>
    </div>
  </div>`;
  // The papers are on this page already, so their titles lead to the paper itself.
  for (const item of $$(".ms-paper", sheet)) {
    const title = $(".ms-title a", item), first = $(".ms-links a", item);
    if (title && first) title.href = first.href;
  }
  return sheet;
}

function download(job, load, address) {
  if (window.yyRetry) return window.yyRetry(job, load, address);
  // A direct link can open again before the deferred gramophone. Keep the same job for it to take over.
  if (job.work) return job.work;
  if (address && job.missed) {
    const url = new URL(address, document.baseURI);
    url.searchParams.set("again", job.missed);
    address = url.href;
  }
  const work = (job.work = load(address).catch((error) => {
    if (job.work === work) {
      job.work = null;
      job.missed = (job.missed || 0) + 1;
    }
    throw error;
  }));
  return work;
}

// The draggable figure is written once, on the publications page, where its style and script are named too.
async function findFigure(sheet, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("No publications page");
  const from = new DOMParser().parseFromString(await response.text(), "text/html");
  const figure = $("[data-transfer-figure]", from);
  const title = figure?.closest(".paper")?.querySelector(".paper__title a")?.textContent;
  const paper = $$(".ms-paper", sheet).find((item) => $(".ms-title a", item)?.textContent === title);
  const style = $('link[href*="transfer-figure"]', from)?.getAttribute("href");
  const script = $('script[src*="transfer-figure"]', from)?.getAttribute("src");
  const parts = ["[data-say]", "[data-plot]", ".tf__range", ".tf__drag", "#tf-shape", "[role=status]"];
  if (!title || !paper || !style || !script || parts.some((part) => !$(part, figure))) throw new Error("No figure for this paper");
  return { figure, paper, style, script };
}

async function borrowFigure(sheet, source, colours, drawing) {
  const { figure, paper, style, script } = await download(source, (url) => findFigure(sheet, url), "publications.html");
  if (!$(`link[href="${style}"]`)) {
    await download(colours, (url) => new Promise((resolve, reject) => {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: url });
      // Page turns can use this copy even if it had to come from a fresh address.
      if (url !== style) link.dataset.originalHref = new URL(style, document.baseURI).href;
      link.onload = resolve;
      link.onerror = (error) => { link.remove(); reject(error); };
      document.head.append(link);
    }), style);
  }
  const { mount } = await download(drawing, async (url) => {
    const module = await import(url);
    if (typeof module.mount !== "function") throw new Error("No figure script");
    return module;
  }, new URL(script, document.baseURI).href);
  return () => {
    // A form of its own keeps its choices apart from those on the publications page.
    const form = document.createElement("form");
    form.className = "ms-figure";
    form.addEventListener("submit", (event) => event.preventDefault());
    form.append(document.adoptNode(figure));
    paper.append(form);
    try {
      mount(figure);
    } catch (error) {
      form.remove();
      console.info("The manuscript has no figure here.", error);
    }
  };
}

// ── The roll ──
// One image, drawn a line at a time around a cylinder.
function createRoll(backside) {
  const box = document.createElement("div");
  box.id = "archive-roll";
  box.hidden = true;
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<canvas></canvas><span class="wax"><i></i><i></i><i></i><i></i></span>';
  const canvas = $("canvas", box), wax = $(".wax", box), pieces = $$("i", wax);
  const c = canvas.getContext("2d");
  if (!c) throw new Error("There is no canvas for the roll.");
  const LENGTH = 900; // The texture repeats after this many pixels of vellum.
  let radius = 0, width = 0, height = 0, dots = 1, scale = 1, skin = null;

  function measure() {
    width = innerWidth;
    // A whole number of the screen's pixels to each of the roll's, so that its edges stay sharp.
    dots = devicePixelRatio || 1;
    scale = dots > 2 ? dots / 2 : dots;
    radius = width <= 640 ? 46 : 66;
    height = radius * 2 + 70;
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    skin = document.createElement("canvas");
    skin.width = width;
    skin.height = LENGTH;
    const across = Math.max(1600, width);
    if (backside.naturalWidth) skin.getContext("2d")?.drawImage(backside, (width - across) / 2, 0, across, LENGTH);
  }

  // Its radius. Both edges stand on whole pixels. Between two, each layer below would show through a little as a pale line.
  function size(left) {
    return Math.round(radius * 2 * (0.62 + 0.38 * left) * scale) / scale / 2;
  }
  // The shadow, which starts lower, mostly has a soft edge between two pixels, and that is a kind of drawing of its
  // own. This is a roll that has one, nearly full.
  function soft() {
    let left = 0.99;
    while ((size(left) * 1.5 * scale) % 1 === 0) left -= 0.01;
    return left;
  }

  // y: the line where the sheet leaves the roll. left: how much is still on it, 0 to 1.
  function draw(y, left) {
    const r = size(left);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, width, height);
    const shadow = c.createLinearGradient(0, r * 1.5, 0, r * 2 + 62);
    shadow.addColorStop(0, "#20120655");
    shadow.addColorStop(0.4, "#20120630");
    shadow.addColorStop(1, "#20120600");
    c.fillStyle = shadow;
    c.fillRect(0, r * 1.5, width, height - r * 1.5);
    c.fillStyle = "#c9b48c";
    c.fillRect(0, 0, width, r * 2);
    for (let i = 0; i < r * 2; i += 1.5) {
      const a = Math.asin(clamp(1 - i / r, -1, 1)), b = Math.asin(clamp(1 - (i + 1.5) / r, -1, 1));
      const from = (((y + a * r) % LENGTH) + LENGTH) % LENGTH;
      const tall = Math.max(0.5, Math.min((a - b) * r, 14, LENGTH - from));
      c.drawImage(skin, 0, from, width, tall, 0, i, width, Math.min(2, r * 2 - i));
    }
    const light = c.createLinearGradient(0, 0, 0, r * 2);
    for (const [at, colour] of [[0, "#2a160880"], [0.07, "#2a160838"], [0.24, "#fff6e030"], [0.4, "#fff6e00c"], [0.6, "#2a160826"], [0.85, "#2a160878"], [1, "#1a0c04c0"]])
      light.addColorStop(at, colour);
    c.fillStyle = light;
    c.fillRect(0, 0, width, r * 2);
    box.style.transform = `translateY(${Math.round((y - radius * 0.12) * dots) / dots}px)`;
    return r;
  }

  // crack: 0 whole, 1 fallen away.
  function seal(r, crack) {
    const fall = crack * crack;
    wax.style.top = r + "px";
    wax.style.opacity = 1 - ramp(crack, 0.55, 1);
    // Each half and its shadow go together.
    pieces[0].style.transform = pieces[2].style.transform = `translate(${-70 * crack}px,${150 * fall}px) rotate(${-50 * crack}deg)`;
    pieces[1].style.transform = pieces[3].style.transform = `translate(${64 * crack}px,${170 * fall}px) rotate(${62 * crack}deg)`;
  }

  return { box, measure, draw, soft, seal, get radius() { return radius; } };
}

// Counts the frames in a row in which the screen keeps up. A slow screen has long frames too, but all alike.
function pace() {
  let last = 0, before = 0, even = 0;
  return (now) => {
    const gap = now - last;
    even = last && (gap < 55 || Math.abs(gap - before) < before / 4) ? even + 1 : 0;
    last = now;
    before = gap;
    return even;
  };
}

// Runs step(ms) every frame. The function it returns jumps to the end, and its cancel() stops where it is.
// It starts once the first drawing is over and the screen keeps up again, which begin() is told. When all of it
// is new to the browser (fresh), it waits a little longer, and once more with the first picture in place. moves() is
// told when it really sets off. While held() is true it does not begin, but for a quarter of a second at the most: the seal has to answer.
// A long frame holds the movement up instead of skipping a part of it.
function play(length, step, done, begin, moves = () => {}, fresh = false, held = () => false) {
  let at = -1, frame = 0, ended = false, since = 0, last = 0, before = 0, even = pace();
  function end() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    done();
  }
  function steady(now, frames) {
    since ||= now;
    return (even(now) >= frames && !(held() && now - since < 250)) || now - since > (fresh ? 2500 : 700);
  }
  function tick(now) {
    // On a screen that is slow all the time it follows the clock, or the roll would take twice as long. Longer frames
    // than these are not its pace but something being made.
    const gap = now - last, passed = Math.min(gap, before > 50 && gap <= before * 1.25 ? 120 : 50);
    before = gap;
    if (at < 0) {
      if (steady(now, fresh ? 6 : 3)) {
        begin();
        at = 0;
        even = pace();
        if (!fresh) {
          moves();
          step(0);
        }
      }
    } else if (fresh) {
      if (steady(now, 4)) {
        fresh = false;
        moves();
        step(0);
      }
    } else {
      at += passed;
      if (at >= length) return end();
      step(at);
    }
    last = now;
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  end.cancel = () => {
    ended = true;
    cancelAnimationFrame(frame);
  };
  return end;
}

export function createManuscript(rollUpAsked) {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const sheet = write($(".page"));
  const page = $(".ms-page", sheet);
  const images = ["vellum", "back", "garland-warm", "wax"].map((name) => Object.assign(new Image(), { src: `${ART}${name}.webp` }));
  const roll = createRoll(images[1]); // Without a canvas nothing has been put in the page yet.
  // The steam waits while a book is off the shelf.
  const reading = () => !!document.querySelector(".bookshelf--layer.is-away");
  const TOUCH = matchMedia("(hover: none)").matches, mug = coffee(reading);
  let opening = null; // This time that the manuscript lies open.
  const table = $(".ms-ledge", sheet), corner = $(".ms-music", sheet);
  corner.before(mug.cup);
  images.push($(".ms-face", sheet), ...$$("img:not([loading=lazy])", table));
  const source = {}, colours = {}, drawing = {};
  let figure = null, fitted = false, wantsFigure = true;
  function fitFigure() {
    figure ||= borrowFigure(sheet, source, colours, drawing).catch((error) => {
      figure = null;
      console.info("The manuscript has no figure here.", error);
    });
    return figure.then((fit) => {
      if (!fit || fitted || !wantsFigure || !$(".page .hero--profile")) return;
      fit();
      fitted = true;
    });
  }
  const prepared = fitFigure();
  const dim = document.createElement("div"); // The homepage darkens a little under the roll.
  dim.className = "ms-dim";
  $(".page").after(dim, sheet, roll.box);

  // The bookshelf is heavy, so it loads once the manuscript lies open. It draws over the page
  // and has to go before the roll moves. Until then, or if it takes too long, its picture stands there.
  const place = $(".ms-shelf", sheet);
  let shelf = null, faded = false, isOpen = false, quiet = 0, asked = 0;
  // It is made a piece at a time, in idle moments, and never between the click and the moment
  // the page has come to rest. Someone who has asked for the book is not kept waiting.
  const rest = async () => {
    do await new Promise((go) => { if (asked) setTimeout(go); else if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 300 }); else requestAnimationFrame(() => setTimeout(go)); }); // Right after a frame, the whole of the next one is left.
    while (performance.now() < quiet || $("body.archive-entering, [data-skin-toggle][aria-busy]") || (!asked && brushing()));
  };
  let renewed = null; // When new ones were begun after the first.
  let missedShelf = null; // Only a new opening retries a missed download.
  const shelfScript = {}, shelfAddress = new URL("../bookshelf/bookshelf.js?v=109", import.meta.url).href;
  function loadShelf(again = false) {
    if (again && missedShelf && missedShelf === shelf) shelf = missedShelf = null;
    if (shelf) return shelf;
    if (!TOUCH) retryScripts();
    const began = performance.now();
    const mine = (shelf = (TOUCH ? ledgeFirst() : rest())
      .then(() => download(shelfScript, async (url) => {
        const module = await import(url);
        if (typeof module.createBookshelf !== "function") throw new Error("No bookshelf script");
        return module;
      }, shelfAddress))
      .then(async (module) => {
        await rest(); // It may have been clicked open by now. A new canvas waits for all that the graphics card still has to do.
        renewed = renewed ? [...renewed, began] : [];
        return module.createBookshelf(place, { rest, faded: () => faded, asked: () => !!asked, again: () => { if (shelf === mine) renew(); } });
      }, (error) => {
        if (shelf === mine) missedShelf = mine;
        throw error;
      })
      .catch((error) => {
        console.info("The bookshelf stays a picture.", error);
        return null;
      }));
    return shelf;
  }

  // The drawing takes the picture's place as soon as it is ready. A click on the picture in the meantime is kept: the
  // book comes forward, and is taken down when it can be, if the shelf is still in view. After a long wait there is a
  // plain link as well, and where there can be no drawing the picture is one.
  const picture = $(".bookshelf__still", place), note = $(".bookshelf__note", place);
  const WAIT = 8000;
  let stays = false, patience = 0;
  function ask(on) {
    asked = on ? performance.now() : 0;
    clearTimeout(patience);
    if (on) patience = setTimeout(() => { note.hidden = false; }, WAIT);
    picture.classList.toggle("is-asked", on);
  }
  function giveUp() {
    const soon = performance.now() - asked < 900; // Later than that a browser may block the new tab.
    stays = true;
    if (!asked) return;
    ask(false);
    if (soon) open(picture.href, "_blank", "noopener");
    else note.hidden = false;
  }
  function draw(again = false) {
    const opened = opening, asking = loadShelf(again);
    return asking.then((books) => {
      if (asking !== shelf || opened !== opening || !isOpen || place.classList.contains("is-drawn")) return;
      const { top, bottom } = place.getBoundingClientRect(), seen = bottom > 0 && top < innerHeight;
      if (!books?.show(!!asked && seen)) return giveUp();
      ask(false);
      note.hidden = true;
    });
  }
  // The graphics card dropped the shelf and is back. Three new ones in a minute are enough; after that the picture stays
  // until the manuscript is opened another time.
  let owed = false;
  function renew() {
    const now = performance.now();
    renewed = renewed.filter((time) => now - time < 60000);
    owed = renewed.length >= 3;
    if (owed) return;
    shelf = null;
    stays = false;
    note.hidden = true;
    if (isOpen) draw();
  }
  picture.addEventListener("click", (event) => {
    if (stays || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!note.hidden) { ask(false); return; } // Waited long enough: the link is a link.
    event.preventDefault();
    if (asked) return;
    quiet = 0;
    ask(true);
    if (isOpen) draw();
  });

  sheet.addEventListener("click", (event) => {
    if (event.target.closest("[data-roll-up]")) rollUpAsked();
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    const target = $(link.hash);
    const top = target === sheet ? 0 : target.getBoundingClientRect().top + scrollY - 20;
    if (target.id === "ms-publications" && !event.detail) target.focus({ preventScroll: true });
    scrollTo({ top, behavior: calm.matches ? "instant" : "smooth" });
  });

  // The ledge with the cup and the gramophone is 3D too (assets/ledge/), and is made the same way, but only while the
  // reader leaves the page alone and is not waiting for the book. Until then the shelf has the time to itself.
  // A finger moves the page whatever goes on here, and is at the ledge in two flicks: there it is made on the way.
  // Some have a pointer as well as a finger: the last one counts. On the homepage nobody waits for it, so there it is
  // made only while the page is left alone.
  let ledge = null, standing = null, failed = null, brought = false, unrolled = false, early = false, stirred = 0, finger = TOUCH;
  // Only the first opening, and only if the roll can hide the whole change.
  let firstLedge = !calm.matches && !document.hidden, behind = false;
  const pencil = () => firstLedge && !calm.matches && !document.hidden;
  // On a touch screen the shelf's first drawings hold up the wash. Give them turns,
  // unless somebody has asked for a book.
  const brushing = () => TOUCH && standing?.wash?.moving && !reading();
  const heat = () => {
    if (!isOpen) return;
    opening.hot = true;
    if (opening.due) mug.steam(true); // On a touch screen that is once both drawings stand: see show().
  };
  for (const type of ["scroll", "wheel", "touchmove", "pointerdown", "keydown"]) addEventListener(type, (event) => {
    stirred = performance.now();
    if (type !== "scroll") finger = type === "touchmove" || event.pointerType === "touch";
  }, { passive: true, capture: true });
  const lull = async () => {
    // Under a finger it goes on behind the roll, but not while the first picture of the opening is made.
    const rolls = () => finger && $("body.archive-entering");
    do await ((finger || behind) && !isOpen ? new Promise((go) => requestAnimationFrame(() => setTimeout(go))) : rest());
    // Starting a second graphics context can stall a book in flight on a slow card.
    while ((asked && performance.now() - asked < WAIT) || $("[data-skin-toggle][aria-busy], .bookshelf--layer.is-compact.is-away:not(.is-ready)") || (!(finger && (isOpen || rolls())) && performance.now() - stirred < 500));
  };
  // On the way down the ledge comes first. Someone who asks for the book does not wait for it, and nobody does for long:
  // its files may hang.
  const ledgeFirst = async () => {
    const since = performance.now();
    let done = false;
    loadLedge().then(() => { done = true; });
    do await rest(); while (!done && !asked && performance.now() - since < 6000);
  };
  // On a slow line the stone and the shelf would otherwise wait behind the models. Not on a tablet, where the ledge
  // is in the first view, and has to stand there in 3D.
  let stone;
  function pictures() {
    if (stone || (TOUCH && !PHONE.matches)) return;
    const src = getComputedStyle($(".ms-ledge__front", table), "::before").backgroundImage.match(/^url\("(.+)"\)$/);
    if (src) stone = Object.assign(new Image(), { fetchPriority: "high", src: src[1] });
    for (const image of $$("img", picture)) {
      image.fetchPriority = "high";
      image.loading = "eager";
    }
  }
  async function sendForLedge() {
    if (!PHONE.matches) return bring();
    pictures();
    // If even the first pictures ran out of time, give the shelf the time of the roll.
    if (images.some((image) => !image.complete)) {
      await Promise.race([$("img", picture).decode().catch(() => {}), new Promise((go) => setTimeout(go, 3000))]);
    } else await Promise.resolve();
    bring();
  }
  // With a mouse nothing is made ahead, but the files are there when the seal is pressed. Or the 3D would come after the
  // roll has passed, and then it is not seen as a drawing first.
  let stocked = false;
  const waitForPress = () => calm.matches || navigator.connection?.saveData;
  function stock(priority) {
    if (stocked || ledge || TOUCH || waitForPress()) return;
    stocked = true;
    bring(priority);
  }
  function loadLedge() {
    if (ledge) return ledge;
    if (stocked) retryScripts();
    const sent = TOUCH && (brought || sendForLedge());
    brought = false;
    const mine = (ledge = Promise.resolve(sent).then(lull)
      .then(() => import("../ledge/ledge.js?v=109"))
      .then((module) => module.createLedge(table, { cup: mug.cup, music: corner, disc: $(".ms-ledge__disc", table), button: gramophone, rest: lull, busy: reading, again: () => relay(mine), keep: () => early, pencil, heat, download }))
      .then((made) => (standing = made))
      .catch((error) => {
        console.info("The ledge stays a picture.", error);
        firstLedge = false;
        failed = mine;
        return null;
      }));
    return ledge;
  }
  // The line may have been down for a moment. So the next opening tries again, once.
  function afresh() {
    if (failed && failed === ledge) ledge = null;
    failed = null;
  }
  // The attempt of the homepage may still be on its way, and fail after the press: then this opening has its own.
  function pressed() {
    afresh();
    const mine = ledge;
    mine?.then((made) => {
      if (made || ledge !== mine || !(isOpen || unrolled)) return;
      afresh();
      loadLedge().then((made) => isOpen && made?.show());
    });
  }
  // The graphics card dropped it and has room again. Three times in a minute is enough: then the pictures stay until the
  // manuscript is opened another time.
  let relaid = [];
  function relay(last) {
    if (ledge && ledge !== last) return; // The seal was pressed meanwhile, and another is there or on its way.
    firstLedge = false;
    const now = performance.now();
    relaid = relaid.filter((time) => now - time < 60000);
    ledge = standing = null;
    if (relaid.push(now) > 3) return;
    if (isOpen) loadLedge().then((made) => isOpen && made?.show());
    else if (early) loadLedge();
  }

  // There is one gramophone to press. It moves with the reader, so the music never breaks. Its line drawing is seen on
  // the homepage only; here it lies unseen over the one on the ledge, which shows what it does.
  const gramophone = $("[data-gramophone]");
  function carry(home) {
    if (!gramophone) return;
    const pair = $(".page .footer__pair");
    if (gramophone.parentNode === (home ? pair : corner)) return;
    gramophone.dispatchEvent(new Event("carry")); // Its list closes.
    (home ? pair : corner).prepend(gramophone);
    window.dispatchEvent(new Event("resize")); // It takes its place there.
  }
  carry(true);
  // The box of records is a picture until its drawing is there, and stays one where there can be none. Then it opens the
  // list of the gramophone, and shuts it.
  const crate = $(".ms-ledge__crate", table);
  crate.addEventListener("pointerdown", (event) => event.stopPropagation()); // A press elsewhere shuts the list by itself.
  crate.addEventListener("click", () => gramophone?.records?.open());
  // Music that plays goes on while the picture of the ledge stands there, before the 3D: the needle is on the record in
  // it, and its horn sounds (gramophone-sound.js). The numbers are the view of the picture, in centimetres to --u from
  // the lower left corner of the button, fitted to the 3D around the horn.
  if (gramophone) {
    const sight = gramophone.sight, still = $(".ms-ledge__gramophone", table);
    gramophone.sight = () => {
      if (!corner.contains(gramophone)) return sight?.();
      const u = corner.clientWidth / 1.85, high = corner.clientHeight;
      const see = ([x, y, z]) => [(0.0251 * x + 0.0001 * y + 0.0128 * z + 0.791) * u, high - (0.0033 * x + 0.0272 * y - 0.0067 * z + 0.244) * u];
      return reading() ? null : see;
    };
    // The lines above the ledge. The sound keeps clear of them.
    gramophone.words = () => !corner.contains(gramophone) ? [] : $$(".ms-question, .ms-lead", sheet).flatMap((text) => {
      const lines = document.createRange();
      lines.selectNodeContents(text);
      return [...lines.getClientRects()];
    });
    const attend = () => {
      const src = pictured(`gramophone${/loading|playing/.test(gramophone.dataset.state) ? "-on" : ""}`);
      if (still.getAttribute("src") !== src) still.src = src;
    };
    new MutationObserver(attend).observe(gramophone, { attributes: true, attributeFilter: ["data-state"] });
    attend();
  }

  // The manuscript has one colouring. The saved theme comes back with the homepage.
  function light(only) {
    if (!only && window.yyTheme && window.yyTheme.current() === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
  }
  addEventListener("pageshow", (event) => {
    if (event.persisted && isOpen) light(true);
  });

  // While the roll moves, the sheet is a fixed layer over the homepage, cut off at the roll: a window
  // that slides down while the page in it slides up, so nothing is painted again on the way.
  let from = 0;
  function lift(y) {
    from = Math.round(y);
    sheet.hidden = false;
    sheet.classList.add("is-moving");
    reveal(innerHeight);
    roll.measure();
    roll.box.hidden = false;
  }
  let revealed = 0;
  // Roll up can turn the roll around before it reaches the foot of the page.
  let edge = 0, wound = 0, shade = 1;
  function reveal(line) {
    revealed = line;
    const rest = Math.round(clamp(innerHeight - line, 0, innerHeight));
    sheet.style.transform = `translateY(${-rest}px)`;
    page.style.transform = `translateY(${rest - from}px)`;
  }
  // Almost clear and out of reach, everything is drawn once before it is needed: while the pointer
  // is on the seal, or else after the click.
  let sketched = "", wanted = false, bare = () => {}, fresh = true;
  function faint(on) {
    sheet.style.opacity = roll.box.style.opacity = on ? 0.01 : "";
    sheet.style.pointerEvents = on ? "none" : "";
    sheet.inert = on;
    if (!on) sketched = "";
  }
  function sketch() {
    const size = `${innerWidth} ${innerHeight}`;
    if (sketched === size) return;
    lift(0);
    roll.seal(roll.draw(0, 1), 0);
    faint(true);
    sketched = size;
  }
  // A slow or missing image does not hold up the text for long.
  function ready(entering = false) {
    const all = Promise.allSettled([entering && !figure ? fitFigure() : prepared, ...images.map((image) => image.decode())]);
    return Promise.race([all, new Promise((resolve) => setTimeout(resolve, 4000))]);
  }
  // The first picture of the opening: the clear foot of the roll's shadow and one pixel of the sheet, in the corner, are
  // all there is on the screen, but they are drawn the way the rest will be.
  function peep(corner = true) {
    const pixel = 1 / (devicePixelRatio || 1);
    roll.draw(-roll.radius * 1.88 - 67, roll.soft());
    reveal(0);
    if (corner) {
      sheet.style.transform = `translate(${pixel - sheet.clientWidth}px, ${pixel - sheet.clientHeight}px)`;
      page.style.transform = `translateY(${sheet.clientHeight - pixel}px)`; // Its first row.
    }
    sheet.style.opacity = roll.box.style.opacity = "";
  }
  function lower() {
    faint(false);
    sheet.classList.remove("is-moving");
    sheet.style.transform = page.style.transform = dim.style.opacity = "";
    roll.box.hidden = true;
  }
  function pass(y, left, dark) {
    const r = roll.draw(y, left);
    reveal(y + r * 0.6);
    dim.style.opacity = 0.28 * dark;
    return r;
  }

  return {
    sheet,
    ready,
    // A browser that has never drawn the manuscript needs time for each new kind of drawing in it. That is
    // done unseen on the homepage, a piece at a time, and only while the reader leaves everything alone.
    async rehearse() {
      const stirs = ["pointermove", "pointerdown", "wheel", "scroll", "keydown", "resize"];
      let last = performance.now(), quietFor = 2500, begun = false, over = false;
      const stir = () => { last = performance.now(); };
      for (const type of stirs) addEventListener(type, stir, { passive: true, capture: true });
      // What is out of sight on this screen may not be on a larger one, and music can play for long: then it is put away.
      const drop = () => { if (begun && !wanted && !isOpen && !document.body.className) this.away(); };
      addEventListener("resize", drop);
      // Drawn, and the screen keeps up again.
      const drawn = () => new Promise((go) => {
        const even = pace();
        let frames = 0;
        requestAnimationFrame(function look(now) {
          if (even(now) < 4 && ++frames < 40) requestAnimationFrame(look);
          else go();
        });
      });
      await ready();
      const wax = $(".wax", roll.box);
      const parts = [...$$(".ms-page, .ms-page > *, .ms-wrap > *, .ms-face, .ms-sign, .ms-shelf, .ms-figure", sheet), wax];
      const show = (value) => { for (const part of parts) part.style.visibility = value; };
      const without = (what) => { sheet.dataset.without = what; };
      // The seal of the homepage, the way it looks under a pointer.
      const twin = $(".page .skin-seal").cloneNode(true);
      twin.className = "skin-seal is-near";
      twin.removeAttribute("data-skin-toggle");
      twin.inert = true;
      twin.style.cssText = "position: fixed; z-index: 70; top: -20px; left: 40%; color: #00000003; pointer-events: none";
      // The fade under an open book.
      const foot = document.createElement("div");
      foot.className = "bookshelf bookshelf--layer is-shown is-primed";
      // The reader is on the seal, or has opened it: everything is there again, and drawn as it is needed.
      bare = () => {
        bare = () => {};
        over = true;
        without("");
        twin.remove();
        foot.remove();
        show("");
      };
      const steps = [
        ["roll", () => {
          begun = true;
          show("hidden");
          without("vellum edges shade");
          lift(0);
          sheet.hidden = true;
          roll.seal(roll.draw(0, 1), 0);
          faint(true);
          sketched = "roll";
        }],
        ["sheet", () => { sheet.hidden = false; sketched = `${innerWidth} ${innerHeight}`; }],
        ["vellum", () => without("edges shade")],
        ["edges", () => without("shade")],
        ...parts.map((part) => [part.className || part.tagName, () => { part.style.visibility = "visible"; }]),
        ["shade", () => without("")],
        ...[[-60, 1, 0], [innerHeight * 0.2, 1, 0.3], [innerHeight * 0.6, 0.6, 0.8]].map(([y, left, crack]) => ["way", () => roll.seal(pass(y, left, 0), crack)]),
        // What is drawn straight on the screen is new again to some browsers. So each thing stands above the upper edge
        // now, with no more than its clear margin below it.
        ["peep roll", () => { roll.seal(0, 0); peep(false); }],
        ["peep sheet", () => peep()],
        ["peep wax", () => { reveal(0); roll.seal(roll.radius * 2 - 20, 0.3); }],
        ["peep wax fading", () => roll.seal(roll.radius * 2 - 114, 0.8)],
        ["peep seal", () => {
          $(".skin-seal__label", twin).style.display = "none";
          document.body.append(twin);
        }],
        ["peep seal turning", () => { $(".skin-seal__mark", twin).style.cssText = "transition: none; will-change: transform; transform: rotate(7deg) scale(1.02)"; }],
        ...[[0.5, "-1.3px"], [1, "0px"]].map(([opacity, x]) => ["peep label", () => {
          $(".skin-seal__mark", twin).style.visibility = "hidden";
          $(".skin-seal__label", twin).style.cssText = `transition: none; opacity: ${opacity}; will-change: opacity, transform; transform: translate(${x}, -50%)`;
        }]),
        ["foot", () => document.body.append(foot)],
      ];
      for (const [name, act] of steps) {
        do await new Promise((go) => setTimeout(go, 80));
        while (!over && (performance.now() - last < quietFor || document.hidden || (!begun && gramophone?.dataset.state === "playing")));
        if (gramophone?.dataset.state === "playing") break;
        if (over || wanted || isOpen || document.body.className) break;
        quietFor = 1200;
        const from = performance.now();
        act();
        await drawn();
        performance.measure(`rehearsed ${name}`, { start: from });
        if (act === steps.at(-1)[1]) {
          fresh = false;
          faded = true;
        }
      }
      for (const type of stirs) removeEventListener(type, stir, { capture: true });
      removeEventListener("resize", drop);
      drop();
      performance.mark("rehearsal over");
    },
    // The seal comes into view under a finger, which gives no other warning. So the ledge is made now, unseen, or its
    // pictures would be there first when the sheet is unrolled: on a tablet they are in the first view of it.
    ahead() {
      if (!TOUCH || calm.matches || early) return;
      early = true;
      // The homepage has its own files first, and then what the seal needs to answer: on a slow line they would wait for these.
      const loaded = document.readyState === "complete" ? null : new Promise((go) => addEventListener("load", go, { once: true }));
      Promise.resolve(loaded).then(async () => {
        const timer = setTimeout(pictures, 2000);
        await ready();
        clearTimeout(timer);
      }).then(() => {
        if (ledge) return;
        brought = sendForLedge();
      }).then(lull).then(loadLedge);
      addEventListener("online", () => {
        if (isOpen || unrolled || !failed || failed !== ledge) return;
        afresh();
        loadLedge();
      });
    },
    // With a mouse: only the files, once the homepage has its own and is left alone.
    async provide() {
      if (document.readyState !== "complete") await new Promise((go) => addEventListener("load", go, { once: true }));
      await ready();
      if (TOUCH || waitForPress()) return;
      if (gramophone) gramophone.retrySleeves = () => retryScripts(true);
      // First what the pointer on the seal has drawn, and the still shelf. Behind the models they would hold up the press,
      // or leave the place of the shelf empty after the roll.
      pictures();
      const first = [soon(), ...[stone, $("img", picture)].map((image) => image?.decode())];
      await Promise.race([Promise.allSettled(first), new Promise((go) => setTimeout(go, 3000))]);
      await rest();
      stock("low");
    },
    // The reader may be about to open it. touching: the pointer is on the seal.
    async near(touching) {
      wanted = touching;
      bare();
      $$("img", picture).forEach((img) => (img.loading = "eager"));
      await ready();
      stock("auto");
      // Once everything has been drawn, the sheet costs more under the pointer than it saves after the click.
      if (wanted && sheet.hidden && fresh && !calm.matches) sketch();
      if (!TOUCH && navigator.connection?.saveData) return; // Keyboard focus would otherwise start both drawings.
      // Under a pointer the bookshelf is only fetched: making it here would hold up the click.
      if (!touching) { loadLedge(); loadShelf(); }
      else if (!shelf && !$('link[rel="modulepreload"][href*="/bookshelf.js"]')) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: new URL("../bookshelf/bookshelf.js?v=109", import.meta.url).href }));
    },
    // The pointer has left again.
    away() {
      wanted = false;
      bare();
      if (!sketched) return;
      lower();
      sheet.hidden = true;
    },
    // begin() is told when the first picture is there, moves() when the roll starts to move.
    unroll(begin, moves, done) {
      unrolled = true;
      pressed();
      wanted = false;
      bare();
      if (TOUCH || !firstLedge) loadLedge();
      loadShelf(true);
      sketch();
      let sets = false; // Until the roll sets off there is nothing to see of the sheet.
      // The bell rises above the box of the ledge on a wide page.
      const unseen = () => rolls && !isOpen && (!sets || revealed < corner.getBoundingClientRect().top - 32);
      let rolls = true, later = firstLedge;
      let held = TOUCH && !later && !!standing?.stands;
      if (held) standing.show(unseen).catch(() => {}).then(() => { held = false; });
      // Made behind the roll, it takes its place before the roll has come past it, or else once the sheet lies open.
      const stand = () => loadLedge().then((made) => {
        if (unseen()) return made?.show(unseen);
      }).catch(() => {});
      if (TOUCH && !later && !held) stand();
      const first = fresh;
      fresh = false;
      const tall = innerHeight, rest = tall * 0.2, above = roll.radius * 2.4;
      const end = play(DROP + HOLD + FALL, (t) => {
        // Leave the seal and the first drop to themselves. Even a pencil made
        // ahead of time waits until now to take its place on the sheet.
        if (later && t >= DROP) {
          later = false;
          behind = true;
          stand();
        }
        const drop = 1 - (1 - ramp(t, 0, DROP)) ** 3;
        const f = ramp(t, DROP + HOLD, DROP + HOLD + FALL), fall = smooth(f) * 0.55 + f * f * 0.45;
        edge = -above + (rest + above) * drop + (tall + 90 - rest) * fall;
        wound = 1 - fall;
        shade = drop;
        const r = pass(edge, wound, shade);
        roll.seal(r, ramp(t, DROP + 150, DROP + 800));
      }, () => { behind = rolls = false; done(); }, () => {
        faint(false);
        if (first) peep();
        begin();
      }, () => { sets = true; moves(); }, first, () => held);
      const { cancel } = end;
      end.cancel = () => {
        behind = rolls = false;
        cancel();
        fresh = first;
      };
      return end;
    },
    rollUp(y, done) {
      if (!unrolled) {
        lift(y);
        roll.seal(0, 1);
        edge = innerHeight + 40;
        wound = 0;
        shade = 1;
        roll.draw(edge, wound);
      }
      const way = edge + roll.radius * 2.6;
      return play(RISE, (t) => {
        const f = smooth(t / RISE);
        pass(edge - way * f, wound + (1 - wound) * f, shade * (1 - f));
      }, done, () => {});
    },
    show() {
      const instant = !unrolled;
      if (instant) pressed();
      firstLedge = false;
      unrolled = false;
      wanted = false;
      bare();
      lower();
      sheet.hidden = false;
      light(true);
      carry(false);
      if (owed) renew();
      isOpen = true;
      wantsFigure = true;
      if (!fitted && figure) fitFigure();
      stays = false;
      note.hidden = true;
      quiet = performance.now() + 600;
      const opened = (opening = {}), rise = () => {
        if (!isOpen || opened !== opening) return;
        opened.due = true;
        if (opened.hot || !standing?.wash) mug.steam(true);
      };
      const drawn = [loadLedge().then((made) => isOpen && made?.show()), draw(instant)];
      stone = null; // The sheet has it now.
      if (!TOUCH) setTimeout(rise, 600);
      else {
        // On a phone the steam and the making of the two drawings hold each other up: the page stumbles, and the shelf takes
        // twice as long. So there it rises once both stand, or cannot be had. A reader who never lets go of the page keeps the
        // ledge waiting, but not the steam.
        Promise.allSettled(drawn).then(() => setTimeout(rise, 600));
        setTimeout(rise, 12000);
      }
    },
    pack() {
      isOpen = false;
      wantsFigure = false;
      mug.steam(false);
      ask(false);
      if (ledge) ledge.then((made) => made?.hide());
      if (shelf) shelf.then((books) => books && books.hide());
      light(false);
      carry(true);
    },
    hide() {
      firstLedge = false;
      unrolled = false;
      wantsFigure = false;
      standing?.hide(); // It may have been called off before the roll set off.
      lower();
      sheet.hidden = true;
    },
  };
}
