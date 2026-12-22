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
  let warmed = false;
  let failTimer = 0;
  let sharpenTimer = 0;
  let leaving = false;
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

  function urlIsOpen() {
    return new URL(window.location.href).searchParams.get("skin") === "scroll";
  }

  // Opening from the seal adds a history entry, so Back closes the scroll.
  // A direct link is already on its own entry.
  function setUrl(open) {
    try {
      const url = new URL(window.location.href);
      if (open) url.searchParams.set("skin", "scroll");
      else url.searchParams.delete("skin");
      if (open && !urlIsOpen()) {
        // The open archive collapses the page. Do not let the browser record that position.
        // Keep it on the homepage entry instead, for a return after a full reload.
        window.history.replaceState({ archiveY: window.scrollY }, "");
        window.history.scrollRestoration = "manual";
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

  function releaseScrollRestoration() {
    window.requestAnimationFrame(function () {
      try {
        if (state === "standard") window.history.scrollRestoration = "auto";
      } catch (_) {}
    });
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
      script.src = "assets/js/archive-renderer.js?v=5";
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
    const loads = [loadRenderer(), loadImage(selectedVariant())];
    if (!motion.matches) loads.push(loadImage("sword"));
    return Promise.all(loads);
  }

  // Draw one tiny off-screen sample while the pointer is still travelling to the seal.
  // The first real frame then has no artwork left to upload.
  function warmCanvas(images) {
    if (warmed || state !== "standard" || !images[2]) return;
    warmed = true;
    try {
      const sample = window.createArchiveRenderer(
        document.createElement("canvas"),
        { paper: images[1], sword: images[2] },
        selectedVariant(),
        { width: window.innerWidth, height: window.innerHeight },
      );
      sample.resize();
      sample.destroy();
    } catch (_) {
      // Opening still works without the warmup.
    }
  }

  function warmIntent() {
    warmRenderer()
      .then(warmCanvas)
      .catch(function () {});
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
    rect = renderer.resize(state === "scroll");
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
        body.style.removeProperty("padding-right");
        positionPaper();
      }
    }
  }

  function releasePage() {
    page.removeAttribute("inert");
    toggle.removeAttribute("aria-busy");
    if (label) label.textContent = originalLabel;
  }

  // Redraw the resting sheet at full resolution after the text has settled.
  function sharpen() {
    window.clearTimeout(sharpenTimer);
    sharpenTimer = window.setTimeout(function () {
      if (state !== "scroll" || !renderer) return;
      try {
        fit();
        renderer.draw(END);
      } catch (error) {
        fail(error);
      }
    }, 120);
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
    announce("Archive opened. Use the arrow keys or scroll to read.");
    paper.tabIndex = 0;
    paper.setAttribute("role", "region");
    paper.setAttribute("aria-label", "Yimiao Yu, research and biography");
    paper.classList.add("is-quiet"); // No focus ring until a key is used.
    focus(paper);
    sharpen();
  }

  function clearFailure() {
    window.clearTimeout(failTimer);
    if (!toggle.classList.contains("is-failed")) return;
    toggle.classList.remove("is-failed");
    if (label) label.textContent = originalLabel;
  }

  function fail(error) {
    console.warn("Archive could not be opened.", error);
    const restore = previous;
    reset();
    if (entryIsOurs()) window.history.back();
    else {
      setUrl(false);
      releaseScrollRestoration();
    }
    if (restore) {
      window.scrollTo(restore.x, restore.y);
      focus(restore.focus);
    }
    announce("Archive unavailable. Standard view remains open.");
    if (!label) return;
    label.textContent = "Archive unavailable";
    toggle.classList.add("is-failed");
    failTimer = window.setTimeout(clearFailure, 4000);
  }

  function reset() {
    ++request;
    stopAudio();
    window.cancelAnimationFrame(frame);
    window.clearTimeout(sharpenTimer);
    if (renderer) {
      renderer.destroy();
      renderer = null;
      canvas.width = canvas.height = 1;
    }
    rect = null;
    state = "standard";
    leaving = false;
    started = null;
    body.dataset.skin = "standard";
    body.classList.remove("archive-entering");
    body.style.removeProperty("padding-right");
    ["tabindex", "role", "aria-label"].forEach(function (name) {
      paper.removeAttribute(name);
    });
    paper.classList.remove("is-quiet");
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

  async function enter(instant) {
    if (state !== "standard") return;
    clearFailure();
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
    announce("Opening archive.");
    try {
      const variant = selectedVariant();
      const images = await warmRenderer();
      if (id !== request) return;
      state = "entering";
      // Keep the page still when its scrollbar disappears.
      const gutter = window.innerWidth - document.documentElement.clientWidth;
      if (gutter > 0) body.style.paddingRight = gutter + "px";
      body.classList.add("archive-entering");
      page.setAttribute("inert", "");
      renderer = window.createArchiveRenderer(
        canvas,
        { paper: images[1], sword: motion.matches ? null : images[2] || null },
        variant,
      );
      fit();
      setUrl(true);
      if (motion.matches || instant === true) {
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

  // Close and Escape step back over the entry that opening added.
  function leave() {
    if (state !== "scroll" || leaving) return;
    if (entryIsOurs()) {
      leaving = true; // A double click must not step back twice.
      window.history.back();
    } else closeView();
  }

  function closeView() {
    const restore = previous;
    const entry = window.history.state;
    reset();
    setUrl(false);
    announce("Standard view opened.");
    if (restore) {
      const saved = entry && entry.archiveY;
      window.scrollTo(restore.x, Number.isFinite(saved) ? saved : restore.y);
      focus(
        restore.focus && restore.focus.isConnected ? restore.focus : toggle,
      );
    } else focus(toggle);
    releaseScrollRestoration();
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
    if (state === "scroll") paper.classList.remove("is-quiet");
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
      announce("Opening cancelled.");
      focus(toggle);
    }
  });
  window.addEventListener("popstate", function () {
    if (urlIsOpen()) enter(true);
    else if (state !== "standard") closeView();
    else releaseScrollRestoration();
  });
  // The rollers and backdrop are outside the text, but should still scroll it.
  document.addEventListener(
    "wheel",
    function (event) {
      if (state !== "scroll" || event.ctrlKey || paper.contains(event.target))
        return;
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? paper.clientHeight
            : 1;
      paper.scrollTop += event.deltaY * unit;
    },
    { passive: true },
  );
  document.addEventListener("pointerup", function (event) {
    if (
      state === "scroll" &&
      !paper.contains(event.target) &&
      !close.contains(event.target)
    )
      focus(paper);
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

  if (urlIsOpen()) enter();
})();
