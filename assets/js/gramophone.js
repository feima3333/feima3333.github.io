/* A small gramophone in the margin. Nothing is downloaded or played until it is clicked. */
(function () {
  "use strict";

  const button = document.querySelector("[data-gramophone]");
  if (!button || typeof Audio === "undefined") return;

  // The file opens with 0.6 s of silence, the time the needle takes to drop.
  const track = {
    src: "assets/audio/the-swan.mp3",
    title: "The Swan",
    by: "Hans\u00a0Kindler,\u00a01916",
    length: 162,
  };
  const VOLUME = 0.55;
  const caption = document.querySelector("[data-gramophone-caption]");
  let audio = null;
  let fade = 0;

  // The look is CSS only, driven by data-state:
  // idle, loading (record turns, arm waits above it), playing (needle down), paused.
  function show(state) {
    const on = state === "loading" || state === "playing";
    button.dataset.state = state;
    button.setAttribute("aria-pressed", String(on));
    follow();
    if (caption) {
      caption.textContent =
        state === "error"
          ? "The record would not play"
          : on || state === "paused"
            ? track.title + (track.by ? "\u00a0— " + track.by : "")
            : "";
    }
  }

  // Phones only: while it plays, the record follows the reader away from the
  // gramophone in the footer, and a tap on it opens a small player.
  const phone = window.matchMedia("(max-width: 640px)");
  let offstage = false;
  let lingering = 0;
  let open = false;
  let ui = null;

  function follow() {
    const state = button.dataset.state;
    const on = state === "loading" || state === "playing";
    const away = offstage && phone.matches;
    if (!away) open = false;
    if (!ui && !(away && on)) return;
    if (!ui) ui = build();
    // After a stop the record rests for a moment before it leaves.
    if (on) {
      window.clearTimeout(lingering);
      lingering = 0;
    } else if (ui.record.classList.contains("is-shown") && !lingering) {
      lingering = window.setTimeout(function () {
        lingering = 0;
        ui.record.classList.remove("is-shown");
      }, 900);
    }
    if (on || open || !away) ui.record.classList.toggle("is-shown", on && away && !open);
    ui.player.classList.toggle("is-shown", open);
    ui.record.dataset.state = ui.player.dataset.state = state;
    ui.record.setAttribute("aria-expanded", String(open));
    ui.toggle.setAttribute("aria-label", on ? "Pause" : "Play");
    ui.by.textContent = state === "error" ? "The record would not play" : track.by;
    progress();
  }

  function clock(seconds) {
    const s = Math.floor(seconds);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function progress() {
    if (!ui || !open) return;
    const length = (audio && audio.duration) || track.length;
    const at = audio ? audio.currentTime : 0;
    ui.seek.max = String(Math.floor(length));
    ui.seek.value = String(Math.floor(at));
    ui.seek.disabled = !audio;
    ui.seek.style.setProperty("--at", (at / length) * 100 + "%");
    ui.seek.setAttribute("aria-valuetext", clock(at) + " of " + clock(length));
    ui.now.textContent = clock(at);
    ui.end.textContent = clock(length);
  }

  function build() {
    // The grooves turn; the light on them stays where it is.
    const grooves = [45, 41, 37, 33, 29, 25]
      .map(function (r, i) {
        return '<circle r="' + r + '" stroke-dasharray="' + (58 + i * 7) + " 2 " + (31 - i * 2) + ' 2" stroke-width="' + (i % 2 ? 1 : 1.5) + '"/>';
      })
      .join("");
    const disc =
      '<span class="disc" aria-hidden="true"><svg class="disc__turn" viewBox="-52 -52 104 104"><circle class="disc__paper" r="50"/><g class="disc__groove">' +
      grooves +
      '</g><circle class="disc__label" r="19"/><path class="disc__mark" d="M-11-6h22M-8-10h16M-8 8h16M-5 12h10"/><circle class="disc__hole" r="2.4"/></svg>' +
      '<svg class="disc__light" viewBox="-52 -52 104 104"><path d="M12.1-20.9L22.9-39.6A45.7 45.7 0 0 1 35-29.4L18.5-15.5ZM-12.1 20.9L-22.9 39.6A45.7 45.7 0 0 1-35 29.4L-18.5 15.5Z"/></svg></span>';

    const record = document.createElement("button");
    record.type = "button";
    record.className = "record";
    record.setAttribute("aria-label", track.title + ", open player");
    record.innerHTML = disc;

    const player = document.createElement("div");
    player.className = "player";
    player.setAttribute("role", "group");
    player.setAttribute("aria-label", "Music player");
    player.innerHTML =
      disc +
      '<div class="player__text"><p class="player__title"></p><p class="player__by"></p></div>' +
      '<button type="button" class="player__toggle"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="player__play" d="M8 5l11 7-11 7z"/><path class="player__pause" d="M8 5v14M16 5v14"/></svg></button>' +
      '<button type="button" class="player__close" aria-label="Close player"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>' +
      '<div class="player__time"><span></span><input type="range" min="0" step="1" aria-label="Position"><span></span></div>';
    player.querySelector(".player__title").textContent = track.title;
    document.body.append(record, player);

    const times = player.querySelectorAll(".player__time span");
    const parts = {
      record: record,
      player: player,
      by: player.querySelector(".player__by"),
      toggle: player.querySelector(".player__toggle"),
      seek: player.querySelector("input"),
      now: times[0],
      end: times[1],
    };
    function close() {
      open = false;
      follow();
      if (record.classList.contains("is-shown")) record.focus({ preventScroll: true });
    }
    record.addEventListener("click", function () {
      open = true;
      follow();
      parts.toggle.focus({ preventScroll: true });
    });
    parts.toggle.addEventListener("click", toggle);
    parts.seek.addEventListener("input", function () {
      if (audio) audio.currentTime = Number(parts.seek.value);
      progress();
    });
    player.querySelector(".player__close").addEventListener("click", close);
    player.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
    return parts;
  }

  phone.addEventListener("change", follow);
  if ("IntersectionObserver" in window)
    new IntersectionObserver(function (entries) {
      offstage = !entries[entries.length - 1].isIntersecting;
      follow();
    }).observe(button);

  // After a reload, Back can still reach a page that was swapped in: load it.
  let turning = false;
  const file = () => location.pathname.replace(/index\.html$/, "");
  const loaded = file();
  window.addEventListener("popstate", function () {
    if (!turning && file() !== loaded) location.reload();
  });

  function create() {
    audio = new Audio();
    audio.preload = "none";
    audio.src = track.src;
    audio.addEventListener("playing", function () {
      if (button.dataset.state === "loading") show("playing");
    });
    audio.addEventListener("waiting", function () {
      if (button.dataset.state === "playing") show("loading");
    });
    audio.addEventListener("ended", function () {
      audio.currentTime = 0;
      show("idle");
    });
    // Headphones unplugged, a phone call, or the system media keys.
    audio.addEventListener("pause", function () {
      if (!audio.ended && button.dataset.state === "playing") show("paused");
    });
    audio.addEventListener("play", function () {
      if (button.dataset.state === "paused") show("loading");
    });
    audio.addEventListener("timeupdate", progress);
    audio.addEventListener("durationchange", progress);
    audio.addEventListener("error", fail);
    // From now on the site's own pages are swapped in place, so the music goes on.
    import("./page-turn.js?v=12").then(function () {
      turning = true;
    }, function () {});
  }

  function fail() {
    window.clearInterval(fade);
    audio = null;
    show("error");
  }

  function play() {
    window.clearInterval(fade);
    if (!audio) create();
    const current = audio;
    current.volume = VOLUME;
    show("loading");
    // Clicked again before the fade had ended: the music never stopped.
    if (!current.paused && current.readyState > 2) show("playing");
    const started = current.play();
    if (started)
      started.catch(function (error) {
        // A quick second click rejects play() with AbortError: not a failure.
        if (current === audio && error.name !== "AbortError") fail();
      });
    if ("mediaSession" in navigator && window.MediaMetadata)
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.by,
      });
  }

  function stop(ms) {
    const state = button.dataset.state;
    if (!audio || (state !== "loading" && state !== "playing")) return;
    window.clearInterval(fade);
    show("paused");
    const current = audio;
    const from = performance.now();
    if (!ms || current.paused) return current.pause();
    // iOS ignores volume changes, so there it simply stops at the end of the fade.
    fade = window.setInterval(function () {
      const left = 1 - (performance.now() - from) / ms;
      if (left > 0) current.volume = VOLUME * left;
      else {
        window.clearInterval(fade);
        current.pause();
      }
    }, 20);
  }

  function toggle() {
    const state = button.dataset.state;
    if (state === "loading" || state === "playing") stop(220);
    else play();
  }
  button.addEventListener("click", toggle);

  // The archive has a sound of its own: make room for it.
  new MutationObserver(function () {
    const skin = document.body.dataset.skin;
    if (
      document.body.classList.contains("archive-entering") ||
      (skin && skin !== "standard")
    ) {
      open = false;
      stop(300);
      follow();
    }
  }).observe(document.body, {
    attributes: true,
    attributeFilter: ["class", "data-skin"],
  });
  window.addEventListener("pagehide", function () {
    stop(0);
  });

  // The drawing is kept in the homepage only; other pages borrow it.
  function draw() {
    const art = button.querySelector("svg");
    if (art.firstChild) return Promise.resolve();
    return fetch("index.html")
      .then(function (response) {
        return response.text();
      })
      .then(function (html) {
        const home = new DOMParser().parseFromString(html, "text/html");
        art.replaceWith(home.querySelector("[data-gramophone] svg"));
      });
  }

  show("idle");
  draw().then(function () {
    button.hidden = false;
  }, function () {});
})();
