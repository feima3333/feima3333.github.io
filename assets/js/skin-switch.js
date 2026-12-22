(function () {
  "use strict";

  // Choose artwork, playback speed, and optional sound volume here.
  const ARCHIVE_CONFIG = Object.freeze({
    variant: "C",
    speed: 1,
    sound: true,
    volume: 0.65,
  });
  const ARCHIVE_AUDIO_URL = "assets/audio/unseal.mp3?v=steel1";
  const END = 3.1;
  const speed =
    Number.isFinite(ARCHIVE_CONFIG.speed) && ARCHIVE_CONFIG.speed > 0
      ? ARCHIVE_CONFIG.speed
      : 1;
  const body = document.body;
  const toggle = document.querySelector("[data-skin-toggle]");
  const label = document.querySelector("[data-skin-label]");
  const originalLabel = label ? label.textContent : "";
  const paper = document.querySelector(".skin-paper");
  const page = document.querySelector(".page");
  const canvas = document.getElementById("archive-canvas");
  const skip = document.getElementById("archive-skip");
  const close = document.getElementById("archive-close");
  const status = document.getElementById("archive-status");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!toggle || !paper || !page || !canvas || !skip || !close) return;

  let scriptLoad = null;
  let renderer = null;
  let rect = null;
  const imageLoads = new Map();
  let state = "standard";
  let request = 0;
  let frame = 0;
  let started = null;
  let previous = null;
  let audioContext = null;
  let audioBytes = null;
  let audioBuffer = null;
  let audioSession = 0;
  let audioSource = null;
  let audioGain = null;

  function loadAudioBytes() {
    if (!ARCHIVE_CONFIG.sound)
      return Promise.reject(new Error("Sound disabled"));
    if (!audioBytes) {
      audioBytes = Promise.resolve()
        .then(function () {
          return fetch(ARCHIVE_AUDIO_URL);
        })
        .then(function (response) {
          if (!response.ok) throw new Error("Sound unavailable");
          return response.arrayBuffer();
        });
      audioBytes.catch(function () {
        audioBytes = null;
      });
    }
    return audioBytes;
  }

  // Resume only during a trusted seal activation. Audio never holds up the view.
  function prepareAudio(event) {
    if (
      !event ||
      !event.isTrusted ||
      !ARCHIVE_CONFIG.sound ||
      motion.matches ||
      document.hidden ||
      state !== "standard"
    )
      return;
    stopAudio();
    const session = audioSession;
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContext) audioContext = new AudioContextClass();
      const resumed = audioContext.resume();
      Promise.all([resumed, loadAudioBytes()])
        .then(function (values) {
          return audioContext.decodeAudioData(values[1].slice(0));
        })
        .then(function (buffer) {
          if (session !== audioSession || document.hidden || motion.matches)
            return;
          audioBuffer = buffer;
          playAudio();
        })
        .catch(function () {});
    } catch (_) {
      // Unsupported audio, denied playback, and local file errors stay silent.
    }
  }

  function playAudio() {
    if (
      !audioBuffer ||
      audioSource ||
      !audioContext ||
      audioContext.state !== "running" ||
      state !== "entering" ||
      started === null ||
      document.hidden ||
      motion.matches
    )
      return;
    const offset = Math.max(0, ((performance.now() - started) / 1000) * speed);
    if (offset >= Math.min(END, audioBuffer.duration)) return;
    try {
      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      source.buffer = audioBuffer;
      source.playbackRate.value = speed;
      gain.gain.value = Number.isFinite(ARCHIVE_CONFIG.volume)
        ? Math.max(0, Math.min(1, ARCHIVE_CONFIG.volume))
        : 0.65;
      source.connect(gain);
      gain.connect(audioContext.destination);
      source.start(0, offset);
      audioBuffer = null; // The source owns this buffer. Never restart the tail on a late frame.
      audioSource = source;
      audioGain = gain;
      source.onended = function () {
        source.disconnect();
        gain.disconnect();
        if (audioSource === source) {
          audioSource = null;
          audioGain = null;
        }
      };
    } catch (_) {}
  }

  function stopAudio() {
    ++audioSession;
    audioBuffer = null;
    if (!audioSource) return;
    const source = audioSource;
    const gain = audioGain;
    audioSource = audioGain = null;
    try {
      const now = audioContext.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.012);
      source.stop(now + 0.06);
    } catch (_) {
      try {
        source.stop();
      } catch (_) {}
    }
  }

  function focus(element) {
    if (element) element.focus({ preventScroll: true });
  }

  function setUrl(open) {
    try {
      const url = new URL(window.location.href);
      if (open) url.searchParams.set("skin", "scroll");
      else url.searchParams.delete("skin");
      window.history.replaceState(window.history.state, "", url.href);
    } catch (_) {
      // The view remains usable if history is unavailable for a local file.
    }
  }

  function announce(message) {
    if (status) status.textContent = message;
  }

  function loadRenderer() {
    if (typeof window.createArchiveRenderer === "function")
      return Promise.resolve();
    if (scriptLoad) return scriptLoad;
    scriptLoad = new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      let timer;
      function done(ok) {
        window.clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        scriptLoad = null;
        if (ok && typeof window.createArchiveRenderer === "function") resolve();
        else reject(new Error("Archive renderer unavailable"));
      }
      script.src = "assets/js/archive-renderer.js";
      script.onload = function () {
        done(true);
      };
      script.onerror = function () {
        done(false);
      };
      timer = window.setTimeout(function () {
        done(false);
      }, 10000);
      document.head.appendChild(script);
    });
    return scriptLoad;
  }

  function warmRenderer() {
    // Avoid a typeface change while the ink is fading in.
    if (document.fonts)
      document.fonts.load("600 24px Cinzel").catch(function () {});
    loadRenderer().catch(function () {});
    loadImage(selectedVariant()).catch(function () {});
    if (!motion.matches) loadImage("sword").catch(function () {});
  }

  function warmIntent() {
    warmRenderer();
    if (ARCHIVE_CONFIG.sound && !motion.matches && !document.hidden)
      loadAudioBytes().catch(function () {});
  }

  function selectedVariant() {
    return ["A", "B", "C"].includes(ARCHIVE_CONFIG.variant)
      ? ARCHIVE_CONFIG.variant
      : "C";
  }

  function loadImage(name) {
    if (imageLoads.has(name)) return imageLoads.get(name);
    const load = new Promise(function (resolve, reject) {
      const image = new Image();
      const timer = window.setTimeout(function () {
        reject(new Error("Image timed out"));
      }, 10000);
      image.onload = function () {
        const decoded =
          typeof image.decode === "function"
            ? image.decode()
            : Promise.resolve();
        decoded.then(
          function () {
            window.clearTimeout(timer);
            resolve(image);
          },
          function () {
            window.clearTimeout(timer);
            reject(new Error("Image decoding failed"));
          },
        );
      };
      image.onerror = function () {
        window.clearTimeout(timer);
        reject(new Error("Image unavailable"));
      };
      image.src = "assets/img/archive/" + name + ".webp";
    });
    imageLoads.set(name, load);
    load.catch(function () {
      if (imageLoads.get(name) === load) imageLoads.delete(name);
    });
    return load;
  }

  function fit() {
    if (!renderer) return;
    rect = renderer.resize();
    positionPaper();
  }

  function positionPaper() {
    if (!rect || body.dataset.skin !== "scroll") return;
    ["left", "top", "width", "height"].forEach(function (key) {
      paper.style[key] = rect[key] + "px";
    });
  }

  function smoothstep(a, b, t) {
    const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return x * x * (3 - 2 * x);
  }

  function renderAt(t) {
    renderer.draw(t);
    if (t >= 2.09) {
      paper.style.opacity = String(smoothstep(2.1, 2.83, t));
      if (body.dataset.skin !== "scroll") {
        body.dataset.skin = "scroll";
        positionPaper();
      }
    }
  }

  function releasePage() {
    page.removeAttribute("inert");
    toggle.removeAttribute("aria-busy");
    if (label) label.textContent = originalLabel;
  }

  function finish() {
    if (state !== "entering" || !renderer) return;
    window.cancelAnimationFrame(frame);
    stopAudio();
    try {
      renderAt(END);
    } catch (error) {
      fail(error);
      return;
    }
    state = "scroll";
    body.classList.remove("archive-entering");
    paper.style.opacity = "";
    paper.scrollTop = 0;
    releasePage();
    setUrl(true);
    announce("Archive opened. Use the arrow keys or scroll to read.");
    focus(paper);
  }

  function fail(error) {
    console.warn("Archive could not be opened.", error);
    const restore = previous;
    reset();
    setUrl(false);
    if (restore) {
      window.scrollTo(restore.x, restore.y);
      focus(restore.focus);
    }
    announce("Archive unavailable. Standard view remains open.");
  }

  function reset() {
    ++request;
    stopAudio();
    window.cancelAnimationFrame(frame);
    if (renderer) {
      renderer.destroy();
      renderer = null;
      canvas.width = canvas.height = 1;
    }
    rect = null;
    state = "standard";
    started = null;
    body.dataset.skin = "standard";
    body.classList.remove("archive-entering");
    ["left", "top", "width", "height", "opacity"].forEach(function (key) {
      paper.style.removeProperty(key);
    });
    releasePage();
  }

  function tick(timestamp) {
    if (state !== "entering") return;
    if (started === null) started = timestamp;
    playAudio();
    const t = Math.min(END, ((timestamp - started) / 1000) * speed);
    try {
      if (t >= END) {
        finish();
        return;
      }
      renderAt(t);
      frame = window.requestAnimationFrame(tick);
    } catch (error) {
      fail(error);
    }
  }

  async function enter() {
    if (state !== "standard") return;
    state = "loading";
    const id = ++request;
    previous = {
      x: window.scrollX,
      y: window.scrollY,
      focus:
        document.activeElement === document.body
          ? toggle
          : document.activeElement,
    };
    toggle.setAttribute("aria-busy", "true");
    if (label) label.textContent = "Opening…";
    try {
      warmRenderer();
      const variant = selectedVariant();
      const images = await Promise.all([
        loadRenderer(),
        loadImage(variant),
        motion.matches ? Promise.resolve(null) : loadImage("sword"),
      ]);
      if (id !== request) return;
      state = "entering";
      body.classList.add("archive-entering");
      page.setAttribute("inert", "");
      renderer = window.createArchiveRenderer(
        canvas,
        { paper: images[1], sword: motion.matches ? null : images[2] },
        variant,
      );
      fit();
      announce("Opening archive.");
      if (motion.matches) {
        finish();
        return;
      }
      focus(skip);
      started = null;
      frame = window.requestAnimationFrame(tick);
    } catch (error) {
      if (id === request) fail(error);
    }
  }

  function leave() {
    const restore = previous;
    reset();
    setUrl(false);
    announce("Standard view opened.");
    if (restore) {
      window.scrollTo(restore.x, restore.y);
      focus(
        restore.focus && restore.focus.isConnected ? restore.focus : toggle,
      );
    } else focus(toggle);
  }

  toggle.addEventListener("pointerenter", warmIntent);
  toggle.addEventListener("focus", warmIntent);
  toggle.addEventListener("click", function (event) {
    prepareAudio(event);
    enter();
  });
  skip.addEventListener("click", finish);
  close.addEventListener("click", leave);
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (state === "entering") {
      event.preventDefault();
      finish();
    } else if (state === "scroll") {
      event.preventDefault();
      leave();
    } else if (state === "loading") {
      reset();
      setUrl(false);
      focus(toggle);
    }
  });
  window.addEventListener("resize", function () {
    if (!renderer) return;
    try {
      fit();
      renderer.draw(
        state === "scroll"
          ? END
          : started === null
            ? 0
            : Math.min(END, ((performance.now() - started) / 1000) * speed),
      );
    } catch (error) {
      fail(error);
    }
  });
  if (typeof motion.addEventListener === "function") {
    motion.addEventListener("change", function () {
      if (motion.matches) {
        stopAudio();
        if (state === "entering") finish();
      }
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopAudio();
  });
  window.addEventListener("pagehide", function () {
    stopAudio();
    if (state === "entering") finish();
    else if (state === "loading") reset();
  });

  if (new URL(window.location.href).searchParams.get("skin") === "scroll")
    enter();
})();
