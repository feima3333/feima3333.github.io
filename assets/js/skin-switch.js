// The footer seal: opens the manuscript, the homepage's second skin, and closes it again.
// This file owns the address bar, history, focus and messages. manuscript.js draws.
(function () {
  "use strict";

  const body = document.body;
  const page = document.querySelector(".page");
  const seal = document.querySelector("[data-skin-toggle]");
  const label = document.querySelector("[data-skin-label]");
  const skip = document.getElementById("archive-skip");
  const status = document.getElementById("archive-status");
  if (!page || !seal || !skip) return;

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sealText = label ? label.textContent : "";
  let state = "standard"; // standard, loading, entering, open, leaving
  let loading = null;
  let manuscript = null;
  let stop = null; // Jumps to the end of the movement on screen.
  let request = 0;
  let previous = null;
  let stepping = false;
  let failTimer = 0;

  function load() {
    if (!loading) {
      loading = import("./manuscript.js?v=34").then(function (module) {
        return module.createManuscript(leave);
      });
      loading.catch(function () {
        loading = null;
      });
    }
    return loading;
  }
  function warm() {
    load().catch(function () {});
  }

  function announce(message) {
    if (status) status.textContent = message;
  }
  function focus(element) {
    if (element) element.focus({ preventScroll: true });
  }
  function scrollToY(y) {
    window.scrollTo({ top: y, behavior: "instant" });
  }

  // ── Address and history ──
  function urlIsOpen() {
    return new URL(window.location.href).searchParams.get("skin") === "scroll";
  }
  // Opening from the seal adds a history entry, so Back closes the manuscript.
  // A direct link is already on its own entry.
  function setUrl(open) {
    try {
      const url = new URL(window.location.href);
      if (open) url.searchParams.set("skin", "scroll");
      else url.searchParams.delete("skin");
      if (open) window.history.scrollRestoration = "manual";
      if (open && !urlIsOpen()) {
        // Kept on the homepage entry, for a return after a full reload.
        window.history.replaceState({ archiveY: window.scrollY }, "");
        window.history.pushState({ archive: true }, "", url.href);
      } else if (url.href !== window.location.href) {
        window.history.replaceState(null, "", url.href);
      }
    } catch (_) {
      // The view remains usable if history is unavailable for a local file.
    }
  }
  function entryIsOurs() {
    const entry = window.history.state;
    return Boolean(entry && entry.archive && urlIsOpen());
  }
  function releaseScroll() {
    window.requestAnimationFrame(function () {
      try {
        if (state === "standard") window.history.scrollRestoration = "auto";
      } catch (_) {}
    });
  }

  // ── Opening ──
  function restSeal() {
    window.clearTimeout(failTimer);
    seal.removeAttribute("aria-busy");
    seal.classList.remove("is-failed");
    if (label) label.textContent = sealText;
  }

  async function enter(instant) {
    if (state !== "standard") return;
    state = "loading";
    const id = ++request;
    const active = document.activeElement;
    previous = { y: window.scrollY, focus: active === body ? seal : active };
    restSeal();
    seal.setAttribute("aria-busy", "true");
    if (label) label.textContent = "Opening…";
    announce("Opening the manuscript.");
    try {
      const ready = await load();
      ready.near();
      await ready.ready();
      if (id !== request) return;
      manuscript = ready;
    } catch (error) {
      if (id === request) fail(error);
      return;
    }
    const entry = window.history.state;
    const y = (instant && entry && entry.sheetY) || 0; // Back from a link: the same place.
    setUrl(true);
    restSeal();
    if (instant || calm.matches) {
      opened(y);
      return;
    }
    state = "entering";
    page.inert = true;
    body.classList.add("archive-entering");
    body.dataset.skin = "manuscript";
    focus(skip);
    stop = manuscript.unroll(function () {
      opened(0);
    });
  }

  function opened(y) {
    settle("open");
    body.dataset.skin = "manuscript";
    manuscript.show();
    scrollToY(y);
    focus(manuscript.sheet);
    announce("Manuscript opened. Press Escape to roll it up.");
  }

  function settle(next) {
    state = next;
    stop = null;
    stepping = false;
    page.inert = false;
    body.classList.remove("archive-entering");
  }

  function fail(error) {
    console.warn("The manuscript could not be opened.", error);
    ++request;
    state = "standard";
    restSeal();
    if (entryIsOurs()) window.history.back();
    else setUrl(false);
    announce("The manuscript is unavailable. The standard view remains open.");
    if (!label) return;
    label.textContent = "Unavailable";
    seal.classList.add("is-failed");
    failTimer = window.setTimeout(restSeal, 4000);
  }

  // ── Closing ──
  // The buttons and Escape step back over the entry that opening added.
  function leave() {
    if (state !== "open" || stepping) return;
    if (entryIsOurs()) {
      stepping = true; // A double click must not step back twice.
      window.history.back();
    } else close(false);
  }

  function close(instant) {
    const entry = window.history.state;
    const y = entry && Number.isFinite(entry.archiveY) ? entry.archiveY : previous.y;
    const from = window.scrollY;
    setUrl(false);
    manuscript.pack(); // The gramophone goes home before the page shows.
    if (instant || calm.matches) {
      closed(y);
      return;
    }
    state = "leaving";
    page.inert = true;
    body.classList.add("archive-entering");
    stop = manuscript.rollUp(from, function () {
      closed(y);
    });
    scrollToY(y);
  }

  function closed(y) {
    settle("standard");
    body.dataset.skin = "standard";
    manuscript.hide();
    scrollToY(y);
    focus(previous.focus && previous.focus.isConnected ? previous.focus : seal);
    announce("Standard view opened.");
    releaseScroll();
  }

  // ── Events ──
  function near() {
    load().then((ready) => ready.near()).catch(function () {});
  }
  seal.addEventListener("pointerenter", near);
  seal.addEventListener("focus", near);
  seal.addEventListener("click", function () {
    enter(false);
  });
  skip.addEventListener("click", function () {
    if (stop) stop();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || state === "standard") return;
    // The gramophone's list and player close first.
    if (document.querySelector(".records--card, .player.is-shown") || event.target.closest(".player")) return;
    event.preventDefault();
    if (stop) stop();
    else if (state === "open") leave();
    else if (state === "loading") {
      ++request;
      state = "standard";
      restSeal();
      if (entryIsOurs()) window.history.back();
      else setUrl(false);
      announce("Opening cancelled.");
    }
  });
  window.addEventListener("popstate", function () {
    if (stop) stop();
    if (urlIsOpen()) enter(true);
    else if (state === "open") close(!page.querySelector(".hero--profile"));
    else if (state === "loading") {
      ++request;
      state = "standard";
      restSeal();
    } else releaseScroll();
  });
  // A phone changes the height by itself, when its address bar slides away.
  let width = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth !== width && stop) stop();
    width = window.innerWidth;
  });
  calm.addEventListener("change", function () {
    if (calm.matches && stop) stop();
  });
  window.addEventListener("pagehide", function () {
    if (stop) stop();
    if (state !== "open") return;
    try {
      const entry = Object.assign({}, window.history.state, { sheetY: window.scrollY });
      window.history.replaceState(entry, "");
    } catch (_) {}
  });

  // A phone has no hover, so fetch the files while the seal is coming into view.
  const saver = navigator.connection && navigator.connection.saveData;
  if (!saver && window.matchMedia("(hover: none)").matches && "IntersectionObserver" in window) {
    const near = new IntersectionObserver(
      function (entries) {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        warm();
      },
      { rootMargin: "60% 0px" },
    );
    near.observe(seal);
  }

  if (urlIsOpen()) {
    // Coming back from another page returns to the text without a second opening.
    const visit = performance.getEntriesByType("navigation")[0];
    enter(Boolean(visit && visit.type === "back_forward"));
  }
})();
