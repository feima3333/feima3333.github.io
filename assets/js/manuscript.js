// The manuscript: the homepage set again on vellum, with pencil and script.
// Its text is read from the homepage, so an edit to index.html also changes it.
// A roll travels down the screen and leaves the new page behind; closing rolls it up again.
import { gild } from "./gramophone-colour.js?v=53";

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
  const shelf = (alt) => `<picture><source media="(max-width: 640px)" srcset="assets/bookshelf/shelf-narrow.webp?v=53"><img src="assets/bookshelf/shelf.webp?v=53" loading="lazy" draggable="false" alt="${alt}"></picture>`;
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
          <img class="ms-face" src="${ART}portrait.webp" width="760" height="1030" alt="Drawing of Yimiao Yu">
          <h1 class="ms-sign"><span class="sr-only">${html(".profile__plain")}</span>${$(".mark--script", home).outerHTML}</h1>
          <p class="ms-place">${html(".profile__affiliation")}</p>
          <p class="ms-links">${links(".profile__contact")}</p>
        </header>
        <div>
          <p class="ms-label">${html(".profile__eyebrow")}</p>
          <h2 class="ms-question">${html(".profile__question")}</h2>
          <div class="ms-ask">
            <p class="ms-lead">${html(".profile__bio > .prose")}</p>
            <div class="ms-music"></div>
          </div>
        </div>
      </section>
      <section id="ms-publications">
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

// The draggable figure is written once, on the publications page, where its style and script are
// named too. Without it the paper stands alone.
async function borrowFigure(sheet) {
  const response = await fetch("publications.html");
  if (!response.ok) throw new Error("No publications page");
  const from = new DOMParser().parseFromString(await response.text(), "text/html");
  const figure = $("[data-transfer-figure]", from);
  const title = $(".paper__title a", figure.closest(".paper")).textContent;
  const paper = $$(".ms-paper", sheet).find((item) => $(".ms-title a", item)?.textContent === title);
  if (!paper) return;
  const style = $('link[href*="transfer-figure"]', from).getAttribute("href");
  const script = $('script[src*="transfer-figure"]', from).getAttribute("src");
  if (!$(`link[href="${style}"]`)) {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: style });
    await new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = reject;
      document.head.append(link);
    });
  }
  const { mount } = await import(new URL(script, document.baseURI).href);
  // A form of its own keeps its choices apart from those on the publications page.
  const form = document.createElement("form");
  form.className = "ms-figure";
  form.addEventListener("submit", (event) => event.preventDefault());
  form.append(document.adoptNode(figure));
  paper.append(form);
  mount(figure);
}

// ── The roll ──
// One image, drawn a line at a time around a cylinder.
function createRoll(backside) {
  const box = document.createElement("div");
  box.id = "archive-roll";
  box.hidden = true;
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<canvas></canvas><span class="wax"><i></i><i></i></span>';
  const canvas = $("canvas", box), wax = $(".wax", box), pieces = $$("i", wax);
  const c = canvas.getContext("2d", { willReadFrequently: OFF.has("rollgpu") }); // rollgpu: the roll is drawn by the processor
  const LENGTH = 900; // The texture repeats after this many pixels of vellum.
  let radius = 0, width = 0, height = 0, scale = 1, skin = null;

  function measure() {
    width = innerWidth;
    scale = Math.min(devicePixelRatio || 1, 1.5);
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
    if (backside.naturalWidth) skin.getContext("2d").drawImage(backside, (width - across) / 2, 0, across, LENGTH);
  }

  // y: the line where the sheet leaves the roll. left: how much is still on it, 0 to 1.
  function draw(y, left) {
    const r = radius * (0.62 + 0.38 * left);
    if (OFF.has("roll")) return r;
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
    // The outer edge of the sheet comes round once a turn.
    const turn = Math.PI * 2, edge = (((-y * 0.9) / r) % turn + turn) % turn;
    if (edge > 0.25 && edge < 2.9) {
      const at = r - r * Math.cos(edge);
      c.fillStyle = "#2a160855";
      c.fillRect(0, at, width, 1.4);
      c.fillStyle = "#fff6e055";
      c.fillRect(0, at - 1.4, width, 1.2);
    }
    box.style.transform = `translateY(${y - radius * 0.12}px)`;
    return r;
  }

  // crack: 0 whole, 1 fallen away.
  function seal(r, crack) {
    const fall = crack * crack;
    wax.style.top = r + "px";
    wax.style.opacity = 1 - ramp(crack, 0.55, 1);
    pieces[0].style.transform = `translate(${-70 * crack}px,${150 * fall}px) rotate(${-50 * crack}deg)`;
    pieces[1].style.transform = `translate(${64 * crack}px,${170 * fall}px) rotate(${62 * crack}deg)`;
  }

  return { box, measure, draw, seal, get radius() { return radius; } };
}

// Runs step(ms) every frame. The function it returns jumps to the end.
// It starts once the first drawing is over and the screen keeps up again, which begin() is told.
function play(length, step, done, begin) {
  let start = 0, frame = 0, ended = false, first = 0, last = 0, even = 0;
  function end() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    done();
  }
  function tick(now) {
    if (!start) {
      first ||= now;
      even = last && now - last < 34 ? even + 1 : 0;
      last = now;
      if (even < 3 && now - first < 700) return void (frame = requestAnimationFrame(tick));
      begin();
      start = now;
    }
    if (now - start >= length) return end();
    step(now - start);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return end;
}

// LAB ONLY. ?off=a,b takes ways of drawing away one by one; ?prime=whole|parts draws the sheet unseen while the homepage is idle.
const OFF = new Set((new URLSearchParams(location.search).get("off") || "").split(","));
const WAYS = {
  blend: ".ms-face{mix-blend-mode:normal!important}",
  mask: ".ms-face{-webkit-mask-image:none!important;mask-image:none!important}",
  face: ".ms-face{visibility:hidden}",
  sepia: ".ms-garland{filter:none!important}",
  boxshadow: "#manuscript *{box-shadow:none!important}",
  garland: ".ms-garland{visibility:hidden}",
  waxshadow: "#archive-roll .wax{filter:none!important}",
  waxclip: "#archive-roll .wax i{clip-path:none!important}",
  wax: "#archive-roll .wax{display:none}",
  edge: ".ms-page::before{display:none}",
  vellum: ".ms-page{background-image:none!important}",
  sign: ".ms-sign svg{visibility:hidden}",
  gramophone: ".ms-music{visibility:hidden}",
  gramofilter: ".ms-music [filter]{filter:none!important}",
  figure: ".ms-figure{display:none}",
  shelf: ".ms-shelf{visibility:hidden}",
  shelfclip: ".bookshelf__still picture+picture{display:none}",
  text: "#manuscript :is(h1,h2,h3,p,a,button,span,li){color:transparent!important}",
  dim: ".ms-dim{display:none!important}",
  layers: "#manuscript.is-moving,#manuscript.is-moving .ms-page,.ms-dim,#archive-roll,#archive-roll .wax i{will-change:auto!important}",
};
if (OFF.has("all")) for (const way in WAYS) if (way !== "layers") OFF.add(way);
{
  const rules = document.createElement("style");
  rules.textContent = Object.keys(WAYS).filter((way) => OFF.has(way)).map((way) => WAYS[way]).join("\n");
  document.head.append(rules);
}

export function createManuscript(rollUpAsked) {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const sheet = write($(".page"));
  const page = $(".ms-page", sheet);
  const images = ["vellum", "back", "garland"].map((name) => Object.assign(new Image(), { src: `${ART}${name}.webp` }));
  images.push($(".ms-face", sheet));
  const figure = borrowFigure(sheet).catch((error) => console.info("The manuscript has no figure here.", error));
  const roll = createRoll(images[1]);
  const dim = document.createElement("div"); // The homepage darkens a little under the roll.
  dim.className = "ms-dim";
  $(".page").after(dim, sheet, roll.box);

  // The bookshelf is heavy, so it loads once the manuscript lies open. It draws over the page
  // and has to go before the roll moves. Until then, or if it takes too long, its picture stands there.
  const place = $(".ms-shelf", sheet);
  let shelf = null, isOpen = false, quiet = 0, asked = 0;
  // It is made a piece at a time, in idle moments, and never between the click and the moment
  // the page has come to rest. Someone who has asked for the book is not kept waiting.
  const rest = async () => {
    do await new Promise((go) => { if (asked) setTimeout(go); else if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 300 }); else requestAnimationFrame(() => setTimeout(go)); }); // Right after a frame, the whole of the next one is left.
    while (performance.now() < quiet || $("body.archive-entering, [data-skin-toggle][aria-busy]"));
  };
  function loadShelf() {
    shelf ||= rest()
      .then(() => import("../bookshelf/bookshelf.js?v=53"))
      .then((module) => module.createBookshelf(place, { rest }))
      .catch((error) => {
        console.info("The bookshelf stays a picture.", error);
        return null;
      });
    return shelf;
  }

  // The drawing takes the picture's place as soon as it is ready. A click on the picture in the meantime is kept: the
  // book comes forward, and is taken down when it can be, if the shelf is still in view. After a long wait there is a
  // plain link as well, and where there can be no drawing the picture is one.
  const picture = $(".bookshelf__still", place), note = $(".bookshelf__note", place);
  let stays = false, patience = 0;
  function ask(on) {
    asked = on ? performance.now() : 0;
    clearTimeout(patience);
    if (on) patience = setTimeout(() => { note.hidden = false; }, 8000);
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
  function draw() {
    loadShelf().then((books) => {
      if (!isOpen || place.classList.contains("is-drawn")) return;
      const { top, bottom } = place.getBoundingClientRect(), seen = bottom > 0 && top < innerHeight;
      if (!books?.show(!!asked && seen)) return giveUp();
      ask(false);
      note.hidden = true;
    });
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
    scrollTo({ top, behavior: calm.matches ? "instant" : "smooth" });
  });

  // There is one gramophone. It moves with the reader, so the music never breaks.
  // While the roll passes it stands on the homepage, and a picture of it keeps its place here.
  const gramophone = $("[data-gramophone]"), corner = $(".ms-music", sheet);
  function carry(home) {
    if (!gramophone) return;
    gramophone.dispatchEvent(new Event("carry"));
    if (home) {
      const pair = $(".page .footer__pair"), picture = document.createElement("span");
      picture.className = "gramophone";
      picture.dataset.state = gramophone.dataset.state;
      picture.setAttribute("aria-hidden", "true");
      picture.style.cssText = `--label: ${gramophone.style.getPropertyValue("--label") || "var(--accent)"}`;
      picture.append($("svg", gramophone).cloneNode(true));
      // Moving it when it is there already would lose the keyboard's place.
      if (gramophone.parentNode !== pair) pair.prepend(gramophone);
      corner.replaceChildren(picture);
    } else corner.replaceChildren(gramophone);
    window.dispatchEvent(new Event("resize")); // It takes its place there.
  }
  // In walnut and brass here, a line drawing on the homepage.
  const colours = gramophone && gild($("svg", gramophone));
  if (colours) sheet.append(colours);
  carry(true);

  // The manuscript has one colouring. The saved theme comes back with the homepage.
  function light(only) {
    if (!only && window.yyTheme && window.yyTheme.current() === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
  }
  addEventListener("pageshow", (event) => {
    if (event.persisted && !sheet.hidden) light(true);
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
  function reveal(line) {
    const rest = Math.round(clamp(innerHeight - line, 0, innerHeight));
    sheet.style.transform = `translateY(${-rest}px)`;
    page.style.transform = `translateY(${rest - from}px)`;
  }
  // Almost clear and out of reach, everything is drawn once before it is needed: while the pointer
  // is on the seal, or else after the click.
  let sketched = "", wanted = false, unprime = () => {};
  function faint(on) {
    sheet.style.opacity = roll.box.style.opacity = on && !OFF.has("faint") ? 0.01 : "";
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
  function ready() {
    const all = Promise.allSettled([figure, ...images.map((image) => image.decode())]);
    return Promise.race([all, new Promise((resolve) => setTimeout(resolve, 4000))]);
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
    // LAB. In pieces: each waits until the reader has done nothing for a while, so that no wait is long.
    async prime(how) {
      let busy = performance.now(), primed = false;
      const stir = () => { busy = performance.now(); }, on = ["pointermove", "pointerdown", "wheel", "scroll", "keydown"];
      for (const type of on) addEventListener(type, stir, { passive: true, capture: true });
      const two = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go))));
      const log = (window.primeLog = []);
      const turn = async (name, act) => {
        do await new Promise((go) => setTimeout(go, 60)); while (performance.now() - busy < 700 || document.hidden);
        await two();
        // Someone is on the seal, or has opened it: what is there goes on as it always did.
        if (wanted || isOpen || document.body.className || (primed && !sketched)) return false;
        const from = performance.now();
        act();
        await two();
        log.push([name, Math.round(performance.now() - from)]);
        return true;
      };
      await ready();
      const wax = $(".wax", roll.box);
      const groups = [".ms-nav", ".ms-garland", ".ms-face", ".ms-sign", ".ms-place, .ms-links", ".ms-label, .ms-question", ".ms-lead", ".ms-music", ".ms-head", ".ms-shelf", ".ms-paper", ".ms-figure", ".ms-about", ".ms-foot"].map((q) => $$(q, sheet)).filter((g) => g.length);
      const each = [...groups.flat(), wax], unhide = () => { for (const o of each) o.style.visibility = ""; };
      if (how === "parts") for (const o of each) o.style.visibility = "hidden";
      unprime = unhide;
      try {
        if (!await turn("sheet", () => { sketch(); primed = true; })) return;
        if (how === "parts") {
          for (const g of groups) if (!await turn(g[0].className, () => g.forEach((o) => { o.style.visibility = ""; }))) return;
          if (!await turn("wax", () => { wax.style.visibility = ""; })) return;
        }
        for (const [y, left, crack] of [[-60, 1, 0], [innerHeight * 0.2, 1, 0.3], [innerHeight * 0.6, 0.6, 0.8], [innerHeight + 40, 0, 1]])
          if (!await turn("roll", () => { roll.seal(pass(y, left, 0), crack); })) return;
        if (!wanted && !isOpen && sketched) this.away();
      } finally {
        unhide();
        for (const type of on) removeEventListener(type, stir, { capture: true });
        window.primed = true;
      }
    },
    // The reader may be about to open it. touching: the pointer is on the seal.
    async near(touching) {
      wanted = touching;
      unprime();
      $$("img", picture).forEach((img) => (img.loading = "eager"));
      await ready();
      if (wanted && sheet.hidden && !calm.matches) sketch();
      loadShelf();
    },
    // The pointer has left again.
    away() {
      wanted = false;
      if (!sketched) return;
      lower();
      sheet.hidden = true;
    },
    // begin() is told when the roll starts to move.
    unroll(begin, done) {
      wanted = false;
      unprime();
      loadShelf();
      sketch();
      const tall = innerHeight, rest = tall * 0.2, above = roll.radius * 2.4;
      return play(DROP + HOLD + FALL, (t) => {
        const drop = 1 - (1 - ramp(t, 0, DROP)) ** 3;
        const f = ramp(t, DROP + HOLD, DROP + HOLD + FALL), fall = smooth(f) * 0.55 + f * f * 0.45;
        const r = pass(-above + (rest + above) * drop + (tall + 90 - rest) * fall, 1 - fall, drop);
        roll.seal(r, ramp(t, DROP + 150, DROP + 800));
      }, done, () => {
        faint(false);
        begin();
      });
    },
    rollUp(y, done) {
      lift(y);
      roll.seal(0, 1);
      roll.draw(innerHeight + 40, 0);
      const low = innerHeight + 40, way = low + roll.radius * 2.6;
      return play(RISE, (t) => {
        const f = smooth(t / RISE);
        pass(low - way * f, f, 1 - f);
      }, done, () => {});
    },
    show() {
      wanted = false;
      lower();
      sheet.hidden = false;
      light(true);
      carry(false);
      isOpen = true;
      stays = false;
      note.hidden = true;
      quiet = performance.now() + 600;
      draw();
    },
    pack() {
      isOpen = false;
      ask(false);
      if (shelf) shelf.then((books) => books && books.hide());
      light(false);
      carry(true);
    },
    hide() {
      lower();
      sheet.hidden = true;
    },
  };
}
