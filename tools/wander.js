// Installed by wander.py before any site script. Keep neither a player nor a drawing alive.
(() => {
  const $ = (s) => document.querySelector(s);
  const players = new Set(), contexts = new Set(), drawings = new Set(), seen = new WeakSet(), earned = new WeakSet();
  function remember(set, object) {
    if (object && !seen.has(object)) {
      set.add(new WeakRef(object));
      seen.add(object);
    }
  }
  function live(set) {
    const all = [];
    for (const ref of set) {
      const item = ref.deref();
      if (item) all.push(item);
      else set.delete(ref);
    }
    return all;
  }
  // Include spare players even if they never reach load() or play().
  window.Audio = new Proxy(Audio, {
    construct(target, args, type) {
      const player = Reflect.construct(target, args, type);
      remember(players, player);
      return player;
    },
  });
  const canvas = HTMLCanvasElement.prototype, get = canvas.getContext;
  canvas.getContext = function (kind, ...args) {
    const context = get.call(this, kind, ...args);
    remember(drawings, this);
    if (/webgl/.test(kind)) remember(contexts, context);
    return context;
  };

  // User activation lasts several seconds in Chrome. Test the actual dispatch instead.
  let click, latest, tapped = 0;
  const tracks = new Set(), faults = [], media = HTMLMediaElement.prototype;
  addEventListener("click", (e) => {
    click = e;
    if (e.target.closest?.("[data-skin-toggle]")) window.wander.from = scrollY;
    setTimeout(() => { if (click === e) click = null; });
  }, true);
  const sounding = () => live(players).filter((a) => !a.paused && !a.ended && !a.muted && a.volume > 0);
  for (const key of ["play", "load"]) {
    const original = media[key];
    media[key] = function (...args) {
      remember(players, this);
      const tap = click?.isTrusted && click.eventPhase && click.pointerType === "touch";
      if (tap) earned.add(this);
      if (key === "play") {
        latest = new WeakRef(this);
        tracks.add(this.src);
        if (tap) ++tapped;
        if (navigator.maxTouchPoints && !earned.has(this)) faults.push("player never tapped: " + this.src.split("/").pop());
        if (sounding().some((a) => a !== this)) faults.push("overlapping players");
      }
      return original.apply(this, args);
    };
  }

  function music() {
    const button = $("[data-gramophone]"), state = button.dataset.state;
    const last = latest?.deref(), on = sounding(), record = button.records.list[button.records.current()];
    if (on.length !== Number(state === "playing")) faults.push(state + " with " + on.length + " playing");
    if (state === "error" || state === "loading") faults.push("record stuck at " + state);
    if (state !== "idle") {
      const label = $("[data-gramophone-caption]").textContent.split("\u00a0")[0];
      if (label !== record.title) faults.push("caption: " + label + " expected " + record.title);
      const title = $(".player__title");
      if (title && title.textContent !== record.title) faults.push("player: " + title.textContent);
      if (navigator.mediaSession?.metadata && navigator.mediaSession.metadata.title !== record.title)
        faults.push("media keys: " + navigator.mediaSession.metadata.title);
      const expected = new URL(record.src, document.baseURI).href;
      if (last?.src !== expected) faults.push(record.title + " selected " + last?.src);
      for (const a of on) if (a.currentSrc !== expected) faults.push(record.title + " playing " + a.currentSrc);
    }
    return [...new Set(faults.splice(0))];
  }

  // The rotating artwork and the theme button's two labels share their button's hit area.
  function target(x, y) {
    const hit = document.elementFromPoint(x, y);
    if (!hit) return "-";
    const e = hit.closest("button,a,input,summary") || hit;
    return e.localName + (e.id ? "#" + e.id : "." + (e.classList[0] || "")) + (e.getAttribute("href") || "");
  }
  const visible = (e) => e?.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  let visitedPapers = false;
  function view() {
    // Once visited in place the other page's text stays ready for Forward.
    if (location.pathname.endsWith("/publications.html")) visitedPapers = true;
    const root = document.documentElement, layer = $(".bookshelf--layer.is-resting:not(.is-shown)");
    const grid = [];
    for (let j = 0; j < 15; ++j) for (let i = 0; i < 11; ++i)
      grid.push(target(Math.floor(innerWidth * (i + .5) / 11), Math.floor(innerHeight * (j + .5) / 15)));
    const focus = document.activeElement, blocked = [];
    for (const e of document.querySelectorAll(".nav__links a,[data-theme-toggle],[data-skin-toggle],[data-gramophone]")) {
      if (!visible(e)) continue;
      const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (y > 0 && y < innerHeight && !e.contains(document.elementFromPoint(x, y)))
        blocked.push(e.classList[0] + " under " + target(x, y));
    }
    return {
      blocked, body: document.body.className, label: $("[data-theme-label]")?.textContent,
      seal: visible($("[data-skin-toggle]")) ? $("[data-skin-label]")?.textContent : null,
      height: root.scrollHeight, over: root.scrollWidth - root.clientWidth, x: scrollX, y: scrollY,
      active: focus.localName + "." + focus.classList[0], theme: root.dataset.theme || "light", title: document.title, grid,
      layer: layer && getComputedStyle(layer).position === "absolute" && Math.round(layer.getBoundingClientRect().bottom + scrollY),
      focus: focus === document.body || (!focus.closest("[inert],[hidden]") && visible(focus))
        ? "" : focus.outerHTML.slice(0, 100),
      locked: $(".page").inert || [root, document.body].some((e) => getComputedStyle(e).overflowY === "hidden"),
      state: $("[data-gramophone]").dataset.state,
      leftover: !!$("[data-gramophone]").closest("#manuscript") || $("[data-gramophone]").ariaExpanded === "true"
        || !!$(".bookshelf--layer.is-away, .record.is-shown, .ms-crate.is-open, .gramophone.is-held"),
    };
  }
  // Wait out page load animations and allow scroll-linked reveals to catch up.
  async function settle(compare) {
    await document.fonts.ready;
    const head = $(".page-head");
    if (head) await Promise.allSettled(head.getAnimations({ subtree: true })
      .filter((a) => Number.isFinite(a.effect.getTiming().iterations)).map((a) => a.finished));
    // Fonts and reveals can move a hit boundary after the first painted frame.
    const start = performance.now();
    let last, since, result;
    do {
      await new Promise(requestAnimationFrame);
      result = compare && view();
      const layout = JSON.stringify(result || [document.documentElement.scrollHeight, scrollY]);
      if (last !== layout) since = performance.now();
      last = layout;
    } while (performance.now() - since < 120 && performance.now() - start < 2000);
    return result;
  }
  // Sample only during the long rest so measuring the drawings cannot slow a turn.
  async function quiet() {
    const busy = new Set(), undo = [];
    function watch(proto, name) {
      const original = proto[name];
      proto[name] = function (...args) {
        if (this.canvas.closest?.("#manuscript, .bookshelf--layer, #archive-roll"))
          busy.add(this.canvas.className || this.canvas.parentElement.className);
        return original.apply(this, args);
      };
      undo.push(() => { proto[name] = original; });
    }
    try {
      watch(CanvasRenderingContext2D.prototype, "drawImage");
      for (const name of ["drawArrays", "drawElements"]) watch(WebGL2RenderingContext.prototype, name);
      await new Promise((done) => setTimeout(done, 600));
      return [...busy];
    } finally {
      undo.forEach((restore) => restore());
    }
  }

  function counts() {
    const walk = document.createTreeWalker(document, NodeFilter.SHOW_ALL);
    let nodes = 0;
    while (walk.nextNode()) ++nodes;
    const stage = ["#manuscript", ".ms-pen", ".bookshelf--layer", ".player", ".bookshelf__link",
      "link[href*='transfer-figure']", ".gramophone__sound"].map((s) => Number(!!$(s))).join("") + Number(visitedPapers);
    return {
      stage, nodes, tracks: tracks.size, canvas: document.querySelectorAll("canvas").length,
      drawings: live(drawings).length,
      gl: live(contexts).filter((gl) => !gl.isContextLost()).length,
      players: live(players).length,
    };
  }
  const life = [];
  addEventListener("pageshow", (e) => { if (e.persisted) life.push("restored"); });
  document.addEventListener("visibilitychange", () => life.push(document.visibilityState));

  // Inspect the sheet where a reader has stopped. Use individual lines, since the
  // centre of a wrapped link's bounding box can be in the next column.
  async function sheet(png) {
    const errors = new Set(), samples = {};
    const rect = (e) => e.getBoundingClientRect();
    const page = $(".ms-page"), root = document.documentElement;
    if (!visible(page) || page.closest("[inert]") || !$("#manuscript [data-gramophone]")) errors.add("sheet unavailable");
    if (root.scrollWidth > root.clientWidth || scrollX) errors.add("sheet wider than viewport");
    const ends = [rect($(".ms-foot")).bottom + scrollY, rect(page).bottom + scrollY, root.scrollHeight];
    if (Math.max(...ends) - Math.min(...ends) > 2 || Math.abs(rect(page).top + scrollY) > 1)
      errors.add("sheet ends " + ends.map(Math.round));
    const blocks = [...document.querySelectorAll(".ms-page > *, div.ms-wrap > *")].filter(visible);
    for (let i = 1; i < blocks.length; i++)
      if (rect(blocks[i]).top - rect(blocks[i - 1]).bottom > 2) errors.add("gap before " + blocks[i].className);
    const drawn = $(".ms-shelf.is-drawn"), ledge = $(".ms-ledge.is-live");
    if (!!drawn === !!visible($(".bookshelf__still")) || !!drawn !== !!visible($(".bookshelf--layer.is-shown canvas")))
      errors.add("shelf picture and drawing");
    if (ledge && !ledge.getAnimations({ subtree: true }).some((a) => a.transitionProperty === "visibility")) {
      if (!visible($(".ms-ledge__view"))) errors.add("missing ledge");
      // The stills use the same projection. Their boxes remain after the ink is hidden.
      for (const [button, still] of [[".ms-pen", ".ms-ledge__pen"], [".ms-crate__box", ".ms-ledge__crate"]]) {
        if (button === ".ms-crate__box" && !ledge.matches(".has-crate")) continue;
        const e = $(button);
        if (!visible(e)) {
          errors.add("missing " + button);
          continue;
        }
        const r = rect(e), area = rect($(still)), x = r.x + r.width / 2, y = r.y + r.height / 2;
        // The ledge stops drawing off screen. Its last perspective can differ from the still.
        if (Math.max(r.bottom, area.bottom) < 0 || Math.min(r.top, area.top) > innerHeight) continue;
        if (!r.width || !r.height || (area.width && (x < area.left || x > area.right || y < area.top || y > area.bottom)))
          errors.add("misplaced " + button);
      }
      for (const e of ledge.querySelectorAll(":scope > img, .ms-coffee img"))
        if (visible(e) && (!e.matches(".ms-ledge__crate") || ledge.matches(".has-crate")))
          errors.add("still over drawing " + e.className);
    }
    function hit(e, r) {
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (y < 1 || y >= innerHeight - 1 || r.width < 4 || r.height < 4) return;
      const top = document.elementFromPoint(x, y);
      if (e.contains(top) || top?.closest(".record.is-shown")) return;
      errors.add((e.classList[0] || e.localName) + " under " + (top?.classList[0] || top?.localName || "edge"));
    }
    for (const e of page.querySelectorAll("button, a, .bookshelf__shelf, .ms-ledge__crate")) {
      if (!visible(e) || e.closest("[inert]") || getComputedStyle(e).pointerEvents === "none") continue;
      for (const r of e.getClientRects()) hit(e, r);
    }
    const lines = document.createRange();
    for (const e of page.querySelectorAll("p,li,h2,h3")) {
      if (!visible(e) || e.closest(".ms-ledge,.tf")) continue;
      lines.selectNodeContents(e);
      for (const r of lines.getClientRects()) hit(e, r);
    }
    // The WebGL drawing buffer may already have been cleared. Read the composited frame.
    if (png) {
      const image = new Image();
      image.src = "data:image/png;base64," + png;
      await image.decode();
      const ctx = new OffscreenCanvas(innerWidth, innerHeight).getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      for (const name of [".ms-pen", ".ms-crate__box", ".bookshelf__shelf"]) {
        const e = $(name);
        if (!visible(e)) continue;
        const r = rect(e), x = r.x + r.width / 2, y = r.y + r.height / 2;
        if (y < 24 || y > innerHeight - 24) continue;
        const w = Math.min(100, Math.floor(r.width * .8)), h = Math.min(48, Math.floor(r.height * .6));
        const data = ctx.getImageData(x - w / 2, y - h / 2, w, h).data;
        let ink = 0;
        for (let i = 1; i < data.length; i += 4) if (data[i] < 135) ink++;
        samples[name] = ink;
        if (!ink) errors.add("no ink at " + name);
      }
    }
    return { errors: [...errors], samples };
  }

  // Chrome has no text-only zoom control. Enlarge the type, leaving the viewport alone.
  const fonts = new Map();
  function zoom(on) {
    if (on) {
      const sizes = new Map();
      for (const e of $(".ms-page").querySelectorAll("*")) {
        if (!(e instanceof HTMLElement) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
        fonts.set(e, e.style.fontSize);
        sizes.set(e, parseFloat(getComputedStyle(e).fontSize));
      }
      for (const [e, px] of sizes) e.style.fontSize = px * 1.5 + "px";
    } else {
      for (const [e, size] of fonts) e.style.fontSize = size;
      fonts.clear();
    }
  }

  let penUntil = 0;
  function moving() {
    const phases = [];
    if (performance.now() < penUntil) phases.push("pen-moving");
    if (document.body?.classList.contains("archive-entering"))
      phases.push(location.search.includes("skin=scroll") ? "opening" : "rolling");
    if ($("[data-gramophone][data-changing]")) phases.push("flight");
    const layer = $(".bookshelf--layer.is-away");
    if (layer) phases.push(!layer.classList.contains("is-open") ? "closing-book"
      : layer.classList.contains("is-ready") ? "reading" : "opening-book");
    if ($(".ms-crate.is-open")) phases.push("box-open");
    return phases;
  }
  // Count delivered input, including the phase at the instant it arrived.
  function observe() {
    let sequence = 0, press;
    const report = (what, phases = moving()) => console.debug("wander:", performance.timeOrigin + "/" + ++sequence, what, ...phases);
    // Pressing outside a sleeve can land the record before the click arrives.
    addEventListener("pointerdown", (e) => { press = { id: e.pointerId, phases: moving() }; }, true);
    const buttons = {
      "[data-skin-toggle]": "open", "[data-roll-up]": "roll", "[data-theme-toggle]": "theme",
      "[data-gramophone]": "gramophone", ".record": "disc", ".ms-crate__box": "box",
      ".ms-crate__pick": "choose", ".ms-crate__line": "leaf", ".ms-pen": "pen",
      ".bookshelf__bar": "put-back", ".sleeves__step": "step",
      ".sleeves": "sleeve", ".records__toggle,.player__toggle": "pause-resume",
      ".ms-nav": "section", '.nav__links a[href="publications.html"]': "publications", ".nav__links": "home",
    };
    addEventListener("click", (e) => {
      if (!e.isTrusted) return;
      for (const [selector, name] of Object.entries(buttons)) {
        if (!e.target.closest(selector)) continue;
        report(name, e.detail && press?.id === e.pointerId ? press.phases : moving());
        if (name === "pen" && !matchMedia("(prefers-reduced-motion: reduce)").matches)
          penUntil = performance.now() + 280;
        break;
      }
    }, true);
    addEventListener("keydown", (e) => { if (e.isTrusted) report(e.code || e.key); }, true);
    addEventListener("touchcancel", () => report("touch-cancel"), true);
  }
  window.wander = { music, settle, quiet, counts, moving, observe, sheet, life, zoom, get tapped() { return tapped; } };
})();
