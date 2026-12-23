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
    follow(on);
    if (caption) {
      caption.textContent =
        state === "error"
          ? "The record would not play"
          : on || state === "paused"
            ? track.title + (track.by ? "\u00a0— " + track.by : "")
            : "";
    }
  }

  // Phones only (see the CSS): once playing it follows the reader away from the
  // footer, so it can still be stopped. After a stop it leaves when the arm is back.
  let offstage = false;
  let leaving = 0;
  function follow(on) {
    window.clearTimeout(leaving);
    if (on || !offstage) button.classList.toggle("is-away", on && offstage);
    else
      leaving = window.setTimeout(function () {
        button.classList.remove("is-away");
      }, 900);
  }
  if ("IntersectionObserver" in window)
    new IntersectionObserver(function (entries) {
      offstage = !entries[entries.length - 1].isIntersecting;
      const state = button.dataset.state;
      follow(state === "loading" || state === "playing");
    }).observe(button.parentElement);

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
    audio.addEventListener("error", fail);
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

  button.addEventListener("click", function () {
    const state = button.dataset.state;
    if (state === "loading" || state === "playing") stop(220);
    else play();
  });

  // The archive has a sound of its own: make room for it.
  new MutationObserver(function () {
    const skin = document.body.dataset.skin;
    if (
      document.body.classList.contains("archive-entering") ||
      (skin && skin !== "standard")
    )
      stop(300);
  }).observe(document.body, {
    attributes: true,
    attributeFilter: ["class", "data-skin"],
  });
  window.addEventListener("pagehide", function () {
    stop(0);
  });

  show("idle");
  button.hidden = false;
})();
