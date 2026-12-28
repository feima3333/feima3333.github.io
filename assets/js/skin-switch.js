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
  let missed = 0; // How often the file did not come. Some browsers never ask again for an address that failed.

  function load() {
    if (!loading) {
      loading = import("./manuscript.js?v=103" + (missed ? "&again=" + missed : "")).then(function (module) {
        return module.createManuscript(leave);
      }, function (error) {
        ++missed;
        throw error;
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

  // A browser can bring back a page it has kept for days, whose files have gone since. So when the manuscript cannot be
  // had, and the site has a newer page than this one, that takes its place and opens it by itself. Once only: if that is
  // not it, the seal says so. archive-3d.js does the same for the first pages.
  async function renew(id) {
    const mine = document.querySelector('script[src*="skin-switch.js"]');
    try {
      if (!mine || Date.now() - Number(window.sessionStorage.getItem("archive-renewed")) < 600000) return false;
      const answer = await fetch(window.location.href, { cache: "reload", signal: AbortSignal.timeout(5000) });
      const text = answer.ok ? await answer.text() : "";
      if (id !== request || !text.includes("skin-switch.js") || text.includes(mine.getAttribute("src"))) return false;
      window.sessionStorage.setItem("archive-renewed", String(Date.now()));
      if (!urlIsOpen()) window.sessionStorage.setItem("archive-open", "1"); // The address waits until it opens, for Back.
      window.location.reload();
      return true;
    } catch (_) {
      return false; // No connection, or nowhere to note that it was tried.
    }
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

  // Before the roll has set off.
  function cancel() {
    if (stop) {
      stop.cancel();
      stop = null;
      manuscript.hide();
    }
    ++request;
    state = "standard";
    restSeal();
    away();
  }

  async function got(id) {
    const before = missed;
    const ready = await load().catch(function (error) {
      if (missed === before || id !== request) throw error;
      return load(); // The file was lost on the way.
    });
    await ready.ready();
    return ready;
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
    window.clearTimeout(leftTimer);
    let patience = 0;
    const before = missed;
    try {
      if (!instant) await painted(); // The seal answers before the work begins.
      const ready = await Promise.race([
        got(id),
        new Promise(function (_, stop) {
          patience = window.setTimeout(stop, 10000, new Error("It takes too long."));
        }),
      ]);
      if (id !== request) return;
      manuscript = ready;
    } catch (error) {
      const gone = missed > before + 1; // Asked for twice, and not there.
      if (id === request && !(gone && (await renew(id))) && id === request) fail(error);
      return;
    } finally {
      window.clearTimeout(patience);
    }
    const entry = window.history.state;
    const y = (instant && entry && entry.sheetY) || 0; // Back from a link: the same place.
    setUrl(true);
    if (instant || calm.matches) {
      opened(y);
      return;
    }
    state = "entering";
    // Until the roll moves, the homepage stays as it is and the seal says "Opening…".
    stop = manuscript.unroll(
      function () {
        page.inert = true;
        body.classList.add("archive-entering");
        body.dataset.skin = "manuscript";
        focus(skip);
      },
      restSeal,
      function () {
        opened(0);
      },
    );
  }

  function painted() {
    return new Promise(function (resolve) {
      window.requestAnimationFrame(function () {
        window.setTimeout(resolve);
      });
      window.setTimeout(resolve, 100); // No frames come in a tab out of sight.
    });
  }

  function opened(y) {
    restSeal();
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
      // In a frame, stepping back may do nothing and say nothing. It is rolled up all the same.
      window.setTimeout(function () {
        if (stepping && state === "open") close(false);
      }, 500);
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
  let leftTimer = 0;
  // An iPhone takes whatever appears under a finger for the answer to a hover, and then wants a second tap.
  // So on a touch screen nothing is drawn ahead: the click does it.
  const hover = window.matchMedia("(hover: hover)");
  function near(event) {
    if (event.pointerType === "touch" || (event.type === "focus" && !hover.matches)) return warm();
    // A mouse button that goes down on the seal gives it the focus as well.
    const touching = event.type !== "focus" || !seal.matches(":focus-visible");
    window.clearTimeout(leftTimer);
    load().then((ready) => state === "standard" && ready.near(touching)).catch(function () {});
  }
  // A finger leaves just before its click, so this waits a little.
  function away() {
    window.clearTimeout(leftTimer);
    leftTimer = window.setTimeout(function () {
      if (loading && state === "standard") loading.then((ready) => state === "standard" && ready.away()).catch(function () {});
    }, 1500);
  }
  seal.addEventListener("pointerenter", near);
  seal.addEventListener("pointerleave", away);
  seal.addEventListener("focus", near);
  seal.addEventListener("click", function () {
    enter(false);
  });
  skip.addEventListener("click", function () {
    if (stop) stop();
  });
  // The gramophone's list and player close first. They may have done so by the time the key arrives below.
  let playing = false;
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    playing = Boolean(document.querySelector(".records--card:not([inert]), .player.is-shown") || event.target.closest(".player"));
  }, true);
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || state === "standard" || playing) return;
    event.preventDefault();
    if (stop) stop();
    else if (state === "open") leave();
    else if (state === "loading") {
      cancel();
      if (entryIsOurs()) window.history.back();
      else setUrl(false);
      announce("Opening cancelled.");
    }
  });
  // The reader has chosen another page while the manuscript was on its way (page-turn.js).
  document.addEventListener("page-turn", function () {
    if (state !== "loading" && (state !== "entering" || page.inert)) return;
    cancel();
    setUrl(false);
  });
  window.addEventListener("popstate", function () {
    if (stop) stop();
    if (urlIsOpen()) enter(true);
    else if (state === "open") close(!page.querySelector(".hero--profile"));
    else if (state === "loading") cancel();
    else releaseScroll();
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

  // A phone has no hover, so fetch the files while the seal is coming into view, and make the ledge once all is quiet.
  const saver = navigator.connection && navigator.connection.saveData;
  const small = navigator.deviceMemory && navigator.deviceMemory < 4;
  if (!saver && window.matchMedia("(hover: none)").matches && "IntersectionObserver" in window) {
    const near = new IntersectionObserver(
      function (entries) {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        const ready = load();
        ready.catch(function () {});
        if (small) return;
        // Its files are large. Whoever only looks at the top of the homepage, and leaves again, is spared them.
        const ahead = function () {
          window.removeEventListener("scroll", ahead);
          window.removeEventListener("touchstart", ahead);
          ready.then((manuscript) => manuscript.ahead()).catch(function () {});
        };
        if (window.scrollY > 0 || seal.getBoundingClientRect().top < window.innerHeight) return ahead();
        window.addEventListener("scroll", ahead, { passive: true });
        window.addEventListener("touchstart", ahead, { passive: true });
      },
      { rootMargin: "60% 0px" },
    );
    near.observe(seal);
  }

  // With a mouse there is time to draw it once beforehand, unseen, while the homepage is left alone.
  if (!saver && !small && hover.matches && !calm.matches && !urlIsOpen()) {
    window.setTimeout(function () {
      load().then(function (manuscript) {
        if (state === "standard") manuscript.rehearse();
        else performance.mark("rehearsal over");
      }).catch(function () {
        performance.mark("rehearsal over");
      });
    }, 1500);
  } else performance.mark("rehearsal over"); // There is none. The records wait for this (gramophone.js).

  if (urlIsOpen()) {
    // Coming back from another page returns to the text without a second opening.
    const visit = performance.getEntriesByType("navigation")[0];
    enter(Boolean(visit && visit.type === "back_forward"));
  } else {
    try {
      // It was asked for on an old page, and this is the new one.
      if (window.sessionStorage.getItem("archive-open")) enter(false);
    } catch (_) {}
  }
  try {
    window.sessionStorage.removeItem("archive-open");
  } catch (_) {}
})();
