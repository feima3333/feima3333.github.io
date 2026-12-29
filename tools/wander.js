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
  function view() {
    const root = document.documentElement, layer = $(".bookshelf--layer.is-resting:not(.is-shown)");
    const grid = [];
    for (let j = 0; j < 15; ++j) for (let i = 0; i < 11; ++i)
      grid.push(target(Math.floor(innerWidth * (i + .5) / 11), Math.floor(innerHeight * (j + .5) / 15)));
    const focus = document.activeElement;
    return {
      height: root.scrollHeight, over: root.scrollWidth - root.clientWidth, x: scrollX, y: scrollY,
      active: focus.localName + "." + focus.classList[0], theme: root.dataset.theme || "light", title: document.title, grid,
      layer: layer && getComputedStyle(layer).position === "absolute" && Math.round(layer.getBoundingClientRect().bottom + scrollY),
      focus: focus === document.body || (!focus.closest("[inert],[hidden]") && focus.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        ? "" : focus.outerHTML.slice(0, 100),
      locked: $(".page").inert || [root, document.body].some((e) => getComputedStyle(e).overflowY === "hidden"),
      state: $("[data-gramophone]").dataset.state,
      leftover: !!$("[data-gramophone]").closest("#manuscript") || $("[data-gramophone]").ariaExpanded === "true"
        || !!$(".bookshelf--layer.is-away, .record.is-shown, .ms-crate.is-open, .gramophone.is-held"),
    };
  }
  // Wait out page load animations and allow scroll-linked reveals to catch up.
  async function settle() {
    await document.fonts.ready;
    const head = $(".page-head");
    if (head) await Promise.allSettled(head.getAnimations({ subtree: true })
      .filter((a) => Number.isFinite(a.effect.getTiming().iterations)).map((a) => a.finished));
    for (let n = 0; n < 3; n++) await new Promise(requestAnimationFrame);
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
      "link[href*='transfer-figure']", ".gramophone__sound"].map((s) => Number(!!$(s))).join("");
    return {
      stage, nodes, tracks: tracks.size, canvas: document.querySelectorAll("canvas").length,
      drawings: live(drawings).length,
      gl: live(contexts).filter((gl) => !gl.isContextLost()).length,
      players: live(players).length,
    };
  }
  window.wander = { view, music, settle, quiet, counts, get tapped() { return tapped; } };
})();
