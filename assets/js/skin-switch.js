(function () {
  "use strict";

  // Choose artwork, playback speed, and optional sound volume here.
  // `variant` is the artwork of the canvas version, used where 3D is unavailable.
  const ARCHIVE_CONFIG = Object.freeze({
    threeD: true,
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
  let stageLoad = null;
  let stage = null; // The 3D stage while it is on screen.
  let flat = !ARCHIVE_CONFIG.threeD || !("WebGL2RenderingContext" in window);
  let rect = null;
  const imageLoads = new Map();
  let state = "standard";
  let request = 0;
  let frame = 0;
  let started = null;
  let settling = 0;
  let lastTick = 0;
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
      script.src = "assets/js/archive-renderer.js?v=15";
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

  // Look before downloading 3D code that this device cannot use.
  function hasGpu() {
    try {
      const probe = document
        .createElement("canvas")
        .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      if (!probe) return false;
      const extension = probe.getExtension("WEBGL_lose_context");
      if (extension) extension.loseContext();
      return true;
    } catch (_) {
      return false;
    }
  }

  // Resolves with the 3D stage, or null when this device should use the canvas version.
  function loadStage() {
    if (flat) return Promise.resolve(null);
    if (!stageLoad) {
      if (!hasGpu()) {
        flat = true;
        return Promise.resolve(null);
      }
      const load = import("./archive-3d.js?v=15")
        .then(function (module) {
          if (flat) return null; // Too late, the canvas version is already in use.
          return module.createArchive3D({
            source: paper,
            before: close,
            onLost: function (wasOpen) {
              if (stageLoad === load) stageLoad = null;
              if (wasOpen) showFlat(new Error("WebGL context lost"));
            },
            onError: showFlat,
          });
        })
        .then(function (ready) {
          if (!ready || !flat) return ready;
          ready.destroy();
          return null;
        })
        .catch(function (error) {
          console.info("Archive uses the canvas version.", error);
          flat = true;
          return null;
        });
      stageLoad = load;
    }
    return stageLoad;
  }

  // A slow connection should not leave the visitor waiting for 3D.
  function stageInTime() {
    return Promise.race([
      loadStage(),
      new Promise(function (resolve) {
        window.setTimeout(resolve, 8000, null);
      }),
    ]).then(function (ready) {
      if (!ready) flat = true; // Do not wait again on the next click.
      return ready;
    });
  }

  function warmIntent() {
    loadStage()
      .then(function (ready) {
        if (!ready) return warmRenderer().then(warmCanvas);
      })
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

  function renderAt(t, timestamp) {
    if (stage) {
      stage.draw(t, timestamp);
      return;
    }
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
    releaseSeal();
  }

  function releaseSeal() {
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
    if (state !== "entering" || !(renderer || stage)) return;
    window.cancelAnimationFrame(frame);
    stopAudio();
    if (stage) {
      try {
        stage.settle();
      } catch (error) {
        showFlat(error);
        return;
      }
      state = "scroll";
      body.classList.remove("archive-entering");
      releaseSeal();
      announce("Archive opened. Use the arrow keys or scroll to read.");
      return;
    }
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
    if (stage) {
      stage.close();
      stage = null;
    }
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
    body.classList.remove("archive-entering", "archive-switching");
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
    if (started === null) {
      // The first full-size 3D frame can take a moment on a cold graphics driver.
      // Start the clock, and with it the sound, once frames arrive evenly.
      const gap = timestamp - lastTick;
      lastTick = timestamp;
      if (stage && settling < 12 && (settling < 2 || gap > 34)) {
        ++settling;
        try {
          renderAt(0, timestamp);
        } catch (error) {
          showFlat(error);
          return;
        }
        frame = window.requestAnimationFrame(tick);
        return;
      }
      started = timestamp;
    }
    playAudio();
    const end = stage ? stage.end : END;
    const t = Math.min(end, ((timestamp - started) / 1000) * speed);
    try {
      if (t >= end) {
        finish();
        return;
      }
      renderAt(t, timestamp);
      frame = window.requestAnimationFrame(tick);
    } catch (error) {
      if (stage) showFlat(error);
      else fail(error);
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
      const ready = await stageInTime();
      if (id !== request) return;
      if (ready && !ready.dead) {
        stage = ready;
        begin(); // Measures the scrollbar, so it comes before the skin hides it.
        body.dataset.skin = "scroll-3d";
        stage.open();
      } else {
        const images = await warmRenderer();
        if (id !== request) return;
        begin();
        openCanvas(images);
      }
      setUrl(true);
      if (motion.matches || instant === true) {
        finish();
        return;
      }
      focus(skip);
      started = null;
      settling = 0;
      frame = window.requestAnimationFrame(tick);
    } catch (error) {
      if (id !== request) return;
      if (stage) showFlat(error);
      else fail(error);
    }
  }

  function begin() {
    state = "entering";
    // Keep the page still when its scrollbar disappears.
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    if (gutter > 0) body.style.paddingRight = gutter + "px";
    body.classList.add("archive-entering");
    page.setAttribute("inert", "");
  }

  function openCanvas(images) {
    renderer = window.createArchiveRenderer(
      canvas,
      { paper: images[1], sword: motion.matches ? null : images[2] || null },
      selectedVariant(),
    );
    fit();
  }

  // 3D stopped working while it was on screen. Show the same text on the canvas scroll.
  async function showFlat(error) {
    console.warn("Archive switched to the canvas version.", error);
    const broken = stage;
    flat = true;
    stageLoad = null;
    window.cancelAnimationFrame(frame);
    stopAudio();
    stage = null;
    if (broken) broken.destroy();
    if (state !== "entering" && state !== "scroll") return;
    state = "loading";
    // Stay on a dark screen until the artwork arrives.
    body.classList.add("archive-switching");
    announce("Opening archive.");
    const id = ++request;
    try {
      const images = await warmRenderer();
      if (id !== request) return;
      state = "entering";
      body.classList.remove("archive-switching");
      body.dataset.skin = "standard";
      openCanvas(images);
      setUrl(true);
      finish();
    } catch (failure) {
      if (id === request) fail(failure);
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

  // A phone has no hover, so get ready while the seal is coming into view:
  // first the files, then the scene once the seal itself is on screen.
  function warmOnApproach() {
    const saver = navigator.connection && navigator.connection.saveData;
    if (
      saver ||
      !window.matchMedia("(hover: none)").matches ||
      !("IntersectionObserver" in window)
    )
      return;
    const idle = window.requestIdleCallback || window.setTimeout;
    const near = new IntersectionObserver(
      function (entries) {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        if (flat || !hasGpu()) return;
        import("./archive-3d.js?v=15").catch(function () {});
        if (ARCHIVE_CONFIG.sound && !motion.matches)
          loadAudioBytes().catch(function () {});
      },
      { rootMargin: "60% 0px" },
    );
    let timer = 0;
    const seen = new IntersectionObserver(function (entries) {
      window.clearTimeout(timer);
      if (!entries[entries.length - 1].isIntersecting) return;
      timer = window.setTimeout(function () {
        seen.disconnect();
        idle(function () {
          if (state === "standard") loadStage();
        });
      }, 250);
    });
    near.observe(toggle);
    seen.observe(toggle);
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
      if (entryIsOurs()) window.history.back();
      else setUrl(false);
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
      if (state !== "scroll" || stage || event.ctrlKey || paper.contains(event.target))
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
      !stage &&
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

  warmOnApproach();
  if (urlIsOpen()) {
    // Coming back from another page returns to the text without a second opening.
    const visit = performance.getEntriesByType("navigation")[0];
    enter(Boolean(visit && visit.type === "back_forward"));
  }
})();
